import { useCallback, useEffect, useState } from 'react';
import { Client } from '@colyseus/sdk';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  HOSTEL_SPAWNS,
  KOTA_DISTRICTS,
  MATCH_DURATION_SECONDS,
  MAX_PLAYERS_PER_MATCH,
  TARGET_MIN_PLAYERS,
} from '@kota/game-config';
import type { HealthCheckResponse } from '@kota/shared';
import {
  auth,
  ensureStudentProfile,
  signInWithGoogle,
  signOutAccount,
  verifyFirestoreConnection,
} from './lib/firebase.ts';
import {
  DEFAULT_CHARACTER_CUSTOMIZATION,
  type CharacterCustomization,
  type GraphicsQuality,
} from './game/types.ts';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { BabylonEnginePreview } from './components/BabylonEnginePreview.tsx';
import { CharacterCustomizePanel } from './components/CharacterCustomizePanel.tsx';
import { GamePrototypeView } from './components/GamePrototypeView.tsx';
import {
  MultiplayerGameView,
  type MultiplayerJoinRequest,
} from './components/MultiplayerGameView.tsx';
import { MultiplayerLobbyModal } from './components/MultiplayerLobbyModal.tsx';
import { OpenWorldExploreView } from './components/OpenWorldExploreView.tsx';

function LandingPage() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profileName, setProfileName] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  const [inPrototype, setInPrototype] = useState(false);
  const [inOpenWorld, setInOpenWorld] = useState(false);
  const [showLobbyModal, setShowLobbyModal] = useState(false);
  const [activeMatchRequest, setActiveMatchRequest] = useState<MultiplayerJoinRequest | null>(null);
  const [showCustomize, setShowCustomize] = useState(false);
  const [customization, setCustomization] = useState<CharacterCustomization>(
    DEFAULT_CHARACTER_CUSTOMIZATION,
  );
  const [quality, setQuality] = useState<GraphicsQuality>('medium');

  const [health, setHealth] = useState<HealthCheckResponse | null>(null);
  const [healthError, setHealthError] = useState<string | null>(null);
  const [dbStatus, setDbStatus] = useState<'checking' | 'connected' | 'error'>('checking');
  const [wsTestStatus, setWsTestStatus] = useState<string>('Idle');

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser) {
        try {
          const profile = await ensureStudentProfile();
          const resolvedName = profile?.displayName ?? nextUser.displayName ?? 'Student';
          setProfileName(resolvedName);
          setCustomization((prev) => ({ ...prev, name: resolvedName.slice(0, 20) }));
        } catch (err) {
          console.error('[Web] Profile load error:', err);
        }
      } else {
        setProfileName(null);
      }
    });
    return unsub;
  }, []);

  useEffect(() => {
    let active = true;

    const loadDiagnostics = async () => {
      try {
        const res = await fetch('/api/health');
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as HealthCheckResponse;
        if (active) {
          setHealth(data);
          setHealthError(null);
        }
      } catch (err) {
        if (active) {
          setHealthError(err instanceof Error ? err.message : 'Backend unreachable');
        }
      }

      const dbCheck = await verifyFirestoreConnection();
      if (active) {
        setDbStatus(dbCheck.ok ? 'connected' : 'error');
      }
    };

    void loadDiagnostics();
    return () => {
      active = false;
    };
  }, []);

  const handleAuthAction = useCallback(async (mode: 'login' | 'register') => {
    setAuthNotice(null);
    try {
      await signInWithGoogle();
      const profile = await ensureStudentProfile();
      const resolvedName = profile?.displayName ?? 'Student';
      setProfileName(resolvedName);
      setCustomization((prev) => ({ ...prev, name: resolvedName.slice(0, 20) }));
      setAuthNotice(
        mode === 'register'
          ? 'Student account registered and verified.'
          : 'Signed in with your student account.',
      );
    } catch (err) {
      setAuthNotice(err instanceof Error ? err.message : 'Authentication cancelled.');
    }
  }, []);

  const handleTestWebSocket = useCallback(async () => {
    setWsTestStatus('Connecting...');
    try {
      const wsEndpoint = `${window.location.protocol === 'https:' ? 'wss:' : 'ws:'}//${window.location.host}`;
      const client = new Client(wsEndpoint);
      const room = await client.joinOrCreate('kota_health');
      setWsTestStatus(`Connected (room ${room.roomId})`);
      await room.leave(true);
    } catch (err) {
      setWsTestStatus(err instanceof Error ? `Failed: ${err.message}` : 'Connection failed');
    }
  }, []);

  if (activeMatchRequest) {
    return (
      <MultiplayerGameView
        joinRequest={activeMatchRequest}
        customization={customization}
        uid={user?.uid ?? `guest-${customization.name || 'student'}`}
        quality={quality}
        onChangeQuality={setQuality}
        onExit={() => setActiveMatchRequest(null)}
      />
    );
  }

  if (inOpenWorld) {
    return (
      <OpenWorldExploreView
        customization={customization}
        quality={quality}
        onChangeQuality={setQuality}
        onExit={() => setInOpenWorld(false)}
      />
    );
  }

  if (inPrototype) {
    return (
      <GamePrototypeView
        customization={customization}
        onChangeCustomization={setCustomization}
        quality={quality}
        onChangeQuality={setQuality}
        onExitToSite={() => setInPrototype(false)}
      />
    );
  }

  return (
    <div className="min-h-screen bg-stone-950 text-stone-100">
      {/* 3-Zone Header */}
      <header className="mx-auto flex max-w-6xl items-center justify-between gap-8 border-b border-stone-800/80 px-6 py-4">
        <a href="#top" className="flex items-center gap-3 whitespace-nowrap shrink-0">
          <svg
            width="28"
            height="28"
            viewBox="0 0 28 28"
            fill="none"
            aria-hidden="true"
            className="shrink-0"
          >
            <rect width="28" height="28" rx="6" fill="#F59E0B" />
            <path
              d="M8 20V8H11.5V13.2L16.4 8H20.6L14.8 13.9L20.8 20H16.5L11.5 14.8V20H8Z"
              fill="#0C0A09"
            />
          </svg>
          <span className="font-display text-lg font-extrabold tracking-tight text-stone-100">
            Kota: Maut Ka Khel
          </span>
        </a>

        <nav className="hidden items-center gap-6 text-sm font-medium text-stone-400 md:flex">
          <a
            href="#overview"
            className="transition-colors hover:text-stone-100 whitespace-nowrap shrink-0"
          >
            Overview
          </a>
          <a
            href="#districts"
            className="transition-colors hover:text-stone-100 whitespace-nowrap shrink-0"
          >
            Districts
          </a>
          <a
            href="#architecture"
            className="transition-colors hover:text-stone-100 whitespace-nowrap shrink-0"
          >
            Architecture
          </a>
        </nav>

        <div className="flex items-center gap-2.5 shrink-0">
          {authReady && user ? (
            <button
              type="button"
              onClick={() => void signOutAccount()}
              className="rounded-lg border border-stone-700 bg-stone-900 px-3.5 py-2 text-xs font-semibold text-stone-200 transition-colors hover:bg-stone-800 whitespace-nowrap shrink-0"
            >
              Sign Out ({profileName ?? 'Student'})
            </button>
          ) : (
            <button
              type="button"
              disabled={!authReady}
              onClick={() => void handleAuthAction('login')}
              className="rounded-lg border border-stone-700 bg-stone-900 px-3.5 py-2 text-xs font-semibold text-stone-200 transition-colors hover:bg-stone-800 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              Login
            </button>
          )}
        </div>
      </header>

      <main id="top" className="mx-auto max-w-6xl px-6 py-10">
        {/* Hero Split */}
        <section id="overview" className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12">
          <div className="flex flex-col justify-between rounded-xl border border-stone-800 bg-stone-900/60 p-8 lg:col-span-7">
            <div>
              <p className="text-xs font-medium text-amber-400">
                Real-Time Colyseus Multiplayer · {MATCH_DURATION_SECONDS / 60}-Minute Match ·{' '}
                {TARGET_MIN_PLAYERS}–{MAX_PLAYERS_PER_MATCH} Players
              </p>
              <h1 className="mt-3 max-w-2xl font-display text-4xl font-extrabold tracking-tight text-stone-50 [text-wrap:balance] sm:text-5xl">
                Kota: Maut Ka Khel
              </h1>
              <p className="mt-4 max-w-xl text-base leading-relaxed text-stone-300">
                Drop into a shared 6-district Kota city across 5 balanced hostels. Collect scattered
                Normal, Rare, Golden, and Legendary study notes, manage health, hunger, and stamina,
                and finish with the highest note score to claim AIR 1.
              </p>
            </div>

            <div className="mt-8 space-y-4 border-t border-stone-800 pt-6">
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => setShowLobbyModal(true)}
                  className="rounded-lg bg-amber-500 px-6 py-2.5 text-sm font-bold text-stone-950 transition-colors hover:bg-amber-400 whitespace-nowrap"
                >
                  Enter Multiplayer
                </button>
                <button
                  type="button"
                  onClick={() => setInOpenWorld(true)}
                  className="rounded-lg border border-amber-500/50 bg-stone-900 px-4 py-2.5 text-sm font-semibold text-amber-300 transition-colors hover:bg-stone-800 whitespace-nowrap"
                >
                  Explore Kota Map
                </button>
                <button
                  type="button"
                  onClick={() => setInPrototype(true)}
                  className="rounded-lg border border-stone-700 bg-stone-900 px-4 py-2.5 text-sm font-semibold text-stone-100 transition-colors hover:border-amber-500/60 hover:bg-stone-800 whitespace-nowrap"
                >
                  Solo Street Practice
                </button>
                <button
                  type="button"
                  onClick={() => setShowCustomize((prev) => !prev)}
                  className="rounded-lg border border-stone-700 bg-stone-900 px-4 py-2.5 text-sm font-semibold text-stone-100 transition-colors hover:border-amber-500/60 hover:bg-stone-800 whitespace-nowrap"
                >
                  {showCustomize ? 'Hide Customization' : 'Customize Student'}
                </button>
                <button
                  type="button"
                  disabled={!authReady}
                  onClick={() => void handleAuthAction('login')}
                  className="rounded-lg border border-stone-700 bg-stone-900 px-4 py-2.5 text-sm font-semibold text-stone-100 transition-colors hover:bg-stone-800 disabled:opacity-50 whitespace-nowrap"
                >
                  Login
                </button>
                <button
                  type="button"
                  disabled={!authReady}
                  onClick={() => void handleAuthAction('register')}
                  className="rounded-lg border border-stone-700 bg-stone-900 px-4 py-2.5 text-sm font-semibold text-stone-100 transition-colors hover:bg-stone-800 disabled:opacity-50 whitespace-nowrap"
                >
                  Register
                </button>
              </div>

              {authNotice && <p className="text-xs font-medium text-emerald-400">{authNotice}</p>}

              {showCustomize && (
                <div className="rounded-xl border border-stone-800 bg-stone-950/80 p-5">
                  <CharacterCustomizePanel
                    value={customization}
                    onChange={setCustomization}
                    quality={quality}
                    onChangeQuality={setQuality}
                    compact
                  />
                </div>
              )}
            </div>
          </div>

          <div className="lg:col-span-5">
            <BabylonEnginePreview />
          </div>
        </section>

        {showLobbyModal && (
          <MultiplayerLobbyModal
            onClose={() => setShowLobbyModal(false)}
            onQuickJoinPublic={async () => {
              setShowLobbyModal(false);
              setActiveMatchRequest({ kind: 'public' });
            }}
            onCreateCustomLobby={async (minPlayers) => {
              setShowLobbyModal(false);
              setActiveMatchRequest({ kind: 'custom', minPlayers });
            }}
            onJoinRoomById={async (roomId) => {
              setShowLobbyModal(false);
              setActiveMatchRequest({ kind: 'roomId', roomId });
            }}
          />
        )}

        {/* System Connectivity Strip */}
        <section
          id="architecture"
          className="mt-8 grid grid-cols-1 gap-4 rounded-xl border border-stone-800 bg-stone-900/40 p-6 sm:grid-cols-3"
        >
          <div>
            <p className="text-xs font-medium text-stone-400">Backend API (/api/health)</p>
            <p className="mt-1 font-mono text-sm font-semibold text-stone-100 tabular-nums">
              {healthError
                ? `Error (${healthError})`
                : health
                  ? `${health.status.toUpperCase()} · Uptime ${health.uptimeSeconds}s`
                  : 'Checking...'}
            </p>
          </div>

          <div>
            <p className="text-xs font-medium text-stone-400">Database Connection</p>
            <p className="mt-1 font-mono text-sm font-semibold text-stone-100">
              {dbStatus === 'connected'
                ? 'Connected (Firestore)'
                : dbStatus === 'error'
                  ? 'Connection Error'
                  : 'Checking...'}
            </p>
          </div>

          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-stone-400">Colyseus WebSocket</p>
              <p className="mt-1 font-mono text-sm font-semibold text-stone-100">{wsTestStatus}</p>
            </div>
            <button
              type="button"
              onClick={() => void handleTestWebSocket()}
              className="rounded-lg border border-stone-700 bg-stone-900 px-3 py-1.5 text-xs font-semibold text-stone-200 hover:bg-stone-800 whitespace-nowrap shrink-0"
            >
              Test WS
            </button>
          </div>
        </section>

        {/* Kota Districts & Hostels */}
        <section id="districts" className="mt-12">
          <h2 className="font-display text-2xl font-bold text-stone-100">
            Kota City Zones & Balanced Hostel Spawns
          </h2>
          <p className="mt-1 text-sm text-stone-400">
            Shared 30-minute match geography across {KOTA_DISTRICTS.length} districts and{' '}
            {HOSTEL_SPAWNS.length} balanced hostel spawn points (~10 students per hostel).
          </p>

          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {KOTA_DISTRICTS.map((district) => (
              <div
                key={district.id}
                className="rounded-xl border border-stone-800 bg-stone-900/40 p-5"
              >
                <h3 className="font-display text-base font-bold text-stone-100">{district.name}</h3>
                <p className="mt-1 text-xs leading-relaxed text-stone-400">{district.subtitle}</p>
              </div>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <LandingPage />
    </ErrorBoundary>
  );
}
