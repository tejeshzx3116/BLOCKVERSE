import {
  getFreshIdToken,
  getMpBaseUrl,
  isMpServerConfiguredForCurrentPlatform,
} from './socialService';

export type TeamDestinationKind = 'private' | 'public';
export type TeamRole = 'leader' | 'member';
export type TeamMemberConnection = 'lobby' | 'connected' | 'reconnecting' | 'offline';
export type TeamDimensionId = 'overworld' | 'inferno' | 'void' | 'end';

export interface TeamMemberData {
  uid: string;
  username: string;
  role: TeamRole;
  connectionState: TeamMemberConnection;
  joinedAt: number;
  dimension: TeamDimensionId;
  hasLastPosition: boolean;
  lastX: number;
  lastY: number;
  lastZ: number;
}

export interface TeamSnapshotData {
  teamId: string;
  code: string;
  status: 'active' | 'closed';
  leaderUid: string;
  destinationKind: TeamDestinationKind;
  worldId: string;
  worldName: string;
  roomKey: string;
  seed: number;
  gameMode: 'survival' | 'creative';
  pvpEnabled: boolean;
  difficulty: 'peaceful' | 'normal' | 'hard';
  maxPlayers: number;
  ownerUid: string;
  moderatorUids: string[];
  bannedUids: string[];
  createdAt: number;
  members: TeamMemberData[];
}

export interface CreateTeamRequest {
  username: string;
  destinationKind: TeamDestinationKind;
  worldId: string;
  worldName?: string;
  seed?: number;
  gameMode?: 'survival' | 'creative';
  pvpEnabled?: boolean;
  difficulty?: 'peaceful' | 'normal' | 'hard';
  maxPlayers?: number;
  ownerUid?: string;
  moderatorUids?: string[];
  bannedUids?: string[];
}

async function teamFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  if (!isMpServerConfiguredForCurrentPlatform()) {
    throw new Error('Multiplayer server URL (VITE_MP_SERVER_URL) is not configured in this APK build.');
  }
  const token = await getFreshIdToken();
  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
    ...(init.body ? { 'Content-Type': 'application/json' } : {}),
  };
  let res: Response;
  try {
    res = await fetch(`${getMpBaseUrl()}${path}`, {
      ...init,
      headers: {
        ...headers,
        ...((init.headers as Record<string, string> | undefined) || {}),
      },
    });
  } catch {
    throw new Error('Could not reach the multiplayer server. Check your connection and try again.');
  }
  const data = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (!res.ok) {
    throw new Error(data.error || `Team request failed (${res.status}).`);
  }
  return data;
}

export function sanitizeTeamCodeInput(raw: string): string {
  return raw.toUpperCase().replace(/[^A-HJ-NP-Z2-9]/g, '').slice(0, 6);
}

export async function fetchMyTeam(): Promise<TeamSnapshotData | null> {
  const data = await teamFetch<{ team: TeamSnapshotData | null }>('/api/teams/me', {
    method: 'GET',
  });
  return data.team || null;
}

export async function createTeamOnServer(req: CreateTeamRequest): Promise<TeamSnapshotData> {
  const data = await teamFetch<{ team: TeamSnapshotData }>('/api/teams', {
    method: 'POST',
    body: JSON.stringify(req),
  });
  return data.team;
}

export async function joinTeamByCodeOnServer(
  username: string,
  code: string
): Promise<{ team: TeamSnapshotData; alreadyMember: boolean }> {
  return teamFetch<{ team: TeamSnapshotData; alreadyMember: boolean }>('/api/teams/join', {
    method: 'POST',
    body: JSON.stringify({ username, code: sanitizeTeamCodeInput(code) }),
  });
}

export async function leaveTeamOnServer(
  teamId: string
): Promise<{ closed: boolean; team: TeamSnapshotData | null }> {
  return teamFetch<{ closed: boolean; team: TeamSnapshotData | null }>(
    `/api/teams/${encodeURIComponent(teamId)}/leave`,
    { method: 'POST' }
  );
}

export async function kickTeamMemberOnServer(
  teamId: string,
  targetUid: string
): Promise<TeamSnapshotData> {
  const data = await teamFetch<{ team: TeamSnapshotData }>(
    `/api/teams/${encodeURIComponent(teamId)}/kick`,
    {
      method: 'POST',
      body: JSON.stringify({ targetUid }),
    }
  );
  return data.team;
}

export async function transferTeamLeaderOnServer(
  teamId: string,
  targetUid: string
): Promise<TeamSnapshotData> {
  const data = await teamFetch<{ team: TeamSnapshotData }>(
    `/api/teams/${encodeURIComponent(teamId)}/transfer`,
    {
      method: 'POST',
      body: JSON.stringify({ targetUid }),
    }
  );
  return data.team;
}

export async function closeTeamOnServer(teamId: string): Promise<void> {
  await teamFetch<{ closed: boolean }>(`/api/teams/${encodeURIComponent(teamId)}/close`, {
    method: 'POST',
  });
}
