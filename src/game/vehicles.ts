import * as THREE from 'three';
import {
  CarPartSlot,
  CarPartVariant,
  HandBagObject,
  VEHICLE_PAINT_OPTIONS,
  VehiclePartsState,
  VehicleState,
  VehicleUpgradesState,
} from '../types/game';
import { AABBCollider } from './buildings';
import {
  buildRealisticBonnet,
  buildRealisticBumper,
  buildRealisticDoor,
  buildRealisticEngine,
  buildRealisticSeat,
  buildRealisticWheel,
  CarPartMaterialSet,
  createCarPartMaterials,
} from './carParts';
import { groundHeightAt, isOnHighway, WORLD_HALF_SIZE } from './terrain';
import { ProceduralTextureSet } from './textures';

export interface VehicleCargoEntry {
  id: string;
  object: HandBagObject;
  slotIndex: number;
  mesh: THREE.Group;
}

export interface VehicleMountAnchor {
  slot: CarPartSlot;
  localPos: THREE.Vector3;
  boxSize: THREE.Vector3;
}

export interface VehicleInstance {
  state: VehicleState;
  group: THREE.Group;
  mats: CarPartMaterialSet;
  bodyMat: THREE.MeshPhysicalMaterial;
  wheels: THREE.Group[];
  frontSteerPivots: THREE.Group[];
  rearWheelMounts: THREE.Group[];
  headlightSpots: THREE.SpotLight[];
  headlightBulbs: THREE.Mesh[];
  taillightMat: THREE.MeshStandardMaterial;
  // Articulated modular car part pivots & mounts
  bonnetPivot: THREE.Group;
  leftDoorPivot: THREE.Group;
  rightDoorPivot: THREE.Group;
  driverSeatMount: THREE.Group;
  passengerSeatMount: THREE.Group;
  engineBayMount: THREE.Group;
  bumperMount: THREE.Group;
  mountProxies: THREE.Mesh[];
  mountAnchors: VehicleMountAnchor[];
  cargoGroup: THREE.Group;
  cargoProxy: THREE.Mesh;
  cargoSlots: THREE.Vector3[];
  cargoItems: VehicleCargoEntry[];
  cargoCenterLocal: THREE.Vector3;
  cargoBoxSize: THREE.Vector3;
  isPickup: boolean;
  isCoupe: boolean;
  chassisY: number;
  chassisL: number;
  chassisW: number;
  wheelRadius: number;
  wheelWidth: number;
  // Visual upgrade meshes
  bullBarGroup: THREE.Group;
  sideArmorGroup: THREE.Group;
  roofRackGroup: THREE.Group;
  lightBarGroup: THREE.Group;
  turboScoopGroup: THREE.Group;
  defenseRingMesh: THREE.Mesh;
  // Physics & animation internals
  vx: number;
  vz: number;
  steerAngle: number;
  wheelSpin: number;
  baseSpeedMax: number;
  baseAccel: number;
  doorsOpenAmount: number;
  bonnetOpenAmount: number;
}

function clearGroupChildren(group: THREE.Group) {
  while (group.children.length > 0) {
    const child = group.children[0];
    group.remove(child);
    child.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        (obj as THREE.Mesh).geometry?.dispose();
      }
    });
  }
}

export function buildCompositeVehicle(
  spec: {
    id: string;
    name: string;
    type: 'pickup' | 'coupe' | 'buggy';
    x: number;
    z: number;
    rotY: number;
    fuel: number;
    hull: number;
    paintId: string;
    parts?: Partial<VehiclePartsState>;
    upgrades?: Partial<VehicleUpgradesState>;
  },
  textures: ProceduralTextureSet,
  scene?: THREE.Scene,
  isLowPoly = false
): VehicleInstance {
  const group = new THREE.Group();
  const y = scene ? groundHeightAt(spec.x, spec.z) : 0;
  group.position.set(spec.x, y, spec.z);
  group.rotation.y = spec.rotY;

  const paintObj = VEHICLE_PAINT_OPTIONS.find((p) => p.id === spec.paintId) || VEHICLE_PAINT_OPTIONS[0];
  const mats = createCarPartMaterials(paintObj.hex, textures, isLowPoly);
  const { bodyMat, trimMat, chromeMat, glassMat } = mats;

  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfef9c3,
    emissive: 0xfde047,
    emissiveIntensity: 0.0,
    roughness: 0.2,
  });
  const taillightMat = new THREE.MeshStandardMaterial({
    color: 0x991b1b,
    emissive: 0xef4444,
    emissiveIntensity: 0.25,
    roughness: 0.3,
  });

  // Contact shadow grounding plane
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(3.4, 6.2),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      depthWrite: false,
      opacity: 0.65,
    })
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.025;
  group.add(shadowPlane);

  const isPickup = spec.type === 'pickup';
  const isCoupe = spec.type === 'coupe';

  const chassisH = isCoupe ? 0.52 : isPickup ? 0.62 : 0.44;
  const chassisL = isCoupe ? 4.5 : isPickup ? 4.8 : 3.9;
  const chassisW = isCoupe ? 1.96 : isPickup ? 2.06 : 1.92;
  const chassisY = isCoupe ? 0.62 : isPickup ? 0.8 : 0.76;

  // Lower frame rails & floor pan (so interior & engine bay sit cleanly inside real geometry)
  const frameRail = new THREE.Mesh(new THREE.BoxGeometry(chassisW * 0.86, 0.2, chassisL * 0.94), trimMat);
  frameRail.position.set(0, chassisY - 0.18, 0);
  frameRail.castShadow = true;
  frameRail.receiveShadow = true;
  group.add(frameRail);

  // Front fenders (left & right around the openable engine bay!)
  const engineBayZ = chassisL * 0.29;
  const fenderLen = isCoupe ? 1.38 : isPickup ? 1.42 : 1.1;
  [-chassisW * 0.44, chassisW * 0.44].forEach((fx) => {
    const fender = new THREE.Mesh(new THREE.BoxGeometry(0.24, chassisH * 0.82, fenderLen), bodyMat);
    fender.position.set(fx, chassisY + 0.04, engineBayZ);
    fender.castShadow = true;
    fender.receiveShadow = true;
    group.add(fender);

    // Wheel arch flare
    const flare = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 0.82), trimMat);
    flare.position.set(fx * 1.02, chassisY - 0.12, chassisL * 0.33);
    group.add(flare);
  });

  // Engine bay radiator core support + firewall + battery
  const radiator = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.42, 0.1), trimMat);
  radiator.position.set(0, chassisY + 0.04, chassisL * 0.46);
  group.add(radiator);

  const firewall = new THREE.Mesh(new THREE.BoxGeometry(chassisW * 0.88, 0.56, 0.12), trimMat);
  firewall.position.set(0, chassisY + 0.1, chassisL * 0.12);
  group.add(firewall);

  // Cabin floor pan + center transmission tunnel
  const cabFloor = new THREE.Mesh(new THREE.BoxGeometry(chassisW * 0.88, 0.08, 1.55), trimMat);
  cabFloor.position.set(0, chassisY - 0.08, -0.18);
  cabFloor.receiveShadow = true;
  group.add(cabFloor);

  const consoleBox = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.24, 1.25), mats.leatherMat);
  consoleBox.position.set(0, chassisY + 0.05, -0.08);
  group.add(consoleBox);

  // Sculpted Dashboard + Instrument Gauges + Steering Column & Wheel
  const dashZ = isCoupe ? 0.54 : isPickup ? 0.64 : 0.48;
  const dash = new THREE.Mesh(new THREE.BoxGeometry(chassisW * 0.84, 0.28, 0.34), trimMat);
  dash.position.set(0, chassisY + 0.34, dashZ);
  group.add(dash);

  const gaugeCluster = new THREE.Mesh(
    new THREE.BoxGeometry(0.46, 0.12, 0.05),
    new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.45,
    })
  );
  gaugeCluster.position.set(0.42, chassisY + 0.42, dashZ - 0.16);
  group.add(gaugeCluster);

  const steerCol = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.38, 8), chromeMat);
  steerCol.rotation.x = Math.PI / 2 - 0.38;
  steerCol.position.set(0.42, chassisY + 0.36, dashZ - 0.24);
  group.add(steerCol);

  const steerRim = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.025, 8, 18), mats.leatherMat);
  steerRim.position.set(0.42, chassisY + 0.44, dashZ - 0.39);
  steerRim.rotation.x = -0.38;
  group.add(steerRim);

  // Rear quarters / Pickup bed / Coupe trunk
  if (isPickup) {
    // Rear cab wall, roof, A/B pillars + open doorways on left & right!
    const cabRoof = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.1, 1.62), bodyMat);
    cabRoof.position.set(0, chassisY + 1.05, -0.1);
    cabRoof.castShadow = true;
    group.add(cabRoof);

    const rearCabWall = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.96, 0.12), bodyMat);
    rearCabWall.position.set(0, chassisY + 0.56, -0.84);
    rearCabWall.castShadow = true;
    group.add(rearCabWall);

    const rearGlass = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.36, 0.06), glassMat);
    rearGlass.position.set(0, chassisY + 0.78, -0.85);
    group.add(rearGlass);

    // Front A-pillars & windshield
    [-0.88, 0.88].forEach((px) => {
      const aPillar = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.66, 0.1), bodyMat);
      aPillar.position.set(px, chassisY + 0.74, 0.74);
      aPillar.rotation.x = -0.26;
      group.add(aPillar);
    });
    const wind = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.58, 0.06), glassMat);
    wind.position.set(0, chassisY + 0.74, 0.74);
    wind.rotation.x = -0.26;
    group.add(wind);

    // Pickup bed sides + tailgate + floor + tubular Steel Cargo Basket Rails
    const bedFloor = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.14, 1.56), trimMat);
    bedFloor.position.set(0, chassisY + 0.02, -1.62);
    bedFloor.receiveShadow = true;
    group.add(bedFloor);
    [-0.92, 0.92].forEach((bx) => {
      const sideWall = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.56, 1.56), bodyMat);
      sideWall.position.set(bx, chassisY + 0.24, -1.62);
      sideWall.castShadow = true;
      group.add(sideWall);

      // Tubular steel basket side rail above bed wall
      const railTop = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.52, 8), chromeMat);
      railTop.rotation.x = Math.PI / 2;
      railTop.position.set(bx, chassisY + 0.64, -1.62);
      group.add(railTop);
      [-0.96, -1.62, -2.28].forEach((rz) => {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.16, 8), trimMat);
        post.position.set(bx, chassisY + 0.56, rz);
        group.add(post);
      });
    });
    const tailgate = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.56, 0.12), bodyMat);
    tailgate.position.set(0, chassisY + 0.24, -2.34);
    tailgate.castShadow = true;
    group.add(tailgate);
    // Cab guard / front basket bar
    const cabBar = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 1.84, 8), chromeMat);
    cabBar.rotation.z = Math.PI / 2;
    cabBar.position.set(0, chassisY + 0.64, -0.92);
    group.add(cabBar);
  } else if (isCoupe) {
    const cabRoof = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.1, 1.5), bodyMat);
    cabRoof.position.set(0, chassisY + 0.9, -0.22);
    cabRoof.castShadow = true;
    group.add(cabRoof);

    const rearDeck = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.44, 1.25), bodyMat);
    rearDeck.position.set(0, chassisY + 0.12, -1.62);
    rearDeck.castShadow = true;
    group.add(rearDeck);

    [-0.82, 0.82].forEach((px) => {
      const aPillar = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.58, 0.09), bodyMat);
      aPillar.position.set(px, chassisY + 0.64, 0.64);
      aPillar.rotation.x = -0.45;
      group.add(aPillar);

      const cPillar = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.58, 0.16), bodyMat);
      cPillar.position.set(px, chassisY + 0.62, -1.06);
      cPillar.rotation.x = 0.52;
      group.add(cPillar);
    });

    const wind = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.52, 0.06), glassMat);
    wind.position.set(0, chassisY + 0.64, 0.64);
    wind.rotation.x = -0.45;
    group.add(wind);

    const rearGlass = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.48, 0.06), glassMat);
    rearGlass.position.set(0, chassisY + 0.62, -1.06);
    rearGlass.rotation.x = 0.52;
    group.add(rearGlass);
  } else {
    // Sandrunner Buggy tubular rollcage
    const cagePosts = [
      [-0.8, 1.24, 0.65],
      [0.8, 1.24, 0.65],
      [-0.8, 1.24, -0.88],
      [0.8, 1.24, -0.88],
    ];
    cagePosts.forEach(([px, py, pz]) => {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.96, 8), trimMat);
      post.position.set(px, py, pz);
      post.castShadow = true;
      group.add(post);
    });
    const roofPlate = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.08, 1.62), trimMat);
    roofPlate.position.set(0, 1.72, -0.12);
    roofPlate.castShadow = true;
    group.add(roofPlate);

    const rearBody = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.42, 1.05), bodyMat);
    rearBody.position.set(0, chassisY + 0.06, -1.42);
    rearBody.castShadow = true;
    group.add(rearBody);
  }

  // Rear bumper & front grille
  const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(chassisW + 0.06, 0.22, 0.2), trimMat);
  rearBumper.position.set(0, chassisY - 0.16, -chassisL / 2 - 0.06);
  group.add(rearBumper);

  const grille = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.32, 0.08), trimMat);
  grille.position.set(0, chassisY + 0.04, chassisL / 2 + 0.01);
  group.add(grille);

  // Headlights + Real SpotLights
  const headlightBulbs: THREE.Mesh[] = [];
  const headlightSpots: THREE.SpotLight[] = [];
  [-0.72, 0.72].forEach((hx) => {
    const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 0.08), headlightMat);
    bulb.position.set(hx, chassisY + 0.08, chassisL / 2 + 0.02);
    group.add(bulb);
    headlightBulbs.push(bulb);

    if (scene) {
      const spot = new THREE.SpotLight(0xfff7d6, 0, 58, Math.PI / 5, 0.45, 1.3);
      spot.position.set(hx, chassisY + 0.15, chassisL / 2 + 0.15);
      const target = new THREE.Object3D();
      target.position.set(hx * 0.6, chassisY - 0.5, chassisL / 2 + 24);
      group.add(target);
      spot.target = target;
      group.add(spot);
      headlightSpots.push(spot);
    }
  });

  // Taillights
  [-0.74, 0.74].forEach((tx) => {
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.08), taillightMat);
    tail.position.set(tx, chassisY + 0.08, -chassisL / 2 - 0.02);
    group.add(tail);
  });

  // Wheel mount anchors (rebuilt dynamically via applyVehicleParts!)
  const wheelRadius = isCoupe ? 0.39 : isPickup ? 0.46 : 0.48;
  const wheelWidth = isCoupe ? 0.28 : 0.34;
  const wheelZ = chassisL * 0.33;
  const wheelX = chassisW * 0.5 + 0.06;

  const wheels: THREE.Group[] = [];
  const frontSteerPivots: THREE.Group[] = [];
  const rearWheelMounts: THREE.Group[] = [];

  [-wheelX, wheelX].forEach((wx) => {
    const pivot = new THREE.Group();
    pivot.position.set(wx, wheelRadius, wheelZ);
    group.add(pivot);
    frontSteerPivots.push(pivot);
  });

  [-wheelX, wheelX].forEach((wx) => {
    const mount = new THREE.Group();
    mount.position.set(wx, wheelRadius, -wheelZ);
    group.add(mount);
    rearWheelMounts.push(mount);
  });

  // =========================================================================
  // MODULAR PICK-AND-SET PART MOUNTS (Bonnet, L/R Doors, Seats, Engine, Bumper)
  // =========================================================================
  const doorHingeZ = isCoupe ? 0.52 : isPickup ? 0.58 : 0.46;
  const doorX = chassisW * 0.48;

  const bonnetPivot = new THREE.Group();
  bonnetPivot.position.set(0, chassisY + 0.32, chassisL * 0.14);
  group.add(bonnetPivot);

  const leftDoorPivot = new THREE.Group();
  leftDoorPivot.position.set(doorX, chassisY - 0.08, doorHingeZ);
  group.add(leftDoorPivot);

  const rightDoorPivot = new THREE.Group();
  rightDoorPivot.position.set(-doorX, chassisY - 0.08, doorHingeZ);
  group.add(rightDoorPivot);

  const driverSeatMount = new THREE.Group();
  driverSeatMount.position.set(0.42, chassisY - 0.04, -0.2);
  group.add(driverSeatMount);

  const passengerSeatMount = new THREE.Group();
  passengerSeatMount.position.set(-0.42, chassisY - 0.04, -0.2);
  group.add(passengerSeatMount);

  const engineBayMount = new THREE.Group();
  engineBayMount.position.set(0, chassisY - 0.12, engineBayZ);
  group.add(engineBayMount);

  const bumperMount = new THREE.Group();
  bumperMount.position.set(0, chassisY - 0.16, chassisL / 2 + 0.12);
  group.add(bumperMount);

  // Invisible raycast proxy boxes for clicking / aiming directly at each car part mount slot
  const mountAnchors: VehicleMountAnchor[] = [
    {
      slot: 'bonnet',
      localPos: new THREE.Vector3(0, chassisY + 0.34, engineBayZ + 0.15),
      boxSize: new THREE.Vector3(chassisW * 0.85, 0.38, fenderLen * 1.05),
    },
    {
      slot: 'door_left',
      localPos: new THREE.Vector3(doorX + 0.08, chassisY + 0.36, doorHingeZ - 0.54),
      boxSize: new THREE.Vector3(0.32, 1.05, 1.15),
    },
    {
      slot: 'door_right',
      localPos: new THREE.Vector3(-doorX - 0.08, chassisY + 0.36, doorHingeZ - 0.54),
      boxSize: new THREE.Vector3(0.32, 1.05, 1.15),
    },
    {
      slot: 'seat_driver',
      localPos: new THREE.Vector3(0.42, chassisY + 0.35, -0.2),
      boxSize: new THREE.Vector3(0.56, 0.85, 0.65),
    },
    {
      slot: 'seat_passenger',
      localPos: new THREE.Vector3(-0.42, chassisY + 0.35, -0.2),
      boxSize: new THREE.Vector3(0.56, 0.85, 0.65),
    },
    {
      slot: 'engine_block',
      localPos: new THREE.Vector3(0, chassisY + 0.12, engineBayZ),
      boxSize: new THREE.Vector3(0.95, 0.56, 0.95),
    },
    {
      slot: 'front_bumper',
      localPos: new THREE.Vector3(0, chassisY - 0.08, chassisL / 2 + 0.2),
      boxSize: new THREE.Vector3(chassisW + 0.25, 0.55, 0.45),
    },
    {
      slot: 'wheels',
      localPos: new THREE.Vector3(wheelX, wheelRadius, wheelZ),
      boxSize: new THREE.Vector3(0.55, wheelRadius * 2.1, wheelRadius * 2.1),
    },
  ];

  const mountProxies: THREE.Mesh[] = [];
  const proxyMat = new THREE.MeshBasicMaterial({ visible: false });
  mountAnchors.forEach((anc) => {
    const proxy = new THREE.Mesh(new THREE.BoxGeometry(anc.boxSize.x, anc.boxSize.y, anc.boxSize.z), proxyMat);
    proxy.position.copy(anc.localPos);
    proxy.userData.mountSlot = anc.slot;
    group.add(proxy);
    mountProxies.push(proxy);
  });

  // =========================================================================
  // VEHICLE CARGO BASKET / BED SYSTEM (objects placed here travel with car!)
  // =========================================================================
  const cargoGroup = new THREE.Group();
  group.add(cargoGroup);

  const cargoSlots: THREE.Vector3[] = [];
  let cargoCenterLocal: THREE.Vector3;
  let cargoBoxSize: THREE.Vector3;

  if (isPickup) {
    const bedSurfaceY = chassisY + 0.095;
    const xs = [-0.52, 0, 0.52];
    const zs = [-1.08, -1.45, -1.82, -2.16];
    for (const zPos of zs) {
      for (const xPos of xs) {
        cargoSlots.push(new THREE.Vector3(xPos, bedSurfaceY, zPos));
      }
    }
    cargoCenterLocal = new THREE.Vector3(0, bedSurfaceY + 0.32, -1.62);
    cargoBoxSize = new THREE.Vector3(1.68, 0.72, 1.46);
  } else if (isCoupe) {
    const trunkY = chassisY + 0.35;
    const xs = [-0.42, 0.42];
    const zs = [-1.35, -1.85];
    for (const zPos of zs) {
      for (const xPos of xs) {
        cargoSlots.push(new THREE.Vector3(xPos, trunkY, zPos));
      }
    }
    cargoCenterLocal = new THREE.Vector3(0, trunkY + 0.24, -1.6);
    cargoBoxSize = new THREE.Vector3(1.42, 0.48, 1.05);
  } else {
    const rackY = chassisY + 0.28;
    const xs = [-0.42, 0.42];
    const zs = [-1.25, -1.65];
    for (const zPos of zs) {
      for (const xPos of xs) {
        cargoSlots.push(new THREE.Vector3(xPos, rackY, zPos));
      }
    }
    cargoCenterLocal = new THREE.Vector3(0, rackY + 0.24, -1.45);
    cargoBoxSize = new THREE.Vector3(1.42, 0.48, 0.95);
  }

  const cargoProxy = new THREE.Mesh(
    new THREE.BoxGeometry(cargoBoxSize.x, cargoBoxSize.y, cargoBoxSize.z),
    proxyMat
  );
  cargoProxy.position.copy(cargoCenterLocal);
  cargoProxy.userData.cargoVehicleId = spec.id;
  group.add(cargoProxy);

  // =========================================================================
  // DYNAMIC UPGRADE ATTACHMENT GROUPS
  // =========================================================================
  const bullBarGroup = new THREE.Group();
  const barMain = new THREE.Mesh(new THREE.BoxGeometry(chassisW + 0.25, 0.12, 0.12), chromeMat);
  barMain.position.set(0, chassisY + 0.24, chassisL / 2 + 0.26);
  bullBarGroup.add(barMain);
  bullBarGroup.visible = false;
  group.add(bullBarGroup);

  const sideArmorGroup = new THREE.Group();
  [-chassisW / 2 - 0.07, chassisW / 2 + 0.07].forEach((sx) => {
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.26, chassisL * 0.52), trimMat);
    plate.position.set(sx, chassisY - 0.12, 0);
    sideArmorGroup.add(plate);
  });
  sideArmorGroup.visible = false;
  group.add(sideArmorGroup);

  const roofRackGroup = new THREE.Group();
  const rackY = isPickup ? chassisY + 1.14 : isCoupe ? chassisY + 0.98 : 1.8;
  const rackZ = isPickup ? -0.1 : -0.22;
  const rackBase = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.09, 1.32), trimMat);
  rackBase.position.set(0, rackY, rackZ);
  roofRackGroup.add(rackBase);
  const crate = new THREE.Mesh(
    new THREE.BoxGeometry(0.75, 0.32, 0.55),
    new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.8 })
  );
  crate.position.set(0.25, rackY + 0.2, rackZ);
  roofRackGroup.add(crate);
  roofRackGroup.visible = false;
  group.add(roofRackGroup);

  const lightBarGroup = new THREE.Group();
  const barHousing = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.14, 0.18), trimMat);
  barHousing.position.set(0, rackY + 0.04, rackZ + 0.7);
  lightBarGroup.add(barHousing);
  const barLens = new THREE.Mesh(
    new THREE.BoxGeometry(1.32, 0.09, 0.06),
    new THREE.MeshStandardMaterial({ color: 0xe0f2fe, emissive: 0x38bdf8, emissiveIntensity: 1.4 })
  );
  barLens.position.set(0, rackY + 0.04, rackZ + 0.8);
  lightBarGroup.add(barLens);
  lightBarGroup.visible = false;
  group.add(lightBarGroup);

  const turboScoopGroup = new THREE.Group();
  turboScoopGroup.visible = false;
  group.add(turboScoopGroup);

  const defenseRingMesh = new THREE.Mesh(
    new THREE.TorusGeometry(2.6, 0.04, 8, 32),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.35 })
  );
  defenseRingMesh.rotation.x = Math.PI / 2;
  defenseRingMesh.position.y = 0.55;
  defenseRingMesh.visible = false;
  group.add(defenseRingMesh);

  if (scene) {
    scene.add(group);
  }

  const parts: VehiclePartsState = {
    bonnet: spec.parts?.bonnet ?? 'stock',
    door_left: spec.parts?.door_left ?? 'stock',
    door_right: spec.parts?.door_right ?? 'stock',
    seat_driver: spec.parts?.seat_driver ?? 'stock',
    seat_passenger: spec.parts?.seat_passenger ?? 'stock',
    engine_block: spec.parts?.engine_block ?? 'stock',
    front_bumper: spec.parts?.front_bumper ?? 'stock',
    wheels: spec.parts?.wheels ?? 'stock',
  };

  const upgrades: VehicleUpgradesState = {
    engine: spec.upgrades?.engine ?? 0,
    armor: spec.upgrades?.armor ?? 0,
    tires: spec.upgrades?.tires ?? 0,
    storage: spec.upgrades?.storage ?? 0,
    lights: spec.upgrades?.lights ?? 0,
    defense: spec.upgrades?.defense ?? 0,
  };

  const instance: VehicleInstance = {
    state: {
      id: spec.id,
      name: spec.name,
      type: spec.type,
      x: spec.x,
      z: spec.z,
      rotationY: spec.rotY,
      speedKmh: 0,
      fuel: spec.fuel,
      maxFuel: 100,
      hull: spec.hull,
      maxHull: 100,
      headlightsOn: false,
      paintId: spec.paintId,
      upgrades,
      parts,
      cargoCount: 0,
      maxCargo: cargoSlots.length,
    },
    group,
    mats,
    bodyMat,
    wheels,
    frontSteerPivots,
    rearWheelMounts,
    headlightSpots,
    headlightBulbs,
    taillightMat,
    bonnetPivot,
    leftDoorPivot,
    rightDoorPivot,
    driverSeatMount,
    passengerSeatMount,
    engineBayMount,
    bumperMount,
    mountProxies,
    mountAnchors,
    cargoGroup,
    cargoProxy,
    cargoSlots,
    cargoItems: [],
    cargoCenterLocal,
    cargoBoxSize,
    isPickup,
    isCoupe,
    chassisY,
    chassisL,
    chassisW,
    wheelRadius,
    wheelWidth,
    bullBarGroup,
    sideArmorGroup,
    roofRackGroup,
    lightBarGroup,
    turboScoopGroup,
    defenseRingMesh,
    vx: 0,
    vz: 0,
    steerAngle: 0,
    wheelSpin: 0,
    baseSpeedMax: isCoupe ? 118 : isBuggy(spec.type) ? 105 : 94,
    baseAccel: isCoupe ? 26 : isBuggy(spec.type) ? 28 : 22,
    doorsOpenAmount: 0,
    bonnetOpenAmount: 0,
  };

  applyVehicleParts(instance);
  applyVehicleVisualUpgrades(instance);
  return instance;
}

function isBuggy(t: 'pickup' | 'coupe' | 'buggy') {
  return t === 'buggy';
}

export function applyVehicleParts(v: VehicleInstance) {
  const p = v.state.parts;
  const doorLen = v.isCoupe ? 1.12 : v.isPickup ? 1.08 : 0.96;
  const doorH = v.isCoupe ? 0.54 : 0.62;
  const bonnetW = v.chassisW * 0.78;
  const bonnetL = v.isCoupe ? 1.32 : v.isPickup ? 1.38 : 1.05;

  // Rebuild Bonnet
  clearGroupChildren(v.bonnetPivot);
  if (p.bonnet !== 'none') {
    const bonnetMesh = buildRealisticBonnet(p.bonnet, v.mats, bonnetW, bonnetL);
    bonnetMesh.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) o.userData.mountSlot = 'bonnet';
    });
    v.bonnetPivot.add(bonnetMesh);
  }

  // Rebuild Left Door
  clearGroupChildren(v.leftDoorPivot);
  if (p.door_left !== 'none') {
    const ld = buildRealisticDoor('left', p.door_left, v.mats, doorLen, doorH);
    ld.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) o.userData.mountSlot = 'door_left';
    });
    v.leftDoorPivot.add(ld);
  }

  // Rebuild Right Door
  clearGroupChildren(v.rightDoorPivot);
  if (p.door_right !== 'none') {
    const rd = buildRealisticDoor('right', p.door_right, v.mats, doorLen, doorH);
    rd.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) o.userData.mountSlot = 'door_right';
    });
    v.rightDoorPivot.add(rd);
  }

  // Rebuild Driver & Passenger Seats
  clearGroupChildren(v.driverSeatMount);
  if (p.seat_driver !== 'none') {
    const ds = buildRealisticSeat(p.seat_driver, v.mats);
    ds.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) o.userData.mountSlot = 'seat_driver';
    });
    v.driverSeatMount.add(ds);
  }

  clearGroupChildren(v.passengerSeatMount);
  if (p.seat_passenger !== 'none') {
    const ps = buildRealisticSeat(p.seat_passenger, v.mats);
    ps.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) o.userData.mountSlot = 'seat_passenger';
    });
    v.passengerSeatMount.add(ps);
  }

  // Rebuild Engine Block
  clearGroupChildren(v.engineBayMount);
  if (p.engine_block !== 'none') {
    const eng = buildRealisticEngine(p.engine_block, v.mats);
    eng.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) o.userData.mountSlot = 'engine_block';
    });
    v.engineBayMount.add(eng);
  }

  // Rebuild Front Bumper
  clearGroupChildren(v.bumperMount);
  if (p.front_bumper !== 'none') {
    const bmp = buildRealisticBumper(v.chassisW, p.front_bumper, v.mats);
    bmp.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) o.userData.mountSlot = 'front_bumper';
    });
    v.bumperMount.add(bmp);
  }

  // Rebuild Wheels
  v.wheels.length = 0;
  const wheelVar: Exclude<CarPartVariant, 'none'> = p.wheels === 'none' ? 'stock' : p.wheels;
  v.frontSteerPivots.forEach((pivot) => {
    clearGroupChildren(pivot);
    const w = buildRealisticWheel(v.wheelRadius, v.wheelWidth, wheelVar, v.mats);
    w.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) o.userData.mountSlot = 'wheels';
    });
    pivot.add(w);
    v.wheels.push(w);
  });
  v.rearWheelMounts.forEach((mount) => {
    clearGroupChildren(mount);
    const w = buildRealisticWheel(v.wheelRadius, v.wheelWidth, wheelVar, v.mats);
    w.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) o.userData.mountSlot = 'wheels';
    });
    mount.add(w);
    v.wheels.push(w);
  });

  // Sync modular parts bonus into vehicle performance/hull tiers seamlessly
  const armorPartsScore =
    (p.door_left === 'armored' ? 1 : 0) +
    (p.door_right === 'armored' ? 1 : 0) +
    (p.front_bumper === 'armored' ? 1 : 0);
  if (armorPartsScore >= 2) v.state.upgrades.armor = Math.max(v.state.upgrades.armor, 2);
  else if (p.front_bumper === 'sport' || p.front_bumper === 'armored' || p.bonnet === 'armored') {
    v.state.upgrades.armor = Math.max(v.state.upgrades.armor, 1);
  }

  if (p.engine_block === 'armored' || p.bonnet === 'armored') {
    v.state.upgrades.engine = Math.max(v.state.upgrades.engine, 2);
  } else if (p.engine_block === 'sport' || p.bonnet === 'sport') {
    v.state.upgrades.engine = Math.max(v.state.upgrades.engine, 1);
  }

  if (p.wheels === 'armored') v.state.upgrades.tires = Math.max(v.state.upgrades.tires, 2);
  else if (p.wheels === 'sport') v.state.upgrades.tires = Math.max(v.state.upgrades.tires, 1);

  applyVehicleVisualUpgrades(v);
}

export function setVehicleArticulation(v: VehicleInstance, doorsOpen: number, bonnetOpen: number) {
  v.doorsOpenAmount = doorsOpen;
  v.bonnetOpenAmount = bonnetOpen;
  v.leftDoorPivot.rotation.y = doorsOpen * 0.92;
  v.rightDoorPivot.rotation.y = -doorsOpen * 0.92;
  v.bonnetPivot.rotation.x = -bonnetOpen * 0.85;
}

export function applyVehicleVisualUpgrades(v: VehicleInstance) {
  const paintObj = VEHICLE_PAINT_OPTIONS.find((p) => p.id === v.state.paintId);
  if (paintObj) {
    v.bodyMat.color.set(paintObj.hex);
  }
  const u = v.state.upgrades;
  v.bullBarGroup.visible = u.armor >= 1 && v.state.parts.front_bumper === 'stock';
  v.sideArmorGroup.visible = u.armor >= 2;
  v.roofRackGroup.visible = u.storage >= 1;
  v.lightBarGroup.visible = u.lights >= 2;
  v.turboScoopGroup.visible = false;
  v.defenseRingMesh.visible = u.defense >= 2;

  const tireScale = u.tires === 2 ? 1.1 : u.tires === 1 ? 1.04 : 1.0;
  v.wheels.forEach((w) => {
    w.scale.set(tireScale, tireScale, tireScale);
  });

  v.state.maxHull = 100 + (u.armor === 2 ? 90 : u.armor === 1 ? 40 : 0);
  v.state.maxFuel = 100 + (u.storage >= 2 ? 30 : 0);

  const lightIntensity = v.state.headlightsOn
    ? u.lights === 2
      ? 95
      : u.lights === 1
      ? 65
      : 40
    : 0;
  const lightDist = u.lights === 2 ? 95 : u.lights === 1 ? 75 : 55;
  v.headlightSpots.forEach((s) => {
    s.intensity = lightIntensity;
    s.distance = lightDist;
  });
  v.headlightBulbs.forEach((b) => {
    const mat = b.material as THREE.MeshStandardMaterial;
    mat.emissiveIntensity = v.state.headlightsOn ? 2.2 : 0.0;
  });
}

export function createWorldVehicles(scene: THREE.Scene, textures: ProceduralTextureSet): VehicleInstance[] {
  const specs: {
    id: string;
    name: string;
    type: 'pickup' | 'coupe' | 'buggy';
    x: number;
    z: number;
    rotY: number;
    fuel: number;
    hull: number;
    paintId: string;
    parts?: Partial<VehiclePartsState>;
  }[] = [
    {
      id: 'nomad_pickup',
      name: 'Nomad 4x4 Pickup',
      type: 'pickup',
      x: -7.5,
      z: -12,
      rotY: 0.25,
      fuel: 58,
      hull: 74,
      paintId: 'rust_ochre',
      // Start with missing bonnet, left door, and passenger seat so player can immediately pick & mount the nearby parts!
      parts: {
        bonnet: 'none',
        door_left: 'none',
        door_right: 'stock',
        seat_driver: 'stock',
        seat_passenger: 'none',
        engine_block: 'stock',
        front_bumper: 'stock',
        wheels: 'stock',
      },
    },
    {
      id: 'duster_coupe',
      name: 'Duster V8 Interceptor',
      type: 'coupe',
      x: -14,
      z: -178,
      rotY: 1.15,
      fuel: 40,
      hull: 65,
      paintId: 'obsidian',
      parts: {
        bonnet: 'sport',
        door_left: 'stock',
        door_right: 'none',
        seat_driver: 'sport',
        seat_passenger: 'stock',
        engine_block: 'sport',
        front_bumper: 'sport',
        wheels: 'stock',
      },
    },
    {
      id: 'sandrunner_buggy',
      name: 'Sandrunner Dune Buggy',
      type: 'buggy',
      x: 13,
      z: 174,
      rotY: -0.7,
      fuel: 48,
      hull: 82,
      paintId: 'bleached_sand',
      parts: {
        bonnet: 'stock',
        door_left: 'none',
        door_right: 'none',
        seat_driver: 'sport',
        seat_passenger: 'sport',
        engine_block: 'sport',
        front_bumper: 'sport',
        wheels: 'sport',
      },
    },
    {
      id: 'titan_hauler',
      name: 'Titan Heavy Hauler',
      type: 'pickup',
      x: 500,
      z: 765,
      rotY: 1.55,
      fuel: 72,
      hull: 95,
      paintId: 'cobalt_steel',
      parts: {
        bonnet: 'armored',
        door_left: 'armored',
        door_right: 'armored',
        seat_driver: 'armored',
        seat_passenger: 'stock',
        engine_block: 'sport',
        front_bumper: 'armored',
        wheels: 'sport',
      },
    },
    {
      id: 'vanguard_scout',
      name: 'Vanguard Recon Buggy',
      type: 'buggy',
      x: 37,
      z: -1064,
      rotY: -1.3,
      fuel: 64,
      hull: 88,
      paintId: 'tactical_olive',
      parts: {
        bonnet: 'sport',
        door_left: 'armored',
        door_right: 'armored',
        seat_driver: 'sport',
        seat_passenger: 'sport',
        engine_block: 'armored',
        front_bumper: 'armored',
        wheels: 'armored',
      },
    },
    {
      id: 'canyon_drifter',
      name: 'Canyon Drifter GT',
      type: 'coupe',
      x: -345,
      z: 762,
      rotY: 0.2,
      fuel: 52,
      hull: 78,
      paintId: 'canyon_red',
      parts: {
        bonnet: 'sport',
        door_left: 'stock',
        door_right: 'stock',
        seat_driver: 'sport',
        seat_passenger: 'sport',
        engine_block: 'sport',
        front_bumper: 'stock',
        wheels: 'sport',
      },
    },
  ];

  return specs.map((s) => buildCompositeVehicle(s, textures, scene, false));
}

export function updateVehicleDriving(
  v: VehicleInstance,
  dt: number,
  input: {
    throttle: number;
    steer: number;
    brake: boolean;
  },
  colliders: AABBCollider[]
) {
  const u = v.state.upgrades;
  const speedMult = u.engine === 2 ? 1.45 : u.engine === 1 ? 1.22 : 1.0;
  const maxSpeedMs = (v.baseSpeedMax * speedMult) / 3.6;
  const accelMs2 = v.baseAccel * (u.engine === 2 ? 1.35 : u.engine === 1 ? 1.18 : 1.0);

  const onRoad = isOnHighway(v.state.x, v.state.z);
  const offRoadPenalty = onRoad ? 1.0 : u.tires === 2 ? 0.98 : u.tires === 1 ? 0.85 : 0.68;

  const forwardX = Math.sin(v.state.rotationY);
  const forwardZ = Math.cos(v.state.rotationY);

  let forwardSpeed = v.vx * forwardX + v.vz * forwardZ;

  const hasFuel = v.state.fuel > 0.05 && v.state.hull > 2 && v.state.parts.engine_block !== 'none';
  const throttle = hasFuel ? input.throttle : 0;

  if (throttle !== 0) {
    forwardSpeed += throttle * accelMs2 * dt;
    v.state.fuel = Math.max(0, v.state.fuel - Math.abs(throttle) * 0.42 * dt);
  } else {
    forwardSpeed *= Math.exp(-1.5 * dt);
  }

  if (input.brake) {
    forwardSpeed *= Math.exp(-5.2 * dt);
  }

  const effectiveMax = maxSpeedMs * offRoadPenalty;
  forwardSpeed = THREE.MathUtils.clamp(forwardSpeed, -effectiveMax * 0.42, effectiveMax);

  const targetSteer = input.steer * 0.58;
  v.steerAngle = THREE.MathUtils.damp(v.steerAngle, targetSteer, 9, dt);

  const speedFactor = Math.min(1, Math.abs(forwardSpeed) / 5);
  const dirSign = forwardSpeed >= -0.2 ? 1 : -1;
  v.state.rotationY += v.steerAngle * speedFactor * 2.35 * dirSign * dt;

  const newForwardX = Math.sin(v.state.rotationY);
  const newForwardZ = Math.cos(v.state.rotationY);
  v.vx = newForwardX * forwardSpeed;
  v.vz = newForwardZ * forwardSpeed;

  const nextX = THREE.MathUtils.clamp(v.state.x + v.vx * dt, -WORLD_HALF_SIZE + 25, WORLD_HALF_SIZE - 25);
  const nextZ = THREE.MathUtils.clamp(v.state.z + v.vz * dt, -WORLD_HALF_SIZE + 25, WORLD_HALF_SIZE - 25);

  const carRadius = 1.55;
  const curY = v.group.position.y;
  let blockedX = false;
  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    if (
      curY < c.maxY - 0.3 &&
      nextX + carRadius > c.minX &&
      nextX - carRadius < c.maxX &&
      v.state.z + carRadius > c.minZ &&
      v.state.z - carRadius < c.maxZ
    ) {
      blockedX = true;
      break;
    }
  }
  if (!blockedX) {
    v.state.x = nextX;
  }

  let blockedZ = false;
  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    if (
      curY < c.maxY - 0.3 &&
      v.state.x + carRadius > c.minX &&
      v.state.x - carRadius < c.maxX &&
      nextZ + carRadius > c.minZ &&
      nextZ - carRadius < c.maxZ
    ) {
      blockedZ = true;
      break;
    }
  }
  if (!blockedZ) {
    v.state.z = nextZ;
  }

  if (blockedX || blockedZ) {
    if (Math.abs(forwardSpeed) > 12 && blockedX && blockedZ) {
      const dmg = Math.min(18, (Math.abs(forwardSpeed) - 10) * (u.armor >= 1 ? 0.35 : 0.7));
      v.state.hull = Math.max(0, v.state.hull - dmg);
    }
    if (blockedX) v.vx *= -0.18;
    if (blockedZ) v.vz *= -0.18;
  }

  const hC = groundHeightAt(v.state.x, v.state.z, curY);
  const hF = groundHeightAt(v.state.x + newForwardX * 1.8, v.state.z + newForwardZ * 1.8, curY);
  const hB = groundHeightAt(v.state.x - newForwardX * 1.8, v.state.z - newForwardZ * 1.8, curY);
  const pitch = Math.atan2(hB - hF, 3.6);

  v.group.position.set(v.state.x, hC, v.state.z);
  v.group.rotation.y = v.state.rotationY;
  v.group.rotation.x = THREE.MathUtils.damp(v.group.rotation.x, pitch, 10, dt);
  v.group.rotation.z = THREE.MathUtils.damp(v.group.rotation.z, -v.steerAngle * speedFactor * 0.14, 8, dt);

  v.state.speedKmh = Math.round(Math.abs(forwardSpeed) * 3.6);

  v.wheelSpin += (forwardSpeed * dt) / 0.45;
  v.frontSteerPivots.forEach((p) => {
    p.rotation.y = v.steerAngle * 0.65;
  });
  v.wheels.forEach((w) => {
    w.rotation.x = v.wheelSpin;
  });

  v.taillightMat.emissiveIntensity = input.brake || throttle < 0 ? 1.8 : 0.25;

  if (v.defenseRingMesh.visible) {
    v.defenseRingMesh.rotation.z += dt * 1.8;
  }
}
