import * as THREE from 'three';
import { LoreLog, WorldPropKind } from '../types/game';
import { groundHeightAt } from './terrain';

export interface LootNode {
  id: string;
  label: string;
  items: { itemId: string; quantity: number }[];
  x: number;
  y: number;
  z: number;
  collected: boolean;
  mesh: THREE.Group;
  beaconId?: string;
}

export interface WorldPickablePropSpec {
  id: string;
  label: string;
  propKind: WorldPropKind;
  x: number;
  z: number;
  items: { itemId: string; quantity: number }[];
}

export const INITIAL_LORE_LOGS: LoreLog[] = [
  {
    id: 'log_redrock',
    title: 'Attendant Shift Log #44',
    location: 'Red Rock Gas & Supply',
    text: 'Day 03: The highway went dead at dawn. Radio towers are looping static from Sector-7. Took the Nomad truck keys and locked the back shelf—if anyone passes through, fuel is inside.',
    found: false,
  },
  {
    id: 'log_garage',
    title: 'Mechanic Work Order',
    location: 'Dusty Auto Garage',
    text: 'Customer left the Duster V8 on the pad. Reinforced bull-bars and sand-paddle tires are the only way to survive what is stalking the washes after sunset.',
    found: false,
  },
  {
    id: 'log_motel',
    title: 'Room 2 Voicemail Transcript',
    location: 'Mirage Motel',
    text: 'They move along the power lines when the heat drops. Keep your headlights off if you hear that low metallic chittering in the dunes.',
    found: false,
  },
  {
    id: 'log_store',
    title: 'Supply Manifest',
    location: 'Canyon Outpost Store',
    text: 'Evacuation convoy never arrived from the north canyon. Left remaining water, MREs, and capacitor packs on the rear racks.',
    found: false,
  },
  {
    id: 'log_bunker',
    title: 'Sector-7 Anomaly Brief',
    location: 'Sector-7 Relay Bunker',
    text: 'The desert signal did not originate from Earth. Void Sentinels guard the fractured arc cores—harvesting them powers defensive chassis shields and KX-9 pulse weaponry.',
    found: false,
  },
  {
    id: 'log_diner',
    title: 'Sunstroke Diner Register Note',
    location: 'Sunstroke Diner & Lot',
    text: 'Bridges south over the Arroyo held up, though the riverbed went bone-dry overnight. Left water cases behind the counter for anyone heading toward Grand Horizon.',
    found: false,
  },
  {
    id: 'log_town',
    title: 'Drywater Sheriff Dispatch',
    location: 'Drywater Ghost Town',
    text: 'Whole town packed out along the southern spur toward Apex Freight. Watch the western mesa ridge—something metallic keeps triangulating from Ironrock Shelter.',
    found: false,
  },
  {
    id: 'log_warehouse',
    title: 'Apex Freight Shipping Manifest',
    location: 'Apex Freight Yard',
    text: 'Hauler convoy stalled when the sandstorms rolled in. Reinforced alloy plating, dune tires, and twin-turbo crates are still sealed inside Bay 01 and Bay 02.',
    found: false,
  },
  {
    id: 'log_shelter',
    title: 'Ironrock Shelter Survival Tape',
    location: 'Ironrock Underground Shelter',
    text: 'Airlock seals kept the dust out for weeks. If you are reading this, take the spare capacitor packs and head north through the canyon tunnel toward Fort Bravo.',
    found: false,
  },
  {
    id: 'log_military',
    title: 'Fort Bravo Evacuation Order',
    location: 'Fort Bravo Military Outpost',
    text: 'All personnel pulled back beyond the northern pass. Vanguard recon vehicle left fueled inside the yard—use the pulse rifle armory to clear the highway.',
    found: false,
  },
];

function createBeaconMesh(): THREE.Group {
  const g = new THREE.Group();
  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.36, 0.72, 8),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35, metalness: 0.75 })
  );
  base.position.y = 0.36;
  base.castShadow = true;
  g.add(base);

  const collar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.3, 0.3, 0.08, 8),
    new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.25, metalness: 0.88 })
  );
  collar.position.y = 0.7;
  g.add(collar);

  const orb = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.18, 0),
    new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 2.0 })
  );
  orb.position.y = 0.96;
  g.add(orb);

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.36, 0.42, 24),
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.6,
      side: THREE.DoubleSide,
    })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.04;
  g.add(ring);

  return g;
}

function mapKindToWorldProp(
  kind: 'crate' | 'fuel' | 'med' | 'part' | 'weapon' | 'beacon',
  items: { itemId: string; quantity: number }[]
): WorldPropKind {
  const firstId = items[0]?.itemId;
  if (kind === 'fuel' || firstId === 'fuel_jerrycan') return 'fuel_jerrycan';
  if (kind === 'med' || firstId === 'med_injector') return 'med_injector';
  if (kind === 'weapon' || firstId === 'pulse_rifle') return 'pulse_rifle';
  if (firstId === 'turbo_intake') return 'turbo_intake';
  if (firstId === 'exo_plating') return 'exo_plating';
  if (firstId === 'dune_paddles') return 'dune_paddles';
  if (firstId === 'arc_capacitor') return 'arc_capacitor';
  if (firstId === 'repair_kit') return 'repair_kit';
  if (firstId === 'water_bottle' && items.length === 1) return 'water_bottle';
  if (firstId === 'ration_pack' && items.length === 1) return 'ration_pack';
  if (firstId === 'energy_cell' && items.length === 1) return 'energy_cell';
  if (firstId === 'scrap_metal') return 'scrap_metal';
  return 'supply_crate';
}

export function spawnWorldLoot(scene: THREE.Scene): {
  beacons: LootNode[];
  propSpecs: WorldPickablePropSpec[];
} {
  const definitions: {
    id: string;
    label: string;
    kind: 'crate' | 'fuel' | 'med' | 'part' | 'weapon' | 'beacon';
    propKind?: WorldPropKind;
    x: number;
    z: number;
    yOffset?: number;
    items: { itemId: string; quantity: number }[];
    beaconId?: string;
  }[] = [
    // Immediate extra realistic items right beside Nomad Pickup at Red Rock Station
    {
      id: 'loot_gs_water_canteen',
      label: 'Purified Water Jug',
      kind: 'crate',
      propKind: 'water_bottle',
      x: -10.2,
      z: -8.8,
      items: [{ itemId: 'water_bottle', quantity: 2 }],
    },
    {
      id: 'loot_gs_toolbox',
      label: 'Mechanic Repair Toolbox',
      kind: 'part',
      propKind: 'repair_kit',
      x: -6.2,
      z: -10.2,
      items: [{ itemId: 'repair_kit', quantity: 1 }],
    },
    {
      id: 'loot_gs_energy_pack',
      label: 'Arc Energy Cell Pack',
      kind: 'part',
      propKind: 'energy_cell',
      x: -9.5,
      z: -17.2,
      items: [{ itemId: 'energy_cell', quantity: 2 }],
    },
    // --- RED ROCK GAS STATION (-20, -18) ---
    {
      id: 'loot_gs_fuel1',
      label: 'Fuel Canister',
      kind: 'fuel',
      x: -13.5,
      z: -16.5,
      items: [{ itemId: 'fuel_jerrycan', quantity: 1 }],
    },
    {
      id: 'loot_gs_counter',
      label: 'Station Supply Crate',
      kind: 'crate',
      x: -24.5,
      z: -21.0,
      items: [
        { itemId: 'water_bottle', quantity: 2 },
        { itemId: 'ration_pack', quantity: 2 },
        { itemId: 'energy_cell', quantity: 2 },
      ],
    },
    {
      id: 'loot_gs_med',
      label: 'First-Aid Kit & Repair Tools',
      kind: 'med',
      x: -26.0,
      z: -16.8,
      items: [
        { itemId: 'med_injector', quantity: 1 },
        { itemId: 'repair_kit', quantity: 1 },
        { itemId: 'scrap_metal', quantity: 4 },
      ],
    },
    {
      id: 'loot_gs_log',
      label: 'Attendant Signal Beacon',
      kind: 'beacon',
      x: -22.2,
      z: -23.0,
      items: [{ itemId: 'scrap_metal', quantity: 2 }],
      beaconId: 'log_redrock',
    },

    // --- DUSTY AUTO GARAGE (-33, -185) ---
    {
      id: 'loot_gar_parts1',
      label: 'Twin-Turbo & Alloy Crate',
      kind: 'part',
      x: -37.2,
      z: -188.5,
      items: [
        { itemId: 'turbo_intake', quantity: 1 },
        { itemId: 'scrap_metal', quantity: 6 },
        { itemId: 'repair_kit', quantity: 2 },
      ],
    },
    {
      id: 'loot_gar_tires',
      label: 'Desert Sand Tires & Fuel',
      kind: 'part',
      x: -30.5,
      z: -180.5,
      items: [
        { itemId: 'dune_paddles', quantity: 1 },
        { itemId: 'fuel_jerrycan', quantity: 1 },
      ],
    },
    {
      id: 'loot_gar_log',
      label: 'Garage Work Log',
      kind: 'beacon',
      x: -36.0,
      z: -183.0,
      items: [{ itemId: 'energy_cell', quantity: 2 }],
      beaconId: 'log_garage',
    },

    // --- MIRAGE MOTEL (24, 180) ---
    {
      id: 'loot_motel_r1',
      label: 'Motel Room 1 Cache',
      kind: 'crate',
      x: 27.5,
      z: 173.4,
      items: [
        { itemId: 'water_bottle', quantity: 2 },
        { itemId: 'med_injector', quantity: 2 },
      ],
    },
    {
      id: 'loot_motel_r2',
      label: 'Room 2 Voicemail Beacon',
      kind: 'beacon',
      x: 27.0,
      z: 180.0,
      items: [{ itemId: 'energy_cell', quantity: 3 }],
      beaconId: 'log_motel',
    },
    {
      id: 'loot_motel_r3',
      label: 'Exo-Armor & Scrap Stash',
      kind: 'part',
      x: 28.0,
      z: 186.6,
      items: [
        { itemId: 'exo_plating', quantity: 1 },
        { itemId: 'scrap_metal', quantity: 5 },
      ],
    },

    // --- OUTPOST GENERAL STORE (22, -360) ---
    {
      id: 'loot_store_1',
      label: 'Ration & Water Pallet',
      kind: 'crate',
      x: 26.5,
      z: -362.5,
      items: [
        { itemId: 'water_bottle', quantity: 3 },
        { itemId: 'ration_pack', quantity: 3 },
        { itemId: 'med_injector', quantity: 1 },
      ],
    },
    {
      id: 'loot_store_2',
      label: 'Fuel & Energy Reserve',
      kind: 'fuel',
      x: 26.5,
      z: -357.0,
      items: [
        { itemId: 'fuel_jerrycan', quantity: 2 },
        { itemId: 'energy_cell', quantity: 4 },
      ],
    },
    {
      id: 'loot_store_log',
      label: 'Outpost Manifest Beacon',
      kind: 'beacon',
      x: 21.5,
      z: -360.0,
      items: [{ itemId: 'scrap_metal', quantity: 4 }],
      beaconId: 'log_store',
    },

    // --- SECTOR-7 RELAY BUNKER (165, 45) ---
    {
      id: 'loot_bunker_rifle',
      label: 'KX-9 Pulse Rifle Locker',
      kind: 'weapon',
      x: 167.5,
      z: 42.5,
      items: [
        { itemId: 'pulse_rifle', quantity: 1 },
        { itemId: 'energy_cell', quantity: 5 },
      ],
    },
    {
      id: 'loot_bunker_core',
      label: 'Alien Arc Core Containment',
      kind: 'part',
      x: 167.5,
      z: 48.0,
      items: [
        { itemId: 'arc_capacitor', quantity: 2 },
        { itemId: 'exo_plating', quantity: 1 },
        { itemId: 'scrap_metal', quantity: 8 },
      ],
    },
    {
      id: 'loot_bunker_log',
      label: 'Sector-7 Research Terminal',
      kind: 'beacon',
      x: 164.0,
      z: 45.0,
      items: [{ itemId: 'med_injector', quantity: 2 }],
      beaconId: 'log_bunker',
    },

    // --- ROADSIDE WRECK LOOT ---
    {
      id: 'loot_wreck_1',
      label: 'Trunk Salvage',
      kind: 'part',
      x: 7.2,
      z: 62.5,
      items: [
        { itemId: 'scrap_metal', quantity: 4 },
        { itemId: 'repair_kit', quantity: 1 },
      ],
    },
    {
      id: 'loot_wreck_2',
      label: 'Abandoned Trunk Supply',
      kind: 'fuel',
      x: 13.5,
      z: -95.0,
      items: [
        { itemId: 'fuel_jerrycan', quantity: 1 },
        { itemId: 'water_bottle', quantity: 1 },
      ],
    },
    {
      id: 'loot_wreck_3',
      label: 'Desert Cache',
      kind: 'med',
      x: -17.5,
      z: 118.0,
      items: [
        { itemId: 'med_injector', quantity: 1 },
        { itemId: 'energy_cell', quantity: 2 },
      ],
    },

    // --- SUNSTROKE DINER (-32, 460) ---
    {
      id: 'loot_diner_1',
      label: 'Diner Kitchen Supplies',
      kind: 'crate',
      x: -36.5,
      z: 458.5,
      items: [
        { itemId: 'water_bottle', quantity: 3 },
        { itemId: 'ration_pack', quantity: 3 },
      ],
    },
    {
      id: 'loot_diner_log',
      label: 'Diner Register Beacon',
      kind: 'beacon',
      x: -38.0,
      z: 462.5,
      items: [{ itemId: 'med_injector', quantity: 1 }],
      beaconId: 'log_diner',
    },

    // --- GRAND HORIZON HOTEL (36, 830) ---
    {
      id: 'loot_hotel_lobby',
      label: 'Hotel Reception Safe',
      kind: 'crate',
      x: 39.0,
      z: 830.0,
      items: [
        { itemId: 'water_bottle', quantity: 2 },
        { itemId: 'energy_cell', quantity: 3 },
        { itemId: 'scrap_metal', quantity: 4 },
      ],
    },
    {
      id: 'loot_hotel_suite',
      label: 'Suite Medical Case',
      kind: 'med',
      x: 42.5,
      z: 820.5,
      items: [
        { itemId: 'med_injector', quantity: 2 },
        { itemId: 'ration_pack', quantity: 2 },
      ],
    },

    // --- DRYWATER GHOST TOWN (-360, 735) ---
    {
      id: 'loot_town_sheriff',
      label: 'Sheriff Armory Case',
      kind: 'weapon',
      x: -386.0,
      z: 722.0,
      items: [
        { itemId: 'energy_cell', quantity: 5 },
        { itemId: 'med_injector', quantity: 2 },
      ],
    },
    {
      id: 'loot_town_hall',
      label: 'Drywater Town Beacon',
      kind: 'beacon',
      x: -360.0,
      z: 723.0,
      items: [{ itemId: 'scrap_metal', quantity: 5 }],
      beaconId: 'log_town',
    },
    {
      id: 'loot_town_store',
      label: 'Drywater Market Pallet',
      kind: 'crate',
      x: -334.0,
      z: 723.0,
      items: [
        { itemId: 'water_bottle', quantity: 3 },
        { itemId: 'ration_pack', quantity: 3 },
        { itemId: 'fuel_jerrycan', quantity: 1 },
      ],
    },

    // --- APEX FREIGHT YARD (520, 735) ---
    {
      id: 'loot_apex_bay1',
      label: 'Freight Armor & Turbo Crate',
      kind: 'part',
      x: 498.0,
      z: 722.0,
      items: [
        { itemId: 'exo_plating', quantity: 1 },
        { itemId: 'turbo_intake', quantity: 1 },
        { itemId: 'scrap_metal', quantity: 8 },
      ],
    },
    {
      id: 'loot_apex_bay2',
      label: 'Heavy Off-Road Tire Pallet',
      kind: 'part',
      x: 534.0,
      z: 722.0,
      items: [
        { itemId: 'dune_paddles', quantity: 1 },
        { itemId: 'repair_kit', quantity: 2 },
      ],
    },
    {
      id: 'loot_apex_fuel',
      label: 'Industrial Fuel Drum',
      kind: 'fuel',
      x: 490.0,
      z: 750.0,
      items: [{ itemId: 'fuel_jerrycan', quantity: 2 }],
    },
    {
      id: 'loot_apex_log',
      label: 'Freight Manifest Terminal',
      kind: 'beacon',
      x: 503.0,
      z: 724.0,
      items: [{ itemId: 'energy_cell', quantity: 3 }],
      beaconId: 'log_warehouse',
    },

    // --- WEST MESA AUTO REPAIR (-480, 32) ---
    {
      id: 'loot_wmesa_1',
      label: 'Mountain Garage Tool Crate',
      kind: 'part',
      x: -480.0,
      z: 27.5,
      items: [
        { itemId: 'repair_kit', quantity: 2 },
        { itemId: 'scrap_metal', quantity: 6 },
        { itemId: 'fuel_jerrycan', quantity: 1 },
      ],
    },

    // --- IRONROCK UNDERGROUND SHELTER (-920, 105) ---
    {
      id: 'loot_shelter_1',
      label: 'Shelter Reactor Capacitor',
      kind: 'part',
      x: -916.5,
      z: 108.0,
      items: [
        { itemId: 'arc_capacitor', quantity: 2 },
        { itemId: 'energy_cell', quantity: 4 },
      ],
    },
    {
      id: 'loot_shelter_2',
      label: 'Emergency Survival Cache',
      kind: 'crate',
      x: -923.5,
      z: 107.0,
      items: [
        { itemId: 'water_bottle', quantity: 4 },
        { itemId: 'ration_pack', quantity: 4 },
        { itemId: 'med_injector', quantity: 2 },
      ],
    },
    {
      id: 'loot_shelter_log',
      label: 'Shelter Survival Terminal',
      kind: 'beacon',
      x: -920.0,
      z: 106.0,
      items: [{ itemId: 'scrap_metal', quantity: 4 }],
      beaconId: 'log_shelter',
    },

    // --- ALKALI TRADING STORE (560, 35) ---
    {
      id: 'loot_alkali_1',
      label: 'Alkali Market Shelves',
      kind: 'crate',
      x: 560.0,
      z: 32.0,
      items: [
        { itemId: 'water_bottle', quantity: 3 },
        { itemId: 'ration_pack', quantity: 3 },
        { itemId: 'fuel_jerrycan', quantity: 1 },
      ],
    },

    // --- DUSTWIND DESERT VILLAGE (1040, 112) ---
    {
      id: 'loot_village_1',
      label: 'Village Plaza Supply Basket',
      kind: 'crate',
      x: 1040.0,
      z: 112.0,
      items: [
        { itemId: 'water_bottle', quantity: 3 },
        { itemId: 'med_injector', quantity: 2 },
        { itemId: 'scrap_metal', quantity: 5 },
      ],
    },
    {
      id: 'loot_village_2',
      label: 'Adobe Hut Fuel Stash',
      kind: 'fuel',
      x: 1022.0,
      z: 100.0,
      items: [
        { itemId: 'fuel_jerrycan', quantity: 2 },
        { itemId: 'energy_cell', quantity: 3 },
      ],
    },

    // --- FORT BRAVO MILITARY OUTPOST (58, -1080) ---
    {
      id: 'loot_fort_weapon',
      label: 'Military Pulse Armory',
      kind: 'weapon',
      x: 71.0,
      z: -1083.0,
      items: [
        { itemId: 'pulse_rifle', quantity: 1 },
        { itemId: 'energy_cell', quantity: 6 },
      ],
    },
    {
      id: 'loot_fort_tech',
      label: 'Classified Arc Core Crate',
      kind: 'part',
      x: 71.0,
      z: -1077.0,
      items: [
        { itemId: 'arc_capacitor', quantity: 2 },
        { itemId: 'exo_plating', quantity: 1 },
        { itemId: 'repair_kit', quantity: 2 },
      ],
    },
    {
      id: 'loot_fort_log',
      label: 'Fort Bravo Command Beacon',
      kind: 'beacon',
      x: 66.0,
      z: -1080.0,
      items: [{ itemId: 'med_injector', quantity: 2 }],
      beaconId: 'log_military',
    },

    // --- SOUTH HORIZON GAS (-16, 1280) ---
    {
      id: 'loot_southgas_fuel',
      label: 'South Horizon Fuel Reserve',
      kind: 'fuel',
      x: -21.5,
      z: 1280.0,
      items: [
        { itemId: 'fuel_jerrycan', quantity: 2 },
        { itemId: 'repair_kit', quantity: 1 },
      ],
    },
    {
      id: 'loot_southgas_crate',
      label: 'Station Backroom Crate',
      kind: 'crate',
      x: -11.0,
      z: 1280.0,
      items: [
        { itemId: 'water_bottle', quantity: 3 },
        { itemId: 'ration_pack', quantity: 2 },
      ],
    },
  ];

  const beacons: LootNode[] = [];
  const propSpecs: WorldPickablePropSpec[] = [];

  for (const d of definitions) {
    if (d.beaconId || d.kind === 'beacon') {
      const mesh = createBeaconMesh();
      const y = groundHeightAt(d.x, d.z) + (d.yOffset ?? 0.02);
      mesh.position.set(d.x, y, d.z);
      scene.add(mesh);

      beacons.push({
        id: d.id,
        label: d.label,
        items: d.items,
        x: d.x,
        y,
        z: d.z,
        collected: false,
        mesh,
        beaconId: d.beaconId,
      });
    } else {
      propSpecs.push({
        id: d.id,
        label: d.label,
        propKind: d.propKind ?? mapKindToWorldProp(d.kind, d.items),
        x: d.x,
        z: d.z,
        items: d.items,
      });
    }
  }

  return { beacons, propSpecs };
}
