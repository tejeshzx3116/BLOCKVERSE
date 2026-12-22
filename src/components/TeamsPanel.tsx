import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Crown,
  Globe,
  Lock,
  LogOut,
  Play,
  Plus,
  RefreshCw,
  ShieldX,
  UserMinus,
  Users,
  Wifi,
  WifiOff,
  XCircle,
} from 'lucide-react';
import {
  closeTeamOnServer,
  createTeamOnServer,
  fetchMyTeam,
  joinTeamByCodeOnServer,
  kickTeamMemberOnServer,
  leaveTeamOnServer,
  sanitizeTeamCodeInput,
  TeamDestinationKind,
  TeamSnapshotData,
  transferTeamLeaderOnServer,
} from '../game/multiplayer/teamService';
import type { PrivateWorldMeta, PublicServerListing } from '../game/multiplayer/worldRegistryService';
import type { UserProfileData } from '../game/multiplayer/socialService';

interface TeamsPanelProps {
  profile: UserProfileData;
  publicServers: PublicServerListing[];
  privateWorlds: PrivateWorldMeta[];
  activeTeam: TeamSnapshotData | null;
  onTeamChange: (team: TeamSnapshotData | null) => void;
  onLaunchTeam: (team: TeamSnapshotData) => void;
  onRequestCreatePrivateWorld: () => void;
  onStatusMessage: (msg: string) => void;
}

function connectionLabel(state: string): { text: string; tone: string } {
  if (state === 'connected') return { text: 'In World', tone: 'text-emerald-300' };
  if (state === 'reconnecting') return { text: 'Reconnecting…', tone: 'text-amber-300' };
  if (state === 'offline') return { text: 'Offline', tone: 'text-slate-400' };
  return { text: 'Lobby', tone: 'text-sky-300' };
}

export const TeamsPanel: React.FC<TeamsPanelProps> = ({
  profile,
  publicServers,
  privateWorlds,
  activeTeam,
  onTeamChange,
  onLaunchTeam,
  onRequestCreatePrivateWorld,
  onStatusMessage,
}) => {
  const [joinCode, setJoinCode] = useState('');
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [destKind, setDestKind] = useState<TeamDestinationKind>('public');
  const [selectedPublicId, setSelectedPublicId] = useState<string>('');
  const [selectedPrivateId, setSelectedPrivateId] = useState<string>('');
  const [teamMaxPlayers, setTeamMaxPlayers] = useState<number>(20);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!selectedPublicId && publicServers.length > 0) {
      setSelectedPublicId(publicServers[0].id);
    }
  }, [publicServers, selectedPublicId]);

  useEffect(() => {
    if (!selectedPrivateId && privateWorlds.length > 0) {
      setSelectedPrivateId(privateWorlds[0].worldId);
    }
  }, [privateWorlds, selectedPrivateId]);

  const handleRefresh = async () => {
    setBusy(true);
    setErrorMsg('');
    try {
      const latest = await fetchMyTeam();
      onTeamChange(latest);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to refresh team status.');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrorMsg('');
    try {
      if (destKind === 'public') {
        const srv = publicServers.find((s) => s.id === selectedPublicId) || publicServers[0];
        if (!srv) {
          setErrorMsg('No public server available right now.');
          return;
        }
        const team = await createTeamOnServer({
          username: profile.username,
          destinationKind: 'public',
          worldId: srv.id,
          maxPlayers: teamMaxPlayers,
        });
        onTeamChange(team);
        setShowCreateForm(false);
        onStatusMessage(`Team created! Share code ${team.code} with up to ${team.maxPlayers} players.`);
      } else {
        const pw = privateWorlds.find((w) => w.worldId === selectedPrivateId);
        if (!pw) {
          setErrorMsg('Create or pick a Private World first.');
          return;
        }
        const team = await createTeamOnServer({
          username: profile.username,
          destinationKind: 'private',
          worldId: pw.worldId,
          worldName: pw.name,
          seed: pw.seed,
          gameMode: pw.gameMode,
          pvpEnabled: pw.pvpEnabled,
          difficulty: pw.difficulty,
          maxPlayers: teamMaxPlayers,
          ownerUid: pw.ownerUid,
          moderatorUids: pw.moderatorUids,
          bannedUids: pw.bannedUids,
        });
        onTeamChange(team);
        setShowCreateForm(false);
        onStatusMessage(`Team linked to "${pw.name}"! Code: ${team.code}`);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not create team.');
    } finally {
      setBusy(false);
    }
  };

  const handleJoinTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = sanitizeTeamCodeInput(joinCode);
    if (cleaned.length !== 6) {
      setErrorMsg('Enter a valid 6-character team code (letters and numbers, excluding 0, O, 1, I).');
      return;
    }
    setBusy(true);
    setErrorMsg('');
    try {
      const { team, alreadyMember } = await joinTeamByCodeOnServer(profile.username, cleaned);
      onTeamChange(team);
      setJoinCode('');
      onStatusMessage(
        alreadyMember
          ? `Reconnected to team ${team.code} (${team.worldName}).`
          : `Joined team ${team.code}! Launching ${team.worldName}…`
      );
      onLaunchTeam(team);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to join that team.');
    } finally {
      setBusy(false);
    }
  };

  const handleCopyCode = (code: string) => {
    void navigator.clipboard?.writeText(code).catch(() => {});
    setCopied(true);
    onStatusMessage(`Copied team code ${code}.`);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const handleLeave = async () => {
    if (!activeTeam) return;
    setBusy(true);
    setErrorMsg('');
    try {
      const res = await leaveTeamOnServer(activeTeam.teamId);
      onTeamChange(null);
      onStatusMessage(res.closed ? 'Team closed and code retired.' : 'You left the team.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not leave team.');
    } finally {
      setBusy(false);
    }
  };

  const handleKick = async (targetUid: string, targetName: string) => {
    if (!activeTeam) return;
    setBusy(true);
    setErrorMsg('');
    try {
      const updated = await kickTeamMemberOnServer(activeTeam.teamId, targetUid);
      onTeamChange(updated);
      onStatusMessage(`Removed ${targetName} from the team.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not remove member.');
    } finally {
      setBusy(false);
    }
  };

  const handleTransfer = async (targetUid: string, targetName: string) => {
    if (!activeTeam) return;
    setBusy(true);
    setErrorMsg('');
    try {
      const updated = await transferTeamLeaderOnServer(activeTeam.teamId, targetUid);
      onTeamChange(updated);
      onStatusMessage(`Transferred Team Leader role to ${targetName}.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not transfer leadership.');
    } finally {
      setBusy(false);
    }
  };

  const handleCloseTeam = async () => {
    if (!activeTeam) return;
    setBusy(true);
    setErrorMsg('');
    try {
      await closeTeamOnServer(activeTeam.teamId);
      onTeamChange(null);
      onStatusMessage('Team session closed and team code expired safely.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not close team.');
    } finally {
      setBusy(false);
    }
  };

  if (activeTeam) {
    const isLeader = activeTeam.leaderUid === profile.uid;
    const onlineCount = activeTeam.members.filter(
      (m) => m.connectionState === 'connected' || m.connectionState === 'lobby'
    ).length;

    return (
      <div className="space-y-3">
        {errorMsg && (
          <div className="rounded-lg border border-rose-400/35 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
            {errorMsg}
          </div>
        )}

        {/* Active Team Header & Code Display */}
        <div className="grid grid-cols-1 gap-3 rounded-xl border border-emerald-400/30 bg-emerald-500/[0.06] p-3.5 sm:grid-cols-[1fr_auto] sm:items-center">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold tracking-wider text-emerald-300 uppercase">
                {activeTeam.destinationKind === 'public' ? (
                  <Globe className="h-3 w-3" />
                ) : (
                  <Lock className="h-3 w-3" />
                )}
                {activeTeam.destinationKind === 'public' ? 'Public Server' : 'Private World'}
              </span>
              <span className="font-mono-num text-[11px] font-semibold text-slate-300">
                {activeTeam.members.length}/{activeTeam.maxPlayers} players
              </span>
              <span className="inline-flex items-center gap-1 text-[11px] text-emerald-300">
                <Wifi className="h-3 w-3" />
                {onlineCount} ready
              </span>
            </div>
            <h3 className="font-display mt-1 truncate text-base font-bold text-white">
              {activeTeam.worldName}
            </h3>
            <p className="text-[11px] text-slate-400">
              {activeTeam.gameMode.toUpperCase()} · {activeTeam.pvpEnabled ? 'PvP On' : 'PvE'} ·{' '}
              {activeTeam.difficulty} · Code active until team closes
            </p>
          </div>

          <div className="flex flex-col items-stretch gap-2 sm:items-end">
            <div className="flex items-center gap-2 rounded-lg border border-emerald-400/40 bg-black/55 px-3 py-2">
              <span className="text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
                Code
              </span>
              <span
                data-testid="active-team-code"
                className="font-mono-num text-lg font-bold tracking-[0.22em] text-emerald-300"
              >
                {activeTeam.code}
              </span>
              <button
                type="button"
                onClick={() => handleCopyCode(activeTeam.code)}
                className="flex min-h-[34px] items-center gap-1 rounded-md bg-emerald-500/20 px-2.5 text-[11px] font-bold text-emerald-200 transition hover:bg-emerald-500/35"
              >
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Copied' : 'Copy Code'}
              </button>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => void handleRefresh()}
                disabled={busy}
                aria-label="Refresh team"
                className="flex h-10 w-10 items-center justify-center rounded-lg bg-white/10 text-slate-200 hover:bg-white/20 disabled:opacity-40"
              >
                <RefreshCw className={`h-4 w-4 ${busy ? 'animate-spin' : ''}`} />
              </button>
              <button
                type="button"
                onClick={() => onLaunchTeam(activeTeam)}
                className="flex h-10 flex-1 items-center justify-center gap-1.5 rounded-lg bg-emerald-500 px-4 text-xs font-bold text-slate-950 transition hover:bg-emerald-400"
              >
                <Play className="h-3.5 w-3.5" />
                Enter Shared World
              </button>
            </div>
          </div>
        </div>

        {/* Members Grid (landscape mobile friendly) */}
        <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
          <div className="mb-2 flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-xs font-bold tracking-wide text-slate-200 uppercase">
              <Users className="h-3.5 w-3.5 text-emerald-400" />
              Team Members ({activeTeam.members.length}/{activeTeam.maxPlayers})
            </span>
            {isLeader && (
              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-300">
                <Crown className="h-3 w-3" />
                You are Leader
              </span>
            )}
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {activeTeam.members.map((m) => {
              const status = connectionLabel(m.connectionState);
              const isMe = m.uid === profile.uid;
              return (
                <div
                  key={m.uid}
                  className="flex items-center justify-between gap-2 rounded-lg border border-white/5 bg-black/35 px-3 py-2"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      {m.role === 'leader' && <Crown className="h-3.5 w-3.5 shrink-0 text-amber-300" />}
                      <span className="truncate text-xs font-bold text-white">{m.username}</span>
                      {isMe && <span className="text-[10px] text-emerald-400">(you)</span>}
                    </div>
                    <div className="mt-0.5 flex items-center gap-2 text-[10px]">
                      <span className={`font-semibold ${status.tone}`}>{status.text}</span>
                      <span className="text-slate-500">·</span>
                      <span className="text-slate-400 uppercase">{m.dimension}</span>
                    </div>
                  </div>
                  {isLeader && !isMe && (
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => void handleTransfer(m.uid, m.username)}
                        disabled={busy}
                        title="Transfer Leadership"
                        className="flex h-8 items-center gap-1 rounded bg-amber-500/15 px-2 text-[10px] font-semibold text-amber-200 hover:bg-amber-500/30"
                      >
                        <Crown className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleKick(m.uid, m.username)}
                        disabled={busy}
                        title="Remove member"
                        className="flex h-8 items-center gap-1 rounded bg-rose-500/15 px-2 text-[10px] font-semibold text-rose-200 hover:bg-rose-500/30"
                      >
                        <UserMinus className="h-3 w-3" />
                        Remove
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => void handleLeave()}
            disabled={busy}
            className="flex min-h-[40px] items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-4 text-xs font-semibold text-slate-200 hover:bg-white/15 disabled:opacity-40"
          >
            <LogOut className="h-3.5 w-3.5" />
            Leave Team
          </button>
          {isLeader && (
            <button
              type="button"
              onClick={() => void handleCloseTeam()}
              disabled={busy}
              className="flex min-h-[40px] items-center gap-1.5 rounded-lg border border-rose-400/35 bg-rose-500/15 px-4 text-xs font-bold text-rose-200 hover:bg-rose-500/30 disabled:opacity-40"
            >
              <XCircle className="h-3.5 w-3.5" />
              Close Team &amp; Expire Code
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {errorMsg && (
        <div className="flex items-start gap-2 rounded-lg border border-rose-400/35 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
          <ShieldX className="mt-0.5 h-4 w-4 shrink-0 text-rose-300" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Split Landscape Grid: Join Team Code + Create Team */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {/* Join Team Card */}
        <form
          onSubmit={(e) => void handleJoinTeam(e)}
          className="flex flex-col justify-between rounded-xl border border-white/10 bg-white/[0.03] p-4"
        >
          <div>
            <h3 className="font-display text-sm font-bold text-white">JOIN TEAM</h3>
            <p className="mt-1 text-xs text-slate-400">
              Enter your friend&apos;s unique 6-character team code to travel straight into their exact world session.
            </p>
            <div className="mt-3">
              <label className="mb-1 block text-[10px] font-bold tracking-wider text-slate-400 uppercase">
                Enter Team Code
              </label>
              <input
                value={joinCode}
                onChange={(e) => {
                  setErrorMsg('');
                  setJoinCode(sanitizeTeamCodeInput(e.target.value));
                }}
                placeholder="ABC234"
                maxLength={6}
                autoCapitalize="characters"
                autoCorrect="off"
                spellCheck={false}
                className="font-mono-num w-full rounded-lg border border-white/15 bg-black/45 px-3 py-2.5 text-center text-lg font-bold tracking-[0.28em] text-emerald-300 uppercase placeholder-slate-600 focus:border-emerald-400 focus:outline-none"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={busy || joinCode.length !== 6}
            className="mt-4 flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg bg-emerald-500 text-xs font-bold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-40"
          >
            {busy ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
            Join Team
          </button>
        </form>

        {/* Create Team Card */}
        <div className="flex flex-col justify-between rounded-xl border border-emerald-400/25 bg-emerald-500/[0.05] p-4">
          <div>
            <h3 className="font-display text-sm font-bold text-white">CREATE TEAM</h3>
            <p className="mt-1 text-xs text-slate-300">
              Generate a globally unique 6-character code on the server for up to <span className="font-bold text-emerald-300">20 players</span>. Works for both Private Worlds and Public Servers.
            </p>
            <div className="mt-3 flex flex-wrap gap-2 text-[11px] text-slate-300">
              <span className="rounded bg-black/40 px-2 py-1">Unique server code</span>
              <span className="rounded bg-black/40 px-2 py-1">Expires on close</span>
              <span className="rounded bg-black/40 px-2 py-1">Max 20 players</span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setErrorMsg('');
              setShowCreateForm(!showCreateForm);
            }}
            className="mt-4 flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg bg-white/15 text-xs font-bold text-white transition hover:bg-white/25"
          >
            <Plus className="h-4 w-4" />
            {showCreateForm ? 'Hide Setup' : 'Create Team'}
          </button>
        </div>
      </div>

      {/* Expandable Create Team Destination Form */}
      {showCreateForm && (
        <form
          onSubmit={(e) => void handleCreateTeam(e)}
          className="space-y-3 rounded-xl border border-emerald-400/35 bg-[#0b1015] p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="font-display text-xs font-bold tracking-wider text-emerald-300 uppercase">
              Choose Shared World Destination
            </h4>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => setDestKind('public')}
                className={`flex min-h-[34px] items-center gap-1.5 rounded-lg px-3 text-xs font-bold ${
                  destKind === 'public'
                    ? 'bg-emerald-500 text-slate-950'
                    : 'bg-white/10 text-slate-300'
                }`}
              >
                <Globe className="h-3.5 w-3.5" />
                Public Server
              </button>
              <button
                type="button"
                onClick={() => setDestKind('private')}
                className={`flex min-h-[34px] items-center gap-1.5 rounded-lg px-3 text-xs font-bold ${
                  destKind === 'private'
                    ? 'bg-emerald-500 text-slate-950'
                    : 'bg-white/10 text-slate-300'
                }`}
              >
                <Lock className="h-3.5 w-3.5" />
                Private World
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-[1fr_160px]">
            {destKind === 'public' ? (
              <select
                value={selectedPublicId}
                onChange={(e) => setSelectedPublicId(e.target.value)}
                className="min-h-[40px] rounded-lg border border-white/15 bg-[#0e1318] px-3 text-xs text-white focus:border-emerald-400 focus:outline-none"
              >
                {publicServers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.gameMode.toUpperCase()} · {s.onlinePlayers}/{s.maxPlayers})
                  </option>
                ))}
              </select>
            ) : privateWorlds.length > 0 ? (
              <select
                value={selectedPrivateId}
                onChange={(e) => setSelectedPrivateId(e.target.value)}
                className="min-h-[40px] rounded-lg border border-white/15 bg-[#0e1318] px-3 text-xs text-white focus:border-emerald-400 focus:outline-none"
              >
                {privateWorlds.map((w) => (
                  <option key={w.worldId} value={w.worldId}>
                    {w.name} ({w.gameMode.toUpperCase()} · Day {w.dayCount})
                  </option>
                ))}
              </select>
            ) : (
              <div className="flex min-h-[40px] items-center justify-between gap-2 rounded-lg border border-amber-400/30 bg-amber-500/10 px-3 text-xs text-amber-200">
                <span className="flex items-center gap-1.5">
                  <WifiOff className="h-3.5 w-3.5" />
                  No private worlds yet
                </span>
                <button
                  type="button"
                  onClick={onRequestCreatePrivateWorld}
                  className="rounded bg-amber-400 px-2.5 py-1 text-[11px] font-bold text-slate-950"
                >
                  Create World
                </button>
              </div>
            )}

            <select
              value={teamMaxPlayers}
              onChange={(e) => setTeamMaxPlayers(Number(e.target.value))}
              className="min-h-[40px] rounded-lg border border-white/15 bg-[#0e1318] px-3 text-xs text-white focus:border-emerald-400 focus:outline-none"
            >
              {[2, 4, 6, 8, 12, 16, 20].map((n) => (
                <option key={n} value={n}>
                  Up to {n} players
                </option>
              ))}
            </select>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              className="min-h-[38px] rounded-lg bg-white/10 px-4 text-xs text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy || (destKind === 'private' && privateWorlds.length === 0)}
              className="flex min-h-[38px] items-center gap-1.5 rounded-lg bg-emerald-500 px-5 text-xs font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-40"
            >
              {busy ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
              Generate Unique Code
            </button>
          </div>
        </form>
      )}
    </div>
  );
};
