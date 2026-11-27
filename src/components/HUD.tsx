import React from 'react';
import {
  Backpack,
  Camera,
  Car,
  Crosshair,
  Droplets,
  Fuel,
  HardDrive,
  Heart,
  Lightbulb,
  Map as MapIcon,
  Package,
  Pause,
  Shield,
  Sun,
  Thermometer,
  Utensils,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { GameHUDState, WEAPONS, WeaponId } from '../types/game';

interface HUDProps {
  hud: GameHUDState;
  driveConnected?: boolean;
  onOpenInventory: () => void;
  onOpenMap: () => void;
  onOpenVehicle: () => void;
  onOpenDrive: () => void;
  onOpenPause: () => void;
  onToggleCamera: () => void;
  onToggleHeadlights: () => void;
  onEquipWeapon: (id: WeaponId) => void;
  onPlaceHeldPart?: () => void;
  onPlaceHeldInBasket?: () => void;
  onStowHeldPart?: () => void;
  onInspectHeldObject?: () => void;
  onStoreInspectedInBag?: () => void;
  onPickUpInspected?: () => void;
  onUnpackInspected?: () => void;
  onCloseInspected?: () => void;
}

function formatTime(hours: number): string {
  const h = Math.floor(hours) % 24;
  const m = Math.floor((hours % 1) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function getCompassCardinal(yaw: number): string {
  const deg = (((-yaw * 180) / Math.PI) % 360 + 360) % 360;
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return dirs[Math.round(deg / 45) % 8];
}

export const HUD: React.FC<HUDProps> = ({
  hud,
  driveConnected = false,
  onOpenInventory,
  onOpenMap,
  onOpenVehicle,
  onOpenDrive,
  onOpenPause,
  onToggleCamera,
  onToggleHeadlights,
  onEquipWeapon,
  onPlaceHeldPart,
  onPlaceHeldInBasket,
  onStowHeldPart,
  onInspectHeldObject,
  onStoreInspectedInBag,
  onPickUpInspected,
  onUnpackInspected,
  onCloseInspected,
}) => {
  const now = performance.now();
  const showHit = now - hud.hitMarkerAt < 180;
  const showDamage = now - hud.damageFlashAt < 260;

  const activeWeapon = WEAPONS[hud.equippedWeapon];
  const vehicle = hud.activeVehicle || hud.nearbyVehicle;

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-4">
      {/* Subtle red damage screen edge */}
      {showDamage && (
        <div className="pointer-events-none fixed inset-0 border-[10px] border-red-500/45 bg-red-950/15 transition-opacity" />
      )}

      {/* TOP ROW: Survival Vitals (Left) — Compass & Time (Center) — Utility Buttons (Right) */}
      <div className="flex items-start justify-between gap-4">
        {/* Top-Left: Survival Status Panel */}
        <div className="pointer-events-auto w-64 rounded-lg border border-white/10 bg-stone-950/85 p-3 shadow-lg">
          <div className="mb-2 flex items-center justify-between text-xs text-stone-400">
            <span className="font-display font-semibold tracking-wider text-amber-400">AIM · SURVIVAL</span>
            <span className="font-mono-num">DAY {hud.dayCount}</span>
          </div>

          {/* Health Bar */}
          <div className="mb-2">
            <div className="mb-1 flex items-center justify-between text-xs">
              <span className="flex items-center gap-1.5 text-stone-200">
                <Heart className="h-3.5 w-3.5 text-red-400" />
                Health
              </span>
              <span className="font-mono-num text-stone-200">{hud.health}/{hud.maxHealth}</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-sm bg-stone-800">
              <div
                className="h-full bg-red-500 transition-all duration-150"
                style={{ width: `${Math.max(0, Math.min(100, (hud.health / hud.maxHealth) * 100))}%` }}
              />
            </div>
          </div>

          {/* Stamina Bar */}
          <div className="mb-2.5">
            <div className="mb-1 flex items-center justify-between text-xs">
              <span className="flex items-center gap-1.5 text-stone-300">
                <Zap className="h-3.5 w-3.5 text-amber-400" />
                Stamina
              </span>
              <span className="font-mono-num text-stone-300">{hud.stamina}%</span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-sm bg-stone-800">
              <div
                className="h-full bg-amber-400 transition-all duration-100"
                style={{ width: `${hud.stamina}%` }}
              />
            </div>
          </div>

          {/* Hydration, Nutrition, Body Temp */}
          <div className="grid grid-cols-3 gap-2 border-t border-white/10 pt-2 text-xs">
            <div className="flex items-center gap-1 text-sky-300">
              <Droplets className="h-3.5 w-3.5 shrink-0" />
              <span className="font-mono-num">{hud.hydration}%</span>
            </div>
            <div className="flex items-center gap-1 text-emerald-300">
              <Utensils className="h-3.5 w-3.5 shrink-0" />
              <span className="font-mono-num">{hud.nutrition}%</span>
            </div>
            <div className={`flex items-center gap-1 ${hud.ambientTempC >= 40 ? 'text-orange-400' : 'text-stone-300'}`}>
              <Thermometer className="h-3.5 w-3.5 shrink-0" />
              <span className="font-mono-num">{hud.ambientTempC}°C</span>
            </div>
          </div>
        </div>

        {/* Top-Center: Compass, Region & Desert Atmosphere */}
        <div className="flex flex-col items-center gap-1.5">
          <div className="flex items-center gap-3 rounded-lg border border-white/10 bg-stone-950/85 px-4 py-1.5 text-xs text-stone-200">
            <span className="font-display font-semibold text-amber-400">{getCompassCardinal(hud.playerYaw)}</span>
            <span className="text-stone-600">/</span>
            <span className="font-mono-num">{formatTime(hud.timeOfDayHours)}</span>
            <span className="text-stone-600">/</span>
            <span className={`flex items-center gap-1 ${hud.weatherCondition === 'Sandstorm' ? 'font-semibold text-orange-400' : 'text-stone-300'}`}>
              <Sun className="h-3.5 w-3.5 text-amber-300" />
              {hud.weatherCondition}
            </span>
            <span className="text-stone-600">/</span>
            <span className="text-stone-300">{hud.regionName}</span>
          </div>

          {!hud.pointerLocked && (
            <div className="rounded border border-amber-500/25 bg-stone-950/85 px-3 py-1 text-[11px] text-amber-200">
              Click viewport to lock mouse aim (or drag to look) · Esc for menu
            </div>
          )}
        </div>

        {/* Top-Right: Quick Action Bar */}
        <div className="pointer-events-auto flex items-center gap-1.5 rounded-lg border border-white/10 bg-stone-950/85 p-1.5 shadow-lg">
          <button
            onClick={onToggleCamera}
            title="Switch Camera (V)"
            className="flex items-center gap-1.5 whitespace-nowrap rounded px-2.5 py-1.5 text-xs font-medium text-stone-200 transition-colors hover:bg-stone-800"
          >
            <Camera className="h-3.5 w-3.5 text-amber-400" />
            <span>{hud.cameraMode === 'first-person' ? '1P' : '3P'}</span>
          </button>
          <button
            onClick={onOpenInventory}
            title="Hand Bag & Supplies (I)"
            className="flex items-center gap-1.5 whitespace-nowrap rounded px-2.5 py-1.5 text-xs font-medium text-stone-200 transition-colors hover:bg-stone-800"
          >
            <Backpack className="h-3.5 w-3.5 text-amber-400" />
            <span>
              Bag <span className="font-mono-num text-amber-300">{hud.handBag.length}/{hud.maxHandBag}</span> [I]
            </span>
          </button>
          <button
            onClick={onOpenVehicle}
            title="Vehicle Upgrades (U)"
            className="flex items-center gap-1.5 whitespace-nowrap rounded px-2.5 py-1.5 text-xs font-medium text-stone-200 transition-colors hover:bg-stone-800"
          >
            <Wrench className="h-3.5 w-3.5 text-amber-400" />
            <span>Garage [U]</span>
          </button>
          <button
            onClick={onOpenMap}
            title="Desert Map (M)"
            className="flex items-center gap-1.5 whitespace-nowrap rounded px-2.5 py-1.5 text-xs font-medium text-stone-200 transition-colors hover:bg-stone-800"
          >
            <MapIcon className="h-3.5 w-3.5 text-amber-400" />
            <span>Map [M]</span>
          </button>
          <button
            onClick={onOpenDrive}
            title="Google Drive Cloud Saves (O)"
            className={`flex items-center gap-1.5 whitespace-nowrap rounded px-2.5 py-1.5 text-xs font-medium transition-colors hover:bg-stone-800 ${
              driveConnected ? 'text-sky-300' : 'text-stone-200'
            }`}
          >
            <HardDrive className="h-3.5 w-3.5 text-sky-400" />
            <span>Drive [O]</span>
          </button>
          <button
            onClick={onOpenPause}
            title="Pause & Settings (Esc)"
            className="flex items-center gap-1.5 whitespace-nowrap rounded px-2.5 py-1.5 text-xs font-medium text-stone-200 transition-colors hover:bg-stone-800"
          >
            <Pause className="h-3.5 w-3.5 text-stone-300" />
          </button>
        </div>
      </div>

      {/* CENTER: Crosshair, Hitmarker & Interaction Prompt */}
      <div className="pointer-events-none relative flex flex-1 items-center justify-center">
        {!hud.inVehicle && (
          <div className="relative flex items-center justify-center">
            <Crosshair
              className={`h-5 w-5 transition-transform ${
                showHit ? 'scale-125 text-amber-400' : 'text-white/75'
              }`}
              strokeWidth={1.75}
            />
            {hud.shieldActive && (
              <div className="absolute h-10 w-10 rounded-full border border-sky-400/70" />
            )}
          </div>
        )}

        {/* Interaction Indicator */}
        {hud.interactionPrompt && !hud.inspectedObject && (
          <div
            className={`absolute bottom-14 flex flex-col items-center rounded-lg border bg-stone-950/92 px-4 py-2 text-center shadow-lg ${
              hud.interactionPrompt.kind === 'car_mount' ||
              hud.interactionPrompt.kind === 'car_part' ||
              hud.interactionPrompt.kind === 'pickup_cargo' ||
              hud.interactionPrompt.kind === 'world_object'
                ? 'border-emerald-400/50'
                : 'border-amber-400/35'
            }`}
          >
            <span
              className={`text-sm font-semibold ${
                hud.interactionPrompt.kind === 'car_mount' ||
                hud.interactionPrompt.kind === 'car_part' ||
                hud.interactionPrompt.kind === 'pickup_cargo' ||
                hud.interactionPrompt.kind === 'world_object'
                  ? 'text-emerald-300'
                  : 'text-amber-300'
              }`}
            >
              {hud.interactionPrompt.label}
            </span>
            {hud.interactionPrompt.sublabel && (
              <span className="text-xs text-stone-300">{hud.interactionPrompt.sublabel}</span>
            )}
          </div>
        )}

        {/* Double-Click Object Action Menu ("Store in Hand Bag") */}
        {hud.inspectedObject && (
          <div
            className="pointer-events-auto fixed z-25 w-72 rounded-xl border border-white/20 bg-stone-950/95 p-3.5 shadow-2xl"
            style={{
              left: `${Math.max(16, Math.min(window.innerWidth - 304, hud.inspectedObject.screenX - 144))}px`,
              top: `${Math.max(16, Math.min(window.innerHeight - 250, hud.inspectedObject.screenY - 30))}px`,
            }}
          >
            <div className="mb-2.5 flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[11px] font-medium text-amber-400">
                  {hud.inspectedObject.categoryLabel} · {hud.inspectedObject.subtitle}
                </div>
                <div className="truncate text-sm font-semibold text-stone-100">
                  {hud.inspectedObject.label}
                </div>
              </div>
              <button
                onClick={onCloseInspected}
                className="rounded p-1 text-stone-400 hover:bg-stone-800 hover:text-stone-100"
                title="Close (Esc)"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mb-3 flex items-center justify-between border-y border-white/10 py-1.5 text-xs text-stone-300">
              <span>Hand Bag Capacity</span>
              <span
                className={`font-mono-num font-semibold ${
                  hud.handBag.length >= hud.maxHandBag ? 'text-red-400' : 'text-emerald-300'
                }`}
              >
                {hud.handBag.length} / {hud.maxHandBag} Objects
              </span>
            </div>

            <div className="flex flex-col gap-1.5">
              <button
                onClick={onStoreInspectedInBag}
                disabled={hud.handBag.length >= hud.maxHandBag}
                className={`flex w-full items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                  hud.handBag.length >= hud.maxHandBag
                    ? 'cursor-not-allowed bg-stone-800 text-stone-500'
                    : 'bg-emerald-500 text-stone-950 hover:bg-emerald-400'
                }`}
              >
                <Backpack className="h-3.5 w-3.5" />
                {hud.handBag.length >= hud.maxHandBag
                  ? `Hand Bag Full (${hud.maxHandBag}/${hud.maxHandBag})`
                  : 'Store in Hand Bag'}
              </button>

              {hud.inspectedObject.targetType !== 'held' && (
                <button
                  onClick={onPickUpInspected}
                  className="flex w-full items-center justify-center gap-2 rounded-lg border border-white/10 bg-stone-900 px-3 py-1.5 text-xs font-medium text-stone-200 transition-colors hover:bg-stone-800"
                >
                  <Package className="h-3.5 w-3.5 text-amber-400" />
                  Hold in Hands
                </button>
              )}

              {hud.inspectedObject.canUnpack && (
                <button
                  onClick={onUnpackInspected}
                  className="flex w-full items-center justify-center gap-2 rounded-lg border border-white/10 bg-stone-900 px-3 py-1.5 text-xs font-medium text-stone-200 transition-colors hover:bg-stone-800"
                >
                  <Zap className="h-3.5 w-3.5 text-sky-400" />
                  Collect / Unpack Supplies
                </button>
              )}
            </div>
          </div>
        )}

        {/* Carrying Realistic 3D Object Indicator */}
        {hud.heldObject && !hud.inVehicle && (
          <div
            onDoubleClick={() => onInspectHeldObject?.()}
            title="Double-click to open Store in Hand Bag option"
            className="pointer-events-auto absolute bottom-2 flex cursor-pointer items-center gap-3 rounded-lg border border-emerald-400/40 bg-stone-950/92 px-3.5 py-2 text-xs shadow-lg"
          >
            <div>
              <div className="text-[10px] font-semibold uppercase tracking-wider text-emerald-400">
                Carrying · {hud.heldObject.categoryLabel}
              </div>
              <div className="font-semibold text-stone-100">{hud.heldObject.label}</div>
            </div>
            <div className="h-6 w-px bg-white/10" />
            <div className="flex items-center gap-1.5 text-[11px]">
              {hud.nearbyVehicle && onPlaceHeldInBasket && (
                <button
                  onClick={onPlaceHeldInBasket}
                  className="whitespace-nowrap rounded bg-emerald-500/20 px-2 py-1 font-medium text-emerald-300 transition-colors hover:bg-emerald-500/30"
                >
                  [E] Put in Basket
                </button>
              )}
              {onPlaceHeldPart && (
                <button
                  onClick={onPlaceHeldPart}
                  className="whitespace-nowrap rounded bg-stone-800 px-2 py-1 text-stone-200 transition-colors hover:bg-stone-700"
                >
                  [G] Place Anywhere
                </button>
              )}
              {onStowHeldPart && (
                <button
                  onClick={onStowHeldPart}
                  className="whitespace-nowrap rounded bg-stone-800 px-2 py-1 text-stone-200 transition-colors hover:bg-stone-700"
                >
                  [B] Hand Bag ({hud.handBag.length}/{hud.maxHandBag})
                </button>
              )}
            </div>
          </div>
        )}

        {/* Event Notifications Stack (bottom-right above bar) */}
        {hud.notifications.length > 0 && (
          <div className="absolute bottom-2 right-0 flex max-w-xs flex-col items-end gap-1.5">
            {hud.notifications.map((n) => (
              <div
                key={n.id}
                className={`rounded border px-3 py-1.5 text-xs shadow ${
                  n.tone === 'warn'
                    ? 'border-red-500/40 bg-red-950/90 text-red-200'
                    : n.tone === 'loot'
                    ? 'border-amber-500/40 bg-stone-950/90 text-amber-200'
                    : 'border-white/10 bg-stone-950/88 text-stone-200'
                }`}
              >
                {n.text}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* BOTTOM ROW: Active/Nearby Vehicle Telemetry (Left) — Weapon/Shield Dock (Center) — Radar Summary (Right) */}
      <div className="flex items-end justify-between gap-4">
        {/* Bottom-Left: Vehicle Panel */}
        <div className="pointer-events-auto w-68">
          {vehicle ? (
            <div className="rounded-lg border border-white/10 bg-stone-950/88 p-3 shadow-lg">
              <div className="mb-2 flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-semibold text-stone-100">
                  <Car className="h-4 w-4 text-amber-400" />
                  <span>{vehicle.name}</span>
                </div>
                {hud.inVehicle && (
                  <span className="font-display font-mono-num text-base font-bold text-amber-400">
                    {vehicle.speedKmh} <span className="text-[11px] font-normal text-stone-400">km/h</span>
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <div className="mb-1 flex items-center justify-between text-stone-400">
                    <span className="flex items-center gap-1">
                      <Fuel className="h-3 w-3 text-amber-400" /> Fuel
                    </span>
                    <span className="font-mono-num text-stone-200">{Math.round(vehicle.fuel)}L</span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-sm bg-stone-800">
                    <div
                      className="h-full bg-amber-500"
                      style={{ width: `${Math.min(100, (vehicle.fuel / vehicle.maxFuel) * 100)}%` }}
                    />
                  </div>
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between text-stone-400">
                    <span className="flex items-center gap-1">
                      <Shield className="h-3 w-3 text-sky-400" /> Hull
                    </span>
                    <span className="font-mono-num text-stone-200">{Math.round(vehicle.hull)}</span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-sm bg-stone-800">
                    <div
                      className="h-full bg-sky-400"
                      style={{ width: `${Math.min(100, (vehicle.hull / vehicle.maxHull) * 100)}%` }}
                    />
                  </div>
                </div>
              </div>

              {hud.inVehicle && (
                <div className="mt-2.5 flex items-center justify-between border-t border-white/10 pt-2 text-[11px] text-stone-400">
                  <span>WASD Drive · Space Brake · E Exit</span>
                  <button
                    onClick={onToggleHeadlights}
                    className={`flex items-center gap-1 rounded px-2 py-0.5 font-medium ${
                      vehicle.headlightsOn ? 'bg-amber-500/20 text-amber-300' : 'text-stone-400 hover:text-stone-200'
                    }`}
                  >
                    <Lightbulb className="h-3 w-3" />
                    Lights [L]
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-lg border border-white/10 bg-stone-950/80 px-3 py-2 text-xs text-stone-400">
              WASD Move · Shift Sprint · Space Jump · Left-Click Fire · Q Shield
            </div>
          )}
        </div>

        {/* Bottom-Center: Equipment & Weapon Bar */}
        {!hud.inVehicle && (
          <div className="pointer-events-auto flex items-center gap-1.5 rounded-lg border border-white/10 bg-stone-950/88 p-1.5 shadow-lg">
            {(['arc_pistol', 'pulse_rifle', 'shock_baton'] as WeaponId[]).map((wId, idx) => {
              const unlocked = hud.unlockedWeapons.includes(wId);
              const active = hud.equippedWeapon === wId;
              const def = WEAPONS[wId];
              return (
                <button
                  key={wId}
                  disabled={!unlocked}
                  onClick={() => onEquipWeapon(wId)}
                  className={`flex items-center gap-2 whitespace-nowrap rounded px-3 py-1.5 text-xs transition-colors ${
                    active
                      ? 'bg-amber-500/20 text-amber-300 ring-1 ring-amber-400/50'
                      : unlocked
                      ? 'text-stone-300 hover:bg-stone-800'
                      : 'cursor-not-allowed text-stone-600'
                  }`}
                >
                  <span className="font-mono-num text-[11px] text-stone-400">[{idx + 1}]</span>
                  <span className="font-medium">{unlocked ? def.name : 'Locked'}</span>
                </button>
              );
            })}

            <div className="mx-1 h-5 w-px bg-white/10" />

            <div className="flex items-center gap-3 px-2 text-xs">
              <span className="flex items-center gap-1 text-sky-300" title="Arc Energy Charges">
                <Zap className="h-3.5 w-3.5" />
                <span className="font-mono-num">{activeWeapon.energyCost === 0 ? '∞' : hud.energyCells}</span>
              </span>
              <span className="flex items-center gap-1 text-stone-300" title="Deflector Shield Energy">
                <Shield className="h-3.5 w-3.5 text-sky-400" />
                <span className="font-mono-num">{hud.shieldEnergy}%</span>
              </span>
            </div>
          </div>
        )}

        {/* Bottom-Right: Threat & Exploration Counter */}
        <div className="pointer-events-auto flex items-center gap-4 rounded-lg border border-white/10 bg-stone-950/85 px-3.5 py-2 text-xs text-stone-300">
          <div>
            <span className="text-stone-400">Sites </span>
            <span className="font-mono-num font-semibold text-stone-100">
              {hud.landmarks.filter((l) => l.discovered).length}/{hud.landmarks.length}
            </span>
          </div>
          <span className="text-stone-700">/</span>
          <div>
            <span className="text-stone-400">Logs </span>
            <span className="font-mono-num font-semibold text-sky-300">
              {hud.loreLogs.filter((l) => l.found).length}/{hud.loreLogs.length}
            </span>
          </div>
          <span className="text-stone-700">/</span>
          <div>
            <span className="text-stone-400">Nearby Threats </span>
            <span className={`font-mono-num font-semibold ${hud.alienPings.some((p) => p.state === 'chase' || p.state === 'attack') ? 'text-red-400' : 'text-stone-100'}`}>
              {hud.alienPings.length}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
