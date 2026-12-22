import React, { useState } from 'react';
import {
  Camera,
  Hand,
  MessageSquare,
  Mic,
  MicOff,
  Users,
  X,
  Send,
  Shield,
  Ban,
  Flag,
  Volume2,
  VolumeX,
  LogOut,
  WifiOff,
  Copy,
  Check,
  Crown,
  UserMinus,
  XCircle,
} from 'lucide-react';
import type { ChatMessagePacket, RemotePlayerSnapshot } from '../game/multiplayer/mpClient';
import type { VoiceManager } from '../game/multiplayer/voiceManager';
import type { ReportCategory } from '../game/multiplayer/socialService';
import type { TeamSnapshotData } from '../game/multiplayer/teamService';

interface MultiplayerHudProps {
  worldName: string;
  isPublic: boolean;
  inviteCode?: string;
  connectionState: 'connected' | 'reconnecting' | 'disconnected';
  cameraMode: 'first' | 'third';
  players: RemotePlayerSnapshot[];
  mySessionId: string;
  myUid: string;
  chatMessages: ChatMessagePacket[];
  voiceManager: VoiceManager | null;
  onToggleCamera: () => void;
  onWave: () => void;
  onSendChat: (text: string, channel: 'world' | 'server' | 'private', toSessionId?: string) => void;
  onModAction: (action: 'kick' | 'ban' | 'mute' | 'unmute' | 'promote' | 'demote', targetSessionId: string) => void;
  onBlockPlayer: (uid: string, username: string) => void;
  onReportPlayer: (uid: string, username: string, category: ReportCategory, details: string) => void;
  onLeaveMultiplayer: () => void;
  activeTeam?: TeamSnapshotData | null;
  onLeaveTeam?: () => void;
  onKickTeamMember?: (targetUid: string) => void;
  onTransferTeamLeader?: (targetUid: string) => void;
  onCloseTeam?: () => void;
}

type OpenDrawer = null | 'chat' | 'voice' | 'players';

export const MultiplayerHud: React.FC<MultiplayerHudProps> = ({
  worldName,
  isPublic,
  inviteCode,
  connectionState,
  cameraMode,
  players,
  mySessionId,
  myUid,
  chatMessages,
  voiceManager,
  onToggleCamera,
  onWave,
  onSendChat,
  onModAction,
  onBlockPlayer,
  onReportPlayer,
  onLeaveMultiplayer,
  activeTeam,
  onLeaveTeam,
  onKickTeamMember,
  onTransferTeamLeader,
  onCloseTeam,
}) => {
  const [drawer, setDrawer] = useState<OpenDrawer>(null);
  const [codeCopied, setCodeCopied] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [pmTarget, setPmTarget] = useState<string>('');
  const [voiceActive, setVoiceActive] = useState(false);
  const [micMuted, setMicMuted] = useState(false);
  const [pttMode, setPttMode] = useState(false);
  const [proximity, setProximity] = useState(true);
  const [voiceError, setVoiceError] = useState('');
  const [reportTarget, setReportTarget] = useState<{ uid: string; username: string } | null>(null);
  const [reportCat, setReportCat] = useState<ReportCategory>('griefing');
  const [reportText, setReportText] = useState('');
  const [, forceTick] = useState(0);

  const me = players.find((p) => p.sessionId === mySessionId);
  const canModerate = me?.role === 'owner' || me?.role === 'moderator';
  const isTeamLeader = Boolean(activeTeam && activeTeam.leaderUid === myUid);
  const displayCode = activeTeam?.code || inviteCode;

  const handleCopyHudCode = () => {
    if (!displayCode) return;
    void navigator.clipboard?.writeText(displayCode).catch(() => {});
    setCodeCopied(true);
    window.setTimeout(() => setCodeCopied(false), 1600);
  };

  const handleToggleVoice = async () => {
    if (!voiceManager) return;
    setVoiceError('');
    if (voiceActive) {
      voiceManager.disable();
      setVoiceActive(false);
      return;
    }
    const res = await voiceManager.enable();
    if (!res.ok) {
      setVoiceError(res.error || 'Could not enable microphone.');
      return;
    }
    setVoiceActive(true);
    setMicMuted(false);
  };

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = chatInput.trim();
    if (!clean) return;
    if (pmTarget) {
      onSendChat(clean, 'private', pmTarget);
    } else {
      onSendChat(clean, isPublic ? 'server' : 'world');
    }
    setChatInput('');
  };

  const handleReportSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportTarget || !reportText.trim()) return;
    onReportPlayer(reportTarget.uid, reportTarget.username, reportCat, reportText);
    setReportTarget(null);
    setReportText('');
  };

  return (
    <>
      {/* Subtle Reconnecting Indicator */}
      {connectionState !== 'connected' && (
        <div className="pointer-events-none fixed top-14 left-1/2 z-40 flex -translate-x-1/2 items-center gap-2 rounded-lg border border-amber-400/40 bg-[#0e1318]/90 px-3.5 py-2 text-xs font-semibold text-amber-200 shadow-lg backdrop-blur-md">
          <WifiOff className="h-3.5 w-3.5" />
          <span>{connectionState === 'reconnecting' ? 'Reconnecting to server…' : 'Connection lost'}</span>
        </div>
      )}

      {/* Compact Top-Right Multiplayer Action Bar (>=44px Android landscape safe) */}
      <div className="fixed top-2.5 right-14 z-30 flex items-center gap-1.5">
        <button
          onClick={onToggleCamera}
          title={`Camera: ${cameraMode === 'first' ? 'First Person' : 'Third Person'}`}
          aria-label="Toggle camera perspective"
          className="flex h-11 min-w-[44px] items-center justify-center gap-1 rounded-lg border border-white/15 bg-[#0e1318]/78 px-2.5 text-[11px] font-bold text-slate-100 backdrop-blur-md transition hover:bg-[#1a2530]"
        >
          <Camera className="h-4 w-4 text-emerald-400" />
          <span className="hidden sm:inline">{cameraMode === 'first' ? '1P' : '3P'}</span>
        </button>

        <button
          onClick={onWave}
          title="Wave emote"
          aria-label="Wave emote"
          className="flex h-11 w-11 items-center justify-center rounded-lg border border-white/15 bg-[#0e1318]/78 text-slate-100 backdrop-blur-md transition hover:bg-[#1a2530]"
        >
          <Hand className="h-4 w-4 text-amber-300" />
        </button>

        <button
          onClick={() => setDrawer(drawer === 'chat' ? null : 'chat')}
          title="Chat"
          aria-label="Open chat"
          className={`flex h-11 w-11 items-center justify-center rounded-lg border backdrop-blur-md transition ${
            drawer === 'chat'
              ? 'border-emerald-400/70 bg-emerald-500/25 text-emerald-200'
              : 'border-white/15 bg-[#0e1318]/78 text-slate-100 hover:bg-[#1a2530]'
          }`}
        >
          <MessageSquare className="h-4 w-4" />
        </button>

        <button
          onClick={() => setDrawer(drawer === 'voice' ? null : 'voice')}
          title="Voice chat"
          aria-label="Voice chat settings"
          className={`flex h-11 w-11 items-center justify-center rounded-lg border backdrop-blur-md transition ${
            voiceActive
              ? 'border-emerald-400/70 bg-emerald-500/25 text-emerald-200'
              : 'border-white/15 bg-[#0e1318]/78 text-slate-100 hover:bg-[#1a2530]'
          }`}
        >
          {voiceActive && !micMuted ? <Mic className="h-4 w-4" /> : <MicOff className="h-4 w-4 text-slate-300" />}
        </button>

        <button
          onClick={() => setDrawer(drawer === 'players' ? null : 'players')}
          title="Players"
          aria-label="Player list"
          className={`flex h-11 min-w-[44px] items-center justify-center gap-1 rounded-lg border px-2.5 text-xs font-bold backdrop-blur-md transition ${
            drawer === 'players'
              ? 'border-emerald-400/70 bg-emerald-500/25 text-emerald-200'
              : 'border-white/15 bg-[#0e1318]/78 text-slate-100 hover:bg-[#1a2530]'
          }`}
        >
          <Users className="h-4 w-4" />
          <span className="font-mono-num">{players.length}</span>
        </button>
      </div>

      {/* Push-to-Talk floating hold button when PTT is active */}
      {voiceActive && pttMode && voiceManager && (
        <button
          onPointerDown={() => voiceManager.setPttPressed(true)}
          onPointerUp={() => voiceManager.setPttPressed(false)}
          onPointerLeave={() => voiceManager.setPttPressed(false)}
          className="fixed bottom-24 left-4 z-30 flex h-12 items-center gap-2 rounded-lg border border-emerald-400/60 bg-[#0e1318]/85 px-4 text-xs font-bold text-emerald-300 shadow-lg backdrop-blur-md active:bg-emerald-500 active:text-slate-950"
        >
          <Mic className="h-4 w-4" />
          Hold to Talk
        </button>
      )}

      {/* Drawer Panels */}
      {drawer === 'chat' && (
        <div className="fixed top-16 right-3 z-40 flex h-[300px] w-[min(92vw,340px)] flex-col overflow-hidden rounded-xl border border-white/15 bg-[#0e1318]/92 text-slate-100 shadow-2xl backdrop-blur-md">
          <div className="flex items-center justify-between border-b border-white/10 px-3 py-2">
            <span className="font-display text-xs font-bold tracking-wider text-white">
              {isPublic ? 'SERVER CHAT' : 'WORLD CHAT'}
            </span>
            <button onClick={() => setDrawer(null)} className="p-1 text-slate-400 hover:text-white">
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto px-3 py-2 text-xs">
            {chatMessages.length === 0 ? (
              <p className="text-slate-500">No messages yet.</p>
            ) : (
              chatMessages.map((m) => (
                <div key={m.id} className="leading-snug break-words">
                  {m.channel === 'system' ? (
                    <span className="text-amber-300/90 italic">{m.text}</span>
                  ) : m.channel === 'private' ? (
                    <>
                      <span className="font-semibold text-fuchsia-300">[PM {m.senderUsername}] </span>
                      <span className="text-slate-200">{m.text}</span>
                    </>
                  ) : (
                    <>
                      <span className={m.senderUid === myUid ? 'font-semibold text-emerald-400' : 'font-semibold text-sky-300'}>
                        {m.senderUsername}:{' '}
                      </span>
                      <span className="text-slate-100">{m.text}</span>
                    </>
                  )}
                </div>
              ))
            )}
          </div>
          <form onSubmit={handleSend} className="space-y-1.5 border-t border-white/10 p-2">
            {players.length > 1 && (
              <select
                value={pmTarget}
                onChange={(e) => setPmTarget(e.target.value)}
                className="w-full rounded bg-black/50 px-2 py-1 text-[11px] text-slate-300"
              >
                <option value="">Channel: Everyone ({worldName})</option>
                {players
                  .filter((p) => p.sessionId !== mySessionId)
                  .map((p) => (
                    <option key={p.sessionId} value={p.sessionId}>
                      Private Message → {p.username}
                    </option>
                  ))}
              </select>
            )}
            <div className="flex gap-1.5">
              <input
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                maxLength={400}
                placeholder="Type message…"
                className="min-w-0 flex-1 rounded-lg border border-white/10 bg-white/5 px-2.5 py-2 text-xs text-white focus:border-emerald-400/60 focus:outline-none"
              />
              <button
                type="submit"
                aria-label="Send message"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-500 text-slate-950"
              >
                <Send className="h-4 w-4" />
              </button>
            </div>
          </form>
        </div>
      )}

      {drawer === 'voice' && (
        <div className="fixed top-16 right-3 z-40 w-[min(92vw,310px)] overflow-hidden rounded-xl border border-white/15 bg-[#0e1318]/92 p-3 text-slate-100 shadow-2xl backdrop-blur-md">
          <div className="mb-2.5 flex items-center justify-between border-b border-white/10 pb-2">
            <span className="font-display text-xs font-bold tracking-wider text-white">VOICE CHAT (OPTIONAL)</span>
            <button onClick={() => setDrawer(null)} className="p-1 text-slate-400 hover:text-white">
              <X className="h-4 w-4" />
            </button>
          </div>
          <p className="mb-3 text-[11px] text-slate-400">
            Your microphone stays off until you explicitly enable voice chat.
          </p>

          <button
            onClick={() => void handleToggleVoice()}
            className={`flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg text-xs font-bold transition ${
              voiceActive
                ? 'bg-rose-500/20 text-rose-200 ring-1 ring-rose-400/40'
                : 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
            }`}
          >
            {voiceActive ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            {voiceActive ? 'Disable Voice Chat' : 'Allow Mic & Join Voice'}
          </button>

          {voiceError && <p className="mt-2 text-[11px] text-rose-300">{voiceError}</p>}

          {voiceActive && voiceManager && (
            <div className="mt-3 space-y-2 border-t border-white/10 pt-2.5 text-xs">
              <button
                onClick={() => {
                  const next = !micMuted;
                  voiceManager.setMicMuted(next);
                  setMicMuted(next);
                }}
                className="flex min-h-[38px] w-full items-center justify-between rounded-lg bg-white/5 px-3 hover:bg-white/10"
              >
                <span>Microphone</span>
                <span className={micMuted ? 'text-rose-300' : 'text-emerald-300'}>
                  {micMuted ? 'Muted' : 'Live'}
                </span>
              </button>
              <button
                onClick={() => {
                  const next = !pttMode;
                  voiceManager.setPttMode(next);
                  setPttMode(next);
                }}
                className="flex min-h-[38px] w-full items-center justify-between rounded-lg bg-white/5 px-3 hover:bg-white/10"
              >
                <span>Push-to-Talk</span>
                <span className={pttMode ? 'text-emerald-300' : 'text-slate-400'}>
                  {pttMode ? 'ON' : 'OFF'}
                </span>
              </button>
              <button
                onClick={() => {
                  const next = !proximity;
                  voiceManager.proximityEnabled = next;
                  setProximity(next);
                }}
                className="flex min-h-[38px] w-full items-center justify-between rounded-lg bg-white/5 px-3 hover:bg-white/10"
              >
                <span>Proximity Audio</span>
                <span className={proximity ? 'text-emerald-300' : 'text-slate-400'}>
                  {proximity ? 'ON' : 'OFF'}
                </span>
              </button>

              {players.filter((p) => p.sessionId !== mySessionId).length > 0 && (
                <div className="space-y-1.5 pt-1">
                  <span className="text-[10px] font-bold tracking-wider text-slate-400 uppercase">Player Volume</span>
                  {players
                    .filter((p) => p.sessionId !== mySessionId)
                    .map((p) => {
                      const vol = voiceManager.getPeerVolume(p.sessionId);
                      const pm = voiceManager.getPeerMuted(p.sessionId);
                      return (
                        <div key={p.sessionId} className="flex items-center gap-2">
                          <span className="w-20 truncate text-[11px]">{p.username}</span>
                          <input
                            type="range"
                            min={0}
                            max={1}
                            step={0.05}
                            value={vol}
                            onChange={(e) => {
                              voiceManager.setPeerVolume(p.sessionId, Number(e.target.value));
                              forceTick((n) => n + 1);
                            }}
                            className="flex-1 accent-emerald-400"
                          />
                          <button
                            onClick={() => {
                              voiceManager.setPeerMuted(p.sessionId, !pm);
                              forceTick((n) => n + 1);
                            }}
                            className="p-1 text-slate-300 hover:text-white"
                          >
                            {pm ? <VolumeX className="h-3.5 w-3.5 text-rose-400" /> : <Volume2 className="h-3.5 w-3.5" />}
                          </button>
                        </div>
                      );
                    })}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {drawer === 'players' && (
        <div className="fixed top-16 right-3 z-40 flex max-h-[380px] w-[min(92vw,340px)] flex-col overflow-hidden rounded-xl border border-white/15 bg-[#0e1318]/92 text-slate-100 shadow-2xl backdrop-blur-md">
          <div className="flex items-center justify-between border-b border-white/10 px-3 py-2">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-display truncate text-xs font-bold tracking-wider text-white">
                  {worldName}
                </span>
                <span
                  className={`rounded px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                    connectionState === 'connected'
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : connectionState === 'reconnecting'
                        ? 'bg-amber-500/20 text-amber-300'
                        : 'bg-rose-500/20 text-rose-300'
                  }`}
                >
                  {connectionState}
                </span>
              </div>
              {displayCode && (
                <div className="mt-1 flex items-center gap-1.5">
                  <span className="font-mono-num text-[11px] font-bold tracking-widest text-emerald-300">
                    {activeTeam ? 'TEAM' : 'CODE'}: {displayCode}
                  </span>
                  {activeTeam && (
                    <span className="font-mono-num text-[10px] text-slate-400">
                      ({activeTeam.members.length}/{activeTeam.maxPlayers})
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={handleCopyHudCode}
                    className="inline-flex items-center gap-0.5 rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-200 hover:bg-white/20"
                  >
                    {codeCopied ? <Check className="h-2.5 w-2.5" /> : <Copy className="h-2.5 w-2.5" />}
                    {codeCopied ? 'Copied' : 'Copy'}
                  </button>
                </div>
              )}
            </div>
            <button onClick={() => setDrawer(null)} className="p-1 text-slate-400 hover:text-white">
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto p-2.5">
            {players.map((p) => {
              const isLeaderBadge = activeTeam?.leaderUid === p.uid;
              return (
              <div key={p.sessionId} className="flex items-center justify-between gap-2 rounded-lg bg-white/5 px-2.5 py-2 text-xs">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    {isLeaderBadge && <Crown className="h-3 w-3 shrink-0 text-amber-300" />}
                    {!isLeaderBadge && p.role === 'owner' && <Shield className="h-3 w-3 text-amber-300" />}
                    {!isLeaderBadge && p.role === 'moderator' && <Shield className="h-3 w-3 text-sky-300" />}
                    <span className="truncate font-semibold text-white">{p.username}</span>
                    {p.dimension === 'inferno' && (
                      <span className="rounded bg-orange-600/35 px-1 py-0 text-[9px] font-bold text-orange-200">
                        INF
                      </span>
                    )}
                    {p.dimension === 'void' && (
                      <span className="rounded bg-violet-600/40 px-1 py-0 text-[9px] font-bold text-violet-200">
                        VOID
                      </span>
                    )}
                    {p.dimension === 'end' && (
                      <span className="rounded bg-fuchsia-700/45 px-1 py-0 text-[9px] font-bold text-fuchsia-200">
                        END
                      </span>
                    )}
                    {p.dimension === 'end' && (
                      <span className="rounded bg-fuchsia-700/45 px-1 py-0 text-[9px] font-bold text-fuchsia-200">
                        END
                      </span>
                    )}
                    {p.sessionId === mySessionId && <span className="text-[10px] text-emerald-400">(you)</span>}
                  </div>
                  <p className="text-[10px] text-slate-400">
                    {p.connected ? (p.speaking ? 'Speaking' : `HP ${Math.round(p.hp)}/${p.maxHp}`) : 'Reconnecting…'}
                  </p>
                </div>
                {p.sessionId !== mySessionId && (
                  <div className="flex shrink-0 items-center gap-1">
                    {isTeamLeader && activeTeam?.members.some((m) => m.uid === p.uid) && (
                      <>
                        {onTransferTeamLeader && (
                          <button
                            onClick={() => onTransferTeamLeader(p.uid)}
                            title="Make Leader"
                            className="rounded bg-amber-500/20 px-1.5 py-1 text-[10px] text-amber-200 hover:bg-amber-500/35"
                          >
                            <Crown className="h-3 w-3" />
                          </button>
                        )}
                        {onKickTeamMember && (
                          <button
                            onClick={() => onKickTeamMember(p.uid)}
                            title="Remove from team"
                            className="rounded bg-rose-500/20 px-1.5 py-1 text-[10px] text-rose-200 hover:bg-rose-500/35"
                          >
                            <UserMinus className="h-3 w-3" />
                          </button>
                        )}
                      </>
                    )}
                    {canModerate && p.role !== 'owner' && (
                      <>
                        <button
                          onClick={() => onModAction(p.muted ? 'unmute' : 'mute', p.sessionId)}
                          className="rounded bg-white/10 px-1.5 py-1 text-[10px] hover:bg-white/20"
                        >
                          {p.muted ? 'Unmute' : 'Mute'}
                        </button>
                        <button
                          onClick={() => onModAction('kick', p.sessionId)}
                          className="rounded bg-amber-500/20 px-1.5 py-1 text-[10px] text-amber-200"
                        >
                          Kick
                        </button>
                        <button
                          onClick={() => onModAction('ban', p.sessionId)}
                          className="rounded bg-rose-500/20 px-1.5 py-1 text-[10px] text-rose-200"
                        >
                          Ban
                        </button>
                      </>
                    )}
                    <button
                      onClick={() => setReportTarget({ uid: p.uid, username: p.username })}
                      title="Report"
                      className="p-1 text-slate-400 hover:text-amber-300"
                    >
                      <Flag className="h-3.5 w-3.5" />
                    </button>
                    <button
                      onClick={() => onBlockPlayer(p.uid, p.username)}
                      title="Block"
                      className="p-1 text-slate-400 hover:text-rose-300"
                    >
                      <Ban className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </div>
              );
            })}

            {reportTarget && (
              <form onSubmit={handleReportSubmit} className="mt-2 space-y-2 rounded-lg border border-amber-400/30 bg-amber-500/10 p-2">
                <div className="flex justify-between text-[11px] font-bold text-amber-200">
                  <span>Report {reportTarget.username}</span>
                  <button type="button" onClick={() => setReportTarget(null)}>Cancel</button>
                </div>
                <select
                  value={reportCat}
                  onChange={(e) => setReportCat(e.target.value as ReportCategory)}
                  className="w-full rounded bg-[#0e1318] px-2 py-1 text-[11px] text-white"
                >
                  <option value="griefing">Griefing</option>
                  <option value="harassment">Harassment</option>
                  <option value="spam">Spam</option>
                  <option value="inappropriate_chat">Inappropriate Chat</option>
                  <option value="other">Other</option>
                </select>
                <input
                  value={reportText}
                  onChange={(e) => setReportText(e.target.value)}
                  required
                  minLength={3}
                  placeholder="Details…"
                  className="w-full rounded bg-[#0e1318] px-2 py-1 text-[11px] text-white"
                />
                <button type="submit" className="w-full rounded bg-amber-400 py-1.5 text-[11px] font-bold text-slate-950">
                  Send Report
                </button>
              </form>
            )}
          </div>
          <div className="space-y-1.5 border-t border-white/10 p-2">
            {activeTeam && (
              <div className="flex gap-1.5">
                {onLeaveTeam && (
                  <button
                    onClick={onLeaveTeam}
                    className="flex min-h-[36px] flex-1 items-center justify-center gap-1 rounded-lg bg-white/10 text-[11px] font-semibold text-slate-200 hover:bg-white/20"
                  >
                    <LogOut className="h-3 w-3" />
                    Leave Team
                  </button>
                )}
                {isTeamLeader && onCloseTeam && (
                  <button
                    onClick={onCloseTeam}
                    className="flex min-h-[36px] flex-1 items-center justify-center gap-1 rounded-lg bg-rose-500/20 text-[11px] font-bold text-rose-200 hover:bg-rose-500/35"
                  >
                    <XCircle className="h-3 w-3" />
                    Close Team
                  </button>
                )}
              </div>
            )}
            <button
              onClick={onLeaveMultiplayer}
              className="flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-lg bg-rose-500/15 text-xs font-semibold text-rose-200 hover:bg-rose-500/25"
            >
              <LogOut className="h-3.5 w-3.5" />
              Leave Multiplayer World
            </button>
          </div>
        </div>
      )}
    </>
  );
};
