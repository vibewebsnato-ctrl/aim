import * as THREE from 'three';
import { PickableObjectData, WorldPropKind } from '../types/game';
import { buildRealisticWheel, buildStandaloneCarPartVisual, createCarPartMaterials } from './carParts';
import { ProceduralTextureSet } from './textures';

/**
 * Builds realistic, multi-part PBR 3D models (bottom-center pivot y = 0)
 * for every survival, repair, vehicle-upgrade, and collectible world object.
 */
export function buildRealisticWorldProp(
  kind: WorldPropKind,
  textures: ProceduralTextureSet
): THREE.Group {
  const g = new THREE.Group();
  const mats = createCarPartMaterials('#b45309', textures, false);

  if (kind === 'fuel_jerrycan') {
    const redSteel = new THREE.MeshPhysicalMaterial({
      color: 0xb91c1c,
      roughness: 0.36,
      metalness: 0.48,
      clearcoat: 0.4,
    });
    const brass = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.28, metalness: 0.85 });

    const body = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.48, 0.22), redSteel);
    body.position.y = 0.25;
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    // Base skid flange
    const baseRim = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.03, 0.24), mats.trimMat);
    baseRim.position.y = 0.015;
    g.add(baseRim);

    // Side stamped X-ribs
    [-0.114, 0.114].forEach((sz) => {
      for (const ang of [0.65, -0.65]) {
        const rib = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.025, 0.014), redSteel);
        rib.position.set(0, 0.25, sz);
        rib.rotation.z = ang;
        g.add(rib);
      }
    });

    // Triple top handle bars
    [-0.05, 0.05].forEach((hz) => {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.032, 0.028), redSteel);
      bar.position.set(-0.04, 0.52, hz);
      bar.castShadow = true;
      g.add(bar);
    });
    [-0.14, 0.06].forEach((hx) => {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.06, 0.13), redSteel);
      post.position.set(hx, 0.5, 0);
      g.add(post);
    });

    // Threaded brass cap & angled pour spout
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.042, 0.04, 12), mats.trimMat);
    collar.position.set(0.11, 0.505, 0);
    g.add(collar);

    const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.032, 0.16, 10), brass);
    spout.position.set(0.16, 0.57, 0);
    spout.rotation.z = -0.52;
    spout.castShadow = true;
    g.add(spout);
    return g;
  }

  if (kind === 'water_bottle') {
    const jugMat = new THREE.MeshPhysicalMaterial({
      color: 0x0284c7,
      roughness: 0.18,
      metalness: 0.05,
      clearcoat: 0.9,
      transparent: true,
      opacity: 0.86,
    });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.42, 0.24), jugMat);
    body.position.y = 0.22;
    body.castShadow = true;
    g.add(body);

    const base = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.04, 0.26), mats.trimMat);
    base.position.y = 0.02;
    g.add(base);

    // Molded grip ribs
    for (let i = 0; i < 3; i++) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.02, 0.255), mats.trimMat);
      rib.position.y = 0.12 + i * 0.1;
      g.add(rib);
    }

    // Top handle & stainless cap
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.04, 0.05), mats.trimMat);
    handle.position.set(-0.06, 0.46, 0);
    g.add(handle);

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.048, 0.05, 12), mats.chromeMat);
    neck.position.set(0.09, 0.45, 0);
    g.add(neck);
    return g;
  }

  if (kind === 'ration_pack') {
    const oliveMat = new THREE.MeshStandardMaterial({ color: 0x4d5d43, roughness: 0.58, metalness: 0.18 });
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.22, 0.34), oliveMat);
    box.position.y = 0.12;
    box.castShadow = true;
    g.add(box);

    const lid = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.05, 0.36), oliveMat);
    lid.position.y = 0.245;
    lid.castShadow = true;
    g.add(lid);

    // Stencil band & latches
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.49, 0.035, 0.14), mats.accentMat);
    band.position.y = 0.14;
    g.add(band);

    [-0.14, 0.14].forEach((lx) => {
      const latch = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.08, 0.03), mats.chromeMat);
      latch.position.set(lx, 0.2, 0.18);
      g.add(latch);
    });

    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.03, 0.04), mats.trimMat);
    handle.position.set(0, 0.285, 0);
    g.add(handle);
    return g;
  }

  if (kind === 'med_injector') {
    const whiteCase = new THREE.MeshPhysicalMaterial({
      color: 0xf5f5f4,
      roughness: 0.24,
      metalness: 0.1,
      clearcoat: 0.7,
    });
    const redCross = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0x991b1b,
      emissiveIntensity: 0.45,
      roughness: 0.3,
    });

    const base = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.18, 0.34), whiteCase);
    base.position.y = 0.1;
    base.castShadow = true;
    g.add(base);

    const lid = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.05, 0.32), whiteCase);
    lid.position.y = 0.21;
    g.add(lid);

    // Corner rubber bumpers
    [-0.22, 0.22].forEach((cx) => {
      [-0.16, 0.16].forEach((cz) => {
        const corner = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.2, 0.05), mats.trimMat);
        corner.position.set(cx, 0.105, cz);
        g.add(corner);
      });
    });

    // Raised 3D cross
    const c1 = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.024, 0.055), redCross);
    c1.position.y = 0.245;
    g.add(c1);
    const c2 = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.024, 0.18), redCross);
    c2.position.y = 0.245;
    g.add(c2);

    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.04, 0.045), mats.trimMat);
    handle.position.set(0, 0.11, 0.19);
    g.add(handle);
    return g;
  }

  if (kind === 'repair_kit') {
    const toolboxRed = new THREE.MeshPhysicalMaterial({
      color: 0x991b1b,
      roughness: 0.32,
      metalness: 0.55,
      clearcoat: 0.5,
    });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.24, 0.28), toolboxRed);
    body.position.y = 0.12;
    body.castShadow = true;
    g.add(body);

    const lid = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.07, 0.29), toolboxRed);
    lid.position.y = 0.27;
    lid.castShadow = true;
    g.add(lid);

    // Chrome top carry bar & side clasps
    const handleBar = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.34, 8), mats.chromeMat);
    handleBar.rotation.z = Math.PI / 2;
    handleBar.position.y = 0.35;
    g.add(handleBar);

    [-0.14, 0.14].forEach((hx) => {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.06, 0.04), mats.chromeMat);
      post.position.set(hx, 0.32, 0);
      g.add(post);
      const clasp = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.07, 0.025), mats.chromeMat);
      clasp.position.set(hx, 0.23, 0.15);
      g.add(clasp);
    });

    // Protruding wrench on top
    const wrench = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.02, 0.045), mats.engineMetalMat);
    wrench.position.set(0.06, 0.315, 0.06);
    wrench.rotation.y = 0.22;
    g.add(wrench);
    return g;
  }

  if (kind === 'energy_cell') {
    const plasmaMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 1.5,
      roughness: 0.18,
      metalness: 0.4,
    });
    const copperMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.26, metalness: 0.88 });

    const rack = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.08, 0.26), mats.trimMat);
    rack.position.y = 0.04;
    rack.castShadow = true;
    g.add(rack);

    [-0.1, 0.1].forEach((cx) => {
      const core = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.32, 14), plasmaMat);
      core.position.set(cx, 0.24, 0);
      core.castShadow = true;
      g.add(core);

      const capTop = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.078, 0.055, 14), copperMat);
      capTop.position.set(cx, 0.4, 0);
      g.add(capTop);

      const capBot = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.078, 0.055, 14), mats.engineMetalMat);
      capBot.position.set(cx, 0.09, 0);
      g.add(capBot);
    });

    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.04, 0.12), mats.trimMat);
    bridge.position.y = 0.44;
    g.add(bridge);
    return g;
  }

  if (kind === 'scrap_metal') {
    const plate1 = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.055, 0.38), mats.engineMetalMat);
    plate1.position.y = 0.03;
    plate1.castShadow = true;
    g.add(plate1);

    const plate2 = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.05, 0.32), mats.chromeMat);
    plate2.position.set(0.03, 0.082, -0.02);
    plate2.rotation.y = 0.18;
    plate2.castShadow = true;
    g.add(plate2);

    // Steel cogwheel on top
    const gear = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.055, 12), mats.trimMat);
    gear.position.set(-0.04, 0.135, 0.02);
    gear.castShadow = true;
    g.add(gear);

    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.13, 0.4), mats.accentMat);
    strap.position.set(0.08, 0.065, 0);
    g.add(strap);
    return g;
  }

  if (kind === 'turbo_intake') {
    const plenum = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.18, 0.46), mats.engineMetalMat);
    plenum.position.y = 0.12;
    plenum.castShadow = true;
    g.add(plenum);

    [-0.22, 0.22].forEach((tx) => {
      const snail = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.052, 10, 16), mats.chromeMat);
      snail.position.set(tx, 0.22, 0.1);
      snail.castShadow = true;
      g.add(snail);

      const coupler = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.1, 10), mats.brakeMat);
      coupler.rotation.z = Math.PI / 2;
      coupler.position.set(tx * 0.65, 0.18, 0.1);
      g.add(coupler);
    });

    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.44, 10), mats.accentMat);
    pipe.rotation.x = Math.PI / 2;
    pipe.position.set(0, 0.28, 0);
    g.add(pipe);
    return g;
  }

  if (kind === 'exo_plating') {
    const ceramicMat = new THREE.MeshPhysicalMaterial({
      color: 0x334155,
      roughness: 0.28,
      metalness: 0.72,
      clearcoat: 0.5,
    });
    const backing = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.07, 0.48), mats.trimMat);
    backing.position.y = 0.04;
    backing.castShadow = true;
    g.add(backing);

    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.06, 0.4), ceramicMat);
    plate.position.y = 0.1;
    plate.castShadow = true;
    g.add(plate);

    // 4 titanium bolt bosses
    [-0.22, 0.22].forEach((bx) => {
      [-0.14, 0.14].forEach((bz) => {
        const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.03, 6), mats.chromeMat);
        bolt.position.set(bx, 0.135, bz);
        g.add(bolt);
      });
    });
    return g;
  }

  if (kind === 'dune_paddles') {
    const w1 = buildRealisticWheel(0.36, 0.24, 'armored', mats);
    w1.rotation.z = Math.PI / 2;
    w1.position.y = 0.12;
    g.add(w1);

    const w2 = buildRealisticWheel(0.36, 0.24, 'sport', mats);
    w2.rotation.z = Math.PI / 2;
    w2.position.set(0.04, 0.36, 0.02);
    w2.rotation.y = 0.35;
    g.add(w2);
    return g;
  }

  if (kind === 'arc_capacitor') {
    const crystalMat = new THREE.MeshPhysicalMaterial({
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 1.8,
      roughness: 0.1,
      metalness: 0.2,
      clearcoat: 1.0,
    });
    const brass = new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.24, metalness: 0.9 });

    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.1, 6), mats.trimMat);
    base.position.y = 0.05;
    base.castShadow = true;
    g.add(base);

    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.025, 8, 20), brass);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.28;
    g.add(ring);

    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const prong = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.32, 0.05), brass);
      prong.position.set(Math.cos(a) * 0.19, 0.22, Math.sin(a) * 0.19);
      g.add(prong);
    }

    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), crystalMat);
    core.position.y = 0.3;
    g.add(core);
    return g;
  }

  if (kind === 'pulse_rifle') {
    const caseBase = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.14, 0.38), mats.trimMat);
    caseBase.position.y = 0.07;
    caseBase.castShadow = true;
    g.add(caseBase);

    const foam = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.04, 0.31), new THREE.MeshStandardMaterial({ color: 0x292524, roughness: 0.95 }));
    foam.position.y = 0.14;
    g.add(foam);

    // Sculpted rifle receiver, barrel, optic & amber rail
    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.08, 0.08), mats.engineMetalMat);
    receiver.position.set(-0.08, 0.19, 0);
    g.add(receiver);

    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.028, 0.38, 10), mats.chromeMat);
    barrel.rotation.z = Math.PI / 2;
    barrel.position.set(0.26, 0.2, 0);
    g.add(barrel);

    const rail = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.03, 0.04),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 1.3 })
    );
    rail.position.set(0.02, 0.24, 0);
    g.add(rail);
    return g;
  }

  // Default: 'supply_crate' (reinforced wooden/composite expedition crate)
  const crateMat = new THREE.MeshStandardMaterial({
    color: 0x7c5c3e,
    map: textures.woodAlbedo,
    roughness: 0.78,
    metalness: 0.08,
  });
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.42, 0.48), crateMat);
  box.position.y = 0.22;
  box.castShadow = true;
  box.receiveShadow = true;
  g.add(box);

  // Dark steel corner frame bands
  [-0.27, 0.27].forEach((bx) => {
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.44, 0.5), mats.trimMat);
    band.position.set(bx, 0.22, 0);
    g.add(band);
  });

  const lid = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.06, 0.51), crateMat);
  lid.position.y = 0.44;
  lid.castShadow = true;
  g.add(lid);

  const clasp = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.1, 0.04), mats.accentMat);
  clasp.position.set(0, 0.4, 0.255);
  g.add(clasp);

  return g;
}

/**
 * Builds the 3D visual for ANY pickable world object (Car Part or Survival Prop),
 * grounded at y = 0 with optional floor base pad disabled when held or in pickup basket.
 */
export function buildPickableVisual(
  data: PickableObjectData,
  textures: ProceduralTextureSet,
  includeBasePad = true
): THREE.Group {
  if (data.kind === 'car_part') {
    const grp = buildStandaloneCarPartVisual(
      data.slot,
      data.variant,
      textures,
      data.paintHex ?? '#b45309'
    );
    if (!includeBasePad) {
      grp.traverse((o) => {
        if ((o as THREE.Mesh).isMesh && o.userData.isBasePad) {
          o.visible = false;
        }
      });
    }
    return grp;
  }

  return buildRealisticWorldProp(data.propKind, textures);
}
