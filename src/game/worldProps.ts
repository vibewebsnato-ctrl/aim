import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { AABBCollider } from './buildings';
import {
  bridgeDeckHeightAtOffset,
  BUILDING_PADS,
  crossRoadSlopeZ,
  crossRoadZ,
  distanceToRoad,
  getRegionAt,
  groundHeightAt,
  highwayCenterX,
  highwaySlopeX,
  overpassHeightAtX,
  riverCenterZ,
  spurRoadSlopeZ,
  spurRoadZ,
  terrainHeightAt,
  WORLD_HALF_SIZE,
} from './terrain';
import { ProceduralTextureSet } from './textures';

export interface DesertEnvironmentProps {
  dustParticles: THREE.Points;
  colliders: AABBCollider[];
  setRenderStyle: (style: 'low-poly' | 'realistic') => void;
  updateEnvironment: (
    dt: number,
    elapsedSec: number,
    playerX: number,
    playerZ: number,
    windStrength: number,
    stormIntensity: number,
    particleDensity: 'low' | 'medium' | 'high'
  ) => void;
}

function createRoadSignTexture(title: string, line2: string, bg: string, fg: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 128);
  ctx.strokeStyle = fg;
  ctx.lineWidth = 6;
  ctx.strokeRect(6, 6, 244, 116);
  ctx.fillStyle = fg;
  ctx.font = 'bold 28px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, 128, 56);
  ctx.font = '600 18px sans-serif';
  ctx.fillText(line2, 128, 92);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function seededRand(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function nearBuildingPad(x: number, z: number, extraMargin = 6): boolean {
  for (let i = 0; i < BUILDING_PADS.length; i++) {
    const p = BUILDING_PADS[i];
    if (Math.abs(x - p.x) < p.halfW + extraMargin && Math.abs(z - p.z) < p.halfD + extraMargin) {
      return true;
    }
  }
  return false;
}

function buildRoadRibbonAlongZ(
  zMin: number,
  zMax: number,
  steps: number,
  halfW: number,
  centerFn: (z: number) => number,
  slopeFn: (z: number) => number,
  uvRepeatY = 1
): THREE.BufferGeometry {
  const verts: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const z = zMin + t * (zMax - zMin);
    const cx = centerFn(z);
    const slope = slopeFn(z);
    const len = Math.hypot(1, slope);
    const nx = 1 / len;
    const nz = -slope / len;

    const lx = cx - nx * halfW;
    const lz = z - nz * halfW;
    const rx = cx + nx * halfW;
    const rz = z + nz * halfW;

    const yL = groundHeightAt(lx, lz) + 0.05;
    const yR = groundHeightAt(rx, rz) + 0.05;

    verts.push(lx, yL, lz, rx, yR, rz);
    uvs.push(0, t * uvRepeatY, 1, t * uvRepeatY);

    if (i < steps) {
      const idx = i * 2;
      indices.push(idx, idx + 2, idx + 1, idx + 1, idx + 2, idx + 3);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildRoadRibbonAlongX(
  xMin: number,
  xMax: number,
  steps: number,
  halfW: number,
  centerFn: (x: number) => number,
  slopeFn: (x: number) => number,
  uvRepeatY = 1
): THREE.BufferGeometry {
  const verts: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = xMin + t * (xMax - xMin);
    const cz = centerFn(x);
    const slope = slopeFn(x);
    const len = Math.hypot(1, slope);
    const nx = -slope / len;
    const nz = 1 / len;

    const lx = x - nx * halfW;
    const lz = cz - nz * halfW;
    const rx = x + nx * halfW;
    const rz = cz + nz * halfW;

    const yL = groundHeightAt(lx, lz) + 0.055;
    const yR = groundHeightAt(rx, rz) + 0.055;

    verts.push(lx, yL, lz, rx, yR, rz);
    uvs.push(0, t * uvRepeatY, 1, t * uvRepeatY);

    if (i < steps) {
      const idx = i * 2;
      indices.push(idx, idx + 1, idx + 2, idx + 1, idx + 3, idx + 2);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

const _cSand = new THREE.Color('#cf9f68');
const _cDunePeak = new THREE.Color('#e3bc84');
const _cCanyon = new THREE.Color('#9e5e36');
const _cAlkali = new THREE.Color('#dfd7c8');
const _cRiver = new THREE.Color('#8e7a60');
const _cIndustrial = new THREE.Color('#b68656');

function computeTerrainVertexColor(x: number, z: number, y: number, out: THREE.Color) {
  const region = getRegionAt(x, z).id;
  if (region === 'riverbed' || y < -1.0) {
    out.lerpColors(_cRiver, _cSand, Math.max(0, Math.min(1, (y + 4.5) / 4.5)));
    return;
  }
  if (region === 'salt_flats') {
    out.lerpColors(_cAlkali, _cDunePeak, Math.min(1, Math.max(0, y / 6)));
    return;
  }
  if (region === 'industrial') {
    out.lerpColors(_cIndustrial, _cCanyon, Math.min(1, Math.max(0, y / 12)));
    return;
  }
  if (y > 9) {
    out.lerpColors(_cDunePeak, _cCanyon, Math.min(1, (y - 9) / 18));
  } else if (y > 2) {
    out.lerpColors(_cSand, _cDunePeak, Math.min(1, (y - 2) / 7));
  } else {
    out.copy(_cSand);
  }
}

export function buildDesertEnvironment(
  scene: THREE.Scene,
  textures: ProceduralTextureSet
): DesertEnvironmentProps {
  const colliders: AABBCollider[] = [];

  // =========================================================================
  // 1. STREAMED CHUNKED TERRAIN + DISTANT HORIZON SKIRT
  // =========================================================================
  const CHUNK_SIZE = 160;
  const CHUNK_SEGS = 20;
  const CHUNK_RADIUS = 4; // 9x9 chunks = 1440m x 1440m crisp local terrain

  const terrainMat = new THREE.MeshStandardMaterial({
    map: null,
    bumpMap: null,
    bumpScale: 0.35,
    vertexColors: true,
    flatShading: true,
    roughness: 0.92,
    metalness: 0.02,
  });

  // Low-res distant horizon terrain skirt covering full 4.8km x 4.8km world
  const skirtGeo = new THREE.PlaneGeometry(WORLD_HALF_SIZE * 2, WORLD_HALF_SIZE * 2, 110, 110);
  skirtGeo.rotateX(-Math.PI / 2);
  const sPos = skirtGeo.attributes.position;
  const sCol = new Float32Array(sPos.count * 3);
  const tmpCol = new THREE.Color();
  for (let i = 0; i < sPos.count; i++) {
    const x = sPos.getX(i);
    const z = sPos.getZ(i);
    const y = terrainHeightAt(x, z);
    // Slightly below local chunks to prevent Z-fighting while visible on distant mountains
    sPos.setY(i, y - 0.55);
    computeTerrainVertexColor(x, z, y, tmpCol);
    sCol[i * 3] = tmpCol.r;
    sCol[i * 3 + 1] = tmpCol.g;
    sCol[i * 3 + 2] = tmpCol.b;
  }
  skirtGeo.setAttribute('color', new THREE.BufferAttribute(sCol, 3));
  skirtGeo.computeVertexNormals();
  const skirtMesh = new THREE.Mesh(skirtGeo, terrainMat);
  skirtMesh.receiveShadow = true;
  scene.add(skirtMesh);

  const chunksGroup = new THREE.Group();
  scene.add(chunksGroup);
  const activeChunks = new Map<string, THREE.Mesh>();

  function buildTerrainChunk(cx: number, cz: number) {
    const key = `${cx},${cz}`;
    if (activeChunks.has(key)) return;

    const geo = new THREE.PlaneGeometry(CHUNK_SIZE, CHUNK_SIZE, CHUNK_SEGS, CHUNK_SEGS);
    geo.rotateX(-Math.PI / 2);
    const originX = cx * CHUNK_SIZE;
    const originZ = cz * CHUNK_SIZE;

    const pos = geo.attributes.position;
    const uv = geo.attributes.uv;
    const colors = new Float32Array(pos.count * 3);
    const normals = new Float32Array(pos.count * 3);
    const eps = 1.5;

    for (let i = 0; i < pos.count; i++) {
      const wx = originX + pos.getX(i);
      const wz = originZ + pos.getZ(i);
      const wy = terrainHeightAt(wx, wz);
      pos.setY(i, wy);
      uv.setXY(i, (wx + WORLD_HALF_SIZE) / (WORLD_HALF_SIZE * 2), (wz + WORLD_HALF_SIZE) / (WORLD_HALF_SIZE * 2));

      // Seamless analytical normals across chunk seams
      const hL = terrainHeightAt(wx - eps, wz);
      const hR = terrainHeightAt(wx + eps, wz);
      const hD = terrainHeightAt(wx, wz - eps);
      const hU = terrainHeightAt(wx, wz + eps);
      const nx = hL - hR;
      const ny = 2 * eps;
      const nz = hD - hU;
      const invLen = 1 / Math.hypot(nx, ny, nz);
      normals[i * 3] = nx * invLen;
      normals[i * 3 + 1] = ny * invLen;
      normals[i * 3 + 2] = nz * invLen;

      computeTerrainVertexColor(wx, wz, wy, tmpCol);
      colors[i * 3] = tmpCol.r;
      colors[i * 3 + 1] = tmpCol.g;
      colors[i * 3 + 2] = tmpCol.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));

    const mesh = new THREE.Mesh(geo, terrainMat);
    mesh.position.set(originX, 0, originZ);
    mesh.receiveShadow = true;
    chunksGroup.add(mesh);
    activeChunks.set(key, mesh);
  }

  let lastChunkX = 99999;
  let lastChunkZ = 99999;
  function syncChunksAround(px: number, pz: number, maxBuildsPerCall: number) {
    const curCX = Math.round(px / CHUNK_SIZE);
    const curCZ = Math.round(pz / CHUNK_SIZE);
    if (curCX === lastChunkX && curCZ === lastChunkZ && activeChunks.size > 0) return;

    // Remove out-of-range chunks when center moves
    if (curCX !== lastChunkX || curCZ !== lastChunkZ) {
      for (const [key, mesh] of activeChunks.entries()) {
        const [kxStr, kzStr] = key.split(',');
        const kx = Number(kxStr);
        const kz = Number(kzStr);
        if (Math.abs(kx - curCX) > CHUNK_RADIUS + 1 || Math.abs(kz - curCZ) > CHUNK_RADIUS + 1) {
          chunksGroup.remove(mesh);
          mesh.geometry.dispose();
          activeChunks.delete(key);
        }
      }
    }

    let built = 0;
    let missing = false;
    for (let dx = -CHUNK_RADIUS; dx <= CHUNK_RADIUS; dx++) {
      for (let dz = -CHUNK_RADIUS; dz <= CHUNK_RADIUS; dz++) {
        const wx = (curCX + dx) * CHUNK_SIZE;
        const wz = (curCZ + dz) * CHUNK_SIZE;
        if (Math.abs(wx) > WORLD_HALF_SIZE || Math.abs(wz) > WORLD_HALF_SIZE) continue;
        const key = `${curCX + dx},${curCZ + dz}`;
        if (!activeChunks.has(key)) {
          if (built < maxBuildsPerCall) {
            buildTerrainChunk(curCX + dx, curCZ + dz);
            built++;
          } else {
            missing = true;
          }
        }
      }
    }
    if (!missing) {
      lastChunkX = curCX;
      lastChunkZ = curCZ;
    }
  }

  // Build initial chunks around player spawn immediately
  syncChunksAround(0, 0, 100);

  // =========================================================================
  // 2. CONNECTED LONG HIGHWAYS, CROSSROADS, & SPUR ROADS
  // =========================================================================
  const roadMat = new THREE.MeshStandardMaterial({
    map: textures.asphaltAlbedo,
    roughness: 0.88,
    metalness: 0.05,
    flatShading: true,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  // Route 66 North-South Highway (z: -1450 to +1450)
  const route66Geo = buildRoadRibbonAlongZ(-1450, 1450, 480, 6.2, highwayCenterX, highwaySlopeX, 24);
  const route66Mesh = new THREE.Mesh(route66Geo, roadMat);
  route66Mesh.receiveShadow = true;
  scene.add(route66Mesh);

  // East-West Cross-Desert Interstate (x: -1150 to +1250)
  const eastWestGeo = buildRoadRibbonAlongX(-1150, 1250, 400, 6.2, crossRoadZ, crossRoadSlopeZ, 20);
  const eastWestMesh = new THREE.Mesh(eastWestGeo, roadMat);
  eastWestMesh.receiveShadow = true;
  scene.add(eastWestMesh);

  // Southern Industrial & Ghost Town Spur (x: -520 to +680)
  const spurGeo = buildRoadRibbonAlongX(-520, 680, 200, 5.6, spurRoadZ, spurRoadSlopeZ, 10);
  const spurMesh = new THREE.Mesh(spurGeo, roadMat);
  spurMesh.receiveShadow = true;
  scene.add(spurMesh);

  // Paved Crossroad Junction Aprons
  const junctionCoords = [
    { x: highwayCenterX(72), z: 72, w: 14, d: 14 },
    { x: highwayCenterX(780), z: 780, w: 14, d: 14 },
  ];
  const junctionMat = new THREE.MeshStandardMaterial({
    color: 0x3f3b37,
    roughness: 0.92,
    flatShading: true,
  });
  junctionCoords.forEach((jc) => {
    const apron = new THREE.Mesh(new THREE.BoxGeometry(jc.w, 0.1, jc.d), junctionMat);
    apron.position.set(jc.x, groundHeightAt(jc.x, jc.z) + 0.03, jc.z);
    apron.receiveShadow = true;
    scene.add(apron);
  });

  // =========================================================================
  // 3. ARROYO BRIDGE, NORTH CANYON TUNNEL & SALT FLATS OVERPASS
  // =========================================================================
  const concreteMat = new THREE.MeshStandardMaterial({
    map: textures.concreteAlbedo,
    roughness: 0.9,
    metalness: 0.05,
    flatShading: true,
  });
  const railMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    roughness: 0.55,
    metalness: 0.65,
    flatShading: true,
  });

  // 3A. Arroyo Dry Riverbed Concrete Bridge (Route 66 around z = 322)
  {
    const bridgeZCenter = 322;
    const bridgeXCenter = highwayCenterX(bridgeZCenter);
    const bridgeSlope = highwaySlopeX(bridgeZCenter);
    const bridgeRotY = Math.atan2(bridgeSlope, 1);

    const bridgeGroup = new THREE.Group();
    bridgeGroup.position.set(bridgeXCenter, 1.0, bridgeZCenter);
    bridgeGroup.rotation.y = bridgeRotY;

    // Main horizontal concrete deck span (-20..+20) + sloped concrete approach ramps
    const deck = new THREE.Mesh(new THREE.BoxGeometry(13.6, 0.55, 40), concreteMat);
    deck.position.set(0, -0.28, 0);
    deck.castShadow = true;
    deck.receiveShadow = true;
    bridgeGroup.add(deck);

    [-1, 1].forEach((dir) => {
      const ramp = new THREE.Mesh(new THREE.BoxGeometry(13.6, 0.55, 11), concreteMat);
      ramp.position.set(0, -0.78, dir * 25.0);
      ramp.rotation.x = dir * 0.095;
      ramp.castShadow = true;
      ramp.receiveShadow = true;
      bridgeGroup.add(ramp);
    });

    // Bridge concrete support piers extending down into riverbed
    [-16, 0, 16].forEach((pz) => {
      [-4.6, 4.6].forEach((px) => {
        const pier = new THREE.Mesh(new THREE.BoxGeometry(1.4, 7.2, 1.8), concreteMat);
        pier.position.set(px, -3.9, pz);
        pier.castShadow = true;
        pier.receiveShadow = true;
        bridgeGroup.add(pier);
      });
    });

    // Side guardrails along main span
    [-6.45, 6.45].forEach((gx) => {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.95, 44), railMat);
      rail.position.set(gx, 0.45, 0);
      rail.castShadow = true;
      bridgeGroup.add(rail);
    });

    scene.add(bridgeGroup);

    // Segmented guardrail colliders following curved highway centerline
    for (let sz = bridgeZCenter - 20; sz <= bridgeZCenter + 20; sz += 8) {
      const cx = highwayCenterX(sz);
      colliders.push(
        { minX: cx - 7.0, maxX: cx - 6.1, minZ: sz - 4.2, maxZ: sz + 4.2, maxY: 2.5 },
        { minX: cx + 6.1, maxX: cx + 7.0, minZ: sz - 4.2, maxZ: sz + 4.2, maxY: 2.5 }
      );
    }
  }

  // 3B. North Canyon Concrete Highway Tunnel (Route 66 z: -764 to -696)
  {
    const tunZ = -730;
    const tunX = highwayCenterX(tunZ);
    const tunY = groundHeightAt(tunX, tunZ);
    const tunSlope = highwaySlopeX(tunZ);
    const tunGroup = new THREE.Group();
    tunGroup.position.set(tunX, tunY, tunZ);
    tunGroup.rotation.y = Math.atan2(tunSlope, 1);

    const tunLen = 68;
    const wallL = new THREE.Mesh(new THREE.BoxGeometry(1.6, 6.8, tunLen), concreteMat);
    wallL.position.set(-7.6, 3.4, 0);
    wallL.castShadow = true;
    wallL.receiveShadow = true;
    tunGroup.add(wallL);

    const wallR = new THREE.Mesh(new THREE.BoxGeometry(1.6, 6.8, tunLen), concreteMat);
    wallR.position.set(7.6, 3.4, 0);
    wallR.castShadow = true;
    wallR.receiveShadow = true;
    tunGroup.add(wallR);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(17.2, 1.4, tunLen), concreteMat);
    roof.position.set(0, 7.2, 0);
    roof.castShadow = true;
    roof.receiveShadow = true;
    tunGroup.add(roof);

    const rockCap = new THREE.Mesh(
      new THREE.DodecahedronGeometry(12, 0),
      new THREE.MeshStandardMaterial({ color: 0x9e5e36, roughness: 0.92, flatShading: true })
    );
    rockCap.scale.set(1.5, 0.75, 3.1);
    rockCap.position.set(0, 10.5, 0);
    tunGroup.add(rockCap);

    const lampMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.8,
    });
    [-22, 0, 22].forEach((lz) => {
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.25, 0.55), lampMat);
      lamp.position.set(0, 6.3, lz);
      tunGroup.add(lamp);
    });

    scene.add(tunGroup);

    // Segmented tunnel wall AABB colliders aligned accurately along the angled tunnel walls
    for (let offsetZ = -28; offsetZ <= 28; offsetZ += 11.2) {
      const worldZ = tunZ + offsetZ;
      const centerAtZ = tunX + offsetZ * tunSlope;
      colliders.push(
        { minX: centerAtZ - 8.4, maxX: centerAtZ - 6.8, minZ: worldZ - 5.6, maxZ: worldZ + 5.6, maxY: tunY + 7.5 },
        { minX: centerAtZ + 6.8, maxX: centerAtZ + 8.4, minZ: worldZ - 5.6, maxZ: worldZ + 5.6, maxY: tunY + 7.5 }
      );
    }
  }

  // 3C. Salt Flats Highway Overpass (East-West Interstate x: 325..415)
  {
    const ovX = 370;
    const ovZ = crossRoadZ(ovX);
    const ovGroup = new THREE.Group();
    ovGroup.position.set(ovX, 0, ovZ);

    // Solid concrete overpass bridge deck & sloped ramp slabs underneath the asphalt ribbon
    for (let px = -40; px <= 40; px += 8) {
      const wx = ovX + px;
      const hDeck = overpassHeightAtX(wx);
      const slab = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.6, 13.4), concreteMat);
      slab.position.set(px, hDeck - 0.28, 0);
      slab.castShadow = true;
      slab.receiveShadow = true;
      ovGroup.add(slab);

      if (Math.abs(px) <= 24 && Math.abs(px) % 16 === 0) {
        [-4.8, 4.8].forEach((pz) => {
          const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.5, hDeck + 0.8, 1.5), concreteMat);
          pillar.position.set(px, (hDeck - 0.4) / 2, pz);
          pillar.castShadow = true;
          pillar.receiveShadow = true;
          ovGroup.add(pillar);
        });
      }

      if (Math.abs(px) <= 32) {
        [-6.4, 6.4].forEach((pz) => {
          const rail = new THREE.Mesh(new THREE.BoxGeometry(8.4, 0.85, 0.3), railMat);
          rail.position.set(px, hDeck + 0.45, pz);
          rail.castShadow = true;
          ovGroup.add(rail);
        });
        const czAtX = crossRoadZ(wx);
        colliders.push(
          { minX: wx - 4.2, maxX: wx + 4.2, minZ: czAtX - 6.8, maxZ: czAtX - 6.0, maxY: hDeck + 2.0 },
          { minX: wx - 4.2, maxX: wx + 4.2, minZ: czAtX + 6.0, maxZ: czAtX + 6.8, maxY: hDeck + 2.0 }
        );
      }
    }

    scene.add(ovGroup);
  }
  void bridgeDeckHeightAtOffset;

  // =========================================================================
  // 4. INSTANCED ROCKS, CACTI, DESERT TREES & WIND-SWAYING GRASS
  // =========================================================================
  const rand = seededRand(202604);
  const dummy = new THREE.Object3D();
  const col = new THREE.Color();

  // 4A. Sandstone Rocks & Boulders
  const rockCount = 1350;
  const rockGeo = new THREE.DodecahedronGeometry(1.0, 0);
  const rPos = rockGeo.attributes.position;
  for (let i = 0; i < rPos.count; i++) {
    const vx = rPos.getX(i);
    const vy = rPos.getY(i);
    const vz = rPos.getZ(i);
    const n = 0.84 + 0.28 * Math.sin(vx * 3.9 + vz * 3.4);
    rPos.setXYZ(i, vx * n, vy * 0.72 * n, vz * n);
  }
  rockGeo.computeVertexNormals();
  const rockMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.9,
    metalness: 0.04,
    flatShading: true,
  });
  const rocksMesh = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
  rocksMesh.castShadow = true;
  rocksMesh.receiveShadow = true;

  let placed = 0;
  let attempts = 0;
  while (placed < rockCount && attempts < 9000) {
    attempts++;
    const rx = (rand() - 0.5) * 2900;
    const rz = (rand() - 0.5) * 2900;
    if (distanceToRoad(rx, rz) < 13) continue;
    if (nearBuildingPad(rx, rz, 8)) continue;

    const region = getRegionAt(rx, rz).id;
    if (region === 'salt_flats' && rand() < 0.65) continue;

    const ry = groundHeightAt(rx, rz);
    const mountainScale = region === 'mountains' || region === 'military_north' ? 1.8 : 1.0;
    const sx = (1.1 + rand() * 5.2) * mountainScale;
    const sy = (0.8 + rand() * 4.0) * mountainScale;
    const sz = (1.1 + rand() * 5.2) * mountainScale;

    dummy.position.set(rx, ry + sy * 0.28, rz);
    dummy.rotation.set(rand() * 0.4, rand() * Math.PI * 2, rand() * 0.4);
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    rocksMesh.setMatrixAt(placed, dummy.matrix);

    if (region === 'mountains') {
      col.setHSL(0.045 + rand() * 0.025, 0.48, 0.34 + rand() * 0.16);
    } else if (region === 'salt_flats') {
      col.setHSL(0.09, 0.16, 0.55 + rand() * 0.14);
    } else {
      col.setHSL(0.065 + rand() * 0.035, 0.38 + rand() * 0.18, 0.40 + rand() * 0.18);
    }
    rocksMesh.setColorAt(placed, col);
    placed++;
  }
  rocksMesh.count = placed;
  rocksMesh.instanceMatrix.needsUpdate = true;
  if (rocksMesh.instanceColor) rocksMesh.instanceColor.needsUpdate = true;
  rocksMesh.computeBoundingSphere();
  scene.add(rocksMesh);

  const mergeCompatibleGeometries = (geos: THREE.BufferGeometry[]): THREE.BufferGeometry => {
    const normalized = geos.map((g) => (g.index ? g.toNonIndexed() : g));
    const merged = mergeGeometries(normalized, false);
    normalized.forEach((g) => g.dispose());
    geos.forEach((g) => g.dispose());
    return merged ?? new THREE.BoxGeometry(1, 2, 1);
  };

  // 4B. Saguaro Cacti
  const trunkGeo = new THREE.CylinderGeometry(0.24, 0.28, 3.6, 6);
  trunkGeo.translate(0, 1.8, 0);
  const arm1 = new THREE.CylinderGeometry(0.16, 0.18, 1.4, 6);
  arm1.translate(0.55, 2.2, 0);
  const arm1Base = new THREE.BoxGeometry(0.65, 0.26, 0.26);
  arm1Base.translate(0.32, 1.55, 0);
  const arm2 = new THREE.CylinderGeometry(0.15, 0.17, 1.15, 6);
  arm2.translate(-0.52, 2.45, 0);
  const arm2Base = new THREE.BoxGeometry(0.6, 0.24, 0.24);
  arm2Base.translate(-0.3, 1.9, 0);

  const cactusGeo = mergeCompatibleGeometries([trunkGeo, arm1, arm1Base, arm2, arm2Base]);
  const cactusMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.85,
    metalness: 0.02,
    flatShading: true,
  });
  const cactusCount = 420;
  const cactiMesh = new THREE.InstancedMesh(cactusGeo, cactusMat, cactusCount);
  cactiMesh.castShadow = true;
  cactiMesh.receiveShadow = true;

  let cPlaced = 0;
  let cAttempts = 0;
  while (cPlaced < cactusCount && cAttempts < 4200) {
    cAttempts++;
    const cx = (rand() - 0.5) * 2600;
    const cz = (rand() - 0.5) * 2600;
    if (distanceToRoad(cx, cz) < 12) continue;
    if (nearBuildingPad(cx, cz, 7)) continue;
    if (getRegionAt(cx, cz).id === 'salt_flats' && rand() < 0.7) continue;

    const cy = groundHeightAt(cx, cz);
    const s = 0.75 + rand() * 0.75;
    dummy.position.set(cx, cy - 0.08, cz);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    dummy.scale.set(s, s * (0.85 + rand() * 0.35), s);
    dummy.updateMatrix();
    cactiMesh.setMatrixAt(cPlaced, dummy.matrix);

    col.setHSL(0.26 + rand() * 0.05, 0.34 + rand() * 0.14, 0.28 + rand() * 0.12);
    cactiMesh.setColorAt(cPlaced, col);
    cPlaced++;
  }
  cactiMesh.count = cPlaced;
  cactiMesh.instanceMatrix.needsUpdate = true;
  if (cactiMesh.instanceColor) cactiMesh.instanceColor.needsUpdate = true;
  cactiMesh.computeBoundingSphere();
  scene.add(cactiMesh);

  // 4C. Twisted Desert Joshua Trees & Dry Acacia Shrub Trees
  const jTrunk = new THREE.CylinderGeometry(0.18, 0.3, 3.2, 6);
  jTrunk.translate(0, 1.6, 0);
  const jBr1 = new THREE.CylinderGeometry(0.1, 0.15, 1.6, 5);
  jBr1.rotateZ(-0.55);
  jBr1.translate(0.55, 3.1, 0);
  const jBr2 = new THREE.CylinderGeometry(0.1, 0.15, 1.4, 5);
  jBr2.rotateZ(0.52);
  jBr2.translate(-0.5, 2.95, 0.2);
  const jCrown1 = new THREE.DodecahedronGeometry(0.75, 0);
  jCrown1.translate(1.0, 3.85, 0);
  const jCrown2 = new THREE.DodecahedronGeometry(0.68, 0);
  jCrown2.translate(-0.92, 3.65, 0.2);

  const treeGeo = mergeCompatibleGeometries([jTrunk, jBr1, jBr2, jCrown1, jCrown2]);
  const treeMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.9,
    metalness: 0.02,
    flatShading: true,
  });
  const treeCount = 300;
  const treesMesh = new THREE.InstancedMesh(treeGeo, treeMat, treeCount);
  treesMesh.castShadow = true;
  treesMesh.receiveShadow = true;

  let tPlaced = 0;
  let tAttempts = 0;
  while (tPlaced < treeCount && tAttempts < 3600) {
    tAttempts++;
    const tx = (rand() - 0.5) * 2600;
    const tz = (rand() - 0.5) * 2600;
    if (distanceToRoad(tx, tz) < 13) continue;
    if (nearBuildingPad(tx, tz, 8)) continue;

    const ty = groundHeightAt(tx, tz);
    const s = 0.8 + rand() * 0.75;
    dummy.position.set(tx, ty - 0.06, tz);
    dummy.rotation.set(0, rand() * Math.PI * 2, (rand() - 0.5) * 0.08);
    dummy.scale.set(s, s, s);
    dummy.updateMatrix();
    treesMesh.setMatrixAt(tPlaced, dummy.matrix);

    col.setHSL(0.12 + rand() * 0.06, 0.28, 0.28 + rand() * 0.1);
    treesMesh.setColorAt(tPlaced, col);
    tPlaced++;
  }
  treesMesh.count = tPlaced;
  treesMesh.instanceMatrix.needsUpdate = true;
  if (treesMesh.instanceColor) treesMesh.instanceColor.needsUpdate = true;
  treesMesh.computeBoundingSphere();
  scene.add(treesMesh);

  // 4D. Wind-Swaying Desert Grass & Creosote Bushes
  const grassCount = 2400;
  const grassGeo = new THREE.ConeGeometry(0.45, 1.05, 5);
  grassGeo.translate(0, 0.52, 0);

  const windUniforms = { uTime: { value: 0 }, uWind: { value: 1.0 } };
  const grassMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.9,
    metalness: 0.0,
    flatShading: true,
  });
  grassMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = windUniforms.uTime;
    shader.uniforms.uWind = windUniforms.uWind;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
         uniform float uTime;
         uniform float uWind;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         float swayFactor = clamp(position.y, 0.0, 1.0);
         #ifdef USE_INSTANCING
           vec4 wPos = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
           float phase = wPos.x * 0.18 + wPos.z * 0.14;
         #else
           float phase = 0.0;
         #endif
         transformed.x += sin(uTime * 2.4 + phase) * 0.16 * swayFactor * uWind;
         transformed.z += cos(uTime * 1.9 + phase) * 0.09 * swayFactor * uWind;`
      );
  };

  const grassMesh = new THREE.InstancedMesh(grassGeo, grassMat, grassCount);
  grassMesh.receiveShadow = true;

  let gPlaced = 0;
  let gAttempts = 0;
  while (gPlaced < grassCount && gAttempts < 9000) {
    gAttempts++;
    const gx = (rand() - 0.5) * 2600;
    const gz = (rand() - 0.5) * 2600;
    if (distanceToRoad(gx, gz) < 7.5) continue;
    if (nearBuildingPad(gx, gz, 3)) continue;

    const gy = groundHeightAt(gx, gz);
    const scaleXZ = 0.6 + rand() * 1.15;
    const scaleY = 0.5 + rand() * 1.05;
    dummy.position.set(gx, gy, gz);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    dummy.scale.set(scaleXZ, scaleY, scaleXZ);
    dummy.updateMatrix();
    grassMesh.setMatrixAt(gPlaced, dummy.matrix);

    col.setHSL(0.14 + rand() * 0.08, 0.28 + rand() * 0.18, 0.34 + rand() * 0.14);
    grassMesh.setColorAt(gPlaced, col);
    gPlaced++;
  }
  grassMesh.count = gPlaced;
  grassMesh.instanceMatrix.needsUpdate = true;
  if (grassMesh.instanceColor) grassMesh.instanceColor.needsUpdate = true;
  grassMesh.computeBoundingSphere();
  scene.add(grassMesh);

  // =========================================================================
  // 5. UTILITY POLES & DIRECTIONAL HIGHWAY ROAD SIGNS
  // =========================================================================
  const poleMat = new THREE.MeshStandardMaterial({ map: textures.woodAlbedo, roughness: 0.9, flatShading: true });
  const wireMat = new THREE.LineBasicMaterial({ color: 0x1c1917, transparent: true, opacity: 0.65 });
  let prevWireLeft: THREE.Vector3 | null = null;
  let prevWireRight: THREE.Vector3 | null = null;

  for (let z = -1260; z <= 1320; z += 65) {
    // Skip poles inside the tunnel and bridge span
    if (z > -775 && z < -685) {
      prevWireLeft = null;
      prevWireRight = null;
      continue;
    }
    const cx = highwayCenterX(z);
    const px = cx - 9.4;
    const py = groundHeightAt(px, z);

    const poleGroup = new THREE.Group();
    poleGroup.position.set(px, py, z);
    poleGroup.rotation.z = (rand() - 0.5) * 0.08;

    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 7.6, 7), poleMat);
    post.position.y = 3.8;
    post.castShadow = true;
    poleGroup.add(post);

    const crossbar = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.16, 0.16), poleMat);
    crossbar.position.y = 7.1;
    poleGroup.add(crossbar);

    scene.add(poleGroup);

    const wLeft = new THREE.Vector3(px - 0.85, py + 7.1, z);
    const wRight = new THREE.Vector3(px + 0.85, py + 7.1, z);
    if (prevWireLeft && prevWireRight) {
      [
        [prevWireLeft, wLeft],
        [prevWireRight, wRight],
      ].forEach(([a, b]) => {
        const mid = a.clone().lerp(b, 0.5);
        mid.y -= 1.25;
        const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
        const wireGeo = new THREE.BufferGeometry().setFromPoints(curve.getPoints(6));
        scene.add(new THREE.Line(wireGeo, wireMat));
      });
    }
    prevWireLeft = wLeft;
    prevWireRight = wRight;
  }

  // Directional Highway & Crossroads Signs
  const signConfigs: { x?: number; z: number; side: number; rotY?: number; title: string; sub: string; bg: string; fg: string }[] = [
    { z: 32, side: 1, title: 'ROUTE 66', sub: 'SECTOR-7 ->', bg: '#14532d', fg: '#f8fafc' },
    { z: 96, side: -1, title: 'INTERSTATE 10', sub: '<- WEST / EAST ->', bg: '#14532d', fg: '#f8fafc' },
    { z: -68, side: 1, title: 'CAUTION', sub: 'EXTREME HEAT', bg: '#ca8a04', fg: '#1c1917' },
    { z: 140, side: -1, title: 'MIRAGE MOTEL', sub: 'NEXT RIGHT', bg: '#1e293b', fg: '#38bdf8' },
    { z: -145, side: 1, title: 'DUSTY AUTO', sub: 'REPAIR · FUEL', bg: '#7c2d12', fg: '#fde68a' },
    { z: 278, side: 1, title: 'ARROYO BRIDGE', sub: 'DRY RIVERBED', bg: '#ca8a04', fg: '#1c1917' },
    { z: 425, side: -1, title: 'SUNSTROKE DINER', sub: 'OPEN LOT ->', bg: '#7c2d12', fg: '#fde68a' },
    { z: 752, side: 1, title: 'SPUR JUNCTION', sub: '<- TOWN / APEX ->', bg: '#14532d', fg: '#f8fafc' },
    { z: 1230, side: -1, title: 'SOUTH HORIZON', sub: 'FUEL & SERVICE', bg: '#451a03', fg: '#f59e0b' },
    { z: -310, side: -1, title: 'CANYON MART', sub: 'AHEAD RIGHT', bg: '#14532d', fg: '#fde047' },
    { z: -678, side: 1, title: 'NORTH TUNNEL', sub: 'FORT BRAVO ->', bg: '#ca8a04', fg: '#1c1917' },
    { z: -990, side: 1, title: 'RESTRICTED ZONE', sub: 'FORT BRAVO 90M', bg: '#7f1d1d', fg: '#fef2f2' },
    { x: -435, z: crossRoadZ(-435) - 9, side: 0, rotY: Math.PI / 2, title: 'WEST MESA', sub: 'REPAIR & SHELTER', bg: '#1e293b', fg: '#fde68a' },
    { x: 515, z: crossRoadZ(515) - 9, side: 0, rotY: -Math.PI / 2, title: 'ALKALI FLATS', sub: 'STORE & VILLAGE ->', bg: '#14532d', fg: '#f8fafc' },
  ];

  const signPostMat = new THREE.MeshStandardMaterial({ color: 0x52525b, metalness: 0.7, roughness: 0.4 });
  signConfigs.forEach((sc) => {
    const sx = sc.x ?? highwayCenterX(sc.z) + sc.side * 8.2;
    const sy = groundHeightAt(sx, sc.z);
    const sg = new THREE.Group();
    sg.position.set(sx, sy, sc.z);
    sg.rotation.y = sc.rotY ?? (sc.side > 0 ? -0.25 : 0.25);
    sg.rotation.z = (rand() - 0.5) * 0.1;

    const metalPost = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.7, 6), signPostMat);
    metalPost.position.y = 1.35;
    metalPost.castShadow = true;
    sg.add(metalPost);

    const board = new THREE.Mesh(
      new THREE.BoxGeometry(1.9, 0.95, 0.08),
      new THREE.MeshStandardMaterial({
        map: createRoadSignTexture(sc.title, sc.sub, sc.bg, sc.fg),
        roughness: 0.65,
      })
    );
    board.position.y = 2.4;
    board.castShadow = true;
    sg.add(board);

    scene.add(sg);
  });

  // =========================================================================
  // 6. BLOWING DESERT DUST & SANDSTORM PARTICLES
  // =========================================================================
  const maxParticles = 1100;
  const dustPos = new Float32Array(maxParticles * 3);
  for (let i = 0; i < maxParticles; i++) {
    dustPos[i * 3] = (Math.random() - 0.5) * 90;
    dustPos[i * 3 + 1] = 0.2 + Math.random() * 9;
    dustPos[i * 3 + 2] = (Math.random() - 0.5) * 90;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dustMat = new THREE.PointsMaterial({
    map: textures.dustSprite,
    size: 0.95,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
    color: 0xe7c8a0,
  });
  const dustParticles = new THREE.Points(dustGeo, dustMat);
  dustParticles.frustumCulled = false;
  scene.add(dustParticles);

  return {
    dustParticles,
    colliders,
    setRenderStyle(style) {
      const isLowPoly = style === 'low-poly';
      terrainMat.flatShading = isLowPoly;
      terrainMat.map = isLowPoly ? null : textures.sandAlbedo;
      terrainMat.bumpMap = isLowPoly ? null : textures.sandBump;
      terrainMat.roughness = isLowPoly ? 0.92 : 0.94;
      terrainMat.needsUpdate = true;

      roadMat.flatShading = isLowPoly;
      roadMat.needsUpdate = true;
      rockMat.flatShading = isLowPoly;
      rockMat.needsUpdate = true;
      cactusMat.flatShading = isLowPoly;
      cactusMat.needsUpdate = true;
      treeMat.flatShading = isLowPoly;
      treeMat.needsUpdate = true;
      grassMat.flatShading = isLowPoly;
      grassMat.needsUpdate = true;
    },
    updateEnvironment(dt, elapsedSec, playerX, playerZ, windStrength, stormIntensity, particleDensity) {
      // Stream terrain chunks smoothly as player drives or walks across the 4.8km desert
      syncChunksAround(playerX, playerZ, 4);

      windUniforms.uTime.value = elapsedSec;
      windUniforms.uWind.value = 0.7 + windStrength * 1.4 + stormIntensity * 2.1;

      const baseCount = particleDensity === 'high' ? 700 : particleDensity === 'medium' ? 420 : 180;
      const activeCount = Math.min(maxParticles, Math.round(baseCount + stormIntensity * 400));
      dustGeo.setDrawRange(0, activeCount);

      dustMat.opacity = 0.32 + stormIntensity * 0.48;
      dustMat.size = 0.95 + stormIntensity * 0.75;

      const arr = dustGeo.attributes.position.array as Float32Array;
      const windSpeed = 4.5 + windStrength * 11 + stormIntensity * 20;
      for (let i = 0; i < activeCount; i++) {
        const ix = i * 3;
        arr[ix] += windSpeed * dt;
        arr[ix + 1] += Math.sin(elapsedSec * 1.5 + i) * (0.25 + stormIntensity * 0.8) * dt;
        arr[ix + 2] += windSpeed * 0.35 * dt;

        if (arr[ix] - playerX > 45) arr[ix] = playerX - 45;
        if (arr[ix] - playerX < -45) arr[ix] = playerX + 45;
        if (arr[ix + 2] - playerZ > 45) arr[ix + 2] = playerZ - 45;
        if (arr[ix + 2] - playerZ < -45) arr[ix + 2] = playerZ + 45;
      }
      dustGeo.attributes.position.needsUpdate = true;
    },
  };
}
