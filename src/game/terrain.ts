export const WORLD_HALF_SIZE = 2400;
export const HIGHWAY_HALF_WIDTH = 6.2;

export interface FlatPad {
  x: number;
  z: number;
  halfW: number;
  halfD: number;
  baseY: number;
}

export type DesertRegionId =
  | 'corridor'
  | 'mountains'
  | 'salt_flats'
  | 'riverbed'
  | 'industrial'
  | 'ghost_town'
  | 'military_north'
  | 'eastern_plains';

// All 15 building pads flattened cleanly into the desert terrain
export const BUILDING_PADS: FlatPad[] = [
  // --- ORIGINAL 5 CORE LOCATIONS (PRESERVED AT EXACT COORDINATES) ---
  { x: -20, z: -18, halfW: 18, halfD: 18, baseY: 0.08 },      // 1. Red Rock Gas & Supply
  { x: 24, z: 180, halfW: 22, halfD: 20, baseY: 0.08 },      // 2. Mirage Motel
  { x: -33, z: -185, halfW: 18, halfD: 18, baseY: 0.08 },    // 3. Dusty Auto Garage (west shoulder of Route 66)
  { x: 22, z: -360, halfW: 16, halfD: 16, baseY: 0.08 },     // 4. Canyon Outpost Store
  { x: 165, z: 45, halfW: 20, halfD: 20, baseY: 3.2 },       // 5. Sector-7 Relay Bunker

  // --- EXPANDED WORLD LOCATIONS ---
  { x: -32, z: 460, halfW: 24, halfD: 20, baseY: 0.08 },     // 6. Sunstroke Diner & Parking Lot
  { x: 36, z: 830, halfW: 26, halfD: 24, baseY: 0.08 },      // 7. Grand Horizon Hotel
  { x: -360, z: 735, halfW: 48, halfD: 38, baseY: 0.15 },    // 8. Drywater Abandoned Town
  { x: 520, z: 735, halfW: 48, halfD: 38, baseY: 0.15 },     // 9. Apex Freight Warehouses & Garage
  { x: -480, z: 32, halfW: 22, halfD: 20, baseY: 0.2 },      // 10. West Mesa Auto Repair
  { x: -920, z: 105, halfW: 24, halfD: 24, baseY: 0.8 },     // 11. Ironrock Underground Shelter
  { x: 560, z: 35, halfW: 24, halfD: 22, baseY: 0.1 },       // 12. Alkali Flats Shopping Store
  { x: 1040, z: 112, halfW: 42, halfD: 34, baseY: 0.15 },    // 13. Dustwind Desert Village
  { x: 58, z: -1080, halfW: 42, halfD: 38, baseY: 0.35 },    // 14. Fort Bravo Military Outpost (clear of Route 66)
  { x: -16, z: 1280, halfW: 22, halfD: 20, baseY: 0.08 },    // 15. South Horizon Gas & Service (clear of Route 66)
];

// Primary North-South Highway (Route 66) - preserves exact central corridor formula!
export function highwayCenterX(z: number): number {
  return Math.sin(z * 0.0042) * 26 + Math.cos(z * 0.0018) * 10 - 10;
}

export function highwaySlopeX(z: number): number {
  return Math.cos(z * 0.0042) * 26 * 0.0042 - Math.sin(z * 0.0018) * 10 * 0.0018;
}

// Secondary East-West Cross-Desert Interstate (intersects Route 66 around z = 72)
export function crossRoadZ(x: number): number {
  return 72 + Math.sin(x * 0.0032) * 18;
}

export function crossRoadSlopeZ(x: number): number {
  return Math.cos(x * 0.0032) * 18 * 0.0032;
}

// Southern Industrial Spur (connects Drywater Ghost Town <-> Route 66 <-> Apex Warehouses)
export function spurRoadZ(x: number): number {
  return 780 + Math.sin(x * 0.0025) * 14;
}

export function spurRoadSlopeZ(x: number): number {
  return Math.cos(x * 0.0025) * 14 * 0.0025;
}

// Dry Arroyo Riverbed meandering across the desert near z = 320
export function riverCenterZ(x: number): number {
  return 320 + Math.sin(x * 0.0045) * 42;
}

export function getRegionAt(x: number, z: number): { id: DesertRegionId; name: string } {
  const distRiver = Math.abs(z - riverCenterZ(x));
  if (distRiver < 34) {
    return { id: 'riverbed', name: 'Arroyo Dry Riverbed' };
  }
  if (z < -680) {
    return { id: 'military_north', name: 'North Canyon Military Sector' };
  }
  if (x < -340 && z < 450) {
    return { id: 'mountains', name: 'Red Mesa Rocky Mountains' };
  }
  if (x < -190 && z >= 450) {
    return { id: 'ghost_town', name: 'Drywater Ghost Basin' };
  }
  if (x > 260 && z >= 520) {
    return { id: 'industrial', name: 'Rustbelt Industrial Basin' };
  }
  if (x > 340 && z < 520) {
    return x > 820
      ? { id: 'eastern_plains', name: 'Eastern Dune Plains' }
      : { id: 'salt_flats', name: 'Alkali Salt Flats' };
  }
  return { id: 'corridor', name: 'Route 66 Central Corridor' };
}

function rawDesertHeight(x: number, z: number): number {
  const dune1 = Math.sin(x * 0.018 + z * 0.012) * 3.4;
  const dune2 = Math.cos(x * 0.035 - z * 0.028) * 1.6;
  const swell = Math.sin(x * 0.006 - z * 0.005) * 5.2;
  const ripple = Math.sin(x * 0.09 + z * 0.07) * 0.25;

  let h = dune1 + dune2 + swell + ripple;

  // Region 1: Salt Flats (East, x > 320, z < 480) -> flatter open plains with occasional low mesas
  if (x > 300 && z < 500) {
    const flatT = Math.min(1, (x - 300) / 140);
    h = h * (1 - flatT * 0.72) + Math.sin(x * 0.004 + z * 0.004) * 1.4 * flatT;
  }

  // Region 2: Red Mesa Rocky Mountains (West x < -360 & North Canyon Ridge around z = -730)
  if (x < -360) {
    const mt = Math.min(1.6, (-360 - x) / 380);
    const crags = Math.abs(Math.sin(x * 0.014) * Math.cos(z * 0.014)) * 22 + Math.sin(x * 0.03 + z * 0.025) * 7;
    h += mt * crags;
  }
  if (z < -640 && z > -860) {
    // Mountain ridge with pass for North Tunnel at z ~ -730
    const ridgeEnv = Math.exp(-Math.pow((z + 730) / 75, 2));
    const ridgeHeight = 16 + Math.abs(Math.sin(x * 0.018)) * 18;
    h += ridgeEnv * ridgeHeight;
  }

  // Region 3: Arroyo Dry Riverbed Canyon (cut -5.2m channel)
  const distRiver = Math.abs(z - riverCenterZ(x));
  if (distRiver < 36) {
    const rt = distRiver / 36;
    const channel = (1 - rt * rt * (3 - 2 * rt)) * 5.4;
    h -= channel;
  }

  // Natural perimeter mountain wall only far out beyond 2050m
  const distEdge = Math.max(Math.abs(x), Math.abs(z));
  if (distEdge > 2050) {
    const t = (distEdge - 2050) / 280;
    const mesa = Math.pow(Math.min(1.5, t), 1.6) * 55 + Math.sin(x * 0.03 + z * 0.03) * 7;
    h += mesa;
  }

  return h;
}

export function distanceToRoad(x: number, z: number): number {
  const dNS = Math.abs(x - highwayCenterX(z));
  const dEW = Math.abs(z - crossRoadZ(x));
  const dSpur = x >= -650 && x <= 820 ? Math.abs(z - spurRoadZ(x)) : 999;
  return Math.min(dNS, dEW, dSpur);
}

// Returns terrain ground height (including under bridges & inside riverbed)
export function terrainHeightAt(x: number, z: number): number {
  const dNS = Math.abs(x - highwayCenterX(z));
  const dEW = Math.abs(z - crossRoadZ(x));
  const dSpur = x >= -650 && x <= 820 ? Math.abs(z - spurRoadZ(x)) : 999;

  // Under the Arroyo Bridge (Route 66 crossing z ~ 295..345), let terrain drop into the riverbed!
  const inBridgeSpan = dNS < 12 && Math.abs(z - riverCenterZ(x)) < 26;
  const minRoadDist = inBridgeSpan ? Math.min(dEW, dSpur) : Math.min(dNS, dEW, dSpur);

  const roadShoulder = HIGHWAY_HALF_WIDTH + 9;
  let roadBlend = 1;
  if (minRoadDist <= HIGHWAY_HALF_WIDTH + 2) {
    roadBlend = 0;
  } else if (minRoadDist < roadShoulder + 12) {
    const t = (minRoadDist - (HIGHWAY_HALF_WIDTH + 2)) / (roadShoulder + 12 - (HIGHWAY_HALF_WIDTH + 2));
    roadBlend = t * t * (3 - 2 * t);
  }

  let h = rawDesertHeight(x, z) * roadBlend;

  // Flatten building pads smoothly
  for (let i = 0; i < BUILDING_PADS.length; i++) {
    const pad = BUILDING_PADS[i];
    const dx = Math.max(0, Math.abs(x - pad.x) - pad.halfW);
    const dz = Math.max(0, Math.abs(z - pad.z) - pad.halfD);
    const dist = Math.hypot(dx, dz);
    if (dist === 0) {
      return pad.baseY;
    }
    if (dist < 16) {
      const t = dist / 16;
      const smooth = t * t * (3 - 2 * t);
      h = pad.baseY * (1 - smooth) + h * smooth;
    }
  }

  return h;
}

export function bridgeDeckHeightAtOffset(distRiver: number): number {
  if (distRiver <= 20) return 1.0;
  if (distRiver >= 30) return 0.0;
  const t = (30 - distRiver) / 10;
  return t * t * (3 - 2 * t) * 1.0;
}

export function overpassHeightAtX(x: number): number {
  if (x <= 325 || x >= 415) return 0.0;
  const t = 1 - Math.abs(x - 370) / 45;
  const smooth = t * t * (3 - 2 * t);
  return smooth * 4.2;
}

// Returns walkable / driveable surface height (elevates smoothly over bridges & overpasses!)
export function groundHeightAt(x: number, z: number, currentY?: number): number {
  const baseH = terrainHeightAt(x, z);

  // 1. Arroyo Highway Bridge Deck along Route 66 (z ~ 290..350)
  const dNS = Math.abs(x - highwayCenterX(z));
  const distRiver = Math.abs(z - riverCenterZ(x));
  const underBridge = currentY !== undefined && currentY < -0.6 && distRiver < 22;
  if (!underBridge && dNS <= HIGHWAY_HALF_WIDTH + 0.6 && distRiver <= 30) {
    const deckY = bridgeDeckHeightAtOffset(distRiver);
    return Math.max(baseH, deckY);
  }

  // 2. Salt Flats Overpass along East-West Interstate (x ~ 325..415)
  const dEW = Math.abs(z - crossRoadZ(x));
  if (dEW <= HIGHWAY_HALF_WIDTH + 0.6 && x >= 325 && x <= 415) {
    const overpassY = overpassHeightAtX(x);
    return Math.max(baseH, overpassY);
  }

  return baseH;
}

export function isOnHighway(x: number, z: number): boolean {
  return distanceToRoad(x, z) <= HIGHWAY_HALF_WIDTH;
}
