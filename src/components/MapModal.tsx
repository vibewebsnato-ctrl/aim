import React, { useState } from 'react';
import { Car, Compass, FileText, MapPin, Navigation, Radio, X } from 'lucide-react';
import { crossRoadZ, highwayCenterX, riverCenterZ, spurRoadZ } from '../game/terrain';
import { GameHUDState } from '../types/game';

interface MapModalProps {
  hud: GameHUDState;
  onClose: () => void;
}

export const MapModal: React.FC<MapModalProps> = ({ hud, onClose }) => {
  const [zoomMode, setZoomMode] = useState<'sector' | 'local'>('sector');

  const halfSpan = zoomMode === 'sector' ? 1450 : 450;
  const centerX = zoomMode === 'sector' ? 0 : hud.playerX;
  const centerZ = zoomMode === 'sector' ? 0 : hud.playerZ;

  const toSvg = (wx: number, wz: number) => ({
    x: ((wx - (centerX - halfSpan)) / (halfSpan * 2)) * 500,
    y: ((wz - (centerZ - halfSpan)) / (halfSpan * 2)) * 500,
  });

  // Route 66 North-South Highway
  const nsPoints: string[] = [];
  for (let z = -1450; z <= 1450; z += 40) {
    const pt = toSvg(highwayCenterX(z), z);
    nsPoints.push(`${pt.x.toFixed(1)},${pt.y.toFixed(1)}`);
  }

  // East-West Cross-Desert Interstate
  const ewPoints: string[] = [];
  for (let x = -1150; x <= 1250; x += 40) {
    const pt = toSvg(x, crossRoadZ(x));
    ewPoints.push(`${pt.x.toFixed(1)},${pt.y.toFixed(1)}`);
  }

  // Southern Industrial Spur
  const spurPoints: string[] = [];
  for (let x = -520; x <= 680; x += 30) {
    const pt = toSvg(x, spurRoadZ(x));
    spurPoints.push(`${pt.x.toFixed(1)},${pt.y.toFixed(1)}`);
  }

  // Arroyo Dry Riverbed
  const riverPoints: string[] = [];
  for (let x = -1450; x <= 1450; x += 50) {
    const pt = toSvg(x, riverCenterZ(x));
    riverPoints.push(`${pt.x.toFixed(1)},${pt.y.toFixed(1)}`);
  }

  const pPos = toSvg(hud.playerX, hud.playerZ);
  const pDeg = (-hud.playerYaw * 180) / Math.PI;

  const sortedLandmarks = [...hud.landmarks].sort(
    (a, b) => Math.hypot(a.x - hud.playerX, a.z - hud.playerZ) - Math.hypot(b.x - hud.playerX, b.z - hud.playerZ)
  );

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/75 p-4">
      <div className="flex max-h-[88vh] w-full max-w-5xl flex-col rounded-xl border border-white/15 bg-stone-950 shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 px-6 py-4">
          <div className="flex items-center gap-3">
            <Compass className="h-5 w-5 text-amber-400" />
            <div>
              <h2 className="font-display text-xl font-bold tracking-wide text-stone-100">
                DESERT SECTOR MAP & LOGS
              </h2>
              <p className="text-xs text-stone-400">
                Region: <span className="text-amber-300">{hud.regionName}</span> · Coordinates:{' '}
                <span className="font-mono-num text-stone-200">
                  X {Math.round(hud.playerX)} / Z {Math.round(hud.playerZ)}
                </span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setZoomMode(zoomMode === 'sector' ? 'local' : 'sector')}
              className="rounded-lg border border-white/15 bg-stone-900 px-3 py-1.5 text-xs font-medium text-stone-200 transition-colors hover:bg-stone-800"
            >
              {zoomMode === 'sector' ? 'Switch to Local Zoom' : 'Switch to Full Sector'}
            </button>
            <button
              onClick={onClose}
              className="rounded-lg border border-white/10 p-2 text-stone-400 transition-colors hover:bg-stone-800 hover:text-stone-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="grid flex-1 grid-cols-1 gap-6 overflow-y-auto p-6 lg:grid-cols-5">
          {/* Top-Down SVG Map */}
          <div className="lg:col-span-3">
            <div className="relative aspect-square w-full overflow-hidden rounded-lg border border-white/10 bg-[#1a1510]">
              <svg viewBox="0 0 500 500" className="h-full w-full">
                {/* Grid lines */}
                {[100, 200, 300, 400].map((g) => (
                  <g key={g} stroke="rgba(255,255,255,0.05)" strokeWidth="1">
                    <line x1={g} y1={0} x2={g} y2={500} />
                    <line x1={0} y1={g} x2={500} y2={g} />
                  </g>
                ))}

                {/* Region Watermarks in Full Sector View */}
                {zoomMode === 'sector' && (
                  <g fill="rgba(255,255,255,0.14)" fontSize="11" fontWeight="700" textAnchor="middle">
                    <text x="115" y="190">RED MESA MOUNTAINS</text>
                    <text x="385" y="190">ALKALI SALT FLATS</text>
                    <text x="275" y="55">NORTH CANYON</text>
                    <text x="135" y="425">DRYWATER BASIN</text>
                    <text x="375" y="425">RUSTBELT INDUSTRIAL</text>
                  </g>
                )}

                {/* Arroyo Dry Riverbed */}
                <polyline
                  fill="none"
                  stroke="#3b2f24"
                  strokeWidth={zoomMode === 'sector' ? 8 : 16}
                  strokeLinecap="round"
                  points={riverPoints.join(' ')}
                />

                {/* Connected Highways */}
                {[nsPoints, ewPoints, spurPoints].map((pts, idx) => (
                  <g key={idx}>
                    <polyline
                      fill="none"
                      stroke="#57534e"
                      strokeWidth={zoomMode === 'sector' ? 5 : 9}
                      strokeLinecap="round"
                      points={pts.join(' ')}
                    />
                    <polyline
                      fill="none"
                      stroke="#ca8a04"
                      strokeWidth={zoomMode === 'sector' ? 1 : 1.5}
                      strokeDasharray="5 5"
                      points={pts.join(' ')}
                    />
                  </g>
                ))}

                {/* Landmarks */}
                {hud.landmarks.map((lm) => {
                  const pt = toSvg(lm.x, lm.z);
                  if (pt.x < -30 || pt.x > 530 || pt.y < -30 || pt.y > 530) return null;
                  return (
                    <g key={lm.id} transform={`translate(${pt.x}, ${pt.y})`}>
                      <circle
                        r={lm.discovered ? 5.5 : 4}
                        fill={lm.discovered ? '#f59e0b' : '#44403c'}
                        stroke="#0c0a09"
                        strokeWidth="1.5"
                      />
                      <text
                        x={8}
                        y={3.5}
                        fill={lm.discovered ? '#fde68a' : '#a8a29e'}
                        fontSize={zoomMode === 'sector' ? '8.5' : '10'}
                        fontWeight="600"
                      >
                        {lm.discovered ? lm.name : 'Unexplored'}
                      </text>
                    </g>
                  );
                })}

                {/* Vehicles */}
                {hud.vehicles.map((v) => {
                  const pt = toSvg(v.x, v.z);
                  if (pt.x < -10 || pt.x > 510 || pt.y < -10 || pt.y > 510) return null;
                  return (
                    <g key={v.id} transform={`translate(${pt.x}, ${pt.y})`}>
                      <rect x={-4} y={-4} width={8} height={8} rx={1.5} fill="#38bdf8" stroke="#0c0a09" strokeWidth="1.2" />
                    </g>
                  );
                })}

                {/* Alien Radar Pings */}
                {hud.alienPings.map((a) => {
                  const pt = toSvg(a.x, a.z);
                  if (pt.x < -10 || pt.x > 510 || pt.y < -10 || pt.y > 510) return null;
                  return (
                    <circle
                      key={a.id}
                      cx={pt.x}
                      cy={pt.y}
                      r={3.5}
                      fill={a.species === 'sentinel' ? '#c084fc' : '#ef4444'}
                      opacity={0.85}
                    />
                  );
                })}

                {/* Player Arrow */}
                <g transform={`translate(${pPos.x}, ${pPos.y}) rotate(${pDeg})`}>
                  <polygon points="0,-8 5,6 0,3.5 -5,6" fill="#ffffff" stroke="#0c0a09" strokeWidth="1.5" />
                </g>
              </svg>

              {/* Map Legend */}
              <div className="absolute bottom-3 left-3 flex flex-wrap gap-3 rounded border border-white/10 bg-stone-950/90 px-3 py-1.5 text-[11px] text-stone-300">
                <span className="flex items-center gap-1"><Navigation className="h-3 w-3 text-white" /> You</span>
                <span className="flex items-center gap-1"><Car className="h-3 w-3 text-sky-400" /> Vehicle</span>
                <span className="flex items-center gap-1"><MapPin className="h-3 w-3 text-amber-400" /> Location</span>
                <span className="flex items-center gap-1"><Radio className="h-3 w-3 text-red-400" /> Alien</span>
              </div>
            </div>
          </div>

          {/* Landmarks & Decoded Lore Logs */}
          <div className="flex flex-col gap-4 lg:col-span-2">
            <div className="rounded-lg border border-white/10 bg-stone-900/80 p-4">
              <h3 className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-stone-400">
                World Locations ({hud.landmarks.filter((l) => l.discovered).length}/{hud.landmarks.length})
              </h3>
              <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
                {sortedLandmarks.map((lm) => (
                  <div key={lm.id} className="rounded border border-white/5 bg-stone-950/70 p-2.5">
                    <div className="flex items-center justify-between text-xs font-semibold">
                      <span className={lm.discovered ? 'text-amber-300' : 'text-stone-400'}>
                        {lm.discovered ? lm.name : 'Unexplored Site'}
                      </span>
                      <span className="font-mono-num text-[11px] text-stone-500">
                        {Math.round(Math.hypot(lm.x - hud.playerX, lm.z - hud.playerZ))}m
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-stone-400">
                      {lm.discovered ? lm.description : `Signal detected around X:${lm.x}, Z:${lm.z}`}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-lg border border-white/10 bg-stone-900/80 p-4">
              <h3 className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-stone-400">
                <FileText className="h-3.5 w-3.5 text-sky-400" />
                Recovered Signal Logs ({hud.loreLogs.filter((l) => l.found).length}/{hud.loreLogs.length})
              </h3>
              <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
                {hud.loreLogs.map((log) => (
                  <div key={log.id} className="rounded border border-white/5 bg-stone-950/70 p-2.5">
                    <div className="text-xs font-semibold text-stone-200">
                      {log.found ? log.title : 'Encrypted Signal'}
                    </div>
                    <div className="text-[11px] text-stone-500">{log.location}</div>
                    {log.found && (
                      <p className="mt-1.5 text-xs leading-relaxed text-stone-300">{log.text}</p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
