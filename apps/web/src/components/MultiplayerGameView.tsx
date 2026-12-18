import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Engine, Scene, Vector3 } from '@babylonjs/core';
import {
  HOSTEL_SPAWNS,
  KOTA_DISTRICTS,
  NOTE_PICKUP_RADIUS,
  NOTE_RARITIES,
  WORLD_BENCHES,
  formatMatchTimer,
  getDistrictAt,
} from '@kota/game-config';
import type { NoteCollectionEvent, NoteHistoryEntry } from '@kota/shared';
import { KotaAudioEngine } from '../audio/KotaAudioEngine.ts';
import {
  buildKotaMultiplayerWorld,
  type KotaMultiplayerWorld,
} from '../game/KotaMultiplayerWorldBuilder.ts';
import { applyGraphicsQuality } from '../game/KotaStreetBuilder.ts';
import { RemoteStudentRig } from '../game/RemoteStudentRig.ts';
import { StudentCharacterController } from '../game/StudentCharacterController.ts';
import { ThirdPersonCameraController } from '../game/ThirdPersonCameraController.ts';
import type { CharacterCustomization, GraphicsQuality } from '../game/types.ts';
import {
  KotaMultiplayerSession,
  type MatchEndedSummary,
  type SyncedMatchState,
  type SyncedNote,
  type SyncedPlayer,
} from '../network/KotaMultiplayerClient.ts';
import { KotaNavigationHud, type NavWaypoint } from './KotaNavigationHud.tsx';
import { NotesCompetitionHud, type CollectionNotification } from './NotesCompetitionHud.tsx';
import { VirtualJoystick, type JoystickVector } from './VirtualJoystick.tsx';

export type MultiplayerJoinRequest =
  { kind: 'public' } | { kind: 'custom'; minPlayers: number } | { kind: 'roomId'; roomId: string };

interface MultiplayerGameViewProps {
  joinRequest: MultiplayerJoinRequest;
  customization: CharacterCustomization;
  uid: string;
  quality: GraphicsQuality;
  onChangeQuality: (next: GraphicsQuality) => void;
  onExit: () => void;
}

export function MultiplayerGameView({
  joinRequest,
  customization,
  uid,
  quality,
  onChangeQuality,
  onExit,
}: MultiplayerGameViewProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sceneRef = useRef<Scene | null>(null);
  const worldRef = useRef<KotaMultiplayerWorld | null>(null);
  const localPlayerRef = useRef<StudentCharacterController | null>(null);
  const cameraCtrlRef = useRef<ThirdPersonCameraController | null>(null);
  const remoteRigsRef = useRef<Map<string, RemoteStudentRig>>(new Map());
  const sessionRef = useRef<KotaMultiplayerSession | null>(null);
  const latestStateRef = useRef<SyncedMatchState | null>(null);

  const joystickRef = useRef<JoystickVector>({ x: 0, y: 0, sprint: false });
  const jumpQueuedRef = useRef(false);
  const menuOpenRef = useRef(false);
  const inputSeqRef = useRef(0);
  const swipeStartRef = useRef<{ id: number; x: number; y: number } | null>(null);
  const noticeTimerRef = useRef<number | null>(null);

  const audioRef = useRef<KotaAudioEngine | null>(null);
  const mapOpenRef = useRef(false);
  const inventoryOpenRef = useRef(false);
  const toastTimersRef = useRef<number[]>([]);

  const [matchState, setMatchState] = useState<SyncedMatchState | null>(null);
  const [mySessionId, setMySessionId] = useState<string>('');
  const [connectError, setConnectError] = useState<string | null>(null);
  const [reconnecting, setReconnecting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [showStandings, setShowStandings] = useState(false);
  const [leaderboardExpanded, setLeaderboardExpanded] = useState(true);
  const [inventoryOpen, setInventoryOpen] = useState(false);
  const [collectionHistory, setCollectionHistory] = useState<NoteHistoryEntry[]>([]);
  const [notifications, setNotifications] = useState<CollectionNotification[]>([]);
  const [mapOpen, setMapOpen] = useState(false);
  const [waypoint, setWaypoint] = useState<NavWaypoint | null>(null);
  const [audioMuted, setAudioMuted] = useState(false);
  const [playerPose, setPlayerPose] = useState({ x: 0, z: 0, rotY: Math.PI });
  const [matchSummary, setMatchSummary] = useState<MatchEndedSummary | null>(null);
  const [districtName, setDistrictName] = useState('Kota City');
  const [nearbyNote, setNearbyNote] = useState<SyncedNote | null>(null);
  const [nearbyBenchLabel, setNearbyBenchLabel] = useState<string | null>(null);
  const [touchMode, setTouchMode] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.matchMedia('(pointer: coarse)').matches : false,
  );

  useEffect(() => {
    menuOpenRef.current = menuOpen;
  }, [menuOpen]);

  useEffect(() => {
    mapOpenRef.current = mapOpen;
  }, [mapOpen]);

  useEffect(() => {
    inventoryOpenRef.current = inventoryOpen;
  }, [inventoryOpen]);

  useEffect(() => {
    worldRef.current?.setWaypoint(waypoint ? { x: waypoint.x, z: waypoint.z } : null);
  }, [waypoint]);

  useEffect(() => {
    audioRef.current?.setMuted(audioMuted);
  }, [audioMuted]);

  const pushNotice = useCallback((msg: string) => {
    setNotice(msg);
    if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = window.setTimeout(() => setNotice(null), 4000);
  }, []);

  const pushCollectionToast = useCallback((toast: CollectionNotification) => {
    setNotifications((prev) => [toast, ...prev].slice(0, 3));
    const timer = window.setTimeout(() => {
      setNotifications((prev) => prev.filter((item) => item.id !== toast.id));
    }, 3800);
    toastTimersRef.current.push(timer);
  }, []);

  const handleLeaveMatch = useCallback(async () => {
    setCollectionHistory([]);
    setNotifications([]);
    try {
      await sessionRef.current?.leave();
    } finally {
      onExit();
    }
  }, [onExit]);

  const handleInteract = useCallback(() => {
    const session = sessionRef.current;
    if (!session) return;
    if (nearbyNote) {
      session.sendCollectNote(nearbyNote.id);
      return;
    }
    if (nearbyBenchLabel) {
      session.sendInteract();
    }
  }, [nearbyNote, nearbyBenchLabel]);

  // Apply live graphics quality changes
  useEffect(() => {
    const scene = sceneRef.current;
    const world = worldRef.current;
    if (scene && world) {
      applyGraphicsQuality(scene, quality, world.shadowGenerator);
    }
  }, [quality]);

  // Connect to Colyseus + initialize 3D multiplayer scene
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let disposed = false;
    const engine = new Engine(canvas, true, {
      preserveDrawingBuffer: false,
      stencil: true,
      antialias: true,
    });
    const scene = new Scene(engine);
    sceneRef.current = scene;

    const world = buildKotaMultiplayerWorld(scene, quality);
    worldRef.current = world;

    const audio = new KotaAudioEngine();
    audioRef.current = audio;

    const localPlayer = new StudentCharacterController(
      scene,
      customization,
      world.shadowGenerator,
      new Vector3(0, 0.9, 0),
    );
    localPlayerRef.current = localPlayer;

    const camCtrl = new ThirdPersonCameraController(scene, canvas, localPlayer.collider);
    cameraCtrlRef.current = camCtrl;

    const session = new KotaMultiplayerSession();
    sessionRef.current = session;

    const syncRemoteEntities = (state: SyncedMatchState, selfId: string) => {
      if (disposed) return;
      world.syncNoteSet(state.notes);

      const rigs = remoteRigsRef.current;
      // Remove players no longer in room
      for (const [sid, rig] of rigs.entries()) {
        if (!state.players.has(sid) || sid === selfId) {
          rig.dispose();
          rigs.delete(sid);
        }
      }

      // Create or update remote player rigs
      state.players.forEach((p, sid) => {
        if (sid === selfId) return;
        const snap = {
          sessionId: sid,
          name: p.name,
          gender: p.gender,
          skinColor: p.skinColor,
          shirtColor: p.shirtColor,
          hairColor: p.hairColor,
          backpackColor: p.backpackColor,
          x: p.x,
          y: p.y,
          z: p.z,
          rotY: p.rotY,
          animState: p.animState,
          interactionState: p.interactionState,
          rank: p.rank,
          alive: p.alive,
          connected: p.connected,
        };
        const existing = rigs.get(sid);
        if (existing) {
          existing.updateSnapshot(snap);
        } else {
          rigs.set(sid, new RemoteStudentRig(scene, snap));
        }
      });
    };

    const events = {
      onState: (nextState: SyncedMatchState) => {
        if (disposed) return;
        const hadInitialSpawn = latestStateRef.current !== null;
        latestStateRef.current = nextState;
        setMatchState(nextState);
        const sid = session.sessionId;
        if (sid) setMySessionId(sid);

        const me = nextState.players.get(sid);
        if (me && !hadInitialSpawn) {
          localPlayer.collider.position.set(me.x, me.y + 0.88, me.z);
        }
        syncRemoteEntities(nextState, sid);
      },
      onNoteCollected: (evt: NoteCollectionEvent) => {
        if (disposed) return;
        world.playNoteCollectEffect(evt.x, evt.y, evt.z, evt.rarity);
        const isSelf = evt.collectorSessionId === session.sessionId;
        const districtLabel =
          KOTA_DISTRICTS.find((d) => d.id === evt.districtId)?.name ?? evt.districtId;

        if (isSelf) {
          audio.playNoteCollectSound(evt.rarity);
          setCollectionHistory((prev) =>
            [
              {
                id: `${evt.noteId}-${evt.collectedAt}`,
                noteId: evt.noteId,
                title: evt.title,
                rarity: evt.rarity,
                points: evt.points,
                districtId: evt.districtId,
                isFixed: evt.isFixed,
                collectedAt: evt.collectedAt,
              },
              ...prev,
            ].slice(0, 50),
          );
          pushCollectionToast({
            id: `${evt.noteId}-${evt.collectedAt}`,
            title: `+${evt.points} pts · ${evt.title}`,
            subtitle: `Total ${evt.newNoteCount} notes · Rank AIR ${evt.newRank}`,
            rarity: evt.rarity,
            isSelf: true,
          });
        } else if (evt.rarity === 'golden' || evt.rarity === 'legendary') {
          pushCollectionToast({
            id: `${evt.noteId}-${evt.collectedAt}`,
            title: `${evt.collectorName} claimed ${evt.title}`,
            subtitle: `Found in ${districtLabel} (+${evt.points} pts)`,
            rarity: evt.rarity,
            isSelf: false,
          });
        }
      },
      onActionRejected: (_reason: string) => {
        if (!disposed) {
          audio.playActionRejectSound();
        }
      },
      onNotice: (msg: string) => {
        if (!disposed) pushNotice(msg);
      },
      onMatchEnded: (summary: MatchEndedSummary) => {
        if (!disposed) {
          setCollectionHistory([]);
          setNotifications([]);
          setInventoryOpen(false);
          setMatchSummary(summary);
        }
      },
      onDropped: () => {
        if (!disposed) {
          setReconnecting(true);
        }
      },
      onReconnected: () => {
        if (!disposed) {
          setReconnecting(false);
          pushNotice('Reconnected to match!');
        }
      },
      onLeft: (code: number) => {
        if (!disposed && code !== 1000) {
          setReconnecting(false);
          setConnectError('Connection lost and reconnection window expired.');
        }
      },
    };

    void (async () => {
      try {
        if (joinRequest.kind === 'public') {
          await session.joinPublicMatch(customization, uid, events);
        } else if (joinRequest.kind === 'custom') {
          await session.createCustomLobby(customization, uid, joinRequest.minPlayers, events);
        } else {
          await session.joinMatchById(joinRequest.roomId, customization, uid, events);
        }
        if (!disposed) {
          setMySessionId(session.sessionId);
        }
      } catch (err) {
        if (!disposed) {
          setConnectError(err instanceof Error ? err.message : 'Unable to connect to match.');
        }
      }
    })();

    const keys = new Set<string>();
    const onFirstInteraction = () => audio.unlock();
    const onKeyDown = (e: KeyboardEvent) => {
      audio.unlock();
      if (e.code === 'Escape') {
        e.preventDefault();
        if (inventoryOpenRef.current) {
          setInventoryOpen(false);
        } else if (mapOpenRef.current) {
          setMapOpen(false);
        } else {
          setMenuOpen((prev) => !prev);
        }
        keys.clear();
        return;
      }
      if (e.code === 'KeyI' && !e.repeat && !menuOpenRef.current && !mapOpenRef.current) {
        e.preventDefault();
        setInventoryOpen((prev) => !prev);
        keys.clear();
        return;
      }
      if (e.code === 'KeyM' && !e.repeat && !menuOpenRef.current && !inventoryOpenRef.current) {
        e.preventDefault();
        setMapOpen((prev) => !prev);
        keys.clear();
        return;
      }
      if (e.code === 'Tab') {
        e.preventDefault();
        setShowStandings(true);
        return;
      }
      if (menuOpenRef.current || mapOpenRef.current || inventoryOpenRef.current) return;
      keys.add(e.code);
      if (e.code === 'Space') {
        e.preventDefault();
        jumpQueuedRef.current = true;
      } else if (e.code === 'Digit1') {
        session.sendSocialEmote('wave');
      } else if (e.code === 'Digit2') {
        session.sendSocialEmote('dance');
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keys.delete(e.code);
      if (e.code === 'Tab') {
        setShowStandings(false);
      }
    };
    const onBlur = () => keys.clear();

    window.addEventListener('pointerdown', onFirstInteraction);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);

    let netSendAccum = 0;
    let hudAccum = 0;
    let elapsed = 0;

    engine.runRenderLoop(() => {
      const dt = Math.min(0.05, engine.getDeltaTime() / 1000);
      elapsed += dt;

      world.updateFrame(localPlayer.collider.position, elapsed);
      remoteRigsRef.current.forEach((rig) => rig.update(dt));

      const st = latestStateRef.current;
      const sid = session.sessionId;
      const serverMe = st?.players.get(sid);

      const blockInput = menuOpenRef.current || mapOpenRef.current || inventoryOpenRef.current;
      let forward = blockInput ? 0 : joystickRef.current.y;
      let strafe = blockInput ? 0 : joystickRef.current.x;

      if (!blockInput) {
        if (keys.has('KeyW') || keys.has('ArrowUp')) forward += 1;
        if (keys.has('KeyS') || keys.has('ArrowDown')) forward -= 1;
        if (keys.has('KeyD') || keys.has('ArrowRight')) strafe += 1;
        if (keys.has('KeyA') || keys.has('ArrowLeft')) strafe -= 1;
      }
      forward = Math.max(-1, Math.min(1, forward));
      strafe = Math.max(-1, Math.min(1, strafe));

      const sprint =
        !blockInput &&
        (keys.has('ShiftLeft') || keys.has('ShiftRight') || joystickRef.current.sprint);
      const jumpRequested = !blockInput && jumpQueuedRef.current;
      jumpQueuedRef.current = false;

      const { forward: camFwd, right: camRight } = camCtrl.getHorizontalBasis();

      // Local client-side prediction when alive
      if (!serverMe || serverMe.alive) {
        localPlayer.rigRoot.setEnabled(true);
        localPlayer.update(dt, { forward, strafe, sprint, jumpRequested }, camFwd, camRight);

        // Smooth reconciliation toward server-authoritative position
        if (serverMe) {
          const authPos = new Vector3(serverMe.x, serverMe.y + 0.88, serverMe.z);
          const errDist = Vector3.Distance(localPlayer.collider.position, authPos);
          if (serverMe.interactionState === 'sitting' || errDist > 4.2) {
            localPlayer.collider.position.copyFrom(authPos);
            if (serverMe.interactionState === 'sitting' && !localPlayer.isSitting) {
              localPlayer.isSitting = true;
            }
          } else if (errDist > 0.18) {
            Vector3.LerpToRef(
              localPlayer.collider.position,
              authPos,
              1 - Math.exp(-8 * dt),
              localPlayer.collider.position,
            );
          }
        }
      } else {
        // Eliminated: Spectator camera fly-around
        localPlayer.rigRoot.setEnabled(false);
        const specMove = camFwd.scale(forward * 14 * dt).add(camRight.scale(strafe * 14 * dt));
        localPlayer.collider.position.addInPlace(specMove);
      }

      camCtrl.update(dt, localPlayer.collider.position);

      // 20 Hz normalized input transmission to server
      netSendAccum += dt;
      if (netSendAccum >= 0.05 && (!serverMe || serverMe.alive)) {
        netSendAccum = 0;
        let moveX = camFwd.x * forward + camRight.x * strafe;
        let moveZ = camFwd.z * forward + camRight.z * strafe;
        const mag = Math.hypot(moveX, moveZ);
        if (mag > 1) {
          moveX /= mag;
          moveZ /= mag;
        }
        inputSeqRef.current += 1;
        session.sendMove({
          seq: inputSeqRef.current,
          moveX,
          moveZ,
          sprint,
          jump: jumpRequested,
          rotY: localPlayer.rigRoot.rotation.y,
        });
      }

      // 8 Hz HUD proximity check (nearby study notes, benches, audio, minimap)
      hudAccum += dt;
      if (hudAccum >= 0.12) {
        hudAccum = 0;
        const foot = localPlayer.getFootPosition();
        setDistrictName(getDistrictAt(foot.x, foot.z).name);
        setPlayerPose({ x: foot.x, z: foot.z, rotY: localPlayer.rigRoot.rotation.y });
        audio.updateSpatial(foot.x, foot.z);

        if (st && st.phase === 'active') {
          let bestNote: SyncedNote | null = null;
          let bestNoteDist = Infinity;
          st.notes.forEach((n) => {
            const d = Math.hypot(foot.x - n.x, foot.z - n.z);
            if (d <= NOTE_PICKUP_RADIUS && d < bestNoteDist) {
              bestNoteDist = d;
              bestNote = n;
            }
          });
          setNearbyNote(bestNote);
        } else {
          setNearbyNote(null);
        }

        let bestBench: string | null = null;
        let bestBenchDist = Infinity;
        for (const bench of WORLD_BENCHES) {
          const d = Math.hypot(foot.x - bench.x, foot.z - bench.z);
          if (d <= 3.2 && d < bestBenchDist) {
            bestBenchDist = d;
            bestBench = serverMe?.interactionState === 'sitting' ? 'Stand Up' : bench.label;
          }
        }
        setNearbyBenchLabel(bestBench);
      }

      scene.render();
    });

    const onResize = () => engine.resize();
    window.addEventListener('resize', onResize);

    const remoteRigs = remoteRigsRef.current;

    const toastTimers = toastTimersRef.current;

    return () => {
      disposed = true;
      if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
      toastTimers.forEach((id) => window.clearTimeout(id));
      toastTimers.length = 0;
      window.removeEventListener('pointerdown', onFirstInteraction);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('resize', onResize);
      remoteRigs.forEach((r) => r.dispose());
      remoteRigs.clear();
      localPlayer.dispose();
      world.dispose();
      audio.dispose();
      scene.dispose();
      engine.dispose();
      void session.leave();
    };
    // Initial mount only
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Bind [E] key to latest nearby note/bench interaction
  useEffect(() => {
    const onKeyE = (e: KeyboardEvent) => {
      if (e.code === 'KeyE' && !e.repeat && !menuOpenRef.current) {
        handleInteract();
      }
    };
    window.addEventListener('keydown', onKeyE);
    return () => window.removeEventListener('keydown', onKeyE);
  }, [handleInteract]);

  const localServerPlayer: SyncedPlayer | undefined = matchState?.players.get(mySessionId);

  const sortedStandings = useMemo(() => {
    if (!matchState) return [];
    const list = Array.from(matchState.players.values());
    list.sort((a, b) => a.rank - b.rank);
    return list;
  }, [matchState]);

  const hostelDistribution = useMemo(() => {
    const counts = new Map<string, number>();
    HOSTEL_SPAWNS.forEach((h) => counts.set(h.id, 0));
    matchState?.players.forEach((p) => {
      counts.set(p.hostelId, (counts.get(p.hostelId) ?? 0) + 1);
    });
    return HOSTEL_SPAWNS.map((h) => ({
      id: h.id,
      name: h.name,
      count: counts.get(h.id) ?? 0,
      color: h.uniformColor,
    }));
  }, [matchState]);

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-stone-950 select-none">
      <canvas ref={canvasRef} className="block h-full w-full outline-none touch-none" />

      {/* Mobile Touch Camera Swipe Surface */}
      {touchMode && !menuOpen && matchState?.phase === 'active' && (
        <div
          aria-label="Swipe Camera Area"
          onPointerDown={(e) => {
            swipeStartRef.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            if (!swipeStartRef.current || swipeStartRef.current.id !== e.pointerId) return;
            const dx = e.clientX - swipeStartRef.current.x;
            const dy = e.clientY - swipeStartRef.current.y;
            swipeStartRef.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
            cameraCtrlRef.current?.rotateBySwipe(dx, dy);
          }}
          onPointerUp={(e) => {
            if (swipeStartRef.current?.id === e.pointerId) swipeStartRef.current = null;
          }}
          onPointerCancel={() => {
            swipeStartRef.current = null;
          }}
          className="fixed inset-y-0 right-0 z-10 w-1/2 touch-none"
        />
      )}

      {/* Live Match HUD */}
      <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-3 sm:p-5">
        {/* Top Row */}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="pointer-events-auto flex flex-wrap items-center gap-3 rounded-xl border border-white/10 bg-stone-950/80 px-4 py-2.5 backdrop-blur-md">
            <div>
              <p className="text-[11px] font-medium text-stone-400">
                {districtName} · {localServerPlayer?.hostelName || 'Assigning Hostel'}
              </p>
              <p className="font-display text-sm font-bold text-stone-100">
                {matchState ? `Match ${matchState.matchId}` : 'Connecting...'}
              </p>
            </div>
            <div className="h-7 w-px bg-stone-800" aria-hidden="true" />
            <div>
              <p className="text-[11px] font-medium text-stone-400">Timer</p>
              <p className="font-mono text-sm font-bold text-amber-400 tabular-nums">
                {matchState ? formatMatchTimer(matchState.matchTimeRemaining) : '30:00'}
              </p>
            </div>
            <div className="h-7 w-px bg-stone-800" aria-hidden="true" />
            <div>
              <p className="text-[11px] font-medium text-stone-400">Players</p>
              <p className="font-mono text-sm font-bold text-stone-100 tabular-nums">
                {matchState ? `${matchState.players.size}/${matchState.maxPlayers}` : '0/50'}
              </p>
            </div>
            {localServerPlayer && (
              <>
                <div className="h-7 w-px bg-stone-800" aria-hidden="true" />
                <div>
                  <p className="text-[11px] font-medium text-stone-400">Standing</p>
                  <p className="font-mono text-sm font-bold text-emerald-400 tabular-nums">
                    AIR {localServerPlayer.rank} · {localServerPlayer.noteCount} Notes (
                    {localServerPlayer.noteScore} pts)
                  </p>
                </div>
              </>
            )}
          </div>

          <div className="pointer-events-auto flex items-center gap-2">
            <button
              type="button"
              onClick={() => setInventoryOpen((p) => !p)}
              className="rounded-lg border border-amber-400/40 bg-stone-950/80 px-3 py-2 text-xs font-semibold text-amber-300 backdrop-blur-md hover:bg-stone-800 whitespace-nowrap shrink-0"
            >
              Notes Bag (I)
            </button>
            <button
              type="button"
              onClick={() => setAudioMuted((m) => !m)}
              className="rounded-lg border border-white/15 bg-stone-950/80 px-3 py-2 text-xs font-semibold text-stone-200 backdrop-blur-md hover:bg-stone-800 whitespace-nowrap shrink-0"
            >
              {audioMuted ? 'Sound: Off' : 'Sound: On'}
            </button>
            <button
              type="button"
              onClick={() => setShowStandings((p) => !p)}
              className="rounded-lg border border-white/15 bg-stone-950/80 px-3 py-2 text-xs font-semibold text-stone-200 backdrop-blur-md hover:bg-stone-800 whitespace-nowrap shrink-0"
            >
              Standings (Tab)
            </button>
            <button
              type="button"
              onClick={() => setMenuOpen(true)}
              className="rounded-lg border border-white/15 bg-stone-950/80 px-3 py-2 text-xs font-semibold text-stone-100 backdrop-blur-md hover:bg-stone-800 whitespace-nowrap shrink-0"
            >
              Menu (ESC)
            </button>
          </div>
        </div>

        {/* Center Alerts & Interaction Prompts */}
        <div className="flex flex-col items-center gap-2">
          {reconnecting && (
            <div className="rounded-xl border border-amber-400/60 bg-stone-950/90 px-4 py-2 text-xs font-bold text-amber-300">
              Connection dropped — reconnecting to match...
            </div>
          )}

          {localServerPlayer && !localServerPlayer.alive && (
            <div className="rounded-xl border border-rose-500/60 bg-rose-950/85 px-4 py-2 text-xs font-bold text-rose-200">
              SPECTATOR MODE — You were eliminated. Move freely with WASD to watch remaining
              students.
            </div>
          )}

          {notice && (
            <div className="max-w-md rounded-xl border border-amber-500/40 bg-stone-950/85 px-4 py-2 text-center text-xs font-medium text-amber-200 backdrop-blur-md">
              {notice}
            </div>
          )}

          {matchState?.phase === 'active' &&
            (nearbyNote || nearbyBenchLabel) &&
            !menuOpen &&
            !inventoryOpen && (
              <button
                type="button"
                onClick={handleInteract}
                className="pointer-events-auto rounded-xl border bg-stone-950/95 px-4 py-2.5 text-xs font-semibold shadow-xl backdrop-blur-md transition-transform hover:scale-105 sm:text-sm"
                style={{
                  borderColor: nearbyNote ? NOTE_RARITIES[nearbyNote.rarity].hexColor : '#F59E0B',
                  color: nearbyNote ? NOTE_RARITIES[nearbyNote.rarity].hexColor : '#FCD34D',
                }}
              >
                {nearbyNote
                  ? `[E] Collect ${nearbyNote.title} · ${NOTE_RARITIES[nearbyNote.rarity].label} (+${nearbyNote.points} pts)`
                  : `[E] ${nearbyBenchLabel}`}
              </button>
            )}
        </div>

        {/* Bottom HUD */}
        <div className="flex flex-wrap items-end justify-between gap-4">
          {/* Survival Meters */}
          {localServerPlayer && (
            <div className="pointer-events-auto w-64 rounded-xl border border-white/10 bg-stone-950/80 p-3 backdrop-blur-md">
              <div className="space-y-2 text-[11px] font-semibold">
                <div>
                  <div className="flex justify-between text-rose-300">
                    <span>Health</span>
                    <span className="font-mono tabular-nums">
                      {Math.round(localServerPlayer.health)}/100
                    </span>
                  </div>
                  <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-stone-800">
                    <div
                      className="h-full bg-rose-500 transition-all"
                      style={{ width: `${Math.max(0, Math.min(100, localServerPlayer.health))}%` }}
                    />
                  </div>
                </div>
                <div>
                  <div className="flex justify-between text-amber-300">
                    <span>Hunger</span>
                    <span className="font-mono tabular-nums">
                      {Math.round(localServerPlayer.hunger)}/100
                    </span>
                  </div>
                  <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-stone-800">
                    <div
                      className="h-full bg-amber-500 transition-all"
                      style={{ width: `${Math.max(0, Math.min(100, localServerPlayer.hunger))}%` }}
                    />
                  </div>
                </div>
                <div>
                  <div className="flex justify-between text-sky-300">
                    <span>Stamina</span>
                    <span className="font-mono tabular-nums">
                      {Math.round(localServerPlayer.stamina)}/100
                    </span>
                  </div>
                  <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-stone-800">
                    <div
                      className="h-full bg-sky-400 transition-all"
                      style={{ width: `${Math.max(0, Math.min(100, localServerPlayer.stamina))}%` }}
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {touchMode ? (
            <div className="pointer-events-auto flex w-full items-end justify-between sm:w-auto sm:gap-6">
              <VirtualJoystick
                onChange={(vec) => {
                  joystickRef.current = vec;
                }}
              />
              <div className="flex items-center gap-3">
                {(nearbyNote || nearbyBenchLabel) && (
                  <button
                    type="button"
                    onClick={handleInteract}
                    className="flex h-14 w-14 items-center justify-center rounded-full border border-emerald-400/60 bg-emerald-600/85 text-xs font-bold text-white shadow-lg"
                  >
                    Collect
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    jumpQueuedRef.current = true;
                  }}
                  className="flex h-16 w-16 items-center justify-center rounded-full border border-amber-400/70 bg-amber-500/90 text-xs font-extrabold text-stone-950 shadow-lg"
                >
                  JUMP
                </button>
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-white/10 bg-stone-950/75 px-4 py-2 text-xs text-stone-300 backdrop-blur-md">
              WASD Move · Shift Run · Space Jump · E Collect/Sit · I Bag · M Map · Tab Standings
            </div>
          )}

          <KotaNavigationHud
            playerPos={playerPose}
            waypoint={waypoint}
            onSelectWaypoint={setWaypoint}
            mapOpen={mapOpen}
            onToggleMap={() => setMapOpen((prev) => !prev)}
            notes={matchState ? Array.from(matchState.notes.values()) : []}
            remotePlayers={
              matchState
                ? Array.from(matchState.players.values()).filter((p) => p.sessionId !== mySessionId)
                : []
            }
          />
        </div>
      </div>

      {/* Phase 5 Notes Inventory, Collection History, Notifications & Live Leaderboard */}
      {matchState?.phase === 'active' && (
        <NotesCompetitionHud
          localPlayer={localServerPlayer}
          mySessionId={mySessionId}
          standings={sortedStandings}
          totalNotesOnMap={matchState.totalNotesRemaining}
          history={collectionHistory}
          notifications={notifications}
          inventoryOpen={inventoryOpen}
          onToggleInventory={() => setInventoryOpen((prev) => !prev)}
          leaderboardExpanded={leaderboardExpanded}
          onToggleLeaderboard={() => setLeaderboardExpanded((prev) => !prev)}
          onOpenFullLeaderboard={() => setShowStandings(true)}
        />
      )}

      {/* Waiting Lobby & Countdown Overlay */}
      {matchState && (matchState.phase === 'waiting' || matchState.phase === 'countdown') && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-stone-950/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-2xl rounded-xl border border-stone-700 bg-stone-900 p-6 text-stone-100 shadow-2xl">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-stone-800 pb-4">
              <div>
                <p className="font-mono text-xs font-semibold uppercase text-amber-400">
                  {matchState.phase === 'countdown'
                    ? `Match Starting in ${Math.ceil(matchState.countdownRemaining)}s`
                    : 'Waiting Lobby'}
                </p>
                <h2 className="mt-1 font-display text-2xl font-bold text-stone-50">
                  Match {matchState.matchId}
                </h2>
                <p className="mt-1 text-xs text-stone-400">
                  {matchState.players.size}/{matchState.maxPlayers} students connected · Minimum
                  required to start: {matchState.minPlayers}
                  {matchState.allowSmallLobby ? ' (Custom Lobby Rule)' : ' (Standard Public Match)'}
                </p>
              </div>

              <button
                type="button"
                onClick={() => void handleLeaveMatch()}
                className="rounded-lg border border-rose-500/40 bg-rose-950/50 px-3.5 py-2 text-xs font-semibold text-rose-200 hover:bg-rose-900/60"
              >
                Leave Lobby
              </button>
            </div>

            {/* Hostel Spawn Distribution */}
            <div className="mt-5">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-stone-400">
                Balanced Hostel Distribution
              </h3>
              <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-5">
                {hostelDistribution.map((h) => (
                  <div
                    key={h.id}
                    className="rounded-lg border border-stone-800 bg-stone-950/70 p-2.5 text-center"
                  >
                    <p className="truncate text-[11px] font-semibold text-stone-200">{h.name}</p>
                    <p className="mt-1 font-mono text-sm font-bold text-amber-400 tabular-nums">
                      {h.count}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            {/* Connected Roster Preview */}
            <div className="mt-5">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-stone-400">
                Students in Lobby ({sortedStandings.length})
              </h3>
              <div className="mt-2 grid max-h-44 grid-cols-2 gap-2 overflow-y-auto sm:grid-cols-3">
                {sortedStandings.map((p) => (
                  <div
                    key={p.sessionId}
                    className="flex items-center justify-between rounded-lg border border-stone-800 bg-stone-950/60 px-3 py-1.5 text-xs"
                  >
                    <span className="truncate font-medium text-stone-100">
                      {p.name}
                      {p.sessionId === mySessionId ? ' (You)' : ''}
                    </span>
                    <span className="ml-2 shrink-0 text-[10px] text-stone-400">
                      {p.hostelName.split(' ')[0]}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Live Standings Drawer */}
      {showStandings && matchState?.phase === 'active' && (
        <div className="fixed inset-x-0 top-20 z-30 mx-auto w-full max-w-2xl px-4">
          <div className="rounded-xl border border-stone-700 bg-stone-900/95 p-4 text-stone-100 shadow-2xl backdrop-blur-md">
            <div className="flex items-center justify-between border-b border-stone-800 pb-2.5">
              <h3 className="font-display text-base font-bold text-amber-400">
                Live AIR Standings · {sortedStandings.length} Students
              </h3>
              <button
                type="button"
                onClick={() => setShowStandings(false)}
                className="text-xs font-semibold text-stone-400 hover:text-stone-100"
              >
                Close
              </button>
            </div>
            <div className="mt-3 max-h-80 space-y-1.5 overflow-y-auto">
              {sortedStandings.slice(0, 50).map((p) => (
                <div
                  key={p.sessionId}
                  className={`flex items-center justify-between rounded-lg px-3 py-1.5 text-xs ${
                    p.sessionId === mySessionId
                      ? 'bg-amber-500/20 text-amber-200'
                      : 'bg-stone-950/70'
                  }`}
                >
                  <span className="font-mono font-bold tabular-nums">
                    AIR {p.rank} · {p.name}
                    {!p.alive ? ' [Spectator]' : ''}
                  </span>
                  <span className="font-mono text-stone-300 tabular-nums">
                    {p.noteCount} notes ({p.noteScore} pts) · N:{p.normalNotes} R:{p.rareNotes} G:
                    {p.goldenNotes} L:{p.legendaryNotes}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Match Ended Modal */}
      {matchSummary && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-stone-950/85 p-4 backdrop-blur-md">
          <div className="w-full max-w-xl rounded-xl border border-amber-500/40 bg-stone-900 p-6 text-stone-100 shadow-2xl">
            <p className="font-mono text-xs font-semibold uppercase text-amber-400">
              Match Complete · {matchSummary.matchId}
            </p>
            <h2 className="mt-1 font-display text-2xl font-extrabold text-stone-50">
              AIR 1: {matchSummary.winnerName || 'No Winner'} ({matchSummary.winnerScore} pts)
            </h2>
            <div className="mt-4 max-h-64 space-y-1.5 overflow-y-auto">
              {matchSummary.standings.map((row) => (
                <div
                  key={row.sessionId}
                  className="flex items-center justify-between rounded-lg border border-stone-800 bg-stone-950/70 px-3 py-2 text-xs"
                >
                  <span className="font-semibold">
                    AIR {row.rank} · {row.name}{' '}
                    <span className="text-stone-400">({row.hostelName})</span>
                  </span>
                  <span className="font-mono font-bold text-amber-400 tabular-nums">
                    {row.noteCount} notes · {row.noteScore} pts
                  </span>
                </div>
              ))}
            </div>
            <button
              type="button"
              onClick={() => void handleLeaveMatch()}
              className="mt-5 w-full rounded-lg bg-amber-500 px-4 py-2.5 text-xs font-bold text-stone-950 hover:bg-amber-400"
            >
              Return to Landing Page
            </button>
          </div>
        </div>
      )}

      {/* Connection Error Modal */}
      {connectError && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/90 p-4">
          <div className="max-w-md rounded-xl border border-rose-500/40 bg-stone-900 p-6 text-center text-stone-100">
            <h2 className="font-display text-xl font-bold text-rose-400">Match Connection Error</h2>
            <p className="mt-2 text-xs text-stone-300">{connectError}</p>
            <button
              type="button"
              onClick={onExit}
              className="mt-5 rounded-lg bg-amber-500 px-4 py-2 text-xs font-bold text-stone-950"
            >
              Return to Website
            </button>
          </div>
        </div>
      )}

      {/* ESC Game Menu */}
      {menuOpen && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-stone-950/80 p-4 backdrop-blur-md">
          <div className="w-full max-w-md rounded-xl border border-stone-700 bg-stone-900 p-6 text-stone-100">
            <div className="flex items-center justify-between border-b border-stone-800 pb-3">
              <h2 className="font-display text-lg font-bold">Match Settings</h2>
              <button
                type="button"
                onClick={() => setMenuOpen(false)}
                className="rounded-lg bg-amber-500 px-3.5 py-1.5 text-xs font-bold text-stone-950"
              >
                Resume
              </button>
            </div>

            <div className="mt-4 space-y-4">
              <div>
                <p className="text-xs font-semibold text-stone-300">Graphics Quality</p>
                <div className="mt-2 grid grid-cols-3 gap-2">
                  {(['low', 'medium', 'high'] as GraphicsQuality[]).map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => onChangeQuality(q)}
                      className={`rounded-lg border px-3 py-2 text-xs font-semibold uppercase ${
                        quality === q
                          ? 'border-amber-400 bg-amber-500/20 text-amber-300'
                          : 'border-stone-700 bg-stone-950 text-stone-300'
                      }`}
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={() => setTouchMode((p) => !p)}
                className="w-full rounded-lg border border-stone-700 bg-stone-950 px-3.5 py-2 text-xs font-semibold text-stone-200 hover:bg-stone-800"
              >
                {touchMode ? 'Disable Touch Controls' : 'Enable Touch Controls'}
              </button>

              <button
                type="button"
                onClick={() => void handleLeaveMatch()}
                className="w-full rounded-lg border border-rose-500/40 bg-rose-950/50 px-4 py-2.5 text-xs font-semibold text-rose-200 hover:bg-rose-900/60"
              >
                Leave Multiplayer Match
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
