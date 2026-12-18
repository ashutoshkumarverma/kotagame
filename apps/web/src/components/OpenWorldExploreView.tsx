import { useCallback, useEffect, useRef, useState } from 'react';
import { Engine, Scene, Vector3 } from '@babylonjs/core';
import { KOTA_BUILDINGS, KOTA_LANDMARKS, WORLD_BENCHES, getDistrictAt } from '@kota/game-config';
import { KotaAudioEngine } from '../audio/KotaAudioEngine.ts';
import { buildKotaOpenWorld, type KotaOpenWorldHandle } from '../game/KotaOpenWorldBuilder.ts';
import { applyGraphicsQuality } from '../game/KotaStreetBuilder.ts';
import { StudentCharacterController } from '../game/StudentCharacterController.ts';
import { ThirdPersonCameraController } from '../game/ThirdPersonCameraController.ts';
import type { CharacterCustomization, GraphicsQuality } from '../game/types.ts';
import { KotaNavigationHud, type NavWaypoint } from './KotaNavigationHud.tsx';
import { VirtualJoystick, type JoystickVector } from './VirtualJoystick.tsx';

interface OpenWorldExploreViewProps {
  customization: CharacterCustomization;
  quality: GraphicsQuality;
  onChangeQuality: (next: GraphicsQuality) => void;
  onExit: () => void;
}

export function OpenWorldExploreView({
  customization,
  quality,
  onChangeQuality,
  onExit,
}: OpenWorldExploreViewProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sceneRef = useRef<Scene | null>(null);
  const worldRef = useRef<KotaOpenWorldHandle | null>(null);
  const playerRef = useRef<StudentCharacterController | null>(null);
  const camRef = useRef<ThirdPersonCameraController | null>(null);
  const audioRef = useRef<KotaAudioEngine | null>(null);

  const joystickRef = useRef<JoystickVector>({ x: 0, y: 0, sprint: false });
  const jumpQueuedRef = useRef(false);
  const menuOpenRef = useRef(false);
  const mapOpenRef = useRef(false);
  const swipeStartRef = useRef<{ id: number; x: number; y: number } | null>(null);
  const noticeTimerRef = useRef<number | null>(null);

  const [menuOpen, setMenuOpen] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const [waypoint, setWaypoint] = useState<NavWaypoint | null>(null);
  const [audioMuted, setAudioMuted] = useState(false);
  const [playerPose, setPlayerPose] = useState({ x: 0, z: 0, rotY: Math.PI });
  const [districtInfo, setDistrictInfo] = useState(() => getDistrictAt(0, 0));
  const [nearbyLabel, setNearbyLabel] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [fps, setFps] = useState(60);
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
    worldRef.current?.setWaypoint(waypoint ? { x: waypoint.x, z: waypoint.z } : null);
  }, [waypoint]);

  useEffect(() => {
    audioRef.current?.setMuted(audioMuted);
  }, [audioMuted]);

  const showNotice = useCallback((text: string) => {
    setNotice(text);
    if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = window.setTimeout(() => setNotice(null), 4000);
  }, []);

  const handleInteract = useCallback(() => {
    const player = playerRef.current;
    if (!player) return;
    const foot = player.getFootPosition();

    for (const bench of WORLD_BENCHES) {
      if (Math.hypot(foot.x - bench.x, foot.z - bench.z) <= 3.4) {
        player.toggleSit({ x: bench.x, y: 0.45, z: bench.z, heading: bench.heading });
        showNotice(
          player.isSitting ? 'Resting on bench. Press E or move to stand up.' : 'Stood up.',
        );
        return;
      }
    }

    for (const lm of KOTA_LANDMARKS) {
      if (Math.hypot(foot.x - lm.x, foot.z - lm.z) <= 14) {
        showNotice(`${lm.name}: ${lm.description}`);
        return;
      }
    }

    for (const b of KOTA_BUILDINGS) {
      if (Math.hypot(foot.x - b.x, foot.z - b.z) <= Math.max(b.width, b.depth) / 2 + 5) {
        showNotice(`${b.name} (${b.kind.toUpperCase()})`);
        return;
      }
    }
  }, [showNotice]);

  useEffect(() => {
    const scene = sceneRef.current;
    const world = worldRef.current;
    if (scene && world) {
      applyGraphicsQuality(scene, quality, world.shadowGenerator);
    }
  }, [quality]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const engine = new Engine(canvas, true, {
      preserveDrawingBuffer: false,
      stencil: true,
      antialias: true,
    });
    const scene = new Scene(engine);
    sceneRef.current = scene;

    const world = buildKotaOpenWorld(scene, quality);
    worldRef.current = world;

    const audio = new KotaAudioEngine();
    audioRef.current = audio;

    // Spawn near Central Kota Vidya Archway facing South-West Rajiv Gandhi Nagar
    const player = new StudentCharacterController(
      scene,
      customization,
      world.shadowGenerator,
      new Vector3(0, 0.9, 6),
    );
    playerRef.current = player;

    const camCtrl = new ThirdPersonCameraController(scene, canvas, player.collider);
    camRef.current = camCtrl;

    const keys = new Set<string>();
    const onUnlockAudio = () => audio.unlock();
    const onKeyDown = (e: KeyboardEvent) => {
      audio.unlock();
      if (e.code === 'Escape') {
        e.preventDefault();
        if (mapOpenRef.current) setMapOpen(false);
        else setMenuOpen((p) => !p);
        keys.clear();
        return;
      }
      if (e.code === 'KeyM' && !e.repeat && !menuOpenRef.current) {
        e.preventDefault();
        setMapOpen((p) => !p);
        keys.clear();
        return;
      }
      if (menuOpenRef.current || mapOpenRef.current) return;
      keys.add(e.code);
      if (e.code === 'Space') {
        e.preventDefault();
        jumpQueuedRef.current = true;
      }
    };
    const onKeyUp = (e: KeyboardEvent) => keys.delete(e.code);
    const onBlur = () => keys.clear();

    window.addEventListener('pointerdown', onUnlockAudio);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);

    let elapsed = 0;
    let hudTick = 0;

    engine.runRenderLoop(() => {
      const dt = Math.min(0.05, engine.getDeltaTime() / 1000);
      elapsed += dt;

      const blockInput = menuOpenRef.current || mapOpenRef.current;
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
      player.update(dt, { forward, strafe, sprint, jumpRequested }, camFwd, camRight);
      camCtrl.update(dt, player.collider.position);
      world.updateFrame(player.collider.position, elapsed);

      hudTick += dt;
      if (hudTick >= 0.12) {
        hudTick = 0;
        const foot = player.getFootPosition();
        setDistrictInfo(getDistrictAt(foot.x, foot.z));
        setPlayerPose({ x: foot.x, z: foot.z, rotY: player.rigRoot.rotation.y });
        setFps(Math.round(engine.getFps()));
        audio.updateSpatial(foot.x, foot.z);

        let prompt: string | null = null;
        for (const bench of WORLD_BENCHES) {
          if (Math.hypot(foot.x - bench.x, foot.z - bench.z) <= 3.4) {
            prompt = player.isSitting ? 'Stand Up' : bench.label;
            break;
          }
        }
        if (!prompt) {
          for (const lm of KOTA_LANDMARKS) {
            if (Math.hypot(foot.x - lm.x, foot.z - lm.z) <= 13) {
              prompt = `Inspect ${lm.name}`;
              break;
            }
          }
        }
        setNearbyLabel(prompt);
      }

      scene.render();
    });

    const onResize = () => engine.resize();
    window.addEventListener('resize', onResize);

    return () => {
      if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
      window.removeEventListener('pointerdown', onUnlockAudio);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('resize', onResize);
      player.dispose();
      world.dispose();
      audio.dispose();
      scene.dispose();
      engine.dispose();
    };
    // Initial mount only
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const onKeyE = (e: KeyboardEvent) => {
      if (e.code === 'KeyE' && !e.repeat && !menuOpenRef.current && !mapOpenRef.current) {
        handleInteract();
      }
    };
    window.addEventListener('keydown', onKeyE);
    return () => window.removeEventListener('keydown', onKeyE);
  }, [handleInteract]);

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-stone-950 select-none">
      <canvas ref={canvasRef} className="block h-full w-full outline-none touch-none" />

      {touchMode && !menuOpen && !mapOpen && (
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
            camRef.current?.rotateBySwipe(dx, dy);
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

      <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-3 sm:p-5">
        {/* Top Row */}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="pointer-events-auto rounded-xl border border-white/10 bg-stone-950/80 px-4 py-2.5 backdrop-blur-md">
            <p className="text-[11px] font-medium text-amber-400">
              Free-Roam Kota Open World · {fps} FPS
            </p>
            <p className="font-display text-base font-bold text-stone-100">{districtInfo.name}</p>
            <p className="text-[11px] text-stone-400">{districtInfo.subtitle}</p>
          </div>

          <div className="pointer-events-auto flex items-center gap-2">
            <button
              type="button"
              onClick={() => setAudioMuted((m) => !m)}
              className="rounded-lg border border-white/15 bg-stone-950/80 px-3 py-2 text-xs font-semibold text-stone-200 backdrop-blur-md hover:bg-stone-800"
            >
              {audioMuted ? 'Sound: Off' : 'Sound: On'}
            </button>
            <button
              type="button"
              onClick={() => setMapOpen(true)}
              className="rounded-lg border border-white/15 bg-stone-950/80 px-3 py-2 text-xs font-semibold text-amber-300 backdrop-blur-md hover:bg-stone-800"
            >
              Map (M)
            </button>
            <button
              type="button"
              onClick={() => setMenuOpen(true)}
              className="rounded-lg border border-white/15 bg-stone-950/80 px-3 py-2 text-xs font-semibold text-stone-100 backdrop-blur-md hover:bg-stone-800"
            >
              Menu (ESC)
            </button>
          </div>
        </div>

        {/* Center Notice & Interact */}
        <div className="flex flex-col items-center gap-2">
          {notice && (
            <div className="max-w-md rounded-xl border border-amber-500/40 bg-stone-950/85 px-4 py-2 text-center text-xs font-medium text-amber-200 backdrop-blur-md">
              {notice}
            </div>
          )}
          {nearbyLabel && !menuOpen && !mapOpen && (
            <button
              type="button"
              onClick={handleInteract}
              className="pointer-events-auto rounded-xl border border-amber-400/60 bg-stone-950/90 px-4 py-2 text-xs font-semibold text-amber-300 shadow-lg backdrop-blur-md"
            >
              [E] {nearbyLabel}
            </button>
          )}
        </div>

        {/* Bottom Row */}
        <div className="flex flex-wrap items-end justify-between gap-4">
          {touchMode ? (
            <div className="pointer-events-auto flex items-end gap-4">
              <VirtualJoystick
                onChange={(vec) => {
                  joystickRef.current = vec;
                }}
              />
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
          ) : (
            <div className="rounded-xl border border-white/10 bg-stone-950/75 px-4 py-2 text-xs text-stone-300 backdrop-blur-md">
              WASD Walk · Shift Run · Space Jump · Mouse Drag Orbit · E Interact · M City Map
            </div>
          )}

          <KotaNavigationHud
            playerPos={playerPose}
            waypoint={waypoint}
            onSelectWaypoint={setWaypoint}
            mapOpen={mapOpen}
            onToggleMap={() => setMapOpen((p) => !p)}
          />
        </div>
      </div>

      {/* ESC Menu */}
      {menuOpen && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-stone-950/80 p-4 backdrop-blur-md">
          <div className="w-full max-w-md rounded-xl border border-stone-700 bg-stone-900 p-6 text-stone-100">
            <div className="flex items-center justify-between border-b border-stone-800 pb-3">
              <h2 className="font-display text-lg font-bold">Open-World Settings</h2>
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
                onClick={onExit}
                className="w-full rounded-lg border border-rose-500/40 bg-rose-950/50 px-4 py-2.5 text-xs font-semibold text-rose-200 hover:bg-rose-900/60"
              >
                Return to Landing Page
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
