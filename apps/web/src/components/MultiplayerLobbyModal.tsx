import { useCallback, useEffect, useState } from 'react';
import { MAX_PLAYERS_PER_MATCH, TARGET_MIN_PLAYERS, formatMatchTimer } from '@kota/game-config';
import type { MatchListingInfo } from '@kota/shared';
import { fetchAvailableMatches } from '../network/KotaMultiplayerClient.ts';

interface MultiplayerLobbyModalProps {
  onQuickJoinPublic: () => Promise<void>;
  onCreateCustomLobby: (minPlayers: number) => Promise<void>;
  onJoinRoomById: (roomId: string) => Promise<void>;
  onClose: () => void;
}

export function MultiplayerLobbyModal({
  onQuickJoinPublic,
  onCreateCustomLobby,
  onJoinRoomById,
  onClose,
}: MultiplayerLobbyModalProps) {
  const [matches, setMatches] = useState<MatchListingInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [joining, setJoining] = useState(false);
  const [customMinPlayers, setCustomMinPlayers] = useState(2);
  const [error, setError] = useState<string | null>(null);

  const loadMatches = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await fetchAvailableMatches();
      setMatches(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load active matches.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const initialLoad = async () => {
      try {
        const list = await fetchAvailableMatches();
        if (active) {
          setMatches(list);
          setError(null);
        }
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Unable to load active matches.');
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    void initialLoad();
    return () => {
      active = false;
    };
  }, []);

  const runAction = async (fn: () => Promise<void>) => {
    setJoining(true);
    setError(null);
    try {
      await fn();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to enter match.');
      setJoining(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/85 p-4 backdrop-blur-md">
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-stone-700 bg-stone-900 p-6 text-stone-100 shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-stone-800 pb-4">
          <div>
            <h2 className="font-display text-2xl font-bold text-stone-50">
              Kota Multiplayer Matchmaking
            </h2>
            <p className="mt-1 text-xs text-stone-400">
              30-minute survival &amp; note collection matches across 5 hostels (
              {TARGET_MIN_PLAYERS}–{MAX_PLAYERS_PER_MATCH} players standard).
            </p>
          </div>
          <button
            type="button"
            disabled={joining}
            onClick={onClose}
            className="rounded-lg border border-stone-700 bg-stone-950 px-3 py-1.5 text-xs font-semibold text-stone-300 hover:bg-stone-800 disabled:opacity-50"
          >
            Close
          </button>
        </div>

        {/* Primary Actions */}
        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="flex flex-col justify-between rounded-xl border border-amber-500/35 bg-stone-950/70 p-4">
            <div>
              <h3 className="font-display text-base font-bold text-amber-400">Public Kota Match</h3>
              <p className="mt-1 text-xs leading-relaxed text-stone-300">
                Auto-assigns an open {TARGET_MIN_PLAYERS}–{MAX_PLAYERS_PER_MATCH} player session.
                Match countdown starts once {TARGET_MIN_PLAYERS} students assemble across the 5
                hostels.
              </p>
            </div>
            <button
              type="button"
              disabled={joining}
              onClick={() => void runAction(onQuickJoinPublic)}
              className="mt-4 w-full rounded-lg bg-amber-500 px-4 py-2.5 text-xs font-bold text-stone-950 transition-colors hover:bg-amber-400 disabled:opacity-50"
            >
              {joining ? 'Connecting...' : `Join Public Match (Min ${TARGET_MIN_PLAYERS})`}
            </button>
          </div>

          <div className="flex flex-col justify-between rounded-xl border border-stone-700 bg-stone-950/70 p-4">
            <div>
              <h3 className="font-display text-base font-bold text-stone-100">
                Custom Practice Lobby
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-stone-400">
                Create a configured lobby with a custom minimum player rule so friends or small
                groups can test immediately.
              </p>
              <label className="mt-3 flex items-center justify-between gap-2 text-xs text-stone-300">
                <span>Min Players Rule</span>
                <input
                  type="number"
                  min={1}
                  max={MAX_PLAYERS_PER_MATCH}
                  value={customMinPlayers}
                  onChange={(e) =>
                    setCustomMinPlayers(
                      Math.max(1, Math.min(MAX_PLAYERS_PER_MATCH, Number(e.target.value) || 1)),
                    )
                  }
                  className="w-20 rounded border border-stone-700 bg-stone-900 px-2.5 py-1 text-right font-mono text-xs text-stone-100"
                />
              </label>
            </div>
            <button
              type="button"
              disabled={joining}
              onClick={() => void runAction(() => onCreateCustomLobby(customMinPlayers))}
              className="mt-4 w-full rounded-lg border border-stone-600 bg-stone-800 px-4 py-2.5 text-xs font-bold text-stone-100 transition-colors hover:bg-stone-700 disabled:opacity-50"
            >
              {joining ? 'Creating...' : `Create Lobby (Min ${customMinPlayers})`}
            </button>
          </div>
        </div>

        {error && (
          <div className="mt-4 rounded-lg border border-rose-500/40 bg-rose-950/50 px-4 py-2.5 text-xs text-rose-200">
            {error}
          </div>
        )}

        {/* Active Rooms List */}
        <div className="mt-6">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-bold text-stone-200">Active Server Matches</h3>
            <button
              type="button"
              disabled={loading || joining}
              onClick={() => void loadMatches()}
              className="text-xs font-semibold text-amber-400 hover:text-amber-300 disabled:opacity-50"
            >
              {loading ? 'Refreshing...' : 'Refresh List'}
            </button>
          </div>

          <div className="mt-3 space-y-2">
            {!loading && matches.length === 0 && (
              <div className="rounded-lg border border-stone-800 bg-stone-950/50 px-4 py-6 text-center text-xs text-stone-400">
                No active matches right now. Launch a Public Match or Custom Lobby above.
              </div>
            )}

            {matches.map((m) => (
              <div
                key={m.roomId}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-stone-800 bg-stone-950/60 px-4 py-3"
              >
                <div>
                  <p className="font-mono text-xs font-bold text-stone-100">
                    {m.matchId}{' '}
                    <span className="ml-2 font-sans font-medium uppercase text-amber-400">
                      {m.phase}
                    </span>
                  </p>
                  <p className="mt-0.5 text-[11px] text-stone-400 tabular-nums">
                    Players: {m.clients}/{m.maxClients} (Min {m.minPlayers}) · Time Left:{' '}
                    {formatMatchTimer(m.matchTimeRemaining)}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={joining || m.phase === 'finished' || m.clients >= m.maxClients}
                  onClick={() => void runAction(() => onJoinRoomById(m.roomId))}
                  className="rounded-lg bg-stone-800 px-3.5 py-1.5 text-xs font-semibold text-stone-100 hover:bg-stone-700 disabled:opacity-40"
                >
                  {m.clients >= m.maxClients ? 'Full' : 'Join Match'}
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
