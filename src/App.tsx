import { useEffect, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import { GoogleDriveModal } from './components/GoogleDriveModal';
import { HUD } from './components/HUD';
import { InventoryModal } from './components/InventoryModal';
import { MapModal } from './components/MapModal';
import { PauseSettingsModal } from './components/PauseSettingsModal';
import { TitleOverlay } from './components/TitleOverlay';
import { VehicleUpgradeModal } from './components/VehicleUpgradeModal';
import { AIMGameEngine } from './game/GameEngine';
import { getAccessToken, googleSignIn, initAuth, logout } from './lib/googleAuth';
import {
  AIMSavePayload,
  CarPartSlot,
  CarPartVariant,
  GameHUDState,
  GraphicsSettings,
  VehicleUpgradeSlot,
  WeaponId,
} from './types/game';

type ActiveModal = 'none' | 'inventory' | 'vehicle' | 'map' | 'drive' | 'pause';

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<AIMGameEngine | null>(null);
  const [hud, setHud] = useState<GameHUDState | null>(null);
  const [activeModal, setActiveModal] = useState<ActiveModal>('none');
  const [needsAuth, setNeedsAuth] = useState(true);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [settings, setSettings] = useState<GraphicsSettings>({
    renderStyle: 'realistic',
    shadows: true,
    viewDistance: 'high',
    particleDensity: 'medium',
    heatHaze: true,
    fov: 72,
    mouseSensitivity: 1.0,
    masterVolume: 0.65,
  });

  // Initialize Firebase Google Workspace auth listener
  useEffect(() => {
    const unsubscribe = initAuth(
      (user) => {
        setAuthUser(user);
        setNeedsAuth(!getAccessToken());
      },
      () => {
        setAuthUser(null);
        setNeedsAuth(true);
      }
    );
    return () => unsubscribe();
  }, []);

  // Mount Three.js engine once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const engine = new AIMGameEngine(container, (nextHud) => {
      setHud(nextHud);
    });
    engineRef.current = engine;
    setSettings({ ...engine.settings });

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // Sync modal state with engine pause/pointer lock
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setModalOpen(activeModal !== 'none');
    engine.setPaused(activeModal === 'pause');
  }, [activeModal]);

  // Global modal hotkeys (I, Tab, M, U, O, P, Esc)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape' && activeModal === 'drive') {
        e.preventDefault();
        setActiveModal('none');
        return;
      }

      if (!hud?.started || hud.dead) return;

      // Ignore hotkeys when typing in an input field (e.g., Google Drive save name or search)
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
        if (e.code === 'Escape' && activeModal !== 'none') {
          e.preventDefault();
          setActiveModal('none');
        }
        return;
      }

      if (e.code === 'KeyI' || e.code === 'Tab') {
        e.preventDefault();
        setActiveModal((prev) => (prev === 'inventory' ? 'none' : 'inventory'));
      } else if (e.code === 'KeyU') {
        e.preventDefault();
        setActiveModal((prev) => (prev === 'vehicle' ? 'none' : 'vehicle'));
      } else if (e.code === 'KeyM') {
        e.preventDefault();
        setActiveModal((prev) => (prev === 'map' ? 'none' : 'map'));
      } else if (e.code === 'KeyO') {
        e.preventDefault();
        setActiveModal((prev) => (prev === 'drive' ? 'none' : 'drive'));
      } else if (e.code === 'KeyP' || e.code === 'Escape') {
        if (activeModal !== 'none') {
          e.preventDefault();
          setActiveModal('none');
        } else if (e.code === 'KeyP') {
          e.preventDefault();
          setActiveModal('pause');
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [hud?.started, hud?.dead, activeModal]);

  const handleGoogleSignIn = async () => {
    setIsLoggingIn(true);
    try {
      const result = await googleSignIn();
      setAuthUser(result.user);
      setNeedsAuth(false);
    } catch (err) {
      console.error('Google sign-in failed:', err);
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleGoogleSignOut = async () => {
    await logout();
    setAuthUser(null);
    setNeedsAuth(true);
  };

  const handleStart = () => {
    engineRef.current?.startGame();
  };

  const handleRespawn = () => {
    setActiveModal('none');
    engineRef.current?.respawnPlayer();
  };

  const handleUpdateSettings = (partial: Partial<GraphicsSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...partial };
      engineRef.current?.updateSettings(next);
      return next;
    });
  };

  const handleLoadDriveSave = (save: AIMSavePayload) => {
    engineRef.current?.importSaveData(save);
    setActiveModal('none');
  };

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-stone-950">
      {/* Isolated WebGL Viewport Container */}
      <div ref={mountRef} className="h-full w-full" />

      {/* Title or Death Screen */}
      {hud && (!hud.started || hud.dead) && (
        <TitleOverlay
          dead={hud.dead}
          deathReason={hud.deathReason}
          needsAuth={needsAuth}
          isLoggingIn={isLoggingIn}
          userEmail={authUser?.email ?? null}
          onStart={handleStart}
          onRespawn={handleRespawn}
          onOpenDrive={() => setActiveModal('drive')}
          onGoogleSignIn={() => void handleGoogleSignIn()}
        />
      )}

      {/* Live Gameplay HUD */}
      {hud && hud.started && !hud.dead && (
        <HUD
          hud={hud}
          driveConnected={!needsAuth}
          onOpenInventory={() => setActiveModal('inventory')}
          onOpenMap={() => setActiveModal('map')}
          onOpenVehicle={() => setActiveModal('vehicle')}
          onOpenDrive={() => setActiveModal('drive')}
          onOpenPause={() => setActiveModal('pause')}
          onToggleCamera={() => engineRef.current?.toggleCameraMode()}
          onToggleHeadlights={() => engineRef.current?.toggleHeadlights()}
          onEquipWeapon={(id: WeaponId) => engineRef.current?.equipWeapon(id)}
          onPlaceHeldPart={() => engineRef.current?.placeHeldPartOnGround()}
          onPlaceHeldInBasket={() => engineRef.current?.placeHeldInNearbyPickupBasket()}
          onStowHeldPart={() => engineRef.current?.stowHeldPartToBag()}
          onInspectHeldObject={() => engineRef.current?.inspectHeldObject()}
          onStoreInspectedInBag={() => engineRef.current?.storeInspectedInHandBag()}
          onPickUpInspected={() => engineRef.current?.pickUpInspectedObject()}
          onUnpackInspected={() => engineRef.current?.unpackInspectedObject()}
          onCloseInspected={() => engineRef.current?.closeInspectedObject()}
        />
      )}

      {/* Modals */}
      {hud && activeModal === 'inventory' && (
        <InventoryModal
          hud={hud}
          onClose={() => setActiveModal('none')}
          onUseItem={(itemId) => engineRef.current?.useInventoryItem(itemId)}
          onDropItem={(itemId) => engineRef.current?.dropInventoryItem(itemId)}
          onRemoveFromHandBag={(bagId) => engineRef.current?.removeFromHandBagToWorld(bagId)}
          onHoldFromHandBag={(bagId) => engineRef.current?.holdFromHandBag(bagId)}
          onUseHandBagObject={(bagId) => engineRef.current?.useOrUnpackFromHandBag(bagId)}
        />
      )}

      {hud && activeModal === 'vehicle' && (
        <VehicleUpgradeModal
          hud={hud}
          onClose={() => setActiveModal('none')}
          onUpgrade={(vId: string, slot: VehicleUpgradeSlot, tier: number) =>
            engineRef.current?.applyVehicleUpgrade(vId, slot, tier)
          }
          onPaint={(vId: string, paintId: string) =>
            engineRef.current?.setVehiclePaint(vId, paintId)
          }
          onUseItem={(itemId: string) => engineRef.current?.useInventoryItem(itemId)}
          onInstallPartFromBag={(vId: string, partItemId: string) =>
            engineRef.current?.installCarPartFromBag(vId, partItemId)
          }
          onCraftAndInstallPart={(
            vId: string,
            slot: CarPartSlot,
            variant: Exclude<CarPartVariant, 'none'>,
          ) => engineRef.current?.craftAndInstallCarPart(vId, slot, variant)}
          onRemovePartToBag={(vId: string, slot: CarPartSlot) =>
            engineRef.current?.removeCarPartToBag(vId, slot)
          }
          onEquipPartInHands={(partItemId: string) =>
            engineRef.current?.equipCarPartInHands(partItemId)
          }
          onStowHeldPart={() => engineRef.current?.stowHeldPartToBag()}
        />
      )}

      {hud && activeModal === 'map' && (
        <MapModal hud={hud} onClose={() => setActiveModal('none')} />
      )}

      {activeModal === 'drive' && (
        <GoogleDriveModal
          hud={hud}
          user={authUser}
          needsAuth={needsAuth}
          isLoggingIn={isLoggingIn}
          onSignIn={handleGoogleSignIn}
          onSignOut={handleGoogleSignOut}
          onRequireAuth={() => setNeedsAuth(true)}
          onExportSave={() => engineRef.current?.exportSaveData() ?? null}
          onExportFieldReport={() => engineRef.current?.buildFieldReportText() ?? null}
          onLoadSave={handleLoadDriveSave}
          onClose={() => setActiveModal('none')}
        />
      )}

      {activeModal === 'pause' && (
        <PauseSettingsModal
          settings={settings}
          onUpdateSettings={handleUpdateSettings}
          onOpenDrive={() => setActiveModal('drive')}
          onResume={() => setActiveModal('none')}
        />
      )}
    </div>
  );
}
