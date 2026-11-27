import * as THREE from 'three';
import { CarPartSlot, CarPartVariant } from '../types/game';
import { ProceduralTextureSet } from './textures';

export interface CarPartMaterialSet {
  bodyMat: THREE.MeshPhysicalMaterial;
  trimMat: THREE.MeshStandardMaterial;
  chromeMat: THREE.MeshStandardMaterial;
  glassMat: THREE.MeshPhysicalMaterial;
  leatherMat: THREE.MeshStandardMaterial;
  engineMetalMat: THREE.MeshStandardMaterial;
  accentMat: THREE.MeshStandardMaterial;
  tireMat: THREE.MeshStandardMaterial;
  brakeMat: THREE.MeshStandardMaterial;
}

export function createCarPartMaterials(
  paintHex: string,
  textures?: ProceduralTextureSet,
  isLowPoly = false
): CarPartMaterialSet {
  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(paintHex),
    roughness: isLowPoly ? 0.55 : 0.28,
    metalness: 0.42,
    clearcoat: isLowPoly ? 0.0 : 0.88,
    clearcoatRoughness: 0.14,
    flatShading: isLowPoly,
  });

  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x1c1917,
    roughness: 0.7,
    metalness: 0.45,
    map: textures?.carbonMeshAlbedo ?? null,
    flatShading: isLowPoly,
  });

  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xe5e7eb,
    roughness: 0.18,
    metalness: 0.92,
    flatShading: isLowPoly,
  });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x94a3b8,
    roughness: 0.08,
    metalness: 0.1,
    transparent: true,
    opacity: 0.48,
    clearcoat: 1.0,
    depthWrite: false,
  });

  const leatherMat = new THREE.MeshStandardMaterial({
    color: 0x3a322d,
    map: textures?.leatherAlbedo ?? null,
    roughness: 0.68,
    metalness: 0.06,
    flatShading: isLowPoly,
  });

  const engineMetalMat = new THREE.MeshStandardMaterial({
    color: 0x9ca3af,
    roughness: 0.34,
    metalness: 0.82,
    flatShading: isLowPoly,
  });

  const accentMat = new THREE.MeshStandardMaterial({
    color: 0xd97706,
    roughness: 0.32,
    metalness: 0.58,
    flatShading: isLowPoly,
  });

  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x18181b,
    roughness: 0.88,
    metalness: 0.05,
    bumpMap: textures?.tireTreadBump ?? null,
    bumpScale: isLowPoly ? 0.01 : 0.045,
    flatShading: isLowPoly,
  });

  const brakeMat = new THREE.MeshStandardMaterial({
    color: 0xb91c1c,
    roughness: 0.35,
    metalness: 0.65,
    flatShading: isLowPoly,
  });

  return {
    bodyMat,
    trimMat,
    chromeMat,
    glassMat,
    leatherMat,
    engineMetalMat,
    accentMat,
    tireMat,
    brakeMat,
  };
}

/**
 * Realistic sculpted Car Door pivoted at its front A-pillar hinge (z = 0, extending toward -z).
 */
export function buildRealisticDoor(
  side: 'left' | 'right',
  variant: Exclude<CarPartVariant, 'none'>,
  mats: CarPartMaterialSet,
  length = 1.08,
  height = 0.64
): THREE.Group {
  const g = new THREE.Group();
  const s = side === 'left' ? 1 : -1; // +X is left side in vehicle local space when +Z is forward

  // Lower sculpted outer skin
  const lowerPanel = new THREE.Mesh(new THREE.BoxGeometry(0.09, height, length), mats.bodyMat);
  lowerPanel.position.set(0, height * 0.5, -length * 0.5);
  lowerPanel.castShadow = true;
  lowerPanel.receiveShadow = true;
  g.add(lowerPanel);

  // Lower rocker rub-strip
  const rubStrip = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.08, length * 0.94), mats.trimMat);
  rubStrip.position.set(s * 0.01, 0.14, -length * 0.5);
  g.add(rubStrip);

  // Interior door trim card & armrest
  const innerCard = new THREE.Mesh(new THREE.BoxGeometry(0.05, height * 0.82, length * 0.88), mats.leatherMat);
  innerCard.position.set(-s * 0.04, height * 0.5, -length * 0.5);
  g.add(innerCard);

  const armrest = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, length * 0.42), mats.trimMat);
  armrest.position.set(-s * 0.07, height * 0.52, -length * 0.48);
  g.add(armrest);

  // Exterior chrome door handle near rear edge
  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.045, 0.16), mats.chromeMat);
  handle.position.set(s * 0.055, height * 0.78, -length * 0.82);
  g.add(handle);

  // Upper window frame (front A-pillar slope, rear B-pillar, roof header)
  const winH = 0.44;
  const frontPillar = new THREE.Mesh(new THREE.BoxGeometry(0.06, winH + 0.06, 0.07), mats.trimMat);
  frontPillar.position.set(0, height + winH * 0.48, -0.11);
  frontPillar.rotation.x = -0.26;
  g.add(frontPillar);

  const rearPillar = new THREE.Mesh(new THREE.BoxGeometry(0.06, winH, 0.075), mats.trimMat);
  rearPillar.position.set(0, height + winH * 0.5, -length + 0.04);
  g.add(rearPillar);

  const topRail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.055, length - 0.14), mats.trimMat);
  topRail.position.set(0, height + winH, -length * 0.54);
  g.add(topRail);

  // Tinted window glass
  const glass = new THREE.Mesh(new THREE.BoxGeometry(0.022, winH * 0.86, length - 0.24), mats.glassMat);
  glass.position.set(0, height + winH * 0.48, -length * 0.54);
  g.add(glass);

  // Side-view wing mirror
  const mirrorStalk = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.05, 0.06), mats.trimMat);
  mirrorStalk.position.set(s * 0.08, height + 0.04, -0.16);
  g.add(mirrorStalk);

  const mirrorPod = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.08), mats.bodyMat);
  mirrorPod.position.set(s * 0.17, height + 0.07, -0.18);
  mirrorPod.castShadow = true;
  g.add(mirrorPod);

  const mirrorFace = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 0.09), mats.chromeMat);
  mirrorFace.position.set(s * 0.17, height + 0.07, -0.222);
  mirrorFace.rotation.y = Math.PI;
  g.add(mirrorFace);

  if (variant === 'sport') {
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.102, 0.07, length * 0.92), mats.accentMat);
    stripe.position.set(s * 0.008, height * 0.56, -length * 0.5);
    g.add(stripe);
  } else if (variant === 'armored') {
    const armorPlate = new THREE.Mesh(new THREE.BoxGeometry(0.06, height * 0.72, length * 0.84), mats.trimMat);
    armorPlate.position.set(s * 0.065, height * 0.48, -length * 0.5);
    armorPlate.castShadow = true;
    g.add(armorPlate);

    // Armored window louver bars
    for (let i = 0; i < 3; i++) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.028, length - 0.24), mats.chromeMat);
      bar.position.set(s * 0.035, height + 0.12 + i * 0.12, -length * 0.54);
      g.add(bar);
    }
  }

  return g;
}

/**
 * Realistic sculpted Car Bonnet / Hood pivoted at rear cowl hinge (z = 0, extending forward +z).
 */
export function buildRealisticBonnet(
  variant: Exclude<CarPartVariant, 'none'>,
  mats: CarPartMaterialSet,
  width = 1.78,
  length = 1.28
): THREE.Group {
  const g = new THREE.Group();

  // Contoured side-profile extruded across bonnet width for authentic automotive slope
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(length, -0.09);
  shape.lineTo(length + 0.06, -0.16);
  shape.lineTo(length - 0.04, -0.18);
  shape.lineTo(0, -0.06);
  shape.closePath();

  const extrudeGeo = new THREE.ExtrudeGeometry(shape, {
    depth: width,
    bevelEnabled: true,
    bevelThickness: 0.035,
    bevelSize: 0.03,
    bevelSegments: 2,
  });
  // Rotate so X = width, Z = forward length, Y = vertical slope
  extrudeGeo.rotateY(-Math.PI / 2);
  extrudeGeo.translate(width / 2, 0.05, 0);

  const shell = new THREE.Mesh(extrudeGeo, mats.bodyMat);
  shell.castShadow = true;
  shell.receiveShadow = true;
  g.add(shell);

  // Center power bulge crest
  const bulge = new THREE.Mesh(new THREE.BoxGeometry(width * 0.44, 0.06, length * 0.78), mats.bodyMat);
  bulge.position.set(0, 0.045, length * 0.46);
  bulge.rotation.x = 0.065;
  bulge.castShadow = true;
  g.add(bulge);

  // Underside cross-brace ribs
  const underRib = new THREE.Mesh(new THREE.BoxGeometry(width * 0.86, 0.04, length * 0.75), mats.trimMat);
  underRib.position.set(0, -0.06, length * 0.48);
  underRib.rotation.x = 0.065;
  g.add(underRib);

  // Chrome hood pins near leading edge
  [-width * 0.34, width * 0.34].forEach((px) => {
    const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.04, 8), mats.chromeMat);
    pin.position.set(px, -0.02, length * 0.88);
    g.add(pin);
  });

  if (variant === 'sport') {
    // Twin carbon heat-extractor louvers + center racing stripe
    [-0.36, 0.36].forEach((vx) => {
      const vent = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.045, 0.42), mats.trimMat);
      vent.position.set(vx, 0.035, length * 0.56);
      vent.rotation.x = 0.07;
      g.add(vent);
    });
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.02, length * 0.92), mats.accentMat);
    stripe.position.set(0, 0.07, length * 0.48);
    stripe.rotation.x = 0.065;
    g.add(stripe);
  } else if (variant === 'armored') {
    // Supercharger intake blower + twin chrome air butterflies + armored edge plates
    const blower = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.2, 0.62), mats.chromeMat);
    blower.position.set(0, 0.14, length * 0.45);
    blower.castShadow = true;
    g.add(blower);

    [-0.12, 0.12].forEach((bx) => {
      const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.12, 10), mats.accentMat);
      cone.rotation.x = Math.PI / 2;
      cone.position.set(bx, 0.18, length * 0.77);
      g.add(cone);
    });

    const armorPlate = new THREE.Mesh(new THREE.BoxGeometry(width * 0.94, 0.045, 0.22), mats.trimMat);
    armorPlate.position.set(0, -0.04, length * 0.9);
    g.add(armorPlate);
  }

  return g;
}

/**
 * Realistic ergonomic automotive Seat (bucket bolsters, stitched upholstery, chrome headrest stalks).
 */
export function buildRealisticSeat(
  variant: Exclude<CarPartVariant, 'none'>,
  mats: CarPartMaterialSet
): THREE.Group {
  const g = new THREE.Group();

  // Steel floor slide rails
  [-0.18, 0.18].forEach((rx) => {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.52), mats.trimMat);
    rail.position.set(rx, 0.025, 0);
    g.add(rail);
  });

  // Base seat cushion + side thigh bolsters
  const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.13, 0.48), mats.leatherMat);
  cushion.position.set(0, 0.12, 0.03);
  cushion.castShadow = true;
  g.add(cushion);

  [-0.22, 0.22].forEach((bx) => {
    const bolster = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.17, 0.46), variant === 'sport' ? mats.accentMat : mats.leatherMat);
    bolster.position.set(bx, 0.14, 0.03);
    g.add(bolster);
  });

  // Reclined backrest assembly
  const backPivot = new THREE.Group();
  backPivot.position.set(0, 0.16, -0.18);
  backPivot.rotation.x = -0.18;

  const backrest = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.62, 0.12), mats.leatherMat);
  backrest.position.set(0, 0.31, 0);
  backrest.castShadow = true;
  backPivot.add(backrest);

  [-0.22, 0.22].forEach((bx) => {
    const wing = new THREE.Mesh(
      new THREE.BoxGeometry(0.09, 0.56, 0.16),
      variant === 'sport' ? mats.accentMat : mats.leatherMat
    );
    wing.position.set(bx, 0.3, 0.03);
    backPivot.add(wing);
  });

  // Chrome headrest posts + padded headrest
  [-0.08, 0.08].forEach((px) => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.14, 6), mats.chromeMat);
    post.position.set(px, 0.65, 0);
    backPivot.add(post);
  });

  const headrest = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.18, 0.11), mats.leatherMat);
  headrest.position.set(0, 0.74, 0.02);
  headrest.castShadow = true;
  backPivot.add(headrest);

  if (variant === 'sport') {
    const harnessBar = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.06, 0.14), mats.chromeMat);
    harnessBar.position.set(0, 0.5, 0);
    backPivot.add(harnessBar);
  } else if (variant === 'armored') {
    const rearArmor = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.64, 0.04), mats.trimMat);
    rearArmor.position.set(0, 0.32, -0.075);
    backPivot.add(rearArmor);
  }

  g.add(backPivot);
  return g;
}

/**
 * Realistic V8 / Twin-Turbo Engine Block visible inside the engine bay when bonnet is open or removed.
 */
export function buildRealisticEngine(
  variant: Exclude<CarPartVariant, 'none'>,
  mats: CarPartMaterialSet
): THREE.Group {
  const g = new THREE.Group();

  // Aluminum crankcase block
  const block = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.34, 0.64), mats.engineMetalMat);
  block.position.set(0, 0.2, 0);
  block.castShadow = true;
  g.add(block);

  // V-shaped cylinder banks + valve covers
  [-1, 1].forEach((side) => {
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.16, 0.58), mats.engineMetalMat);
    head.position.set(side * 0.24, 0.36, 0);
    head.rotation.z = -side * 0.48;
    g.add(head);

    const valveCover = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.08, 0.54),
      variant === 'stock' ? mats.trimMat : mats.accentMat
    );
    valveCover.position.set(side * 0.27, 0.43, 0);
    valveCover.rotation.z = -side * 0.48;
    g.add(valveCover);
  });

  // Ribbed intake manifold + serpentine pulleys
  const intake = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.48), mats.chromeMat);
  intake.position.set(0, 0.44, 0);
  g.add(intake);

  const pulleyMain = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.05, 12), mats.trimMat);
  pulleyMain.rotation.x = Math.PI / 2;
  pulleyMain.position.set(0, 0.22, 0.35);
  g.add(pulleyMain);

  const pulleyAlt = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.05, 10), mats.chromeMat);
  pulleyAlt.rotation.x = Math.PI / 2;
  pulleyAlt.position.set(0.16, 0.36, 0.35);
  g.add(pulleyAlt);

  if (variant === 'sport') {
    const airFilter = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.11, 14), mats.accentMat);
    airFilter.position.set(0, 0.56, 0.04);
    g.add(airFilter);
  } else if (variant === 'armored') {
    // Twin turbo snails + cyan plasma boost manifold
    [-0.22, 0.22].forEach((tx) => {
      const snail = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.045, 8, 14), mats.chromeMat);
      snail.position.set(tx, 0.52, 0.24);
      g.add(snail);
    });
    const core = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.12, 0.38),
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0284c7,
        emissiveIntensity: 1.2,
        roughness: 0.2,
        metalness: 0.7,
      })
    );
    core.position.set(0, 0.55, -0.02);
    g.add(core);
  }

  return g;
}

/**
 * Realistic Wheel Assembly: grooved rubber tire, multi-spoke alloy rim, lug hub, brake rotor & caliper.
 */
export function buildRealisticWheel(
  radius: number,
  width: number,
  variant: Exclude<CarPartVariant, 'none'>,
  mats: CarPartMaterialSet
): THREE.Group {
  const g = new THREE.Group();

  const tireR = variant === 'armored' ? radius * 1.12 : variant === 'sport' ? radius * 1.05 : radius;
  const tireW = variant === 'armored' ? width * 1.2 : variant === 'sport' ? width * 1.1 : width;

  // Main tread cylinder
  const tire = new THREE.Mesh(new THREE.CylinderGeometry(tireR, tireR, tireW, 24), mats.tireMat);
  tire.rotation.z = Math.PI / 2;
  tire.castShadow = true;
  g.add(tire);

  // Rounded shoulder bevel rings
  [-tireW * 0.44, tireW * 0.44].forEach((wx) => {
    const bevel = new THREE.Mesh(new THREE.TorusGeometry(tireR * 0.84, tireR * 0.16, 8, 22), mats.tireMat);
    bevel.rotation.y = Math.PI / 2;
    bevel.position.x = wx;
    g.add(bevel);
  });

  // Alloy wheel barrel & 5 spokes
  const rimR = tireR * 0.58;
  const rimMat = variant === 'sport' ? mats.accentMat : mats.chromeMat;
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(rimR, rimR, tireW + 0.015, 16), mats.trimMat);
  barrel.rotation.z = Math.PI / 2;
  g.add(barrel);

  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(tireW + 0.04, rimR * 0.92, rimR * 0.18), rimMat);
    spoke.position.set(0, Math.cos(a) * rimR * 0.46, Math.sin(a) * rimR * 0.46);
    spoke.rotation.x = a;
    g.add(spoke);
  }

  // Center hub + brake rotor & caliper visible inside
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(rimR * 0.28, rimR * 0.28, tireW + 0.055, 12), rimMat);
  hub.rotation.z = Math.PI / 2;
  g.add(hub);

  const rotor = new THREE.Mesh(new THREE.CylinderGeometry(rimR * 0.72, rimR * 0.72, 0.04, 16), mats.engineMetalMat);
  rotor.rotation.z = Math.PI / 2;
  g.add(rotor);

  const caliper = new THREE.Mesh(new THREE.BoxGeometry(0.08, rimR * 0.32, rimR * 0.24), mats.brakeMat);
  caliper.position.set(0, rimR * 0.42, rimR * 0.34);
  g.add(caliper);

  if (variant === 'armored') {
    // Beadlock outer ring + raised desert sand paddles
    const bead = new THREE.Mesh(new THREE.TorusGeometry(rimR * 0.98, 0.032, 6, 18), mats.accentMat);
    bead.rotation.y = Math.PI / 2;
    bead.position.x = tireW * 0.5;
    g.add(bead);
  }

  return g;
}

/**
 * Realistic Front Bumper / Bull-Bar Assembly.
 */
export function buildRealisticBumper(
  width: number,
  variant: Exclude<CarPartVariant, 'none'>,
  mats: CarPartMaterialSet
): THREE.Group {
  const g = new THREE.Group();

  const beam = new THREE.Mesh(new THREE.BoxGeometry(width + 0.1, 0.24, 0.24), mats.trimMat);
  beam.castShadow = true;
  g.add(beam);

  // Skid plate lip
  const skid = new THREE.Mesh(new THREE.BoxGeometry(width * 0.65, 0.06, 0.28), mats.engineMetalMat);
  skid.position.set(0, -0.13, -0.02);
  skid.rotation.x = -0.35;
  g.add(skid);

  // Fog lamps
  [-width * 0.35, width * 0.35].forEach((fx) => {
    const fog = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.06, 10), mats.chromeMat);
    fog.rotation.x = Math.PI / 2;
    fog.position.set(fx, 0, 0.12);
    g.add(fog);
  });

  if (variant === 'sport') {
    const hoop = new THREE.Mesh(new THREE.BoxGeometry(width * 0.58, 0.06, 0.08), mats.chromeMat);
    hoop.position.set(0, 0.32, 0.14);
    g.add(hoop);
    [-width * 0.27, width * 0.27].forEach((ux) => {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.28, 0.08), mats.chromeMat);
      post.position.set(ux, 0.18, 0.13);
      g.add(post);
    });
  } else if (variant === 'armored') {
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(width + 0.24, 0.1, 0.12), mats.chromeMat);
    topBar.position.set(0, 0.42, 0.16);
    topBar.castShadow = true;
    g.add(topBar);
    const midBar = new THREE.Mesh(new THREE.BoxGeometry(width + 0.22, 0.08, 0.1), mats.chromeMat);
    midBar.position.set(0, 0.2, 0.16);
    g.add(midBar);
    [-width * 0.34, width * 0.34].forEach((ux) => {
      const upright = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.56, 0.14), mats.trimMat);
      upright.position.set(ux, 0.18, 0.16);
      upright.castShadow = true;
      g.add(upright);
    });
  }

  return g;
}

/**
 * Builds a grounded, clearly recognizable 3D car part prop for picking up in the open world
 * or holding in the player's hands.
 */
export function buildStandaloneCarPartVisual(
  slot: CarPartSlot,
  variant: Exclude<CarPartVariant, 'none'>,
  textures: ProceduralTextureSet,
  paintHex = '#b45309'
): THREE.Group {
  const container = new THREE.Group();
  const mats = createCarPartMaterials(paintHex, textures, false);

  let partGroup: THREE.Group;
  if (slot === 'door_left') {
    partGroup = buildRealisticDoor('left', variant, mats, 1.05, 0.6);
    partGroup.position.set(0, 0.04, 0.52);
  } else if (slot === 'door_right') {
    partGroup = buildRealisticDoor('right', variant, mats, 1.05, 0.6);
    partGroup.position.set(0, 0.04, 0.52);
  } else if (slot === 'bonnet') {
    partGroup = buildRealisticBonnet(variant, mats, 1.65, 1.2);
    partGroup.position.set(0, 0.22, -0.58);
  } else if (slot === 'seat_driver' || slot === 'seat_passenger') {
    partGroup = buildRealisticSeat(variant, mats);
    partGroup.position.set(0, 0.02, 0);
  } else if (slot === 'engine_block') {
    partGroup = buildRealisticEngine(variant, mats);
    partGroup.position.set(0, 0.04, 0);
  } else if (slot === 'front_bumper') {
    partGroup = buildRealisticBumper(1.85, variant, mats);
    partGroup.position.set(0, 0.22, 0);
  } else {
    partGroup = buildRealisticWheel(0.45, 0.34, variant, mats);
    partGroup.rotation.z = Math.PI / 2;
    partGroup.position.set(0, 0.22, 0);
  }

  // Subtle shop pallet / rubber pad underneath so parts never look buried in sand
  const pad = new THREE.Mesh(
    new THREE.BoxGeometry(1.45, 0.04, 1.45),
    new THREE.MeshStandardMaterial({ color: 0x292524, roughness: 0.9 })
  );
  pad.position.y = 0.02;
  pad.receiveShadow = true;
  pad.userData.isBasePad = true;
  container.add(pad);

  container.add(partGroup);
  return container;
}
