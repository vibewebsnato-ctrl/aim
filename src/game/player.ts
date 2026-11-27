import * as THREE from 'three';
import { AABBCollider } from './buildings';
import { groundHeightAt, WORLD_HALF_SIZE } from './terrain';
import { ProceduralTextureSet } from './textures';

export interface PlayerRig {
  group: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  weaponMesh: THREE.Mesh;
  shieldMesh: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  vy: number;
  yaw: number;
  pitch: number;
  grounded: boolean;
  walkCycle: number;
  stepTimer: number;
}

export function createPlayerRig(scene: THREE.Scene, textures: ProceduralTextureSet): PlayerRig {
  const group = new THREE.Group();

  const jacketMat = new THREE.MeshStandardMaterial({ color: 0x78563c, roughness: 0.8 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.85 });
  const packMat = new THREE.MeshStandardMaterial({ color: 0x3f3f46, roughness: 0.7 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xd6a57c, roughness: 0.65 });
  const visorMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.15,
    metalness: 0.85,
  });

  // Contact shadow
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.1, 1.1),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      depthWrite: false,
      opacity: 0.5,
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  group.add(shadow);

  // Legs
  const legGeo = new THREE.BoxGeometry(0.18, 0.78, 0.2);
  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.14, 0.82, 0);
  const llMesh = new THREE.Mesh(legGeo, pantsMat);
  llMesh.position.y = -0.39;
  llMesh.castShadow = true;
  leftLeg.add(llMesh);
  group.add(leftLeg);

  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.14, 0.82, 0);
  const rlMesh = new THREE.Mesh(legGeo, pantsMat);
  rlMesh.position.y = -0.39;
  rlMesh.castShadow = true;
  rightLeg.add(rlMesh);
  group.add(rightLeg);

  // Torso + Backpack
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.68, 0.28), jacketMat);
  torso.position.set(0, 1.18, 0);
  torso.castShadow = true;
  group.add(torso);

  const backpack = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.5, 0.2), packMat);
  backpack.position.set(0, 1.2, -0.22);
  backpack.castShadow = true;
  group.add(backpack);

  // Head + Desert goggles/visor
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.32, 0.3), skinMat);
  head.position.set(0, 1.72, 0);
  head.castShadow = true;
  group.add(head);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.1, 0.08), visorMat);
  visor.position.set(0, 1.74, 0.14);
  group.add(visor);

  // Arms + Weapon
  const armGeo = new THREE.BoxGeometry(0.15, 0.62, 0.16);
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.35, 1.46, 0);
  const laMesh = new THREE.Mesh(armGeo, jacketMat);
  laMesh.position.y = -0.26;
  laMesh.castShadow = true;
  leftArm.add(laMesh);
  group.add(leftArm);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.35, 1.46, 0);
  const raMesh = new THREE.Mesh(armGeo, jacketMat);
  raMesh.position.y = -0.26;
  raMesh.castShadow = true;
  rightArm.add(raMesh);

  const weaponMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.08, 0.14, 0.48),
    new THREE.MeshStandardMaterial({ color: 0x27272a, roughness: 0.35, metalness: 0.75 })
  );
  weaponMesh.position.set(0, -0.52, 0.22);
  rightArm.add(weaponMesh);
  group.add(rightArm);

  // Portable Deflector Shield sphere
  const shieldMesh = new THREE.Mesh(
    new THREE.SphereGeometry(1.25, 20, 14),
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.22,
      wireframe: true,
    })
  );
  shieldMesh.position.y = 1.1;
  shieldMesh.visible = false;
  group.add(shieldMesh);

  const startX = -3.0;
  const startZ = -4.0;
  const startY = groundHeightAt(startX, startZ);
  group.position.set(startX, startY, startZ);
  scene.add(group);

  return {
    group,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    weaponMesh,
    shieldMesh,
    x: startX,
    y: startY,
    z: startZ,
    vy: 0,
    yaw: Math.PI, // Facing north-west toward Red Rock Gas Station & Starter Truck
    pitch: 0,
    grounded: true,
    walkCycle: 0,
    stepTimer: 0,
  };
}

export function updatePlayerMovement(
  player: PlayerRig,
  dt: number,
  moveForward: number,
  moveRight: number,
  sprinting: boolean,
  jumpPressed: boolean,
  colliders: AABBCollider[]
): { speed: number; moved: boolean } {
  const baseSpeed = sprinting ? 9.4 : 5.6;

  // Forward direction in XZ from yaw
  const fwdX = -Math.sin(player.yaw);
  const fwdZ = -Math.cos(player.yaw);
  const rightX = Math.cos(player.yaw);
  const rightZ = -Math.sin(player.yaw);

  let wishX = fwdX * moveForward + rightX * moveRight;
  let wishZ = fwdZ * moveForward + rightZ * moveRight;
  const len = Math.hypot(wishX, wishZ);
  if (len > 0.001) {
    wishX /= len;
    wishZ /= len;
  }

  const speed = len > 0.001 ? baseSpeed : 0;

  // Axis-separated AABB collision for smooth wall sliding
  const radius = 0.42;
  const tryX = THREE.MathUtils.clamp(player.x + wishX * speed * dt, -WORLD_HALF_SIZE + 22, WORLD_HALF_SIZE - 22);
  let blockedX = false;
  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    if (
      player.y < c.maxY - 0.3 &&
      tryX + radius > c.minX &&
      tryX - radius < c.maxX &&
      player.z + radius > c.minZ &&
      player.z - radius < c.maxZ
    ) {
      blockedX = true;
      break;
    }
  }
  if (!blockedX) player.x = tryX;

  const tryZ = THREE.MathUtils.clamp(player.z + wishZ * speed * dt, -WORLD_HALF_SIZE + 22, WORLD_HALF_SIZE - 22);
  let blockedZ = false;
  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    if (
      player.y < c.maxY - 0.3 &&
      player.x + radius > c.minX &&
      player.x - radius < c.maxX &&
      tryZ + radius > c.minZ &&
      tryZ - radius < c.maxZ
    ) {
      blockedZ = true;
      break;
    }
  }
  if (!blockedZ) player.z = tryZ;

  // Vertical jump & gravity
  const groundY = groundHeightAt(player.x, player.z, player.y);
  if (jumpPressed && player.grounded) {
    player.vy = 7.4;
    player.grounded = false;
  }

  player.vy -= 20.5 * dt;
  player.y += player.vy * dt;

  if (player.y <= groundY) {
    player.y = groundY;
    player.vy = 0;
    player.grounded = true;
  }

  player.group.position.set(player.x, player.y, player.z);
  player.group.rotation.y = player.yaw + Math.PI;

  // Procedural limb animation
  if (speed > 0.1 && player.grounded) {
    player.walkCycle += dt * (sprinting ? 14 : 9);
    const swing = Math.sin(player.walkCycle) * (sprinting ? 0.68 : 0.44);
    player.leftLeg.rotation.x = swing;
    player.rightLeg.rotation.x = -swing;
    player.leftArm.rotation.x = -swing * 0.7;
    player.rightArm.rotation.x = -0.35 + swing * 0.25;
  } else {
    player.leftLeg.rotation.x = THREE.MathUtils.damp(player.leftLeg.rotation.x, 0, 12, dt);
    player.rightLeg.rotation.x = THREE.MathUtils.damp(player.rightLeg.rotation.x, 0, 12, dt);
    player.leftArm.rotation.x = THREE.MathUtils.damp(player.leftArm.rotation.x, 0, 12, dt);
    player.rightArm.rotation.x = THREE.MathUtils.damp(player.rightArm.rotation.x, -0.35, 12, dt);
  }

  return { speed, moved: len > 0.001 };
}
