export const MATCH_DURATION_SECONDS = 30 * 60;
export const MAX_PLAYERS_PER_MATCH = 50;
export const TARGET_MIN_PLAYERS = 30;
export const HOSTEL_SPAWN_CAPACITY = 10;
export const LOBBY_COUNTDOWN_SECONDS = 5;
export const RECONNECT_GRACE_SECONDS = 25;

export const WORLD_HALF_EXTENT = 240;
export const NOTE_PICKUP_RADIUS = 3.6;

export const PLAYER_SPEEDS = {
  walk: 5.5,
  run: 9.8,
  jumpVelocity: 8.4,
  gravity: 21.5,
  playerRadius: 0.45,
} as const;

export const SURVIVAL_RATES = {
  maxHealth: 100,
  maxHunger: 100,
  maxStamina: 100,
  hungerDrainPerSecond: 0.045,
  starvationDamagePerSecond: 1.4,
  sprintStaminaDrainPerSecond: 18,
  staminaRegenWalkPerSecond: 6,
  staminaRegenIdlePerSecond: 14,
  jumpStaminaCost: 7,
} as const;

export type NoteRarity = 'normal' | 'rare' | 'golden' | 'legendary';

export interface NoteRaritySpec {
  id: NoteRarity;
  label: string;
  subtitle: string;
  points: number;
  hexColor: string;
  spawnWeight: number;
}

export const NOTE_RARITIES: Record<NoteRarity, NoteRaritySpec> = {
  normal: {
    id: 'normal',
    label: 'Normal Note',
    subtitle: 'Class Sheet',
    points: 1,
    hexColor: '#F5EFE6',
    spawnWeight: 66,
  },
  rare: {
    id: 'rare',
    label: 'Rare Note',
    subtitle: 'Topper Module',
    points: 3,
    hexColor: '#38BDF8',
    spawnWeight: 23,
  },
  golden: {
    id: 'golden',
    label: 'Golden Note',
    subtitle: 'AIR Formula Book',
    points: 7,
    hexColor: '#F59E0B',
    spawnWeight: 9,
  },
  legendary: {
    id: 'legendary',
    label: 'Legendary Note',
    subtitle: 'Kota Vault Master Note',
    points: 15,
    hexColor: '#10B981',
    spawnWeight: 2,
  },
};

export const NOTE_SPAWN_CONFIG = {
  fixedAnchorsPerMatch: 10,
  randomNotesPerDistrict: 8,
  minDistanceFromHostelForHighRarity: 40,
  fixedRespawnMs: 45_000,
  randomRespawnMs: 10_000,
} as const;

export type DistrictId =
  'landmark-city' | 'rajiv-gandhi-nagar' | 'talwandi' | 'indra-vihar' | 'vigyan-nagar' | 'kunhadi';

export interface DistrictSpec {
  id: DistrictId;
  name: string;
  subtitle: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  groundColor: string;
}

export const KOTA_DISTRICTS: DistrictSpec[] = [
  {
    id: 'landmark-city',
    name: 'Landmark City',
    subtitle: 'High-Rise Coaching Towers, Hostels & Mega Messes',
    minX: -240,
    maxX: 0,
    minZ: 27,
    maxZ: 240,
    groundColor: '#3F3A34',
  },
  {
    id: 'kunhadi',
    name: 'Kunhadi',
    subtitle: 'Chambal Riverfront, Sunset Pier & Bridge Approaches',
    minX: 0,
    maxX: 240,
    minZ: 27,
    maxZ: 240,
    groundColor: '#334039',
  },
  {
    id: 'rajiv-gandhi-nagar',
    name: 'Rajiv Gandhi Nagar',
    subtitle: 'Academic Corridors, Chai Nukkad & Stationery Lanes',
    minX: -240,
    maxX: 0,
    minZ: -90,
    maxZ: 27,
    groundColor: '#433C33',
  },
  {
    id: 'indra-vihar',
    name: 'Indra Vihar',
    subtitle: 'Photocopy Gali, 24x7 Libraries, Markets & Hostels',
    minX: 0,
    maxX: 240,
    minZ: -90,
    maxZ: 27,
    groundColor: '#3E3933',
  },
  {
    id: 'talwandi',
    name: 'Talwandi',
    subtitle: 'Central Parks, Rose Pergola Hangouts & Residential Lanes',
    minX: -240,
    maxX: 0,
    minZ: -240,
    maxZ: -90,
    groundColor: '#374135',
  },
  {
    id: 'vigyan-nagar',
    name: 'Vigyan Nagar',
    subtitle: 'Old Coaching Squares, Poha Dhabas & Book Markets',
    minX: 0,
    maxX: 240,
    minZ: -240,
    maxZ: -90,
    groundColor: '#423A32',
  },
];

export interface RoadSegmentSpec {
  id: string;
  name: string;
  x: number;
  z: number;
  width: number;
  depth: number;
  orientation: 'ns' | 'ew';
}

export const KOTA_ROADS: RoadSegmentSpec[] = [
  {
    id: 'road-ns-grand',
    name: 'Chambal-Kota Grand Trunk',
    x: 0,
    z: 0,
    width: 16,
    depth: 472,
    orientation: 'ns',
  },
  {
    id: 'road-ns-west-ring',
    name: 'Talwandi-Landmark West Link',
    x: -188,
    z: 0,
    width: 12,
    depth: 420,
    orientation: 'ns',
  },
  {
    id: 'road-ns-east-ring',
    name: 'Vigyan-Kunhadi East Link',
    x: 188,
    z: 0,
    width: 12,
    depth: 420,
    orientation: 'ns',
  },
  {
    id: 'road-ew-academic',
    name: 'Academic Corridor Boulevard',
    x: 0,
    z: 20,
    width: 472,
    depth: 14,
    orientation: 'ew',
  },
  {
    id: 'road-ew-coaching',
    name: 'Coaching & Market Avenue',
    x: 0,
    z: -90,
    width: 472,
    depth: 14,
    orientation: 'ew',
  },
  {
    id: 'road-ew-river-link',
    name: 'Landmark-Kunhadi Link Road',
    x: 0,
    z: 90,
    width: 472,
    depth: 14,
    orientation: 'ew',
  },
  {
    id: 'road-ew-south',
    name: 'Talwandi-Vigyan South Ring',
    x: 0,
    z: -205,
    width: 420,
    depth: 12,
    orientation: 'ew',
  },
  {
    id: 'road-ew-ghat',
    name: 'Chambal Riverfront Parkway',
    x: 0,
    z: 195,
    width: 420,
    depth: 12,
    orientation: 'ew',
  },
];

export interface TrafficSignalIntersection {
  id: string;
  label: string;
  x: number;
  z: number;
}

export const KOTA_INTERSECTIONS: TrafficSignalIntersection[] = [
  { id: 'sig-central-academic', label: 'Kota Gate Chowk', x: 0, z: 20 },
  { id: 'sig-central-clock', label: 'Vigyan-Talwandi Chowk', x: 0, z: -90 },
  { id: 'sig-north-river', label: 'Kunhadi-Landmark Chowk', x: 0, z: 90 },
  { id: 'sig-west-academic', label: 'Rajiv West Circle', x: -188, z: 20 },
  { id: 'sig-east-academic', label: 'Indra Photocopy Circle', x: 188, z: 20 },
  { id: 'sig-east-coaching', label: 'Vigyan Market Circle', x: 188, z: -90 },
];

export interface RoadSignSpec {
  id: string;
  x: number;
  z: number;
  rotY: number;
  topLine: string;
  bottomLine: string;
}

export const KOTA_ROAD_SIGNS: RoadSignSpec[] = [
  {
    id: 'sign-gate-north',
    x: 11,
    z: 31,
    rotY: 0,
    topLine: '← LANDMARK CITY  |  KUNHADI →',
    bottomLine: '↑ CHAMBAL GHAT  ·  STADIUM',
  },
  {
    id: 'sign-gate-west',
    x: -12,
    z: 10,
    rotY: Math.PI / 2,
    topLine: '← RAJIV GANDHI NAGAR',
    bottomLine: 'CHAI NUKKAD · RESOMAX HALL',
  },
  {
    id: 'sign-gate-east',
    x: 12,
    z: 10,
    rotY: -Math.PI / 2,
    topLine: 'INDRA VIHAR →',
    bottomLine: 'PHOTOCOPY GALI · 24x7 LIBRARY',
  },
  {
    id: 'sign-clock-south',
    x: -12,
    z: -101,
    rotY: Math.PI,
    topLine: '← TALWANDI PARK  |  VIGYAN NAGAR →',
    bottomLine: 'COACHING SQUARES & HANGOUTS',
  },
  {
    id: 'sign-kunhadi-bridge',
    x: 11,
    z: 184,
    rotY: 0,
    topLine: 'CHAMBAL RIVERFRONT ↑',
    bottomLine: 'SUNSET PIER · STUDY HALL',
  },
  {
    id: 'sign-talwandi-park',
    x: -135,
    z: -101,
    rotY: Math.PI,
    topLine: 'TALWANDI CENTRAL PARK',
    bottomLine: 'ROSE PERGOLA · GARDEN HOSTEL',
  },
];

export interface LandmarkSpec {
  id: string;
  name: string;
  districtId: DistrictId;
  x: number;
  z: number;
  kind: 'arch' | 'clocktower' | 'bridge' | 'monument';
  description: string;
}

export const KOTA_LANDMARKS: LandmarkSpec[] = [
  {
    id: 'lm-kota-gate',
    name: 'Kota Vidya Archway',
    districtId: 'rajiv-gandhi-nagar',
    x: 0,
    z: 20,
    kind: 'arch',
    description: 'Central Academic Gate connecting all 6 Kota districts.',
  },
  {
    id: 'lm-clock-tower',
    name: 'Kota Heritage Clock Plaza',
    districtId: 'vigyan-nagar',
    x: 16,
    z: -74,
    kind: 'clocktower',
    description: 'Central junction tower between Vigyan Nagar, Talwandi, and Indra Vihar.',
  },
  {
    id: 'lm-chambal-bridge',
    name: 'Chambal River Bridge',
    districtId: 'kunhadi',
    x: 0,
    z: 224,
    kind: 'bridge',
    description: 'Scenic bridge crossing the Chambal riverfront promenade.',
  },
  {
    id: 'lm-kishore-garden',
    name: 'Kota Seven-Wonders Mini Plaza',
    districtId: 'talwandi',
    x: -28,
    z: -124,
    kind: 'monument',
    description: 'Reflection pool and miniature dome landmark in Talwandi.',
  },
];

export interface HostelSpawnSpec {
  id: string;
  name: string;
  districtId: DistrictId;
  x: number;
  z: number;
  roofColor: string;
  uniformColor: string;
  targetCapacity: number;
}

export const HOSTEL_SPAWNS: HostelSpawnSpec[] = [
  {
    id: 'landmark-residency',
    name: 'Landmark Residency',
    districtId: 'landmark-city',
    x: -145,
    z: 125,
    roofColor: '#D97706',
    uniformColor: '#F59E0B',
    targetCapacity: HOSTEL_SPAWN_CAPACITY,
  },
  {
    id: 'rajiv-bhawan',
    name: 'Rajiv Sankalp Bhawan',
    districtId: 'rajiv-gandhi-nagar',
    x: -120,
    z: -35,
    roofColor: '#0284C7',
    uniformColor: '#38BDF8',
    targetCapacity: HOSTEL_SPAWN_CAPACITY,
  },
  {
    id: 'talwandi-heights',
    name: 'Talwandi Garden Hostel',
    districtId: 'talwandi',
    x: -115,
    z: -160,
    roofColor: '#059669',
    uniformColor: '#34D399',
    targetCapacity: HOSTEL_SPAWN_CAPACITY,
  },
  {
    id: 'indra-niwas',
    name: 'Indra Scholars Niwas',
    districtId: 'indra-vihar',
    x: 110,
    z: 0,
    roofColor: '#E11D48',
    uniformColor: '#FB7185',
    targetCapacity: HOSTEL_SPAWN_CAPACITY,
  },
  {
    id: 'vigyan-hostel',
    name: 'Vigyan Gurukul Hostel',
    districtId: 'vigyan-nagar',
    x: 120,
    z: -155,
    roofColor: '#7C3AED',
    uniformColor: '#A78BFA',
    targetCapacity: HOSTEL_SPAWN_CAPACITY,
  },
];

export type BuildingKind =
  | 'coaching'
  | 'library'
  | 'hostel'
  | 'park'
  | 'market'
  | 'chai'
  | 'mess'
  | 'restaurant'
  | 'photocopy'
  | 'stationery'
  | 'hangout'
  | 'residential';

export interface WorldBuildingBox {
  id: string;
  name: string;
  kind: BuildingKind;
  districtId: DistrictId;
  x: number;
  z: number;
  width: number;
  depth: number;
  height: number;
  color: string;
  accentColor: string;
  solid: boolean;
}

export const KOTA_BUILDINGS: WorldBuildingBox[] = [
  // 1. Landmark City
  {
    id: 'sankalp-landmark',
    name: 'Sankalp Apex Tower',
    kind: 'coaching',
    districtId: 'landmark-city',
    x: -168,
    z: 170,
    width: 18,
    depth: 18,
    height: 30,
    color: '#E5DFD3',
    accentColor: '#D97706',
    solid: true,
  },
  {
    id: 'landmark-catalyst',
    name: 'Catalyst Ranker Institute',
    kind: 'coaching',
    districtId: 'landmark-city',
    x: -55,
    z: 135,
    width: 22,
    depth: 18,
    height: 24,
    color: '#DCE2E8',
    accentColor: '#0284C7',
    solid: true,
  },
  {
    id: 'annapurna-mess',
    name: 'Annapurna Mega Mess',
    kind: 'mess',
    districtId: 'landmark-city',
    x: -95,
    z: 128,
    width: 16,
    depth: 12,
    height: 8,
    color: '#E8DEC8',
    accentColor: '#EA580C',
    solid: true,
  },
  {
    id: 'landmark-bazaar',
    name: 'Landmark Student Bazaar',
    kind: 'market',
    districtId: 'landmark-city',
    x: -60,
    z: 60,
    width: 24,
    depth: 14,
    height: 9,
    color: '#DCD4C4',
    accentColor: '#F59E0B',
    solid: true,
  },
  {
    id: 'midnight-kulhad-tapri',
    name: 'Midnight Kulhad Chai Shop',
    kind: 'chai',
    districtId: 'landmark-city',
    x: -118,
    z: 56,
    width: 10,
    depth: 8,
    height: 5,
    color: '#C29B70',
    accentColor: '#15803D',
    solid: true,
  },

  // 2. Kunhadi
  {
    id: 'kunhadi-river-lib',
    name: 'Chambal View Study Hall',
    kind: 'library',
    districtId: 'kunhadi',
    x: 90,
    z: 150,
    width: 20,
    depth: 14,
    height: 11,
    color: '#D6D0C4',
    accentColor: '#0D9488',
    solid: true,
  },
  {
    id: 'riverfront-chai',
    name: 'Riverfront Cutting Chai',
    kind: 'chai',
    districtId: 'kunhadi',
    x: 48,
    z: 174,
    width: 10,
    depth: 8,
    height: 5,
    color: '#C59E74',
    accentColor: '#059669',
    solid: true,
  },
  {
    id: 'kunhadi-residency',
    name: 'Kunhadi River Apartments',
    kind: 'residential',
    districtId: 'kunhadi',
    x: 145,
    z: 135,
    width: 20,
    depth: 16,
    height: 18,
    color: '#DDD5C7',
    accentColor: '#64748B',
    solid: true,
  },
  {
    id: 'chambal-sunset-pier',
    name: 'Chambal Sunset Couple Pier',
    kind: 'hangout',
    districtId: 'kunhadi',
    x: 125,
    z: 207,
    width: 28,
    depth: 11,
    height: 0.4,
    color: '#8B5E3C',
    accentColor: '#FB7185',
    solid: false,
  },
  {
    id: 'chambal-garden',
    name: 'Chambal Riverfront Garden',
    kind: 'park',
    districtId: 'kunhadi',
    x: 45,
    z: 126,
    width: 30,
    depth: 26,
    height: 0.4,
    color: '#2F5E41',
    accentColor: '#4ADE80',
    solid: false,
  },

  // 3. Rajiv Gandhi Nagar
  {
    id: 'resomax-rajiv',
    name: 'ResoMax Academic Hall',
    kind: 'coaching',
    districtId: 'rajiv-gandhi-nagar',
    x: -55,
    z: -40,
    width: 26,
    depth: 18,
    height: 26,
    color: '#DDD7CB',
    accentColor: '#0284C7',
    solid: true,
  },
  {
    id: 'sharma-chai-tapri',
    name: 'Sharma Ji Chai Tapri',
    kind: 'chai',
    districtId: 'rajiv-gandhi-nagar',
    x: -92,
    z: -16,
    width: 10,
    depth: 8,
    height: 5,
    color: '#B8926A',
    accentColor: '#166534',
    solid: true,
  },
  {
    id: 'marwari-bhojanalaya',
    name: 'Marwari Bhojanalaya',
    kind: 'restaurant',
    districtId: 'rajiv-gandhi-nagar',
    x: -148,
    z: -14,
    width: 16,
    depth: 12,
    height: 8,
    color: '#E6D8C3',
    accentColor: '#DC2626',
    solid: true,
  },
  {
    id: 'rajiv-needs-mart',
    name: 'Rajiv Daily Needs Market',
    kind: 'market',
    districtId: 'rajiv-gandhi-nagar',
    x: -152,
    z: -58,
    width: 18,
    depth: 12,
    height: 8,
    color: '#D7CFC0',
    accentColor: '#D97706',
    solid: true,
  },
  {
    id: 'ranker-stationery',
    name: 'Ranker Pen & Register Shop',
    kind: 'stationery',
    districtId: 'rajiv-gandhi-nagar',
    x: -55,
    z: -66,
    width: 16,
    depth: 10,
    height: 7,
    color: '#E2DDD5',
    accentColor: '#2563EB',
    solid: true,
  },

  // 4. Indra Vihar
  {
    id: 'indra-silent-lib',
    name: '24x7 Silent Reading Library',
    kind: 'library',
    districtId: 'indra-vihar',
    x: 65,
    z: 48,
    width: 18,
    depth: 16,
    height: 12,
    color: '#D6D0C4',
    accentColor: '#10B981',
    solid: true,
  },
  {
    id: 'photocopy-gali',
    name: 'Indra Photocopy Arcade',
    kind: 'photocopy',
    districtId: 'indra-vihar',
    x: 152,
    z: -32,
    width: 22,
    depth: 12,
    height: 8,
    color: '#CFC7B8',
    accentColor: '#F59E0B',
    solid: true,
  },
  {
    id: 'xerox-hub-indra',
    name: '10-Paisa Xerox & Binding',
    kind: 'photocopy',
    districtId: 'indra-vihar',
    x: 112,
    z: -56,
    width: 14,
    depth: 10,
    height: 7,
    color: '#D9D3C7',
    accentColor: '#0EA5E9',
    solid: true,
  },
  {
    id: 'indra-tiffin-mess',
    name: 'Indra Tiffin & Mess',
    kind: 'mess',
    districtId: 'indra-vihar',
    x: 48,
    z: -44,
    width: 16,
    depth: 12,
    height: 8,
    color: '#E5DAC5',
    accentColor: '#EA580C',
    solid: true,
  },
  {
    id: 'indra-book-market',
    name: 'Indra Book & Gadgets Market',
    kind: 'market',
    districtId: 'indra-vihar',
    x: 140,
    z: 54,
    width: 24,
    depth: 14,
    height: 9,
    color: '#D8CFC0',
    accentColor: '#E11D48',
    solid: true,
  },

  // 5. Talwandi
  {
    id: 'talwandi-park',
    name: 'Talwandi Central Park',
    kind: 'park',
    districtId: 'talwandi',
    x: -158,
    z: -148,
    width: 34,
    depth: 32,
    height: 0.4,
    color: '#2F5E41',
    accentColor: '#4ADE80',
    solid: false,
  },
  {
    id: 'talwandi-rose-pergola',
    name: 'Talwandi Rose Hangout Spot',
    kind: 'hangout',
    districtId: 'talwandi',
    x: -158,
    z: -116,
    width: 18,
    depth: 10,
    height: 0.4,
    color: '#3F6A4A',
    accentColor: '#F43F5E',
    solid: false,
  },
  {
    id: 'talwandi-library',
    name: 'Talwandi Quiet Study Library',
    kind: 'library',
    districtId: 'talwandi',
    x: -54,
    z: -128,
    width: 18,
    depth: 14,
    height: 10,
    color: '#DAD5CA',
    accentColor: '#059669',
    solid: true,
  },
  {
    id: 'talwandi-quarters',
    name: 'Talwandi Family Residency',
    kind: 'residential',
    districtId: 'talwandi',
    x: -58,
    z: -168,
    width: 22,
    depth: 16,
    height: 18,
    color: '#E3DDD1',
    accentColor: '#475569',
    solid: true,
  },
  {
    id: 'poha-jalebi-junction',
    name: 'Poha-Jalebi Corner Restaurant',
    kind: 'restaurant',
    districtId: 'talwandi',
    x: -105,
    z: -120,
    width: 14,
    depth: 10,
    height: 7,
    color: '#EADAC0',
    accentColor: '#EA580C',
    solid: true,
  },

  // 6. Vigyan Nagar
  {
    id: 'vibrant-vigyan',
    name: 'Vigyan Doubt Center',
    kind: 'coaching',
    districtId: 'vigyan-nagar',
    x: 68,
    z: -148,
    width: 22,
    depth: 18,
    height: 20,
    color: '#E2DCD0',
    accentColor: '#EA580C',
    solid: true,
  },
  {
    id: 'omr-module-mart',
    name: 'OMR & Module Stationery',
    kind: 'stationery',
    districtId: 'vigyan-nagar',
    x: 146,
    z: -122,
    width: 16,
    depth: 10,
    height: 7,
    color: '#DFDAD0',
    accentColor: '#2563EB',
    solid: true,
  },
  {
    id: 'nukkad-dhaba',
    name: 'Vigyan Nukkad Restaurant',
    kind: 'restaurant',
    districtId: 'vigyan-nagar',
    x: 44,
    z: -118,
    width: 14,
    depth: 10,
    height: 7,
    color: '#E7D8C3',
    accentColor: '#B91C1C',
    solid: true,
  },
  {
    id: 'rajasthani-mess',
    name: 'Rajasthani Thali Mess',
    kind: 'mess',
    districtId: 'vigyan-nagar',
    x: 152,
    z: -166,
    width: 16,
    depth: 12,
    height: 8,
    color: '#E9DFCA',
    accentColor: '#D97706',
    solid: true,
  },
  {
    id: 'vigyan-kunj-apts',
    name: 'Vigyan Kunj Apartments',
    kind: 'residential',
    districtId: 'vigyan-nagar',
    x: 108,
    z: -122,
    width: 20,
    depth: 14,
    height: 16,
    color: '#DDD6C8',
    accentColor: '#64748B',
    solid: true,
  },
];

export interface FixedNoteAnchor {
  id: string;
  title: string;
  rarity: NoteRarity;
  districtId: DistrictId;
  x: number;
  z: number;
  hidden?: boolean;
}

export const FIXED_NOTE_ANCHORS: FixedNoteAnchor[] = [
  {
    id: 'fixed-sankalp-rotunda',
    title: 'Organic Chemistry Shortcut Sheet',
    rarity: 'golden',
    districtId: 'landmark-city',
    x: -155,
    z: 168,
    hidden: true,
  },
  {
    id: 'fixed-landmark-mess',
    title: 'Annapurna Mess Morning Formula Card',
    rarity: 'normal',
    districtId: 'landmark-city',
    x: -95,
    z: 118,
  },
  {
    id: 'fixed-landmark-chai',
    title: 'Midnight Kulhad Thermodynamics Notes',
    rarity: 'rare',
    districtId: 'landmark-city',
    x: -118,
    z: 48,
  },
  {
    id: 'fixed-resomax-gate',
    title: 'Rotational Mechanics Past Paper',
    rarity: 'golden',
    districtId: 'rajiv-gandhi-nagar',
    x: -55,
    z: -24,
  },
  {
    id: 'fixed-ranker-alley',
    title: 'Back-Alley Trigonometry Ledger',
    rarity: 'rare',
    districtId: 'rajiv-gandhi-nagar',
    x: -55,
    z: -75,
    hidden: true,
  },
  {
    id: 'fixed-rajiv-bhojanalaya',
    title: 'Atomic Structure Pocket Sheet',
    rarity: 'normal',
    districtId: 'rajiv-gandhi-nagar',
    x: -148,
    z: -24,
  },
  {
    id: 'fixed-indra-lib',
    title: 'AIR 1 Handwritten Calculus Binder',
    rarity: 'legendary',
    districtId: 'indra-vihar',
    x: 65,
    z: 34,
    hidden: true,
  },
  {
    id: 'fixed-photocopy-lane',
    title: 'Xeroxed Ranker Formula Booklet',
    rarity: 'golden',
    districtId: 'indra-vihar',
    x: 152,
    z: -18,
  },
  {
    id: 'fixed-xerox-back',
    title: 'Sealed 10-Paisa Mock Key',
    rarity: 'rare',
    districtId: 'indra-vihar',
    x: 112,
    z: -66,
    hidden: true,
  },
  {
    id: 'fixed-chambal-ghat',
    title: 'Sealed Kota Mock Test Vault',
    rarity: 'legendary',
    districtId: 'kunhadi',
    x: 90,
    z: 168,
    hidden: true,
  },
  {
    id: 'fixed-sunset-pier',
    title: 'Chambal Pier Golden Olympiad Scroll',
    rarity: 'legendary',
    districtId: 'kunhadi',
    x: 135,
    z: 207,
    hidden: true,
  },
  {
    id: 'fixed-chambal-garden',
    title: 'Riverfront Optics Revision Pack',
    rarity: 'rare',
    districtId: 'kunhadi',
    x: 45,
    z: 126,
  },
  {
    id: 'fixed-talwandi-bench',
    title: 'Electrostatics Solved Module',
    rarity: 'rare',
    districtId: 'talwandi',
    x: -158,
    z: -128,
  },
  {
    id: 'fixed-seven-wonders',
    title: 'Seven-Wonders Plaza Golden Binder',
    rarity: 'golden',
    districtId: 'talwandi',
    x: -28,
    z: -135,
    hidden: true,
  },
  {
    id: 'fixed-talwandi-lib-alley',
    title: 'Quiet Library Kinematics Sheet',
    rarity: 'normal',
    districtId: 'talwandi',
    x: -54,
    z: -140,
  },
  {
    id: 'fixed-vigyan-chowk',
    title: 'Periodic Table Mnemonics',
    rarity: 'rare',
    districtId: 'vigyan-nagar',
    x: 68,
    z: -128,
  },
  {
    id: 'fixed-rajasthani-mess-corner',
    title: 'Vigyan Back-Alley Coordination Notes',
    rarity: 'golden',
    districtId: 'vigyan-nagar',
    x: 152,
    z: -177,
    hidden: true,
  },
  {
    id: 'fixed-clock-tower-plaza',
    title: 'Heritage Clock Plaza Study Pack',
    rarity: 'normal',
    districtId: 'vigyan-nagar',
    x: 24,
    z: -74,
  },
];

export interface WorldBenchSpec {
  id: string;
  label: string;
  x: number;
  z: number;
  heading: number;
}

export const WORLD_BENCHES: WorldBenchSpec[] = [
  { id: 'bench-landmark', label: 'Sit at Landmark Hostel Bench', x: -135, z: 128, heading: 0 },
  { id: 'bench-rajiv', label: 'Sit at Rajiv Chai Bench', x: -110, z: -32, heading: 0 },
  { id: 'bench-talwandi', label: 'Sit at Talwandi Park Bench', x: -158, z: -152, heading: Math.PI },
  {
    id: 'bench-talwandi-pergola',
    label: 'Sit at Talwandi Rose Hangout',
    x: -158,
    z: -116,
    heading: 0,
  },
  { id: 'bench-indra', label: 'Sit at Indra Hostel Bench', x: 100, z: 4, heading: 0 },
  { id: 'bench-vigyan', label: 'Sit at Vigyan Chowk Bench', x: 110, z: -152, heading: 0 },
  { id: 'bench-chambal-pier', label: 'Sit at Chambal Sunset Pier', x: 125, z: 207, heading: 0 },
];

export interface SolidObstacleBox {
  id: string;
  name: string;
  x: number;
  z: number;
  width: number;
  depth: number;
  height: number;
  color: string;
  accentColor: string;
}

export const HOSTEL_BUILDING_BOXES: SolidObstacleBox[] = HOSTEL_SPAWNS.map((hostel) => {
  const zOffset = hostel.z <= 5 ? -16 : 16;
  return {
    id: `building-${hostel.id}`,
    name: hostel.name,
    x: hostel.x,
    z: hostel.z + zOffset,
    width: 22,
    depth: 12,
    height: 14,
    color: '#EAE2D3',
    accentColor: hostel.roofColor,
  };
});

export function getSolidObstacleBoxes(): SolidObstacleBox[] {
  const buildings: SolidObstacleBox[] = KOTA_BUILDINGS.filter((b) => b.solid).map((b) => ({
    id: b.id,
    name: b.name,
    x: b.x,
    z: b.z,
    width: b.width,
    depth: b.depth,
    height: b.height,
    color: b.color,
    accentColor: b.accentColor,
  }));
  return [...buildings, ...HOSTEL_BUILDING_BOXES];
}

export function isPointInsideObstacle(x: number, z: number, padding = 1.2): boolean {
  for (const box of getSolidObstacleBoxes()) {
    const halfW = box.width / 2 + padding;
    const halfD = box.depth / 2 + padding;
    if (Math.abs(x - box.x) <= halfW && Math.abs(z - box.z) <= halfD) {
      return true;
    }
  }
  return false;
}

export function getDistrictAt(x: number, z: number): DistrictSpec {
  for (const district of KOTA_DISTRICTS) {
    if (x >= district.minX && x <= district.maxX && z >= district.minZ && z <= district.maxZ) {
      return district;
    }
  }
  return KOTA_DISTRICTS[2];
}

export function formatMatchTimer(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}
