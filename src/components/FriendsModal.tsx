import React, { useEffect, useState } from 'react';
import {
  X,
  Users,
  Search,
  UserPlus,
  Check,
  Ban,
  Flag,
  MessageSquare,
  Trash2,
  Shield,
  Send,
  Mail,
} from 'lucide-react';
import {
  BlockedRecord,
  blockPlayer,
  DirectMessageRecord,
  dismissWorldInvite,
  FriendRequestRecord,
  FriendshipRecord,
  loadBlockedUsers,
  loadDirectMessages,
  loadFriendRequests,
  loadFriendships,
  loadIncomingWorldInvites,
  removeFriendship,
  ReportCategory,
  respondFriendRequest,
  searchPlayerByUsername,
  sendDirectMessage,
  sendFriendRequest,
  submitReport,
  unblockPlayer,
  updatePrivacySettings,
  UserProfileData,
  WorldInviteRecord,
} from '../game/multiplayer/socialService';
import type { LivePresenceEntry } from '../game/multiplayer/mpClient';

interface FriendsModalProps {
  open: boolean;
  profile: UserProfileData | null;
  presenceMap: Map<string, LivePresenceEntry>;
  onProfileChange: (next: UserProfileData) => void;
  onAcceptWorldInvite: (inviteCode: string) => void;
  onRequireAuth: () => void;
  onClose: () => void;
}

type FriendsTab = 'friends' | 'requests' | 'invites' | 'blocked' | 'privacy';

export const FriendsModal: React.FC<FriendsModalProps> = ({
  open,
  profile,
  presenceMap,
  onProfileChange,
  onAcceptWorldInvite,
  onRequireAuth,
  onClose,
}) => {
  const [tab, setTab] = useState<FriendsTab>('friends');
  const [friends, setFriends] = useState<FriendshipRecord[]>([]);
  const [incomingReqs, setIncomingReqs] = useState<FriendRequestRecord[]>([]);
  const [outgoingReqs, setOutgoingReqs] = useState<FriendRequestRecord[]>([]);
  const [invites, setInvites] = useState<WorldInviteRecord[]>([]);
  const [blocked, setBlocked] = useState<BlockedRecord[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResult, setSearchResult] = useState<UserProfileData | null>(null);
  const [statusMsg, setStatusMsg] = useState('');

  // Direct Message drawer
  const [dmTarget, setDmTarget] = useState<FriendshipRecord | null>(null);
  const [dmMessages, setDmMessages] = useState<DirectMessageRecord[]>([]);
  const [dmInput, setDmInput] = useState('');

  // Report modal state
  const [reportTarget, setReportTarget] = useState<{ uid: string; username: string } | null>(null);
  const [reportCat, setReportCat] = useState<ReportCategory>('harassment');
  const [reportText, setReportText] = useState('');

  const refreshAll = async () => {
    if (!profile) return;
    try {
      const [fr, reqs, inv, blk] = await Promise.all([
        loadFriendships(profile.uid),
        loadFriendRequests(profile.uid),
        loadIncomingWorldInvites(profile.uid),
        loadBlockedUsers(profile.uid),
      ]);
      setFriends(fr);
      setIncomingReqs(reqs.incoming);
      setOutgoingReqs(reqs.outgoing);
      setInvites(inv);
      setBlocked(blk);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Could not load social data.');
    }
  };

  useEffect(() => {
    if (open && profile) {
      setStatusMsg('');
      void refreshAll();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, profile?.uid]);

  useEffect(() => {
    if (!dmTarget || !profile) return;
    void loadDirectMessages(profile.uid, dmTarget.friendUid)
      .then(setDmMessages)
      .catch((err) => {
        setStatusMsg(err instanceof Error ? err.message : 'Could not load messages.');
      });
  }, [dmTarget, profile]);

  if (!open) return null;

  if (!profile) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
        <div className="w-full max-w-sm rounded-xl border border-white/10 bg-[#0e1318]/95 p-6 text-center text-slate-100 shadow-2xl">
          <Users className="mx-auto mb-3 h-8 w-8 text-emerald-400" />
          <h2 className="font-display text-lg font-bold text-white">FRIENDS</h2>
          <p className="mt-2 text-xs text-slate-300">
            Sign in with your BLOCKVERSE account to add friends, send invites, and manage privacy.
          </p>
          <div className="mt-4 flex gap-2">
            <button
              onClick={onClose}
              className="min-h-[42px] flex-1 rounded-lg border border-white/10 bg-white/5 text-xs font-semibold text-slate-300 hover:bg-white/10"
            >
              Close
            </button>
            <button
              onClick={() => {
                onClose();
                onRequireAuth();
              }}
              className="min-h-[42px] flex-1 rounded-lg bg-emerald-500 text-xs font-bold text-slate-950 hover:bg-emerald-400"
            >
              Sign In
            </button>
          </div>
        </div>
      </div>
    );
  }

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg('');
    setSearchResult(null);
    const res = await searchPlayerByUsername(searchQuery);
    if (!res) {
      setStatusMsg('No player found with that username.');
      return;
    }
    setSearchResult(res);
  };

  const handleSendRequest = async (target: UserProfileData) => {
    try {
      await sendFriendRequest(profile, target);
      setStatusMsg(`Friend request sent to ${target.username}.`);
      setSearchResult(null);
      setSearchQuery('');
      await refreshAll();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Request failed.');
    }
  };

  const handleRespond = async (req: FriendRequestRecord, accept: boolean) => {
    await respondFriendRequest(req, accept);
    setStatusMsg(accept ? `You are now friends with ${req.fromUsername}!` : 'Request declined.');
    await refreshAll();
  };

  const handleSendDm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dmTarget || !dmInput.trim()) return;
    await sendDirectMessage(profile, dmTarget.friendUid, dmInput);
    setDmInput('');
    const next = await loadDirectMessages(profile.uid, dmTarget.friendUid);
    setDmMessages(next);
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportTarget || !reportText.trim()) return;
    await submitReport(profile, reportTarget.uid, reportTarget.username, '', reportCat, reportText);
    setReportTarget(null);
    setReportText('');
    setStatusMsg('Report submitted for moderation review.');
  };

  const handlePrivacyToggle = async (
    key: 'allowFriendRequests' | 'allowPrivateMessages' | 'allowWorldInvites' | 'showOnlineStatus'
  ) => {
    const nextVal = !profile[key];
    await updatePrivacySettings(profile.uid, { [key]: nextVal });
    onProfileChange({ ...profile, [key]: nextVal });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-2 backdrop-blur-sm sm:p-4">
      <div className="flex h-full max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-white/10 bg-[#0e1318]/95 text-slate-100 shadow-2xl">
        <header className="flex shrink-0 items-center justify-between border-b border-white/10 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <Users className="h-5 w-5 text-emerald-400" />
            <div>
              <h2 className="font-display text-base font-bold tracking-wide text-white">FRIENDS & SOCIAL</h2>
              <p className="text-[11px] text-slate-400">{profile.username} · {friends.length} friends</p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/5 text-slate-300 hover:bg-white/15"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        {/* Tab Bar */}
        <nav className="flex shrink-0 gap-1 overflow-x-auto border-b border-white/10 bg-[#0b1015]/80 px-3 py-2">
          {(
            [
              ['friends', `Friends (${friends.length})`],
              ['requests', `Requests (${incomingReqs.length})`],
              ['invites', `Invites (${invites.length})`],
              ['blocked', `Blocked (${blocked.length})`],
              ['privacy', 'Privacy'],
            ] as Array<[FriendsTab, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={`min-h-[36px] shrink-0 rounded-lg px-3 text-xs font-semibold transition ${
                tab === id
                  ? 'bg-emerald-500 text-slate-950'
                  : 'bg-white/5 text-slate-300 hover:bg-white/10'
              }`}
            >
              {label}
            </button>
          ))}
        </nav>

        <div className="min-h-0 flex-1 overflow-y-auto p-4">
          {statusMsg && (
            <div className="mb-3 rounded-lg border border-emerald-400/25 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200">
              {statusMsg}
            </div>
          )}

          {tab === 'friends' && (
            <div className="space-y-4">
              {/* Search by username */}
              <form onSubmit={(e) => void handleSearch(e)} className="flex gap-2">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search exact username…"
                    className="w-full rounded-lg border border-white/10 bg-white/5 py-2.5 pr-3 pl-9 text-xs text-white placeholder-slate-500 focus:border-emerald-400/60 focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  className="min-h-[40px] rounded-lg bg-emerald-500 px-4 text-xs font-bold text-slate-950 hover:bg-emerald-400"
                >
                  Find
                </button>
              </form>

              {searchResult && (
                <div className="flex items-center justify-between rounded-lg border border-emerald-400/30 bg-emerald-500/10 p-3">
                  <div>
                    <p className="text-sm font-semibold text-white">{searchResult.username}</p>
                    <p className="text-[11px] text-slate-300">
                      {searchResult.avatarMode === 'classic' ? 'Classic Skin' : 'Custom Character'}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => void handleSendRequest(searchResult)}
                      className="flex min-h-[36px] items-center gap-1.5 rounded-lg bg-emerald-500 px-3 text-xs font-bold text-slate-950 hover:bg-emerald-400"
                    >
                      <UserPlus className="h-3.5 w-3.5" />
                      Add Friend
                    </button>
                  </div>
                </div>
              )}

              {/* Friends List */}
              {dmTarget ? (
                <div className="flex flex-col rounded-xl border border-white/10 bg-black/30 p-3">
                  <div className="mb-2 flex items-center justify-between border-b border-white/10 pb-2">
                    <span className="text-xs font-bold text-white">Direct Chat · {dmTarget.friendUsername}</span>
                    <button onClick={() => setDmTarget(null)} className="text-xs text-slate-400 hover:text-white">
                      Back
                    </button>
                  </div>
                  <div className="mb-2 max-h-52 space-y-1.5 overflow-y-auto pr-1">
                    {dmMessages.length === 0 ? (
                      <p className="text-xs text-slate-500">No messages yet. Say hello!</p>
                    ) : (
                      dmMessages.map((m) => (
                        <div key={m.id} className="text-xs">
                          <span className={m.senderUid === profile.uid ? 'font-semibold text-emerald-400' : 'font-semibold text-sky-300'}>
                            {m.senderUsername}:{' '}
                          </span>
                          <span className="text-slate-200">{m.text}</span>
                        </div>
                      ))
                    )}
                  </div>
                  <form onSubmit={(e) => void handleSendDm(e)} className="flex gap-2">
                    <input
                      value={dmInput}
                      onChange={(e) => setDmInput(e.target.value)}
                      maxLength={400}
                      placeholder="Write a message…"
                      className="min-w-0 flex-1 rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-xs text-white focus:border-emerald-400/60 focus:outline-none"
                    />
                    <button type="submit" className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-500 text-slate-950">
                      <Send className="h-4 w-4" />
                    </button>
                  </form>
                </div>
              ) : friends.length === 0 ? (
                <p className="py-8 text-center text-xs text-slate-400">
                  No friends added yet. Search a username above to connect!
                </p>
              ) : (
                <div className="space-y-2">
                  {friends.map((f) => {
                    const live = presenceMap.get(f.friendUid);
                    const statusLabel = live
                      ? live.status === 'in_world'
                        ? `Playing · ${live.worldName}`
                        : 'Online'
                      : 'Offline';
                    return (
                      <div
                        key={f.pairId}
                        className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-white/5 p-3"
                      >
                        <div className="flex items-center gap-3">
                          <span className={`h-2.5 w-2.5 rounded-full ${live ? 'bg-emerald-400' : 'bg-slate-600'}`} />
                          <div>
                            <p className="text-sm font-semibold text-white">{f.friendUsername}</p>
                            <p className="text-[11px] text-slate-400">{statusLabel}</p>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            onClick={() => setDmTarget(f)}
                            title="Message"
                            className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/5 text-slate-200 hover:bg-white/15"
                          >
                            <MessageSquare className="h-4 w-4" />
                          </button>
                          <button
                            onClick={() => setReportTarget({ uid: f.friendUid, username: f.friendUsername })}
                            title="Report"
                            className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/5 text-slate-300 hover:bg-amber-500/20 hover:text-amber-300"
                          >
                            <Flag className="h-4 w-4" />
                          </button>
                          <button
                            onClick={() => {
                              void blockPlayer(profile.uid, f.friendUid, f.friendUsername).then(() => {
                                void removeFriendship(f.pairId).then(refreshAll);
                              });
                            }}
                            title="Block"
                            className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/5 text-slate-300 hover:bg-rose-500/20 hover:text-rose-300"
                          >
                            <Ban className="h-4 w-4" />
                          </button>
                          <button
                            onClick={() => void removeFriendship(f.pairId).then(refreshAll)}
                            title="Remove Friend"
                            className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/5 text-slate-400 hover:bg-rose-500/20 hover:text-rose-300"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {tab === 'requests' && (
            <div className="space-y-4">
              <div>
                <h3 className="mb-2 font-display text-xs font-bold tracking-wider text-slate-400 uppercase">
                  Incoming ({incomingReqs.length})
                </h3>
                {incomingReqs.length === 0 ? (
                  <p className="text-xs text-slate-500">No pending requests.</p>
                ) : (
                  <div className="space-y-2">
                    {incomingReqs.map((r) => (
                      <div key={r.id} className="flex items-center justify-between rounded-lg border border-white/10 bg-white/5 p-3">
                        <span className="text-sm font-semibold text-white">{r.fromUsername}</span>
                        <div className="flex gap-2">
                          <button
                            onClick={() => void handleRespond(r, true)}
                            className="flex min-h-[36px] items-center gap-1 rounded-lg bg-emerald-500 px-3 text-xs font-bold text-slate-950"
                          >
                            <Check className="h-3.5 w-3.5" /> Accept
                          </button>
                          <button
                            onClick={() => void handleRespond(r, false)}
                            className="min-h-[36px] rounded-lg bg-white/10 px-3 text-xs font-semibold text-slate-300"
                          >
                            Decline
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <h3 className="mb-2 font-display text-xs font-bold tracking-wider text-slate-400 uppercase">
                  Sent ({outgoingReqs.length})
                </h3>
                {outgoingReqs.length === 0 ? (
                  <p className="text-xs text-slate-500">No outgoing requests.</p>
                ) : (
                  <div className="space-y-2">
                    {outgoingReqs.map((r) => (
                      <div key={r.id} className="flex items-center justify-between rounded-lg border border-white/10 bg-white/5 p-2.5 text-xs">
                        <span className="text-slate-200">{r.toUsername}</span>
                        <span className="text-slate-400">Pending</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'invites' && (
            <div className="space-y-2">
              {invites.length === 0 ? (
                <p className="py-8 text-center text-xs text-slate-400">No private world invites right now.</p>
              ) : (
                invites.map((inv) => (
                  <div key={inv.id} className="flex items-center justify-between gap-2 rounded-lg border border-emerald-400/25 bg-emerald-500/10 p-3">
                    <div className="flex items-center gap-3">
                      <Mail className="h-4 w-4 text-emerald-400" />
                      <div>
                        <p className="text-sm font-semibold text-white">{inv.worldName}</p>
                        <p className="text-[11px] text-slate-300">Invited by {inv.fromUsername} · Code {inv.inviteCode}</p>
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <button
                        onClick={() => {
                          void dismissWorldInvite(inv.id, 'accepted');
                          onAcceptWorldInvite(inv.inviteCode);
                          onClose();
                        }}
                        className="min-h-[36px] rounded-lg bg-emerald-500 px-3 text-xs font-bold text-slate-950"
                      >
                        Join
                      </button>
                      <button
                        onClick={() => void dismissWorldInvite(inv.id, 'dismissed').then(refreshAll)}
                        className="min-h-[36px] rounded-lg bg-white/10 px-3 text-xs text-slate-300"
                      >
                        Dismiss
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'blocked' && (
            <div className="space-y-2">
              {blocked.length === 0 ? (
                <p className="py-8 text-center text-xs text-slate-400">You have not blocked any players.</p>
              ) : (
                blocked.map((b) => (
                  <div key={b.blockedUid} className="flex items-center justify-between rounded-lg border border-white/10 bg-white/5 p-3">
                    <span className="text-sm font-semibold text-white">{b.blockedUsername}</span>
                    <button
                      onClick={() => void unblockPlayer(profile.uid, b.blockedUid).then(refreshAll)}
                      className="min-h-[36px] rounded-lg bg-white/10 px-3 text-xs font-semibold text-slate-200 hover:bg-white/20"
                    >
                      Unblock
                    </button>
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'privacy' && (
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-xs text-slate-400">
                <Shield className="h-4 w-4 text-emerald-400" />
                <span>Control who can reach you in BLOCKVERSE multiplayer.</span>
              </div>
              {(
                [
                  ['allowFriendRequests', 'Allow friend requests', 'Let other players send you friend requests.'],
                  ['allowPrivateMessages', 'Allow private messages', 'Receive direct messages from friends.'],
                  ['allowWorldInvites', 'Allow world invites', 'Receive invites to private multiplayer worlds.'],
                  ['showOnlineStatus', 'Show online status', 'Display your online/playing status to friends.'],
                ] as const
              ).map(([key, label, desc]) => (
                <button
                  key={key}
                  onClick={() => void handlePrivacyToggle(key)}
                  className="flex w-full items-center justify-between rounded-lg border border-white/10 bg-white/5 p-3 text-left transition hover:bg-white/10"
                >
                  <div>
                    <p className="text-sm font-semibold text-white">{label}</p>
                    <p className="text-[11px] text-slate-400">{desc}</p>
                  </div>
                  <div
                    className={`h-6 w-11 rounded-full p-0.5 transition ${
                      profile[key] ? 'bg-emerald-500' : 'bg-slate-700'
                    }`}
                  >
                    <div
                      className={`h-5 w-5 rounded-full bg-white transition ${
                        profile[key] ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </div>
                </button>
              ))}
            </div>
          )}

          {/* Inline Report Dialog */}
          {reportTarget && (
            <form
              onSubmit={(e) => void handleSubmitReport(e)}
              className="mt-4 space-y-2.5 rounded-xl border border-amber-400/30 bg-amber-500/10 p-3.5"
            >
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold text-amber-200">Report {reportTarget.username}</h4>
                <button type="button" onClick={() => setReportTarget(null)} className="text-xs text-slate-300">
                  Cancel
                </button>
              </div>
              <select
                value={reportCat}
                onChange={(e) => setReportCat(e.target.value as ReportCategory)}
                className="w-full rounded-lg border border-white/15 bg-[#0e1318] px-3 py-2 text-xs text-white"
              >
                <option value="harassment">Harassment</option>
                <option value="spam">Spam</option>
                <option value="griefing">Griefing</option>
                <option value="impersonation">Impersonation</option>
                <option value="inappropriate_chat">Inappropriate Chat</option>
                <option value="other">Other</option>
              </select>
              <textarea
                value={reportText}
                onChange={(e) => setReportText(e.target.value)}
                required
                minLength={3}
                maxLength={500}
                rows={2}
                placeholder="Describe what happened…"
                className="w-full rounded-lg border border-white/15 bg-[#0e1318] px-3 py-2 text-xs text-white"
              />
              <button
                type="submit"
                className="min-h-[38px] rounded-lg bg-amber-400 px-4 text-xs font-bold text-slate-950"
              >
                Submit Report
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
