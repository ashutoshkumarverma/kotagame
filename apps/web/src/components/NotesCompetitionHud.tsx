import { KOTA_DISTRICTS, NOTE_RARITIES, type NoteRarity } from '@kota/game-config';
import type { NoteHistoryEntry } from '@kota/shared';
import type { SyncedPlayer } from '../network/KotaMultiplayerClient.ts';

export interface CollectionNotification {
  id: string;
  title: string;
  subtitle: string;
  rarity: NoteRarity;
  isSelf: boolean;
}

interface NotesCompetitionHudProps {
  localPlayer: SyncedPlayer | undefined;
  mySessionId: string;
  standings: SyncedPlayer[];
  totalNotesOnMap: number;
  history: NoteHistoryEntry[];
  notifications: CollectionNotification[];
  inventoryOpen: boolean;
  onToggleInventory: () => void;
  leaderboardExpanded: boolean;
  onToggleLeaderboard: () => void;
  onOpenFullLeaderboard: () => void;
}

const RARITY_ORDER: NoteRarity[] = ['normal', 'rare', 'golden', 'legendary'];

function getDistrictLabel(districtId: string): string {
  return KOTA_DISTRICTS.find((d) => d.id === districtId)?.name ?? districtId;
}

function formatTimeAgo(timestampMs: number): string {
  const sec = Math.max(0, Math.floor((Date.now() - timestampMs) / 1000));
  if (sec < 60) return `${sec}s ago`;
  return `${Math.floor(sec / 60)}m ago`;
}

export function NotesCompetitionHud({
  localPlayer,
  mySessionId,
  standings,
  totalNotesOnMap,
  history,
  notifications,
  inventoryOpen,
  onToggleInventory,
  leaderboardExpanded,
  onToggleLeaderboard,
  onOpenFullLeaderboard,
}: NotesCompetitionHudProps) {
  const topFive = standings.slice(0, 5);
  const meInTopFive = topFive.some((p) => p.sessionId === mySessionId);

  const rarityCount = (rarity: NoteRarity): number => {
    if (!localPlayer) return 0;
    if (rarity === 'normal') return localPlayer.normalNotes;
    if (rarity === 'rare') return localPlayer.rareNotes;
    if (rarity === 'golden') return localPlayer.goldenNotes;
    return localPlayer.legendaryNotes;
  };

  return (
    <>
      {/* Collection Notification Toast Feed (top-center below main bar) */}
      {notifications.length > 0 && (
        <div className="pointer-events-none fixed inset-x-0 top-20 z-20 mx-auto flex max-w-md flex-col items-center gap-1.5 px-4">
          {notifications.map((n) => {
            const spec = NOTE_RARITIES[n.rarity];
            return (
              <div
                key={n.id}
                className="w-full rounded-lg border border-white/15 bg-stone-950/90 px-3.5 py-2 shadow-lg backdrop-blur-md transition-all"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold" style={{ color: spec.hexColor }}>
                      {n.title}
                    </p>
                    <p className="truncate text-[11px] text-stone-300">{n.subtitle}</p>
                  </div>
                  <span
                    className="shrink-0 font-mono text-[11px] font-semibold uppercase"
                    style={{ color: spec.hexColor }}
                  >
                    {spec.label}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Compact Live Leaderboard Widget (top-right under action buttons) */}
      {standings.length > 0 && (
        <div className="pointer-events-auto fixed right-3 top-16 z-20 hidden w-64 rounded-xl border border-white/10 bg-stone-950/85 p-3 text-stone-100 backdrop-blur-md md:block sm:right-5">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={onToggleLeaderboard}
              className="text-left text-xs font-bold text-stone-100 hover:text-amber-300"
            >
              Live AIR Ranks · {standings.length}
            </button>
            <div className="flex items-center gap-2 text-[11px]">
              <button
                type="button"
                onClick={onOpenFullLeaderboard}
                className="font-semibold text-amber-400 hover:text-amber-300"
              >
                All
              </button>
              <button
                type="button"
                onClick={onToggleLeaderboard}
                className="text-stone-400 hover:text-stone-200"
                aria-label="Toggle live leaderboard"
              >
                {leaderboardExpanded ? 'Hide' : 'Show'}
              </button>
            </div>
          </div>

          {leaderboardExpanded && (
            <div className="mt-2 space-y-1 border-t border-stone-800 pt-2">
              {topFive.map((p) => {
                const isMe = p.sessionId === mySessionId;
                return (
                  <div
                    key={p.sessionId}
                    className={`flex items-center justify-between rounded px-2 py-1 text-[11px] ${
                      isMe ? 'bg-amber-500/20 font-semibold text-amber-200' : 'text-stone-300'
                    }`}
                  >
                    <span className="truncate font-mono tabular-nums">
                      #{p.rank} {p.name}
                    </span>
                    <span className="ml-2 shrink-0 font-mono tabular-nums">
                      {p.noteScore}pt · {p.noteCount}n
                    </span>
                  </div>
                );
              })}

              {localPlayer && !meInTopFive && (
                <>
                  <div className="my-1 border-t border-dashed border-stone-800" />
                  <div className="flex items-center justify-between rounded bg-amber-500/20 px-2 py-1 text-[11px] font-semibold text-amber-200">
                    <span className="truncate font-mono tabular-nums">
                      #{localPlayer.rank} {localPlayer.name} (You)
                    </span>
                    <span className="ml-2 shrink-0 font-mono tabular-nums">
                      {localPlayer.noteScore}pt · {localPlayer.noteCount}n
                    </span>
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      )}

      {/* Compact Session Notes Summary Bar (bottom-left above survival bars) */}
      {localPlayer && (
        <div className="pointer-events-auto fixed bottom-44 left-3 z-20 w-64 rounded-xl border border-white/10 bg-stone-950/85 p-3 text-stone-100 backdrop-blur-md sm:left-5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-[11px] font-medium text-stone-400">
                Retained Notes · {totalNotesOnMap} on map
              </p>
              <p className="font-mono text-sm font-bold text-stone-100 tabular-nums">
                {localPlayer.noteCount} Total · {localPlayer.noteScore} pts
              </p>
            </div>
            <button
              type="button"
              onClick={onToggleInventory}
              className="rounded-lg border border-amber-400/40 bg-amber-500/15 px-2.5 py-1 text-[11px] font-semibold text-amber-300 hover:bg-amber-500/25 whitespace-nowrap shrink-0"
            >
              Bag [I]
            </button>
          </div>

          <div className="mt-2 grid grid-cols-4 gap-1.5 border-t border-stone-800 pt-2 text-center">
            {RARITY_ORDER.map((r) => {
              const spec = NOTE_RARITIES[r];
              const count = rarityCount(r);
              return (
                <div key={r} className="rounded bg-stone-900/90 px-1 py-1">
                  <p
                    className="truncate text-[9px] font-semibold uppercase"
                    style={{ color: spec.hexColor }}
                  >
                    {r.slice(0, 4)}
                  </p>
                  <p className="font-mono text-xs font-bold text-stone-100 tabular-nums">{count}</p>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Full Session Notes Inventory & Recent Collection History Drawer [I] */}
      {inventoryOpen && localPlayer && (
        <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-stone-950/80 p-4 backdrop-blur-md">
          <div className="flex max-h-[86vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-stone-700 bg-stone-900 p-5 text-stone-100 shadow-2xl">
            <div className="flex items-start justify-between gap-4 border-b border-stone-800 pb-3">
              <div>
                <h2 className="font-display text-xl font-bold text-stone-50">
                  Study Notes Inventory &amp; Collection History
                </h2>
                <p className="mt-0.5 text-xs text-stone-400">
                  Current Rank: AIR {localPlayer.rank} · {localPlayer.noteCount} retained notes ·{' '}
                  {localPlayer.noteScore} pts
                </p>
              </div>
              <button
                type="button"
                onClick={onToggleInventory}
                className="rounded-lg bg-amber-500 px-3.5 py-1.5 text-xs font-bold text-stone-950 hover:bg-amber-400 whitespace-nowrap shrink-0"
              >
                Close (I)
              </button>
            </div>

            {/* Rarity Breakdown Grid */}
            <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {RARITY_ORDER.map((r) => {
                const spec = NOTE_RARITIES[r];
                const count = rarityCount(r);
                const subtotal = count * spec.points;
                return (
                  <div key={r} className="rounded-lg border border-stone-800 bg-stone-950/75 p-3">
                    <p className="text-xs font-bold" style={{ color: spec.hexColor }}>
                      {spec.label}
                    </p>
                    <p className="text-[11px] text-stone-400">
                      {spec.subtitle} · +{spec.points} pts
                    </p>
                    <div className="mt-2 flex items-baseline justify-between font-mono tabular-nums">
                      <span className="text-lg font-extrabold text-stone-100">{count}</span>
                      <span className="text-xs text-stone-400">{subtotal} pts</span>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Recent Collection History */}
            <div className="mt-4 flex min-h-0 flex-1 flex-col">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-stone-400">
                  Recent Collection History ({history.length})
                </h3>
                <span className="text-[11px] text-stone-500">Server-validated</span>
              </div>

              {history.length === 0 ? (
                <div className="mt-2 rounded-lg border border-stone-800 bg-stone-950/60 p-6 text-center text-xs text-stone-400">
                  No notes collected yet in this match. Approach any glowing notebook on Kota
                  streets and press [E] to collect.
                </div>
              ) : (
                <div className="mt-2 flex-1 space-y-1.5 overflow-y-auto pr-1">
                  {history.map((item) => {
                    const spec = NOTE_RARITIES[item.rarity];
                    return (
                      <div
                        key={item.id}
                        className="flex items-center justify-between gap-3 rounded-lg border border-stone-800 bg-stone-950/70 px-3 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-stone-100">{item.title}</p>
                          <p className="truncate text-[11px] text-stone-400">
                            <span style={{ color: spec.hexColor }}>{spec.label}</span> ·{' '}
                            {getDistrictLabel(item.districtId)} ·{' '}
                            {item.isFixed ? 'Fixed Spawn' : 'Random Spawn'}
                          </p>
                        </div>
                        <div className="shrink-0 text-right font-mono tabular-nums">
                          <p className="font-bold text-amber-400">+{item.points} pts</p>
                          <p className="text-[10px] text-stone-500">
                            {formatTimeAgo(item.collectedAt)}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="mt-4 border-t border-stone-800 pt-3 text-[11px] text-stone-400">
              Match Rule: Notes cannot be stolen, dropped, or transferred. All retained notes reset
              automatically when this 30-minute match ends.
            </div>
          </div>
        </div>
      )}
    </>
  );
}
