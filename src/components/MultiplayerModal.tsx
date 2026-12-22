import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  Globe,
  Lock,
  Plus,
  Search,
  Copy,
  RefreshCw,
  Trash2,
  UserPlus,
  Play,
  Users,
  Sparkles,
} from 'lucide-react';
import {
  createPrivateWorld,
  deletePrivateWorld,
  fetchPublicServers,
  joinPrivateWorldByCode,
  listMyPrivateWorlds,
  PrivateWorldMeta,
  PublicServerListing,
  rotateWorldInviteCode,
} from '../game/multiplayer/worldRegistryService';
import {
  FriendshipRecord,
  loadFriendships,
  sendWorldInviteDoc,
  UserProfileData,
} from '../game/multiplayer/socialService';
import { fetchMyTeam, TeamSnapshotData } from '../game/multiplayer/teamService';
import { TeamsPanel } from './TeamsPanel';

export interface ActiveMpLaunch {
  isPublic: boolean;
  worldId: string;
  worldName: string;
  seed: number;
  gameMode: 'survival' | 'creative';
  pvpEnabled: boolean;
  difficulty: 'peaceful' | 'normal' | 'hard';
  maxPlayers: number;
  ownerUid?: string;
  moderatorUids?: string[];
  bannedUids?: string[];
  inviteCode?: string;
  teamId?: string;
  teamCode?: string;
}

interface MultiplayerModalProps {
  open: boolean;
  profile: UserProfileData | null;
  initialJoinCode?: string;
  activeTeam?: TeamSnapshotData | null;
  onTeamChange?: (team: TeamSnapshotData | null) => void;
  onLaunchMultiplayer: (launch: ActiveMpLaunch) => void;
  onInvitePing?: (toUid: string, worldId: string, worldName: string, inviteCode: string) => void;
  onRequireAuth: () => void;
  onClose: () => void;
}

type MpTab = 'public' | 'private' | 'teams';

export const MultiplayerModal: React.FC<MultiplayerModalProps> = ({
  open,
  profile,
  initialJoinCode,
  activeTeam,
  onTeamChange,
  onLaunchMultiplayer,
  onInvitePing,
  onRequireAuth,
  onClose,
}) => {
  const [tab, setTab] = useState<MpTab>('public');
  const [localTeam, setLocalTeam] = useState<TeamSnapshotData | null>(activeTeam || null);
  const currentTeam = onTeamChange ? (activeTeam ?? null) : localTeam;
  const setCurrentTeam = (next: TeamSnapshotData | null) => {
    setLocalTeam(next);
    onTeamChange?.(next);
  };
  const [publicServers, setPublicServers] = useState<PublicServerListing[]>([]);
  const [serverQuery, setServerQuery] = useState('');
  const [modeFilter, setModeFilter] = useState<'all' | 'survival' | 'creative'>('all');

  const [privateWorlds, setPrivateWorlds] = useState<PrivateWorldMeta[]>([]);
  const [friends, setFriends] = useState<FriendshipRecord[]>([]);
  const [joinCode, setJoinCode] = useState(initialJoinCode || '');
  const [showCreate, setShowCreate] = useState(false);
  const [createName, setCreateName] = useState('');
  const [createDesc, setCreateDesc] = useState('');
  const [createMode, setCreateMode] = useState<'survival' | 'creative'>('survival');
  const [createPvp, setCreatePvp] = useState(false);
  const [createDiff, setCreateDiff] = useState<'peaceful' | 'normal' | 'hard'>('normal');
  const [createMax, setCreateMax] = useState(20);
  const [inviteWorld, setInviteWorld] = useState<PrivateWorldMeta | null>(null);
  const [statusMsg, setStatusMsg] = useState('');
  const [loading, setLoading] = useState(false);

  const loadServers = async () => {
    setLoading(true);
    try {
      const list = await fetchPublicServers();
      setPublicServers(list);
    } finally {
      setLoading(false);
    }
  };

  const loadPrivate = async () => {
    if (!profile) return;
    try {
      const [ws, fr, tm] = await Promise.all([
        listMyPrivateWorlds(profile.uid),
        loadFriendships(profile.uid),
        fetchMyTeam().catch(() => null),
      ]);
      setPrivateWorlds(ws);
      setFriends(fr);
      setCurrentTeam(tm);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Could not load private worlds.');
    }
  };

  useEffect(() => {
    if (!open) return;
    setStatusMsg('');
    void loadServers();
    if (profile) void loadPrivate();
    if (initialJoinCode) {
      setTab('private');
      setJoinCode(initialJoinCode);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, profile?.uid, initialJoinCode]);

  const filteredServers = useMemo(() => {
    const q = serverQuery.trim().toLowerCase();
    return publicServers.filter((s) => {
      if (modeFilter !== 'all' && s.gameMode !== modeFilter) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.description.toLowerCase().includes(q) ||
        s.biomeFocus.toLowerCase().includes(q) ||
        s.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [publicServers, serverQuery, modeFilter]);

  if (!open) return null;

  const ensureAuth = (): boolean => {
    if (!profile) {
      onClose();
      onRequireAuth();
      return false;
    }
    return true;
  };

  const handleJoinPublic = (s: PublicServerListing) => {
    if (!ensureAuth()) return;
    onLaunchMultiplayer({
      isPublic: true,
      worldId: s.id,
      worldName: s.name,
      seed: s.seed,
      gameMode: s.gameMode,
      pvpEnabled: s.pvpEnabled,
      difficulty: s.difficulty,
      maxPlayers: s.maxPlayers,
    });
    onClose();
  };

  const handleCreatePrivate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ensureAuth() || !profile) return;
    setLoading(true);
    setStatusMsg('');
    try {
      const world = await createPrivateWorld(profile, {
        name: createName || `${profile.username}'s World`,
        description: createDesc,
        gameMode: createMode,
        pvpEnabled: createPvp,
        difficulty: createDiff,
        maxPlayers: createMax,
      });
      setShowCreate(false);
      setCreateName('');
      setCreateDesc('');
      await loadPrivate();
      setStatusMsg(`Created "${world.name}" · Invite code: ${world.inviteCode}`);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Could not create world.');
    } finally {
      setLoading(false);
    }
  };

  const handleJoinByCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ensureAuth() || !profile) return;
    setLoading(true);
    setStatusMsg('');
    try {
      const meta = await joinPrivateWorldByCode(profile, joinCode);
      setJoinCode('');
      await loadPrivate();
      onLaunchMultiplayer({
        isPublic: false,
        worldId: meta.worldId,
        worldName: meta.name,
        seed: meta.seed,
        gameMode: meta.gameMode,
        pvpEnabled: meta.pvpEnabled,
        difficulty: meta.difficulty,
        maxPlayers: meta.maxPlayers,
        ownerUid: meta.ownerUid,
        moderatorUids: meta.moderatorUids,
        bannedUids: meta.bannedUids,
        inviteCode: meta.inviteCode,
      });
      onClose();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Invalid invite code.');
    } finally {
      setLoading(false);
    }
  };

  const handleCopyCode = (code: string) => {
    void navigator.clipboard?.writeText(code).catch(() => {});
    setStatusMsg(`Copied invite code ${code}.`);
  };

  const handleRotateCode = async (world: PrivateWorldMeta) => {
    const next = await rotateWorldInviteCode(world);
    await loadPrivate();
    setStatusMsg(`New invite code for "${world.name}": ${next}`);
  };

  const handleInviteFriend = async (world: PrivateWorldMeta, friend: FriendshipRecord) => {
    if (!profile) return;
    await sendWorldInviteDoc(profile, friend.friendUid, world.worldId, world.name, world.inviteCode);
    onInvitePing?.(friend.friendUid, world.worldId, world.name, world.inviteCode);
    setStatusMsg(`Invited ${friend.friendUsername} to ${world.name}.`);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-2 backdrop-blur-sm sm:p-4">
      <div className="flex h-full max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-white/10 bg-[#0e1318]/95 text-slate-100 shadow-2xl">
        <header className="flex shrink-0 items-center justify-between border-b border-white/10 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <Globe className="h-5 w-5 text-emerald-400" />
            <div>
              <h2 className="font-display text-base font-bold tracking-wide text-white">MULTIPLAYER</h2>
              <p className="text-[11px] text-slate-400">
                {profile ? `Playing as ${profile.username}` : 'Sign in to join online worlds'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                void loadServers();
                if (profile) void loadPrivate();
              }}
              aria-label="Refresh"
              className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/5 text-slate-300 hover:bg-white/15"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              onClick={onClose}
              aria-label="Close"
              className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/5 text-slate-300 hover:bg-white/15"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </header>

        {/* Primary Tabs */}
        <div className="flex shrink-0 gap-2 overflow-x-auto border-b border-white/10 bg-[#0b1015]/80 px-4 py-2.5">
          <button
            onClick={() => setTab('public')}
            className={`flex min-h-[40px] shrink-0 items-center gap-2 rounded-lg px-4 text-xs font-bold transition ${
              tab === 'public'
                ? 'bg-emerald-500 text-slate-950'
                : 'bg-white/5 text-slate-300 hover:bg-white/10'
            }`}
          >
            <Globe className="h-4 w-4" />
            Public Servers
          </button>
          <button
            onClick={() => setTab('private')}
            className={`flex min-h-[40px] shrink-0 items-center gap-2 rounded-lg px-4 text-xs font-bold transition ${
              tab === 'private'
                ? 'bg-emerald-500 text-slate-950'
                : 'bg-white/5 text-slate-300 hover:bg-white/10'
            }`}
          >
            <Lock className="h-4 w-4" />
            Private Worlds
          </button>
          <button
            onClick={() => setTab('teams')}
            className={`flex min-h-[40px] shrink-0 items-center gap-2 rounded-lg px-4 text-xs font-bold transition ${
              tab === 'teams'
                ? 'bg-emerald-500 text-slate-950'
                : 'bg-white/5 text-slate-300 hover:bg-white/10'
            }`}
          >
            <Users className="h-4 w-4" />
            Teams
            {currentTeam && (
              <span className="font-mono-num rounded bg-black/25 px-1.5 py-0.5 text-[10px]">
                {currentTeam.members.length}/{currentTeam.maxPlayers}
              </span>
            )}
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-4">
          {statusMsg && (
            <div className="mb-3 rounded-lg border border-emerald-400/25 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200">
              {statusMsg}
            </div>
          )}

          {tab === 'teams' ? (
            !profile ? (
              <div className="rounded-xl border border-white/10 bg-white/5 p-6 text-center">
                <Users className="mx-auto mb-2 h-7 w-7 text-emerald-400" />
                <p className="text-sm font-semibold text-white">Sign in required for Teams</p>
                <p className="mt-1 text-xs text-slate-400">
                  Create a unique 6-character team code or join a friend&apos;s shared world (up to 20 players).
                </p>
                <button
                  onClick={() => {
                    onClose();
                    onRequireAuth();
                  }}
                  className="mt-4 min-h-[42px] rounded-lg bg-emerald-500 px-5 text-xs font-bold text-slate-950 hover:bg-emerald-400"
                >
                  Sign In
                </button>
              </div>
            ) : (
              <TeamsPanel
                profile={profile}
                publicServers={publicServers}
                privateWorlds={privateWorlds}
                activeTeam={currentTeam}
                onTeamChange={setCurrentTeam}
                onLaunchTeam={(team) => {
                  onLaunchMultiplayer({
                    isPublic: team.destinationKind === 'public',
                    worldId: team.worldId,
                    worldName: team.worldName,
                    seed: team.seed,
                    gameMode: team.gameMode,
                    pvpEnabled: team.pvpEnabled,
                    difficulty: team.difficulty,
                    maxPlayers: team.maxPlayers,
                    ownerUid: team.ownerUid || undefined,
                    moderatorUids: team.moderatorUids,
                    bannedUids: team.bannedUids,
                    teamId: team.teamId,
                    teamCode: team.code,
                  });
                  onClose();
                }}
                onRequestCreatePrivateWorld={() => {
                  setTab('private');
                  setShowCreate(true);
                }}
                onStatusMessage={setStatusMsg}
              />
            )
          ) : tab === 'public' ? (
            <div className="space-y-4">
              {/* Search & filter bar */}
              <div className="flex flex-col gap-2 sm:flex-row">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    value={serverQuery}
                    onChange={(e) => setServerQuery(e.target.value)}
                    placeholder="Search servers, biomes, or tags…"
                    className="w-full rounded-lg border border-white/10 bg-white/5 py-2.5 pr-3 pl-9 text-xs text-white placeholder-slate-500 focus:border-emerald-400/60 focus:outline-none"
                  />
                </div>
                <div className="flex gap-1">
                  {(['all', 'survival', 'creative'] as const).map((m) => (
                    <button
                      key={m}
                      onClick={() => setModeFilter(m)}
                      className={`min-h-[40px] rounded-lg px-3 text-xs font-semibold capitalize transition ${
                        modeFilter === m
                          ? 'bg-white/15 text-white ring-1 ring-emerald-400/50'
                          : 'bg-white/5 text-slate-400 hover:text-white'
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>

              {/* Server list */}
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {filteredServers.map((s) => (
                  <div
                    key={s.id}
                    className={`flex flex-col justify-between rounded-xl border p-4 transition ${
                      s.featured
                        ? 'border-emerald-400/30 bg-emerald-500/[0.06]'
                        : 'border-white/10 bg-white/[0.03]'
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-1.5">
                            {s.featured && <Sparkles className="h-3.5 w-3.5 text-emerald-400" />}
                            <h3 className="font-display text-sm font-bold text-white">{s.name}</h3>
                          </div>
                          <p className="mt-1 text-[11px] text-slate-400">
                            {s.gameMode.toUpperCase()} · {s.pvpEnabled ? 'PvP On' : 'PvE'} · {s.biomeFocus} · {s.region}
                          </p>
                        </div>
                        <span className="font-mono-num shrink-0 text-xs font-semibold text-emerald-300">
                          {s.onlinePlayers}/{s.maxPlayers}
                        </span>
                      </div>
                      <p className="mt-2.5 text-xs leading-relaxed text-slate-300">{s.description}</p>
                    </div>
                    <div className="mt-4 flex items-center justify-between border-t border-white/10 pt-3">
                      <span className="text-[11px] text-slate-400">
                        {s.status === 'full' ? 'Full' : 'Online'} · {s.difficulty}
                      </span>
                      <button
                        onClick={() => handleJoinPublic(s)}
                        disabled={s.status === 'full'}
                        className="flex min-h-[38px] items-center gap-1.5 rounded-lg bg-emerald-500 px-4 text-xs font-bold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-40"
                      >
                        <Play className="h-3.5 w-3.5" />
                        Join
                      </button>
                    </div>
                  </div>
                ))}
              </div>
              {filteredServers.length === 0 && (
                <p className="py-8 text-center text-xs text-slate-400">
                  No servers match your search.
                </p>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {!profile ? (
                <div className="rounded-xl border border-white/10 bg-white/5 p-6 text-center">
                  <Lock className="mx-auto mb-2 h-7 w-7 text-emerald-400" />
                  <p className="text-sm font-semibold text-white">Sign in required for Private Worlds</p>
                  <p className="mt-1 text-xs text-slate-400">
                    Create persistent invite-only worlds with your friends.
                  </p>
                  <button
                    onClick={() => {
                      onClose();
                      onRequireAuth();
                    }}
                    className="mt-4 min-h-[42px] rounded-lg bg-emerald-500 px-5 text-xs font-bold text-slate-950 hover:bg-emerald-400"
                  >
                    Sign In
                  </button>
                </div>
              ) : (
                <>
                  {/* Join by 6-char code + Create button */}
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <form onSubmit={(e) => void handleJoinByCode(e)} className="flex flex-1 gap-2">
                      <input
                        value={joinCode}
                        onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                        placeholder="6-char invite code"
                        maxLength={6}
                        className="font-mono-num min-w-0 flex-1 rounded-lg border border-white/10 bg-white/5 px-3 py-2.5 text-xs tracking-widest text-white uppercase placeholder-slate-500 focus:border-emerald-400/60 focus:outline-none"
                      />
                      <button
                        type="submit"
                        disabled={loading || joinCode.trim().length !== 6}
                        className="min-h-[40px] rounded-lg bg-white/15 px-4 text-xs font-bold text-white hover:bg-white/25 disabled:opacity-40"
                      >
                        Join Code
                      </button>
                    </form>
                    <button
                      onClick={() => setShowCreate(!showCreate)}
                      className="flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg bg-emerald-500 px-4 text-xs font-bold text-slate-950 hover:bg-emerald-400"
                    >
                      <Plus className="h-4 w-4" />
                      Create World
                    </button>
                  </div>

                  {/* Create World Form */}
                  {showCreate && (
                    <form
                      onSubmit={(e) => void handleCreatePrivate(e)}
                      className="space-y-3 rounded-xl border border-emerald-400/30 bg-emerald-500/[0.06] p-4"
                    >
                      <h3 className="font-display text-xs font-bold tracking-wider text-emerald-300 uppercase">
                        New Private World
                      </h3>
                      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                        <input
                          value={createName}
                          onChange={(e) => setCreateName(e.target.value)}
                          placeholder="World Name"
                          required
                          maxLength={48}
                          className="rounded-lg border border-white/15 bg-black/40 px-3 py-2 text-xs text-white focus:border-emerald-400 focus:outline-none"
                        />
                        <input
                          value={createDesc}
                          onChange={(e) => setCreateDesc(e.target.value)}
                          placeholder="Short description (optional)"
                          maxLength={200}
                          className="rounded-lg border border-white/15 bg-black/40 px-3 py-2 text-xs text-white focus:border-emerald-400 focus:outline-none"
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                        <select
                          value={createMode}
                          onChange={(e) => setCreateMode(e.target.value as 'survival' | 'creative')}
                          className="rounded-lg border border-white/15 bg-[#0e1318] px-2.5 py-2 text-xs text-white"
                        >
                          <option value="survival">Survival</option>
                          <option value="creative">Creative</option>
                        </select>
                        <select
                          value={createDiff}
                          onChange={(e) => setCreateDiff(e.target.value as 'peaceful' | 'normal' | 'hard')}
                          className="rounded-lg border border-white/15 bg-[#0e1318] px-2.5 py-2 text-xs text-white"
                        >
                          <option value="peaceful">Peaceful</option>
                          <option value="normal">Normal</option>
                          <option value="hard">Hard</option>
                        </select>
                        <select
                          value={createMax}
                          onChange={(e) => setCreateMax(Number(e.target.value))}
                          className="rounded-lg border border-white/15 bg-[#0e1318] px-2.5 py-2 text-xs text-white"
                        >
                          {[2, 4, 6, 8, 12, 16, 20].map((n) => (
                            <option key={n} value={n}>{n} Players</option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => setCreatePvp(!createPvp)}
                          className={`rounded-lg border px-2.5 py-2 text-xs font-semibold ${
                            createPvp
                              ? 'border-amber-400/50 bg-amber-500/20 text-amber-200'
                              : 'border-white/15 bg-black/40 text-slate-300'
                          }`}
                        >
                          PvP: {createPvp ? 'ON' : 'OFF'}
                        </button>
                      </div>
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setShowCreate(false)}
                          className="min-h-[38px] rounded-lg bg-white/10 px-4 text-xs text-slate-300"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          disabled={loading}
                          className="min-h-[38px] rounded-lg bg-emerald-500 px-5 text-xs font-bold text-slate-950"
                        >
                          Create
                        </button>
                      </div>
                    </form>
                  )}

                  {/* World List */}
                  <div className="space-y-2.5">
                    {privateWorlds.length === 0 ? (
                      <p className="py-8 text-center text-xs text-slate-400">
                        You haven&apos;t joined or created any private worlds yet.
                      </p>
                    ) : (
                      privateWorlds.map((w) => {
                        const isOwner = w.ownerUid === profile.uid;
                        return (
                          <div
                            key={w.worldId}
                            className="flex flex-col gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-4 sm:flex-row sm:items-center sm:justify-between"
                          >
                            <div className="min-w-0">
                              <h3 className="font-display text-sm font-bold text-white">{w.name}</h3>
                              <p className="mt-0.5 text-[11px] text-slate-400">
                                {w.gameMode.toUpperCase()} · {w.pvpEnabled ? 'PvP' : 'PvE'} · Day {w.dayCount} · {w.memberUids.length}/{w.maxPlayers} members · Owner: {w.ownerUsername}
                              </p>
                              <div className="mt-1.5 flex items-center gap-2 text-xs">
                                <span className="font-mono-num rounded bg-black/50 px-2 py-0.5 tracking-widest text-emerald-300">
                                  {w.inviteCode}
                                </span>
                                <button
                                  onClick={() => handleCopyCode(w.inviteCode)}
                                  className="text-slate-400 hover:text-white"
                                  title="Copy code"
                                >
                                  <Copy className="h-3.5 w-3.5" />
                                </button>
                                {isOwner && (
                                  <button
                                    onClick={() => void handleRotateCode(w)}
                                    className="text-slate-400 hover:text-amber-300"
                                    title="Generate new invite code"
                                  >
                                    <RefreshCw className="h-3.5 w-3.5" />
                                  </button>
                                )}
                              </div>
                            </div>

                            <div className="flex shrink-0 items-center gap-2">
                              <button
                                onClick={() => setInviteWorld(inviteWorld?.worldId === w.worldId ? null : w)}
                                className="flex min-h-[38px] items-center gap-1 rounded-lg bg-white/10 px-3 text-xs font-semibold text-slate-200 hover:bg-white/20"
                              >
                                <UserPlus className="h-3.5 w-3.5" />
                                Invite
                              </button>
                              {isOwner && (
                                <button
                                  onClick={() => void deletePrivateWorld(w).then(loadPrivate)}
                                  title="Delete World"
                                  className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/5 text-slate-400 hover:bg-rose-500/20 hover:text-rose-300"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              )}
                              <button
                                onClick={() => {
                                  onLaunchMultiplayer({
                                    isPublic: false,
                                    worldId: w.worldId,
                                    worldName: w.name,
                                    seed: w.seed,
                                    gameMode: w.gameMode,
                                    pvpEnabled: w.pvpEnabled,
                                    difficulty: w.difficulty,
                                    maxPlayers: w.maxPlayers,
                                    ownerUid: w.ownerUid,
                                    moderatorUids: w.moderatorUids,
                                    bannedUids: w.bannedUids,
                                    inviteCode: w.inviteCode,
                                  });
                                  onClose();
                                }}
                                className="flex min-h-[38px] items-center gap-1.5 rounded-lg bg-emerald-500 px-4 text-xs font-bold text-slate-950 hover:bg-emerald-400"
                              >
                                <Play className="h-3.5 w-3.5" />
                                Play
                              </button>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>

                  {/* Friend Invite Sub-panel */}
                  {inviteWorld && (
                    <div className="rounded-xl border border-emerald-400/25 bg-black/40 p-3.5">
                      <div className="mb-2 flex items-center justify-between">
                        <span className="flex items-center gap-1.5 text-xs font-bold text-emerald-300">
                          <Users className="h-3.5 w-3.5" />
                          Invite friends to {inviteWorld.name}
                        </span>
                        <button onClick={() => setInviteWorld(null)} className="text-xs text-slate-400 hover:text-white">
                          Close
                        </button>
                      </div>
                      {friends.length === 0 ? (
                        <p className="text-xs text-slate-400">Add friends from the Friends menu to invite them directly.</p>
                      ) : (
                        <div className="flex flex-wrap gap-2">
                          {friends.map((f) => (
                            <button
                              key={f.pairId}
                              onClick={() => void handleInviteFriend(inviteWorld, f)}
                              className="min-h-[34px] rounded-lg border border-white/10 bg-white/5 px-3 text-xs font-semibold text-white hover:bg-emerald-500/25"
                            >
                              + {f.friendUsername}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
