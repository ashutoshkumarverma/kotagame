import { useEffect, useMemo, useRef, useState } from 'react';
import {
  HOSTEL_SPAWNS,
  KOTA_BUILDINGS,
  KOTA_DISTRICTS,
  KOTA_LANDMARKS,
  KOTA_ROADS,
  WORLD_HALF_EXTENT,
} from '@kota/game-config';

export interface NavWaypoint {
  id: string;
  name: string;
  category: string;
  x: number;
  z: number;
}

interface KotaNavigationHudProps {
  playerPos: { x: number; z: number; rotY: number };
  waypoint: NavWaypoint | null;
  onSelectWaypoint: (wp: NavWaypoint | null) => void;
  mapOpen: boolean;
  onToggleMap: () => void;
  notes?: Array<{ x: number; z: number; rarity: string }>;
  remotePlayers?: Array<{ x: number; z: number; alive: boolean }>;
}

function getCompassBearing(dx: number, dz: number): string {
  // +Z is North, +X is East
  const angle = Math.atan2(dx, dz) * (180 / Math.PI);
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const idx = Math.round(((angle + 360) % 360) / 45) % 8;
  return dirs[idx];
}

export function KotaNavigationHud({
  playerPos,
  waypoint,
  onSelectWaypoint,
  mapOpen,
  onToggleMap,
  notes = [],
  remotePlayers = [],
}: KotaNavigationHudProps) {
  const miniCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [filterCategory, setFilterCategory] = useState<string>('all');

  const allWaypoints = useMemo<NavWaypoint[]>(() => {
    const list: NavWaypoint[] = [];
    KOTA_LANDMARKS.forEach((lm) =>
      list.push({ id: lm.id, name: lm.name, category: 'landmark', x: lm.x, z: lm.z }),
    );
    HOSTEL_SPAWNS.forEach((h) =>
      list.push({ id: h.id, name: h.name, category: 'hostel', x: h.x, z: h.z }),
    );
    KOTA_BUILDINGS.forEach((b) =>
      list.push({ id: b.id, name: b.name, category: b.kind, x: b.x, z: b.z }),
    );
    return list;
  }, []);

  const filteredWaypoints = useMemo(() => {
    if (filterCategory === 'all') return allWaypoints;
    if (filterCategory === 'food') {
      return allWaypoints.filter(
        (w) => w.category === 'chai' || w.category === 'mess' || w.category === 'restaurant',
      );
    }
    if (filterCategory === 'shops') {
      return allWaypoints.filter(
        (w) => w.category === 'market' || w.category === 'photocopy' || w.category === 'stationery',
      );
    }
    if (filterCategory === 'parks') {
      return allWaypoints.filter((w) => w.category === 'park' || w.category === 'hangout');
    }
    return allWaypoints.filter((w) => w.category === filterCategory);
  }, [allWaypoints, filterCategory]);

  // Draw crisp 2D Minimap canvas
  useEffect(() => {
    const canvas = miniCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const size = 152;
    const toCanvas = (wx: number, wz: number) => ({
      cx: ((wx + WORLD_HALF_EXTENT) / (WORLD_HALF_EXTENT * 2)) * size,
      cy: ((WORLD_HALF_EXTENT - wz) / (WORLD_HALF_EXTENT * 2)) * size,
    });

    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = '#18181B';
    ctx.fillRect(0, 0, size, size);

    // District tiles
    KOTA_DISTRICTS.forEach((d) => {
      const tl = toCanvas(d.minX, d.maxZ);
      const br = toCanvas(d.maxX, d.minZ);
      ctx.fillStyle = d.groundColor;
      ctx.globalAlpha = 0.65;
      ctx.fillRect(tl.cx, tl.cy, br.cx - tl.cx, br.cy - tl.cy);
    });
    ctx.globalAlpha = 1;

    // Chambal river strip
    ctx.fillStyle = '#0E7490';
    ctx.fillRect(0, 0, size, 10);

    // Roads
    ctx.fillStyle = '#27272A';
    KOTA_ROADS.forEach((r) => {
      const tl = toCanvas(r.x - r.width / 2, r.z + r.depth / 2);
      const br = toCanvas(r.x + r.width / 2, r.z - r.depth / 2);
      ctx.fillRect(tl.cx, tl.cy, Math.max(2, br.cx - tl.cx), Math.max(2, br.cy - tl.cy));
    });

    // Buildings
    KOTA_BUILDINGS.forEach((b) => {
      const tl = toCanvas(b.x - b.width / 2, b.z + b.depth / 2);
      const br = toCanvas(b.x + b.width / 2, b.z - b.depth / 2);
      ctx.fillStyle = b.solid ? b.accentColor : '#22C55E';
      ctx.fillRect(tl.cx, tl.cy, Math.max(2.5, br.cx - tl.cx), Math.max(2.5, br.cy - tl.cy));
    });

    // Hostels
    HOSTEL_SPAWNS.forEach((h) => {
      const p = toCanvas(h.x, h.z);
      ctx.fillStyle = h.uniformColor;
      ctx.beginPath();
      ctx.arc(p.cx, p.cy, 2.8, 0, Math.PI * 2);
      ctx.fill();
    });

    // Active Notes
    notes.forEach((n) => {
      const p = toCanvas(n.x, n.z);
      ctx.fillStyle =
        n.rarity === 'legendary'
          ? '#10B981'
          : n.rarity === 'golden'
            ? '#F59E0B'
            : n.rarity === 'rare'
              ? '#38BDF8'
              : '#E5E7EB';
      ctx.fillRect(p.cx - 1, p.cy - 1, 2, 2);
    });

    // Remote Players
    ctx.fillStyle = '#FB7185';
    remotePlayers.forEach((rp) => {
      if (!rp.alive) return;
      const p = toCanvas(rp.x, rp.z);
      ctx.beginPath();
      ctx.arc(p.cx, p.cy, 2.2, 0, Math.PI * 2);
      ctx.fill();
    });

    // Active GPS Waypoint Line + Pin
    const me = toCanvas(playerPos.x, playerPos.z);
    if (waypoint) {
      const wp = toCanvas(waypoint.x, waypoint.z);
      ctx.strokeStyle = '#FACC15';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(me.cx, me.cy);
      ctx.lineTo(wp.cx, wp.cy);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = '#FACC15';
      ctx.beginPath();
      ctx.arc(wp.cx, wp.cy, 3.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // Local Player Arrow
    ctx.save();
    ctx.translate(me.cx, me.cy);
    ctx.rotate(playerPos.rotY);
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.moveTo(0, -5);
    ctx.lineTo(3.5, 4);
    ctx.lineTo(-3.5, 4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }, [playerPos, waypoint, notes, remotePlayers]);

  const wpDist = waypoint
    ? Math.round(Math.hypot(waypoint.x - playerPos.x, waypoint.z - playerPos.z))
    : null;
  const wpDir = waypoint
    ? getCompassBearing(waypoint.x - playerPos.x, waypoint.z - playerPos.z)
    : null;

  return (
    <>
      {/* Compact Minimap Widget (bottom-right above controls) */}
      <div className="pointer-events-auto flex flex-col items-end gap-1.5">
        <button
          type="button"
          onClick={onToggleMap}
          title="Open Kota City Map & GPS Waypoints (M)"
          className="overflow-hidden rounded-xl border border-white/15 bg-stone-950/85 p-1 shadow-xl backdrop-blur-md transition-transform hover:scale-[1.02]"
        >
          <canvas ref={miniCanvasRef} width={152} height={152} className="block rounded-lg" />
          <div className="mt-1 flex items-center justify-between px-1.5 pb-0.5 text-[10px] font-semibold text-stone-300">
            <span>Kota Radar</span>
            <span className="text-amber-400">[M] Map</span>
          </div>
        </button>

        {waypoint && wpDist !== null && (
          <div className="flex items-center gap-2 rounded-lg border border-amber-400/50 bg-stone-950/85 px-2.5 py-1 text-[11px] font-semibold text-amber-300 backdrop-blur-md">
            <span className="max-w-[140px] truncate">{waypoint.name}</span>
            <span className="font-mono text-stone-200 tabular-nums">
              {wpDist}m {wpDir}
            </span>
            <button
              type="button"
              onClick={() => onSelectWaypoint(null)}
              className="text-stone-400 hover:text-white"
              aria-label="Clear Waypoint"
            >
              ×
            </button>
          </div>
        )}
      </div>

      {/* Full Interactive Kota Map & Directory Modal */}
      {mapOpen && (
        <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-stone-950/80 p-4 backdrop-blur-md">
          <div className="flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-stone-700 bg-stone-900 p-5 text-stone-100 shadow-2xl">
            <div className="flex items-center justify-between border-b border-stone-800 pb-3">
              <div>
                <h2 className="font-display text-xl font-bold text-stone-50">
                  Kota City Navigation &amp; Locations
                </h2>
                <p className="text-xs text-stone-400">
                  Select any hostel, coaching tower, library, food stall, park, or landmark to set a
                  3D GPS beacon.
                </p>
              </div>
              <button
                type="button"
                onClick={onToggleMap}
                className="rounded-lg bg-amber-500 px-3.5 py-1.5 text-xs font-bold text-stone-950 hover:bg-amber-400"
              >
                Close (M)
              </button>
            </div>

            {/* Category Filters */}
            <div className="mt-3 flex flex-wrap gap-1.5">
              {[
                { id: 'all', label: 'All Places' },
                { id: 'landmark', label: 'Landmarks' },
                { id: 'hostel', label: 'Hostels' },
                { id: 'coaching', label: 'Coaching' },
                { id: 'library', label: 'Libraries' },
                { id: 'food', label: 'Chai, Mess & Dining' },
                { id: 'shops', label: 'Photocopy, Stationery & Markets' },
                { id: 'parks', label: 'Parks & Hangouts' },
                { id: 'residential', label: 'Residential' },
              ].map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setFilterCategory(cat.id)}
                  className={`rounded-lg border px-2.5 py-1 text-xs font-semibold ${
                    filterCategory === cat.id
                      ? 'border-amber-400 bg-amber-500/20 text-amber-300'
                      : 'border-stone-700 bg-stone-950 text-stone-300 hover:bg-stone-800'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            {/* Locations Grid */}
            <div className="mt-4 grid flex-1 grid-cols-1 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
              {filteredWaypoints.map((wp) => {
                const dist = Math.round(Math.hypot(wp.x - playerPos.x, wp.z - playerPos.z));
                const active = waypoint?.id === wp.id;
                return (
                  <button
                    key={wp.id}
                    type="button"
                    onClick={() => {
                      onSelectWaypoint(wp);
                      onToggleMap();
                    }}
                    className={`flex items-center justify-between rounded-lg border px-3.5 py-2.5 text-left transition-colors ${
                      active
                        ? 'border-amber-400 bg-amber-500/15'
                        : 'border-stone-800 bg-stone-950/70 hover:border-stone-600'
                    }`}
                  >
                    <div>
                      <p className="text-xs font-bold text-stone-100">{wp.name}</p>
                      <p className="text-[11px] uppercase text-stone-400">{wp.category}</p>
                    </div>
                    <span className="font-mono text-xs font-semibold text-amber-400 tabular-nums">
                      {dist}m
                    </span>
                  </button>
                );
              })}
            </div>

            {waypoint && (
              <div className="mt-3 flex items-center justify-between border-t border-stone-800 pt-3 text-xs">
                <span className="text-stone-300">
                  Active GPS Target: <strong className="text-amber-400">{waypoint.name}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => onSelectWaypoint(null)}
                  className="rounded-lg border border-stone-700 px-3 py-1 font-semibold text-stone-300 hover:bg-stone-800"
                >
                  Clear Beacon
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
