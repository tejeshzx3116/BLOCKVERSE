import {
  signInWithPopup,
  signOut,
  onAuthStateChanged,
  User,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  collection,
  query,
  where,
  runTransaction,
  serverTimestamp,
  orderBy,
  limit,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../../firebase';
import {
  DEFAULT_WARDROBE,
  SavedOutfitPreset,
  WardrobeStateData,
} from '../character/cosmeticCatalog';

const LOCAL_WARDROBE_KEY = 'blockverse_wardrobe_v1';

export interface UserProfileData {
  uid: string;
  username: string;
  usernameLower: string;
  avatarMode: 'classic' | 'custom';
  activeSkinId: string;
  status: 'online' | 'offline' | 'in_world';
  currentWorldName: string;
  allowFriendRequests: boolean;
  allowPrivateMessages: boolean;
  allowWorldInvites: boolean;
  showOnlineStatus: boolean;
}

export interface FriendRequestRecord {
  id: string;
  fromUid: string;
  fromUsername: string;
  toUid: string;
  toUsername: string;
  status: 'pending' | 'accepted' | 'rejected';
}

export interface FriendshipRecord {
  pairId: string;
  friendUid: string;
  friendUsername: string;
}

export interface BlockedRecord {
  blockedUid: string;
  blockedUsername: string;
}

export interface WorldInviteRecord {
  id: string;
  fromUid: string;
  fromUsername: string;
  toUid: string;
  worldId: string;
  worldName: string;
  inviteCode: string;
  status: 'pending' | 'accepted' | 'dismissed';
}

export type ReportCategory =
  | 'harassment'
  | 'spam'
  | 'griefing'
  | 'impersonation'
  | 'inappropriate_chat'
  | 'other';

export interface DirectMessageRecord {
  id: string;
  senderUid: string;
  senderUsername: string;
  text: string;
}

export function pairIdFor(uidA: string, uidB: string): string {
  return [uidA, uidB].sort().join('_');
}

export function getMpBaseUrl(): string {
  const envUrl = import.meta.env.VITE_MP_SERVER_URL as string | undefined;
  if (envUrl && envUrl.trim().length > 0) {
    return envUrl.trim().replace(/\/$/, '');
  }
  if (typeof window !== 'undefined') {
    return window.location.origin;
  }
  return 'http://localhost:3000';
}

export function subscribeAuth(cb: (user: User | null) => void): () => void {
  return onAuthStateChanged(auth, cb);
}

export async function signInWithGoogle(): Promise<User> {
  const cred = await signInWithPopup(auth, googleProvider);
  return cred.user;
}

export async function signOutAccount(): Promise<void> {
  await signOut(auth);
}

export async function getFreshIdToken(): Promise<string> {
  if (!auth.currentUser) {
    throw new Error('Sign in required for multiplayer.');
  }
  return auth.currentUser.getIdToken();
}

export function loadLocalWardrobe(): WardrobeStateData {
  try {
    const raw = localStorage.getItem(LOCAL_WARDROBE_KEY);
    if (!raw) return DEFAULT_WARDROBE;
    const parsed = JSON.parse(raw) as Partial<WardrobeStateData>;
    return {
      avatarMode: parsed.avatarMode === 'classic' ? 'classic' : 'custom',
      activeSkinId: parsed.activeSkinId || DEFAULT_WARDROBE.activeSkinId,
      skinTone: parsed.skinTone || DEFAULT_WARDROBE.skinTone,
      equipped: parsed.equipped && typeof parsed.equipped === 'object' ? parsed.equipped : { ...DEFAULT_WARDROBE.equipped },
      outfits: Array.isArray(parsed.outfits) ? parsed.outfits.slice(0, 12) : [...DEFAULT_WARDROBE.outfits],
    };
  } catch {
    return DEFAULT_WARDROBE;
  }
}

export function saveLocalWardrobe(data: WardrobeStateData): void {
  try {
    localStorage.setItem(LOCAL_WARDROBE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors
  }
}

export async function loadWardrobeForUser(uid?: string | null): Promise<WardrobeStateData> {
  const local = loadLocalWardrobe();
  if (!uid) return local;
  const path = `wardrobe/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'wardrobe', uid));
    if (!snap.exists()) return local;
    const d = snap.data();
    const loaded: WardrobeStateData = {
      avatarMode: d.avatarMode === 'classic' ? 'classic' : 'custom',
      activeSkinId: String(d.activeSkinId || DEFAULT_WARDROBE.activeSkinId),
      skinTone: String(d.skinTone || DEFAULT_WARDROBE.skinTone),
      equipped: (d.equipped && typeof d.equipped === 'object' ? d.equipped : {}) as WardrobeStateData['equipped'],
      outfits: Array.isArray(d.outfits) ? (d.outfits as SavedOutfitPreset[]).slice(0, 12) : [...DEFAULT_WARDROBE.outfits],
    };
    saveLocalWardrobe(loaded);
    return loaded;
  } catch (err) {
    console.warn('[Wardrobe] Cloud load fallback to local:', err);
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function saveWardrobeForUser(uid: string | null | undefined, data: WardrobeStateData): Promise<void> {
  saveLocalWardrobe(data);
  if (!uid) return;
  const path = `wardrobe/${uid}`;
  try {
    await setDoc(doc(db, 'wardrobe', uid), {
      uid,
      avatarMode: data.avatarMode,
      activeSkinId: data.activeSkinId,
      skinTone: data.skinTone,
      equipped: data.equipped,
      outfits: data.outfits.slice(0, 12),
      updatedAt: serverTimestamp(),
    });
    // Mirror summary mode/skin on public profile if exists
    const pRef = doc(db, 'users', uid);
    const pSnap = await getDoc(pRef);
    if (pSnap.exists()) {
      await updateDoc(pRef, {
        avatarMode: data.avatarMode,
        activeSkinId: data.activeSkinId,
        lastSeen: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function loadUserProfile(uid: string): Promise<UserProfileData | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      uid: String(d.uid),
      username: String(d.username),
      usernameLower: String(d.usernameLower),
      avatarMode: d.avatarMode === 'classic' ? 'classic' : 'custom',
      activeSkinId: String(d.activeSkinId || 'classic_ranger'),
      status: d.status === 'in_world' ? 'in_world' : d.status === 'online' ? 'online' : 'offline',
      currentWorldName: String(d.currentWorldName || ''),
      allowFriendRequests: Boolean(d.allowFriendRequests ?? true),
      allowPrivateMessages: Boolean(d.allowPrivateMessages ?? true),
      allowWorldInvites: Boolean(d.allowWorldInvites ?? true),
      showOnlineStatus: Boolean(d.showOnlineStatus ?? true),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function validateUsernamePolicy(username: string): Promise<{ valid: boolean; reason?: string }> {
  const trimmed = username.trim();
  if (trimmed.length < 3 || trimmed.length > 18) {
    return { valid: false, reason: 'Username must be 3 to 18 characters.' };
  }
  if (!/^[a-zA-Z0-9_]+$/.test(trimmed)) {
    return { valid: false, reason: 'Use only letters, numbers, and underscores.' };
  }
  try {
    const res = await fetch(`${getMpBaseUrl()}/api/validate-username`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: trimmed }),
    });
    if (res.ok) {
      return (await res.json()) as { valid: boolean; reason?: string };
    }
  } catch {
    // Fallback client policy if server unreachable temporarily
  }
  const lower = trimmed.toLowerCase();
  const reserved = ['admin', 'moderator', 'blockverse', 'staff', 'official', 'support', 'system', 'owner'];
  if (reserved.some((t) => lower.includes(t))) {
    return { valid: false, reason: 'That name is reserved to prevent impersonation.' };
  }
  return { valid: true };
}

/**
 * Atomically claims a case-insensitive unique username and initializes public + private profile records.
 */
export async function claimUniqueUsername(user: User, rawUsername: string): Promise<UserProfileData> {
  const trimmed = rawUsername.trim();
  const policy = await validateUsernamePolicy(trimmed);
  if (!policy.valid) {
    throw new Error(policy.reason || 'Invalid username.');
  }
  const lower = trimmed.toLowerCase();
  const wardrobe = loadLocalWardrobe();

  try {
    await runTransaction(db, async (tx) => {
      const unameRef = doc(db, 'usernames', lower);
      const userRef = doc(db, 'users', user.uid);
      const privateRef = doc(db, 'users', user.uid, 'private', 'info');

      const [unameSnap, userSnap] = await Promise.all([tx.get(unameRef), tx.get(userRef)]);
      if (unameSnap.exists() && unameSnap.data().uid !== user.uid) {
        throw new Error('That username is already taken. Please pick another.');
      }

      // Release old username reservation if changing
      if (userSnap.exists()) {
        const oldLower = String(userSnap.data().usernameLower || '');
        if (oldLower && oldLower !== lower) {
          tx.delete(doc(db, 'usernames', oldLower));
        }
      }

      if (!unameSnap.exists()) {
        tx.set(unameRef, {
          uid: user.uid,
          username: trimmed,
          claimedAt: serverTimestamp(),
        });
      }

      if (userSnap.exists()) {
        tx.update(userRef, {
          username: trimmed,
          usernameLower: lower,
          lastSeen: serverTimestamp(),
        });
      } else {
        tx.set(userRef, {
          uid: user.uid,
          username: trimmed,
          usernameLower: lower,
          avatarMode: wardrobe.avatarMode,
          activeSkinId: wardrobe.activeSkinId,
          status: 'online',
          currentWorldName: '',
          lastSeen: serverTimestamp(),
          allowFriendRequests: true,
          allowPrivateMessages: true,
          allowWorldInvites: true,
          showOnlineStatus: true,
          createdAt: serverTimestamp(),
        });
      }

      tx.set(privateRef, {
        uid: user.uid,
        email: user.email || `${user.uid}@local.invalid`,
        displayName: user.displayName || trimmed,
        updatedAt: serverTimestamp(),
      });
    });

    const fresh = await loadUserProfile(user.uid);
    if (!fresh) throw new Error('Profile creation failed.');
    return fresh;
  } catch (err) {
    if (err instanceof Error && (err.message.includes('already taken') || err.message.includes('reserved'))) {
      throw err;
    }
    handleFirestoreError(err, OperationType.WRITE, `usernames/${lower}`);
  }
}

export async function updatePrivacySettings(
  uid: string,
  settings: Partial<
    Pick<
      UserProfileData,
      'allowFriendRequests' | 'allowPrivateMessages' | 'allowWorldInvites' | 'showOnlineStatus'
    >
  >
): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid), {
      ...settings,
      lastSeen: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function searchPlayerByUsername(rawUsername: string): Promise<UserProfileData | null> {
  const lower = rawUsername.trim().toLowerCase();
  if (!lower) return null;
  try {
    const unameSnap = await getDoc(doc(db, 'usernames', lower));
    if (!unameSnap.exists()) return null;
    const targetUid = String(unameSnap.data().uid);
    return await loadUserProfile(targetUid);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `usernames/${lower}`);
  }
}

export async function sendFriendRequest(
  me: UserProfileData,
  target: UserProfileData
): Promise<void> {
  if (me.uid === target.uid) throw new Error('You cannot add yourself.');
  if (!target.allowFriendRequests) {
    throw new Error('This player is not accepting friend requests right now.');
  }
  const id = `fr_${pairIdFor(me.uid, target.uid)}`;
  try {
    await setDoc(doc(db, 'friendRequests', id), {
      fromUid: me.uid,
      fromUsername: me.username,
      toUid: target.uid,
      toUsername: target.username,
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `friendRequests/${id}`);
  }
}

export async function loadFriendRequests(uid: string): Promise<{
  incoming: FriendRequestRecord[];
  outgoing: FriendRequestRecord[];
}> {
  try {
    const [inSnap, outSnap] = await Promise.all([
      getDocs(query(collection(db, 'friendRequests'), where('toUid', '==', uid), where('status', '==', 'pending'))),
      getDocs(query(collection(db, 'friendRequests'), where('fromUid', '==', uid), where('status', '==', 'pending'))),
    ]);
    const mapDoc = (d: { id: string; data: () => Record<string, unknown> }): FriendRequestRecord => {
      const data = d.data();
      return {
        id: d.id,
        fromUid: String(data.fromUid),
        fromUsername: String(data.fromUsername),
        toUid: String(data.toUid),
        toUsername: String(data.toUsername),
        status: data.status as 'pending' | 'accepted' | 'rejected',
      };
    };
    return {
      incoming: inSnap.docs.map(mapDoc),
      outgoing: outSnap.docs.map(mapDoc),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'friendRequests');
  }
}

export async function respondFriendRequest(
  req: FriendRequestRecord,
  accept: boolean
): Promise<void> {
  try {
    await updateDoc(doc(db, 'friendRequests', req.id), {
      status: accept ? 'accepted' : 'rejected',
      updatedAt: serverTimestamp(),
    });
    if (accept) {
      const pid = pairIdFor(req.fromUid, req.toUid);
      const sorted = [
        { uid: req.fromUid, username: req.fromUsername },
        { uid: req.toUid, username: req.toUsername },
      ].sort((a, b) => a.uid.localeCompare(b.uid));
      await setDoc(doc(db, 'friendships', pid), {
        memberUids: [sorted[0].uid, sorted[1].uid],
        uidA: sorted[0].uid,
        usernameA: sorted[0].username,
        uidB: sorted[1].uid,
        usernameB: sorted[1].username,
        createdAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `friendRequests/${req.id}`);
  }
}

export async function loadFriendships(uid: string): Promise<FriendshipRecord[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'friendships'), where('memberUids', 'array-contains', uid))
    );
    return snap.docs.map((d) => {
      const data = d.data();
      const isA = data.uidA === uid;
      return {
        pairId: d.id,
        friendUid: String(isA ? data.uidB : data.uidA),
        friendUsername: String(isA ? data.usernameB : data.usernameA),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'friendships');
  }
}

export async function removeFriendship(pairId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'friendships', pairId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `friendships/${pairId}`);
  }
}

export async function blockPlayer(ownerUid: string, targetUid: string, targetUsername: string): Promise<void> {
  try {
    await setDoc(doc(db, 'blocks', ownerUid, 'blocked', targetUid), {
      ownerUid,
      blockedUid: targetUid,
      blockedUsername: targetUsername,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `blocks/${ownerUid}/blocked/${targetUid}`);
  }
}

export async function unblockPlayer(ownerUid: string, targetUid: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'blocks', ownerUid, 'blocked', targetUid));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `blocks/${ownerUid}/blocked/${targetUid}`);
  }
}

export async function loadBlockedUsers(ownerUid: string): Promise<BlockedRecord[]> {
  try {
    const snap = await getDocs(collection(db, 'blocks', ownerUid, 'blocked'));
    return snap.docs.map((d) => ({
      blockedUid: String(d.data().blockedUid),
      blockedUsername: String(d.data().blockedUsername),
    }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `blocks/${ownerUid}/blocked`);
  }
}

export async function submitReport(
  reporter: UserProfileData,
  targetUid: string,
  targetUsername: string,
  worldId: string,
  category: ReportCategory,
  details: string
): Promise<void> {
  const id = `rep_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  try {
    await setDoc(doc(db, 'reports', id), {
      reporterUid: reporter.uid,
      reporterUsername: reporter.username,
      targetUid,
      targetUsername,
      worldId,
      category,
      details: details.trim().slice(0, 500),
      status: 'open',
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `reports/${id}`);
  }
}

export async function sendWorldInviteDoc(
  me: UserProfileData,
  toUid: string,
  worldId: string,
  worldName: string,
  inviteCode: string
): Promise<void> {
  const id = `inv_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  try {
    await setDoc(doc(db, 'worldInvites', id), {
      fromUid: me.uid,
      fromUsername: me.username,
      toUid,
      worldId,
      worldName: worldName.slice(0, 48),
      inviteCode: inviteCode.toUpperCase(),
      status: 'pending',
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `worldInvites/${id}`);
  }
}

export async function loadIncomingWorldInvites(uid: string): Promise<WorldInviteRecord[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'worldInvites'), where('toUid', '==', uid), where('status', '==', 'pending'))
    );
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        fromUid: String(data.fromUid),
        fromUsername: String(data.fromUsername),
        toUid: String(data.toUid),
        worldId: String(data.worldId),
        worldName: String(data.worldName),
        inviteCode: String(data.inviteCode),
        status: 'pending',
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'worldInvites');
  }
}

export async function dismissWorldInvite(inviteId: string, status: 'accepted' | 'dismissed'): Promise<void> {
  try {
    await updateDoc(doc(db, 'worldInvites', inviteId), { status });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `worldInvites/${inviteId}`);
  }
}

export async function loadDirectMessages(uidA: string, uidB: string): Promise<DirectMessageRecord[]> {
  const pid = pairIdFor(uidA, uidB);
  try {
    const snap = await getDocs(
      query(collection(db, 'directMessages', pid, 'messages'), orderBy('createdAt', 'asc'), limit(40))
    );
    return snap.docs.map((d) => ({
      id: d.id,
      senderUid: String(d.data().senderUid),
      senderUsername: String(d.data().senderUsername),
      text: String(d.data().text),
    }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `directMessages/${pid}/messages`);
  }
}

export async function sendDirectMessage(
  me: UserProfileData,
  targetUid: string,
  text: string
): Promise<void> {
  const clean = text.trim().slice(0, 400);
  if (!clean) return;
  const pid = pairIdFor(me.uid, targetUid);
  const id = `dm_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  try {
    await setDoc(doc(db, 'directMessages', pid, 'messages', id), {
      senderUid: me.uid,
      senderUsername: me.username,
      text: clean,
      channel: 'direct',
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `directMessages/${pid}/messages/${id}`);
  }
}
