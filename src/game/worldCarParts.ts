import * as THREE from 'three';
import {
  CAR_PART_SLOT_META,
  CAR_PART_VARIANT_LABELS,
  CarPartSlot,
  CarPartVariant,
  formatCarPartLabel,
  HandBagObject,
  PickableObjectData,
} from '../types/game';
import { WorldPickablePropSpec } from './loot';
import { groundHeightAt } from './terrain';
import { ProceduralTextureSet } from './textures';
import { buildPickableVisual } from './worldPropModels';

export interface WorldObjectNode {
  id: string;
  label: string;
  subtitle: string;
  categoryLabel: string;
  data: PickableObjectData;
  x: number;
  y: number;
  z: number;
  mesh: THREE.Group;
  ringMesh: THREE.Mesh;
  picked: boolean;
}

export function buildHandBagObjectFromData(
  id: string,
  data: PickableObjectData,
  customLabel?: string
): HandBagObject {
  if (data.kind === 'car_part') {
    return {
      id,
      label: customLabel ?? formatCarPartLabel(data.slot, data.variant),
      subtitle: CAR_PART_VARIANT_LABELS[data.variant],
      categoryLabel: CAR_PART_SLOT_META[data.slot].label,
      data,
    };
  }
  const countStr = data.items
    .map((it) => `${it.quantity}x ${it.itemId.replace(/_/g, ' ')}`)
    .join(', ');
  return {
    id,
    label: customLabel ?? data.propKind.replace(/_/g, ' '),
    subtitle: countStr || 'Survival Equipment',
    categoryLabel: 'Field Gear',
    data,
  };
}

export function createWorldObjectNode(
  scene: THREE.Scene,
  textures: ProceduralTextureSet,
  spec: {
    id: string;
    label: string;
    subtitle: string;
    categoryLabel: string;
    data: PickableObjectData;
    x: number;
    y?: number;
    z: number;
    rotY?: number;
  }
): WorldObjectNode {
  const y = spec.y ?? groundHeightAt(spec.x, spec.z);
  const mesh = buildPickableVisual(spec.data, textures, spec.data.kind === 'car_part');
  mesh.position.set(spec.x, y, spec.z);
  mesh.rotation.y = spec.rotY ?? 0;

  let ringColor = 0xfbbf24;
  let ringRadius = 0.44;
  if (spec.data.kind === 'car_part') {
    ringRadius = 0.88;
    ringColor =
      spec.data.variant === 'armored'
        ? 0x38bdf8
        : spec.data.variant === 'sport'
        ? 0xf59e0b
        : 0xa8a29e;
  } else if (spec.data.propKind === 'arc_capacitor' || spec.data.propKind === 'pulse_rifle') {
    ringColor = 0x38bdf8;
    ringRadius = 0.5;
  }

  const ringMesh = new THREE.Mesh(
    new THREE.RingGeometry(ringRadius, ringRadius + 0.06, 24),
    new THREE.MeshBasicMaterial({
      color: ringColor,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    })
  );
  ringMesh.rotation.x = -Math.PI / 2;
  ringMesh.position.y = 0.035;
  mesh.add(ringMesh);

  mesh.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) {
      o.userData.worldObjectId = spec.id;
    }
  });

  scene.add(mesh);

  return {
    id: spec.id,
    label: spec.label,
    subtitle: spec.subtitle,
    categoryLabel: spec.categoryLabel,
    data: spec.data,
    x: spec.x,
    y,
    z: spec.z,
    mesh,
    ringMesh,
    picked: false,
  };
}

export function spawnWorldObjects(
  scene: THREE.Scene,
  textures: ProceduralTextureSet,
  propSpecs: WorldPickablePropSpec[]
): WorldObjectNode[] {
  const carPartSpecs: {
    id: string;
    slot: CarPartSlot;
    variant: Exclude<CarPartVariant, 'none'>;
    x: number;
    z: number;
    rotY?: number;
    paintHex?: string;
  }[] = [
    // Right beside the Nomad 4x4 Pickup at Red Rock Station
    { id: 'wp_redrock_bonnet', slot: 'bonnet', variant: 'sport', x: -11.5, z: -10.5, rotY: 0.4, paintHex: '#b45309' },
    { id: 'wp_redrock_door_l', slot: 'door_left', variant: 'stock', x: -5.2, z: -15.4, rotY: -0.6, paintHex: '#b45309' },
    { id: 'wp_redrock_seat_p', slot: 'seat_passenger', variant: 'sport', x: -10.8, z: -15.2, rotY: 0.9 },
    { id: 'wp_redrock_wheels', slot: 'wheels', variant: 'sport', x: -12.6, z: -13.2, rotY: 0.3 },
    { id: 'wp_redrock_bumper', slot: 'front_bumper', variant: 'sport', x: -4.8, z: -8.6, rotY: -0.2 },
    { id: 'wp_redrock_engine', slot: 'engine_block', variant: 'sport', x: -15.5, z: -11.5, rotY: 0.1 },

    // Dusty Auto Garage (x: -33, z: -185)
    { id: 'wp_dusty_door_r', slot: 'door_right', variant: 'sport', x: -24.5, z: -183, rotY: 0.5, paintHex: '#262626' },
    { id: 'wp_dusty_bonnet', slot: 'bonnet', variant: 'armored', x: -28.0, z: -191, rotY: -0.4, paintHex: '#262626' },
    { id: 'wp_dusty_engine', slot: 'engine_block', variant: 'armored', x: -37.0, z: -187, rotY: 0.2 },
    { id: 'wp_dusty_bumper', slot: 'front_bumper', variant: 'armored', x: -25.0, z: -176, rotY: 0.8 },
    { id: 'wp_dusty_seat_d', slot: 'seat_driver', variant: 'sport', x: -31.5, z: -183, rotY: -0.7 },

    // Mirage Motel & Sandrunner Buggy bay
    { id: 'wp_mirage_door_l', slot: 'door_left', variant: 'armored', x: 17.5, z: 170, rotY: 0.3, paintHex: '#d6ccb8' },
    { id: 'wp_mirage_wheels', slot: 'wheels', variant: 'armored', x: 15.0, z: 180, rotY: -0.5 },

    // Sunstroke Diner & West Mesa Workshop
    { id: 'wp_diner_seat_p', slot: 'seat_passenger', variant: 'armored', x: -29.0, z: 446, rotY: 0.4 },
    { id: 'wp_west_engine', slot: 'engine_block', variant: 'sport', x: -430, z: 74, rotY: -0.3 },
    { id: 'wp_west_bonnet', slot: 'bonnet', variant: 'sport', x: -425, z: 80, rotY: 0.6, paintHex: '#991b1b' },

    // Apex Freight Yard
    { id: 'wp_apex_door_l', slot: 'door_left', variant: 'armored', x: 492, z: 758, rotY: 0.2, paintHex: '#1e40af' },
    { id: 'wp_apex_door_r', slot: 'door_right', variant: 'armored', x: 495, z: 758, rotY: -0.2, paintHex: '#1e40af' },
    { id: 'wp_apex_bumper', slot: 'front_bumper', variant: 'armored', x: 506, z: 760, rotY: 0.4 },

    // Drywater Town & Fort Bravo
    { id: 'wp_drywater_seat_d', slot: 'seat_driver', variant: 'armored', x: -340, z: 754, rotY: 0.5 },
    { id: 'wp_bravo_wheels', slot: 'wheels', variant: 'armored', x: 44, z: -1072, rotY: 0.1 },
    { id: 'wp_bravo_engine', slot: 'engine_block', variant: 'armored', x: 48, z: -1068, rotY: -0.4 },
  ];

  const nodes: WorldObjectNode[] = [];

  for (const s of carPartSpecs) {
    const data: PickableObjectData = {
      kind: 'car_part',
      slot: s.slot,
      variant: s.variant,
      paintHex: s.paintHex ?? '#b45309',
    };
    nodes.push(
      createWorldObjectNode(scene, textures, {
        id: s.id,
        label: formatCarPartLabel(s.slot, s.variant),
        subtitle: CAR_PART_VARIANT_LABELS[s.variant],
        categoryLabel: CAR_PART_SLOT_META[s.slot].label,
        data,
        x: s.x,
        z: s.z,
        rotY: s.rotY,
      })
    );
  }

  for (const p of propSpecs) {
    const data: PickableObjectData = {
      kind: 'prop',
      propKind: p.propKind,
      items: p.items,
    };
    const obj = buildHandBagObjectFromData(p.id, data, p.label);
    nodes.push(
      createWorldObjectNode(scene, textures, {
        id: p.id,
        label: obj.label,
        subtitle: obj.subtitle,
        categoryLabel: obj.categoryLabel,
        data,
        x: p.x,
        z: p.z,
      })
    );
  }

  return nodes;
}
