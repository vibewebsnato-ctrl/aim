import * as THREE from 'three';
import { AlienPing } from '../types/game';
import { soundEngine } from './audio';
import { AABBCollider } from './buildings';
import { groundHeightAt, WORLD_HALF_SIZE } from './terrain';
import { ProceduralTextureSet } from './textures';

export interface AlienEntity {
  id: string;
  species: 'stalker' | 'sentinel';
  group: THREE.Group;
  limbs: THREE.Object3D[];
  coreMesh: THREE.Mesh;
  crestMat: THREE.MeshStandardMaterial;
  x: number;
  z: number;
  homeX: number;
  homeZ: number;
  yaw: number;
  hp: number;
  maxHp: number;
  speed: number;
  state: 'patrol' | 'alert' | 'chase' | 'attack';
  patrolAngle: number;
  attackCooldown: number;
  hitFlash: number;
  dead: boolean;
  respawnTimer: number;
}

function buildSandStalker(textures: ProceduralTextureSet): {
  group: THREE.Group;
  limbs: THREE.Object3D[];
  coreMesh: THREE.Mesh;
  crestMat: THREE.MeshStandardMaterial;
} {
  const g = new THREE.Group();
  const limbs: THREE.Object3D[] = [];

  const chitinMat = new THREE.MeshStandardMaterial({
    color: 0x3b2f26,
    roughness: 0.48,
    metalness: 0.35,
  });
  const plateMat = new THREE.MeshStandardMaterial({
    color: 0x574335,
    roughness: 0.65,
    metalness: 0.15,
  });
  const crestMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xea580c,
    emissiveIntensity: 0.9,
    roughness: 0.25,
  });

  // Contact shadow
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.2, 2.6),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      depthWrite: false,
      opacity: 0.55,
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.03;
  g.add(shadow);

  // Hunched segmented carapace torso
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.72, 1.35), chitinMat);
  torso.position.set(0, 1.15, 0);
  torso.rotation.x = 0.22;
  torso.castShadow = true;
  g.add(torso);

  // Dorsal spine plates
  for (let i = 0; i < 3; i++) {
    const fin = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.48, 5), plateMat);
    fin.position.set(0, 1.55 - i * 0.06, 0.25 - i * 0.36);
    fin.rotation.x = -0.35;
    fin.castShadow = true;
    g.add(fin);
  }

  // Elongated skull + glowing sensory visor crest
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.45, 0.78), chitinMat);
  head.position.set(0, 1.48, 0.85);
  head.castShadow = true;
  g.add(head);

  const coreMesh = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.14, 0.42), crestMat);
  coreMesh.position.set(0, 1.62, 0.98);
  g.add(coreMesh);

  // 4 Articulated spider-like/raptor legs
  const legGeo = new THREE.CylinderGeometry(0.08, 0.05, 1.08, 6);
  const legPositions: [number, number, number][] = [
    [-0.48, 0.65, 0.45],
    [0.48, 0.65, 0.45],
    [-0.5, 0.65, -0.45],
    [0.5, 0.65, -0.45],
  ];
  legPositions.forEach(([lx, ly, lz]) => {
    const pivot = new THREE.Group();
    pivot.position.set(lx, ly + 0.35, lz);
    const leg = new THREE.Mesh(legGeo, plateMat);
    leg.position.y = -0.48;
    leg.castShadow = true;
    pivot.add(leg);
    g.add(pivot);
    limbs.push(pivot);
  });

  // Tail
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 1.08, -0.68);
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.16, 1.1, 6), chitinMat);
  tail.rotation.x = -Math.PI / 2.2;
  tail.position.set(0, -0.1, -0.5);
  tailPivot.add(tail);
  g.add(tailPivot);
  limbs.push(tailPivot);

  return { group: g, limbs, coreMesh, crestMat };
}

function buildVoidSentinel(textures: ProceduralTextureSet): {
  group: THREE.Group;
  limbs: THREE.Object3D[];
  coreMesh: THREE.Mesh;
  crestMat: THREE.MeshStandardMaterial;
} {
  const g = new THREE.Group();
  const limbs: THREE.Object3D[] = [];

  const obsidianMat = new THREE.MeshStandardMaterial({
    color: 0x1e1b2e,
    roughness: 0.28,
    metalness: 0.78,
  });
  const crestMat = new THREE.MeshStandardMaterial({
    color: 0x22d3ee,
    emissive: 0x06b6d4,
    emissiveIntensity: 1.5,
    roughness: 0.15,
  });

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.6, 2.6),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      depthWrite: false,
      opacity: 0.5,
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.03;
  g.add(shadow);

  // Tall biomechanical torso + floating monolith shroud
  const coreMesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), crestMat);
  coreMesh.position.set(0, 2.1, 0);
  g.add(coreMesh);

  const shroud = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.65, 1.9, 6), obsidianMat);
  shroud.position.set(0, 1.5, 0);
  shroud.castShadow = true;
  g.add(shroud);

  const crown = new THREE.Mesh(new THREE.ConeGeometry(0.45, 0.85, 6), obsidianMat);
  crown.position.set(0, 2.75, 0);
  crown.castShadow = true;
  g.add(crown);

  // 4 Orbiting / articulated energy pylons
  for (let i = 0; i < 4; i++) {
    const pivot = new THREE.Group();
    pivot.position.set(0, 1.9, 0);
    const angle = (i / 4) * Math.PI * 2;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.15, 0.16), obsidianMat);
    arm.position.set(Math.cos(angle) * 0.85, -0.1, Math.sin(angle) * 0.85);
    arm.castShadow = true;
    pivot.add(arm);
    g.add(pivot);
    limbs.push(pivot);
  }

  return { group: g, limbs, coreMesh, crestMat };
}

export function spawnDesertAliens(scene: THREE.Scene, textures: ProceduralTextureSet): AlienEntity[] {
  // Strategically spaced across the highway & desert so encounters are atmospheric, tense, and never crowded
  const spawns: { id: string; species: 'stalker' | 'sentinel'; x: number; z: number }[] = [
    { id: 'alien_1', species: 'stalker', x: 18, z: 75 },
    { id: 'alien_2', species: 'stalker', x: -24, z: -95 },
    { id: 'alien_3', species: 'stalker', x: 10, z: 162 },
    { id: 'alien_4', species: 'sentinel', x: 35, z: 215 },
    { id: 'alien_5', species: 'stalker', x: -32, z: -215 },
    { id: 'alien_6', species: 'stalker', x: 32, z: -335 },
    { id: 'alien_7', species: 'sentinel', x: 145, z: 52 },
    { id: 'alien_8', species: 'sentinel', x: 175, z: 30 },
    { id: 'alien_9', species: 'stalker', x: -95, z: 65 },
    { id: 'alien_10', species: 'stalker', x: 95, z: -155 },
    // Expanded regions (balanced spacing so world never feels crowded)
    { id: 'alien_11', species: 'stalker', x: -12, z: 420 },
    { id: 'alien_12', species: 'stalker', x: 18, z: 790 },
    { id: 'alien_13', species: 'sentinel', x: -330, z: 760 },
    { id: 'alien_14', species: 'stalker', x: -390, z: 715 },
    { id: 'alien_15', species: 'sentinel', x: 545, z: 765 },
    { id: 'alien_16', species: 'stalker', x: 470, z: 720 },
    { id: 'alien_17', species: 'stalker', x: -460, z: 68 },
    { id: 'alien_18', species: 'sentinel', x: -895, z: 80 },
    { id: 'alien_19', species: 'stalker', x: 540, z: 75 },
    { id: 'alien_20', species: 'stalker', x: 990, z: 95 },
    { id: 'alien_21', species: 'sentinel', x: 1065, z: 125 },
    { id: 'alien_22', species: 'stalker', x: -12, z: -610 },
    { id: 'alien_23', species: 'sentinel', x: 18, z: -1025 },
    { id: 'alien_24', species: 'sentinel', x: 65, z: -1110 },
    { id: 'alien_25', species: 'stalker', x: -15, z: 1210 },
    { id: 'alien_26', species: 'stalker', x: 240, z: 325 },
    { id: 'alien_27', species: 'stalker', x: -240, z: 325 },
  ];

  return spawns.map((sp) => {
    const built = sp.species === 'stalker' ? buildSandStalker(textures) : buildVoidSentinel(textures);
    const y = groundHeightAt(sp.x, sp.z);
    built.group.position.set(sp.x, y, sp.z);
    scene.add(built.group);

    return {
      id: sp.id,
      species: sp.species,
      group: built.group,
      limbs: built.limbs,
      coreMesh: built.coreMesh,
      crestMat: built.crestMat,
      x: sp.x,
      z: sp.z,
      homeX: sp.x,
      homeZ: sp.z,
      yaw: Math.random() * Math.PI * 2,
      hp: sp.species === 'sentinel' ? 145 : 78,
      maxHp: sp.species === 'sentinel' ? 145 : 78,
      speed: sp.species === 'sentinel' ? 6.8 : 8.8,
      state: 'patrol',
      patrolAngle: Math.random() * Math.PI * 2,
      attackCooldown: 0,
      hitFlash: 0,
      dead: false,
      respawnTimer: 0,
    };
  });
}

export function updateAliens(
  aliens: AlienEntity[],
  dt: number,
  elapsedSec: number,
  playerX: number,
  playerZ: number,
  inVehicle: boolean,
  vehicleSpeedKmh: number,
  isNight: boolean,
  colliders: AABBCollider[],
  onDamagePlayer: (amount: number, species: 'stalker' | 'sentinel') => void,
  onAlienKilled: (alien: AlienEntity) => void
): AlienPing[] {
  const pings: AlienPing[] = [];

  for (let i = 0; i < aliens.length; i++) {
    const a = aliens[i];

    if (a.dead) {
      a.respawnTimer -= dt;
      if (a.respawnTimer <= 0) {
        // Respawn far from player only
        const distHome = Math.hypot(playerX - a.homeX, playerZ - a.homeZ);
        if (distHome > 65) {
          a.dead = false;
          a.hp = a.maxHp;
          a.x = a.homeX;
          a.z = a.homeZ;
          a.state = 'patrol';
          a.group.visible = true;
        }
      }
      continue;
    }

    const dx = playerX - a.x;
    const dz = playerZ - a.z;
    const dist = Math.hypot(dx, dz);

    // Detection radius increases at night or when driving loudly
    const detectRange = (isNight ? 46 : 36) + (inVehicle && vehicleSpeedKmh > 25 ? 16 : 0);
    const prevState = a.state;

    if (dist < 3.1) {
      a.state = 'attack';
    } else if (dist < detectRange) {
      a.state = 'chase';
    } else if (dist < detectRange + 14 && a.state === 'chase') {
      a.state = 'alert';
    } else {
      a.state = 'patrol';
    }

    if (prevState === 'patrol' && (a.state === 'chase' || a.state === 'attack')) {
      soundEngine.playAlienSound('alert');
    }

    let moveSpeed = 0;
    let targetYaw = a.yaw;

    if (a.state === 'patrol') {
      a.patrolAngle += dt * 0.35;
      const targetX = a.homeX + Math.cos(a.patrolAngle) * 14;
      const targetZ = a.homeZ + Math.sin(a.patrolAngle) * 14;
      const pdx = targetX - a.x;
      const pdz = targetZ - a.z;
      targetYaw = Math.atan2(pdx, pdz);
      moveSpeed = a.speed * 0.38;
    } else if (a.state === 'chase' || a.state === 'alert') {
      targetYaw = Math.atan2(dx, dz);
      moveSpeed = a.state === 'chase' ? a.speed : a.speed * 0.55;
    } else if (a.state === 'attack') {
      targetYaw = Math.atan2(dx, dz);
      moveSpeed = 0;
    }

    // Smooth yaw turn
    let angleDiff = targetYaw - a.yaw;
    while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
    while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;
    a.yaw += angleDiff * Math.min(1, dt * 7);

    // Move & avoid buildings
    if (moveSpeed > 0) {
      const nx = THREE.MathUtils.clamp(a.x + Math.sin(a.yaw) * moveSpeed * dt, -WORLD_HALF_SIZE + 30, WORLD_HALF_SIZE - 30);
      const nz = THREE.MathUtils.clamp(a.z + Math.cos(a.yaw) * moveSpeed * dt, -WORLD_HALF_SIZE + 30, WORLD_HALF_SIZE - 30);

      const curY = a.group.position.y;
      let blocked = false;
      for (let cIdx = 0; cIdx < colliders.length; cIdx++) {
        const c = colliders[cIdx];
        if (curY > c.maxY - 0.3) continue;
        if (nx + 0.8 > c.minX && nx - 0.8 < c.maxX && nz + 0.8 > c.minZ && nz - 0.8 < c.maxZ) {
          blocked = true;
          break;
        }
      }
      if (!blocked) {
        a.x = nx;
        a.z = nz;
      } else {
        a.yaw += 1.2 * dt * 4;
      }
    }

    const groundY = groundHeightAt(a.x, a.z, a.group.position.y);
    const hoverOffset = a.species === 'sentinel' ? Math.sin(elapsedSec * 3.2 + i) * 0.25 : 0;
    a.group.position.set(a.x, groundY + hoverOffset, a.z);
    a.group.rotation.y = a.yaw;

    // Articulated limb animations
    if (a.species === 'stalker') {
      const stride = moveSpeed > 0.5 ? elapsedSec * (a.state === 'chase' ? 14 : 6) : elapsedSec * 2;
      for (let l = 0; l < 4; l++) {
        const phase = l % 2 === 0 ? 0 : Math.PI;
        a.limbs[l].rotation.x = Math.sin(stride + phase + (l > 1 ? 1.1 : 0)) * (moveSpeed > 0.5 ? 0.55 : 0.08);
      }
      if (a.limbs[4]) {
        a.limbs[4].rotation.y = Math.sin(elapsedSec * 4 + i) * 0.28;
      }
    } else {
      // Sentinel rotating energy pylons & core pulse
      a.limbs.forEach((p, idx) => {
        p.rotation.y = elapsedSec * (a.state === 'chase' ? 2.6 : 1.0) + idx * 0.5;
      });
      a.coreMesh.rotation.y += dt * 2.2;
      a.coreMesh.rotation.x += dt * 1.4;
    }

    // Attack cooldown
    if (a.attackCooldown > 0) {
      a.attackCooldown -= dt;
    }
    if (a.state === 'attack' && a.attackCooldown <= 0) {
      a.attackCooldown = a.species === 'sentinel' ? 1.35 : 1.05;
      soundEngine.playAlienSound('attack');
      onDamagePlayer(a.species === 'sentinel' ? 18 : 11, a.species);
    }

    // Hit flash feedback
    if (a.hitFlash > 0) {
      a.hitFlash -= dt;
      a.crestMat.emissive.setHex(0xffffff);
      a.crestMat.emissiveIntensity = 3.2;
    } else {
      a.crestMat.emissive.setHex(a.species === 'sentinel' ? 0x06b6d4 : a.state === 'chase' || a.state === 'attack' ? 0xef4444 : 0xea580c);
      a.crestMat.emissiveIntensity = a.state === 'chase' || a.state === 'attack' ? 1.8 : 0.9;
    }

    if (a.hp <= 0) {
      a.dead = true;
      a.respawnTimer = 75;
      a.group.visible = false;
      soundEngine.playAlienSound('death');
      onAlienKilled(a);
    } else if (dist < 140) {
      pings.push({
        id: a.id,
        x: a.x,
        z: a.z,
        species: a.species,
        state: a.state,
      });
    }
  }

  return pings;
}
