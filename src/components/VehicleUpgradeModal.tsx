import React, { useState } from 'react';
import {
  Car,
  Check,
  DoorOpen,
  Fuel,
  Hand,
  Package,
  Palette,
  Shield,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import {
  CAR_PART_SLOT_META,
  CAR_PART_VARIANT_LABELS,
  CarPartSlot,
  CarPartVariant,
  GameHUDState,
  ITEM_CATALOG,
  VEHICLE_PAINT_OPTIONS,
  VEHICLE_UPGRADE_CATALOG,
  VehicleUpgradeSlot,
} from '../types/game';
import { CarWorkshopCanvas } from './CarWorkshopCanvas';

interface VehicleUpgradeModalProps {
  hud: GameHUDState;
  onClose: () => void;
  onUpgrade: (vehicleId: string, slot: VehicleUpgradeSlot, tier: number) => void;
  onPaint: (vehicleId: string, paintId: string) => void;
  onUseItem: (itemId: string) => void;
  onInstallPartFromBag: (vehicleId: string, partItemId: string) => void;
  onCraftAndInstallPart: (vehicleId: string, slot: CarPartSlot, variant: Exclude<CarPartVariant, 'none'>) => void;
  onRemovePartToBag: (vehicleId: string, slot: CarPartSlot) => void;
  onEquipPartInHands: (partItemId: string) => void;
  onStowHeldPart: () => void;
}

const SLOT_LABELS: { slot: VehicleUpgradeSlot; label: string }[] = [
  { slot: 'engine', label: 'Engine & Drivetrain' },
  { slot: 'armor', label: 'Chassis Armor' },
  { slot: 'tires', label: 'Desert Tires' },
  { slot: 'storage', label: 'Cargo & Tank' },
  { slot: 'lights', label: 'Lighting Array' },
  { slot: 'defense', label: 'Defensive System' },
];

const PART_SLOTS_ORDER: CarPartSlot[] = [
  'bonnet',
  'door_left',
  'door_right',
  'seat_driver',
  'seat_passenger',
  'engine_block',
  'front_bumper',
  'wheels',
];

const PART_VARIANTS: Exclude<CarPartVariant, 'none'>[] = ['stock', 'sport', 'armored'];

export const VehicleUpgradeModal: React.FC<VehicleUpgradeModalProps> = ({
  hud,
  onClose,
  onUpgrade,
  onPaint,
  onUseItem,
  onInstallPartFromBag,
  onCraftAndInstallPart,
  onRemovePartToBag,
  onEquipPartInHands,
  onStowHeldPart,
}) => {
  const defaultId = hud.activeVehicle?.id || hud.nearbyVehicle?.id || hud.vehicles[0]?.id;
  const [selectedId, setSelectedId] = useState<string>(defaultId);
  const [selectedSlot, setSelectedSlot] = useState<CarPartSlot>('bonnet');
  const [openPanels, setOpenPanels] = useState<boolean>(true);
  const [activeTab, setActiveTab] = useState<'parts' | 'upgrades'>('parts');

  const vehicle = hud.vehicles.find((v) => v.id === selectedId) || hud.vehicles[0];
  if (!vehicle) return null;

  const isNearOrInside =
    hud.activeVehicle?.id === vehicle.id || hud.nearbyVehicle?.id === vehicle.id;

  const fuelCount = hud.inventory.find((s) => s.itemId === 'fuel_jerrycan')?.quantity ?? 0;
  const repairCount = hud.inventory.find((s) => s.itemId === 'repair_kit')?.quantity ?? 0;

  const slotMeta = CAR_PART_SLOT_META[selectedSlot];
  const installedVariant = vehicle.parts[selectedSlot];
  const matchingBagParts = hud.ownedCarParts.filter((p) => p.slot === selectedSlot);

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/80 p-3 sm:p-5">
      <div className="flex h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-xl border border-white/15 bg-stone-950 shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-5 py-3.5">
          <div>
            <h2 className="font-display text-lg font-bold tracking-wide text-stone-100 sm:text-xl">
              3D CAR GARAGE &amp; PART MODIFICATION
            </h2>
            <p className="text-xs text-stone-400">
              Salvaged Alloy: <span className="font-mono-num font-semibold text-amber-400">{hud.scrapCount}</span>
              {' · '}Parts Bag: <span className="font-mono-num font-semibold text-sky-300">{hud.ownedCarParts.length}</span>
              {' · '}Click any part directly on the 3D vehicle to modify, detach, or fit
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex items-center rounded-lg border border-white/10 bg-stone-900 p-1">
              <button
                onClick={() => setActiveTab('parts')}
                className={`whitespace-nowrap rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                  activeTab === 'parts'
                    ? 'bg-amber-500 text-stone-950'
                    : 'text-stone-300 hover:text-stone-100'
                }`}
              >
                Body &amp; Parts
              </button>
              <button
                onClick={() => setActiveTab('upgrades')}
                className={`whitespace-nowrap rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                  activeTab === 'upgrades'
                    ? 'bg-amber-500 text-stone-950'
                    : 'text-stone-300 hover:text-stone-100'
                }`}
              >
                Upgrades &amp; Paint
              </button>
            </div>
            <button
              onClick={onClose}
              className="rounded-lg border border-white/10 p-2 text-stone-400 transition-colors hover:bg-stone-800 hover:text-stone-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Vehicle Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-5 py-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {hud.vehicles.map((v) => (
              <button
                key={v.id}
                onClick={() => setSelectedId(v.id)}
                className={`flex items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  v.id === vehicle.id
                    ? 'bg-amber-500 text-stone-950'
                    : 'bg-stone-900 text-stone-300 hover:bg-stone-800'
                }`}
              >
                <Car className="h-3.5 w-3.5" />
                {v.name}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            {hud.heldPart && (
              <button
                onClick={onStowHeldPart}
                className="flex items-center gap-1.5 whitespace-nowrap rounded border border-sky-400/40 bg-sky-500/15 px-2.5 py-1 text-xs font-medium text-sky-300 hover:bg-sky-500/25"
              >
                <Package className="h-3.5 w-3.5" />
                Stow Held: {hud.heldPart.label}
              </button>
            )}
            <button
              onClick={() => setOpenPanels((prev) => !prev)}
              className={`flex items-center gap-1.5 whitespace-nowrap rounded-md border px-3 py-1 text-xs font-medium transition-colors ${
                openPanels
                  ? 'border-amber-400/50 bg-amber-500/20 text-amber-300'
                  : 'border-white/10 bg-stone-900 text-stone-300 hover:bg-stone-800'
              }`}
            >
              <DoorOpen className="h-3.5 w-3.5" />
              {openPanels ? 'Close Doors & Bonnet' : 'Open Doors & Bonnet'}
            </button>
          </div>
        </div>

        {/* Main Studio Body */}
        <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-12">
          {/* Left: Live 3D Realistic Car Modification Viewport */}
          <div className="flex min-h-[280px] flex-col gap-2.5 border-b border-white/10 p-4 lg:col-span-7 lg:border-b-0 lg:border-r">
            <div className="min-h-0 flex-1">
              <CarWorkshopCanvas
                vehicle={vehicle}
                selectedSlot={selectedSlot}
                openPanels={openPanels}
                onSelectSlot={setSelectedSlot}
              />
            </div>

            {/* Quick Part Mount Selector Strip */}
            <div className="flex flex-wrap items-center gap-1.5">
              {PART_SLOTS_ORDER.map((slot) => {
                const active = selectedSlot === slot;
                const fitted = vehicle.parts[slot] !== 'none';
                return (
                  <button
                    key={slot}
                    onClick={() => setSelectedSlot(slot)}
                    className={`flex items-center gap-1.5 whitespace-nowrap rounded border px-2.5 py-1 text-xs font-medium transition-colors ${
                      active
                        ? 'border-amber-400 bg-amber-500 text-stone-950'
                        : fitted
                        ? 'border-white/10 bg-stone-900 text-stone-200 hover:bg-stone-800'
                        : 'border-red-500/35 bg-red-950/30 text-red-300 hover:bg-red-950/50'
                    }`}
                  >
                    <span>{CAR_PART_SLOT_META[slot].shortLabel}</span>
                    {!fitted && <span className="text-[10px] opacity-80">(Empty)</span>}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right: Part Modification / Upgrades & Paint Panel */}
          <div className="flex min-h-0 flex-col overflow-y-auto p-4 lg:col-span-5">
            {activeTab === 'parts' ? (
              <div className="space-y-4">
                {/* Selected Mount Slot Panel */}
                <div className="rounded-lg border border-white/10 bg-stone-900/90 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-xs font-medium text-amber-400">Selected Car Mount</div>
                      <h3 className="font-display text-base font-bold text-stone-100">
                        {slotMeta.label}
                      </h3>
                    </div>
                    {installedVariant !== 'none' && (
                      <button
                        onClick={() => onRemovePartToBag(vehicle.id, selectedSlot)}
                        className="flex items-center gap-1.5 whitespace-nowrap rounded border border-red-500/35 bg-red-950/35 px-2.5 py-1 text-xs font-medium text-red-200 transition-colors hover:bg-red-900/50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Detach
                      </button>
                    )}
                  </div>

                  <p className="mt-1 text-xs text-stone-400">{slotMeta.description}</p>

                  <div className="mt-3 flex items-center justify-between rounded border border-white/10 bg-stone-950 px-3 py-2 text-xs">
                    <span className="text-stone-400">Currently Mounted:</span>
                    <span
                      className={`font-semibold ${
                        installedVariant === 'none' ? 'text-red-400' : 'text-emerald-300'
                      }`}
                    >
                      {installedVariant === 'none'
                        ? 'Missing / Empty'
                        : CAR_PART_VARIANT_LABELS[installedVariant]}
                    </span>
                  </div>
                </div>

                {/* Matching Parts in Player Bag */}
                <div className="rounded-lg border border-white/10 bg-stone-900/80 p-4">
                  <div className="mb-2.5 flex items-center justify-between text-xs">
                    <span className="font-semibold text-stone-100">
                      {slotMeta.shortLabel} Parts in Hand Bag
                    </span>
                    <span className="font-mono-num text-stone-400">
                      {matchingBagParts.length} matching · Bag {hud.handBag.length}/{hud.maxHandBag}
                    </span>
                  </div>

                  {matchingBagParts.length === 0 ? (
                    <p className="text-xs text-stone-400">
                      No loose {slotMeta.label.toLowerCase()} stored in your Parts Bag. Pick parts up in the desert or fabricate one below.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {matchingBagParts.map((part) => (
                        <div
                          key={part.id}
                          className="flex items-center justify-between gap-2 rounded border border-white/10 bg-stone-950 px-3 py-2"
                        >
                          <div className="text-xs font-medium text-stone-200">{part.label}</div>
                          <div className="flex items-center gap-1.5">
                            <button
                              onClick={() => {
                                onEquipPartInHands(part.id);
                                onClose();
                              }}
                              className="flex items-center gap-1 whitespace-nowrap rounded border border-white/10 bg-stone-900 px-2.5 py-1 text-xs text-stone-200 hover:bg-stone-800"
                              title="Hold in hands to carry and set manually in 3D world"
                            >
                              <Hand className="h-3 w-3" />
                              Hold
                            </button>
                            <button
                              onClick={() => onInstallPartFromBag(vehicle.id, part.id)}
                              className="whitespace-nowrap rounded bg-amber-500 px-2.5 py-1 text-xs font-semibold text-stone-950 hover:bg-amber-400"
                            >
                              Set on Car
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Fabricate & Fit Variant Directly */}
                <div className="rounded-lg border border-white/10 bg-stone-900/80 p-4">
                  <div className="mb-2.5 flex items-center justify-between text-xs">
                    <span className="font-semibold text-stone-100">
                      Fabricate &amp; Fit {slotMeta.shortLabel}
                    </span>
                    <span className="text-stone-400">Uses Salvaged Alloy</span>
                  </div>

                  <div className="space-y-2">
                    {PART_VARIANTS.map((variant) => {
                      const cost = variant === 'armored' ? 5 : variant === 'sport' ? 3 : 1;
                      const isCurrent = installedVariant === variant;
                      const canAfford = hud.scrapCount >= cost;
                      return (
                        <div
                          key={variant}
                          className={`flex items-center justify-between gap-2 rounded border px-3 py-2 ${
                            isCurrent
                              ? 'border-emerald-500/40 bg-emerald-950/25'
                              : 'border-white/10 bg-stone-950'
                          }`}
                        >
                          <div>
                            <div className="text-xs font-semibold text-stone-100">
                              {CAR_PART_VARIANT_LABELS[variant]}
                            </div>
                            <div className="text-[11px] text-stone-400">
                              Cost: <span className={canAfford ? 'text-amber-300' : 'text-red-400'}>{cost} Alloy</span>
                            </div>
                          </div>

                          {isCurrent ? (
                            <span className="flex items-center gap-1 whitespace-nowrap rounded bg-emerald-500/20 px-2.5 py-1 text-xs font-medium text-emerald-300">
                              <Check className="h-3.5 w-3.5" />
                              Fitted
                            </span>
                          ) : (
                            <button
                              disabled={!canAfford}
                              onClick={() => onCraftAndInstallPart(vehicle.id, selectedSlot, variant)}
                              className="whitespace-nowrap rounded bg-amber-500 px-3 py-1 text-xs font-semibold text-stone-950 transition-colors hover:bg-amber-400 disabled:cursor-not-allowed disabled:bg-stone-800 disabled:text-stone-500"
                            >
                              Fit Part
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* All Collected Parts Overview */}
                {hud.ownedCarParts.length > 0 && (
                  <div className="rounded-lg border border-white/10 bg-stone-900/80 p-4">
                    <div className="mb-2 text-xs font-semibold text-stone-200">
                      All Parts in Bag ({hud.ownedCarParts.length})
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {hud.ownedCarParts.map((p) => (
                        <button
                          key={p.id}
                          onClick={() => {
                            setSelectedSlot(p.slot);
                            onInstallPartFromBag(vehicle.id, p.id);
                          }}
                          className="rounded border border-white/10 bg-stone-950 px-2.5 py-1 text-xs text-stone-200 hover:border-amber-400/50 hover:text-amber-300"
                        >
                          + {p.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-4">
                {/* Maintenance & Clearcoat Paint */}
                <div className="rounded-lg border border-white/10 bg-stone-900/90 p-4 space-y-4">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <div className="mb-1 flex items-center justify-between text-xs">
                        <span className="flex items-center gap-1 text-stone-300">
                          <Fuel className="h-3.5 w-3.5 text-amber-400" /> Fuel
                        </span>
                        <span className="font-mono-num text-stone-100">
                          {Math.round(vehicle.fuel)}/{vehicle.maxFuel}L
                        </span>
                      </div>
                      <button
                        disabled={!isNearOrInside || fuelCount <= 0 || vehicle.fuel >= vehicle.maxFuel}
                        onClick={() => onUseItem('fuel_jerrycan')}
                        className="w-full rounded border border-amber-500/40 bg-amber-500/15 px-2.5 py-1 text-xs font-medium text-amber-300 hover:bg-amber-500/25 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        Refuel ({fuelCount})
                      </button>
                    </div>

                    <div>
                      <div className="mb-1 flex items-center justify-between text-xs">
                        <span className="flex items-center gap-1 text-stone-300">
                          <Shield className="h-3.5 w-3.5 text-sky-400" /> Hull
                        </span>
                        <span className="font-mono-num text-stone-100">
                          {Math.round(vehicle.hull)}/{vehicle.maxHull}
                        </span>
                      </div>
                      <button
                        disabled={!isNearOrInside || repairCount <= 0 || vehicle.hull >= vehicle.maxHull}
                        onClick={() => onUseItem('repair_kit')}
                        className="w-full rounded border border-sky-400/40 bg-sky-500/15 px-2.5 py-1 text-xs font-medium text-sky-300 hover:bg-sky-500/25 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        Repair ({repairCount})
                      </button>
                    </div>
                  </div>

                  <div className="border-t border-white/10 pt-3">
                    <div className="mb-2 flex items-center gap-1.5 text-xs font-medium text-stone-300">
                      <Palette className="h-3.5 w-3.5 text-amber-400" />
                      Clearcoat Paint Finish
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {VEHICLE_PAINT_OPTIONS.map((p) => {
                        const active = vehicle.paintId === p.id;
                        return (
                          <button
                            key={p.id}
                            onClick={() => onPaint(vehicle.id, p.id)}
                            className={`flex items-center gap-1.5 rounded border px-2 py-1.5 text-left text-[11px] transition-colors ${
                              active
                                ? 'border-amber-400 bg-stone-800 text-stone-100'
                                : 'border-white/10 bg-stone-950 text-stone-400 hover:border-white/25'
                            }`}
                          >
                            <span
                              className="h-3 w-3 shrink-0 rounded-sm border border-white/20"
                              style={{ backgroundColor: p.hex }}
                            />
                            <span className="truncate">{p.name.split(' ')[1] || p.name}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* 6 Upgrade Slots */}
                {SLOT_LABELS.map(({ slot, label }) => {
                  const currentTier = vehicle.upgrades[slot];
                  const tiers = VEHICLE_UPGRADE_CATALOG.filter((o) => o.slot === slot);

                  return (
                    <div
                      key={slot}
                      className="rounded-lg border border-white/10 bg-stone-900/80 p-3.5"
                    >
                      <div className="mb-2.5 flex items-center justify-between">
                        <h3 className="flex items-center gap-1.5 text-xs font-semibold text-stone-100">
                          <Wrench className="h-3.5 w-3.5 text-amber-400" />
                          {label}
                        </h3>
                        <span className="font-mono-num text-xs text-stone-400">
                          Tier {currentTier}/2
                        </span>
                      </div>

                      <div className="space-y-2">
                        {tiers.map((opt) => {
                          const installed = currentTier >= opt.tier;
                          const lockedByPrev = opt.tier === 2 && currentTier < 1;
                          const hasScrap = hud.scrapCount >= opt.scrapCost;
                          const reqPartQty = opt.requiredItemId
                            ? hud.inventory.find((s) => s.itemId === opt.requiredItemId)?.quantity ?? 0
                            : 1;
                          const hasPart = !opt.requiredItemId || reqPartQty >= 1;
                          const canInstall = !installed && !lockedByPrev && hasScrap && hasPart;

                          return (
                            <div
                              key={opt.tier}
                              className={`rounded border p-2.5 ${
                                installed
                                  ? 'border-emerald-500/35 bg-emerald-950/20'
                                  : 'border-white/10 bg-stone-950/75'
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div>
                                  <div className="flex items-center gap-1.5 text-xs font-semibold text-stone-100">
                                    <span>T{opt.tier}: {opt.name}</span>
                                    <span className="text-amber-400">({opt.statLabel})</span>
                                  </div>
                                  <p className="mt-0.5 text-[11px] text-stone-400">{opt.description}</p>
                                  <p className="mt-1 text-[11px] text-stone-400">
                                    Cost: <span className={hasScrap ? 'text-stone-200' : 'text-red-400'}>{opt.scrapCost} Alloy</span>
                                    {opt.requiredItemId && (
                                      <>
                                        {' + '}
                                        <span className={hasPart ? 'text-stone-200' : 'text-red-400'}>
                                          1x {ITEM_CATALOG[opt.requiredItemId]?.name}
                                        </span>
                                      </>
                                    )}
                                  </p>
                                </div>

                                {installed ? (
                                  <span className="flex items-center gap-1 whitespace-nowrap rounded bg-emerald-500/20 px-2 py-1 text-xs font-medium text-emerald-300">
                                    <Check className="h-3 w-3" />
                                    Fitted
                                  </span>
                                ) : (
                                  <button
                                    disabled={!canInstall}
                                    onClick={() => onUpgrade(vehicle.id, slot, opt.tier)}
                                    className="whitespace-nowrap rounded bg-amber-500 px-2.5 py-1 text-xs font-semibold text-stone-950 transition-colors hover:bg-amber-400 disabled:cursor-not-allowed disabled:bg-stone-800 disabled:text-stone-500"
                                  >
                                    {lockedByPrev ? 'Need T1' : 'Install'}
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
