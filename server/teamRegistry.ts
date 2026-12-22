import crypto from 'crypto';
import { getPublicServerDef } from './publicServersConfig.ts';
import { clampNumber, sanitizeCosmeticId, sanitizeText } from './moderation.ts';

export const TEAM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const TEAM_CODE_LENGTH = 6;
export const MAX_TEAM_SIZE = 20;
export const MIN_TEAM_SIZE = 2;
export const TEAM_CODE_RE = /^[A-HJ-NP-Z2-9]{6}$/;
const MAX_CODE_ALLOCATION_ATTEMPTS = 64;

export type TeamDestinationKind = 'private' | 'public';
export type TeamRole = 'leader' | 'member';
export type TeamMemberConnection = 'lobby' | 'connected' | 'reconnecting' | 'offline';
export type TeamDimensionId = 'overworld' | 'inferno' | 'void' | 'end';

export interface TeamMemberSnapshot {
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

export interface TeamSnapshot {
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
  members: TeamMemberSnapshot[];
}

export type TeamErrorCode =
  | 'INVALID_FORMAT'
  | 'NOT_FOUND'
  | 'EXPIRED'
  | 'FULL'
  | 'REMOVED'
  | 'NOT_IN_TEAM'
  | 'NOT_LEADER'
  | 'TARGET_NOT_FOUND'
  | 'INVALID_DESTINATION'
  | 'CODE_EXHAUSTED'
  | 'ALREADY_CLOSED';

export class TeamRegistryError extends Error {
  public readonly code: TeamErrorCode;
  public readonly httpStatus: number;

  constructor(code: TeamErrorCode, message: string, httpStatus = 400) {
    super(message);
    this.name = 'TeamRegistryError';
    this.code = code;
    this.httpStatus = httpStatus;
  }
}

interface InternalMember {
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

interface InternalTeam {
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
  members: Map<string, InternalMember>;
  removedUids: Set<string>;
}

export interface CreateTeamInput {
  creatorUid: string;
  creatorUsername: string;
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

export interface TeamEventHooks {
  onUpdated?: (team: TeamSnapshot) => void;
  onClosed?: (teamId: string, code: string, reason: string) => void;
  onMemberKicked?: (teamId: string, targetUid: string, reason: string) => void;
}

function generateCryptoTeamCode(): string {
  let code = '';
  for (let i = 0; i < TEAM_CODE_LENGTH; i++) {
    code += TEAM_CODE_ALPHABET[crypto.randomInt(0, TEAM_CODE_ALPHABET.length)];
  }
  return code;
}

export function normalizeTeamCode(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, TEAM_CODE_LENGTH);
}

/**
 * Authoritative, synchronous in-memory Team & Unique Code Registry.
 * Because JavaScript executes each synchronous call atomically on the server event loop,
 * no two concurrent requests can ever be assigned the same active 6-character code or
 * exceed the 20-player limit.
 */
export class TeamRegistry {
  private teamsById = new Map<string, InternalTeam>();
  private activeTeamIdByCode = new Map<string, string>();
  private retiredCodes = new Map<string, { teamId: string; closedAt: number }>();
  private activeTeamIdByUid = new Map<string, string>();
  private hooks: TeamEventHooks = {};

  public setHooks(hooks: TeamEventHooks) {
    this.hooks = hooks;
  }

  public getStats() {
    return {
      activeTeams: this.teamsById.size,
      activeCodes: this.activeTeamIdByCode.size,
      retiredCodes: this.retiredCodes.size,
    };
  }

  public isCodeActive(rawCode: string): boolean {
    const code = normalizeTeamCode(rawCode);
    return this.activeTeamIdByCode.has(code);
  }

  public isCodeRetired(rawCode: string): boolean {
    const code = normalizeTeamCode(rawCode);
    return this.retiredCodes.has(code);
  }

  /**
   * Allocates a globally unique 6-character code with collision retry.
   * Accepts an optional generator function strictly for deterministic collision testing.
   */
  public allocateUniqueCode(generator: () => string = generateCryptoTeamCode): string {
    for (let attempt = 0; attempt < MAX_CODE_ALLOCATION_ATTEMPTS; attempt++) {
      const candidate = normalizeTeamCode(generator());
      if (!TEAM_CODE_RE.test(candidate)) continue;
      if (this.activeTeamIdByCode.has(candidate)) continue;
      if (this.retiredCodes.has(candidate)) continue;
      return candidate;
    }
    throw new TeamRegistryError(
      'CODE_EXHAUSTED',
      'Unable to allocate a unique team code right now. Please try again.',
      503
    );
  }

  private toSnapshot(team: InternalTeam): TeamSnapshot {
    const members: TeamMemberSnapshot[] = Array.from(team.members.values())
      .sort((a, b) => {
        if (a.role !== b.role) return a.role === 'leader' ? -1 : 1;
        return a.joinedAt - b.joinedAt;
      })
      .map((m) => ({
        uid: m.uid,
        username: m.username,
        role: m.role,
        connectionState: m.connectionState,
        joinedAt: m.joinedAt,
        dimension: m.dimension,
        hasLastPosition: m.hasLastPosition,
        lastX: m.lastX,
        lastY: m.lastY,
        lastZ: m.lastZ,
      }));

    return {
      teamId: team.teamId,
      code: team.code,
      status: team.status,
      leaderUid: team.leaderUid,
      destinationKind: team.destinationKind,
      worldId: team.worldId,
      worldName: team.worldName,
      roomKey: team.roomKey,
      seed: team.seed,
      gameMode: team.gameMode,
      pvpEnabled: team.pvpEnabled,
      difficulty: team.difficulty,
      maxPlayers: team.maxPlayers,
      ownerUid: team.ownerUid,
      moderatorUids: [...team.moderatorUids],
      bannedUids: [...team.bannedUids],
      createdAt: team.createdAt,
      members,
    };
  }

  private emitUpdated(team: InternalTeam) {
    this.hooks.onUpdated?.(this.toSnapshot(team));
  }

  private retireTeam(team: InternalTeam, reason: string) {
    if (team.status === 'closed') return;
    team.status = 'closed';
    this.activeTeamIdByCode.delete(team.code);
    this.retiredCodes.set(team.code, { teamId: team.teamId, closedAt: Date.now() });
    this.teamsById.delete(team.teamId);
    for (const uid of team.members.keys()) {
      if (this.activeTeamIdByUid.get(uid) === team.teamId) {
        this.activeTeamIdByUid.delete(uid);
      }
    }
    // Bound retired codes history safely to avoid unbounded memory growth
    if (this.retiredCodes.size > 50000) {
      const oldestKey = this.retiredCodes.keys().next().value;
      if (oldestKey) this.retiredCodes.delete(oldestKey);
    }
    this.hooks.onClosed?.(team.teamId, team.code, reason);
  }

  private promoteNextLeader(team: InternalTeam) {
    const remaining = Array.from(team.members.values()).sort((a, b) => {
      const rank = (s: TeamMemberConnection) =>
        s === 'connected' ? 0 : s === 'lobby' ? 1 : s === 'reconnecting' ? 2 : 3;
      const diff = rank(a.connectionState) - rank(b.connectionState);
      return diff !== 0 ? diff : a.joinedAt - b.joinedAt;
    });
    if (remaining.length === 0) return;
    const next = remaining[0];
    for (const m of team.members.values()) {
      m.role = m.uid === next.uid ? 'leader' : 'member';
    }
    team.leaderUid = next.uid;
  }

  public createTeam(
    input: CreateTeamInput,
    codeGenerator?: () => string
  ): TeamSnapshot {
    // Cleanly detach creator from any previous team so one player never owns ghost slots
    const existingTeamId = this.activeTeamIdByUid.get(input.creatorUid);
    if (existingTeamId) {
      try {
        this.leaveTeam(existingTeamId, input.creatorUid);
      } catch {
        this.activeTeamIdByUid.delete(input.creatorUid);
      }
    }

    const destinationKind: TeamDestinationKind =
      input.destinationKind === 'public' ? 'public' : 'private';

    let worldId = '';
    let worldName = '';
    let roomKey = '';
    let seed = 424242;
    let gameMode: 'survival' | 'creative' = 'survival';
    let pvpEnabled = false;
    let difficulty: 'peaceful' | 'normal' | 'hard' = 'normal';
    let maxPlayers = MAX_TEAM_SIZE;
    let ownerUid = input.creatorUid;
    let moderatorUids: string[] = [];
    let bannedUids: string[] = [];

    if (destinationKind === 'public') {
      const def = getPublicServerDef(String(input.worldId || ''));
      if (!def) {
        throw new TeamRegistryError(
          'INVALID_DESTINATION',
          'Selected public server was not found.',
          404
        );
      }
      worldId = def.id;
      worldName = def.name;
      // Teams on public servers still share the exact same live realm instance
      roomKey = def.id;
      seed = def.seed;
      gameMode = def.gameMode;
      pvpEnabled = def.pvpEnabled;
      difficulty = def.difficulty;
      maxPlayers = Math.min(MAX_TEAM_SIZE, def.maxPlayers);
      ownerUid = '';
    } else {
      const wid = sanitizeCosmeticId(input.worldId, '');
      if (!wid) {
        throw new TeamRegistryError(
          'INVALID_DESTINATION',
          'A valid private world must be selected for this team.',
          400
        );
      }
      worldId = wid;
      roomKey = wid;
      worldName = sanitizeText(input.worldName || `${input.creatorUsername}'s Team World`, 48) || 'Team World';
      seed = Math.floor(clampNumber(input.seed, -2147483000, 2147483000, 424242));
      gameMode = input.gameMode === 'creative' ? 'creative' : 'survival';
      pvpEnabled = Boolean(input.pvpEnabled);
      difficulty =
        input.difficulty === 'peaceful' || input.difficulty === 'hard'
          ? input.difficulty
          : 'normal';
      maxPlayers = Math.floor(clampNumber(input.maxPlayers, MIN_TEAM_SIZE, MAX_TEAM_SIZE, MAX_TEAM_SIZE));
      ownerUid = sanitizeCosmeticId(input.ownerUid, input.creatorUid) || input.creatorUid;
      moderatorUids = Array.isArray(input.moderatorUids)
        ? input.moderatorUids.filter((u): u is string => typeof u === 'string').slice(0, MAX_TEAM_SIZE)
        : [];
      bannedUids = Array.isArray(input.bannedUids)
        ? input.bannedUids.filter((u): u is string => typeof u === 'string').slice(0, 64)
        : [];
    }

    const code = this.allocateUniqueCode(codeGenerator);
    const teamId = `tm_${crypto.randomBytes(8).toString('hex')}`;
    const now = Date.now();

    const members = new Map<string, InternalMember>();
    members.set(input.creatorUid, {
      uid: input.creatorUid,
      username: sanitizeText(input.creatorUsername, 24) || 'Player',
      role: 'leader',
      connectionState: 'lobby',
      joinedAt: now,
      dimension: 'overworld',
      hasLastPosition: false,
      lastX: 0,
      lastY: 42,
      lastZ: 0,
    });

    const team: InternalTeam = {
      teamId,
      code,
      status: 'active',
      leaderUid: input.creatorUid,
      destinationKind,
      worldId,
      worldName,
      roomKey,
      seed,
      gameMode,
      pvpEnabled,
      difficulty,
      maxPlayers,
      ownerUid,
      moderatorUids,
      bannedUids,
      createdAt: now,
      members,
      removedUids: new Set<string>(),
    };

    // Atomic insertion — reserved before returning
    this.teamsById.set(teamId, team);
    this.activeTeamIdByCode.set(code, teamId);
    this.activeTeamIdByUid.set(input.creatorUid, teamId);

    const snapshot = this.toSnapshot(team);
    this.hooks.onUpdated?.(snapshot);
    return snapshot;
  }

  public joinTeamByCode(params: {
    uid: string;
    username: string;
    code: unknown;
  }): { team: TeamSnapshot; alreadyMember: boolean } {
    const code = normalizeTeamCode(params.code);
    if (!TEAM_CODE_RE.test(code)) {
      throw new TeamRegistryError(
        'INVALID_FORMAT',
        'Team code must be 6 valid letters or numbers (excluding 0, O, 1, I).',
        400
      );
    }

    const activeId = this.activeTeamIdByCode.get(code);
    if (!activeId) {
      if (this.retiredCodes.has(code)) {
        throw new TeamRegistryError(
          'EXPIRED',
          'That team code has expired because the team session was closed.',
          410
        );
      }
      throw new TeamRegistryError(
        'NOT_FOUND',
        'No active team found with that code. Double-check and try again.',
        404
      );
    }

    const team = this.teamsById.get(activeId);
    if (!team || team.status !== 'active') {
      throw new TeamRegistryError(
        'EXPIRED',
        'That team session is no longer active.',
        410
      );
    }

    if (team.removedUids.has(params.uid) || team.bannedUids.includes(params.uid)) {
      throw new TeamRegistryError(
        'REMOVED',
        'You were removed or banned from this team.',
        403
      );
    }

    // Idempotent rejoin for an existing team member
    const existingMember = team.members.get(params.uid);
    if (existingMember) {
      existingMember.username = sanitizeText(params.username, 24) || existingMember.username;
      if (existingMember.connectionState === 'offline') {
        existingMember.connectionState = 'lobby';
      }
      this.activeTeamIdByUid.set(params.uid, team.teamId);
      const snapshot = this.toSnapshot(team);
      this.hooks.onUpdated?.(snapshot);
      return { team: snapshot, alreadyMember: true };
    }

    // Hard server-enforced cap: never allow more than maxPlayers (and never > 20)
    const cap = Math.min(MAX_TEAM_SIZE, team.maxPlayers);
    if (team.members.size >= cap) {
      throw new TeamRegistryError(
        'FULL',
        `This team is full (${cap}/${cap} players).`,
        409
      );
    }

    // Safely leave any different active team before joining the new one
    const prevTeamId = this.activeTeamIdByUid.get(params.uid);
    if (prevTeamId && prevTeamId !== team.teamId) {
      try {
        this.leaveTeam(prevTeamId, params.uid);
      } catch {
        this.activeTeamIdByUid.delete(params.uid);
      }
    }

    team.members.set(params.uid, {
      uid: params.uid,
      username: sanitizeText(params.username, 24) || 'Player',
      role: 'member',
      connectionState: 'lobby',
      joinedAt: Date.now(),
      dimension: 'overworld',
      hasLastPosition: false,
      lastX: 0,
      lastY: 42,
      lastZ: 0,
    });
    this.activeTeamIdByUid.set(params.uid, team.teamId);

    const snapshot = this.toSnapshot(team);
    this.hooks.onUpdated?.(snapshot);
    return { team: snapshot, alreadyMember: false };
  }

  public getTeamById(teamId: string): TeamSnapshot | null {
    const team = this.teamsById.get(teamId);
    if (!team || team.status !== 'active') return null;
    return this.toSnapshot(team);
  }

  public getTeamForUser(uid: string): TeamSnapshot | null {
    const teamId = this.activeTeamIdByUid.get(uid);
    if (!teamId) return null;
    return this.getTeamById(teamId);
  }

  public isAuthorizedMember(teamId: string, uid: string): boolean {
    const team = this.teamsById.get(teamId);
    if (!team || team.status !== 'active') return false;
    return team.members.has(uid) && !team.removedUids.has(uid) && !team.bannedUids.includes(uid);
  }

  public leaveTeam(teamId: string, uid: string): { closed: boolean; team: TeamSnapshot | null } {
    const team = this.teamsById.get(teamId);
    if (!team || team.status !== 'active') {
      throw new TeamRegistryError('NOT_FOUND', 'Team session not found or already closed.', 404);
    }
    if (!team.members.has(uid)) {
      throw new TeamRegistryError('NOT_IN_TEAM', 'You are not a member of this team.', 403);
    }

    const wasLeader = team.leaderUid === uid;
    team.members.delete(uid);
    if (this.activeTeamIdByUid.get(uid) === team.teamId) {
      this.activeTeamIdByUid.delete(uid);
    }

    if (team.members.size === 0) {
      this.retireTeam(team, 'All members left the team.');
      return { closed: true, team: null };
    }

    if (wasLeader) {
      this.promoteNextLeader(team);
    }

    const snapshot = this.toSnapshot(team);
    this.hooks.onUpdated?.(snapshot);
    return { closed: false, team: snapshot };
  }

  public kickMember(teamId: string, actorUid: string, targetUid: string): TeamSnapshot {
    const team = this.teamsById.get(teamId);
    if (!team || team.status !== 'active') {
      throw new TeamRegistryError('NOT_FOUND', 'Team session not found or already closed.', 404);
    }
    if (team.leaderUid !== actorUid) {
      throw new TeamRegistryError('NOT_LEADER', 'Only the Team Leader can remove members.', 403);
    }
    if (targetUid === actorUid) {
      throw new TeamRegistryError('TARGET_NOT_FOUND', 'Leaders cannot kick themselves. Leave or close the team instead.', 400);
    }
    const target = team.members.get(targetUid);
    if (!target) {
      throw new TeamRegistryError('TARGET_NOT_FOUND', 'Member not found in this team.', 404);
    }

    team.members.delete(targetUid);
    team.removedUids.add(targetUid);
    if (this.activeTeamIdByUid.get(targetUid) === team.teamId) {
      this.activeTeamIdByUid.delete(targetUid);
    }

    this.hooks.onMemberKicked?.(team.teamId, targetUid, 'Removed by the Team Leader.');
    const snapshot = this.toSnapshot(team);
    this.hooks.onUpdated?.(snapshot);
    return snapshot;
  }

  public transferLeadership(teamId: string, actorUid: string, targetUid: string): TeamSnapshot {
    const team = this.teamsById.get(teamId);
    if (!team || team.status !== 'active') {
      throw new TeamRegistryError('NOT_FOUND', 'Team session not found or already closed.', 404);
    }
    if (team.leaderUid !== actorUid) {
      throw new TeamRegistryError('NOT_LEADER', 'Only the Team Leader can transfer leadership.', 403);
    }
    if (!team.members.has(targetUid)) {
      throw new TeamRegistryError('TARGET_NOT_FOUND', 'Target member is not in this team.', 404);
    }
    if (targetUid === actorUid) {
      return this.toSnapshot(team);
    }

    for (const m of team.members.values()) {
      m.role = m.uid === targetUid ? 'leader' : 'member';
    }
    team.leaderUid = targetUid;

    const snapshot = this.toSnapshot(team);
    this.hooks.onUpdated?.(snapshot);
    return snapshot;
  }

  public closeTeam(teamId: string, actorUid: string): void {
    const team = this.teamsById.get(teamId);
    if (!team || team.status !== 'active') {
      throw new TeamRegistryError('ALREADY_CLOSED', 'Team session is already closed.', 410);
    }
    if (team.leaderUid !== actorUid) {
      throw new TeamRegistryError('NOT_LEADER', 'Only the Team Leader can close the team session.', 403);
    }
    this.retireTeam(team, 'The Team Leader closed the team session.');
  }

  public updateMemberConnection(
    teamId: string,
    uid: string,
    connectionState: TeamMemberConnection
  ): void {
    const team = this.teamsById.get(teamId);
    if (!team || team.status !== 'active') return;
    const member = team.members.get(uid);
    if (!member) return;
    if (member.connectionState === connectionState) return;
    member.connectionState = connectionState;
    this.emitUpdated(team);
  }

  public updateMemberPosition(
    teamId: string,
    uid: string,
    x: number,
    y: number,
    z: number,
    dimension: TeamDimensionId
  ): void {
    const team = this.teamsById.get(teamId);
    if (!team || team.status !== 'active') return;
    const member = team.members.get(uid);
    if (!member) return;
    member.lastX = x;
    member.lastY = y;
    member.lastZ = z;
    member.dimension = dimension;
    member.hasLastPosition = true;
  }

  public getMemberLastPosition(
    teamId: string,
    uid: string
  ): { x: number; y: number; z: number; dimension: TeamDimensionId } | null {
    const team = this.teamsById.get(teamId);
    if (!team || team.status !== 'active') return null;
    const member = team.members.get(uid);
    if (!member || !member.hasLastPosition) return null;
    return {
      x: member.lastX,
      y: member.lastY,
      z: member.lastZ,
      dimension: member.dimension,
    };
  }
}

export const sharedTeamRegistry = new TeamRegistry();
