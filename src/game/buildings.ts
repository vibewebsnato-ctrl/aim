import * as THREE from 'three';
import { LandmarkType, WorldLandmark } from '../types/game';
import { ProceduralTextureSet } from './textures';
import { groundHeightAt } from './terrain';

export interface AABBCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  maxY: number;
}

export interface InteriorZone {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  name: string;
}

export interface BuildingBuildResult {
  group: THREE.Group;
  colliders: AABBCollider[];
  interiorZones: InteriorZone[];
  landmarks: WorldLandmark[];
  flickerLights: THREE.PointLight[];
}

function addWallBox(
  parent: THREE.Group,
  colliders: AABBCollider[],
  worldOffsetX: number,
  worldOffsetZ: number,
  baseY: number,
  cx: number,
  cy: number,
  cz: number,
  w: number,
  h: number,
  d: number,
  mat: THREE.Material,
  collide = true
) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(cx, cy, cz);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);

  if (collide) {
    colliders.push({
      minX: worldOffsetX + cx - w / 2,
      maxX: worldOffsetX + cx + w / 2,
      minZ: worldOffsetZ + cz - d / 2,
      maxZ: worldOffsetZ + cz + d / 2,
      maxY: baseY + cy + h / 2,
    });
  }
  return mesh;
}

function createSignboard(text: string, subtext: string, bgColor: string, accentColor: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, 512, 192);
  ctx.strokeStyle = accentColor;
  ctx.lineWidth = 8;
  ctx.strokeRect(10, 10, 492, 172);

  // Weathering dirt streaks
  for (let i = 0; i < 40; i++) {
    ctx.fillStyle = 'rgba(80, 50, 25, 0.14)';
    ctx.fillRect(Math.random() * 512, Math.random() * 192, 8 + Math.random() * 22, 4 + Math.random() * 25);
  }

  ctx.fillStyle = accentColor;
  ctx.font = 'bold 54px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(text, 256, 92);

  ctx.fillStyle = '#e7e5e4';
  ctx.font = '600 26px sans-serif';
  ctx.fillText(subtext, 256, 144);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildWreckedCar(x: number, z: number, rotY: number, rustMat: THREE.Material, darkMat: THREE.Material, colliders: AABBCollider[]): THREE.Group {
  const g = new THREE.Group();
  const baseY = groundHeightAt(x, z);
  g.position.set(x, baseY, z);
  g.rotation.y = rotY;

  // Tilted chassis sitting partially in sand
  const body = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.72, 4.3), rustMat);
  body.position.set(0, 0.45, 0);
  body.rotation.z = 0.08;
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  const cab = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.62, 2.0), rustMat);
  cab.position.set(0, 1.05, -0.2);
  cab.rotation.z = 0.08;
  cab.castShadow = true;
  g.add(cab);

  // 3 remaining flat wheels (one missing for realism)
  const wheelGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.25, 14);
  wheelGeo.rotateZ(Math.PI / 2);
  const wheelOffsets = [
    [-0.95, 0.3, 1.35],
    [0.95, 0.28, 1.35],
    [-0.95, 0.3, -1.35],
  ];
  wheelOffsets.forEach(([wx, wy, wz]) => {
    const w = new THREE.Mesh(wheelGeo, darkMat);
    w.position.set(wx, wy, wz);
    w.castShadow = true;
    g.add(w);
  });

  colliders.push({
    minX: x - 1.6,
    maxX: x + 1.6,
    minZ: z - 2.2,
    maxZ: z + 2.2,
    maxY: baseY + 1.6,
  });

  return g;
}

export function buildWorldBuildings(
  scene: THREE.Scene,
  textures: ProceduralTextureSet
): BuildingBuildResult {
  const root = new THREE.Group();
  const colliders: AABBCollider[] = [];
  const interiorZones: InteriorZone[] = [];
  const flickerLights: THREE.PointLight[] = [];
  const landmarks: WorldLandmark[] = [];

  const stuccoMat = new THREE.MeshStandardMaterial({
    map: textures.concreteAlbedo,
    roughness: 0.92,
    metalness: 0.05,
  });
  const rustRoofMat = new THREE.MeshStandardMaterial({
    map: textures.rustMetalAlbedo,
    roughness: 0.78,
    metalness: 0.45,
  });
  const woodMat = new THREE.MeshStandardMaterial({
    map: textures.woodAlbedo,
    roughness: 0.88,
    metalness: 0.05,
  });
  const floorMat = new THREE.MeshStandardMaterial({
    map: textures.tileAlbedo,
    roughness: 0.85,
    metalness: 0.05,
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: 0x292524,
    roughness: 0.55,
    metalness: 0.72,
  });
  const pumpRedMat = new THREE.MeshStandardMaterial({
    color: 0x991b1b,
    roughness: 0.5,
    metalness: 0.35,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.18,
    metalness: 0.3,
    transparent: true,
    opacity: 0.42,
  });

  // =========================================================================
  // 1. RED ROCK GAS STATION & DINER (x: -20, z: -18) - Near starter Nomad 4x4
  // =========================================================================
  {
    const bx = -20;
    const bz = -18;
    const by = groundHeightAt(bx, bz);
    const g = new THREE.Group();
    g.position.set(bx, by, bz);

    // Concrete apron slab
    const slab = new THREE.Mesh(new THREE.BoxGeometry(24, 0.14, 24), stuccoMat);
    slab.position.set(0, 0.05, 0);
    slab.receiveShadow = true;
    g.add(slab);

    // Shop interior floor (y = 0.14)
    const shopFloor = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.04, 9.6), floorMat);
    shopFloor.position.set(-4, 0.14, -2);
    shopFloor.receiveShadow = true;
    g.add(shopFloor);

    // Walls (Building footprint centered at (-4, -2), size 12 x 10, front faces +X toward highway)
    // Back wall (-X)
    addWallBox(g, colliders, bx, bz, by, -9.8, 1.9, -2, 0.4, 3.8, 10, stuccoMat);
    // North wall (-Z)
    addWallBox(g, colliders, bx, bz, by, -4, 1.9, -6.8, 12, 3.8, 0.4, stuccoMat);
    // South wall (+Z) with side storage doorway
    addWallBox(g, colliders, bx, bz, by, -7.2, 1.9, 2.8, 5.6, 3.8, 0.4, stuccoMat);
    addWallBox(g, colliders, bx, bz, by, 0.2, 1.9, 2.8, 3.6, 3.8, 0.4, stuccoMat);
    addWallBox(g, colliders, bx, bz, by, -3.0, 3.3, 2.8, 2.8, 1.0, 0.4, stuccoMat, false);

    // Front wall (+X at x=1.8) with wide open double-doorway at z=-2 (gap 3m)
    addWallBox(g, colliders, bx, bz, by, 1.8, 1.9, -5.2, 0.4, 3.8, 3.2, stuccoMat);
    addWallBox(g, colliders, bx, bz, by, 1.8, 1.9, 1.2, 0.4, 3.8, 3.2, stuccoMat);
    addWallBox(g, colliders, bx, bz, by, 1.8, 3.35, -2, 0.4, 0.9, 3.4, stuccoMat, false);
    // Storefront glass window pane
    const win = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.6, 2.4), glassMat);
    win.position.set(1.85, 1.8, -5.2);
    g.add(win);

    // Roof
    addWallBox(g, colliders, bx, bz, by, -4, 3.95, -2, 12.6, 0.35, 10.6, rustRoofMat, false);

    // Interior counter + shelving
    addWallBox(g, colliders, bx, bz, by, -6.2, 0.65, -4.4, 3.6, 1.0, 0.9, woodMat);
    addWallBox(g, colliders, bx, bz, by, -7.5, 1.1, 0.5, 0.7, 2.0, 3.2, darkMetalMat);

    // Forecourt Fuel Canopy (x = +6.2, z = -2)
    addWallBox(g, colliders, bx, bz, by, 6.2, 4.3, -2, 7.2, 0.4, 11.2, rustRoofMat, false);
    addWallBox(g, colliders, bx, bz, by, 6.2, 2.1, -6.4, 0.45, 4.2, 0.45, darkMetalMat);
    addWallBox(g, colliders, bx, bz, by, 6.2, 2.1, 2.4, 0.45, 4.2, 0.45, darkMetalMat);

    // Fuel pumps
    [-3.6, 0.2].forEach((pz) => {
      addWallBox(g, colliders, bx, bz, by, 6.2, 0.95, pz, 0.85, 1.6, 0.75, pumpRedMat);
    });

    // Roadside Red Rock Sign
    const signTex = createSignboard('RED ROCK', 'FUEL · SUPPLIES · REPAIR', '#451a03', '#f59e0b');
    const signMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.25, 1.6, 4.4),
      new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.6 })
    );
    signMesh.position.set(1.9, 4.9, -2);
    g.add(signMesh);

    const interiorLight = new THREE.PointLight(0xffb36b, 1.6, 16, 1.5);
    interiorLight.position.set(-4, 3.3, -2);
    g.add(interiorLight);
    flickerLights.push(interiorLight);

    interiorZones.push({
      minX: bx - 9.8,
      maxX: bx + 1.8,
      minZ: bz - 6.8,
      maxZ: bz + 2.8,
      name: 'Red Rock Station',
    });

    landmarks.push({
      id: 'gas_station',
      name: 'Red Rock Gas & Supply',
      type: 'gas_station' as LandmarkType,
      x: bx,
      z: bz,
      discovered: true,
      description: 'Abandoned highway fuel stop with open convenience store and pumps.',
    });

    root.add(g);
  }

  // =========================================================================
  // 2. MIRAGE MOTEL (x: 24, z: 180) - East side of highway, 3 open rooms
  // =========================================================================
  {
    const bx = 24;
    const bz = 180;
    const by = groundHeightAt(bx, bz);
    const g = new THREE.Group();
    g.position.set(bx, by, bz);

    const patio = new THREE.Mesh(new THREE.BoxGeometry(22, 0.14, 24), stuccoMat);
    patio.position.set(0, 0.05, 0);
    patio.receiveShadow = true;
    g.add(patio);

    const mFloor = new THREE.Mesh(new THREE.BoxGeometry(11, 0.04, 20), floorMat);
    mFloor.position.set(3.5, 0.14, 0);
    mFloor.receiveShadow = true;
    g.add(mFloor);

    // Back wall (+X)
    addWallBox(g, colliders, bx, bz, by, 9.0, 1.9, 0, 0.4, 3.8, 20, stuccoMat);
    // End walls (-Z and +Z)
    addWallBox(g, colliders, bx, bz, by, 3.5, 1.9, -10, 11, 3.8, 0.4, stuccoMat);
    addWallBox(g, colliders, bx, bz, by, 3.5, 1.9, 10, 11, 3.8, 0.4, stuccoMat);

    // Interior room dividers with gaps so player can inspect rooms
    addWallBox(g, colliders, bx, bz, by, 4.5, 1.9, -3.3, 9, 3.8, 0.3, stuccoMat);
    addWallBox(g, colliders, bx, bz, by, 4.5, 1.9, 3.3, 9, 3.8, 0.3, stuccoMat);

    // Front wall (-X at x=-2.0) with 3 separate doorways (at z = -6.5, 0, +6.5)
    addWallBox(g, colliders, bx, bz, by, -2.0, 1.9, -8.8, 0.4, 3.8, 2.4, stuccoMat);
    addWallBox(g, colliders, bx, bz, by, -2.0, 1.9, -3.3, 0.4, 3.8, 3.8, stuccoMat);
    addWallBox(g, colliders, bx, bz, by, -2.0, 1.9, 3.3, 0.4, 3.8, 3.8, stuccoMat);
    addWallBox(g, colliders, bx, bz, by, -2.0, 1.9, 8.8, 0.4, 3.8, 2.4, stuccoMat);
    // Over-door lintels
    addWallBox(g, colliders, bx, bz, by, -2.0, 3.3, 0, 0.4, 1.0, 20.0, stuccoMat, false);

    // Roof + Walkway overhang
    addWallBox(g, colliders, bx, bz, by, 2.5, 3.95, 0, 13.5, 0.35, 20.8, rustRoofMat, false);
    [-9.2, -3.3, 3.3, 9.2].forEach((pz) => {
      addWallBox(g, colliders, bx, bz, by, -4.0, 1.9, pz, 0.25, 3.8, 0.25, woodMat);
    });

    // Motel room beds & tables
    [-6.6, 0, 6.6].forEach((rz) => {
      addWallBox(g, colliders, bx, bz, by, 6.2, 0.45, rz + 1.1, 2.3, 0.6, 1.5, woodMat);
      addWallBox(g, colliders, bx, bz, by, 2.5, 0.45, rz - 1.5, 1.2, 0.8, 1.0, woodMat);
    });

    // Neon/weathered sign on roof
    const motelTex = createSignboard('MIRAGE MOTEL', 'VACANCY · ICE · PHONES', '#1e1b4b', '#38bdf8');
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(0.3, 1.8, 6.2),
      new THREE.MeshStandardMaterial({ map: motelTex, emissive: 0x0c4a6e, emissiveIntensity: 0.4 })
    );
    sign.position.set(-3.8, 5.1, 0);
    g.add(sign);

    const porchLight = new THREE.PointLight(0x7dd3fc, 1.4, 18, 1.6);
    porchLight.position.set(-3.2, 3.2, 0);
    g.add(porchLight);
    flickerLights.push(porchLight);

    interiorZones.push({
      minX: bx - 2.0,
      maxX: bx + 9.0,
      minZ: bz - 10.0,
      maxZ: bz + 10.0,
      name: 'Mirage Motel',
    });

    landmarks.push({
      id: 'mirage_motel',
      name: 'Mirage Motel',
      type: 'motel' as LandmarkType,
      x: bx,
      z: bz,
      discovered: false,
      description: 'Three-unit roadside motel with abandoned rooms and salvageable supplies.',
    });

    root.add(g);
  }

  // =========================================================================
  // 3. DUSTY AUTO GARAGE & WORKSHOP (x: -33, z: -185) - Vehicle parts & Muscle car
  // =========================================================================
  {
    const bx = -33;
    const bz = -185;
    const by = groundHeightAt(bx, bz);
    const g = new THREE.Group();
    g.position.set(bx, by, bz);

    const pad = new THREE.Mesh(new THREE.BoxGeometry(20, 0.14, 20), stuccoMat);
    pad.position.set(0, 0.05, 0);
    pad.receiveShadow = true;
    g.add(pad);

    const gFloor = new THREE.Mesh(new THREE.BoxGeometry(13.5, 0.04, 14), floorMat);
    gFloor.position.set(-1, 0.14, 0);
    gFloor.receiveShadow = true;
    g.add(gFloor);

    // Tall corrugated metal workshop walls
    addWallBox(g, colliders, bx, bz, by, -7.8, 2.5, 0, 0.4, 5.0, 14.4, rustRoofMat);
    addWallBox(g, colliders, bx, bz, by, -1, 2.5, -7.2, 14, 5.0, 0.4, rustRoofMat);
    addWallBox(g, colliders, bx, bz, by, -1, 2.5, 7.2, 14, 5.0, 0.4, rustRoofMat);

    // Wide open garage bay facing +X highway (4.5m open bay!)
    addWallBox(g, colliders, bx, bz, by, 5.8, 2.5, -5.2, 0.4, 5.0, 4.0, rustRoofMat);
    addWallBox(g, colliders, bx, bz, by, 5.8, 2.5, 5.2, 0.4, 5.0, 4.0, rustRoofMat);
    addWallBox(g, colliders, bx, bz, by, 5.8, 4.2, 0, 0.4, 1.6, 6.4, rustRoofMat, false);

    // Slanted metal roof
    addWallBox(g, colliders, bx, bz, by, -1, 5.15, 0, 14.8, 0.35, 15.2, rustRoofMat, false);

    // Tool workbench + hydraulic lift posts
    addWallBox(g, colliders, bx, bz, by, -5.8, 0.6, -3.5, 1.4, 1.0, 4.6, darkMetalMat);
    addWallBox(g, colliders, bx, bz, by, -1.5, 1.4, 3.6, 0.35, 2.8, 0.35, pumpRedMat);
    addWallBox(g, colliders, bx, bz, by, 2.2, 1.4, 3.6, 0.35, 2.8, 0.35, pumpRedMat);

    const garageTex = createSignboard('DUSTY AUTO', 'PARTS · WELDING · TIRES', '#292524', '#fbbf24');
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(0.3, 1.6, 5.2),
      new THREE.MeshStandardMaterial({ map: garageTex, roughness: 0.65 })
    );
    sign.position.set(6.0, 5.6, 0);
    g.add(sign);

    const shopLight = new THREE.PointLight(0xfde68a, 1.8, 20, 1.5);
    shopLight.position.set(-1, 4.4, 0);
    g.add(shopLight);
    flickerLights.push(shopLight);

    interiorZones.push({
      minX: bx - 7.8,
      maxX: bx + 5.8,
      minZ: bz - 7.2,
      maxZ: bz + 7.2,
      name: 'Dusty Auto Garage',
    });

    landmarks.push({
      id: 'dusty_garage',
      name: 'Dusty Auto Garage',
      type: 'garage' as LandmarkType,
      x: bx,
      z: bz,
      discovered: false,
      description: 'Steel mechanic workshop stocked with vehicle upgrades and tools.',
    });

    root.add(g);
  }

  // =========================================================================
  // 4. OUTPOST GENERAL STORE (x: 22, z: -360) - Far North Highway Shop
  // =========================================================================
  {
    const bx = 22;
    const bz = -360;
    const by = groundHeightAt(bx, bz);
    const g = new THREE.Group();
    g.position.set(bx, by, bz);

    const pad = new THREE.Mesh(new THREE.BoxGeometry(18, 0.14, 18), stuccoMat);
    pad.position.set(0, 0.05, 0);
    pad.receiveShadow = true;
    g.add(pad);

    const sFloor = new THREE.Mesh(new THREE.BoxGeometry(12, 0.04, 11), floorMat);
    sFloor.position.set(2, 0.14, 0);
    sFloor.receiveShadow = true;
    g.add(sFloor);

    addWallBox(g, colliders, bx, bz, by, 8, 1.9, 0, 0.4, 3.8, 11.2, woodMat);
    addWallBox(g, colliders, bx, bz, by, 2, 1.9, -5.6, 12, 3.8, 0.4, woodMat);
    addWallBox(g, colliders, bx, bz, by, 2, 1.9, 5.6, 12, 3.8, 0.4, woodMat);
    // Front wall (-X) with open doorway
    addWallBox(g, colliders, bx, bz, by, -4.0, 1.9, -3.6, 0.4, 3.8, 4.0, woodMat);
    addWallBox(g, colliders, bx, bz, by, -4.0, 1.9, 3.6, 0.4, 3.8, 4.0, woodMat);
    addWallBox(g, colliders, bx, bz, by, -4.0, 3.35, 0, 0.4, 0.9, 3.2, woodMat, false);

    addWallBox(g, colliders, bx, bz, by, 2, 3.95, 0, 13, 0.35, 12, rustRoofMat, false);
    // Shelves
    addWallBox(g, colliders, bx, bz, by, 2.5, 1.1, -2.5, 4.5, 2.0, 0.7, darkMetalMat);
    addWallBox(g, colliders, bx, bz, by, 2.5, 1.1, 2.5, 4.5, 2.0, 0.7, darkMetalMat);

    const storeTex = createSignboard('CANYON MART', 'WATER · MEDS · AMMO', '#14532d', '#fde047');
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(0.25, 1.5, 4.6),
      new THREE.MeshStandardMaterial({ map: storeTex, roughness: 0.7 })
    );
    sign.position.set(-4.2, 4.7, 0);
    g.add(sign);

    const l = new THREE.PointLight(0xfef08a, 1.5, 16, 1.5);
    l.position.set(2, 3.2, 0);
    g.add(l);
    flickerLights.push(l);

    interiorZones.push({
      minX: bx - 4.0,
      maxX: bx + 8.0,
      minZ: bz - 5.6,
      maxZ: bz + 5.6,
      name: 'Canyon Outpost Store',
    });

    landmarks.push({
      id: 'outpost_store',
      name: 'Canyon Outpost Store',
      type: 'shop' as LandmarkType,
      x: bx,
      z: bz,
      discovered: false,
      description: 'Weathered timber roadside market holding rations, water, and energy cells.',
    });

    root.add(g);
  }

  // =========================================================================
  // 5. ABANDONED RELAY BUNKER (x: 165, z: 45) - Off-road desert mystery site
  // =========================================================================
  {
    const bx = 165;
    const bz = 45;
    const by = groundHeightAt(bx, bz);
    const g = new THREE.Group();
    g.position.set(bx, by, bz);

    const pad = new THREE.Mesh(new THREE.BoxGeometry(22, 0.2, 22), stuccoMat);
    pad.position.set(0, 0.06, 0);
    pad.receiveShadow = true;
    g.add(pad);

    const bFloor = new THREE.Mesh(new THREE.BoxGeometry(13, 0.05, 13), darkMetalMat);
    bFloor.position.set(0, 0.16, 0);
    bFloor.receiveShadow = true;
    g.add(bFloor);

    // Reinforced bunker walls (thick concrete)
    addWallBox(g, colliders, bx, bz, by, 6.5, 2.0, 0, 0.7, 4.0, 13.6, stuccoMat);
    addWallBox(g, colliders, bx, bz, by, 0, 2.0, -6.5, 13.6, 4.0, 0.7, stuccoMat);
    addWallBox(g, colliders, bx, bz, by, 0, 2.0, 6.5, 13.6, 4.0, 0.7, stuccoMat);
    // West entrance (-X) with 3.4m wide blast doorway
    addWallBox(g, colliders, bx, bz, by, -6.5, 2.0, -4.3, 0.7, 4.0, 5.0, stuccoMat);
    addWallBox(g, colliders, bx, bz, by, -6.5, 2.0, 4.3, 0.7, 4.0, 5.0, stuccoMat);
    addWallBox(g, colliders, bx, bz, by, -6.5, 3.4, 0, 0.7, 1.2, 3.6, stuccoMat, false);

    // Bunker roof + Communications Dish Tower
    addWallBox(g, colliders, bx, bz, by, 0, 4.2, 0, 14.2, 0.5, 14.2, stuccoMat, false);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.35, 6, 8), darkMetalMat);
    mast.position.set(2, 7.2, -2);
    mast.castShadow = true;
    g.add(mast);

    const dish = new THREE.Mesh(
      new THREE.CylinderGeometry(2.1, 0.3, 0.9, 16, 1, true),
      new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.4, metalness: 0.5, side: THREE.DoubleSide })
    );
    dish.position.set(2, 9.8, -2);
    dish.rotation.set(0.7, 0, 0.4);
    g.add(dish);

    // Glowing server console inside bunker
    addWallBox(g, colliders, bx, bz, by, 4.0, 1.1, 0, 1.4, 2.0, 4.5, darkMetalMat);
    const alienBeaconLight = new THREE.PointLight(0x22d3ee, 2.4, 22, 1.4);
    alienBeaconLight.position.set(0, 3.4, 0);
    g.add(alienBeaconLight);
    flickerLights.push(alienBeaconLight);

    interiorZones.push({
      minX: bx - 6.5,
      maxX: bx + 6.5,
      minZ: bz - 6.5,
      maxZ: bz + 6.5,
      name: 'Sector-7 Relay Bunker',
    });

    landmarks.push({
      id: 'relay_bunker',
      name: 'Sector-7 Relay Bunker',
      type: 'bunker' as LandmarkType,
      x: bx,
      z: bz,
      discovered: false,
      description: 'Reinforced desert research bunker guarding high-tier weapons and alien tech.',
    });

    root.add(g);
  }

  // =========================================================================
  // 6. SUNSTROKE DINER & PARKING LOT (x: -32, z: 460)
  // =========================================================================
  {
    const bx = -32;
    const bz = 460;
    const by = groundHeightAt(bx, bz);
    const g = new THREE.Group();
    g.position.set(bx, by, bz);

    const lot = new THREE.Mesh(new THREE.BoxGeometry(34, 0.14, 28), stuccoMat);
    lot.position.set(4, 0.05, 0);
    lot.receiveShadow = true;
    g.add(lot);

    const dFloor = new THREE.Mesh(new THREE.BoxGeometry(14, 0.04, 12), floorMat);
    dFloor.position.set(-4, 0.14, 0);
    dFloor.receiveShadow = true;
    g.add(dFloor);

    // Walls (front faces +X toward Route 66)
    addWallBox(g, colliders, bx, bz, by, -11, 2.0, 0, 0.4, 4.0, 12.4, stuccoMat);
    addWallBox(g, colliders, bx, bz, by, -4, 2.0, -6.2, 14, 4.0, 0.4, stuccoMat);
    addWallBox(g, colliders, bx, bz, by, -4, 2.0, 6.2, 14, 4.0, 0.4, stuccoMat);
    // Front wall with wide open diner entrance
    addWallBox(g, colliders, bx, bz, by, 3.0, 2.0, -4.0, 0.4, 4.0, 4.4, stuccoMat);
    addWallBox(g, colliders, bx, bz, by, 3.0, 2.0, 4.0, 0.4, 4.0, 4.4, stuccoMat);
    addWallBox(g, colliders, bx, bz, by, 3.0, 3.45, 0, 0.4, 1.1, 3.8, stuccoMat, false);
    // Roof & awning
    addWallBox(g, colliders, bx, bz, by, -3.5, 4.15, 0, 15.8, 0.38, 13.4, rustRoofMat, false);
    addWallBox(g, colliders, bx, bz, by, 4.5, 3.2, 0, 3.0, 0.2, 11.0, pumpRedMat, false);

    // Diner counter + booths
    addWallBox(g, colliders, bx, bz, by, -7.2, 0.65, 0, 1.2, 1.0, 7.6, woodMat);
    [-3.6, 3.6].forEach((tz) => {
      addWallBox(g, colliders, bx, bz, by, -1.5, 0.5, tz, 1.8, 0.75, 1.2, woodMat);
    });

    const dinerTex = createSignboard('SUNSTROKE DINER', 'COFFEE · STEAKS · PIE', '#7f1d1d', '#fde047');
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(0.3, 1.7, 5.4),
      new THREE.MeshStandardMaterial({ map: dinerTex, roughness: 0.6 })
    );
    sign.position.set(3.4, 5.1, 0);
    g.add(sign);

    const dLight = new THREE.PointLight(0xfbbf24, 1.6, 18, 1.5);
    dLight.position.set(-4, 3.4, 0);
    g.add(dLight);
    flickerLights.push(dLight);

    interiorZones.push({ minX: bx - 11, maxX: bx + 3, minZ: bz - 6.2, maxZ: bz + 6.2, name: 'Sunstroke Diner' });
    landmarks.push({
      id: 'sunstroke_diner',
      name: 'Sunstroke Diner & Lot',
      type: 'diner' as LandmarkType,
      x: bx,
      z: bz,
      discovered: false,
      description: 'Abandoned desert highway diner with wide parking apron, rations, and water.',
    });
    root.add(g);
  }

  // =========================================================================
  // 7. GRAND HORIZON HOTEL (x: 36, z: 830) - Large two-story desert hotel
  // =========================================================================
  {
    const bx = 36;
    const bz = 830;
    const by = groundHeightAt(bx, bz);
    const g = new THREE.Group();
    g.position.set(bx, by, bz);

    const lot = new THREE.Mesh(new THREE.BoxGeometry(36, 0.14, 36), stuccoMat);
    lot.position.set(0, 0.05, 0);
    lot.receiveShadow = true;
    g.add(lot);

    const hFloor = new THREE.Mesh(new THREE.BoxGeometry(16, 0.04, 28), floorMat);
    hFloor.position.set(4, 0.14, 0);
    hFloor.receiveShadow = true;
    g.add(hFloor);

    // Tall 2-story exterior walls (facing -X highway)
    addWallBox(g, colliders, bx, bz, by, 12, 3.6, 0, 0.45, 7.2, 28, stuccoMat);
    addWallBox(g, colliders, bx, bz, by, 4, 3.6, -14, 16, 7.2, 0.45, stuccoMat);
    addWallBox(g, colliders, bx, bz, by, 4, 3.6, 14, 16, 7.2, 0.45, stuccoMat);
    // Ground floor room partitions with central lobby corridor
    addWallBox(g, colliders, bx, bz, by, 6, 1.9, -4.5, 12, 3.8, 0.35, stuccoMat);
    addWallBox(g, colliders, bx, bz, by, 6, 1.9, 4.5, 12, 3.8, 0.35, stuccoMat);
    // Front wall (-X at x=-4) with wide lobby door + side suite doors
    addWallBox(g, colliders, bx, bz, by, -4, 1.9, -11.5, 0.45, 3.8, 5.0, stuccoMat);
    addWallBox(g, colliders, bx, bz, by, -4, 1.9, -4.5, 0.45, 3.8, 4.0, stuccoMat);
    addWallBox(g, colliders, bx, bz, by, -4, 1.9, 4.5, 0.45, 3.8, 4.0, stuccoMat);
    addWallBox(g, colliders, bx, bz, by, -4, 1.9, 11.5, 0.45, 3.8, 5.0, stuccoMat);
    // Upper facade band + roof
    addWallBox(g, colliders, bx, bz, by, -4, 5.4, 0, 0.45, 3.6, 28.0, stuccoMat, false);
    addWallBox(g, colliders, bx, bz, by, 4, 7.35, 0, 17.5, 0.4, 29.0, rustRoofMat, false);

    // Lobby desk + suite beds
    addWallBox(g, colliders, bx, bz, by, 5.5, 0.65, 0, 1.4, 1.1, 4.2, woodMat);
    [-9.5, 9.5].forEach((rz) => {
      addWallBox(g, colliders, bx, bz, by, 8.2, 0.45, rz, 2.4, 0.65, 1.6, woodMat);
    });

    const hotelTex = createSignboard('HORIZON HOTEL', 'SUITES · LOUNGE · ICE', '#1e1b4b', '#f59e0b');
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(0.35, 2.0, 7.6),
      new THREE.MeshStandardMaterial({ map: hotelTex, roughness: 0.6 })
    );
    sign.position.set(-4.3, 6.2, 0);
    g.add(sign);

    const hLight = new THREE.PointLight(0xfef08a, 1.8, 24, 1.5);
    hLight.position.set(2, 3.2, 0);
    g.add(hLight);
    flickerLights.push(hLight);

    interiorZones.push({ minX: bx - 4, maxX: bx + 12, minZ: bz - 14, maxZ: bz + 14, name: 'Grand Horizon Hotel' });
    landmarks.push({
      id: 'horizon_hotel',
      name: 'Grand Horizon Hotel',
      type: 'hotel' as LandmarkType,
      x: bx,
      z: bz,
      discovered: false,
      description: 'Two-story desert hotel with ground-floor lobby, suites, and survivor supplies.',
    });
    root.add(g);
  }

  // =========================================================================
  // 8. DRYWATER ABANDONED TOWN (x: -360, z: 735) - Multi-building ghost town
  // =========================================================================
  {
    const bx = -360;
    const bz = 735;
    const by = groundHeightAt(bx, bz);
    const g = new THREE.Group();
    g.position.set(bx, by, bz);

    const street = new THREE.Mesh(new THREE.BoxGeometry(84, 0.12, 58), stuccoMat);
    street.position.set(0, 0.04, 0);
    street.receiveShadow = true;
    g.add(street);

    // 3 Town buildings along North side of Main Street (facing +Z)
    const townStructures = [
      { cx: -26, cz: -12, w: 14, d: 12, h: 4.2, title: 'SHERIFF', sub: 'DRYWATER PD', bg: '#1e293b', fg: '#f8fafc', mat: woodMat },
      { cx: 0, cz: -12, w: 16, d: 13, h: 5.0, title: 'TOWN HALL', sub: 'EST. 1962', bg: '#451a03', fg: '#fde68a', mat: stuccoMat },
      { cx: 26, cz: -12, w: 14, d: 12, h: 4.0, title: 'GENERAL STORE', sub: 'DRY GOODS', bg: '#14532d', fg: '#fde047', mat: woodMat },
    ];

    townStructures.forEach((ts) => {
      const floor = new THREE.Mesh(new THREE.BoxGeometry(ts.w - 0.5, 0.04, ts.d - 0.5), floorMat);
      floor.position.set(ts.cx, 0.14, ts.cz);
      floor.receiveShadow = true;
      g.add(floor);

      addWallBox(g, colliders, bx, bz, by, ts.cx - ts.w / 2, ts.h / 2, ts.cz, 0.4, ts.h, ts.d, ts.mat);
      addWallBox(g, colliders, bx, bz, by, ts.cx + ts.w / 2, ts.h / 2, ts.cz, 0.4, ts.h, ts.d, ts.mat);
      addWallBox(g, colliders, bx, bz, by, ts.cx, ts.h / 2, ts.cz - ts.d / 2, ts.w, ts.h, 0.4, ts.mat);
      // Front wall (+Z) with 3.4m wide open doorway
      const sideW = (ts.w - 3.4) / 2;
      addWallBox(g, colliders, bx, bz, by, ts.cx - 1.7 - sideW / 2, ts.h / 2, ts.cz + ts.d / 2, sideW, ts.h, 0.4, ts.mat);
      addWallBox(g, colliders, bx, bz, by, ts.cx + 1.7 + sideW / 2, ts.h / 2, ts.cz + ts.d / 2, sideW, ts.h, 0.4, ts.mat);
      addWallBox(g, colliders, bx, bz, by, ts.cx, ts.h - 0.5, ts.cz + ts.d / 2, 3.6, 1.0, 0.4, ts.mat, false);
      addWallBox(g, colliders, bx, bz, by, ts.cx, ts.h + 0.2, ts.cz, ts.w + 1, 0.35, ts.d + 1, rustRoofMat, false);

      const tSign = new THREE.Mesh(
        new THREE.BoxGeometry(4.8, 1.4, 0.25),
        new THREE.MeshStandardMaterial({ map: createSignboard(ts.title, ts.sub, ts.bg, ts.fg), roughness: 0.7 })
      );
      tSign.position.set(ts.cx, ts.h + 0.9, ts.cz + ts.d / 2 + 0.15);
      g.add(tSign);

      interiorZones.push({
        minX: bx + ts.cx - ts.w / 2,
        maxX: bx + ts.cx + ts.w / 2,
        minZ: bz + ts.cz - ts.d / 2,
        maxZ: bz + ts.cz + ts.d / 2,
        name: `Drywater ${ts.title}`,
      });
    });

    // Old wooden water tower in town center
    [[-2, -2], [2, -2], [-2, 2], [2, 2]].map(([lx, lz]) =>
      addWallBox(g, colliders, bx, bz, by, -22 + lx, 4.0, 14 + lz, 0.35, 8.0, 0.35, woodMat)
    );
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.6, 3.6, 10), woodMat);
    tank.position.set(-22, 9.6, 14);
    tank.castShadow = true;
    g.add(tank);

    const tLight = new THREE.PointLight(0xfbbf24, 1.6, 28, 1.5);
    tLight.position.set(0, 4.0, -8);
    g.add(tLight);
    flickerLights.push(tLight);

    landmarks.push({
      id: 'drywater_town',
      name: 'Drywater Ghost Town',
      type: 'town' as LandmarkType,
      x: bx,
      z: bz,
      discovered: false,
      description: 'Abandoned desert settlement featuring Sheriff Office, Town Hall, General Store, and water tower.',
    });
    root.add(g);
  }

  // =========================================================================
  // 9. APEX FREIGHT WAREHOUSES & REPAIR YARD (x: 520, z: 735)
  // =========================================================================
  {
    const bx = 520;
    const bz = 735;
    const by = groundHeightAt(bx, bz);
    const g = new THREE.Group();
    g.position.set(bx, by, bz);

    const yard = new THREE.Mesh(new THREE.BoxGeometry(84, 0.16, 62), stuccoMat);
    yard.position.set(0, 0.05, 0);
    yard.receiveShadow = true;
    g.add(yard);

    // Twin Industrial Warehouses (open cargo bays facing +Z)
    [-22, 14].forEach((wx, idx) => {
      const wf = new THREE.Mesh(new THREE.BoxGeometry(24, 0.04, 20), floorMat);
      wf.position.set(wx, 0.16, -12);
      wf.receiveShadow = true;
      g.add(wf);

      addWallBox(g, colliders, bx, bz, by, wx - 12, 3.2, -12, 0.45, 6.4, 20, rustRoofMat);
      addWallBox(g, colliders, bx, bz, by, wx + 12, 3.2, -12, 0.45, 6.4, 20, rustRoofMat);
      addWallBox(g, colliders, bx, bz, by, wx, 3.2, -22, 24, 6.4, 0.45, rustRoofMat);
      addWallBox(g, colliders, bx, bz, by, wx - 8.5, 3.2, -2, 7.0, 6.4, 0.45, rustRoofMat);
      addWallBox(g, colliders, bx, bz, by, wx + 8.5, 3.2, -2, 7.0, 6.4, 0.45, rustRoofMat);
      addWallBox(g, colliders, bx, bz, by, wx, 5.4, -12, 25, 0.4, 21, rustRoofMat, false);
      // Cargo crates inside
      addWallBox(g, colliders, bx, bz, by, wx - 6, 1.0, -15, 2.4, 2.0, 2.4, woodMat);
      addWallBox(g, colliders, bx, bz, by, wx + 6, 1.0, -16, 2.4, 2.0, 2.4, darkMetalMat);

      const wSign = new THREE.Mesh(
        new THREE.BoxGeometry(6.4, 1.6, 0.25),
        new THREE.MeshStandardMaterial({ map: createSignboard(`APEX BAY 0${idx + 1}`, 'FREIGHT · LOGISTICS', '#292524', '#fbbf24') })
      );
      wSign.position.set(wx, 5.2, -1.7);
      g.add(wSign);

      interiorZones.push({ minX: bx + wx - 12, maxX: bx + wx + 12, minZ: bz - 22, maxZ: bz - 2, name: `Apex Warehouse 0${idx + 1}` });
    });

    // Twin Industrial Fuel Silos
    [-34, -27].forEach((sx) => {
      const silo = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 2.8, 8.5, 12), darkMetalMat);
      silo.position.set(sx, 4.3, 16);
      silo.castShadow = true;
      g.add(silo);
      colliders.push({ minX: bx + sx - 2.8, maxX: bx + sx + 2.8, minZ: bz + 13.2, maxZ: bz + 18.8, maxY: by + 9 });
    });

    const wLight = new THREE.PointLight(0xfde68a, 1.8, 30, 1.4);
    wLight.position.set(-22, 5.2, -10);
    g.add(wLight);
    flickerLights.push(wLight);

    landmarks.push({
      id: 'apex_warehouses',
      name: 'Apex Freight Yard',
      type: 'warehouse' as LandmarkType,
      x: bx,
      z: bz,
      discovered: false,
      description: 'Massive desert industrial zone with twin warehouses, fuel silos, and Titan Hauler truck.',
    });
    root.add(g);
  }

  // =========================================================================
  // 10. WEST MESA AUTO REPAIR (x: -480, z: 32)
  // =========================================================================
  {
    const bx = -480;
    const bz = 32;
    const by = groundHeightAt(bx, bz);
    const g = new THREE.Group();
    g.position.set(bx, by, bz);

    const pad = new THREE.Mesh(new THREE.BoxGeometry(24, 0.14, 22), stuccoMat);
    pad.position.set(0, 0.05, 0);
    pad.receiveShadow = true;
    g.add(pad);

    const gf = new THREE.Mesh(new THREE.BoxGeometry(15, 0.04, 13), floorMat);
    gf.position.set(0, 0.14, -2);
    gf.receiveShadow = true;
    g.add(gf);

    addWallBox(g, colliders, bx, bz, by, -7.5, 2.5, -2, 0.4, 5.0, 13, rustRoofMat);
    addWallBox(g, colliders, bx, bz, by, 7.5, 2.5, -2, 0.4, 5.0, 13, rustRoofMat);
    addWallBox(g, colliders, bx, bz, by, 0, 2.5, -8.5, 15, 5.0, 0.4, rustRoofMat);
    // Wide open bay facing +Z toward Cross-Desert Interstate
    addWallBox(g, colliders, bx, bz, by, -5.2, 2.5, 4.5, 4.6, 5.0, 0.4, rustRoofMat);
    addWallBox(g, colliders, bx, bz, by, 5.2, 2.5, 4.5, 4.6, 5.0, 0.4, rustRoofMat);
    addWallBox(g, colliders, bx, bz, by, 0, 4.3, 4.5, 6.2, 1.4, 0.4, rustRoofMat, false);
    addWallBox(g, colliders, bx, bz, by, 0, 5.15, -2, 16, 0.35, 14, rustRoofMat, false);

    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(5.6, 1.5, 0.3),
      new THREE.MeshStandardMaterial({ map: createSignboard('WEST MESA AUTO', 'TURBO · ARMOR · FUEL', '#451a03', '#fbbf24') })
    );
    sign.position.set(0, 5.6, 4.7);
    g.add(sign);

    const l = new THREE.PointLight(0xfde68a, 1.6, 20, 1.5);
    l.position.set(0, 4.4, -2);
    g.add(l);
    flickerLights.push(l);

    interiorZones.push({ minX: bx - 7.5, maxX: bx + 7.5, minZ: bz - 8.5, maxZ: bz + 4.5, name: 'West Mesa Auto Repair' });
    landmarks.push({
      id: 'west_mesa_garage',
      name: 'West Mesa Auto Repair',
      type: 'garage' as LandmarkType,
      x: bx,
      z: bz,
      discovered: false,
      description: 'Mountain pass vehicle repair shop stocked with alloy plating and fuel reserves.',
    });
    root.add(g);
  }

  // =========================================================================
  // 11. IRONROCK UNDERGROUND SHELTER (x: -920, z: 105)
  // =========================================================================
  {
    const bx = -920;
    const bz = 105;
    const by = groundHeightAt(bx, bz);
    const g = new THREE.Group();
    g.position.set(bx, by, bz);

    const pad = new THREE.Mesh(new THREE.BoxGeometry(28, 0.18, 28), stuccoMat);
    pad.position.set(0, 0.06, 0);
    pad.receiveShadow = true;
    g.add(pad);

    const sFloor = new THREE.Mesh(new THREE.BoxGeometry(16, 0.05, 16), darkMetalMat);
    sFloor.position.set(0, 0.16, 2);
    sFloor.receiveShadow = true;
    g.add(sFloor);

    // Thick reinforced shelter walls (entrance faces -Z toward Interstate)
    addWallBox(g, colliders, bx, bz, by, -8.0, 2.0, 2, 0.8, 4.0, 16.4, stuccoMat);
    addWallBox(g, colliders, bx, bz, by, 8.0, 2.0, 2, 0.8, 4.0, 16.4, stuccoMat);
    addWallBox(g, colliders, bx, bz, by, 0, 2.0, 10.0, 16.4, 4.0, 0.8, stuccoMat);
    addWallBox(g, colliders, bx, bz, by, -5.2, 2.0, -6.0, 6.0, 4.0, 0.8, stuccoMat);
    addWallBox(g, colliders, bx, bz, by, 5.2, 2.0, -6.0, 6.0, 4.0, 0.8, stuccoMat);
    addWallBox(g, colliders, bx, bz, by, 0, 3.4, -6.0, 4.8, 1.2, 0.8, stuccoMat, false);
    addWallBox(g, colliders, bx, bz, by, 0, 4.25, 2, 17.6, 0.6, 17.6, stuccoMat, false);

    // Earth-berm protective mound over the shelter roof
    const berm = new THREE.Mesh(
      new THREE.DodecahedronGeometry(9.5, 0),
      new THREE.MeshStandardMaterial({ color: 0x9e5e36, roughness: 0.94, flatShading: true })
    );
    berm.scale.set(1.25, 0.38, 1.15);
    berm.position.set(0, 5.2, 2);
    g.add(berm);

    // Shelter bunks & reactor terminal
    addWallBox(g, colliders, bx, bz, by, -5.5, 0.8, 4.5, 1.8, 1.4, 4.8, darkMetalMat);
    addWallBox(g, colliders, bx, bz, by, 5.2, 1.0, 5.5, 2.2, 1.8, 2.2, darkMetalMat);

    const sLight = new THREE.PointLight(0x38bdf8, 2.2, 22, 1.4);
    sLight.position.set(0, 3.3, 2);
    g.add(sLight);
    flickerLights.push(sLight);

    interiorZones.push({ minX: bx - 8, maxX: bx + 8, minZ: bz - 6, maxZ: bz + 10, name: 'Ironrock Shelter' });
    landmarks.push({
      id: 'ironrock_shelter',
      name: 'Ironrock Underground Shelter',
      type: 'shelter' as LandmarkType,
      x: bx,
      z: bz,
      discovered: false,
      description: 'Earth-bermed mountain fallout shelter holding emergency rations, armor, and logs.',
    });
    root.add(g);
  }

  // =========================================================================
  // 12. ALKALI FLATS SHOPPING STORE (x: 560, z: 35)
  // =========================================================================
  {
    const bx = 560;
    const bz = 35;
    const by = groundHeightAt(bx, bz);
    const g = new THREE.Group();
    g.position.set(bx, by, bz);

    const lot = new THREE.Mesh(new THREE.BoxGeometry(28, 0.14, 26), stuccoMat);
    lot.position.set(0, 0.05, 0);
    lot.receiveShadow = true;
    g.add(lot);

    const sf = new THREE.Mesh(new THREE.BoxGeometry(16, 0.04, 13), floorMat);
    sf.position.set(0, 0.14, -2);
    sf.receiveShadow = true;
    g.add(sf);

    addWallBox(g, colliders, bx, bz, by, -8, 2.0, -2, 0.4, 4.0, 13, stuccoMat);
    addWallBox(g, colliders, bx, bz, by, 8, 2.0, -2, 0.4, 4.0, 13, stuccoMat);
    addWallBox(g, colliders, bx, bz, by, 0, 2.0, -8.5, 16, 4.0, 0.4, stuccoMat);
    addWallBox(g, colliders, bx, bz, by, -5.2, 2.0, 4.5, 5.6, 4.0, 0.4, stuccoMat);
    addWallBox(g, colliders, bx, bz, by, 5.2, 2.0, 4.5, 5.6, 4.0, 0.4, stuccoMat);
    addWallBox(g, colliders, bx, bz, by, 0, 3.45, 4.5, 5.0, 1.1, 0.4, stuccoMat, false);
    addWallBox(g, colliders, bx, bz, by, 0, 4.15, -2, 17, 0.35, 14, rustRoofMat, false);

    addWallBox(g, colliders, bx, bz, by, -4, 1.1, -3, 0.7, 2.0, 5.5, darkMetalMat);
    addWallBox(g, colliders, bx, bz, by, 4, 1.1, -3, 0.7, 2.0, 5.5, darkMetalMat);

    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(6.4, 1.5, 0.3),
      new THREE.MeshStandardMaterial({ map: createSignboard('ALKALI TRADING', 'MARKET · WATER · PARTS', '#0f766e', '#fef08a') })
    );
    sign.position.set(0, 4.9, 4.7);
    g.add(sign);

    const l = new THREE.PointLight(0xfef08a, 1.5, 20, 1.5);
    l.position.set(0, 3.4, -2);
    g.add(l);
    flickerLights.push(l);

    interiorZones.push({ minX: bx - 8, maxX: bx + 8, minZ: bz - 8.5, maxZ: bz + 4.5, name: 'Alkali Shopping Store' });
    landmarks.push({
      id: 'alkali_store',
      name: 'Alkali Trading Store',
      type: 'shop' as LandmarkType,
      x: bx,
      z: bz,
      discovered: false,
      description: 'Salt Flats roadside shopping mart with wide parking pad and untouched shelves.',
    });
    root.add(g);
  }

  // =========================================================================
  // 13. DUSTWIND DESERT VILLAGE (x: 1040, z: 112)
  // =========================================================================
  {
    const bx = 1040;
    const bz = 112;
    const by = groundHeightAt(bx, bz);
    const g = new THREE.Group();
    g.position.set(bx, by, bz);

    const groundPad = new THREE.Mesh(new THREE.BoxGeometry(68, 0.12, 50), stuccoMat);
    groundPad.position.set(0, 0.04, 0);
    groundPad.receiveShadow = true;
    g.add(groundPad);

    // 4 Adobe Desert Village Homes arranged around a central plaza
    const huts = [
      { cx: -18, cz: -12, w: 9, d: 8 },
      { cx: 18, cz: -12, w: 9, d: 8 },
      { cx: -18, cz: 12, w: 10, d: 8 },
      { cx: 18, cz: 12, w: 10, d: 8 },
    ];
    huts.forEach((h, idx) => {
      const hf = new THREE.Mesh(new THREE.BoxGeometry(h.w - 0.4, 0.04, h.d - 0.4), floorMat);
      hf.position.set(h.cx, 0.12, h.cz);
      hf.receiveShadow = true;
      g.add(hf);

      addWallBox(g, colliders, bx, bz, by, h.cx, 1.7, h.cz - h.d / 2, h.w, 3.4, 0.35, stuccoMat);
      addWallBox(g, colliders, bx, bz, by, h.cx, 1.7, h.cz + h.d / 2, h.w, 3.4, 0.35, stuccoMat);
      // Outer side wall closed, plaza-facing wall has doorway
      const outerX = h.cx < 0 ? h.cx - h.w / 2 : h.cx + h.w / 2;
      const innerX = h.cx < 0 ? h.cx + h.w / 2 : h.cx - h.w / 2;
      addWallBox(g, colliders, bx, bz, by, outerX, 1.7, h.cz, 0.35, 3.4, h.d, stuccoMat);
      addWallBox(g, colliders, bx, bz, by, innerX, 1.7, h.cz - 2.6, 0.35, 3.4, 2.8, stuccoMat);
      addWallBox(g, colliders, bx, bz, by, innerX, 1.7, h.cz + 2.6, 0.35, 3.4, 2.8, stuccoMat);
      addWallBox(g, colliders, bx, bz, by, h.cx, 3.55, h.cz, h.w + 0.8, 0.3, h.d + 0.8, woodMat, false);

      interiorZones.push({ minX: bx + h.cx - h.w / 2, maxX: bx + h.cx + h.w / 2, minZ: bz + h.cz - h.d / 2, maxZ: bz + h.cz + h.d / 2, name: `Dustwind Hut ${idx + 1}` });
    });

    // Central plaza shade canopy
    addWallBox(g, colliders, bx, bz, by, 0, 3.2, 0, 8, 0.25, 8, woodMat, false);
    [[-3.6, -3.6], [3.6, -3.6], [-3.6, 3.6], [3.6, 3.6]].forEach(([px, pz]) => {
      addWallBox(g, colliders, bx, bz, by, px, 1.6, pz, 0.3, 3.2, 0.3, woodMat);
    });

    const vLight = new THREE.PointLight(0xfbbf24, 1.5, 26, 1.5);
    vLight.position.set(0, 2.9, 0);
    g.add(vLight);
    flickerLights.push(vLight);

    landmarks.push({
      id: 'dustwind_village',
      name: 'Dustwind Desert Village',
      type: 'village' as LandmarkType,
      x: bx,
      z: bz,
      discovered: false,
      description: 'Remote eastern adobe village with four deserted homes and shaded trading plaza.',
    });
    root.add(g);
  }

  // =========================================================================
  // 14. FORT BRAVO MILITARY OUTPOST (x: 58, z: -1080)
  // =========================================================================
  {
    const bx = 58;
    const bz = -1080;
    const by = groundHeightAt(bx, bz);
    const g = new THREE.Group();
    g.position.set(bx, by, bz);

    const tarmac = new THREE.Mesh(new THREE.BoxGeometry(74, 0.16, 62), stuccoMat);
    tarmac.position.set(0, 0.05, 0);
    tarmac.receiveShadow = true;
    g.add(tarmac);

    // Concrete Perimeter Walls (wide vehicle gate on -X side facing Route 66)
    addWallBox(g, colliders, bx, bz, by, 35, 2.2, 0, 1.0, 4.4, 58, stuccoMat);
    addWallBox(g, colliders, bx, bz, by, 0, 2.2, -29, 70, 4.4, 1.0, stuccoMat);
    addWallBox(g, colliders, bx, bz, by, 0, 2.2, 29, 70, 4.4, 1.0, stuccoMat);
    addWallBox(g, colliders, bx, bz, by, -35, 2.2, -18, 1.0, 4.4, 22, stuccoMat);
    addWallBox(g, colliders, bx, bz, by, -35, 2.2, 18, 1.0, 4.4, 22, stuccoMat);

    // Tall Perimeter Watchtower at (-26, -22)
    [[-2, -2], [2, -2], [-2, 2], [2, 2]].forEach(([tx, tz]) => {
      addWallBox(g, colliders, bx, bz, by, -26 + tx, 4.5, -22 + tz, 0.4, 9.0, 0.4, darkMetalMat);
    });
    addWallBox(g, colliders, bx, bz, by, -26, 9.2, -22, 6.2, 0.4, 6.2, darkMetalMat, false);
    addWallBox(g, colliders, bx, bz, by, -26, 11.4, -22, 6.6, 0.4, 6.6, rustRoofMat, false);

    // Command Bunker & Barracks (x = +12, z = 0, facing -X gate)
    const cmdFloor = new THREE.Mesh(new THREE.BoxGeometry(16, 0.05, 22), darkMetalMat);
    cmdFloor.position.set(12, 0.16, 0);
    cmdFloor.receiveShadow = true;
    g.add(cmdFloor);
    addWallBox(g, colliders, bx, bz, by, 20, 2.2, 0, 0.6, 4.4, 22, stuccoMat);
    addWallBox(g, colliders, bx, bz, by, 12, 2.2, -11, 16, 4.4, 0.6, stuccoMat);
    addWallBox(g, colliders, bx, bz, by, 12, 2.2, 11, 16, 4.4, 0.6, stuccoMat);
    addWallBox(g, colliders, bx, bz, by, 4, 2.2, -6.5, 0.6, 4.4, 9.0, stuccoMat);
    addWallBox(g, colliders, bx, bz, by, 4, 2.2, 6.5, 0.6, 4.4, 9.0, stuccoMat);
    addWallBox(g, colliders, bx, bz, by, 12, 4.6, 0, 17, 0.45, 23, stuccoMat, false);

    const milSign = new THREE.Mesh(
      new THREE.BoxGeometry(0.35, 1.8, 6.5),
      new THREE.MeshStandardMaterial({ map: createSignboard('FORT BRAVO', 'SECTOR COMMAND · ARMORY', '#7f1d1d', '#fef08a') })
    );
    milSign.position.set(-34.2, 4.4, -10);
    g.add(milSign);

    const mLight = new THREE.PointLight(0x38bdf8, 2.2, 26, 1.4);
    mLight.position.set(12, 3.8, 0);
    g.add(mLight);
    flickerLights.push(mLight);

    interiorZones.push({ minX: bx + 4, maxX: bx + 20, minZ: bz - 11, maxZ: bz + 11, name: 'Fort Bravo Command' });
    landmarks.push({
      id: 'fort_bravo',
      name: 'Fort Bravo Military Outpost',
      type: 'military' as LandmarkType,
      x: bx,
      z: bz,
      discovered: false,
      description: 'Fortified northern canyon military base with watchtower, armory, and Vanguard Scout vehicle.',
    });
    root.add(g);
  }

  // =========================================================================
  // 15. SOUTH HORIZON GAS & SERVICE (x: -16, z: 1280)
  // =========================================================================
  {
    const bx = -16;
    const bz = 1280;
    const by = groundHeightAt(bx, bz);
    const g = new THREE.Group();
    g.position.set(bx, by, bz);

    const slab = new THREE.Mesh(new THREE.BoxGeometry(28, 0.14, 24), stuccoMat);
    slab.position.set(0, 0.05, 0);
    slab.receiveShadow = true;
    g.add(slab);

    const sf = new THREE.Mesh(new THREE.BoxGeometry(12, 0.04, 11), floorMat);
    sf.position.set(5, 0.14, 0);
    sf.receiveShadow = true;
    g.add(sf);

    // Building on east side (+X), doorway & fuel canopy facing -X toward Route 66
    addWallBox(g, colliders, bx, bz, by, 11, 1.9, 0, 0.4, 3.8, 11, stuccoMat);
    addWallBox(g, colliders, bx, bz, by, 5, 1.9, -5.5, 12, 3.8, 0.4, stuccoMat);
    addWallBox(g, colliders, bx, bz, by, 5, 1.9, 5.5, 12, 3.8, 0.4, stuccoMat);
    addWallBox(g, colliders, bx, bz, by, -1, 1.9, -3.5, 0.4, 3.8, 4.0, stuccoMat);
    addWallBox(g, colliders, bx, bz, by, -1, 1.9, 3.5, 0.4, 3.8, 4.0, stuccoMat);
    addWallBox(g, colliders, bx, bz, by, 5, 3.95, 0, 13, 0.35, 12, rustRoofMat, false);

    // Fuel canopy & pumps
    addWallBox(g, colliders, bx, bz, by, -5.5, 4.3, 0, 6.8, 0.4, 11, rustRoofMat, false);
    addWallBox(g, colliders, bx, bz, by, -5.5, 2.1, -4.2, 0.4, 4.2, 0.4, darkMetalMat);
    addWallBox(g, colliders, bx, bz, by, -5.5, 2.1, 4.2, 0.4, 4.2, 0.4, darkMetalMat);
    addWallBox(g, colliders, bx, bz, by, -5.5, 0.9, -1.6, 0.8, 1.6, 0.7, pumpRedMat);
    addWallBox(g, colliders, bx, bz, by, -5.5, 0.9, 1.6, 0.8, 1.6, 0.7, pumpRedMat);

    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(0.25, 1.5, 5.0),
      new THREE.MeshStandardMaterial({ map: createSignboard('SOUTH HORIZON', 'LAST FUEL 120 MI', '#451a03', '#f59e0b') })
    );
    sign.position.set(-1.2, 4.8, 0);
    g.add(sign);

    const sLight = new THREE.PointLight(0xffb36b, 1.6, 18, 1.5);
    sLight.position.set(5, 3.2, 0);
    g.add(sLight);
    flickerLights.push(sLight);

    interiorZones.push({ minX: bx - 1, maxX: bx + 11, minZ: bz - 5.5, maxZ: bz + 5.5, name: 'South Horizon Gas' });
    landmarks.push({
      id: 'south_gas',
      name: 'South Horizon Gas & Service',
      type: 'gas_station' as LandmarkType,
      x: bx,
      z: bz,
      discovered: false,
      description: 'Southernmost desert fuel stop before the deep salt dunes.',
    });
    root.add(g);
  }

  // Scattered abandoned wrecked cars along all desert highways & parking lots
  const wrecks: [number, number, number][] = [
    [5.5, 62, 0.35],
    [-19, 118, -1.1],
    [12, -95, 2.3],
    [-16, -265, 0.7],
    [14, 290, -0.45],
    [85, -35, 1.4],
    [-20, 474, 0.2],
    [16, 845, -0.6],
    [-350, 755, 1.5],
    [505, 765, -0.9],
    [-260, 78, 0.4],
    [290, 96, -1.3],
    [760, 93, 0.85],
    [16, -540, -0.25],
    [12, -890, 1.05],
    [-20, 1110, 0.5],
  ];
  wrecks.forEach(([wx, wz, rot]) => {
    root.add(buildWreckedCar(wx, wz, rot, rustRoofMat, darkMetalMat, colliders));
  });

  scene.add(root);

  return {
    group: root,
    colliders,
    interiorZones,
    landmarks,
    flickerLights,
  };
}
