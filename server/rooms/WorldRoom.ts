import { Room, Client, CloseCode } from 'colyseus';
import { verifyFirebaseIdToken } from '../authVerify.ts';
import {
  clampNumber,
  filterChatMessage,
  RateLimiter,
  sanitizeAvatarMode,
  sanitizeCosmeticId,
  sanitizeSkinTone,
  sanitizeText,
  validateUsername,
} from '../moderation.ts';
import { getPublicServerDef } from '../publicServersConfig.ts';
import { PlayerAppearanceState, PlayerState, WorldMobState, WorldRoomState } from '../schemas.ts';
import { sharedTeamRegistry, MAX_TEAM_SIZE, TeamSnapshot } from '../teamRegistry.ts';

const BEDROCK_BLOCK_ID = 17;
const INFERNO_PORTAL_BLOCK_ID = 111;
const END_PORTAL_FRAME_BLOCK_ID = 149;
const END_PORTAL_BLOCK_ID = 150;
const MAX_BLOCK_ID = 157; // Includes Void (141-148), End (149-156), and Void Portal (157) blocks
const MAX_INTERACT_DIST_SQ = 7.5 * 7.5; // Generous reach with latency cushion
const MAX_PORTAL_DIST_SQ = 18 * 18; // Allows lighting/collapsing taller Obsidian portal frames
const MAX_MOVE_STEP = 14; // Per-tick anti-teleport clamp
const MAX_PORTAL_RECORDS = 200;

type DimensionId = 'overworld' | 'inferno' | 'void' | 'end';

function sanitizeDimension(value: unknown): DimensionId {
  if (value === 'inferno') return 'inferno';
  if (value === 'void') return 'void';
  if (value === 'end') return 'end';
  return 'overworld';
}

interface ServerPortalRecord {
  id: string;
  dim: DimensionId;
  x: number;
  y: number;
  z: number;
  axis: 'x' | 'z';
  linkedDim?: DimensionId;
  linkedX?: number;
  linkedY?: number;
  linkedZ?: number;
}
const VALID_ANIMS = new Set([
  'idle',
  'walk',
  'run',
  'jump',
  'swim',
  'sneak',
  'mine',
  'place',
  'attack',
  'hurt',
  'death',
  'wave',
]);

interface JoinAppearance {
  mode?: string;
  skinId?: string;
  skinTone?: string;
  hairstyle?: string;
  headwear?: string;
  faceAccessory?: string;
  shirt?: string;
  jacket?: string;
  hoodie?: string;
  trousers?: string;
  shorts?: string;
  shoes?: string;
  boots?: string;
  backAccessory?: string;
  specialAccessory?: string;
  completeOutfit?: string;
}

interface WorldJoinOptions {
  idToken?: string;
  username?: string;
  worldId?: string;
  worldName?: string;
  seed?: number;
  gameMode?: 'survival' | 'creative';
  pvpEnabled?: boolean;
  difficulty?: 'peaceful' | 'normal' | 'hard';
  maxPlayers?: number;
  ownerUid?: string;
  moderatorUids?: string[];
  bannedUids?: string[];
  spawnX?: number;
  spawnY?: number;
  spawnZ?: number;
  appearance?: JoinAppearance;
  initialEdits?: Record<string, number>;
  initialInfernoEdits?: Record<string, number>;
  initialVoidEdits?: Record<string, number>;
  initialEndEdits?: Record<string, number>;
  teamId?: string;
  teamCode?: string;
}

interface WorldAuthData {
  uid: string;
  username: string;
  role: 'owner' | 'moderator' | 'member';
  appearance: JoinAppearance;
  spawnX: number;
  spawnY: number;
  spawnZ: number;
  teamId?: string;
  teamCode?: string;
}

interface LiveMobRecord {
  id: string;
  type: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  hp: number;
  maxHp: number;
  anchorX: number;
  anchorZ: number;
  nextWanderAt: number;
}

export interface WorldServerCallbacks {
  onPlayerCountChange?: (worldId: string, count: number) => void;
}

let sharedCallbacks: WorldServerCallbacks = {};
export function setWorldServerCallbacks(cb: WorldServerCallbacks) {
  sharedCallbacks = cb;
}

const activePlayerCounts = new Map<string, number>();
const activeWorldRooms = new Set<WorldRoom>();

export function getActiveWorldPlayerCount(worldId: string): number {
  return activePlayerCounts.get(worldId) || 0;
}

// Forward authoritative team lifecycle events to connected WorldRoom clients
sharedTeamRegistry.setHooks({
  onUpdated: (team: TeamSnapshot) => {
    for (const room of activeWorldRooms) {
      room.notifyTeamUpdated(team);
    }
  },
  onClosed: (teamId: string, _code: string, reason: string) => {
    for (const room of activeWorldRooms) {
      room.notifyTeamClosed(teamId, reason);
    }
  },
  onMemberKicked: (teamId: string, targetUid: string, reason: string) => {
    for (const room of activeWorldRooms) {
      room.disconnectKickedTeamMember(teamId, targetUid, reason);
    }
  },
});

export class WorldRoom extends Room<{ state: WorldRoomState }> {
  maxClients = 24;
  autoDispose = true;
  seatReservationTimeout = 60;

  // Authoritative sparse world block edits ("x,y,z" -> blockId) per dimension
  protected modifiedBlocks = new Map<string, number>();
  protected infernoModifiedBlocks = new Map<string, number>();
  protected voidModifiedBlocks = new Map<string, number>();
  protected endModifiedBlocks = new Map<string, number>();
  protected endPortalFrames = new Map<string, { facing: 'north' | 'south' | 'east' | 'west'; hasEye: boolean }>();
  protected endPortalActivated = false;
  protected endActivePortalKey: string | null = null;
  protected endDragonHp = 200;
  protected endDragonPhase: 'orbit' | 'dive' | 'perch' | 'dying' | 'dead' = 'orbit';
  protected endDragonDefeated = false;
  protected endDragonPos = { x: 0, y: 86, z: -22 };
  protected endDragonYaw = 0;
  protected endDestroyedCrystals = new Set<number>();
  protected endDragonEggCollected = false;
  protected portals: ServerPortalRecord[] = [];
  protected bannedUids = new Set<string>();
  protected mutedUids = new Set<string>();
  protected moderatorUids = new Set<string>();
  protected ownerUid = '';
  protected teamIdBySession = new Map<string, string>();

  // Anti-duplication transaction ledger (per session + recent txIds)
  protected processedTxIds = new Set<string>();
  protected txQueue: string[] = [];

  // Rate limiters
  protected moveLimiter = new RateLimiter(30, 22);
  protected blockLimiter = new RateLimiter(18, 12);
  protected chatLimiter = new RateLimiter(4, 0.7);
  protected combatLimiter = new RateLimiter(8, 5);
  protected signalLimiter = new RateLimiter(60, 40);

  // Authoritative ambient mobs for shared survival
  protected mobRecords = new Map<string, LiveMobRecord>();
  protected nextMobSeq = 1;
  protected isPublic = false;
  protected serverId = '';
  protected tickAccum = 0;

  // Recent chat buffer (ephemeral replay for new joiners)
  protected recentChat: Array<{
    id: string;
    senderUid: string;
    senderUsername: string;
    channel: 'world' | 'server' | 'private';
    text: string;
    ts: number;
  }> = [];

  protected applyAppearance(target: PlayerAppearanceState, src?: JoinAppearance) {
    if (!src) return;
    target.mode = sanitizeAvatarMode(src.mode);
    target.skinId = sanitizeCosmeticId(src.skinId, 'classic_ranger');
    target.skinTone = sanitizeSkinTone(src.skinTone);
    target.hairstyle = sanitizeCosmeticId(src.hairstyle, '');
    target.headwear = sanitizeCosmeticId(src.headwear, '');
    target.faceAccessory = sanitizeCosmeticId(src.faceAccessory, '');
    target.shirt = sanitizeCosmeticId(src.shirt, '');
    target.jacket = sanitizeCosmeticId(src.jacket, '');
    target.hoodie = sanitizeCosmeticId(src.hoodie, '');
    target.trousers = sanitizeCosmeticId(src.trousers, '');
    target.shorts = sanitizeCosmeticId(src.shorts, '');
    target.shoes = sanitizeCosmeticId(src.shoes, '');
    target.boots = sanitizeCosmeticId(src.boots, '');
    target.backAccessory = sanitizeCosmeticId(src.backAccessory, '');
    target.specialAccessory = sanitizeCosmeticId(src.specialAccessory, '');
    target.completeOutfit = sanitizeCosmeticId(src.completeOutfit, '');
  }

  protected configureWorld(options: WorldJoinOptions, isPublic: boolean) {
    this.isPublic = isPublic;
    const state = new WorldRoomState();
    state.isPrivate = !isPublic;

    const boundTeam =
      typeof options.teamId === 'string' && options.teamId
        ? sharedTeamRegistry.getTeamById(options.teamId)
        : null;

    if (isPublic) {
      const targetWorldId = boundTeam?.destinationKind === 'public' ? boundTeam.worldId : String(options.worldId || '');
      const def = getPublicServerDef(targetWorldId);
      if (!def) {
        throw new Error('Unknown public server');
      }
      this.serverId = def.id;
      state.worldId = def.id;
      state.worldName = def.name;
      state.seed = def.seed;
      state.gameMode = def.gameMode;
      state.pvpEnabled = def.pvpEnabled;
      state.difficulty = def.difficulty;
      state.maxPlayers = def.maxPlayers;
      this.maxClients = def.maxPlayers;
      this.setMetadata({
        isPublic: true,
        serverId: def.id,
        worldName: def.name,
        gameMode: def.gameMode,
      });
    } else {
      const wid = sanitizeCosmeticId(boundTeam ? boundTeam.worldId : options.worldId, `pw_${Date.now()}`);
      this.serverId = wid;
      state.worldId = wid;
      state.worldName =
        sanitizeText((boundTeam ? boundTeam.worldName : options.worldName) || 'Private World', 48) ||
        'Private World';
      state.seed = Math.floor(
        clampNumber(boundTeam ? boundTeam.seed : options.seed, -2147483000, 2147483000, 424242)
      );
      const gm = boundTeam ? boundTeam.gameMode : options.gameMode;
      state.gameMode = gm === 'creative' ? 'creative' : 'survival';
      state.pvpEnabled = boundTeam ? boundTeam.pvpEnabled : Boolean(options.pvpEnabled);
      const diff = boundTeam ? boundTeam.difficulty : options.difficulty;
      state.difficulty = diff === 'peaceful' || diff === 'hard' ? diff : 'normal';
      state.maxPlayers = Math.floor(
        clampNumber(boundTeam ? boundTeam.maxPlayers : options.maxPlayers, 2, MAX_TEAM_SIZE, 20)
      );
      this.maxClients = state.maxPlayers;
      this.ownerUid = boundTeam
        ? boundTeam.ownerUid
        : typeof options.ownerUid === 'string'
          ? options.ownerUid
          : '';
      const modSource = boundTeam ? boundTeam.moderatorUids : options.moderatorUids;
      if (Array.isArray(modSource)) {
        for (const u of modSource) {
          if (typeof u === 'string') this.moderatorUids.add(u);
        }
      }
      const banSource = boundTeam ? boundTeam.bannedUids : options.bannedUids;
      if (Array.isArray(banSource)) {
        for (const u of banSource) {
          if (typeof u === 'string') this.bannedUids.add(u);
        }
      }
      if (options.initialEdits && typeof options.initialEdits === 'object') {
        let count = 0;
        for (const [k, v] of Object.entries(options.initialEdits)) {
          if (count > 25000) break;
          if (/^-?\d+,-?\d+,-?\d+$/.test(k) && typeof v === 'number' && v >= 0 && v <= MAX_BLOCK_ID) {
            this.modifiedBlocks.set(k, Math.floor(v));
            count++;
          }
        }
      }
      if (options.initialInfernoEdits && typeof options.initialInfernoEdits === 'object') {
        let count = 0;
        for (const [k, v] of Object.entries(options.initialInfernoEdits)) {
          if (count > 25000) break;
          if (/^-?\d+,-?\d+,-?\d+$/.test(k) && typeof v === 'number' && v >= 0 && v <= MAX_BLOCK_ID) {
            this.infernoModifiedBlocks.set(k, Math.floor(v));
            count++;
          }
        }
      }
      if (options.initialVoidEdits && typeof options.initialVoidEdits === 'object') {
        let count = 0;
        for (const [k, v] of Object.entries(options.initialVoidEdits)) {
          if (count > 25000) break;
          if (/^-?\d+,-?\d+,-?\d+$/.test(k) && typeof v === 'number' && v >= 0 && v <= MAX_BLOCK_ID) {
            this.voidModifiedBlocks.set(k, Math.floor(v));
            count++;
          }
        }
      }
      if (options.initialEndEdits && typeof options.initialEndEdits === 'object') {
        let count = 0;
        for (const [k, v] of Object.entries(options.initialEndEdits)) {
          if (count > 25000) break;
          if (/^-?\d+,-?\d+,-?\d+$/.test(k) && typeof v === 'number' && v >= 0 && v <= MAX_BLOCK_ID) {
            this.endModifiedBlocks.set(k, Math.floor(v));
            count++;
          }
        }
      }
      if (options.initialEndEdits && typeof options.initialEndEdits === 'object') {
        let count = 0;
        for (const [k, v] of Object.entries(options.initialEndEdits)) {
          if (count > 25000) break;
          if (/^-?\d+,-?\d+,-?\d+$/.test(k) && typeof v === 'number' && v >= 0 && v <= MAX_BLOCK_ID) {
            this.endModifiedBlocks.set(k, Math.floor(v));
            count++;
          }
        }
      }
      this.setMetadata({
        isPublic: false,
        worldId: wid,
        worldName: state.worldName,
      });
    }

    this.setState(state);
    this.seedAmbientMobs();
    this.registerHandlers();
    activeWorldRooms.add(this);

    // Server authoritative simulation loop (10 Hz for time + gentle ambient mobs)
    this.setSimulationInterval((dtMs) => this.stepSimulation(dtMs / 1000), 100);
  }

  public notifyTeamUpdated(team: TeamSnapshot) {
    if (team.worldId !== this.state.worldId) return;
    for (const c of this.clients) {
      if (this.teamIdBySession.get(c.sessionId) === team.teamId) {
        c.send('team_updated', { team });
      }
    }
  }

  public notifyTeamClosed(teamId: string, reason: string) {
    for (const c of this.clients) {
      if (this.teamIdBySession.get(c.sessionId) === teamId) {
        c.send('team_closed', { teamId, reason });
        this.teamIdBySession.delete(c.sessionId);
        // Disconnect from private team-locked rooms; public server players may stay notified
        if (!this.isPublic) {
          c.leave(CloseCode.CONSENTED);
        }
      }
    }
  }

  public disconnectKickedTeamMember(teamId: string, targetUid: string, reason: string) {
    for (const c of this.clients) {
      const auth = c.userData as WorldAuthData | undefined;
      if (auth && auth.uid === targetUid && this.teamIdBySession.get(c.sessionId) === teamId) {
        this.teamIdBySession.delete(c.sessionId);
        c.send('kicked', { reason });
        c.leave(CloseCode.CONSENTED);
      }
    }
  }

  protected seedAmbientMobs() {
    if (this.state.gameMode === 'creative') return;
    const starter: Array<{ type: string; x: number; z: number; hp: number }> = [
      { type: 'sheep', x: 8, z: 10, hp: 8 },
      { type: 'cow', x: -12, z: 6, hp: 10 },
      { type: 'pig', x: 14, z: -8, hp: 10 },
      { type: 'chicken', x: -6, z: -14, hp: 4 },
      { type: 'deer', x: 20, z: 14, hp: 10 },
      { type: 'sheep', x: -18, z: 16, hp: 8 },
    ];
    for (const s of starter) {
      const id = `srv_mob_${this.nextMobSeq++}`;
      const rec: LiveMobRecord = {
        id,
        type: s.type,
        x: s.x,
        y: 36,
        z: s.z,
        yaw: 0,
        hp: s.hp,
        maxHp: s.hp,
        anchorX: s.x,
        anchorZ: s.z,
        nextWanderAt: Date.now() + 2000 + Math.random() * 4000,
      };
      this.mobRecords.set(id, rec);
      const ms = new WorldMobState();
      ms.id = rec.id;
      ms.type = rec.type;
      ms.x = rec.x;
      ms.y = rec.y;
      ms.z = rec.z;
      ms.hp = rec.hp;
      ms.maxHp = rec.maxHp;
      this.state.mobs.set(id, ms);
    }
  }

  protected stepSimulation(dt: number) {
    // Advance shared day/night cycle (~16 minutes per day)
    this.state.worldTime += dt / 960;
    if (this.state.worldTime >= 1) {
      this.state.worldTime -= 1;
      this.state.dayCount += 1;
    }

    this.tickAccum += dt;
    if (this.tickAccum < 0.25) return;
    const stepDt = this.tickAccum;
    this.tickAccum = 0;

    const now = Date.now();
    for (const [id, rec] of this.mobRecords) {
      const ms = this.state.mobs.get(id);
      if (!ms) continue;
      if (ms.hurtTimer > 0) {
        ms.hurtTimer = Math.max(0, ms.hurtTimer - stepDt);
      }
      if (now >= rec.nextWanderAt) {
        rec.yaw = Math.random() * Math.PI * 2;
        rec.nextWanderAt = now + 2600 + Math.random() * 4800;
      }
      const speed = 1.1;
      const nx = rec.x + Math.sin(rec.yaw) * speed * stepDt;
      const nz = rec.z + Math.cos(rec.yaw) * speed * stepDt;
      if (Math.hypot(nx - rec.anchorX, nz - rec.anchorZ) <= 20) {
        rec.x = nx;
        rec.z = nz;
      } else {
        rec.yaw += Math.PI * 0.7;
      }
      ms.x = rec.x;
      ms.z = rec.z;
      ms.yaw = rec.yaw;
    }
  }

  protected recordTx(txId: string): boolean {
    if (!txId || txId.length > 80) return false;
    if (this.processedTxIds.has(txId)) return false;
    this.processedTxIds.add(txId);
    this.txQueue.push(txId);
    if (this.txQueue.length > 2000) {
      const old = this.txQueue.shift();
      if (old) this.processedTxIds.delete(old);
    }
    return true;
  }

  protected hasModPower(player: PlayerState): boolean {
    return player.role === 'owner' || player.role === 'moderator';
  }

  protected getBlockMapForDimension(dim: DimensionId): Map<string, number> {
    if (dim === 'inferno') return this.infernoModifiedBlocks;
    if (dim === 'void') return this.voidModifiedBlocks;
    if (dim === 'end') return this.endModifiedBlocks;
    return this.modifiedBlocks;
  }

  protected serializeEndState() {
    return {
      portalFrames: Array.from(this.endPortalFrames.entries()),
      endPortalActivated: this.endPortalActivated,
      activePortalKey: this.endActivePortalKey,
      hp: this.endDragonHp,
      phase: this.endDragonPhase,
      defeated: this.endDragonDefeated,
      pos: { ...this.endDragonPos },
      yaw: this.endDragonYaw,
      destroyedCrystals: Array.from(this.endDestroyedCrystals),
      dragonEggCollected: this.endDragonEggCollected,
    };
  }

  protected serializeEdits(map: Map<string, number>): Record<string, number> {
    const out: Record<string, number> = {};
    for (const [k, v] of map) out[k] = v;
    return out;
  }

  protected registerHandlers() {
    // 1. Throttled movement + animation + posture update
    this.onMessage(
      'move',
      (
        client,
        payload: {
          x?: number;
          y?: number;
          z?: number;
          yaw?: number;
          pitch?: number;
          vx?: number;
          vy?: number;
          vz?: number;
          anim?: string;
          sneaking?: boolean;
          sprinting?: boolean;
          swimming?: boolean;
          heldItem?: string;
          offhandItem?: string;
          dimension?: string;
        }
      ) => {
        const p = this.state.players.get(client.sessionId);
        if (!p || !this.moveLimiter.allow(p.uid)) return;
        // Ignore stale movement packets belonging to a previous dimension after portal travel
        if (payload?.dimension && sanitizeDimension(payload.dimension) !== sanitizeDimension(p.dimension)) {
          return;
        }
        const nx = clampNumber(payload?.x, -40000, 40000, p.x);
        const ny = clampNumber(payload?.y, -20, 260, p.y);
        const nz = clampNumber(payload?.z, -40000, 40000, p.z);

        // Soft anti-teleport clamp on live movement packets
        const dist = Math.hypot(nx - p.x, ny - p.y, nz - p.z);
        if (dist <= MAX_MOVE_STEP || p.anim === 'death') {
          p.x = nx;
          p.y = ny;
          p.z = nz;
        } else {
          client.send('position_correct', { x: p.x, y: p.y, z: p.z, dimension: p.dimension });
        }

        p.yaw = clampNumber(payload?.yaw, -100, 100, p.yaw);
        p.pitch = clampNumber(payload?.pitch, -Math.PI, Math.PI, p.pitch);
        p.vx = clampNumber(payload?.vx, -40, 40, 0);
        p.vy = clampNumber(payload?.vy, -60, 40, 0);
        p.vz = clampNumber(payload?.vz, -40, 40, 0);
        p.sneaking = Boolean(payload?.sneaking);
        p.sprinting = Boolean(payload?.sprinting);
        p.swimming = Boolean(payload?.swimming);
        if (typeof payload?.anim === 'string' && VALID_ANIMS.has(payload.anim)) {
          p.anim = payload.anim;
        }
        if (typeof payload?.heldItem === 'string') {
          p.heldItem = payload.heldItem.slice(0, 48);
        }
        if (typeof payload?.offhandItem === 'string') {
          p.offhandItem = payload.offhandItem.slice(0, 48);
        }
        const teamId = this.teamIdBySession.get(client.sessionId);
        if (teamId) {
          sharedTeamRegistry.updateMemberPosition(
            teamId,
            p.uid,
            p.x,
            p.y,
            p.z,
            sanitizeDimension(p.dimension)
          );
        }
      }
    );

    // 2. Authoritative block break / place validation
    this.onMessage(
      'block_edit',
      (
        client,
        payload: {
          txId?: string;
          x?: number;
          y?: number;
          z?: number;
          blockId?: number;
          action?: 'break' | 'place';
          prevBlockId?: number;
          dimension?: string;
        }
      ) => {
        const p = this.state.players.get(client.sessionId);
        if (!p) return;
        const dim = payload?.dimension ? sanitizeDimension(payload.dimension) : sanitizeDimension(p.dimension);
        if (dim !== sanitizeDimension(p.dimension)) {
          return;
        }
        const txId = typeof payload?.txId === 'string' ? payload.txId : '';
        if (!this.blockLimiter.allow(p.uid)) {
          client.send('block_reject', {
            txId,
            x: payload?.x ?? 0,
            y: payload?.y ?? 0,
            z: payload?.z ?? 0,
            restoreBlockId: payload?.prevBlockId ?? 0,
            reason: 'rate_limit',
          });
          return;
        }
        if (!this.recordTx(txId)) {
          return; // Prevent duplicate replay
        }

        const x = Math.floor(Number(payload?.x));
        const y = Math.floor(Number(payload?.y));
        const z = Math.floor(Number(payload?.z));
        const blockId = Math.floor(Number(payload?.blockId));
        const action = payload?.action === 'place' ? 'place' : 'break';

        if (
          !Number.isFinite(x) ||
          !Number.isFinite(y) ||
          !Number.isFinite(z) ||
          !Number.isFinite(blockId) ||
          y < 0 ||
          y > 250 ||
          blockId < 0 ||
          blockId > MAX_BLOCK_ID
        ) {
          client.send('block_reject', {
            txId,
            x,
            y,
            z,
            restoreBlockId: payload?.prevBlockId ?? 0,
            reason: 'invalid_coords',
          });
          return;
        }

        // Prevent breaking bedrock or authentic Stronghold End Portal Frames/surfaces
        if (
          action === 'break' &&
          (y === 0 ||
            payload?.prevBlockId === BEDROCK_BLOCK_ID ||
            payload?.prevBlockId === END_PORTAL_FRAME_BLOCK_ID ||
            payload?.prevBlockId === END_PORTAL_BLOCK_ID) &&
          this.state.gameMode !== 'creative'
        ) {
          client.send('block_reject', {
            txId,
            x,
            y,
            z,
            restoreBlockId:
              payload?.prevBlockId === END_PORTAL_FRAME_BLOCK_ID
                ? END_PORTAL_FRAME_BLOCK_ID
                : payload?.prevBlockId === END_PORTAL_BLOCK_ID
                  ? END_PORTAL_BLOCK_ID
                  : BEDROCK_BLOCK_ID,
            reason: 'unbreakable',
          });
          return;
        }

        // Distance reach check against player's server-tracked position
        const dx = x + 0.5 - p.x;
        const dy = y + 0.5 - (p.y + 1.2);
        const dz = z + 0.5 - p.z;
        const isPortalBlockEdit =
          blockId === INFERNO_PORTAL_BLOCK_ID ||
          payload?.prevBlockId === INFERNO_PORTAL_BLOCK_ID ||
          blockId === END_PORTAL_BLOCK_ID ||
          payload?.prevBlockId === END_PORTAL_BLOCK_ID;
        const maxDistSq = isPortalBlockEdit ? MAX_PORTAL_DIST_SQ : MAX_INTERACT_DIST_SQ;
        if (dx * dx + dy * dy + dz * dz > maxDistSq) {
          client.send('block_reject', {
            txId,
            x,
            y,
            z,
            restoreBlockId: payload?.prevBlockId ?? 0,
            reason: 'out_of_reach',
            dimension: dim,
          });
          return;
        }

        const key = `${x},${y},${z}`;
        const finalId = action === 'break' ? 0 : blockId;
        this.getBlockMapForDimension(dim).set(key, finalId);

        // Broadcast validated edit to everyone (including ack to sender)
        this.broadcast('block_updated', {
          txId,
          x,
          y,
          z,
          blockId: finalId,
          byUid: p.uid,
          action,
          dimension: dim,
        });
      }
    );

    // 3. Survival vitals sync (HP / hunger / oxygen validated within bounds)
    this.onMessage(
      'vitals',
      (client, payload: { hp?: number; hunger?: number; oxygen?: number }) => {
        const p = this.state.players.get(client.sessionId);
        if (!p) return;
        p.hp = clampNumber(payload?.hp, 0, p.maxHp, p.hp);
        p.hunger = clampNumber(payload?.hunger, 0, 20, p.hunger);
        p.oxygen = clampNumber(payload?.oxygen, 0, 20, p.oxygen);
      }
    );

    // 4. Respawn notification
    this.onMessage(
      'respawn',
      (client, payload: { x?: number; y?: number; z?: number; dimension?: string }) => {
        const p = this.state.players.get(client.sessionId);
        if (!p) return;
        p.hp = p.maxHp;
        p.hunger = 20;
        p.oxygen = 20;
        p.anim = 'idle';
        p.dimension = sanitizeDimension(payload?.dimension);
        p.x = clampNumber(payload?.x, -40000, 40000, 0);
        p.y = clampNumber(payload?.y, 1, 200, 42);
        p.z = clampNumber(payload?.z, -40000, 40000, 0);
        const teamId = this.teamIdBySession.get(client.sessionId);
        if (teamId) {
          sharedTeamRegistry.updateMemberPosition(teamId, p.uid, p.x, p.y, p.z, sanitizeDimension(p.dimension));
        }
        this.broadcast('player_respawn', {
          sessionId: client.sessionId,
          uid: p.uid,
          username: p.username,
          dimension: p.dimension,
        });
      }
    );

    // 5. Inventory transaction ledger ack (prevents duplicate item claims across reconnects)
    this.onMessage('inv_tx', (client, payload: { txId?: string }) => {
      const txId = typeof payload?.txId === 'string' ? payload.txId : '';
      const ok = this.recordTx(txId);
      client.send('inv_tx_ack', { txId, accepted: ok });
    });

    // 6. Player attack (PvP + shared mob combat)
    this.onMessage(
      'attack',
      (
        client,
        payload: {
          targetKind?: 'player' | 'mob';
          targetId?: string;
          damage?: number;
        }
      ) => {
        const attacker = this.state.players.get(client.sessionId);
        if (!attacker || !this.combatLimiter.allow(attacker.uid)) return;
        const dmg = clampNumber(payload?.damage, 1, 14, 2);

        if (payload?.targetKind === 'player') {
          if (!this.state.pvpEnabled) return;
          const victim = this.state.players.get(String(payload.targetId || ''));
          if (!victim || victim.sessionId === attacker.sessionId) return;
          if (sanitizeDimension(victim.dimension) !== sanitizeDimension(attacker.dimension)) return;
          const dist = Math.hypot(victim.x - attacker.x, victim.y - attacker.y, victim.z - attacker.z);
          if (dist > 6.5) return;
          victim.hp = Math.max(0, victim.hp - dmg);
          victim.anim = victim.hp <= 0 ? 'death' : 'hurt';
          const victimClient = this.clients.find((c) => c.sessionId === victim.sessionId);
          victimClient?.send('take_damage', {
            amount: dmg,
            fromUsername: attacker.username,
            fromX: attacker.x,
            fromZ: attacker.z,
          });
          this.broadcast('combat_fx', {
            targetKind: 'player',
            targetId: victim.sessionId,
            damage: dmg,
          });
        } else if (payload?.targetKind === 'mob') {
          const mobId = String(payload.targetId || '');
          const mob = this.mobRecords.get(mobId);
          const ms = this.state.mobs.get(mobId);
          if (!mob || !ms) return;
          if (sanitizeDimension(ms.dimension) !== sanitizeDimension(attacker.dimension)) return;
          const dist = Math.hypot(mob.x - attacker.x, mob.z - attacker.z);
          if (dist > 7.5) return;
          mob.hp = Math.max(0, mob.hp - dmg);
          ms.hp = mob.hp;
          ms.hurtTimer = 0.35;
          if (mob.hp <= 0) {
            this.mobRecords.delete(mobId);
            this.state.mobs.delete(mobId);
            this.broadcast('mob_defeated', { mobId, type: mob.type, byUid: attacker.uid });
            // Respawn ambient wildlife gracefully later
            this.clock.setTimeout(() => {
              if (this.mobRecords.size < 8) {
                const nid = `srv_mob_${this.nextMobSeq++}`;
                const nr: LiveMobRecord = {
                  id: nid,
                  type: mob.type,
                  x: mob.anchorX,
                  y: mob.y,
                  z: mob.anchorZ,
                  yaw: 0,
                  hp: mob.maxHp,
                  maxHp: mob.maxHp,
                  anchorX: mob.anchorX,
                  anchorZ: mob.anchorZ,
                  nextWanderAt: Date.now() + 3000,
                };
                this.mobRecords.set(nid, nr);
                const nms = new WorldMobState();
                nms.id = nr.id;
                nms.type = nr.type;
                nms.x = nr.x;
                nms.y = nr.y;
                nms.z = nr.z;
                nms.hp = nr.hp;
                nms.maxHp = nr.maxHp;
                this.state.mobs.set(nid, nms);
              }
            }, 18000);
          }
        }
      }
    );

    // 7. Moderated Text Chat (world / server / direct PM)
    this.onMessage(
      'chat',
      (
        client,
        payload: {
          text?: string;
          channel?: 'world' | 'server' | 'private';
          toSessionId?: string;
        }
      ) => {
        const sender = this.state.players.get(client.sessionId);
        if (!sender) return;
        if (sender.muted || this.mutedUids.has(sender.uid)) {
          client.send('system_notice', { text: 'You are currently muted in this world.' });
          return;
        }
        if (!this.chatLimiter.allow(sender.uid)) {
          client.send('system_notice', { text: 'Please slow down before sending another message.' });
          return;
        }
        const filtered = filterChatMessage(payload?.text);
        if (!filtered.allowed) {
          client.send('system_notice', { text: filtered.reason || 'Message blocked.' });
          return;
        }
        const msgId = `m_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

        if (payload?.channel === 'private' && payload.toSessionId) {
          const target = this.clients.find((c) => c.sessionId === payload.toSessionId);
          if (!target) return;
          const targetState = this.state.players.get(target.sessionId);
          const pkt = {
            id: msgId,
            senderUid: sender.uid,
            senderUsername: sender.username,
            channel: 'private' as const,
            text: filtered.cleaned,
            toUsername: targetState?.username || 'Player',
            ts: Date.now(),
          };
          client.send('chat_msg', pkt);
          target.send('chat_msg', pkt);
          return;
        }

        const ch = this.isPublic ? 'server' : 'world';
        const pkt = {
          id: msgId,
          senderUid: sender.uid,
          senderUsername: sender.username,
          channel: ch as 'world' | 'server',
          text: filtered.cleaned,
          ts: Date.now(),
        };
        this.recentChat.push(pkt);
        if (this.recentChat.length > 40) this.recentChat.shift();
        this.broadcast('chat_msg', pkt);
      }
    );

    // 8. Owner / Moderator actions (kick, ban, mute, promote)
    this.onMessage(
      'mod_action',
      (
        client,
        payload: {
          action?: 'kick' | 'ban' | 'mute' | 'unmute' | 'promote' | 'demote';
          targetSessionId?: string;
        }
      ) => {
        const actor = this.state.players.get(client.sessionId);
        if (!actor || !this.hasModPower(actor)) return;
        const targetSessionId = String(payload?.targetSessionId || '');
        const targetState = this.state.players.get(targetSessionId);
        const targetClient = this.clients.find((c) => c.sessionId === targetSessionId);
        if (!targetState || targetState.sessionId === actor.sessionId) return;
        if (targetState.role === 'owner') return;

        switch (payload?.action) {
          case 'kick':
            targetClient?.send('kicked', { reason: `Kicked by ${actor.username}` });
            targetClient?.leave(CloseCode.CONSENTED);
            this.broadcast('system_notice', { text: `${targetState.username} was kicked.` });
            break;
          case 'ban':
            this.bannedUids.add(targetState.uid);
            targetClient?.send('kicked', { reason: `Banned by ${actor.username}` });
            targetClient?.leave(CloseCode.CONSENTED);
            this.broadcast('system_notice', { text: `${targetState.username} was banned.` });
            break;
          case 'mute':
            this.mutedUids.add(targetState.uid);
            targetState.muted = true;
            this.broadcast('system_notice', { text: `${targetState.username} was muted.` });
            break;
          case 'unmute':
            this.mutedUids.delete(targetState.uid);
            targetState.muted = false;
            this.broadcast('system_notice', { text: `${targetState.username} was unmuted.` });
            break;
          case 'promote':
            if (actor.role === 'owner') {
              this.moderatorUids.add(targetState.uid);
              targetState.role = 'moderator';
              this.broadcast('system_notice', { text: `${targetState.username} is now a moderator.` });
            }
            break;
          case 'demote':
            if (actor.role === 'owner') {
              this.moderatorUids.delete(targetState.uid);
              targetState.role = 'member';
              this.broadcast('system_notice', { text: `${targetState.username} is now a member.` });
            }
            break;
        }
      }
    );

    // 9. Optional WebRTC Voice Chat Signaling (strictly authorized room peers)
    this.onMessage('voice_state', (client, payload: { enabled?: boolean; speaking?: boolean }) => {
      const p = this.state.players.get(client.sessionId);
      if (!p) return;
      p.voiceEnabled = Boolean(payload?.enabled);
      p.speaking = p.voiceEnabled && Boolean(payload?.speaking);
    });

    this.onMessage(
      'rtc_signal',
      (
        client,
        payload: {
          toSessionId?: string;
          signal?: unknown;
        }
      ) => {
        const sender = this.state.players.get(client.sessionId);
        if (!sender || !this.signalLimiter.allow(sender.uid)) return;
        const toSessionId = String(payload?.toSessionId || '');
        if (!this.state.players.has(toSessionId) || toSessionId === client.sessionId) return;
        const target = this.clients.find((c) => c.sessionId === toSessionId);
        if (!target) return;
        target.send('rtc_signal', {
          fromSessionId: client.sessionId,
          fromUid: sender.uid,
          signal: payload?.signal,
        });
      }
    );

    // 10. Wave emote trigger
    this.onMessage('wave', (client) => {
      const p = this.state.players.get(client.sessionId);
      if (!p) return;
      p.anim = 'wave';
      this.broadcast('player_emote', { sessionId: client.sessionId, emote: 'wave' });
    });

    // 11. Request full snapshot of modified blocks (for join/reconnect/dimension switch)
    this.onMessage('request_edits', (client, payload?: { dimension?: string }) => {
      const p = this.state.players.get(client.sessionId);
      const dim = payload?.dimension
        ? sanitizeDimension(payload.dimension)
        : sanitizeDimension(p?.dimension);
      client.send('world_edits_snapshot', {
        dimension: dim,
        edits: this.serializeEdits(this.getBlockMapForDimension(dim)),
        infernoEdits: this.serializeEdits(this.infernoModifiedBlocks),
        voidEdits: this.serializeEdits(this.voidModifiedBlocks),
        endEdits: this.serializeEdits(this.endModifiedBlocks),
        endState: this.serializeEndState(),
        portals: this.portals,
      });
    });

    // 12. Dimension transition via activated portal (supports Overworld, Inferno, Void)
    this.onMessage(
      'portal:enter',
      (
        client,
        payload: { toDim?: string; x?: number; y?: number; z?: number }
      ) => {
        const p = this.state.players.get(client.sessionId);
        if (!p || !this.blockLimiter.allow(p.uid)) return;
        const toDim = sanitizeDimension(payload?.toDim);
        const nx = clampNumber(payload?.x, -40000, 40000, p.x);
        const ny = clampNumber(payload?.y, 1, 220, p.y);
        const nz = clampNumber(payload?.z, -40000, 40000, p.z);
        p.dimension = toDim;
        p.x = nx;
        p.y = ny;
        p.z = nz;
        p.vx = 0;
        p.vy = 0;
        p.vz = 0;
        const teamId = this.teamIdBySession.get(client.sessionId);
        if (teamId) {
          sharedTeamRegistry.updateMemberPosition(teamId, p.uid, nx, ny, nz, toDim);
        }
        client.send('world_edits_snapshot', {
          dimension: toDim,
          edits: this.serializeEdits(this.getBlockMapForDimension(toDim)),
          infernoEdits: this.serializeEdits(this.infernoModifiedBlocks),
          voidEdits: this.serializeEdits(this.voidModifiedBlocks),
          endEdits: this.serializeEdits(this.endModifiedBlocks),
          endState: this.serializeEndState(),
          portals: this.portals,
        });
        this.broadcast('player_dimension', {
          sessionId: client.sessionId,
          uid: p.uid,
          dimension: toDim,
        });
      }
    );

    // 13. Register validated linked portal anchor
    this.onMessage('portal:register', (client, payload: Partial<ServerPortalRecord>) => {
      const p = this.state.players.get(client.sessionId);
      if (!p || !this.blockLimiter.allow(p.uid)) return;
      const id = sanitizeText(String(payload?.id || ''), 80);
      if (!id) return;
      const dim = sanitizeDimension(payload?.dim);
      const x = clampNumber(payload?.x, -40000, 40000, NaN);
      const y = clampNumber(payload?.y, 0, 250, NaN);
      const z = clampNumber(payload?.z, -40000, 40000, NaN);
      if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return;
      const axis: 'x' | 'z' = payload?.axis === 'z' ? 'z' : 'x';

      const rec: ServerPortalRecord = { id, dim, x, y, z, axis };
      if (
        payload?.linkedDim === 'overworld' ||
        payload?.linkedDim === 'inferno' ||
        payload?.linkedDim === 'void' ||
        payload?.linkedDim === 'end'
      ) {
        rec.linkedDim = payload.linkedDim;
        if (Number.isFinite(payload.linkedX)) rec.linkedX = clampNumber(payload.linkedX, -40000, 40000, 0);
        if (Number.isFinite(payload.linkedY)) rec.linkedY = clampNumber(payload.linkedY, 0, 250, 0);
        if (Number.isFinite(payload.linkedZ)) rec.linkedZ = clampNumber(payload.linkedZ, -40000, 40000, 0);
      }

      const idx = this.portals.findIndex((item) => item.id === rec.id);
      if (idx >= 0) {
        this.portals[idx] = rec;
      } else {
        this.portals.push(rec);
        if (this.portals.length > MAX_PORTAL_RECORDS) {
          this.portals.shift();
        }
      }
      this.broadcast('portal_registered', rec);
    });

    // 14. End Portal & Ender Dragon synchronized events
    this.onMessage(
      'end:frame_fill',
      (client, payload: { wx?: number; wy?: number; wz?: number; facing?: string }) => {
        const p = this.state.players.get(client.sessionId);
        if (!p || !this.blockLimiter.allow(p.uid)) return;
        const wx = Math.floor(Number(payload?.wx));
        const wy = Math.floor(Number(payload?.wy));
        const wz = Math.floor(Number(payload?.wz));
        if (!Number.isFinite(wx) || !Number.isFinite(wy) || !Number.isFinite(wz)) return;
        const facing: 'north' | 'south' | 'east' | 'west' =
          payload?.facing === 'south' || payload?.facing === 'east' || payload?.facing === 'west'
            ? payload.facing
            : 'north';
        const key = `${wx},${wy},${wz}`;
        this.endPortalFrames.set(key, { facing, hasEye: true });
        this.broadcast('end_frame_filled', { wx, wy, wz, facing }, { except: client });
      }
    );

    this.onMessage(
      'end:portal_lit',
      (
        client,
        payload: { portalKey?: string; centerX?: number; centerY?: number; centerZ?: number }
      ) => {
        const p = this.state.players.get(client.sessionId);
        if (!p || !this.blockLimiter.allow(p.uid)) return;
        const cx = Math.floor(Number(payload?.centerX));
        const cy = Math.floor(Number(payload?.centerY));
        const cz = Math.floor(Number(payload?.centerZ));
        if (!Number.isFinite(cx) || !Number.isFinite(cy) || !Number.isFinite(cz)) return;
        this.endPortalActivated = true;
        this.endActivePortalKey = sanitizeText(String(payload?.portalKey || `${cx},${cy},${cz}`), 60);
        const dimMap = this.getBlockMapForDimension(sanitizeDimension(p.dimension));
        for (let dz = -1; dz <= 1; dz++) {
          for (let dx = -1; dx <= 1; dx++) {
            dimMap.set(`${cx + dx},${cy},${cz + dz}`, END_PORTAL_BLOCK_ID);
          }
        }
        this.broadcast(
          'end_portal_lit',
          { portalKey: this.endActivePortalKey, centerX: cx, centerY: cy, centerZ: cz },
          { except: client }
        );
      }
    );

    this.onMessage('end:crystal_break', (client, payload: { index?: number }) => {
      const idx = Math.floor(Number(payload?.index));
      if (!Number.isFinite(idx) || idx < 0 || idx > 12) return;
      this.endDestroyedCrystals.add(idx);
      this.broadcast('end_state_sync', this.serializeEndState(), { except: client });
    });

    this.onMessage(
      'end:dragon_hit',
      (
        client,
        payload: {
          hp?: number;
          phase?: string;
          pos?: { x?: number; y?: number; z?: number };
          yaw?: number;
        }
      ) => {
        if (this.endDragonDefeated) return;
        if (Number.isFinite(payload?.hp)) {
          this.endDragonHp = Math.max(0, Math.min(200, Math.floor(Number(payload.hp))));
        }
        if (
          payload?.phase === 'orbit' ||
          payload?.phase === 'dive' ||
          payload?.phase === 'perch' ||
          payload?.phase === 'dying' ||
          payload?.phase === 'dead'
        ) {
          this.endDragonPhase = payload.phase;
        }
        if (payload?.pos && Number.isFinite(payload.pos.x) && Number.isFinite(payload.pos.y) && Number.isFinite(payload.pos.z)) {
          this.endDragonPos = {
            x: clampNumber(payload.pos.x, -400, 400, 0),
            y: clampNumber(payload.pos.y, 0, 220, 86),
            z: clampNumber(payload.pos.z, -400, 400, 0),
          };
        }
        if (Number.isFinite(payload?.yaw)) {
          this.endDragonYaw = clampNumber(payload.yaw, -Math.PI * 2, Math.PI * 2, 0);
        }
        this.broadcast('end_state_sync', this.serializeEndState(), { except: client });
      }
    );

    this.onMessage('end:dragon_defeat', (client) => {
      if (this.endDragonDefeated) return;
      this.endDragonDefeated = true;
      this.endDragonHp = 0;
      this.endDragonPhase = 'dead';
      this.broadcast('end_state_sync', this.serializeEndState(), { except: client });
    });

    this.onMessage(
      'end:eye_throw',
      (
        client,
        payload: {
          origin?: { x?: number; y?: number; z?: number };
          dir?: { x?: number; y?: number; z?: number };
          willBreak?: boolean;
        }
      ) => {
        if (!payload?.origin || !payload?.dir) return;
        this.broadcast(
          'end_eye_thrown',
          {
            origin: {
              x: clampNumber(payload.origin.x, -40000, 40000, 0),
              y: clampNumber(payload.origin.y, 0, 250, 64),
              z: clampNumber(payload.origin.z, -40000, 40000, 0),
            },
            dir: {
              x: clampNumber(payload.dir.x, -2, 2, 0),
              y: clampNumber(payload.dir.y, -2, 2, 0.3),
              z: clampNumber(payload.dir.z, -2, 2, 1),
            },
            willBreak: Boolean(payload.willBreak),
          },
          { except: client }
        );
      }
    );
  }

  async onAuth(_client: Client, options: WorldJoinOptions): Promise<WorldAuthData> {
    const user = await verifyFirebaseIdToken(options?.idToken);
    if (this.bannedUids.has(user.uid)) {
      throw new Error('You are banned from this world.');
    }

    let verifiedTeamId: string | undefined;
    let verifiedTeamCode: string | undefined;
    if (typeof options?.teamId === 'string' && options.teamId.trim().length > 0) {
      const tid = options.teamId.trim();
      const team = sharedTeamRegistry.getTeamById(tid);
      if (!team || !sharedTeamRegistry.isAuthorizedMember(tid, user.uid)) {
        throw new Error('You are not an active member of this team session.');
      }
      if (team.worldId !== this.state.worldId) {
        throw new Error('Team destination does not match this world session.');
      }
      verifiedTeamId = team.teamId;
      verifiedTeamCode = team.code;
    }

    const v = validateUsername(options?.username || '');
    const username = v.valid && options?.username ? options.username.trim() : `Player_${user.uid.slice(0, 5)}`;

    let role: 'owner' | 'moderator' | 'member' = 'member';
    if (!this.isPublic) {
      if (!this.ownerUid && typeof options?.ownerUid === 'string') {
        this.ownerUid = options.ownerUid;
      }
      if (user.uid === this.ownerUid) role = 'owner';
      else if (this.moderatorUids.has(user.uid)) role = 'moderator';
    }

    return {
      uid: user.uid,
      username,
      role,
      appearance: options?.appearance || {},
      spawnX: clampNumber(options?.spawnX, -40000, 40000, 0),
      spawnY: clampNumber(options?.spawnY, 1, 220, 42),
      spawnZ: clampNumber(options?.spawnZ, -40000, 40000, 0),
      teamId: verifiedTeamId,
      teamCode: verifiedTeamCode,
    };
  }

  onJoin(client: Client, _options: WorldJoinOptions, auth: WorldAuthData) {
    // Evict stale session of the same UID if rejoining freshly (prevents duplicate player ghosts)
    for (const [sid, p] of this.state.players) {
      if (p.uid === auth.uid && sid !== client.sessionId) {
        this.state.players.delete(sid);
        this.teamIdBySession.delete(sid);
      }
    }

    // Restore last known position & dimension for returning team members
    const savedPos = auth.teamId
      ? sharedTeamRegistry.getMemberLastPosition(auth.teamId, auth.uid)
      : null;

    const player = new PlayerState();
    player.sessionId = client.sessionId;
    player.uid = auth.uid;
    player.username = auth.username;
    player.role = auth.role;
    player.dimension = savedPos ? savedPos.dimension : 'overworld';
    player.x = savedPos ? savedPos.x : auth.spawnX;
    player.y = savedPos ? savedPos.y : auth.spawnY;
    player.z = savedPos ? savedPos.z : auth.spawnZ;
    player.connected = true;
    player.muted = this.mutedUids.has(auth.uid);
    this.applyAppearance(player.appearance, auth.appearance);

    this.state.players.set(client.sessionId, player);
    client.userData = auth;

    if (auth.teamId) {
      this.teamIdBySession.set(client.sessionId, auth.teamId);
      sharedTeamRegistry.updateMemberConnection(auth.teamId, auth.uid, 'connected');
      const teamSnap = sharedTeamRegistry.getTeamById(auth.teamId);
      if (teamSnap) {
        client.send('team_updated', { team: teamSnap });
      }
      if (savedPos) {
        client.send('position_correct', savedPos);
      }
    }

    // Update live player count registry
    activePlayerCounts.set(this.serverId, this.state.players.size);
    sharedCallbacks.onPlayerCountChange?.(this.serverId, this.state.players.size);

    const activeDim = sanitizeDimension(player.dimension);
    // Send modified blocks snapshot + Inferno/Void edits + portals + recent chat to joiner
    client.send('world_edits_snapshot', {
      dimension: activeDim,
      edits: this.serializeEdits(this.getBlockMapForDimension(activeDim)),
      infernoEdits: this.serializeEdits(this.infernoModifiedBlocks),
      voidEdits: this.serializeEdits(this.voidModifiedBlocks),
      endEdits: this.serializeEdits(this.endModifiedBlocks),
      endState: this.serializeEndState(),
      portals: this.portals,
    });
    if (this.recentChat.length > 0) {
      client.send('chat_history', { messages: this.recentChat });
    }
    this.broadcast('system_notice', { text: `${auth.username} joined the world.` }, { except: client });
  }

  async onLeave(client: Client, code?: number) {
    const p = this.state.players.get(client.sessionId);
    if (!p) return;
    const teamId = this.teamIdBySession.get(client.sessionId);

    // Allow graceful auto-reconnect for unstable mobile/Wi-Fi connections (45s window)
    if (code !== CloseCode.CONSENTED) {
      p.connected = false;
      p.speaking = false;
      if (teamId) {
        sharedTeamRegistry.updateMemberConnection(teamId, p.uid, 'reconnecting');
      }
      try {
        await this.allowReconnection(client, 45);
        p.connected = true;
        if (teamId) {
          sharedTeamRegistry.updateMemberConnection(teamId, p.uid, 'connected');
          const snap = sharedTeamRegistry.getTeamById(teamId);
          if (snap) client.send('team_updated', { team: snap });
        }
        client.send('position_correct', {
          x: p.x,
          y: p.y,
          z: p.z,
          dimension: sanitizeDimension(p.dimension),
        });
        client.send('reconnected', { ok: true });
        return;
      } catch {
        // Reconnection timed out — clean up room session below
      }
    }

    const username = p.username;
    this.state.players.delete(client.sessionId);
    this.teamIdBySession.delete(client.sessionId);
    this.moveLimiter.delete(p.uid);
    this.blockLimiter.delete(p.uid);
    this.chatLimiter.delete(p.uid);
    this.combatLimiter.delete(p.uid);
    this.signalLimiter.delete(p.uid);

    if (teamId) {
      sharedTeamRegistry.updateMemberConnection(teamId, p.uid, 'offline');
    }

    activePlayerCounts.set(this.serverId, this.state.players.size);
    sharedCallbacks.onPlayerCountChange?.(this.serverId, this.state.players.size);
    this.broadcast('system_notice', { text: `${username} left the world.` });
  }

  onDispose() {
    activeWorldRooms.delete(this);
    activePlayerCounts.delete(this.serverId);
    sharedCallbacks.onPlayerCountChange?.(this.serverId, 0);
  }
}

export class PrivateWorldRoom extends WorldRoom {
  onCreate(options: WorldJoinOptions) {
    this.configureWorld(options, false);
  }
}

export class PublicServerRoom extends WorldRoom {
  onCreate(options: WorldJoinOptions) {
    this.configureWorld(options, true);
  }
}
