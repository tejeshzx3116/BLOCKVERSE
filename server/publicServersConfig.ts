export interface PublicServerDefinition {
  id: string;
  name: string;
  description: string;
  region: string;
  biomeFocus: string;
  gameMode: 'survival' | 'creative';
  pvpEnabled: boolean;
  difficulty: 'peaceful' | 'normal' | 'hard';
  maxPlayers: number;
  seed: number;
  featured: boolean;
  tags: string[];
}

/**
 * Expandable catalog of official public BLOCKVERSE multiplayer servers.
 * Add new entries here to scale public realm capacity without rewriting room code.
 */
export const PUBLIC_SERVERS: PublicServerDefinition[] = [
  {
    id: 'verdant-frontier',
    name: 'Verdant Frontier',
    description: 'Flagship survival realm spanning vast plains, ancient forests, and volcanic peaks.',
    region: 'Asia-East',
    biomeFocus: 'All 16 Biomes',
    gameMode: 'survival',
    pvpEnabled: false,
    difficulty: 'normal',
    maxPlayers: 24,
    seed: 20261220,
    featured: true,
    tags: ['Featured', 'PvE', 'Community'],
  },
  {
    id: 'ember-peaks',
    name: 'Ember Peaks',
    description: 'High-stakes survival with friendly PvP enabled across mountains and lava ridges.',
    region: 'Asia-East',
    biomeFocus: 'Mountains & Volcano',
    gameMode: 'survival',
    pvpEnabled: true,
    difficulty: 'hard',
    maxPlayers: 20,
    seed: 91827364,
    featured: true,
    tags: ['Featured', 'PvP', 'Hard'],
  },
  {
    id: 'frostbite-expanse',
    name: 'Frostbite Expanse',
    description: 'Relaxed cooperative building in snowy plains, taiga valleys, and frozen rivers.',
    region: 'Global',
    biomeFocus: 'Snowy & Taiga',
    gameMode: 'survival',
    pvpEnabled: false,
    difficulty: 'peaceful',
    maxPlayers: 20,
    seed: 55102938,
    featured: false,
    tags: ['Chill', 'Co-op', 'Builders'],
  },
  {
    id: 'skyline-creative',
    name: 'Skyline Creative Hub',
    description: 'Open creative canvas for collaborative towns, bridges, and architecture.',
    region: 'Global',
    biomeFocus: 'Plains & Coast',
    gameMode: 'creative',
    pvpEnabled: false,
    difficulty: 'peaceful',
    maxPlayers: 24,
    seed: 77441122,
    featured: false,
    tags: ['Creative', 'Build'],
  },
  {
    id: 'jungle-canopy',
    name: 'Jungle Canopy',
    description: 'Dense tropical exploration, hidden swamp ruins, and deep ocean coral diving.',
    region: 'Global',
    biomeFocus: 'Jungle & Ocean',
    gameMode: 'survival',
    pvpEnabled: false,
    difficulty: 'normal',
    maxPlayers: 20,
    seed: 33445566,
    featured: false,
    tags: ['Exploration', 'PvE'],
  },
];

export function getPublicServerDef(id: string): PublicServerDefinition | undefined {
  return PUBLIC_SERVERS.find((s) => s.id === id);
}
