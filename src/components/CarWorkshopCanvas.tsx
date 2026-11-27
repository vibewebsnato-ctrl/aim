import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { CarPartSlot, VehicleState } from '../types/game';
import { createProceduralTextures, ProceduralTextureSet } from '../game/textures';
import {
  applyVehicleParts,
  applyVehicleVisualUpgrades,
  buildCompositeVehicle,
  setVehicleArticulation,
  VehicleInstance,
} from '../game/vehicles';

interface CarWorkshopCanvasProps {
  vehicle: VehicleState;
  selectedSlot: CarPartSlot;
  openPanels: boolean;
  onSelectSlot: (slot: CarPartSlot) => void;
}

const _mouse = new THREE.Vector2();
const _worldPos = new THREE.Vector3();

export const CarWorkshopCanvas: React.FC<CarWorkshopCanvasProps> = ({
  vehicle,
  selectedSlot,
  openPanels,
  onSelectSlot,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const stateRef = useRef({
    vehicle,
    selectedSlot,
    openPanels,
    onSelectSlot,
  });
  stateRef.current = { vehicle, selectedSlot, openPanels, onSelectSlot };

  const runtimeRef = useRef<{
    scene: THREE.Scene;
    textures: ProceduralTextureSet;
    carInst: VehicleInstance | null;
    currentVehicleId: string;
    currentVehicleType: VehicleState['type'];
    highlightBox: THREE.Mesh;
    hoverBox: THREE.Mesh;
    hoveredSlot: CarPartSlot | null;
    doorsAnim: number;
    bonnetAnim: number;
  } | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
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

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(container.clientWidth || 640, container.clientHeight || 400);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x161412);
    scene.fog = new THREE.FogExp2(0x161412, 0.032);

    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(
      42,
      (container.clientWidth || 640) / (container.clientHeight || 400),
      0.1,
      100
    );
    camera.position.set(4.5, 2.5, 4.9);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.target.set(0, 0.9, 0);
    controls.minDistance = 2.6;
    controls.maxDistance = 9.5;
    controls.maxPolarAngle = Math.PI / 2 - 0.04;

    // 3-Point Studio Lighting Rig
    const hemi = new THREE.HemisphereLight(0xcbd5e1, 0x292524, 0.9);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff1d6, 2.2);
    keyLight.position.set(5, 8, 5);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 22;
    keyLight.shadow.camera.left = -4.5;
    keyLight.shadow.camera.right = 4.5;
    keyLight.shadow.camera.top = 4.5;
    keyLight.shadow.camera.bottom = -4.5;
    keyLight.shadow.bias = -0.0005;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x93c5fd, 1.15);
    rimLight.position.set(-5, 4, -5);
    scene.add(rimLight);

    // Polished concrete studio turntable floor
    const textures = createProceduralTextures(renderer);
    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(14, 48),
      new THREE.MeshStandardMaterial({
        map: textures.tileAlbedo,
        color: 0x3b3632,
        roughness: 0.55,
        metalness: 0.15,
      })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    const turntableRing = new THREE.Mesh(
      new THREE.RingGeometry(3.25, 3.36, 48),
      new THREE.MeshBasicMaterial({ color: 0xf59e0b, side: THREE.DoubleSide, transparent: true, opacity: 0.45 })
    );
    turntableRing.rotation.x = -Math.PI / 2;
    turntableRing.position.y = 0.01;
    scene.add(turntableRing);

    const createBoxIndicator = (color: number, opacity: number) => {
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(1, 1, 1),
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false })
      );
      const wire = new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)),
        new THREE.LineBasicMaterial({ color })
      );
      box.add(wire);
      box.visible = false;
      scene.add(box);
      return box;
    };

    const highlightBox = createBoxIndicator(0xf59e0b, 0.22);
    const hoverBox = createBoxIndicator(0x38bdf8, 0.18);

    const initialV = stateRef.current.vehicle;
    const carInst = buildCompositeVehicle(
      {
        id: initialV.id,
        name: initialV.name,
        type: initialV.type,
        x: 0,
        z: 0,
        rotY: 0.45,
        fuel: initialV.fuel,
        hull: initialV.hull,
        paintId: initialV.paintId,
        parts: initialV.parts,
        upgrades: initialV.upgrades,
      },
      textures,
      scene,
      false
    );
    carInst.group.position.set(0, 0, 0);

    runtimeRef.current = {
      scene,
      textures,
      carInst,
      currentVehicleId: initialV.id,
      currentVehicleType: initialV.type,
      highlightBox,
      hoverBox,
      hoveredSlot: null,
      doorsAnim: stateRef.current.openPanels ? 1 : 0,
      bonnetAnim: stateRef.current.openPanels ? 1 : 0,
    };

    const raycaster = new THREE.Raycaster();
    let pointerDownPos = { x: 0, y: 0 };
    let lastHoverAt = 0;

    const updateMouseNdc = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      _mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      _mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    };

    const onPointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };

    const onPointerUp = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y) > 6) return;
      const rt = runtimeRef.current;
      if (!rt?.carInst) return;
      updateMouseNdc(e);
      raycaster.setFromCamera(_mouse, camera);
      const hits = raycaster.intersectObjects(rt.carInst.mountProxies, false);
      if (hits.length > 0) {
        const slot = hits[0].object.userData.mountSlot as CarPartSlot | undefined;
        if (slot) stateRef.current.onSelectSlot(slot);
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      const now = performance.now();
      if (now - lastHoverAt < 40) return;
      lastHoverAt = now;
      const rt = runtimeRef.current;
      if (!rt?.carInst) return;
      updateMouseNdc(e);
      raycaster.setFromCamera(_mouse, camera);
      const hits = raycaster.intersectObjects(rt.carInst.mountProxies, false);
      if (hits.length > 0) {
        const slot = hits[0].object.userData.mountSlot as CarPartSlot | undefined;
        rt.hoveredSlot = slot ?? null;
        renderer.domElement.style.cursor = slot ? 'pointer' : 'grab';
      } else {
        rt.hoveredSlot = null;
        renderer.domElement.style.cursor = 'grab';
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointermove', onPointerMove);

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || 640;
      const h = container.clientHeight || 400;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const resizeObserver = new ResizeObserver(onResize);
    resizeObserver.observe(container);

    let frameId = 0;
    let disposed = false;
    const clock = new THREE.Clock();

    const positionBoxOnSlot = (box: THREE.Mesh, inst: VehicleInstance, slot: CarPartSlot | null) => {
      if (!slot) {
        box.visible = false;
        return;
      }
      const anc = inst.mountAnchors.find((a) => a.slot === slot);
      if (!anc) {
        box.visible = false;
        return;
      }
      _worldPos.copy(anc.localPos).applyMatrix4(inst.group.matrixWorld);
      box.position.copy(_worldPos);
      box.quaternion.copy(inst.group.quaternion);
      box.scale.copy(anc.boxSize);
      box.visible = true;
    };

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || !gl.fenceSync) {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (disposed) return;
      const dt = Math.min(0.05, clock.getDelta());
      const rt = runtimeRef.current;

      if (rt?.carInst) {
        const targetOpen = stateRef.current.openPanels ? 1 : 0;
        rt.doorsAnim = THREE.MathUtils.damp(rt.doorsAnim, targetOpen, 7, dt);
        rt.bonnetAnim = THREE.MathUtils.damp(rt.bonnetAnim, targetOpen, 7, dt);
        setVehicleArticulation(rt.carInst, rt.doorsAnim, rt.bonnetAnim);
        rt.carInst.group.updateMatrixWorld(true);

        positionBoxOnSlot(rt.highlightBox, rt.carInst, stateRef.current.selectedSlot);
        positionBoxOnSlot(
          rt.hoverBox,
          rt.carInst,
          rt.hoveredSlot && rt.hoveredSlot !== stateRef.current.selectedSlot ? rt.hoveredSlot : null
        );
      }

      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }
    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      controls.dispose();
      scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry?.dispose();
          if (Array.isArray(m.material)) m.material.forEach((mat) => mat.dispose());
          else m.material?.dispose();
        }
      });
      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
      runtimeRef.current = null;
    };
  }, []);

  // Sync live vehicle updates (type, paint, parts, upgrades) without recreating WebGL context
  useEffect(() => {
    const rt = runtimeRef.current;
    if (!rt) return;

    if (rt.currentVehicleType !== vehicle.type || !rt.carInst) {
      if (rt.carInst) {
        rt.scene.remove(rt.carInst.group);
      }
      const rebuilt = buildCompositeVehicle(
        {
          id: vehicle.id,
          name: vehicle.name,
          type: vehicle.type,
          x: 0,
          z: 0,
          rotY: 0.45,
          fuel: vehicle.fuel,
          hull: vehicle.hull,
          paintId: vehicle.paintId,
          parts: vehicle.parts,
          upgrades: vehicle.upgrades,
        },
        rt.textures,
        rt.scene,
        false
      );
      rebuilt.group.position.set(0, 0, 0);
      rt.carInst = rebuilt;
      rt.currentVehicleType = vehicle.type;
      rt.currentVehicleId = vehicle.id;
      return;
    }

    rt.currentVehicleId = vehicle.id;
    rt.carInst.state.paintId = vehicle.paintId;
    rt.carInst.state.parts = { ...vehicle.parts };
    rt.carInst.state.upgrades = { ...vehicle.upgrades };
    applyVehicleParts(rt.carInst);
    applyVehicleVisualUpgrades(rt.carInst);
  }, [vehicle]);

  return (
    <div className="relative h-full w-full overflow-hidden rounded-lg border border-white/10 bg-stone-950">
      <div ref={mountRef} className="h-full w-full" />
      <div className="pointer-events-none absolute left-3 top-3 rounded border border-white/10 bg-stone-950/85 px-2.5 py-1 text-[11px] text-stone-300">
        Drag to rotate 360° · Scroll to zoom · Click Door, Bonnet, Seat, Engine, Bumper or Wheel
      </div>
    </div>
  );
};
