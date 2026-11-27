import React, { useState } from 'react';
import {
  Backpack,
  Car,
  CircleDot,
  Cog,
  Cpu,
  Crosshair,
  Droplets,
  Fuel,
  Gauge,
  Hand,
  HeartPulse,
  Package,
  Shield,
  Trash2,
  Utensils,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { GameHUDState, HandBagObject, ITEM_CATALOG, ItemCategory } from '../types/game';

interface InventoryModalProps {
  hud: GameHUDState;
  onClose: () => void;
  onUseItem: (itemId: string) => void;
  onDropItem: (itemId: string) => void;
  onRemoveFromHandBag: (bagObjectId: string) => void;
  onHoldFromHandBag: (bagObjectId: string) => void;
  onUseHandBagObject: (bagObjectId: string) => void;
}

function renderItemIcon(iconKey: string) {
  const cls = 'h-5 w-5 text-amber-400';
  switch (iconKey) {
    case 'droplets':
      return <Droplets className="h-5 w-5 text-sky-400" />;
    case 'utensils':
      return <Utensils className="h-5 w-5 text-emerald-400" />;
    case 'heart-pulse':
      return <HeartPulse className="h-5 w-5 text-red-400" />;
    case 'fuel':
      return <Fuel className="h-5 w-5 text-amber-500" />;
    case 'wrench':
      return <Wrench className={cls} />;
    case 'zap':
      return <Zap className="h-5 w-5 text-sky-300" />;
    case 'cog':
      return <Cog className="h-5 w-5 text-stone-300" />;
    case 'gauge':
      return <Gauge className={cls} />;
    case 'shield':
      return <Shield className="h-5 w-5 text-sky-400" />;
    case 'circle-dot':
      return <CircleDot className={cls} />;
    case 'cpu':
      return <Cpu className="h-5 w-5 text-cyan-300" />;
    default:
      return <Crosshair className={cls} />;
  }
}

function renderHandBagIcon(obj: HandBagObject) {
  if (obj.data.kind === 'car_part') {
    return <Car className="h-5 w-5 text-amber-400" />;
  }
  const key = obj.data.propKind;
  if (key === 'fuel_jerrycan') return <Fuel className="h-5 w-5 text-red-400" />;
  if (key === 'water_bottle') return <Droplets className="h-5 w-5 text-sky-400" />;
  if (key === 'ration_pack') return <Utensils className="h-5 w-5 text-emerald-400" />;
  if (key === 'med_injector') return <HeartPulse className="h-5 w-5 text-red-400" />;
  if (key === 'repair_kit') return <Wrench className="h-5 w-5 text-amber-400" />;
  if (key === 'energy_cell') return <Zap className="h-5 w-5 text-sky-300" />;
  if (key === 'scrap_metal') return <Cog className="h-5 w-5 text-stone-300" />;
  if (key === 'turbo_intake') return <Gauge className="h-5 w-5 text-amber-400" />;
  if (key === 'exo_plating') return <Shield className="h-5 w-5 text-sky-400" />;
  if (key === 'dune_paddles') return <CircleDot className="h-5 w-5 text-amber-400" />;
  if (key === 'arc_capacitor') return <Cpu className="h-5 w-5 text-cyan-300" />;
  if (key === 'pulse_rifle') return <Crosshair className="h-5 w-5 text-amber-400" />;
  return <Package className="h-5 w-5 text-amber-300" />;
}

export const InventoryModal: React.FC<InventoryModalProps> = ({
  hud,
  onClose,
  onUseItem,
  onDropItem,
  onRemoveFromHandBag,
  onHoldFromHandBag,
  onUseHandBagObject,
}) => {
  const [section, setSection] = useState<'handbag' | 'supplies'>('handbag');
  const [filter, setFilter] = useState<'all' | ItemCategory>('all');
  const [selectedForRemovalId, setSelectedForRemovalId] = useState<string | null>(null);

  const filtered = hud.inventory.filter((slot) => {
    if (filter === 'all') return true;
    const def = ITEM_CATALOG[slot.itemId];
    return def?.category === filter;
  });

  const emptySlotsCount = Math.max(0, hud.maxHandBag - hud.handBag.length);

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/75 p-4">
      <div className="flex max-h-[88vh] w-full max-w-4xl flex-col rounded-xl border border-white/15 bg-stone-950 shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-6 py-4">
          <div>
            <h2 className="font-display text-xl font-bold tracking-wide text-stone-100">
              HAND BAG &amp; SURVIVAL SUPPLIES
            </h2>
            <p className="text-xs text-stone-400">
              Hand Bag:{' '}
              <span className="font-mono-num font-semibold text-amber-300">
                {hud.handBag.length} / {hud.maxHandBag} Objects
              </span>
              {' · '}Carry Load:{' '}
              <span className="font-mono-num text-stone-200">
                {hud.carryWeight} / {hud.maxCarryWeight} kg
              </span>
              {' · '}Salvaged Alloy:{' '}
              <span className="font-mono-num text-amber-400">{hud.scrapCount}</span>
            </p>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center rounded-lg border border-white/10 bg-stone-900 p-1 text-xs">
              <button
                onClick={() => setSection('handbag')}
                className={`flex items-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1.5 font-semibold transition-colors ${
                  section === 'handbag'
                    ? 'bg-amber-500 text-stone-950'
                    : 'text-stone-300 hover:text-stone-100'
                }`}
              >
                <Backpack className="h-3.5 w-3.5" />
                Hand Bag ({hud.handBag.length}/{hud.maxHandBag})
              </button>
              <button
                onClick={() => setSection('supplies')}
                className={`whitespace-nowrap rounded-md px-3 py-1.5 font-semibold transition-colors ${
                  section === 'supplies'
                    ? 'bg-amber-500 text-stone-950'
                    : 'text-stone-300 hover:text-stone-100'
                }`}
              >
                Supplies &amp; Ammo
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

        {section === 'handbag' ? (
          <div className="flex-1 overflow-y-auto p-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/25 bg-stone-900/90 px-4 py-2.5 text-xs text-stone-300">
              <span>
                Double-click any stored object to{' '}
                <strong className="text-amber-300">Remove from Hand Bag</strong> and place it back into the world (or hold it to load into your pickup basket).
              </span>
              <span className="font-mono-num font-semibold text-stone-200">
                {hud.handBag.length} / {hud.maxHandBag} Max
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {hud.handBag.map((obj, index) => {
                const isSelected = selectedForRemovalId === obj.id;
                return (
                  <div
                    key={obj.id}
                    onDoubleClick={() => setSelectedForRemovalId(isSelected ? null : obj.id)}
                    className={`flex cursor-pointer flex-col justify-between rounded-lg border p-3.5 transition-colors select-none ${
                      isSelected
                        ? 'border-red-400/70 bg-red-950/30'
                        : 'border-white/15 bg-stone-900/90 hover:border-amber-400/40'
                    }`}
                    title="Double-click to open Remove from Hand Bag option"
                  >
                    <div className="flex items-start gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-stone-950">
                        {renderHandBagIcon(obj)}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono-num text-[11px] text-stone-400">
                            Slot #{index + 1}
                          </span>
                          <span className="truncate text-[11px] text-amber-400">
                            {obj.categoryLabel}
                          </span>
                        </div>
                        <h3 className="truncate text-sm font-semibold text-stone-100">
                          {obj.label}
                        </h3>
                        <p className="truncate text-xs text-stone-400">{obj.subtitle}</p>
                      </div>
                    </div>

                    {isSelected ? (
                      <div className="mt-3 space-y-1.5 border-t border-red-400/25 pt-2.5">
                        <div className="text-[11px] font-semibold text-red-300">
                          Remove this object from Hand Bag?
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            onClick={() => {
                              onRemoveFromHandBag(obj.id);
                              setSelectedForRemovalId(null);
                            }}
                            className="flex flex-1 items-center justify-center gap-1.5 rounded bg-red-500 px-2.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-red-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Remove from Hand Bag
                          </button>
                          <button
                            onClick={() => setSelectedForRemovalId(null)}
                            className="rounded border border-white/15 bg-stone-900 px-2.5 py-1.5 text-xs text-stone-300 hover:bg-stone-800"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="mt-3 flex items-center justify-between gap-1.5 border-t border-white/5 pt-2.5">
                        <span className="text-[11px] text-stone-500">Double-click to remove</span>
                        <div className="flex items-center gap-1.5">
                          {obj.data.kind === 'prop' && (
                            <button
                              onClick={() => onUseHandBagObject(obj.id)}
                              className="rounded bg-amber-500 px-2.5 py-1 text-xs font-semibold text-stone-950 transition-colors hover:bg-amber-400"
                            >
                              Use
                            </button>
                          )}
                          <button
                            onClick={() => {
                              onHoldFromHandBag(obj.id);
                              onClose();
                            }}
                            className="flex items-center gap-1 rounded border border-white/10 bg-stone-950 px-2.5 py-1 text-xs text-stone-200 transition-colors hover:bg-stone-800"
                            title="Hold in hands to place in pickup basket or anywhere"
                          >
                            <Hand className="h-3 w-3 text-amber-400" />
                            Hold
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}

              {Array.from({ length: emptySlotsCount }).map((_, idx) => (
                <div
                  key={`empty_${idx}`}
                  className="flex h-28 flex-col items-center justify-center rounded-lg border border-dashed border-white/10 bg-stone-950/60 p-3 text-center"
                >
                  <span className="font-mono-num text-xs text-stone-600">
                    Empty Slot #{hud.handBag.length + idx + 1}
                  </span>
                  <span className="mt-1 text-[11px] text-stone-600">
                    Double-click any 3D object to store
                  </span>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <>
            {/* Category Filter Tabs */}
            <div className="flex flex-wrap items-center gap-1.5 border-b border-white/10 px-6 py-3">
              {[
                { id: 'all', label: 'All Supplies' },
                { id: 'consumable', label: 'Supplies' },
                { id: 'fuel', label: 'Fuel' },
                { id: 'repair', label: 'Repair' },
                { id: 'vehicle-part', label: 'Vehicle Parts' },
                { id: 'ammo', label: 'Ammo' },
                { id: 'collectible', label: 'Artifacts' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setFilter(tab.id as 'all' | ItemCategory)}
                  className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                    filter === tab.id
                      ? 'bg-amber-500 text-stone-950'
                      : 'bg-stone-900 text-stone-300 hover:bg-stone-800'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Supplies Grid */}
            <div className="flex-1 overflow-y-auto p-6">
              {filtered.length === 0 ? (
                <div className="flex h-48 flex-col items-center justify-center rounded-lg border border-dashed border-white/10 text-center">
                  <p className="text-sm text-stone-400">No items in this category.</p>
                  <p className="mt-1 text-xs text-stone-500">
                    Pick up objects in the world or unpack stored items from your Hand Bag.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {filtered.map((slot) => {
                    const def = ITEM_CATALOG[slot.itemId];
                    if (!def) return null;
                    const canUse = Boolean(
                      def.effect &&
                        (def.category === 'consumable' ||
                          def.category === 'fuel' ||
                          def.category === 'repair')
                    );

                    return (
                      <div
                        key={slot.itemId}
                        className="flex flex-col justify-between rounded-lg border border-white/10 bg-stone-900/90 p-4"
                      >
                        <div className="flex items-start gap-3">
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-stone-950">
                            {renderItemIcon(def.iconKey)}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <h3 className="truncate text-sm font-semibold text-stone-100">
                                {def.name}
                              </h3>
                              <span className="font-mono-num text-xs font-semibold text-amber-400">
                                x{slot.quantity}
                              </span>
                            </div>
                            <p className="mt-0.5 text-[11px] uppercase tracking-wider text-stone-400">
                              {def.rarity} · {(def.weight * slot.quantity).toFixed(1)} kg
                            </p>
                            <p className="mt-2 text-xs leading-relaxed text-stone-300">
                              {def.description}
                            </p>
                          </div>
                        </div>

                        <div className="mt-3 flex items-center justify-end gap-2 border-t border-white/5 pt-2.5">
                          {canUse && (
                            <button
                              onClick={() => onUseItem(slot.itemId)}
                              className="rounded bg-amber-500 px-3 py-1 text-xs font-semibold text-stone-950 transition-colors hover:bg-amber-400"
                            >
                              {def.category === 'fuel'
                                ? 'Refuel Vehicle'
                                : def.category === 'repair'
                                ? 'Repair Hull'
                                : 'Use'}
                            </button>
                          )}
                          <button
                            onClick={() => onDropItem(slot.itemId)}
                            title="Discard 1"
                            className="flex items-center gap-1 rounded border border-white/10 px-2.5 py-1 text-xs text-stone-400 transition-colors hover:border-red-500/40 hover:text-red-300"
                          >
                            <Trash2 className="h-3 w-3" />
                            Drop
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
