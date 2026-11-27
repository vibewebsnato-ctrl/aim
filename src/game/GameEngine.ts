import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  AIMSavePayload,
  CameraViewMode,
  CAR_PART_SLOT_META,
  CarPartItem,
  CarPartSlot,
  CarPartVariant,
  formatCarPartLabel,
  GameHUDState,
  GraphicsSettings,
  HandBagObject,
  InspectedWorldObject,
  InteractionPrompt,
  InventorySlot,
  ITEM_CATALOG,
  LoreLog,
  MAX_HANDBAG_OBJECTS,
  VEHICLE_PAINT_OPTIONS,
  VEHICLE_UPGRADE_CATALOG,
  VehicleUpgradeSlot,
  WEAPONS,
  WeaponId,
  WorldLandmark,
} from '../types/game';
import { AlienEntity, spawnDesertAliens, updateAliens } from './aliens';
import { soundEngine } from './audio';
import { AABBCollider, buildWorldBuildings, InteriorZone } from './buildings';
import { INITIAL_LORE_LOGS, LootNode, spawnWorldLoot } from './loot';
import { createPlayerRig, PlayerRig, updatePlayerMovement } from './player';
import { createSkySystem, SkySystem } from './sky';
import { getRegionAt, groundHeightAt, isOnHighway } from './terrain';
import { createProceduralTextures, ProceduralTextureSet } from './textures';
import {
  applyVehicleParts,
  applyVehicleVisualUpgrades,
  createWorldVehicles,
  updateVehicleDriving,
  VehicleCargoEntry,
  VehicleInstance,
} from './vehicles';
import {
  buildHandBagObjectFromData,
  createWorldObjectNode,
  spawnWorldObjects,
  WorldObjectNode,
} from './worldCarParts';
import { buildPickableVisual } from './worldPropModels';
import { buildDesertEnvironment, DesertEnvironmentProps } from './worldProps';

interface Projectile {
  mesh: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  damage: number;
}

const _camTarget = new THREE.Vector3();
const _camDesired = new THREE.Vector3();
const _centerNdc = new THREE.Vector2(0, 0);
const _tmpWorldPos = new THREE.Vector3();
const _tmpQuat = new THREE.Quaternion();

export class AIMGameEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;
  private frameId = 0;
  private disposed = false;
  private clock = new THREE.Clock();
  private elapsedSec = 0;

  private textures!: ProceduralTextureSet;
  private sky: SkySystem;
  private envProps: DesertEnvironmentProps;
  private colliders: AABBCollider[] = [];
  private interiorZones: InteriorZone[] = [];
  private landmarks: WorldLandmark[] = [];
  private flickerLights: THREE.PointLight[] = [];
  private vehicles: VehicleInstance[] = [];
  private worldObjects: WorldObjectNode[] = [];
  private aliens: AlienEntity[] = [];
  private beaconNodes: LootNode[] = [];
  private loreLogs: LoreLog[] = INITIAL_LORE_LOGS.map((l) => ({ ...l }));
  private player: PlayerRig;
  private projectiles: Projectile[] = [];
  private raycaster = new THREE.Raycaster();
  private heldObject: HandBagObject | null = null;
  private heldObjectMeshGroup: THREE.Group | null = null;
  private mountHighlightMesh!: THREE.Mesh;
  private partItemCounter = 1;
  private handBag: HandBagObject[] = [];
  private inspectedObject: InspectedWorldObject | null = null;

  // Input state
  private keys: Record<string, boolean> = {};
  private mouseButtons: Record<number, boolean> = {};
  private pointerLocked = false;
  private isDraggingLook = false;
  private lastPointerX = 0;
  private lastPointerY = 0;

  // Game state
  private started = false;
  private paused = false;
  private modalOpen = false;
  private dead = false;
  private deathReason = '';
  private cameraMode: CameraViewMode = 'third-person';
  private activeVehicle: VehicleInstance | null = null;
  private timeOfDayHours = 10.6; // Scorching late morning start
  private dayCount = 1;

  // Survival & combat stats
  private health = 100;
  private maxHealth = 100;
  private stamina = 100;
  private maxStamina = 100;
  private hydration = 88;
  private nutrition = 85;
  private bodyTempC = 37.0;
  private ambientTempC = 41;
  private shieldActive = false;
  private shieldEnergy = 100;
  private equippedWeapon: WeaponId = 'arc_pistol';
  private unlockedWeapons: WeaponId[] = ['arc_pistol', 'shock_baton'];
  private fireCooldown = 0;
  private hitMarkerAt = 0;
  private damageFlashAt = 0;
  private alienDefeatedCount = 0;
  private stormIntensity = 0;
  private energySubChargesUsed = 0;

  private inventory: InventorySlot[] = [
    { itemId: 'water_bottle', quantity: 2 },
    { itemId: 'ration_pack', quantity: 2 },
    { itemId: 'energy_cell', quantity: 3 },
    { itemId: 'repair_kit', quantity: 1 },
    { itemId: 'scrap_metal', quantity: 4 },
  ];

  private notifications: { id: number; text: string; tone: 'info' | 'warn' | 'loot' }[] = [];
  private notifCounter = 1;
  private hudTimer = 0;
  private onHudUpdate: (state: GameHUDState) => void;

  public settings: GraphicsSettings = {
    renderStyle: 'realistic',
    shadows: true,
    viewDistance: 'high',
    particleDensity: 'medium',
    heatHaze: true,
    fov: 72,
    mouseSensitivity: 1.0,
    masterVolume: 0.65,
  };

  constructor(container: HTMLElement, onHudUpdate: (state: GameHUDState) => void) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;

    // 1. Software WebGL Guard
    this.isSoftwareGl = (() => {
      try {
        const gl = document.createElement('canvas').getContext('webgl2');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);

    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(
      this.settings.fov,
      (container.clientWidth || window.innerWidth) / (container.clientHeight || window.innerHeight),
      0.15,
      1800
    );

    // 2. Studio RoomEnvironment PMREM for PBR metallic/glass reflections
    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    // 3. Build World Modules
    this.textures = createProceduralTextures(this.renderer);
    this.sky = createSkySystem(this.scene, this.isSoftwareGl);
    this.envProps = buildDesertEnvironment(this.scene, this.textures);

    const bldg = buildWorldBuildings(this.scene, this.textures);
    this.colliders = [...bldg.colliders, ...this.envProps.colliders];
    this.interiorZones = bldg.interiorZones;
    this.landmarks = bldg.landmarks;
    this.flickerLights = bldg.flickerLights;

    this.vehicles = createWorldVehicles(this.scene, this.textures);
    const lootSpawn = spawnWorldLoot(this.scene);
    this.beaconNodes = lootSpawn.beacons;
    this.worldObjects = spawnWorldObjects(this.scene, this.textures, lootSpawn.propSpecs);
    this.aliens = spawnDesertAliens(this.scene, this.textures);
    this.player = createPlayerRig(this.scene, this.textures);

    // Translucent ghost mount/placement highlight box
    this.mountHighlightMesh = new THREE.Mesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshBasicMaterial({
        color: 0x10b981,
        transparent: true,
        opacity: 0.34,
        depthWrite: false,
      })
    );
    const wire = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)),
      new THREE.LineBasicMaterial({ color: 0x34d399 })
    );
    this.mountHighlightMesh.add(wire);
    this.mountHighlightMesh.visible = false;
    this.scene.add(this.mountHighlightMesh);

    this.applyRenderStyle(this.settings.renderStyle);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.emitHud();
    this.tick();
  }

  private bindEvents() {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    document.addEventListener('pointerlockchange', this.handlePointerLockChange);

    const canvas = this.renderer.domElement;
    canvas.addEventListener('mousedown', this.handleMouseDown);
    canvas.addEventListener('dblclick', this.handleDoubleClick);
    window.addEventListener('mouseup', this.handleMouseUp);
    window.addEventListener('mousemove', this.handleMouseMove);
    canvas.addEventListener('contextmenu', this.handleContextMenu);
    canvas.addEventListener('webglcontextlost', this.handleContextLost);
  }

  private handleContextLost = (e: Event) => {
    e.preventDefault();
  };

  private handleContextMenu = (e: MouseEvent) => {
    e.preventDefault();
  };

  private handleResize = () => {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private handlePointerLockChange = () => {
    this.pointerLocked = document.pointerLockElement === this.renderer.domElement;
    this.emitHud();
  };

  private handleMouseDown = (e: MouseEvent) => {
    soundEngine.init();
    if (!this.started || this.paused || this.modalOpen || this.dead) return;
    if (this.inspectedObject) return;

    this.mouseButtons[e.button] = true;
    this.isDraggingLook = true;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;

    if (!this.pointerLocked && this.renderer.domElement.requestPointerLock) {
      try {
        Promise.resolve(this.renderer.domElement.requestPointerLock()).catch(() => {
          // Fallback drag-look stays active
        });
      } catch {
        // Fallback drag-look stays active
      }
    }

    if (e.button === 0 && !this.activeVehicle) {
      // If crosshair is pointed right at a pickable object within reach (and no alien nearby in front),
      // let double-clicking inspect/store cleanly without wasting weapon ammo.
      const aimedCargo = this.findTargetCargoObject(_centerNdc);
      const aimedWorld = aimedCargo ? null : this.findTargetWorldObject(_centerNdc);
      const alienThreatClose = this.aliens.some(
        (a) => !a.dead && Math.hypot(a.x - this.player.x, a.z - this.player.z) < 8
      );
      if (!aimedCargo && !aimedWorld) {
        this.tryFireWeapon();
      } else if (alienThreatClose) {
        this.tryFireWeapon();
      }
    } else if (e.button === 2 && !this.activeVehicle) {
      this.toggleShield(true);
    }
  };

  private handleDoubleClick = (e: MouseEvent) => {
    if (!this.started || this.paused || this.modalOpen || this.dead || this.activeVehicle) return;

    const rect = this.renderer.domElement.getBoundingClientRect();
    const clickNdc = this.pointerLocked
      ? _centerNdc.clone()
      : new THREE.Vector2(
          ((e.clientX - rect.left) / rect.width) * 2 - 1,
          -((e.clientY - rect.top) / rect.height) * 2 + 1
        );

    const screenX = this.pointerLocked ? rect.left + rect.width / 2 : e.clientX;
    const screenY = this.pointerLocked ? rect.top + rect.height / 2 : e.clientY;

    // 1. Check objects sitting inside any Pickup/Vehicle cargo basket first
    let cargoTarget = this.findTargetCargoObject(clickNdc, 6.5);
    if (!cargoTarget && !this.pointerLocked) {
      cargoTarget = this.findTargetCargoObject(_centerNdc, 6.5);
    }
    if (cargoTarget) {
      this.openInspectedObject(
        'cargo',
        cargoTarget.entry.object,
        screenX,
        screenY,
        cargoTarget.vehicle.state.id
      );
      return;
    }

    // 2. Check realistic objects in the world
    let worldTarget = this.findTargetWorldObject(clickNdc, 6.5);
    if (!worldTarget && !this.pointerLocked) {
      worldTarget = this.findTargetWorldObject(_centerNdc, 6.5);
    }
    if (worldTarget) {
      const obj = buildHandBagObjectFromData(worldTarget.id, worldTarget.data, worldTarget.label);
      this.openInspectedObject('world', obj, screenX, screenY);
      return;
    }

    // 3. If currently holding an object in hands, double-clicking offers Store in Hand Bag
    if (this.heldObject) {
      this.openInspectedObject('held', this.heldObject, screenX, screenY);
    }
  };

  private handleMouseUp = (e: MouseEvent) => {
    this.mouseButtons[e.button] = false;
    if (e.button === 0) this.isDraggingLook = false;
    if (e.button === 2) this.toggleShield(false);
  };

  private handleMouseMove = (e: MouseEvent) => {
    if (!this.started || this.paused || this.modalOpen || this.dead || this.inspectedObject) return;

    const sens = 0.0022 * this.settings.mouseSensitivity;
    if (this.pointerLocked) {
      this.player.yaw -= e.movementX * sens;
      this.player.pitch = THREE.MathUtils.clamp(this.player.pitch - e.movementY * sens, -1.25, 1.15);
    } else if (this.isDraggingLook) {
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this.player.yaw -= dx * sens * 1.4;
      this.player.pitch = THREE.MathUtils.clamp(this.player.pitch - dy * sens * 1.4, -1.25, 1.15);
    }
  };

  private handleKeyDown = (e: KeyboardEvent) => {
    this.keys[e.code] = true;
    if (!this.started || this.dead) return;

    if (e.code === 'Escape' && this.inspectedObject) {
      this.closeInspectedObject();
      return;
    }

    if (this.modalOpen || this.paused) return;

    if (e.code === 'KeyE') {
      this.interact();
    } else if (e.code === 'KeyR' && !this.activeVehicle) {
      this.detachAimedVehiclePart();
    } else if (e.code === 'KeyG' && !this.activeVehicle && this.heldObject) {
      this.placeHeldObjectSmart();
    } else if (e.code === 'KeyB' && !this.activeVehicle && this.heldObject) {
      this.stowHeldPartToBag();
    } else if (e.code === 'KeyV') {
      this.toggleCameraMode();
    } else if (e.code === 'KeyL' && this.activeVehicle) {
      this.toggleHeadlights();
    } else if (e.code === 'KeyH' && this.activeVehicle) {
      soundEngine.playHorn();
    } else if (e.code === 'KeyQ' && !this.activeVehicle) {
      this.toggleShield(!this.shieldActive);
    } else if (e.code === 'Digit1') {
      this.equipWeapon('arc_pistol');
    } else if (e.code === 'Digit2' && this.unlockedWeapons.includes('pulse_rifle')) {
      this.equipWeapon('pulse_rifle');
    } else if (e.code === 'Digit3') {
      this.equipWeapon('shock_baton');
    } else if (e.code === 'KeyF' && !this.activeVehicle) {
      this.tryFireWeapon();
    }
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.keys[e.code] = false;
  };

  // =========================================================================
  // PUBLIC CONTROLS FOR REACT UI
  // =========================================================================
  public startGame() {
    soundEngine.init();
    this.started = true;
    this.paused = false;
    this.pushNotification('Pick up car parts near Red Rock Station [E] and fit them onto the Nomad 4x4!', 'info');
    this.emitHud();
    if (this.renderer.domElement.requestPointerLock) {
      try {
        Promise.resolve(this.renderer.domElement.requestPointerLock()).catch(() => {
          // Ignore if blocked
        });
      } catch {
        // Ignore if blocked
      }
    }
  }

  public setModalOpen(open: boolean) {
    this.modalOpen = open;
    if (open && document.pointerLockElement) {
      document.exitPointerLock();
    }
    this.emitHud();
  }

  public setPaused(paused: boolean) {
    this.paused = paused;
    if (paused && document.pointerLockElement) {
      document.exitPointerLock();
    }
    this.emitHud();
  }

  public toggleCameraMode() {
    this.cameraMode = this.cameraMode === 'third-person' ? 'first-person' : 'third-person';
    this.emitHud();
  }

  public toggleHeadlights() {
    const v = this.activeVehicle || this.getNearbyVehicle();
    if (!v) return;
    v.state.headlightsOn = !v.state.headlightsOn;
    applyVehicleVisualUpgrades(v);
    this.emitHud();
  }

  public equipWeapon(id: WeaponId) {
    if (!this.unlockedWeapons.includes(id)) return;
    this.equippedWeapon = id;
    this.emitHud();
  }

  private toggleShield(active: boolean) {
    if (active && this.shieldEnergy > 10) {
      this.shieldActive = true;
    } else {
      this.shieldActive = false;
    }
    this.player.shieldMesh.visible = this.shieldActive;
    this.emitHud();
  }

  private applyRenderStyle(style: 'low-poly' | 'realistic') {
    const isLowPoly = style === 'low-poly';
    this.envProps.setRenderStyle(style);
    this.renderer.toneMappingExposure = isLowPoly ? 1.14 : 1.06;

    this.vehicles.forEach((v) => {
      v.mats.bodyMat.clearcoat = isLowPoly ? 0.0 : 0.88;
      v.mats.bodyMat.roughness = isLowPoly ? 0.55 : 0.28;
      v.mats.tireMat.bumpScale = isLowPoly ? 0.01 : 0.045;
      v.mats.bodyMat.needsUpdate = true;
      v.mats.tireMat.needsUpdate = true;
    });

    this.scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh || obj === this.mountHighlightMesh) return;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      mats.forEach((m) => {
        if (m && 'flatShading' in m) {
          const std = m as THREE.MeshStandardMaterial;
          if (std.flatShading !== isLowPoly) {
            std.flatShading = isLowPoly;
            std.needsUpdate = true;
          }
        }
      });
    });
  }

  public updateSettings(partial: Partial<GraphicsSettings>) {
    const prevStyle = this.settings.renderStyle;
    this.settings = { ...this.settings, ...partial };
    if (partial.renderStyle && partial.renderStyle !== prevStyle) {
      this.applyRenderStyle(partial.renderStyle);
    }
    this.camera.fov = this.settings.fov;
    this.camera.updateProjectionMatrix();
    soundEngine.setVolume(this.settings.masterVolume);
    this.emitHud();
  }

  public respawnPlayer() {
    this.dead = false;
    this.deathReason = '';
    this.health = 100;
    this.hydration = 80;
    this.nutrition = 80;
    this.stamina = 100;
    this.shieldEnergy = 100;
    this.fireCooldown = 0;
    this.toggleShield(false);
    this.bodyTempC = 37.0;
    this.activeVehicle = null;
    this.player.x = -3;
    this.player.z = -4;
    this.player.vy = 0;
    this.player.y = groundHeightAt(-3, -4);
    this.player.group.visible = true;
    this.pushNotification('Stabilized at Red Rock Station. Watch your hydration and alien radar.', 'info');
    this.emitHud();
  }

  public exportSaveData(): AIMSavePayload {
    return {
      version: 1,
      savedAt: new Date().toISOString(),
      dayCount: this.dayCount,
      timeOfDayHours: this.timeOfDayHours,
      regionName: getRegionAt(this.player.x, this.player.z).name,
      player: {
        x: this.player.x,
        y: this.player.y,
        z: this.player.z,
        yaw: this.player.yaw,
        pitch: this.player.pitch,
        health: this.health,
        stamina: this.stamina,
        hydration: this.hydration,
        nutrition: this.nutrition,
        bodyTempC: this.bodyTempC,
        shieldEnergy: this.shieldEnergy,
      },
      equippedWeapon: this.equippedWeapon,
      unlockedWeapons: [...this.unlockedWeapons],
      energySubChargesUsed: this.energySubChargesUsed,
      alienDefeatedCount: this.alienDefeatedCount,
      inventory: this.inventory.map((s) => ({ ...s })),
      handBag: this.handBag.slice(0, MAX_HANDBAG_OBJECTS).map((o) => ({ ...o })),
      heldObject: this.heldObject ? { ...this.heldObject } : null,
      discoveredLandmarkIds: this.landmarks.filter((l) => l.discovered).map((l) => l.id),
      foundLoreLogIds: this.loreLogs.filter((l) => l.found).map((l) => l.id),
      pickedWorldObjectIds: this.worldObjects.filter((w) => w.picked).map((w) => w.id),
      collectedBeaconIds: this.beaconNodes.filter((b) => b.collected).map((b) => b.id),
      activeVehicleId: this.activeVehicle?.state.id ?? null,
      vehicles: this.vehicles.map((v) => ({
        id: v.state.id,
        x: v.state.x,
        z: v.state.z,
        rotationY: v.state.rotationY,
        fuel: v.state.fuel,
        hull: v.state.hull,
        headlightsOn: v.state.headlightsOn,
        paintId: v.state.paintId,
        upgrades: { ...v.state.upgrades },
        parts: { ...v.state.parts },
        cargoItems: v.cargoItems.map((c) => ({ ...c.object })),
      })),
    };
  }

  public importSaveData(save: AIMSavePayload) {
    this.started = true;
    this.dead = false;
    this.deathReason = '';
    this.paused = false;
    this.inspectedObject = null;

    this.dayCount = Math.max(1, save.dayCount || 1);
    this.timeOfDayHours = typeof save.timeOfDayHours === 'number' ? save.timeOfDayHours : 10.6;

    this.player.x = save.player.x;
    this.player.y = groundHeightAt(save.player.x, save.player.z, save.player.y);
    this.player.z = save.player.z;
    this.player.vy = 0;
    this.player.yaw = save.player.yaw ?? 0;
    this.player.pitch = save.player.pitch ?? 0;
    this.player.group.position.set(this.player.x, this.player.y, this.player.z);

    this.health = THREE.MathUtils.clamp(save.player.health ?? 100, 1, this.maxHealth);
    this.stamina = THREE.MathUtils.clamp(save.player.stamina ?? 100, 0, this.maxStamina);
    this.hydration = THREE.MathUtils.clamp(save.player.hydration ?? 80, 0, 100);
    this.nutrition = THREE.MathUtils.clamp(save.player.nutrition ?? 80, 0, 100);
    this.bodyTempC = save.player.bodyTempC ?? 37.0;
    this.shieldEnergy = THREE.MathUtils.clamp(save.player.shieldEnergy ?? 100, 0, 100);
    this.toggleShield(false);

    this.unlockedWeapons = Array.isArray(save.unlockedWeapons) && save.unlockedWeapons.length > 0
      ? [...save.unlockedWeapons]
      : ['arc_pistol', 'shock_baton'];
    this.equippedWeapon = this.unlockedWeapons.includes(save.equippedWeapon)
      ? save.equippedWeapon
      : 'arc_pistol';
    this.energySubChargesUsed = save.energySubChargesUsed ?? 0;
    this.alienDefeatedCount = save.alienDefeatedCount ?? 0;

    this.inventory = Array.isArray(save.inventory) ? save.inventory.map((s) => ({ ...s })) : [];
    this.handBag = Array.isArray(save.handBag)
      ? save.handBag.slice(0, MAX_HANDBAG_OBJECTS).map((o) => ({ ...o }))
      : [];
    this.setHeldObject(save.heldObject ? { ...save.heldObject } : null);

    const discoveredSet = new Set(save.discoveredLandmarkIds ?? []);
    this.landmarks.forEach((lm) => {
      lm.discovered = discoveredSet.has(lm.id);
    });

    const foundLogsSet = new Set(save.foundLoreLogIds ?? []);
    this.loreLogs.forEach((log) => {
      log.found = foundLogsSet.has(log.id);
    });

    const pickedSet = new Set(save.pickedWorldObjectIds ?? []);
    this.worldObjects.forEach((wo) => {
      wo.picked = pickedSet.has(wo.id);
      wo.mesh.visible = !wo.picked;
    });

    const collectedBeacons = new Set(save.collectedBeaconIds ?? []);
    this.beaconNodes.forEach((b) => {
      b.collected = collectedBeacons.has(b.id);
      b.mesh.visible = !b.collected;
    });

    this.activeVehicle = null;
    for (const savedVeh of save.vehicles ?? []) {
      const v = this.vehicles.find((veh) => veh.state.id === savedVeh.id);
      if (!v) continue;

      v.state.x = savedVeh.x;
      v.state.z = savedVeh.z;
      v.state.rotationY = savedVeh.rotationY;
      v.state.speedKmh = 0;
      v.vx = 0;
      v.vz = 0;
      v.state.fuel = savedVeh.fuel;
      v.state.hull = savedVeh.hull;
      v.state.headlightsOn = savedVeh.headlightsOn;
      v.state.paintId = savedVeh.paintId;
      v.state.upgrades = { ...savedVeh.upgrades };
      v.state.parts = { ...savedVeh.parts };

      const groundY = groundHeightAt(v.state.x, v.state.z);
      v.group.position.set(v.state.x, groundY, v.state.z);
      v.group.rotation.y = v.state.rotationY;

      applyVehicleVisualUpgrades(v);
      applyVehicleParts(v);

      // Rebuild cargo basket items
      while (v.cargoItems.length > 0) {
        const old = v.cargoItems.pop()!;
        v.cargoGroup.remove(old.mesh);
        old.mesh.traverse((o) => {
          if ((o as THREE.Mesh).isMesh) {
            (o as THREE.Mesh).geometry?.dispose();
          }
        });
      }

      const savedCargo = Array.isArray(savedVeh.cargoItems) ? savedVeh.cargoItems : [];
      savedCargo.forEach((obj, slotIdx) => {
        if (slotIdx >= v.cargoSlots.length) return;
        const mesh = buildPickableVisual(obj.data, this.textures, false);
        mesh.scale.setScalar(obj.data.kind === 'car_part' ? 0.56 : 0.85);
        mesh.position.copy(v.cargoSlots[slotIdx]);
        const entryId = `cargo_${this.partItemCounter++}`;
        mesh.traverse((o) => {
          if ((o as THREE.Mesh).isMesh) {
            o.userData.cargoVehicleId = v.state.id;
            o.userData.cargoEntryId = entryId;
          }
        });
        v.cargoGroup.add(mesh);
        v.cargoItems.push({
          id: entryId,
          object: { ...obj },
          slotIndex: slotIdx,
          mesh,
        });
      });
      v.state.cargoCount = v.cargoItems.length;

      if (save.activeVehicleId === v.state.id) {
        this.activeVehicle = v;
      }
    }

    this.player.group.visible = !this.activeVehicle && this.cameraMode === 'third-person';
    this.applyRenderStyle(this.settings.renderStyle);
    this.pushNotification(`Loaded expedition save (Day ${this.dayCount} · ${save.regionName}).`, 'loot');
    this.emitHud();
  }

  public buildFieldReportText(): string {
    const region = getRegionAt(this.player.x, this.player.z).name;
    const discovered = this.landmarks.filter((l) => l.discovered);
    const decoded = this.loreLogs.filter((l) => l.found);
    const lines: string[] = [
      '============================================================',
      'AIM — DESERT SURVIVAL EXPEDITION FIELD REPORT',
      `Exported: ${new Date().toLocaleString()}`,
      '============================================================',
      `Day: ${this.dayCount} | Region: ${region} | Position: (${Math.round(this.player.x)}, ${Math.round(this.player.z)})`,
      `Vitals: HP ${Math.round(this.health)}/${this.maxHealth} | Hydration ${Math.round(this.hydration)}% | Nutrition ${Math.round(this.nutrition)}%`,
      `Aliens Neutralized: ${this.alienDefeatedCount} | Energy Charges: ${this.getEnergyCellsCount()}`,
      '',
      `HAND BAG OBJECTS (${this.handBag.length}/${MAX_HANDBAG_OBJECTS}):`,
      ...(this.handBag.length > 0
        ? this.handBag.map((o, idx) => `  ${idx + 1}. ${o.label} (${o.categoryLabel})`)
        : ['  (Empty)']),
      '',
      'VEHICLES:',
      ...this.vehicles.map(
        (v) =>
          `  - ${v.state.name}: Fuel ${Math.round(v.state.fuel)}/${v.state.maxFuel}L | Hull ${Math.round(v.state.hull)}/${v.state.maxHull} | Basket ${v.state.cargoCount}/${v.state.maxCargo}`
      ),
      '',
      `DISCOVERED LOCATIONS (${discovered.length}/${this.landmarks.length}):`,
      ...(discovered.length > 0
        ? discovered.map((l) => `  - ${l.name} (${l.type}) — ${l.description}`)
        : ['  None yet']),
      '',
      `DECODED SIGNAL LOGS (${decoded.length}/${this.loreLogs.length}):`,
      ...(decoded.length > 0
        ? decoded.map((l) => `  [${l.title} @ ${l.location}]\n    ${l.text}`)
        : ['  None decoded yet']),
    ];
    return lines.join('\n');
  }

  // =========================================================================
  // INVENTORY, LOOT, AND VEHICLE CUSTOMIZATION ACTIONS
  // =========================================================================
  private addItem(itemId: string, qty: number) {
    const def = ITEM_CATALOG[itemId];
    if (!def) return;
    if (def.weaponId && !this.unlockedWeapons.includes(def.weaponId)) {
      this.unlockedWeapons.push(def.weaponId);
      this.equippedWeapon = def.weaponId;
      this.pushNotification(`Weapon unlocked: ${def.name}`, 'loot');
      return;
    }

    const existing = this.inventory.find((s) => s.itemId === itemId);
    if (existing) {
      existing.quantity = Math.min(def.maxStack * 3, existing.quantity + qty);
    } else {
      this.inventory.push({ itemId, quantity: qty });
    }
  }

  private consumeItemQuantity(itemId: string, qty: number): boolean {
    const slot = this.inventory.find((s) => s.itemId === itemId);
    if (!slot || slot.quantity < qty) return false;
    slot.quantity -= qty;
    if (slot.quantity <= 0) {
      this.inventory = this.inventory.filter((s) => s.itemId !== itemId);
    }
    return true;
  }

  public useInventoryItem(itemId: string) {
    const def = ITEM_CATALOG[itemId];
    if (!def) return;

    if (def.category === 'fuel') {
      const targetV = this.activeVehicle || this.getNearbyVehicle(7);
      if (!targetV) {
        this.pushNotification('Stand near or enter a vehicle to refuel it.', 'warn');
        return;
      }
      if (targetV.state.fuel >= targetV.state.maxFuel) {
        this.pushNotification(`${targetV.state.name} fuel tank is already full.`, 'info');
        return;
      }
      if (this.consumeItemQuantity(itemId, 1)) {
        targetV.state.fuel = Math.min(targetV.state.maxFuel, targetV.state.fuel + (def.effect?.fuel ?? 45));
        soundEngine.playRepair();
        this.pushNotification(`Refueled ${targetV.state.name}.`, 'loot');
      }
    } else if (def.category === 'repair') {
      const targetV = this.activeVehicle || this.getNearbyVehicle(7);
      if (!targetV) {
        this.pushNotification('Stand near or enter a vehicle to repair its hull.', 'warn');
        return;
      }
      if (targetV.state.hull >= targetV.state.maxHull) {
        this.pushNotification(`${targetV.state.name} hull is already at 100%.`, 'info');
        return;
      }
      if (this.consumeItemQuantity(itemId, 1)) {
        targetV.state.hull = Math.min(targetV.state.maxHull, targetV.state.hull + (def.effect?.hullRepair ?? 40));
        soundEngine.playRepair();
        this.pushNotification(`Repaired ${targetV.state.name} hull.`, 'loot');
      }
    } else if (def.effect && (def.effect.health || def.effect.hydration || def.effect.nutrition)) {
      if (this.consumeItemQuantity(itemId, 1)) {
        if (def.effect.health) this.health = Math.min(this.maxHealth, this.health + def.effect.health);
        if (def.effect.hydration) {
          this.hydration = Math.min(100, this.hydration + def.effect.hydration);
          this.bodyTempC = Math.max(36.8, this.bodyTempC - 0.6);
        }
        if (def.effect.nutrition) this.nutrition = Math.min(100, this.nutrition + def.effect.nutrition);
        soundEngine.playPickup();
        this.pushNotification(`Used ${def.name}.`, 'info');
      }
    }
    this.emitHud();
  }

  public dropInventoryItem(itemId: string) {
    this.consumeItemQuantity(itemId, 1);
    this.emitHud();
  }

  public applyVehicleUpgrade(vehicleId: string, slot: VehicleUpgradeSlot, tier: number) {
    const v = this.vehicles.find((veh) => veh.state.id === vehicleId);
    if (!v) return;

    const opt = VEHICLE_UPGRADE_CATALOG.find((o) => o.slot === slot && o.tier === tier);
    if (!opt) return;
    if (v.state.upgrades[slot] >= tier) return;
    if (tier === 2 && v.state.upgrades[slot] < 1) {
      this.pushNotification('Install Tier 1 upgrade first.', 'warn');
      return;
    }

    const scrapSlot = this.inventory.find((s) => s.itemId === 'scrap_metal');
    if (!scrapSlot || scrapSlot.quantity < opt.scrapCost) {
      this.pushNotification(`Requires ${opt.scrapCost} Salvaged Alloy.`, 'warn');
      return;
    }
    if (opt.requiredItemId) {
      const partSlot = this.inventory.find((s) => s.itemId === opt.requiredItemId);
      if (!partSlot || partSlot.quantity < 1) {
        const partName = ITEM_CATALOG[opt.requiredItemId]?.name ?? opt.requiredItemId;
        this.pushNotification(`Requires ${partName}. Search garages or bunkers.`, 'warn');
        return;
      }
    }

    this.consumeItemQuantity('scrap_metal', opt.scrapCost);
    if (opt.requiredItemId) {
      this.consumeItemQuantity(opt.requiredItemId, 1);
    }

    v.state.upgrades[slot] = tier;
    applyVehicleVisualUpgrades(v);
    soundEngine.playRepair();
    this.pushNotification(`Installed ${opt.name} on ${v.state.name}!`, 'loot');
    this.emitHud();
  }

  public setVehiclePaint(vehicleId: string, paintId: string) {
    const v = this.vehicles.find((veh) => veh.state.id === vehicleId);
    if (!v) return;
    v.state.paintId = paintId;
    applyVehicleVisualUpgrades(v);
    soundEngine.playPickup();
    this.emitHud();
  }

  private canAddToHandBag(): boolean {
    return this.handBag.length < MAX_HANDBAG_OBJECTS;
  }

  private pushToHandBag(obj: HandBagObject): boolean {
    if (this.handBag.length >= MAX_HANDBAG_OBJECTS) {
      this.pushNotification(
        `Hand Bag is full (${MAX_HANDBAG_OBJECTS}/${MAX_HANDBAG_OBJECTS})! Double-click an item in Bag [I] to remove one.`,
        'warn'
      );
      return false;
    }
    this.handBag.push(obj);
    return true;
  }

  public installCarPartFromBag(vehicleId: string, partItemId: string) {
    const v = this.vehicles.find((veh) => veh.state.id === vehicleId);
    const idx = this.handBag.findIndex((p) => p.id === partItemId && p.data.kind === 'car_part');
    if (!v || idx === -1) return;

    const bagObj = this.handBag[idx];
    if (bagObj.data.kind !== 'car_part') return;
    const partData = bagObj.data;
    this.handBag.splice(idx, 1);

    const prevVariant = v.state.parts[partData.slot];
    if (prevVariant !== 'none') {
      const prevObj = buildHandBagObjectFromData(
        `part_${this.partItemCounter++}`,
        { kind: 'car_part', slot: partData.slot, variant: prevVariant }
      );
      if (!this.pushToHandBag(prevObj)) {
        this.spawnObjectInFrontOfPlayer(prevObj);
      }
    }

    v.state.parts[partData.slot] = partData.variant;
    applyVehicleParts(v);
    soundEngine.playRepair();
    this.pushNotification(`Fitted ${bagObj.label} onto ${v.state.name}.`, 'loot');
    this.emitHud();
  }

  public craftAndInstallCarPart(
    vehicleId: string,
    slot: CarPartSlot,
    variant: Exclude<CarPartVariant, 'none'>
  ) {
    const v = this.vehicles.find((veh) => veh.state.id === vehicleId);
    if (!v) return;
    if (v.state.parts[slot] === variant) return;

    const scrapCost = variant === 'armored' ? 5 : variant === 'sport' ? 3 : 1;
    const scrapSlot = this.inventory.find((s) => s.itemId === 'scrap_metal');
    if (!scrapSlot || scrapSlot.quantity < scrapCost) {
      this.pushNotification(
        `Need ${scrapCost} Salvaged Alloy to fabricate ${formatCarPartLabel(slot, variant)}.`,
        'warn'
      );
      return;
    }
    this.consumeItemQuantity('scrap_metal', scrapCost);

    const prevVariant = v.state.parts[slot];
    if (prevVariant !== 'none') {
      const prevObj = buildHandBagObjectFromData(
        `part_${this.partItemCounter++}`,
        { kind: 'car_part', slot, variant: prevVariant }
      );
      if (!this.pushToHandBag(prevObj)) {
        this.spawnObjectInFrontOfPlayer(prevObj);
      }
    }

    v.state.parts[slot] = variant;
    applyVehicleParts(v);
    soundEngine.playRepair();
    this.pushNotification(`Fabricated & fitted ${formatCarPartLabel(slot, variant)}!`, 'loot');
    this.emitHud();
  }

  public removeCarPartToBag(vehicleId: string, slot: CarPartSlot) {
    const v = this.vehicles.find((veh) => veh.state.id === vehicleId);
    if (!v) return;
    const prevVariant = v.state.parts[slot];
    if (prevVariant === 'none') return;

    const obj = buildHandBagObjectFromData(
      `part_${this.partItemCounter++}`,
      { kind: 'car_part', slot, variant: prevVariant }
    );
    if (!this.canAddToHandBag()) {
      this.pushNotification(
        `Hand Bag full (${MAX_HANDBAG_OBJECTS}/12)! Remove an item or press [R] near the car to carry it in hands.`,
        'warn'
      );
      return;
    }

    v.state.parts[slot] = 'none';
    applyVehicleParts(v);
    this.pushToHandBag(obj);
    soundEngine.playPickup();
    this.pushNotification(`Removed ${obj.label} to Hand Bag (${this.handBag.length}/${MAX_HANDBAG_OBJECTS}).`, 'info');
    this.emitHud();
  }

  public equipCarPartInHands(partItemId: string) {
    this.holdFromHandBag(partItemId);
  }

  public holdFromHandBag(bagObjectId: string) {
    const idx = this.handBag.findIndex((p) => p.id === bagObjectId);
    if (idx === -1) return;
    const obj = this.handBag.splice(idx, 1)[0];
    if (this.heldObject) {
      if (!this.pushToHandBag(this.heldObject)) {
        this.spawnObjectInFrontOfPlayer(this.heldObject);
      }
    }
    this.setHeldObject(obj);
    soundEngine.playPickup();
    this.pushNotification(
      `Holding ${obj.label}. Place in pickup basket [E], place anywhere [G], or mount on car [E].`,
      'info'
    );
    this.emitHud();
  }

  public removeFromHandBagToWorld(bagObjectId: string) {
    const idx = this.handBag.findIndex((p) => p.id === bagObjectId);
    if (idx === -1) return;
    const obj = this.handBag.splice(idx, 1)[0];
    this.spawnObjectInFrontOfPlayer(obj);
    soundEngine.playPickup();
    this.pushNotification(
      `Removed ${obj.label} from Hand Bag (${this.handBag.length}/${MAX_HANDBAG_OBJECTS}).`,
      'info'
    );
    this.emitHud();
  }

  public useOrUnpackFromHandBag(bagObjectId: string) {
    const idx = this.handBag.findIndex((p) => p.id === bagObjectId);
    if (idx === -1) return;
    const obj = this.handBag[idx];
    if (obj.data.kind !== 'prop') return;

    this.handBag.splice(idx, 1);
    const items = obj.data.items;
    let appliedDirect = false;

    if (items.length === 1 && items[0].quantity === 1) {
      const def = ITEM_CATALOG[items[0].itemId];
      if (def?.effect && (def.effect.health || def.effect.hydration || def.effect.nutrition)) {
        if (def.effect.health) this.health = Math.min(this.maxHealth, this.health + def.effect.health);
        if (def.effect.hydration) {
          this.hydration = Math.min(100, this.hydration + def.effect.hydration);
          this.bodyTempC = Math.max(36.8, this.bodyTempC - 0.6);
        }
        if (def.effect.nutrition) this.nutrition = Math.min(100, this.nutrition + def.effect.nutrition);
        appliedDirect = true;
        this.pushNotification(`Used ${obj.label}.`, 'loot');
      } else if (def?.category === 'fuel') {
        const targetV = this.activeVehicle || this.getNearbyVehicle(7);
        if (targetV && targetV.state.fuel < targetV.state.maxFuel) {
          targetV.state.fuel = Math.min(targetV.state.maxFuel, targetV.state.fuel + (def.effect?.fuel ?? 45));
          appliedDirect = true;
          this.pushNotification(`Refueled ${targetV.state.name} from ${obj.label}.`, 'loot');
        }
      } else if (def?.category === 'repair') {
        const targetV = this.activeVehicle || this.getNearbyVehicle(7);
        if (targetV && targetV.state.hull < targetV.state.maxHull) {
          targetV.state.hull = Math.min(targetV.state.maxHull, targetV.state.hull + (def.effect?.hullRepair ?? 40));
          appliedDirect = true;
          this.pushNotification(`Repaired ${targetV.state.name} with ${obj.label}.`, 'loot');
        }
      }
    }

    if (!appliedDirect) {
      items.forEach((it) => this.addItem(it.itemId, it.quantity));
      const names = items
        .map((it) => `${it.quantity}x ${ITEM_CATALOG[it.itemId]?.name ?? it.itemId}`)
        .join(', ');
      this.pushNotification(`Unpacked ${obj.label}: ${names}`, 'loot');
    }

    soundEngine.playPickup();
    this.emitHud();
  }

  public stowHeldPartToBag() {
    if (!this.heldObject) return;
    const stowed = this.heldObject;
    if (!this.pushToHandBag(stowed)) {
      this.emitHud();
      return;
    }
    this.setHeldObject(null);
    soundEngine.playPickup();
    this.pushNotification(
      `Stored ${stowed.label} in Hand Bag (${this.handBag.length}/${MAX_HANDBAG_OBJECTS}).`,
      'loot'
    );
    this.emitHud();
  }

  private setHeldObject(obj: HandBagObject | null) {
    if (this.heldObjectMeshGroup) {
      this.scene.remove(this.heldObjectMeshGroup);
      this.heldObjectMeshGroup.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) {
          (o as THREE.Mesh).geometry?.dispose();
        }
      });
      this.heldObjectMeshGroup = null;
    }
    this.heldObject = obj;
    if (obj) {
      const grp = buildPickableVisual(obj.data, this.textures, false);
      grp.scale.setScalar(obj.data.kind === 'car_part' ? 0.38 : 0.72);
      this.scene.add(grp);
      this.heldObjectMeshGroup = grp;
    }
  }

  private spawnObjectInFrontOfPlayer(obj: HandBagObject) {
    const fwdX = -Math.sin(this.player.yaw);
    const fwdZ = -Math.cos(this.player.yaw);
    const dropX = this.player.x + fwdX * 1.9;
    const dropZ = this.player.z + fwdZ * 1.9;
    const node = createWorldObjectNode(this.scene, this.textures, {
      id: `${obj.id}_${this.partItemCounter++}`,
      label: obj.label,
      subtitle: obj.subtitle,
      categoryLabel: obj.categoryLabel,
      data: obj.data,
      x: dropX,
      z: dropZ,
      rotY: this.player.yaw,
    });
    this.worldObjects.push(node);
  }

  private getSurfacePlacementPoint(): { x: number; y: number; z: number } {
    this.raycaster.setFromCamera(_centerNdc, this.camera);
    this.raycaster.far = 5.6;

    // Collect world meshes excluding player rig, held object, mount highlight, sky dome
    const candidates: THREE.Object3D[] = [];
    for (const child of this.scene.children) {
      if (
        child === this.player.group ||
        child === this.heldObjectMeshGroup ||
        child === this.mountHighlightMesh ||
        child === this.sky.skyMesh
      ) {
        continue;
      }
      if (this.vehicles.some((v) => v.group === child)) continue;
      candidates.push(child);
    }

    const hits = this.raycaster.intersectObjects(candidates, true);
    for (const hit of hits) {
      if (hit.distance < 0.8) continue;
      if (hit.face && hit.face.normal.y < 0.35) continue; // Only reasonably flat surfaces
      return { x: hit.point.x, y: hit.point.y, z: hit.point.z };
    }

    const fwdX = -Math.sin(this.player.yaw);
    const fwdZ = -Math.cos(this.player.yaw);
    const x = this.player.x + fwdX * 2.0;
    const z = this.player.z + fwdZ * 2.0;
    return { x, y: groundHeightAt(x, z, this.player.y), z };
  }

  public placeHeldPartOnGround() {
    this.placeHeldObjectSmart();
  }

  public placeHeldObjectSmart() {
    if (!this.heldObject) return;

    // If aiming directly at a vehicle's cargo basket, set it inside the pickup basket!
    const aimedBasket = this.findAimedVehicleBasket();
    if (aimedBasket) {
      this.placeHeldObjectInVehicleBasket(aimedBasket);
      return;
    }

    const pt = this.getSurfacePlacementPoint();
    const obj = this.heldObject;
    const node = createWorldObjectNode(this.scene, this.textures, {
      id: `${obj.id}_${this.partItemCounter++}`,
      label: obj.label,
      subtitle: obj.subtitle,
      categoryLabel: obj.categoryLabel,
      data: obj.data,
      x: pt.x,
      y: pt.y,
      z: pt.z,
      rotY: this.player.yaw,
    });
    this.worldObjects.push(node);
    this.setHeldObject(null);
    soundEngine.playPickup();
    this.pushNotification(`Placed ${obj.label}.`, 'info');
    this.emitHud();
  }

  public placeHeldInNearbyPickupBasket() {
    if (!this.heldObject) return;
    const basketVeh = this.findAimedVehicleBasket() || this.getNearbyVehicle(5.0);
    if (!basketVeh) return;
    this.placeHeldObjectInVehicleBasket(basketVeh);
  }

  private placeHeldObjectInVehicleBasket(veh: VehicleInstance) {
    if (!this.heldObject) return;
    const usedIndices = new Set(veh.cargoItems.map((c) => c.slotIndex));
    let freeSlotIdx = -1;
    for (let i = 0; i < veh.cargoSlots.length; i++) {
      if (!usedIndices.has(i)) {
        freeSlotIdx = i;
        break;
      }
    }

    if (freeSlotIdx === -1) {
      this.pushNotification(
        `${veh.state.name} basket is full (${veh.cargoItems.length}/${veh.cargoSlots.length})!`,
        'warn'
      );
      return;
    }

    const obj = this.heldObject;
    const mesh = buildPickableVisual(obj.data, this.textures, false);
    const scale = obj.data.kind === 'car_part' ? 0.56 : 0.85;
    mesh.scale.setScalar(scale);
    const slotPos = veh.cargoSlots[freeSlotIdx];
    mesh.position.copy(slotPos);

    const entryId = `cargo_${this.partItemCounter++}`;
    mesh.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        o.userData.cargoVehicleId = veh.state.id;
        o.userData.cargoEntryId = entryId;
      }
    });

    veh.cargoGroup.add(mesh);
    const entry: VehicleCargoEntry = {
      id: entryId,
      object: obj,
      slotIndex: freeSlotIdx,
      mesh,
    };
    veh.cargoItems.push(entry);
    veh.state.cargoCount = veh.cargoItems.length;

    this.setHeldObject(null);
    soundEngine.playRepair();
    this.pushNotification(
      `Loaded ${obj.label} into ${veh.state.name} basket (${veh.state.cargoCount}/${veh.state.maxCargo}).`,
      'loot'
    );
    this.emitHud();
  }

  private removeCargoEntryFromVehicle(veh: VehicleInstance, entryId: string): HandBagObject | null {
    const idx = veh.cargoItems.findIndex((c) => c.id === entryId);
    if (idx === -1) return null;
    const entry = veh.cargoItems.splice(idx, 1)[0];
    veh.cargoGroup.remove(entry.mesh);
    entry.mesh.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        (o as THREE.Mesh).geometry?.dispose();
      }
    });
    veh.state.cargoCount = veh.cargoItems.length;
    return entry.object;
  }

  private findAimedVehicleBasket(): VehicleInstance | null {
    const nearVeh = this.getNearbyVehicle(5.2);
    if (!nearVeh) return null;
    this.raycaster.setFromCamera(_centerNdc, this.camera);
    this.raycaster.far = 5.5;
    const hits = this.raycaster.intersectObject(nearVeh.cargoProxy, false);
    if (hits.length > 0) return nearVeh;
    return null;
  }

  private findTargetCargoObject(
    ndc: THREE.Vector2 = _centerNdc,
    maxDist = 4.8
  ): { vehicle: VehicleInstance; entry: VehicleCargoEntry } | null {
    this.raycaster.setFromCamera(ndc, this.camera);
    this.raycaster.far = maxDist + 1.2;

    const cargoMeshes: THREE.Object3D[] = [];
    for (const v of this.vehicles) {
      if (Math.hypot(v.state.x - this.player.x, v.state.z - this.player.z) > maxDist + 3.5) continue;
      for (const c of v.cargoItems) {
        cargoMeshes.push(c.mesh);
      }
    }
    if (cargoMeshes.length === 0) return null;

    const hits = this.raycaster.intersectObjects(cargoMeshes, true);
    if (hits.length > 0) {
      const vId = hits[0].object.userData.cargoVehicleId;
      const eId = hits[0].object.userData.cargoEntryId;
      const v = this.vehicles.find((veh) => veh.state.id === vId);
      const entry = v?.cargoItems.find((c) => c.id === eId);
      if (v && entry) {
        return { vehicle: v, entry };
      }
    }
    return null;
  }

  private findTargetWorldObject(
    ndc: THREE.Vector2 = _centerNdc,
    maxDist = 4.6
  ): WorldObjectNode | null {
    this.raycaster.setFromCamera(ndc, this.camera);
    this.raycaster.far = maxDist + 1.0;

    const meshes: THREE.Object3D[] = [];
    for (const wo of this.worldObjects) {
      if (!wo.picked && Math.hypot(wo.x - this.player.x, wo.z - this.player.z) < maxDist + 2.5) {
        meshes.push(wo.mesh);
      }
    }
    if (meshes.length > 0) {
      const hits = this.raycaster.intersectObjects(meshes, true);
      if (hits.length > 0) {
        const hitId = hits[0].object.userData.worldObjectId;
        const found = this.worldObjects.find((wo) => !wo.picked && wo.id === hitId);
        if (found && Math.hypot(found.x - this.player.x, found.z - this.player.z) < maxDist) {
          return found;
        }
      }
    }

    if (ndc === _centerNdc) {
      let best: WorldObjectNode | null = null;
      let bestD = 3.0;
      for (const wo of this.worldObjects) {
        if (wo.picked) continue;
        const d = Math.hypot(wo.x - this.player.x, wo.z - this.player.z);
        if (d < bestD) {
          bestD = d;
          best = wo;
        }
      }
      return best;
    }
    return null;
  }

  private openInspectedObject(
    targetType: 'world' | 'cargo' | 'held',
    obj: HandBagObject,
    screenX: number,
    screenY: number,
    vehicleId?: string
  ) {
    if (document.pointerLockElement) {
      document.exitPointerLock();
    }
    const nearVeh = this.getNearbyVehicle(5.0);
    const canMountOnCar = Boolean(obj.data.kind === 'car_part' && nearVeh);
    const canPlaceInPickup = Boolean(nearVeh && nearVeh.state.cargoCount < nearVeh.state.maxCargo);

    this.inspectedObject = {
      targetType,
      objectId: obj.id,
      vehicleId,
      label: obj.label,
      subtitle: obj.subtitle,
      categoryLabel: obj.categoryLabel,
      screenX,
      screenY,
      canMountOnCar,
      nearVehicleName: nearVeh?.state.name,
      canPlaceInPickup,
      nearPickupName: nearVeh?.state.name,
      canUnpack: obj.data.kind === 'prop',
    };
    this.emitHud();
  }

  public inspectHeldObject(screenX?: number, screenY?: number) {
    if (!this.heldObject) return;
    const x = screenX ?? window.innerWidth / 2;
    const y = screenY ?? window.innerHeight * 0.72;
    this.openInspectedObject('held', this.heldObject, x, y);
  }

  public closeInspectedObject() {
    this.inspectedObject = null;
    this.emitHud();
  }

  public storeInspectedInHandBag() {
    const insp = this.inspectedObject;
    if (!insp) return;

    if (!this.canAddToHandBag()) {
      this.pushNotification(
        `Hand Bag is full (${MAX_HANDBAG_OBJECTS}/${MAX_HANDBAG_OBJECTS})! Double-click an item in Bag [I] to remove one.`,
        'warn'
      );
      this.inspectedObject = null;
      this.emitHud();
      return;
    }

    if (insp.targetType === 'held' && this.heldObject) {
      const stowed = this.heldObject;
      this.pushToHandBag(stowed);
      this.setHeldObject(null);
      this.inspectedObject = null;
      soundEngine.playPickup();
      this.pushNotification(
        `Stored ${stowed.label} in Hand Bag (${this.handBag.length}/${MAX_HANDBAG_OBJECTS}).`,
        'loot'
      );
      this.emitHud();
      return;
    }

    if (insp.targetType === 'cargo' && insp.vehicleId) {
      const veh = this.vehicles.find((v) => v.state.id === insp.vehicleId);
      if (veh) {
        const removed = this.removeCargoEntryFromVehicle(veh, insp.objectId);
        if (removed) {
          this.pushToHandBag(removed);
          soundEngine.playPickup();
          this.pushNotification(
            `Stored ${removed.label} in Hand Bag (${this.handBag.length}/${MAX_HANDBAG_OBJECTS}).`,
            'loot'
          );
        }
      }
      this.inspectedObject = null;
      this.emitHud();
      return;
    }

    if (insp.targetType === 'world') {
      const node = this.worldObjects.find((wo) => !wo.picked && wo.id === insp.objectId);
      if (node) {
        node.picked = true;
        node.mesh.visible = false;
        const bagObj = buildHandBagObjectFromData(node.id, node.data, node.label);
        this.pushToHandBag(bagObj);
        soundEngine.playPickup();
        this.pushNotification(
          `Stored ${bagObj.label} in Hand Bag (${this.handBag.length}/${MAX_HANDBAG_OBJECTS}).`,
          'loot'
        );
      }
      this.inspectedObject = null;
      this.emitHud();
    }
  }

  public pickUpInspectedObject() {
    const insp = this.inspectedObject;
    if (!insp) return;

    let pickedObj: HandBagObject | null = null;

    if (insp.targetType === 'cargo' && insp.vehicleId) {
      const veh = this.vehicles.find((v) => v.state.id === insp.vehicleId);
      if (veh) {
        pickedObj = this.removeCargoEntryFromVehicle(veh, insp.objectId);
      }
    } else if (insp.targetType === 'world') {
      const node = this.worldObjects.find((wo) => !wo.picked && wo.id === insp.objectId);
      if (node) {
        node.picked = true;
        node.mesh.visible = false;
        pickedObj = buildHandBagObjectFromData(node.id, node.data, node.label);
      }
    }

    if (pickedObj) {
      if (this.heldObject) {
        if (!this.pushToHandBag(this.heldObject)) {
          this.spawnObjectInFrontOfPlayer(this.heldObject);
        }
      }
      this.setHeldObject(pickedObj);
      soundEngine.playPickup();
      this.pushNotification(
        `Picked up ${pickedObj.label}. Place in pickup basket [E] or anywhere [G].`,
        'loot'
      );
    }

    this.inspectedObject = null;
    this.emitHud();
  }

  public unpackInspectedObject() {
    const insp = this.inspectedObject;
    if (!insp) return;

    let propObj: HandBagObject | null = null;
    if (insp.targetType === 'held' && this.heldObject?.data.kind === 'prop') {
      propObj = this.heldObject;
      this.setHeldObject(null);
    } else if (insp.targetType === 'cargo' && insp.vehicleId) {
      const veh = this.vehicles.find((v) => v.state.id === insp.vehicleId);
      if (veh) propObj = this.removeCargoEntryFromVehicle(veh, insp.objectId);
    } else if (insp.targetType === 'world') {
      const node = this.worldObjects.find((wo) => !wo.picked && wo.id === insp.objectId);
      if (node && node.data.kind === 'prop') {
        node.picked = true;
        node.mesh.visible = false;
        propObj = buildHandBagObjectFromData(node.id, node.data, node.label);
      }
    }

    if (propObj && propObj.data.kind === 'prop') {
      propObj.data.items.forEach((it) => this.addItem(it.itemId, it.quantity));
      const names = propObj.data.items
        .map((it) => `${it.quantity}x ${ITEM_CATALOG[it.itemId]?.name ?? it.itemId}`)
        .join(', ');
      soundEngine.playPickup();
      this.pushNotification(`Collected: ${names}`, 'loot');
    }

    this.inspectedObject = null;
    this.emitHud();
  }

  private findAimedCarMount(veh: VehicleInstance): CarPartSlot | null {
    this.raycaster.setFromCamera(_centerNdc, this.camera);
    this.raycaster.far = 5.2;
    const hits = this.raycaster.intersectObjects(veh.mountProxies, false);
    if (hits.length > 0) {
      const slot = hits[0].object.userData.mountSlot as CarPartSlot | undefined;
      if (slot) return slot;
    }
    return null;
  }

  private detachAimedVehiclePart() {
    if (this.heldObject) {
      this.pushNotification('Already holding an object! Place [G], store [B], or load in pickup [E] first.', 'warn');
      return;
    }
    const nearVeh = this.getNearbyVehicle(4.8);
    if (!nearVeh) return;

    let targetSlot = this.findAimedCarMount(nearVeh);
    if (!targetSlot || nearVeh.state.parts[targetSlot] === 'none') {
      const removable: CarPartSlot[] = [
        'bonnet',
        'door_left',
        'door_right',
        'front_bumper',
        'seat_passenger',
        'seat_driver',
        'engine_block',
        'wheels',
      ];
      targetSlot = removable.find((s) => nearVeh.state.parts[s] !== 'none') ?? null;
    }
    if (!targetSlot) return;

    const variant = nearVeh.state.parts[targetSlot];
    if (variant === 'none') return;

    nearVeh.state.parts[targetSlot] = 'none';
    applyVehicleParts(nearVeh);
    const paintHex = VEHICLE_PAINT_OPTIONS.find((p) => p.id === nearVeh.state.paintId)?.hex;
    const obj = buildHandBagObjectFromData(`part_${this.partItemCounter++}`, {
      kind: 'car_part',
      slot: targetSlot,
      variant,
      paintHex,
    });
    this.setHeldObject(obj);
    soundEngine.playRepair();
    this.pushNotification(`Detached ${obj.label} from ${nearVeh.state.name}.`, 'info');
    this.emitHud();
  }

  // =========================================================================
  // INTERACTIONS & COMBAT
  // =========================================================================
  private getNearbyVehicle(maxDist = 4.5): VehicleInstance | null {
    let best: VehicleInstance | null = null;
    let bestD = maxDist;
    for (const v of this.vehicles) {
      const d = Math.hypot(v.state.x - this.player.x, v.state.z - this.player.z);
      if (d < bestD) {
        bestD = d;
        best = v;
      }
    }
    return best;
  }

  private getCurrentInteraction(): InteractionPrompt | null {
    if (this.activeVehicle) {
      return {
        id: this.activeVehicle.state.id,
        label: `Exit ${this.activeVehicle.state.name}`,
        sublabel: 'Press [E] to step out · [U] Modify Car',
        kind: 'vehicle',
      };
    }

    const nearVeh = this.getNearbyVehicle(4.9);
    const aimedBasket = this.findAimedVehicleBasket();

    if (this.heldObject) {
      if (aimedBasket) {
        return {
          id: `${aimedBasket.state.id}_basket`,
          label: `Put ${this.heldObject.label} in ${aimedBasket.state.name} Basket`,
          sublabel: `Press [E] or [G] to load (${aimedBasket.state.cargoCount}/${aimedBasket.state.maxCargo}) · Double-click to store in Hand Bag`,
          kind: 'pickup_cargo',
        };
      }
      if (this.heldObject.data.kind === 'car_part' && nearVeh) {
        const slotLabel = CAR_PART_SLOT_META[this.heldObject.data.slot].label;
        return {
          id: `${nearVeh.state.id}_${this.heldObject.data.slot}`,
          label: `Set ${this.heldObject.label} (${slotLabel})`,
          sublabel: `Press [E] to mount on ${nearVeh.state.name} · [G] Place anywhere · [B] Hand Bag`,
          kind: 'car_mount',
        };
      }
      if (nearVeh) {
        return {
          id: `${nearVeh.state.id}_basket_near`,
          label: `Load ${this.heldObject.label} into ${nearVeh.state.name} Basket`,
          sublabel: `Press [E] to place in truck bed (${nearVeh.state.cargoCount}/${nearVeh.state.maxCargo}) · [G] Place on ground`,
          kind: 'pickup_cargo',
        };
      }
    }

    // Check objects sitting inside pickup basket / cargo bed first if aimed directly
    const aimedCargo = this.findTargetCargoObject(_centerNdc);
    if (aimedCargo) {
      return {
        id: aimedCargo.entry.id,
        label: `Pick up ${aimedCargo.entry.object.label} (from ${aimedCargo.vehicle.state.name})`,
        sublabel: '[E] Hold in hands · Double-click to Store in Hand Bag (Max 12)',
        kind: 'pickup_cargo',
      };
    }

    // Check realistic 3D world objects
    const nearObj = this.findTargetWorldObject(_centerNdc);
    if (nearObj) {
      return {
        id: nearObj.id,
        label: `Pick up ${nearObj.label}`,
        sublabel: '[E] Hold in hands · Double-click to Store in Hand Bag (Max 12)',
        kind: nearObj.data.kind === 'car_part' ? 'car_part' : 'world_object',
      };
    }

    // Check nearby uncollected signal beacons
    let bestBeacon: LootNode | null = null;
    let bestBD = 3.2;
    for (const node of this.beaconNodes) {
      if (node.collected) continue;
      const d = Math.hypot(node.x - this.player.x, node.z - this.player.z);
      if (d < bestBD) {
        bestBD = d;
        bestBeacon = node;
      }
    }
    if (bestBeacon) {
      return {
        id: bestBeacon.id,
        label: `Inspect ${bestBeacon.label}`,
        sublabel: 'Press [E] to decode signal log',
        kind: 'beacon',
      };
    }

    if (nearVeh) {
      const aimedSlot = this.findAimedCarMount(nearVeh);
      const detachHint =
        aimedSlot && nearVeh.state.parts[aimedSlot] !== 'none'
          ? ` · [R] Detach ${CAR_PART_SLOT_META[aimedSlot].shortLabel}`
          : ' · [R] Detach Part';
      return {
        id: nearVeh.state.id,
        label: `Drive ${nearVeh.state.name}`,
        sublabel: `Fuel ${Math.round(nearVeh.state.fuel)}% · Basket ${nearVeh.state.cargoCount}/${nearVeh.state.maxCargo}${detachHint} · [U] Modify`,
        kind: 'vehicle',
      };
    }
    return null;
  }

  private isPointBlockedByColliders(x: number, y: number, z: number, radius = 0.55): boolean {
    for (const c of this.colliders) {
      if (y > c.maxY - 0.1) continue;
      if (
        x + radius > c.minX &&
        x - radius < c.maxX &&
        z + radius > c.minZ &&
        z - radius < c.maxZ
      ) {
        return true;
      }
    }
    return false;
  }

  private interact() {
    if (this.activeVehicle) {
      const veh = this.activeVehicle;
      const cosR = Math.cos(veh.state.rotationY);
      const sinR = Math.sin(veh.state.rotationY);
      const refY = veh.group.position.y;
      const candidates = [
        { x: veh.state.x - cosR * 2.5, z: veh.state.z + sinR * 2.5 },
        { x: veh.state.x + cosR * 2.5, z: veh.state.z - sinR * 2.5 },
        { x: veh.state.x - sinR * 3.4, z: veh.state.z - cosR * 3.4 },
        { x: veh.state.x + sinR * 3.4, z: veh.state.z + cosR * 3.4 },
        { x: veh.state.x, z: veh.state.z },
      ];
      let chosen = candidates[0];
      for (const cand of candidates) {
        const candY = groundHeightAt(cand.x, cand.z, refY);
        if (!this.isPointBlockedByColliders(cand.x, candY, cand.z)) {
          chosen = cand;
          break;
        }
      }
      this.player.x = chosen.x;
      this.player.z = chosen.z;
      this.player.vy = 0;
      this.player.y = groundHeightAt(chosen.x, chosen.z, refY);
      this.player.group.visible = this.cameraMode === 'third-person';
      this.activeVehicle = null;
      soundEngine.playPickup();
      this.emitHud();
      return;
    }

    // 1. If holding an object & aiming at pickup basket OR holding a non-car-part near vehicle -> place into pickup basket!
    const aimedBasket = this.findAimedVehicleBasket();
    if (this.heldObject && aimedBasket) {
      this.placeHeldObjectInVehicleBasket(aimedBasket);
      return;
    }

    // 2. If holding a car part & standing near a vehicle -> mount onto car slot!
    const nearVeh = this.getNearbyVehicle(4.9);
    if (this.heldObject && nearVeh) {
      if (this.heldObject.data.kind === 'car_part') {
        const part = this.heldObject.data;
        const partLabel = this.heldObject.label;
        const prevVariant = nearVeh.state.parts[part.slot];
        if (prevVariant !== 'none') {
          const prevObj = buildHandBagObjectFromData(
            `part_${this.partItemCounter++}`,
            { kind: 'car_part', slot: part.slot, variant: prevVariant }
          );
          if (!this.pushToHandBag(prevObj)) {
            this.spawnObjectInFrontOfPlayer(prevObj);
          }
        }
        nearVeh.state.parts[part.slot] = part.variant;
        applyVehicleParts(nearVeh);
        this.setHeldObject(null);
        soundEngine.playRepair();
        this.pushNotification(`Mounted ${partLabel} onto ${nearVeh.state.name}!`, 'loot');
        this.emitHud();
        return;
      } else {
        this.placeHeldObjectInVehicleBasket(nearVeh);
        return;
      }
    }

    // 3. Pick up object sitting in a pickup basket
    const aimedCargo = this.findTargetCargoObject(_centerNdc);
    if (aimedCargo) {
      const removed = this.removeCargoEntryFromVehicle(aimedCargo.vehicle, aimedCargo.entry.id);
      if (removed) {
        if (this.heldObject) {
          if (!this.pushToHandBag(this.heldObject)) {
            this.spawnObjectInFrontOfPlayer(this.heldObject);
          }
        }
        this.setHeldObject(removed);
        soundEngine.playPickup();
        this.pushNotification(`Picked up ${removed.label} from ${aimedCargo.vehicle.state.name}.`, 'loot');
        this.emitHud();
        return;
      }
    }

    // 4. Pick up realistic 3D world object
    const nearObj = this.findTargetWorldObject(_centerNdc);
    if (nearObj) {
      nearObj.picked = true;
      nearObj.mesh.visible = false;
      const obj = buildHandBagObjectFromData(nearObj.id, nearObj.data, nearObj.label);
      if (this.heldObject) {
        if (!this.pushToHandBag(this.heldObject)) {
          this.spawnObjectInFrontOfPlayer(this.heldObject);
        }
      }
      this.setHeldObject(obj);
      soundEngine.playPickup();
      this.pushNotification(
        `Picked up ${obj.label}. Put in pickup basket [E], place anywhere [G], or double-click for Hand Bag.`,
        'loot'
      );
      this.emitHud();
      return;
    }

    // 5. Beacon check
    let bestBeacon: LootNode | null = null;
    let bestBD = 3.2;
    for (const node of this.beaconNodes) {
      if (node.collected) continue;
      const d = Math.hypot(node.x - this.player.x, node.z - this.player.z);
      if (d < bestBD) {
        bestBD = d;
        bestBeacon = node;
      }
    }
    if (bestBeacon) {
      bestBeacon.collected = true;
      bestBeacon.mesh.visible = false;
      bestBeacon.items.forEach((it) => this.addItem(it.itemId, it.quantity));
      const names = bestBeacon.items
        .map((it) => `${it.quantity}x ${ITEM_CATALOG[it.itemId]?.name ?? it.itemId}`)
        .join(', ');
      this.pushNotification(`Collected: ${names}`, 'loot');

      if (bestBeacon.beaconId) {
        const log = this.loreLogs.find((l) => l.id === bestBeacon!.beaconId);
        if (log && !log.found) {
          log.found = true;
          this.pushNotification(`Signal Log Decoded: ${log.title}`, 'info');
        }
      }
      soundEngine.playPickup();
      this.emitHud();
      return;
    }

    // 6. Enter nearby vehicle (automatically stows held object safely into Hand Bag or pickup basket)
    const enterVeh = this.getNearbyVehicle(4.4);
    if (enterVeh) {
      if (this.heldObject) {
        if (!this.pushToHandBag(this.heldObject)) {
          this.spawnObjectInFrontOfPlayer(this.heldObject);
        }
        this.setHeldObject(null);
      }
      this.activeVehicle = enterVeh;
      this.player.group.visible = false;
      this.toggleShield(false);
      soundEngine.playRepair();
      this.pushNotification(`Entered ${enterVeh.state.name}. WASD to drive, Space brake, L lights.`, 'info');
      this.emitHud();
    }
  }

  private getEnergyCellsCount(): number {
    const slot = this.inventory.find((s) => s.itemId === 'energy_cell');
    if (!slot || slot.quantity <= 0) return 0;
    return Math.max(0, slot.quantity * 20 - this.energySubChargesUsed);
  }

  private tryFireWeapon() {
    if (this.fireCooldown > 0) return;
    const weapon = WEAPONS[this.equippedWeapon];
    this.fireCooldown = 1 / weapon.fireRate;

    if (weapon.id === 'shock_baton') {
      soundEngine.playWeaponFire('shock_baton');
      // Melee cone hit check
      const fwdX = -Math.sin(this.player.yaw);
      const fwdZ = -Math.cos(this.player.yaw);
      for (const a of this.aliens) {
        if (a.dead) continue;
        const dx = a.x - this.player.x;
        const dz = a.z - this.player.z;
        const dist = Math.hypot(dx, dz);
        if (dist <= weapon.range) {
          const dot = (dx * fwdX + dz * fwdZ) / Math.max(0.01, dist);
          if (dot > 0.35 || dist < 1.6) {
            this.damageAlien(a, weapon.damage);
          }
        }
      }
      return;
    }

    const totalCharges = this.getEnergyCellsCount();
    if (totalCharges <= 0) {
      this.energySubChargesUsed = 0;
      this.pushNotification('Out of Arc Energy Cells! Switch to [3] Shock Wrench.', 'warn');
      return;
    }

    // Deterministic charge consumption: 20 charges per energy_cell
    this.energySubChargesUsed += weapon.energyCost;
    while (this.energySubChargesUsed >= 20) {
      this.energySubChargesUsed -= 20;
      if (!this.consumeItemQuantity('energy_cell', 1)) {
        this.energySubChargesUsed = 0;
        break;
      }
    }
    if (!this.inventory.some((s) => s.itemId === 'energy_cell')) {
      this.energySubChargesUsed = 0;
    }

    soundEngine.playWeaponFire(weapon.id);

    // Spawn 3D plasma bolt along camera aim direction
    const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();
    const startX = this.player.x + dir.x * 0.8;
    const startY = this.player.y + 1.48 + dir.y * 0.4;
    const startZ = this.player.z + dir.z * 0.8;

    const bolt = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 8, 8),
      new THREE.MeshBasicMaterial({ color: weapon.color })
    );
    bolt.position.set(startX, startY, startZ);
    this.scene.add(bolt);

    this.projectiles.push({
      mesh: bolt,
      x: startX,
      y: startY,
      z: startZ,
      vx: dir.x * weapon.projectileSpeed,
      vy: dir.y * weapon.projectileSpeed,
      vz: dir.z * weapon.projectileSpeed,
      life: weapon.range / weapon.projectileSpeed,
      damage: weapon.damage,
    });
  }

  private damageAlien(a: AlienEntity, dmg: number) {
    a.hp -= dmg;
    a.hitFlash = 0.12;
    a.state = 'chase';
    this.hitMarkerAt = performance.now();
    soundEngine.playAlienSound('hit');
  }

  private pushNotification(text: string, tone: 'info' | 'warn' | 'loot') {
    this.notifications = [
      ...this.notifications.slice(-3),
      { id: this.notifCounter++, text, tone },
    ];
    this.emitHud();
  }

  // =========================================================================
  // MAIN SIMULATION & RENDER LOOP
  // =========================================================================
  private tick = () => {
    if (this.disposed) return;

    const rawDt = this.clock.getDelta();
    const dt = Math.min(0.05, Math.max(0.001, rawDt));

    if (!this.paused && !this.dead) {
      this.updateSimulation(dt);
    } else {
      // Gentle cinematic camera orbit on title screen
      if (!this.started) {
        this.elapsedSec += dt;
        const angle = this.elapsedSec * 0.12;
        this.camera.position.set(
          -8 + Math.cos(angle) * 20,
          groundHeightAt(-8, -12) + 7.5,
          -12 + Math.sin(angle) * 20
        );
        this.camera.lookAt(-12, groundHeightAt(-12, -14) + 1.5, -14);
        this.sky.update(this.timeOfDayHours, this.elapsedSec, -10, -14, this.scene, this.settings.viewDistance, this.settings.shadows);
      }
      soundEngine.updateAmbience(0.2, false, 0, true);
    }

    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || !gl.fenceSync) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private updateSimulation(dt: number) {
    if (!this.started) return;

    this.elapsedSec += dt;
    if (this.fireCooldown > 0) this.fireCooldown -= dt;

    // 1. Day/Night Cycle (1 full desert day = 16 real minutes)
    this.timeOfDayHours += dt * (24 / 960);
    if (this.timeOfDayHours >= 24) {
      this.timeOfDayHours -= 24;
      this.dayCount += 1;
    }

    // Dynamic weather cycle: periodic sandstorms rolling across the desert
    const weatherWave = Math.sin(this.elapsedSec * 0.025 - 0.6);
    const targetStorm = weatherWave > 0.68 ? Math.min(1, (weatherWave - 0.68) / 0.24) : 0;
    this.stormIntensity = THREE.MathUtils.damp(this.stormIntensity, targetStorm, 0.35, dt);

    const skyInfo = this.sky.update(
      this.timeOfDayHours,
      this.elapsedSec,
      this.player.x,
      this.player.z,
      this.scene,
      this.settings.viewDistance,
      this.settings.shadows,
      this.stormIntensity
    );
    this.ambientTempC = skyInfo.ambientTempC;

    // Flickering interior lights at dusk/night
    this.flickerLights.forEach((l, idx) => {
      if (skyInfo.isNight) {
        const flicker = Math.sin(this.elapsedSec * (9 + idx * 3)) > -0.82 ? 1.0 : 0.25;
        l.intensity = 1.6 * flicker;
      } else {
        l.intensity = 0.55;
      }
    });

    const windStrength = 0.45 + 0.45 * Math.sin(this.elapsedSec * 0.08) + this.stormIntensity * 0.85;
    this.envProps.updateEnvironment(
      dt,
      this.elapsedSec,
      this.player.x,
      this.player.z,
      windStrength,
      this.stormIntensity,
      this.settings.particleDensity
    );

    // 2. Player or Vehicle Movement
    const moveFwd = (this.keys['KeyW'] || this.keys['ArrowUp'] ? 1 : 0) - (this.keys['KeyS'] || this.keys['ArrowDown'] ? 1 : 0);
    const moveRight = (this.keys['KeyD'] || this.keys['ArrowRight'] ? 1 : 0) - (this.keys['KeyA'] || this.keys['ArrowLeft'] ? 1 : 0);

    if (this.activeVehicle) {
      if (!this.modalOpen) {
        updateVehicleDriving(
          this.activeVehicle,
          dt,
          {
            throttle: moveFwd,
            steer: -moveRight,
            brake: Boolean(this.keys['Space']),
          },
          this.colliders
        );
      }
      this.player.x = this.activeVehicle.state.x;
      this.player.z = this.activeVehicle.state.z;
      this.player.y = groundHeightAt(this.player.x, this.player.z, this.activeVehicle.group.position.y);

      // Vehicle ramming collision vs Aliens!
      for (const a of this.aliens) {
        if (a.dead) continue;
        const d = Math.hypot(a.x - this.activeVehicle.state.x, a.z - this.activeVehicle.state.z);
        if (d < 2.6 && this.activeVehicle.state.speedKmh > 16) {
          const ramMult = this.activeVehicle.state.upgrades.defense >= 1 ? 2.5 : 1.0;
          const dmg = this.activeVehicle.state.speedKmh * 1.15 * ramMult;
          this.damageAlien(a, dmg);
          // Push alien outward
          a.x += (a.x - this.activeVehicle.state.x) * 1.4;
          a.z += (a.z - this.activeVehicle.state.z) * 1.4;
        } else if (d < 3.4 && this.activeVehicle.state.upgrades.defense >= 2) {
          // Arc Pulse Deterrent passive zap
          this.damageAlien(a, 14 * dt * 2);
        }
      }

      soundEngine.updateAmbience(windStrength, true, this.activeVehicle.state.speedKmh, false);
    } else if (!this.modalOpen) {
      const wantsSprint = Boolean(this.keys['ShiftLeft'] || this.keys['ShiftRight']) && this.stamina > 8;
      const moveRes = updatePlayerMovement(
        this.player,
        dt,
        moveFwd,
        moveRight,
        wantsSprint,
        Boolean(this.keys['Space']),
        this.colliders
      );

      if (wantsSprint && moveRes.moved) {
        this.stamina = Math.max(0, this.stamina - 18 * dt);
      } else {
        this.stamina = Math.min(this.maxStamina, this.stamina + 14 * dt);
      }

      // Footsteps audio
      if (moveRes.moved && this.player.grounded) {
        this.player.stepTimer -= dt;
        if (this.player.stepTimer <= 0) {
          this.player.stepTimer = wantsSprint ? 0.31 : 0.46;
          const indoors = this.isPlayerIndoors();
          const surface = indoors ? 'interior' : isOnHighway(this.player.x, this.player.z) ? 'asphalt' : 'sand';
          soundEngine.playFootstep(surface);
        }
      }

      soundEngine.updateAmbience(windStrength, false, 0, false);
    }

    // 3. Shield energy & Survival Stats
    if (this.shieldActive) {
      this.shieldEnergy = Math.max(0, this.shieldEnergy - 22 * dt);
      if (this.shieldEnergy <= 0) this.toggleShield(false);
    } else {
      this.shieldEnergy = Math.min(100, this.shieldEnergy + 12 * dt);
    }

    const indoors = this.isPlayerIndoors();
    const heatExposure = indoors || this.activeVehicle ? 0.35 : 1.0;
    const targetBodyTemp = 36.8 + Math.max(0, (this.ambientTempC - 30) * 0.09) * heatExposure;
    this.bodyTempC = THREE.MathUtils.damp(this.bodyTempC, targetBodyTemp, 0.25, dt);

    // Gentle, fair survival drain
    const hydroDrain = (0.14 + Math.max(0, (this.ambientTempC - 34) * 0.015) * heatExposure) * dt;
    this.hydration = Math.max(0, this.hydration - hydroDrain);
    this.nutrition = Math.max(0, this.nutrition - 0.09 * dt);

    if (this.hydration <= 0 || this.nutrition <= 0) {
      this.health = Math.max(0, this.health - 2.4 * dt);
      if (this.health <= 0) {
        this.triggerDeath(this.hydration <= 0 ? 'Severe desert dehydration.' : 'Exhaustion & starvation.');
      }
    }

    // 4. Landmark Discovery & Beacon Rotation
    for (const lm of this.landmarks) {
      if (!lm.discovered && Math.hypot(lm.x - this.player.x, lm.z - this.player.z) < 28) {
        lm.discovered = true;
        this.pushNotification(`Discovered ${lm.name}`, 'info');
      }
    }
    for (const node of this.beaconNodes) {
      if (!node.collected && node.beaconId) {
        node.mesh.children[2]?.rotation && (node.mesh.children[2].rotation.y += dt * 1.8);
      }
    }

    // 5. Projectiles Update & Hit Detection
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.mesh.position.set(p.x, p.y, p.z);

      let hit = false;
      for (const a of this.aliens) {
        if (a.dead) continue;
        const distXZ = Math.hypot(a.x - p.x, a.z - p.z);
        const alienBase = groundHeightAt(a.x, a.z, a.group.position.y);
        const alienTop = alienBase + (a.species === 'sentinel' ? 3.2 : 2.1);
        if (distXZ < 1.25 && p.y >= alienBase - 0.3 && p.y <= alienTop) {
          this.damageAlien(a, p.damage);
          hit = true;
          break;
        }
      }

      if (!hit) {
        for (const c of this.colliders) {
          if (
            p.x >= c.minX &&
            p.x <= c.maxX &&
            p.z >= c.minZ &&
            p.z <= c.maxZ &&
            p.y <= c.maxY
          ) {
            hit = true;
            break;
          }
        }
      }

      if (hit || p.life <= 0 || p.y < groundHeightAt(p.x, p.z, p.y)) {
        this.scene.remove(p.mesh);
        p.mesh.geometry.dispose();
        (p.mesh.material as THREE.Material).dispose();
        this.projectiles.splice(i, 1);
      }
    }

    // 6. Aliens AI Update
    const pings = updateAliens(
      this.aliens,
      dt,
      this.elapsedSec,
      this.player.x,
      this.player.z,
      Boolean(this.activeVehicle),
      this.activeVehicle?.state.speedKmh ?? 0,
      skyInfo.isNight,
      this.colliders,
      (amount, species) => {
        if (this.activeVehicle) {
          const armorReduction = this.activeVehicle.state.upgrades.armor === 2 ? 0.6 : this.activeVehicle.state.upgrades.armor === 1 ? 0.8 : 1.0;
          this.activeVehicle.state.hull = Math.max(0, this.activeVehicle.state.hull - amount * 0.9 * armorReduction);
          soundEngine.playPlayerHurt();
          this.damageFlashAt = performance.now();
          if (this.activeVehicle.state.hull <= 0) {
            this.pushNotification(`${this.activeVehicle.state.name} disabled! Exit and repair it!`, 'warn');
          }
          return;
        }
        const finalDmg = this.shieldActive ? amount * 0.25 : amount;
        this.health = Math.max(0, this.health - finalDmg);
        this.damageFlashAt = performance.now();
        soundEngine.playPlayerHurt();
        if (this.health <= 0) {
          this.triggerDeath(species === 'sentinel' ? 'Eliminated by a Void Sentinel.' : 'Overrun by a Sand Stalker.');
        }
      },
      (killed) => {
        this.alienDefeatedCount += 1;
        this.addItem('scrap_metal', 3);
        this.addItem('energy_cell', 1);
        if (killed.species === 'sentinel') {
          this.addItem('arc_capacitor', 1);
          this.pushNotification('Void Sentinel defeated! Harvested Alien Arc Core & Salvaged Alloy.', 'loot');
        } else {
          this.pushNotification('Sand Stalker neutralized! Collected Salvaged Alloy & Energy Cell.', 'loot');
        }
      }
    );

    // 7. Smooth Damped Camera Choreography (First-Person / Third-Person / Vehicle)
    this.updateCamera(dt);

    // 7B. Position held 3D object cleanly in front-right of player/camera & update vehicle mount / basket / surface placement highlight
    if (this.heldObjectMeshGroup) {
      if (this.activeVehicle || this.dead || !this.started) {
        this.heldObjectMeshGroup.visible = false;
      } else {
        this.heldObjectMeshGroup.visible = true;
        if (this.cameraMode === 'first-person') {
          _tmpWorldPos.set(0.42, -0.28, -0.82).applyMatrix4(this.camera.matrixWorld);
          this.heldObjectMeshGroup.position.copy(_tmpWorldPos);
          this.camera.getWorldQuaternion(_tmpQuat);
          this.heldObjectMeshGroup.quaternion.copy(_tmpQuat);
          this.heldObjectMeshGroup.rotateY(this.elapsedSec * 0.65);
        } else {
          const fwdX = -Math.sin(this.player.yaw);
          const fwdZ = -Math.cos(this.player.yaw);
          const rightX = Math.cos(this.player.yaw);
          const rightZ = -Math.sin(this.player.yaw);
          this.heldObjectMeshGroup.position.set(
            this.player.x + fwdX * 0.72 + rightX * 0.48,
            this.player.y + 1.05 + Math.sin(this.elapsedSec * 3.0) * 0.03,
            this.player.z + fwdZ * 0.72 + rightZ * 0.48
          );
          this.heldObjectMeshGroup.rotation.set(0, this.player.yaw + Math.PI * 0.25, 0);
        }
      }
    }

    const nearVehHighlight = !this.activeVehicle ? this.getNearbyVehicle(4.9) : null;
    const aimedBasketHighlight = !this.activeVehicle ? this.findAimedVehicleBasket() : null;
    if (this.heldObject && !this.activeVehicle) {
      if (aimedBasketHighlight) {
        _tmpWorldPos
          .copy(aimedBasketHighlight.cargoCenterLocal)
          .applyMatrix4(aimedBasketHighlight.group.matrixWorld);
        this.mountHighlightMesh.position.copy(_tmpWorldPos);
        this.mountHighlightMesh.quaternion.copy(aimedBasketHighlight.group.quaternion);
        this.mountHighlightMesh.scale.copy(aimedBasketHighlight.cargoBoxSize);
        this.mountHighlightMesh.visible = true;
      } else if (this.heldObject.data.kind === 'car_part' && nearVehHighlight) {
        const slot = this.heldObject.data.slot;
        const anchor = nearVehHighlight.mountAnchors.find((a) => a.slot === slot);
        if (anchor) {
          _tmpWorldPos.copy(anchor.localPos).applyMatrix4(nearVehHighlight.group.matrixWorld);
          this.mountHighlightMesh.position.copy(_tmpWorldPos);
          this.mountHighlightMesh.quaternion.copy(nearVehHighlight.group.quaternion);
          this.mountHighlightMesh.scale.copy(anchor.boxSize);
          this.mountHighlightMesh.visible = true;
        } else {
          this.mountHighlightMesh.visible = false;
        }
      } else if (nearVehHighlight) {
        _tmpWorldPos
          .copy(nearVehHighlight.cargoCenterLocal)
          .applyMatrix4(nearVehHighlight.group.matrixWorld);
        this.mountHighlightMesh.position.copy(_tmpWorldPos);
        this.mountHighlightMesh.quaternion.copy(nearVehHighlight.group.quaternion);
        this.mountHighlightMesh.scale.copy(nearVehHighlight.cargoBoxSize);
        this.mountHighlightMesh.visible = true;
      } else {
        const pt = this.getSurfacePlacementPoint();
        this.mountHighlightMesh.position.set(pt.x, pt.y + 0.18, pt.z);
        this.mountHighlightMesh.rotation.set(0, this.player.yaw, 0);
        this.mountHighlightMesh.scale.set(0.55, 0.36, 0.55);
        this.mountHighlightMesh.visible = true;
      }
    } else {
      this.mountHighlightMesh.visible = false;
    }

    // 8. Throttled HUD Sync
    this.hudTimer += dt;
    if (this.hudTimer >= 0.075) {
      this.hudTimer = 0;
      this.emitHud(pings);
    }
  }

  private updateCamera(dt: number) {
    if (this.activeVehicle) {
      const v = this.activeVehicle;
      const speedNorm = Math.min(1, v.state.speedKmh / 110);
      const targetFov = this.settings.fov + speedNorm * 10;
      if (Math.abs(this.camera.fov - targetFov) > 0.1) {
        this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 6, dt);
        this.camera.updateProjectionMatrix();
      }

      if (this.cameraMode === 'first-person') {
        const fwdX = Math.sin(v.state.rotationY);
        const fwdZ = Math.cos(v.state.rotationY);
        _camDesired.set(v.state.x + fwdX * 0.4, v.group.position.y + 1.55, v.state.z + fwdZ * 0.4);
        this.camera.position.lerp(_camDesired, 1 - Math.exp(-18 * dt));
        _camTarget.set(v.state.x + fwdX * 14, v.group.position.y + 1.35, v.state.z + fwdZ * 14);
        this.camera.lookAt(_camTarget);
      } else {
        const camYaw = v.state.rotationY + (this.isDraggingLook || this.pointerLocked ? this.player.yaw * 0.25 : 0);
        const dist = 7.4 + speedNorm * 1.4;
        const desiredX = v.state.x - Math.sin(camYaw) * dist;
        const desiredZ = v.state.z - Math.cos(camYaw) * dist;
        const desiredY = Math.max(groundHeightAt(desiredX, desiredZ, v.group.position.y) + 1.2, v.group.position.y + 3.0);
        _camDesired.set(desiredX, desiredY, desiredZ);
        this.camera.position.lerp(_camDesired, 1 - Math.exp(-9 * dt));
        _camTarget.set(v.state.x, v.group.position.y + 1.3, v.state.z);
        this.camera.lookAt(_camTarget);
      }
      return;
    }

    // Restore base FOV smoothly when exiting vehicle
    if (Math.abs(this.camera.fov - this.settings.fov) > 0.1) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, this.settings.fov, 8, dt);
      this.camera.updateProjectionMatrix();
    }

    // On-foot camera
    const heatShimmer =
      this.settings.heatHaze && this.ambientTempC > 38
        ? Math.sin(this.elapsedSec * 5.2) * 0.008
        : 0;

    if (this.cameraMode === 'first-person') {
      this.player.group.visible = false;
      this.camera.position.set(this.player.x, this.player.y + 1.66 + heatShimmer, this.player.z);
      const lookX = this.player.x - Math.sin(this.player.yaw) * Math.cos(this.player.pitch) * 10;
      const lookY = this.player.y + 1.66 + Math.sin(this.player.pitch) * 10;
      const lookZ = this.player.z - Math.cos(this.player.yaw) * Math.cos(this.player.pitch) * 10;
      this.camera.lookAt(lookX, lookY, lookZ);
    } else {
      this.player.group.visible = true;
      const camDist = 4.2;
      const cosP = Math.cos(this.player.pitch * 0.65);
      const sinP = Math.sin(this.player.pitch * 0.65);
      // Slight right over-the-shoulder offset for clear aiming
      const shoulderX = Math.cos(this.player.yaw) * 0.55;
      const shoulderZ = -Math.sin(this.player.yaw) * 0.55;

      const camX = this.player.x + Math.sin(this.player.yaw) * camDist * cosP + shoulderX;
      const camZ = this.player.z + Math.cos(this.player.yaw) * camDist * cosP + shoulderZ;
      const camY = Math.max(
        groundHeightAt(camX, camZ, this.player.y) + 0.6,
        this.player.y + 2.05 - sinP * camDist * 0.7 + heatShimmer
      );

      _camDesired.set(camX, camY, camZ);
      this.camera.position.lerp(_camDesired, 1 - Math.exp(-16 * dt));

      const lookX = this.player.x - Math.sin(this.player.yaw) * 10 + shoulderX * 0.4;
      const lookY = this.player.y + 1.45 + Math.sin(this.player.pitch) * 8;
      const lookZ = this.player.z - Math.cos(this.player.yaw) * 10 + shoulderZ * 0.4;
      this.camera.lookAt(lookX, lookY, lookZ);
    }
  }

  private isPlayerIndoors(): boolean {
    for (const z of this.interiorZones) {
      if (this.player.x >= z.minX && this.player.x <= z.maxX && this.player.z >= z.minZ && this.player.z <= z.maxZ) {
        return true;
      }
    }
    return false;
  }

  private triggerDeath(reason: string) {
    this.dead = true;
    this.deathReason = reason;
    if (document.pointerLockElement) document.exitPointerLock();
    this.emitHud();
  }

  private getCarryWeight(): number {
    return this.inventory.reduce((sum, slot) => {
      const def = ITEM_CATALOG[slot.itemId];
      return sum + (def ? def.weight * slot.quantity : 0);
    }, 0);
  }

  private getMaxCarryWeight(): number {
    let bonus = 0;
    for (const v of this.vehicles) {
      if (v.state.upgrades.storage === 2) bonus = Math.max(bonus, 35);
      else if (v.state.upgrades.storage === 1) bonus = Math.max(bonus, 15);
    }
    return 40 + bonus;
  }

  private getWeatherCondition(): GameHUDState['weatherCondition'] {
    if (this.stormIntensity > 0.35) return 'Sandstorm';
    if (this.timeOfDayHours >= 20 || this.timeOfDayHours < 5.5) return 'Desert Night';
    if (this.timeOfDayHours >= 17.5 || this.timeOfDayHours < 7) return 'Dusk Haze';
    if (Math.sin(this.elapsedSec * 0.08) > 0.55) return 'Dust Gusts';
    return 'Scorching Clear';
  }

  private emitHud(alienPings?: GameHUDState['alienPings']) {
    const scrapSlot = this.inventory.find((s) => s.itemId === 'scrap_metal');
    const nearVeh = this.getNearbyVehicle(7);

    const heldPart: CarPartItem | null =
      this.heldObject && this.heldObject.data.kind === 'car_part'
        ? {
            id: this.heldObject.id,
            slot: this.heldObject.data.slot,
            variant: this.heldObject.data.variant,
            label: this.heldObject.label,
          }
        : null;

    const ownedCarParts: CarPartItem[] = [];
    for (const o of this.handBag) {
      if (o.data.kind === 'car_part') {
        ownedCarParts.push({
          id: o.id,
          slot: o.data.slot,
          variant: o.data.variant,
          label: o.label,
        });
      }
    }

    this.onHudUpdate({
      started: this.started,
      paused: this.paused,
      dead: this.dead,
      deathReason: this.deathReason,
      health: Math.round(this.health),
      maxHealth: this.maxHealth,
      stamina: Math.round(this.stamina),
      maxStamina: this.maxStamina,
      hydration: Math.round(this.hydration),
      nutrition: Math.round(this.nutrition),
      bodyTempC: Number(this.bodyTempC.toFixed(1)),
      ambientTempC: this.ambientTempC,
      shieldActive: this.shieldActive,
      shieldEnergy: Math.round(this.shieldEnergy),
      cameraMode: this.cameraMode,
      inVehicle: Boolean(this.activeVehicle),
      activeVehicle: this.activeVehicle
        ? {
            ...this.activeVehicle.state,
            upgrades: { ...this.activeVehicle.state.upgrades },
            parts: { ...this.activeVehicle.state.parts },
          }
        : null,
      nearbyVehicle: nearVeh
        ? {
            ...nearVeh.state,
            upgrades: { ...nearVeh.state.upgrades },
            parts: { ...nearVeh.state.parts },
          }
        : null,
      heldPart,
      heldObject: this.heldObject ? { ...this.heldObject } : null,
      handBag: this.handBag.map((o) => ({ ...o })),
      maxHandBag: MAX_HANDBAG_OBJECTS,
      ownedCarParts,
      inspectedObject: this.inspectedObject ? { ...this.inspectedObject } : null,
      playerX: this.player.x,
      playerZ: this.player.z,
      playerYaw: this.player.yaw,
      timeOfDayHours: this.timeOfDayHours,
      dayCount: this.dayCount,
      weatherCondition: this.getWeatherCondition(),
      regionName: getRegionAt(this.player.x, this.player.z).name,
      equippedWeapon: this.equippedWeapon,
      unlockedWeapons: [...this.unlockedWeapons],
      energyCells: this.getEnergyCellsCount(),
      scrapCount: scrapSlot ? scrapSlot.quantity : 0,
      carryWeight: Number(this.getCarryWeight().toFixed(1)),
      maxCarryWeight: this.getMaxCarryWeight(),
      inventory: this.inventory.map((s) => ({ ...s })),
      interactionPrompt: this.getCurrentInteraction(),
      landmarks: this.landmarks.map((l) => ({ ...l })),
      vehicles: this.vehicles.map((v) => ({
        ...v.state,
        upgrades: { ...v.state.upgrades },
        parts: { ...v.state.parts },
      })),
      alienPings: alienPings ?? [],
      loreLogs: this.loreLogs.map((l) => ({ ...l })),
      alienDefeatedCount: this.alienDefeatedCount,
      hitMarkerAt: this.hitMarkerAt,
      damageFlashAt: this.damageFlashAt,
      pointerLocked: this.pointerLocked,
      notifications: [...this.notifications],
    });
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    document.removeEventListener('pointerlockchange', this.handlePointerLockChange);
    window.removeEventListener('mouseup', this.handleMouseUp);
    window.removeEventListener('mousemove', this.handleMouseMove);

    const canvas = this.renderer.domElement;
    canvas.removeEventListener('mousedown', this.handleMouseDown);
    canvas.removeEventListener('dblclick', this.handleDoubleClick);
    canvas.removeEventListener('contextmenu', this.handleContextMenu);
    canvas.removeEventListener('webglcontextlost', this.handleContextLost);

    this.scene.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        m.geometry?.dispose();
        if (Array.isArray(m.material)) {
          m.material.forEach((mat) => mat.dispose());
        } else {
          m.material?.dispose();
        }
      }
    });
    this.renderer.dispose();
    if (canvas.parentElement === this.container) {
      this.container.removeChild(canvas);
    }
  }
}
