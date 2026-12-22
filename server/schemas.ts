import { Schema, MapSchema, defineTypes } from '@colyseus/schema';

export class PlayerAppearanceState extends Schema {
  mode: string = 'custom';
  skinId: string = 'classic_ranger';
  skinTone: string = '#f0c49b';
  hairstyle: string = 'hair_short';
  headwear: string = '';
  faceAccessory: string = '';
  shirt: string = 'shirt_emerald_tee';
  jacket: string = '';
  hoodie: string = '';
  trousers: string = 'trousers_slate';
  shorts: string = '';
  shoes: string = 'shoes_runner';
  boots: string = '';
  backAccessory: string = '';
  specialAccessory: string = '';
  completeOutfit: string = '';
}

defineTypes(PlayerAppearanceState, {
  mode: 'string',
  skinId: 'string',
  skinTone: 'string',
  hairstyle: 'string',
  headwear: 'string',
  faceAccessory: 'string',
  shirt: 'string',
  jacket: 'string',
  hoodie: 'string',
  trousers: 'string',
  shorts: 'string',
  shoes: 'string',
  boots: 'string',
  backAccessory: 'string',
  specialAccessory: 'string',
  completeOutfit: 'string',
});

export class PlayerState extends Schema {
  sessionId: string = '';
  uid: string = '';
  username: string = 'Player';
  role: string = 'member'; // owner | moderator | member
  dimension: string = 'overworld'; // overworld | inferno | void | end | end
  x: number = 0;
  y: number = 42;
  z: number = 0;
  yaw: number = 0;
  pitch: number = 0;
  vx: number = 0;
  vy: number = 0;
  vz: number = 0;
  anim: string = 'idle'; // idle|walk|run|jump|swim|sneak|mine|place|attack|hurt|death|wave
  sneaking: boolean = false;
  sprinting: boolean = false;
  swimming: boolean = false;
  heldItem: string = '';
  offhandItem: string = '';
  hp: number = 20;
  maxHp: number = 20;
  hunger: number = 20;
  oxygen: number = 20;
  connected: boolean = true;
  muted: boolean = false;
  speaking: boolean = false;
  voiceEnabled: boolean = false;
  appearance: PlayerAppearanceState = new PlayerAppearanceState();
}

defineTypes(PlayerState, {
  sessionId: 'string',
  uid: 'string',
  username: 'string',
  role: 'string',
  dimension: 'string',
  x: 'float32',
  y: 'float32',
  z: 'float32',
  yaw: 'float32',
  pitch: 'float32',
  vx: 'float32',
  vy: 'float32',
  vz: 'float32',
  anim: 'string',
  sneaking: 'boolean',
  sprinting: 'boolean',
  swimming: 'boolean',
  heldItem: 'string',
  offhandItem: 'string',
  hp: 'float32',
  maxHp: 'float32',
  hunger: 'float32',
  oxygen: 'float32',
  connected: 'boolean',
  muted: 'boolean',
  speaking: 'boolean',
  voiceEnabled: 'boolean',
  appearance: PlayerAppearanceState,
});

export class WorldMobState extends Schema {
  id: string = '';
  type: string = 'sheep';
  dimension: string = 'overworld';
  x: number = 0;
  y: number = 42;
  z: number = 0;
  yaw: number = 0;
  hp: number = 10;
  maxHp: number = 10;
  hurtTimer: number = 0;
}

defineTypes(WorldMobState, {
  id: 'string',
  type: 'string',
  dimension: 'string',
  x: 'float32',
  y: 'float32',
  z: 'float32',
  yaw: 'float32',
  hp: 'float32',
  maxHp: 'float32',
  hurtTimer: 'float32',
});

export class WorldRoomState extends Schema {
  worldId: string = '';
  worldName: string = 'BLOCKVERSE';
  isPrivate: boolean = false;
  seed: number = 12345;
  gameMode: string = 'survival';
  pvpEnabled: boolean = false;
  difficulty: string = 'normal';
  worldTime: number = 0.28;
  dayCount: number = 1;
  maxPlayers: number = 16;
  players: MapSchema<PlayerState> = new MapSchema<PlayerState>();
  mobs: MapSchema<WorldMobState> = new MapSchema<WorldMobState>();
}

defineTypes(WorldRoomState, {
  worldId: 'string',
  worldName: 'string',
  isPrivate: 'boolean',
  seed: 'int32',
  gameMode: 'string',
  pvpEnabled: 'boolean',
  difficulty: 'string',
  worldTime: 'float32',
  dayCount: 'int32',
  maxPlayers: 'int32',
  players: { map: PlayerState },
  mobs: { map: WorldMobState },
});

export class PresenceEntry extends Schema {
  uid: string = '';
  username: string = '';
  status: string = 'online'; // online | in_world | offline
  worldName: string = '';
  updatedAt: number = 0;
}

defineTypes(PresenceEntry, {
  uid: 'string',
  username: 'string',
  status: 'string',
  worldName: 'string',
  updatedAt: 'float64',
});

export class LobbyPresenceState extends Schema {
  online: MapSchema<PresenceEntry> = new MapSchema<PresenceEntry>();
}

defineTypes(LobbyPresenceState, {
  online: { map: PresenceEntry },
});
