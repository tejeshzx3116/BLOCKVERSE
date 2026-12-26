import { Client, Room } from '@colyseus/sdk';
import {
  PlayerAnimState,
  PlayerAppearancePayload,
} from '../character/cosmeticCatalog';
import {
  getFreshIdToken,
  getMpBaseUrl,
  isMpServerConfiguredForCurrentPlatform,
} from './socialService';
import type { TeamSnapshotData } from './teamService';
import type { DimensionId, PortalLinkRecord } from '../types';

export interface RemotePlayerSnapshot {
  sessionId: string;
  uid: string;
  username: string;
  role: string;
  dimension: DimensionId;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  anim: PlayerAnimState;
  sneaking: boolean;
  sprinting: boolean;
  swimming: boolean;
  heldItem: string;
  hp: number;
  maxHp: number;
  connected: boolean;
  muted: boolean;
  speaking: boolean;
  voiceEnabled: boolean;
  appearance: PlayerAppearancePayload;
}

export interface RemoteMobSnapshot {
  id: string;
  type: string;
  dimension: DimensionId;
  x: number;
  y: number;
  z: number;
  yaw: number;
  hp: number;
  maxHp: number;
  hurtTimer: number;
}

export interface ChatMessagePacket {
  id: string;
  senderUid: string;
  senderUsername: string;
  channel: 'world' | 'server' | 'private' | 'system';
  text: string;
  toUsername?: string;
  ts: number;
}

export interface BlockUpdatedPacket {
  txId: string;
  x: number;
  y: number;
  z: number;
  blockId: number;
  byUid: string;
  action: 'break' | 'place';
  dimension?: DimensionId;
}

export interface BlockRejectPacket {
  txId: string;
  x: number;
  y: number;
  z: number;
  restoreBlockId: number;
  reason: string;
  dimension?: DimensionId;
}

export interface LivePresenceEntry {
  uid: string;
  username: string;
  status: 'online' | 'in_world' | 'offline';
  worldName: string;
}

export interface JoinWorldParams {
  isPublic: boolean;
  worldId: string;
  worldName: string;
  username: string;
  seed: number;
  gameMode: 'survival' | 'creative';
  pvpEnabled: boolean;
  difficulty: 'peaceful' | 'normal' | 'hard';
  maxPlayers: number;
  ownerUid?: string;
  moderatorUids?: string[];
  bannedUids?: string[];
  spawnX?: number;
  spawnY?: number;
  spawnZ?: number;
  appearance: PlayerAppearancePayload;
  initialEdits?: Record<string, number>;
  initialInfernoEdits?: Record<string, number>;
  initialVoidEdits?: Record<string, number>;
  teamId?: string;
  teamCode?: string;
}

export function resolveSafeWsEndpoint(rawBase: string): string {
  const fallback = 'ws://localhost:3000';
  if (!rawBase || typeof rawBase !== 'string') return fallback;
  const trimmed = rawBase.trim().replace(/\/+$/, '');
  if (!trimmed || trimmed === 'null' || trimmed === 'undefined') return fallback;
  const candidate = trimmed.startsWith('https://')
    ? 'wss://' + trimmed.slice(8)
    : trimmed.startsWith('http://')
      ? 'ws://' + trimmed.slice(7)
      : trimmed;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'ws:' && parsed.protocol !== 'wss:') return fallback;
    if (!parsed.hostname || parsed.hostname === 'null') return fallback;
    const cleanPath =
      parsed.pathname && parsed.pathname !== '/' ? parsed.pathname.replace(/\/+$/, '') : '';
    return `${parsed.protocol}//${parsed.host}${cleanPath}`;
  } catch {
    return fallback;
  }
}

function getWsEndpoint(): string {
  return resolveSafeWsEndpoint(getMpBaseUrl());
}

export interface MpEndStateSnapshot {
  portalFrames?: Array<[string, { facing: 'north' | 'south' | 'east' | 'west'; hasEye: boolean }]>;
  endPortalActivated?: boolean;
  activePortalKey?: string | null;
  hp?: number;
  phase?: string;
  defeated?: boolean;
  pos?: { x: number; y: number; z: number };
  yaw?: number;
  destroyedCrystals?: number[];
  dragonEggCollected?: boolean;
}

export interface MpRoomCallbacks {
  onWorldEditsSnapshot?: (
    edits: Record<string, number>,
    meta?: {
      dimension: DimensionId;
      infernoEdits?: Record<string, number>;
      voidEdits?: Record<string, number>;
      endEdits?: Record<string, number>;
      endState?: MpEndStateSnapshot;
      portals?: PortalLinkRecord[];
    }
  ) => void;
  onPortalRegistered?: (portal: PortalLinkRecord) => void;
  onEndFrameFilled?: (pkt: { wx: number; wy: number; wz: number; facing: 'north' | 'south' | 'east' | 'west' }) => void;
  onEndPortalLit?: (pkt: { portalKey: string; centerX: number; centerY: number; centerZ: number }) => void;
  onEndStateSync?: (state: MpEndStateSnapshot) => void;
  onEndEyeThrown?: (pkt: { origin: { x: number; y: number; z: number }; dir: { x: number; y: number; z: number }; willBreak: boolean }) => void;
  onBlockUpdated?: (pkt: BlockUpdatedPacket) => void;
  onBlockRejected?: (pkt: BlockRejectPacket) => void;
  onChatMessage?: (msg: ChatMessagePacket) => void;
  onTakeDamage?: (pkt: { amount: number; fromUsername: string; fromX: number; fromZ: number }) => void;
  onPositionCorrect?: (pos: { x: number; y: number; z: number; dimension?: DimensionId }) => void;
  onKicked?: (reason: string) => void;
  onConnectionState?: (state: 'connected' | 'reconnecting' | 'disconnected') => void;
  onPlayersChange?: (players: RemotePlayerSnapshot[], mySessionId: string) => void;
  onMobsChange?: (mobs: RemoteMobSnapshot[]) => void;
  onWorldTime?: (worldTime: number, dayCount: number) => void;
  onRtcSignal?: (pkt: { fromSessionId: string; fromUid: string; signal: unknown }) => void;
  onEmote?: (pkt: { sessionId: string; emote: string }) => void;
  onTeamUpdated?: (team: TeamSnapshotData) => void;
  onTeamClosed?: (pkt: { teamId: string; reason: string }) => void;
}

export class MultiplayerClient {
  private client: Client | null = null;
  private endpoint: string;
  private presenceRoom: Room | null = null;
  private presenceConnectPromise: Promise<void> | null = null;
  private presenceGeneration = 0;
  public worldRoom: Room | null = null;
  private lastMoveEmitAt = 0;
  private reconnecting = false;
  private syncTimer: ReturnType<typeof setInterval> | null = null;
  private callbacks: MpRoomCallbacks = {};
  private lastPresenceUids = new Map<string, LivePresenceEntry>();
  private onPresenceUpdate: ((entries: Map<string, LivePresenceEntry>) => void) | null = null;
  private onWorldInvitePing:
    | ((pkt: { fromUid: string; fromUsername: string; worldId: string; worldName: string; inviteCode: string }) => void)
    | null = null;

  constructor(customEndpoint?: string) {
    if (!customEndpoint && !isMpServerConfiguredForCurrentPlatform()) {
      this.endpoint = '';
      this.client = null;
      return;
    }
    this.endpoint = customEndpoint ? resolveSafeWsEndpoint(customEndpoint) : getWsEndpoint();
    try {
      this.client = new Client(this.endpoint);
    } catch (err) {
      console.warn('[MP] Invalid multiplayer endpoint, offline mode active:', this.endpoint, err);
      this.client = null;
    }
  }

  public get sessionId(): string {
    return this.worldRoom?.sessionId || '';
  }

  public get connected(): boolean {
    return Boolean(this.worldRoom);
  }

  public getEndpoint(): string {
    return this.endpoint;
  }

  private requireClient(): Client {
    if (!this.client) {
      throw new Error(
        !isMpServerConfiguredForCurrentPlatform()
          ? 'Multiplayer server URL (VITE_MP_SERVER_URL) is not configured in this APK build.'
          : 'Multiplayer server URL is unavailable in this environment.'
      );
    }
    return this.client;
  }

  private isSeatReservationExpired(err: unknown): boolean {
    if (!err || typeof err !== 'object') return false;
    const e = err as { code?: number; message?: string };
    if (e.code === 524) return true;
    const msg = typeof e.message === 'string' ? e.message.toLowerCase() : '';
    return msg.includes('seat reservation expired') || msg.includes('already consumed');
  }

  public async connectPresence(
    username: string,
    onPresence: (entries: Map<string, LivePresenceEntry>) => void,
    onInvite?: (pkt: { fromUid: string; fromUsername: string; worldId: string; worldName: string; inviteCode: string }) => void
  ): Promise<void> {
    this.onPresenceUpdate = onPresence;
    this.onWorldInvitePing = onInvite || null;

    if (!this.client) {
      return;
    }

    if (this.presenceConnectPromise) {
      return this.presenceConnectPromise;
    }

    const gen = ++this.presenceGeneration;
    const task = (async () => {
      try {
        if (this.presenceRoom) {
          try {
            await this.presenceRoom.leave(true);
          } catch {
            // Ignore already-closed presence room
          }
          this.presenceRoom = null;
        }
        if (gen !== this.presenceGeneration) return;

        let room: Room | null = null;
        const retryDelays = [400, 1000, 2000];
        for (let attempt = 0; attempt <= retryDelays.length; attempt++) {
          const idToken = await getFreshIdToken(false);
          if (gen !== this.presenceGeneration) return;
          try {
            room = await this.requireClient().joinOrCreate('lobby_presence', { idToken, username });
            break;
          } catch (err) {
            if (attempt < retryDelays.length && this.isSeatReservationExpired(err)) {
              await new Promise((res) => setTimeout(res, retryDelays[attempt]));
              if (gen !== this.presenceGeneration) return;
              continue;
            }
            throw err;
          }
        }
        if (!room || gen !== this.presenceGeneration) {
          if (room) {
            try {
              await room.leave(true);
            } catch {
              // Ignore
            }
          }
          return;
        }
        this.presenceRoom = room;
        room.onDrop(() => {
          if (this.presenceRoom === room) {
            this.presenceRoom = null;
          }
        });
        room.onLeave(() => {
          if (this.presenceRoom === room) {
            this.presenceRoom = null;
          }
        });

        room.onStateChange((state: unknown) => {
          const onlineMap = (state as { online?: { forEach: (cb: (v: Record<string, unknown>, k: string) => void) => void } })?.online;
          if (!onlineMap) return;
          const next = new Map<string, LivePresenceEntry>();
          onlineMap.forEach((v, k) => {
            next.set(k, {
              uid: String(v.uid || k),
              username: String(v.username || ''),
              status: v.status === 'in_world' ? 'in_world' : v.status === 'offline' ? 'offline' : 'online',
              worldName: String(v.worldName || ''),
            });
          });
          this.lastPresenceUids = next;
          this.onPresenceUpdate?.(next);
        });

        room.onMessage('world_invite_received', (pkt) => {
          this.onWorldInvitePing?.(pkt);
        });
      } catch (err) {
        console.warn('[MP] Presence connection skipped/unavailable:', err);
      } finally {
        if (gen === this.presenceGeneration) {
          this.presenceConnectPromise = null;
        }
      }
    })();

    this.presenceConnectPromise = task;
    return task;
  }

  public getPresenceMap(): Map<string, LivePresenceEntry> {
    return this.lastPresenceUids;
  }

  public sendPresenceStatus(status: 'online' | 'in_world' | 'offline', worldName = '') {
    this.presenceRoom?.send('status', { status, worldName });
  }

  public pingWorldInvite(toUid: string, worldId: string, worldName: string, inviteCode: string) {
    this.presenceRoom?.send('world_invite_ping', { toUid, worldId, worldName, inviteCode });
  }

  public async joinWorld(params: JoinWorldParams, callbacks: MpRoomCallbacks): Promise<void> {
    await this.leaveWorld();
    this.callbacks = callbacks;
    const roomName = params.isPublic ? 'public_server' : 'private_world';

    let room: Room | null = null;
    const retryDelays = [400, 1000, 2000];
    for (let attempt = 0; attempt <= retryDelays.length; attempt++) {
      const idToken = await getFreshIdToken(false);
      try {
        room = await this.requireClient().joinOrCreate(roomName, {
          idToken,
          worldId: params.worldId,
          worldName: params.worldName,
          username: params.username,
          seed: params.seed,
          gameMode: params.gameMode,
          pvpEnabled: params.pvpEnabled,
          difficulty: params.difficulty,
          maxPlayers: params.maxPlayers,
          ownerUid: params.ownerUid,
          moderatorUids: params.moderatorUids,
          bannedUids: params.bannedUids,
          spawnX: params.spawnX ?? 0,
          spawnY: params.spawnY ?? 42,
          spawnZ: params.spawnZ ?? 0,
          appearance: params.appearance,
          initialEdits: params.initialEdits,
          initialInfernoEdits: params.initialInfernoEdits,
          initialVoidEdits: params.initialVoidEdits,
          teamId: params.teamId,
          teamCode: params.teamCode,
        });
        break;
      } catch (err) {
        if (attempt < retryDelays.length && this.isSeatReservationExpired(err)) {
          await new Promise((res) => setTimeout(res, retryDelays[attempt]));
          continue;
        }
        throw err;
      }
    }
    if (!room) {
      throw new Error('Could not establish multiplayer session. Please try again.');
    }

    this.attachRoomListeners(room);
    this.worldRoom = room;
    this.callbacks.onConnectionState?.('connected');
    this.sendPresenceStatus('in_world', params.worldName);
  }

  private attachRoomListeners(room: Room) {
    room.onMessage(
      'world_edits_snapshot',
      (pkt: {
        dimension?: DimensionId;
        edits?: Record<string, number>;
        infernoEdits?: Record<string, number>;
        voidEdits?: Record<string, number>;
        endEdits?: Record<string, number>;
        endState?: MpEndStateSnapshot;
        portals?: PortalLinkRecord[];
      }) => {
        if (pkt?.edits) {
          const dim: DimensionId =
            pkt.dimension === 'end'
              ? 'end'
              : pkt.dimension === 'void'
                ? 'void'
                : pkt.dimension === 'inferno'
                  ? 'inferno'
                  : 'overworld';
          this.callbacks.onWorldEditsSnapshot?.(pkt.edits, {
            dimension: dim,
            infernoEdits: pkt.infernoEdits,
            voidEdits: pkt.voidEdits,
            endEdits: pkt.endEdits,
            endState: pkt.endState,
            portals: pkt.portals,
          });
        }
      }
    );
    room.onMessage('portal_registered', (portal: PortalLinkRecord) => {
      if (portal && typeof portal.id === 'string') {
        this.callbacks.onPortalRegistered?.(portal);
      }
    });
    room.onMessage('end_frame_filled', (pkt) => {
      if (pkt) this.callbacks.onEndFrameFilled?.(pkt);
    });
    room.onMessage('end_portal_lit', (pkt) => {
      if (pkt) this.callbacks.onEndPortalLit?.(pkt);
    });
    room.onMessage('end_state_sync', (state: MpEndStateSnapshot) => {
      if (state) this.callbacks.onEndStateSync?.(state);
    });
    room.onMessage('end_eye_thrown', (pkt) => {
      if (pkt) this.callbacks.onEndEyeThrown?.(pkt);
    });
    room.onMessage('block_updated', (pkt: BlockUpdatedPacket) => {
      this.callbacks.onBlockUpdated?.(pkt);
    });
    room.onMessage('block_reject', (pkt: BlockRejectPacket) => {
      this.callbacks.onBlockRejected?.(pkt);
    });
    room.onMessage('chat_msg', (msg: ChatMessagePacket) => {
      this.callbacks.onChatMessage?.(msg);
    });
    room.onMessage('chat_history', (pkt: { messages?: ChatMessagePacket[] }) => {
      if (!Array.isArray(pkt?.messages)) return;
      for (const m of pkt.messages) this.callbacks.onChatMessage?.(m);
    });
    room.onMessage('system_notice', (pkt: { text?: string }) => {
      if (!pkt?.text) return;
      this.callbacks.onChatMessage?.({
        id: `sys_${Date.now()}_${Math.random()}`,
        senderUid: 'system',
        senderUsername: 'System',
        channel: 'system',
        text: pkt.text,
        ts: Date.now(),
      });
    });
    room.onMessage('take_damage', (pkt) => {
      this.callbacks.onTakeDamage?.(pkt);
    });
    room.onMessage('position_correct', (pos) => {
      this.callbacks.onPositionCorrect?.(pos);
    });
    room.onMessage('kicked', (pkt: { reason?: string }) => {
      this.callbacks.onKicked?.(pkt?.reason || 'Disconnected by moderator.');
    });
    room.onMessage('rtc_signal', (pkt) => {
      this.callbacks.onRtcSignal?.(pkt);
    });
    room.onMessage('player_emote', (pkt) => {
      this.callbacks.onEmote?.(pkt);
    });
    room.onMessage('reconnected', () => {
      this.callbacks.onConnectionState?.('connected');
    });
    room.onMessage('team_updated', (pkt: { team?: TeamSnapshotData }) => {
      if (pkt?.team) {
        this.callbacks.onTeamUpdated?.(pkt.team);
      }
    });
    room.onMessage('team_closed', (pkt: { teamId?: string; reason?: string }) => {
      if (pkt?.teamId) {
        this.callbacks.onTeamClosed?.({
          teamId: pkt.teamId,
          reason: pkt.reason || 'Team session closed.',
        });
      }
    });

    room.onDrop(() => {
      if (this.reconnecting) return;
      this.reconnecting = true;
      this.callbacks.onConnectionState?.('reconnecting');
      void this.tryAutoReconnect(room);
    });

    room.onLeave(() => {
      if (!this.reconnecting) {
        this.callbacks.onConnectionState?.('disconnected');
      }
    });

    // Periodically extract plain snapshot arrays from Colyseus delta state for React/Three
    if (this.syncTimer) clearInterval(this.syncTimer);
    this.syncTimer = setInterval(() => {
      const r = this.worldRoom;
      if (!r || !r.state) return;
      const st = r.state as {
        worldTime?: number;
        dayCount?: number;
        players?: { forEach: (cb: (p: Record<string, unknown>, k: string) => void) => void };
        mobs?: { forEach: (cb: (m: Record<string, unknown>, k: string) => void) => void };
      };
      if (typeof st.worldTime === 'number' && typeof st.dayCount === 'number') {
        this.callbacks.onWorldTime?.(st.worldTime, st.dayCount);
      }
      if (st.players) {
        const list: RemotePlayerSnapshot[] = [];
        st.players.forEach((p, key) => {
          const ap = (p.appearance || {}) as Record<string, unknown>;
          list.push({
            sessionId: String(p.sessionId || key),
            uid: String(p.uid || ''),
            username: String(p.username || 'Player'),
            role: String(p.role || 'member'),
            dimension:
              p.dimension === 'void'
                ? 'void'
                : p.dimension === 'inferno'
                  ? 'inferno'
                  : 'overworld',
            x: Number(p.x || 0),
            y: Number(p.y || 42),
            z: Number(p.z || 0),
            yaw: Number(p.yaw || 0),
            pitch: Number(p.pitch || 0),
            anim: (String(p.anim || 'idle') as PlayerAnimState),
            sneaking: Boolean(p.sneaking),
            sprinting: Boolean(p.sprinting),
            swimming: Boolean(p.swimming),
            heldItem: String(p.heldItem || ''),
            hp: Number(p.hp ?? 20),
            maxHp: Number(p.maxHp ?? 20),
            connected: Boolean(p.connected ?? true),
            muted: Boolean(p.muted),
            speaking: Boolean(p.speaking),
            voiceEnabled: Boolean(p.voiceEnabled),
            appearance: {
              mode: ap.mode === 'classic' ? 'classic' : 'custom',
              skinId: String(ap.skinId || 'classic_ranger'),
              skinTone: String(ap.skinTone || '#f0c49b'),
              hairstyle: String(ap.hairstyle || ''),
              headwear: String(ap.headwear || ''),
              faceAccessory: String(ap.faceAccessory || ''),
              shirt: String(ap.shirt || ''),
              jacket: String(ap.jacket || ''),
              hoodie: String(ap.hoodie || ''),
              trousers: String(ap.trousers || ''),
              shorts: String(ap.shorts || ''),
              shoes: String(ap.shoes || ''),
              boots: String(ap.boots || ''),
              backAccessory: String(ap.backAccessory || ''),
              specialAccessory: String(ap.specialAccessory || ''),
              completeOutfit: String(ap.completeOutfit || ''),
            },
          });
        });
        this.callbacks.onPlayersChange?.(list, r.sessionId);
      }
      if (st.mobs) {
        const mobs: RemoteMobSnapshot[] = [];
        st.mobs.forEach((m, key) => {
          mobs.push({
            id: String(m.id || key),
            type: String(m.type || 'sheep'),
            dimension: m.dimension === 'inferno' ? 'inferno' : 'overworld',
            x: Number(m.x || 0),
            y: Number(m.y || 40),
            z: Number(m.z || 0),
            yaw: Number(m.yaw || 0),
            hp: Number(m.hp ?? 10),
            maxHp: Number(m.maxHp ?? 10),
            hurtTimer: Number(m.hurtTimer ?? 0),
          });
        });
        this.callbacks.onMobsChange?.(mobs);
      }
    }, 80);
  }

  private async tryAutoReconnect(oldRoom: Room) {
    const delays = [1000, 2000, 4000, 6000];
    for (const d of delays) {
      await new Promise((res) => setTimeout(res, d));
      if (!this.reconnecting || this.worldRoom !== oldRoom) {
        return;
      }
      try {
        const rejoined = await this.requireClient().reconnect(oldRoom.reconnectionToken);
        if (!this.reconnecting || this.worldRoom !== oldRoom) {
          try {
            await rejoined.leave(true);
          } catch {
            // Ignore
          }
          return;
        }
        this.attachRoomListeners(rejoined);
        this.worldRoom = rejoined;
        this.reconnecting = false;
        this.callbacks.onConnectionState?.('connected');
        rejoined.send('request_edits', {});
        return;
      } catch (err) {
        if (this.isSeatReservationExpired(err)) {
          // Reservation/reconnection window is permanently expired on the server
          break;
        }
        // Retry next backoff for transient network failures
      }
    }
    if (this.worldRoom === oldRoom) {
      this.reconnecting = false;
      this.worldRoom = null;
      this.callbacks.onConnectionState?.('disconnected');
    }
  }

  public sendMove(pkt: {
    x: number;
    y: number;
    z: number;
    yaw: number;
    pitch: number;
    vx: number;
    vy: number;
    vz: number;
    anim: PlayerAnimState;
    sneaking: boolean;
    sprinting: boolean;
    swimming: boolean;
    heldItem: string;
    offhandItem: string;
    dimension?: DimensionId;
  }) {
    if (!this.worldRoom) return;
    const now = performance.now();
    if (now - this.lastMoveEmitAt < 75) return; // ~13 Hz mobile-friendly throttle
    this.lastMoveEmitAt = now;
    this.worldRoom.send('move', {
      ...pkt,
      x: Math.round(pkt.x * 100) / 100,
      y: Math.round(pkt.y * 100) / 100,
      z: Math.round(pkt.z * 100) / 100,
      yaw: Math.round(pkt.yaw * 1000) / 1000,
      pitch: Math.round(pkt.pitch * 1000) / 1000,
    });
  }

  public sendBlockEdit(
    x: number,
    y: number,
    z: number,
    blockId: number,
    action: 'break' | 'place',
    prevBlockId: number,
    dimension: DimensionId = 'overworld'
  ): string {
    const txId = `b_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    this.worldRoom?.send('block_edit', { txId, x, y, z, blockId, action, prevBlockId, dimension });
    return txId;
  }

  public sendPortalEnter(toDim: DimensionId, x: number, y: number, z: number) {
    this.worldRoom?.send('portal:enter', { toDim, x, y, z });
  }

  public sendPortalRegister(portal: PortalLinkRecord) {
    this.worldRoom?.send('portal:register', portal);
  }

  public sendEndFrameFill(wx: number, wy: number, wz: number, facing: 'north' | 'south' | 'east' | 'west') {
    this.worldRoom?.send('end:frame_fill', { wx, wy, wz, facing });
  }

  public sendEndPortalLit(portalKey: string, centerX: number, centerY: number, centerZ: number) {
    this.worldRoom?.send('end:portal_lit', { portalKey, centerX, centerY, centerZ });
  }

  public sendEndCrystalBreak(index: number) {
    this.worldRoom?.send('end:crystal_break', { index });
  }

  public sendEndDragonHit(
    hp: number,
    phase: string,
    pos: { x: number; y: number; z: number },
    yaw: number
  ) {
    this.worldRoom?.send('end:dragon_hit', { hp, phase, pos, yaw });
  }

  public sendEndDragonDefeat() {
    this.worldRoom?.send('end:dragon_defeat', {});
  }

  public sendEndEyeThrow(
    origin: { x: number; y: number; z: number },
    dir: { x: number; y: number; z: number },
    willBreak: boolean
  ) {
    this.worldRoom?.send('end:eye_throw', { origin, dir, willBreak });
  }

  public requestEdits(dimension?: DimensionId) {
    this.worldRoom?.send('request_edits', dimension ? { dimension } : {});
  }

  public sendChat(text: string, channel: 'world' | 'server' | 'private' = 'world', toSessionId?: string) {
    this.worldRoom?.send('chat', { text, channel, toSessionId });
  }

  public sendWave() {
    this.worldRoom?.send('wave', {});
  }

  public sendVitals(hp: number, hunger: number, oxygen: number) {
    this.worldRoom?.send('vitals', { hp, hunger, oxygen });
  }

  public sendRespawn(x: number, y: number, z: number, dimension: DimensionId = 'overworld') {
    this.worldRoom?.send('respawn', { x, y, z, dimension });
  }

  public sendAttack(targetKind: 'player' | 'mob', targetId: string, damage: number) {
    this.worldRoom?.send('attack', { targetKind, targetId, damage });
  }

  public sendModAction(
    action: 'kick' | 'ban' | 'mute' | 'unmute' | 'promote' | 'demote',
    targetSessionId: string
  ) {
    this.worldRoom?.send('mod_action', { action, targetSessionId });
  }

  public sendVoiceState(enabled: boolean, speaking: boolean) {
    this.worldRoom?.send('voice_state', { enabled, speaking });
  }

  public sendRtcSignal(toSessionId: string, signal: unknown) {
    this.worldRoom?.send('rtc_signal', { toSessionId, signal });
  }

  public async leaveWorld(): Promise<void> {
    if (this.syncTimer) {
      clearInterval(this.syncTimer);
      this.syncTimer = null;
    }
    this.reconnecting = false;
    const oldRoom = this.worldRoom;
    this.worldRoom = null;
    if (oldRoom) {
      try {
        await oldRoom.leave(true);
      } catch {
        // Ignore already-closed room
      }
    }
    this.sendPresenceStatus('online', '');
  }

  public async dispose(): Promise<void> {
    this.presenceGeneration++;
    await this.leaveWorld();
    if (this.presenceRoom) {
      try {
        await this.presenceRoom.leave(true);
      } catch {
        // Ignore
      }
      this.presenceRoom = null;
    }
  }
}
