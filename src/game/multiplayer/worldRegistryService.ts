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
  serverTimestamp,
  arrayUnion,
  arrayRemove,
  runTransaction,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../../firebase';
import {
  getMpBaseUrl,
  isMpServerConfiguredForCurrentPlatform,
  UserProfileData,
} from './socialService';

export interface PrivateWorldMeta {
  worldId: string;
  name: string;
  description: string;
  ownerUid: string;
  ownerUsername: string;
  seed: number;
  gameMode: 'survival' | 'creative';
  pvpEnabled: boolean;
  difficulty: 'peaceful' | 'normal' | 'hard';
  maxPlayers: number;
  inviteCode: string;
  memberUids: string[];
  moderatorUids: string[];
  bannedUids: string[];
  worldTime: number;
  dayCount: number;
}

export interface PublicServerListing {
  id: string;
  name: string;
  description: string;
  region: string;
  biomeFocus: string;
  gameMode: 'survival' | 'creative';
  pvpEnabled: boolean;
  difficulty: 'peaceful' | 'normal' | 'hard';
  maxPlayers: number;
  onlinePlayers: number;
  seed: number;
  featured: boolean;
  tags: string[];
  status: 'online' | 'full';
}

export function createInviteCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const buf = new Uint32Array(6);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(buf);
  } else {
    for (let i = 0; i < 6; i++) buf[i] = Math.floor(Math.random() * 0xffffffff);
  }
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[buf[i] % chars.length];
  }
  return code;
}

function mapWorldDoc(id: string, d: Record<string, unknown>): PrivateWorldMeta {
  return {
    worldId: id,
    name: String(d.name || 'Private World'),
    description: String(d.description || ''),
    ownerUid: String(d.ownerUid || ''),
    ownerUsername: String(d.ownerUsername || 'Owner'),
    seed: Number(d.seed || 12345),
    gameMode: d.gameMode === 'creative' ? 'creative' : 'survival',
    pvpEnabled: Boolean(d.pvpEnabled),
    difficulty: d.difficulty === 'peaceful' || d.difficulty === 'hard' ? d.difficulty : 'normal',
    maxPlayers: Number(d.maxPlayers || 8),
    inviteCode: String(d.inviteCode || 'XXXXXX'),
    memberUids: Array.isArray(d.memberUids) ? (d.memberUids as string[]) : [],
    moderatorUids: Array.isArray(d.moderatorUids) ? (d.moderatorUids as string[]) : [],
    bannedUids: Array.isArray(d.bannedUids) ? (d.bannedUids as string[]) : [],
    worldTime: Number(d.worldTime ?? 0.28),
    dayCount: Number(d.dayCount ?? 1),
  };
}

export async function createPrivateWorld(
  owner: UserProfileData,
  opts: {
    name: string;
    description: string;
    gameMode: 'survival' | 'creative';
    pvpEnabled: boolean;
    difficulty: 'peaceful' | 'normal' | 'hard';
    maxPlayers: number;
    seed?: number;
  }
): Promise<PrivateWorldMeta> {
  const worldId = `pw_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const seed = Number.isFinite(opts.seed) ? Math.floor(opts.seed!) : Math.floor(Math.random() * 99999999);
  const name = opts.name.trim().slice(0, 48) || 'Our World';
  const description = opts.description.trim().slice(0, 200);
  const maxPlayers = Math.max(2, Math.min(20, Math.floor(opts.maxPlayers)));

  try {
    let assignedCode = '';
    for (let attempt = 0; attempt < 16; attempt++) {
      const candidate = createInviteCode();
      const claimed = await runTransaction(db, async (tx) => {
        const codeRef = doc(db, 'worldInviteCodes', candidate);
        const existing = await tx.get(codeRef);
        if (existing.exists()) {
          return false;
        }
        tx.set(doc(db, 'privateWorlds', worldId), {
          worldId,
          name,
          description,
          ownerUid: owner.uid,
          ownerUsername: owner.username,
          seed,
          gameMode: opts.gameMode,
          pvpEnabled: opts.pvpEnabled,
          difficulty: opts.difficulty,
          maxPlayers,
          inviteCode: candidate,
          memberUids: [owner.uid],
          moderatorUids: [],
          bannedUids: [],
          worldTime: 0.28,
          dayCount: 1,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        tx.set(codeRef, {
          code: candidate,
          worldId,
          ownerUid: owner.uid,
          worldName: name,
          active: true,
          updatedAt: serverTimestamp(),
        });
        return true;
      });
      if (claimed) {
        assignedCode = candidate;
        break;
      }
    }
    if (!assignedCode) {
      throw new Error('Could not reserve a unique world invite code. Please try again.');
    }
    return {
      worldId,
      name,
      description,
      ownerUid: owner.uid,
      ownerUsername: owner.username,
      seed,
      gameMode: opts.gameMode,
      pvpEnabled: opts.pvpEnabled,
      difficulty: opts.difficulty,
      maxPlayers,
      inviteCode: assignedCode,
      memberUids: [owner.uid],
      moderatorUids: [],
      bannedUids: [],
      worldTime: 0.28,
      dayCount: 1,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `privateWorlds/${worldId}`);
  }
}

export async function listMyPrivateWorlds(uid: string): Promise<PrivateWorldMeta[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'privateWorlds'), where('memberUids', 'array-contains', uid))
    );
    return snap.docs.map((d) => mapWorldDoc(d.id, d.data()));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'privateWorlds');
  }
}

export async function joinPrivateWorldByCode(
  user: UserProfileData,
  rawCode: string
): Promise<PrivateWorldMeta> {
  const code = rawCode.trim().toUpperCase();
  if (!/^[A-Z0-9]{6}$/.test(code)) {
    throw new Error('Invite code must be 6 letters or numbers.');
  }
  try {
    const codeSnap = await getDoc(doc(db, 'worldInviteCodes', code));
    if (!codeSnap.exists() || !codeSnap.data().active) {
      throw new Error('Invalid or expired invite code.');
    }
    const worldId = String(codeSnap.data().worldId);
    const wRef = doc(db, 'privateWorlds', worldId);
    // Try reading first; only fall through to self-join when denied as a non-member
    try {
      const existing = await getDoc(wRef);
      if (existing.exists()) {
        const meta = mapWorldDoc(existing.id, existing.data());
        if (meta.bannedUids.includes(user.uid)) {
          throw new Error('You are banned from this world.');
        }
        return meta;
      }
    } catch (readErr) {
      if (readErr instanceof Error && readErr.message.includes('banned')) {
        throw readErr;
      }
      const codeErr =
        typeof readErr === 'object' && readErr !== null && 'code' in readErr
          ? String((readErr as { code?: unknown }).code || '')
          : '';
      if (codeErr && codeErr !== 'permission-denied') {
        throw readErr;
      }
    }
    await updateDoc(wRef, {
      memberUids: arrayUnion(user.uid),
      updatedAt: serverTimestamp(),
    });
    const joined = await getDoc(wRef);
    if (!joined.exists()) throw new Error('World no longer exists.');
    return mapWorldDoc(joined.id, joined.data());
  } catch (err) {
    if (
      err instanceof Error &&
      (err.message.includes('Invalid') ||
        err.message.includes('banned') ||
        err.message.includes('no longer exists'))
    ) {
      throw err;
    }
    handleFirestoreError(err, OperationType.UPDATE, `worldInviteCodes/${code}`);
  }
}

export async function rotateWorldInviteCode(world: PrivateWorldMeta): Promise<string> {
  try {
    for (let attempt = 0; attempt < 16; attempt++) {
      const nextCode = createInviteCode();
      if (nextCode === world.inviteCode) continue;
      const rotated = await runTransaction(db, async (tx) => {
        const nextRef = doc(db, 'worldInviteCodes', nextCode);
        const existing = await tx.get(nextRef);
        if (existing.exists()) {
          return false;
        }
        tx.delete(doc(db, 'worldInviteCodes', world.inviteCode));
        tx.set(nextRef, {
          code: nextCode,
          worldId: world.worldId,
          ownerUid: world.ownerUid,
          worldName: world.name,
          active: true,
          updatedAt: serverTimestamp(),
        });
        tx.update(doc(db, 'privateWorlds', world.worldId), {
          inviteCode: nextCode,
          updatedAt: serverTimestamp(),
        });
        return true;
      });
      if (rotated) return nextCode;
    }
    throw new Error('Could not reserve a new unique invite code. Please try again.');
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `privateWorlds/${world.worldId}`);
  }
}

export async function kickOrBanMember(
  worldId: string,
  targetUid: string,
  ban: boolean
): Promise<void> {
  try {
    await updateDoc(doc(db, 'privateWorlds', worldId), {
      memberUids: arrayRemove(targetUid),
      ...(ban ? { bannedUids: arrayUnion(targetUid) } : {}),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `privateWorlds/${worldId}`);
  }
}

export async function toggleWorldModerator(
  worldId: string,
  targetUid: string,
  promote: boolean
): Promise<void> {
  try {
    await updateDoc(doc(db, 'privateWorlds', worldId), {
      moderatorUids: promote ? arrayUnion(targetUid) : arrayRemove(targetUid),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `privateWorlds/${worldId}`);
  }
}

export async function deletePrivateWorld(world: PrivateWorldMeta): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'worldInviteCodes', world.inviteCode));
    batch.delete(doc(db, 'privateWorlds', world.worldId));
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `privateWorlds/${world.worldId}`);
  }
}

export async function loadPrivateWorldEdits(worldId: string): Promise<Record<string, number>> {
  const merged: Record<string, number> = {};
  try {
    const snap = await getDocs(collection(db, 'privateWorlds', worldId, 'chunks'));
    for (const d of snap.docs) {
      const edits = d.data().edits;
      if (edits && typeof edits === 'object') {
        for (const [k, v] of Object.entries(edits as Record<string, unknown>)) {
          if (typeof v === 'number') merged[k] = v;
        }
      }
    }
    return merged;
  } catch (err) {
    console.warn('[WorldRegistry] Could not load cloud chunks:', err);
    return merged;
  }
}

export async function savePrivateWorldChunkEdits(
  worldId: string,
  uid: string,
  pendingEdits: Map<string, number>
): Promise<void> {
  if (pendingEdits.size === 0) return;
  const byChunk = new Map<string, { cx: number; cz: number; edits: Record<string, number> }>();
  for (const [key, val] of pendingEdits) {
    const [xs, , zs] = key.split(',');
    const x = Number(xs);
    const z = Number(zs);
    if (!Number.isFinite(x) || !Number.isFinite(z)) continue;
    const cx = Math.floor(x / 16);
    const cz = Math.floor(z / 16);
    const ck = `${cx}_${cz}`;
    let bucket = byChunk.get(ck);
    if (!bucket) {
      bucket = { cx, cz, edits: {} };
      byChunk.set(ck, bucket);
    }
    bucket.edits[key] = val;
  }

  for (const [ck, bucket] of byChunk) {
    try {
      const ref = doc(db, 'privateWorlds', worldId, 'chunks', ck);
      const snap = await getDoc(ref);
      const existing = snap.exists() ? ((snap.data().edits || {}) as Record<string, number>) : {};
      const mergedEdits = { ...existing, ...bucket.edits };
      if (Object.keys(mergedEdits).length > 4096) {
        console.warn(`[WorldRegistry] Chunk ${ck} exceeded 4096 edit limit; skipping cloud flush for this chunk.`);
        continue;
      }
      await setDoc(ref, {
        cx: bucket.cx,
        cz: bucket.cz,
        edits: mergedEdits,
        updatedBy: uid,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      console.warn(`[WorldRegistry] Chunk delta save warning (${ck}):`, err);
    }
  }
}

export async function fetchPublicServers(): Promise<PublicServerListing[]> {
  if (!isMpServerConfiguredForCurrentPlatform()) {
    console.warn('[WorldRegistry] VITE_MP_SERVER_URL is not configured for this APK build.');
    return [];
  }
  try {
    const res = await fetch(`${getMpBaseUrl()}/api/servers`);
    if (!res.ok) throw new Error('Server browser unavailable');
    const json = (await res.json()) as { servers: PublicServerListing[] };
    return Array.isArray(json.servers) ? json.servers : [];
  } catch (err) {
    console.warn('[WorldRegistry] Public server fetch error:', err);
    return [];
  }
}
