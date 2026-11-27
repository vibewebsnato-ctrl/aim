export type CameraViewMode = 'first-person' | 'third-person';

export type ItemCategory =
  | 'consumable'
  | 'fuel'
  | 'repair'
  | 'vehicle-part'
  | 'weapon'
  | 'ammo'
  | 'collectible'
  | 'equipment';

export interface InventoryItemDef {
  id: string;
  name: string;
  category: ItemCategory;
  rarity: 'common' | 'uncommon' | 'rare' | 'artifact';
  description: string;
  iconKey: string;
  weight: number;
  maxStack: number;
  effect?: {
    health?: number;
    hydration?: number;
    nutrition?: number;
    stamina?: number;
    fuel?: number;
    hullRepair?: number;
    ammoAmount?: number;
  };
  weaponId?: WeaponId;
  upgradeSlot?: VehicleUpgradeSlot;
  upgradeTier?: number;
}

export interface InventorySlot {
  itemId: string;
  quantity: number;
}

export type WeaponId = 'arc_pistol' | 'pulse_rifle' | 'shock_baton';

export interface WeaponDef {
  id: WeaponId;
  name: string;
  damage: number;
  fireRate: number; // shots per second
  range: number;
  energyCost: number; // ammo / battery cost per shot (0 for melee)
  projectileSpeed: number;
  color: string;
  description: string;
}

export type VehicleUpgradeSlot =
  | 'engine'
  | 'armor'
  | 'tires'
  | 'storage'
  | 'lights'
  | 'defense';

export interface VehicleUpgradeOption {
  slot: VehicleUpgradeSlot;
  tier: number; // 0 = stock, 1 = tier 1, 2 = tier 2
  name: string;
  description: string;
  requiredItemId?: string;
  scrapCost: number;
  statLabel: string;
}

export interface VehiclePaintOption {
  id: string;
  name: string;
  hex: string;
}

export interface VehicleUpgradesState {
  engine: number;
  armor: number;
  tires: number;
  storage: number;
  lights: number;
  defense: number;
}

export type CarPartSlot =
  | 'bonnet'
  | 'door_left'
  | 'door_right'
  | 'seat_driver'
  | 'seat_passenger'
  | 'engine_block'
  | 'front_bumper'
  | 'wheels';

export type CarPartVariant = 'none' | 'stock' | 'sport' | 'armored';

export interface VehiclePartsState {
  bonnet: CarPartVariant;
  door_left: CarPartVariant;
  door_right: CarPartVariant;
  seat_driver: CarPartVariant;
  seat_passenger: CarPartVariant;
  engine_block: CarPartVariant;
  front_bumper: CarPartVariant;
  wheels: CarPartVariant;
}

export interface CarPartItem {
  id: string;
  slot: CarPartSlot;
  variant: Exclude<CarPartVariant, 'none'>;
  label: string;
}

export const MAX_HANDBAG_OBJECTS = 12;

export type WorldPropKind =
  | 'fuel_jerrycan'
  | 'water_bottle'
  | 'ration_pack'
  | 'med_injector'
  | 'repair_kit'
  | 'energy_cell'
  | 'scrap_metal'
  | 'turbo_intake'
  | 'exo_plating'
  | 'dune_paddles'
  | 'arc_capacitor'
  | 'pulse_rifle'
  | 'supply_crate';

export type PickableObjectData =
  | {
      kind: 'car_part';
      slot: CarPartSlot;
      variant: Exclude<CarPartVariant, 'none'>;
      paintHex?: string;
    }
  | {
      kind: 'prop';
      propKind: WorldPropKind;
      items: { itemId: string; quantity: number }[];
    };

export interface HandBagObject {
  id: string;
  label: string;
  subtitle: string;
  categoryLabel: string;
  data: PickableObjectData;
}

export interface InspectedWorldObject {
  targetType: 'world' | 'cargo' | 'held';
  objectId: string;
  vehicleId?: string;
  label: string;
  subtitle: string;
  categoryLabel: string;
  screenX: number;
  screenY: number;
  canMountOnCar: boolean;
  nearVehicleName?: string;
  canPlaceInPickup: boolean;
  nearPickupName?: string;
  canUnpack: boolean;
}

export interface VehicleState {
  id: string;
  name: string;
  type: 'pickup' | 'coupe' | 'buggy';
  x: number;
  z: number;
  rotationY: number;
  speedKmh: number;
  fuel: number;
  maxFuel: number;
  hull: number;
  maxHull: number;
  headlightsOn: boolean;
  paintId: string;
  upgrades: VehicleUpgradesState;
  parts: VehiclePartsState;
  cargoCount: number;
  maxCargo: number;
}

export type LandmarkType =
  | 'gas_station'
  | 'motel'
  | 'garage'
  | 'shop'
  | 'bunker'
  | 'diner'
  | 'hotel'
  | 'warehouse'
  | 'town'
  | 'village'
  | 'shelter'
  | 'military';

export interface WorldLandmark {
  id: string;
  name: string;
  type: LandmarkType;
  x: number;
  z: number;
  discovered: boolean;
  description: string;
}

export interface AlienPing {
  id: string;
  x: number;
  z: number;
  species: 'stalker' | 'sentinel';
  state: 'patrol' | 'alert' | 'chase' | 'attack';
}

export interface LoreLog {
  id: string;
  title: string;
  location: string;
  text: string;
  found: boolean;
}

export interface GraphicsSettings {
  renderStyle: 'low-poly' | 'realistic';
  shadows: boolean;
  viewDistance: 'medium' | 'high' | 'ultra';
  particleDensity: 'low' | 'medium' | 'high';
  heatHaze: boolean;
  fov: number;
  mouseSensitivity: number;
  masterVolume: number;
}

export interface InteractionPrompt {
  id: string;
  label: string;
  sublabel?: string;
  kind: 'vehicle' | 'loot' | 'beacon' | 'door' | 'car_part' | 'car_mount' | 'pickup_cargo' | 'world_object';
}

export interface GameHUDState {
  started: boolean;
  paused: boolean;
  dead: boolean;
  deathReason: string;
  health: number;
  maxHealth: number;
  stamina: number;
  maxStamina: number;
  hydration: number;
  nutrition: number;
  bodyTempC: number;
  ambientTempC: number;
  shieldActive: boolean;
  shieldEnergy: number;
  cameraMode: CameraViewMode;
  inVehicle: boolean;
  activeVehicle: VehicleState | null;
  nearbyVehicle: VehicleState | null;
  heldPart: CarPartItem | null;
  heldObject: HandBagObject | null;
  handBag: HandBagObject[];
  maxHandBag: number;
  ownedCarParts: CarPartItem[];
  inspectedObject: InspectedWorldObject | null;
  playerX: number;
  playerZ: number;
  playerYaw: number;
  regionName: string;
  timeOfDayHours: number; // 0..24
  dayCount: number;
  weatherCondition: 'Scorching Clear' | 'Dust Gusts' | 'Sandstorm' | 'Desert Night' | 'Dusk Haze';
  equippedWeapon: WeaponId;
  unlockedWeapons: WeaponId[];
  energyCells: number;
  scrapCount: number;
  carryWeight: number;
  maxCarryWeight: number;
  inventory: InventorySlot[];
  interactionPrompt: InteractionPrompt | null;
  landmarks: WorldLandmark[];
  vehicles: VehicleState[];
  alienPings: AlienPing[];
  loreLogs: LoreLog[];
  alienDefeatedCount: number;
  hitMarkerAt: number;
  damageFlashAt: number;
  pointerLocked: boolean;
  notifications: { id: number; text: string; tone: 'info' | 'warn' | 'loot' }[];
}

export const ITEM_CATALOG: Record<string, InventoryItemDef> = {
  water_bottle: {
    id: 'water_bottle',
    name: 'Purified Water',
    category: 'consumable',
    rarity: 'common',
    description: 'Sealed desert canteen water. Restores 35% hydration and cools body heat.',
    iconKey: 'droplets',
    weight: 0.6,
    maxStack: 10,
    effect: { hydration: 35, health: 4 },
  },
  ration_pack: {
    id: 'ration_pack',
    name: 'MRE Ration Pack',
    category: 'consumable',
    rarity: 'common',
    description: 'Vacuum-sealed field ration. Restores 38% nutrition and minor vitality.',
    iconKey: 'utensils',
    weight: 0.5,
    maxStack: 10,
    effect: { nutrition: 38, health: 5 },
  },
  med_injector: {
    id: 'med_injector',
    name: 'Trauma Med-Injector',
    category: 'consumable',
    rarity: 'uncommon',
    description: 'Auto-stabilizing dermal patch and coagulant. Restores 45 HP.',
    iconKey: 'heart-pulse',
    weight: 0.4,
    maxStack: 6,
    effect: { health: 45 },
  },
  fuel_jerrycan: {
    id: 'fuel_jerrycan',
    name: 'Fuel Canister',
    category: 'fuel',
    rarity: 'common',
    description: 'High-octane desert fuel reserve. Refuels nearby or active vehicle by +45 L.',
    iconKey: 'fuel',
    weight: 3.0,
    maxStack: 4,
    effect: { fuel: 45 },
  },
  repair_kit: {
    id: 'repair_kit',
    name: 'Field Repair Kit',
    category: 'repair',
    rarity: 'common',
    description: 'Welding rods, sealant, and torque tools. Repairs +40 vehicle hull integrity.',
    iconKey: 'wrench',
    weight: 2.2,
    maxStack: 5,
    effect: { hullRepair: 40 },
  },
  energy_cell: {
    id: 'energy_cell',
    name: 'Arc Energy Cell',
    category: 'ammo',
    rarity: 'common',
    description: 'Pressurized capacitor pack for Arc Pistol and Kinetic Pulse Rifle (+20 charges).',
    iconKey: 'zap',
    weight: 0.25,
    maxStack: 20,
    effect: { ammoAmount: 20 },
  },
  scrap_metal: {
    id: 'scrap_metal',
    name: 'Salvaged Alloy',
    category: 'vehicle-part',
    rarity: 'common',
    description: 'Machined desert scrap used to fabricate vehicle chassis, armor, and rack upgrades.',
    iconKey: 'cog',
    weight: 0.5,
    maxStack: 50,
  },
  turbo_intake: {
    id: 'turbo_intake',
    name: 'Twin-Turbo Manifold',
    category: 'vehicle-part',
    rarity: 'rare',
    description: 'Salvaged high-boost induction manifold. Unlocks Tier 2 Engine upgrades.',
    iconKey: 'gauge',
    weight: 4.0,
    maxStack: 2,
    upgradeSlot: 'engine',
    upgradeTier: 2,
  },
  exo_plating: {
    id: 'exo_plating',
    name: 'Composite Exo-Plate',
    category: 'vehicle-part',
    rarity: 'rare',
    description: 'Ballistic ceramic-titanium armor sheet. Unlocks Tier 2 Vehicle Armor.',
    iconKey: 'shield',
    weight: 5.0,
    maxStack: 2,
    upgradeSlot: 'armor',
    upgradeTier: 2,
  },
  dune_paddles: {
    id: 'dune_paddles',
    name: 'Desert Sand Tires',
    category: 'vehicle-part',
    rarity: 'uncommon',
    description: 'Deep-lugged off-road compound tires for effortless dune and wash traversal.',
    iconKey: 'circle-dot',
    weight: 4.5,
    maxStack: 2,
    upgradeSlot: 'tires',
    upgradeTier: 2,
  },
  arc_capacitor: {
    id: 'arc_capacitor',
    name: 'Alien Arc Core',
    category: 'collectible',
    rarity: 'artifact',
    description: 'Pulsing extraterrestrial energy matrix harvested from desert anomalies or Sentinels.',
    iconKey: 'cpu',
    weight: 0.8,
    maxStack: 10,
  },
  pulse_rifle: {
    id: 'pulse_rifle',
    name: 'KX-9 Pulse Rifle',
    category: 'weapon',
    rarity: 'rare',
    description: 'Long-barrel kinetic-plasma carbine found in secured desert facilities.',
    iconKey: 'crosshair',
    weight: 3.2,
    maxStack: 1,
    weaponId: 'pulse_rifle',
  },
};

export const WEAPONS: Record<WeaponId, WeaponDef> = {
  arc_pistol: {
    id: 'arc_pistol',
    name: 'Arc Sidearm',
    damage: 28,
    fireRate: 3.2,
    range: 75,
    energyCost: 1,
    projectileSpeed: 95,
    color: '#38bdf8',
    description: 'Compact energy pistol with reliable mid-range plasma bolts.',
  },
  pulse_rifle: {
    id: 'pulse_rifle',
    name: 'KX-9 Pulse Rifle',
    damage: 48,
    fireRate: 5.5,
    range: 130,
    energyCost: 2,
    projectileSpeed: 135,
    color: '#f59e0b',
    description: 'High-velocity long-range pulse rifle capable of staggering Void Sentinels.',
  },
  shock_baton: {
    id: 'shock_baton',
    name: 'Shock Wrench',
    damage: 36,
    fireRate: 2.0,
    range: 3.6,
    energyCost: 0,
    projectileSpeed: 0,
    color: '#fbbf24',
    description: 'Heavy electrified mechanic wrench for close-quarters defense without ammo.',
  },
};

export const VEHICLE_PAINT_OPTIONS: VehiclePaintOption[] = [
  { id: 'rust_ochre', name: 'Desert Ochre', hex: '#b45309' },
  { id: 'bleached_sand', name: 'Sun-Bleached Bone', hex: '#d6ccb8' },
  { id: 'obsidian', name: 'Matte Obsidian', hex: '#262626' },
  { id: 'canyon_red', name: 'Canyon Crimson', hex: '#991b1b' },
  { id: 'tactical_olive', name: 'Tactical Olive', hex: '#4d5d43' },
  { id: 'cobalt_steel', name: 'Cobalt Steel', hex: '#1e40af' },
];

export const VEHICLE_UPGRADE_CATALOG: VehicleUpgradeOption[] = [
  // Engine
  { slot: 'engine', tier: 1, name: 'Tuned V8 Intake', description: 'Increases top speed by +22% and improves hill climb torque.', scrapCost: 4, statLabel: '+22% Speed' },
  { slot: 'engine', tier: 2, name: 'Twin-Turbo Plasma Core', description: 'Maximum desert interceptor speed (+45%) and rapid acceleration.', scrapCost: 8, requiredItemId: 'turbo_intake', statLabel: '+45% Speed' },
  // Armor
  { slot: 'armor', tier: 1, name: 'Welded Steel Bull-Bar', description: 'Adds front steel frame and +40 max hull durability.', scrapCost: 4, statLabel: '+40 Max Hull' },
  { slot: 'armor', tier: 2, name: 'Composite Exo-Plating', description: 'Full side & front armor plating (+90 max hull, -40% alien damage).', scrapCost: 8, requiredItemId: 'exo_plating', statLabel: '+90 Max Hull' },
  // Tires
  { slot: 'tires', tier: 1, name: 'All-Terrain Knobby', description: 'Reinforced tread reduces off-road sand drag by 50%.', scrapCost: 3, statLabel: 'All-Terrain Grip' },
  { slot: 'tires', tier: 2, name: 'Desert Sand Paddles', description: 'Wide paddle tires maintain full highway speed across deep sand dunes.', scrapCost: 7, requiredItemId: 'dune_paddles', statLabel: 'Zero Sand Drag' },
  // Storage
  { slot: 'storage', tier: 1, name: 'Roof Cargo Rack', description: 'Mounts steel roof rack, increasing carry capacity by +15 kg.', scrapCost: 3, statLabel: '+15 kg Capacity' },
  { slot: 'storage', tier: 2, name: 'Expedition Supply Vault', description: 'Heavy armored cargo boxes (+35 kg carry capacity & +30 L fuel tank).', scrapCost: 7, statLabel: '+35 kg / +30 L Tank' },
  // Lights
  { slot: 'lights', tier: 1, name: 'Halogen Rally Pods', description: 'Doubles headlight range for safer night highway runs.', scrapCost: 3, statLabel: '2x Beam Range' },
  { slot: 'lights', tier: 2, name: 'Roof LED Searchlight Bar', description: 'High-lumen desert roof bar illuminating wide canyons at night.', scrapCost: 6, statLabel: 'Full Night Array' },
  // Defense
  { slot: 'defense', tier: 1, name: 'Electrified Bumper', description: 'Ramming aliens at speed deals massive shock impact damage.', scrapCost: 5, statLabel: '2.5x Ram Damage' },
  { slot: 'defense', tier: 2, name: 'Arc Pulse Deterrent', description: 'High-voltage chassis discharge stuns and damages nearby attackers.', scrapCost: 9, requiredItemId: 'arc_capacitor', statLabel: 'Arc Shock Shield' },
];

export const CAR_PART_SLOT_META: Record<
  CarPartSlot,
  { label: string; shortLabel: string; description: string }
> = {
  bonnet: {
    label: 'Bonnet / Hood',
    shortLabel: 'Bonnet',
    description: 'Protects the engine bay; Sport adds cooling vents and Armored mounts a twin-turbo intake.',
  },
  door_left: {
    label: 'Left Door',
    shortLabel: 'L Door',
    description: 'Driver-side sculpted door with mirror & tinted glass; Armored adds ballistic plating.',
  },
  door_right: {
    label: 'Right Door',
    shortLabel: 'R Door',
    description: 'Passenger-side door with mirror & window frame; keeps out desert dust & stalker strikes.',
  },
  seat_driver: {
    label: 'Driver Seat',
    shortLabel: 'Driver Seat',
    description: 'Ergonomic cockpit seat with bolsters & headrest; Sport improves handling response.',
  },
  seat_passenger: {
    label: 'Passenger Seat',
    shortLabel: 'Pass. Seat',
    description: 'Companion bucket seat with harness anchors and leather bolsters.',
  },
  engine_block: {
    label: 'Engine Block',
    shortLabel: 'Engine',
    description: 'Visible beneath the bonnet: Tuned V8 or Twin-Turbo Plasma Block boosts speed & torque.',
  },
  front_bumper: {
    label: 'Front Bumper / Bull-Bar',
    shortLabel: 'Bumper',
    description: 'Front impact bumper; Sport adds tubular bash bar and Armored adds heavy steel bull-bar.',
  },
  wheels: {
    label: 'Wheels & Tires',
    shortLabel: 'Wheels',
    description: '5-spoke alloy rims & deep-tread off-road tires; Armored sand paddles eliminate sand drag.',
  },
};

export const CAR_PART_VARIANT_LABELS: Record<Exclude<CarPartVariant, 'none'>, string> = {
  stock: 'Factory Stock',
  sport: 'Desert Rally Sport',
  armored: 'Heavy Armored Exo',
};

export function formatCarPartLabel(slot: CarPartSlot, variant: Exclude<CarPartVariant, 'none'>): string {
  const prefix = variant === 'stock' ? 'Stock' : variant === 'sport' ? 'Sport' : 'Armored';
  return `${prefix} ${CAR_PART_SLOT_META[slot].shortLabel}`;
}

export interface AIMSaveVehiclePayload {
  id: string;
  x: number;
  z: number;
  rotationY: number;
  fuel: number;
  hull: number;
  headlightsOn: boolean;
  paintId: string;
  upgrades: VehicleUpgradesState;
  parts: VehiclePartsState;
  cargoItems: HandBagObject[];
}

export interface AIMSavePayload {
  version: 1;
  savedAt: string;
  dayCount: number;
  timeOfDayHours: number;
  regionName: string;
  player: {
    x: number;
    y: number;
    z: number;
    yaw: number;
    pitch: number;
    health: number;
    stamina: number;
    hydration: number;
    nutrition: number;
    bodyTempC: number;
    shieldEnergy: number;
  };
  equippedWeapon: WeaponId;
  unlockedWeapons: WeaponId[];
  energySubChargesUsed: number;
  alienDefeatedCount: number;
  inventory: InventorySlot[];
  handBag: HandBagObject[];
  heldObject: HandBagObject | null;
  discoveredLandmarkIds: string[];
  foundLoreLogIds: string[];
  pickedWorldObjectIds: string[];
  collectedBeaconIds: string[];
  activeVehicleId: string | null;
  vehicles: AIMSaveVehiclePayload[];
}
