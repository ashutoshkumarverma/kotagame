import { useCallback, useEffect, useRef, useState } from 'react';
import { Engine, Scene, Vector3 } from '@babylonjs/core';
import {
  applyGraphicsQuality,
  buildKotaStreetEnvironment,
  type KotaStreetBuildResult,
} from '../game/KotaStreetBuilder.ts';
import { StudentCharacterController } from '../game/StudentCharacterController.ts';
import { ThirdPersonCameraController } from '../game/ThirdPersonCameraController.ts';
import type {
  AnimationState,
  CharacterCustomization,
  GraphicsQuality,
  InteractableProp,
} from '../game/types.ts';
import { CharacterCustomizePanel } from './CharacterCustomizePanel.tsx';
import { VirtualJoystick, type JoystickVector } from './VirtualJoystick.tsx';

interface GamePrototypeViewProps {
  customization: CharacterCustomization;
  onChangeCustomization: (next: CharacterCustomization) => void;
  quality: GraphicsQuality;
  onChangeQuality: (next: GraphicsQuality) => void;
  onExitToSite: () => void;
}

function getStreetZoneLabel(x: number, z: number): string {
  if (z > 6 && x < 0) return 'Sankalp Hostel Plaza';
  if (z > 6 && x >= 0) return 'Apex Coaching Plaza';
  if (z < -6 && x < 4) return 'Sharma Chai Tapri';
  if (Math.abs(z) <= 6) return 'Kota Main Street';
  return 'South Sidewalk';
}

export function GamePrototypeView({
  customization,
  onChangeCustomization,
  quality,
  onChangeQuality,
  onExitToSite,
}: GamePrototypeViewProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sceneRef = useRef<Scene | null>(null);
  const envRef = useRef<KotaStreetBuildResult | null>(null);
  const playerRef = useRef<StudentCharacterController | null>(null);
  const cameraCtrlRef = useRef<ThirdPersonCameraController | null>(null);

  const joystickRef = useRef<JoystickVector>({ x: 0, y: 0, sprint: false });
  const jumpQueuedRef = useRef(false);
  const menuOpenRef = useRef(false);

  const [menuOpen, setMenuOpen] = useState(false);
  const [animState, setAnimState] = useState<AnimationState>('idle');
  const [zoneName, setZoneName] = useState('Kota Main Street');
  const [nearbyProp, setNearbyProp] = useState<InteractableProp | null>(null);
  const [activeNotice, setActiveNotice] = useState<string | null>(null);
  const [fps, setFps] = useState<number>(60);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [contextLost, setContextLost] = useState(false);
  const [touchMode, setTouchMode] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.matchMedia('(pointer: coarse)').matches : false,
  );

  const swipeStartRef = useRef<{ id: number; x: number; y: number } | null>(null);
  const noticeTimerRef = useRef<number | null>(null);

  menuOpenRef.current = menuOpen;

  const showNotice = useCallback((text: string) => {
    setActiveNotice(text);
    if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = window.setTimeout(() => setActiveNotice(null), 4200);
  }, []);

  const handleInteract = useCallback(() => {
    const player = playerRef.current;
    const prop = nearbyProp;
    if (!player || !prop) return;

    if (prop.kind === 'sit') {
      player.toggleSit({
        x: prop.position.x,
        y: prop.position.y + 0.45,
        z: prop.position.z,
        heading: prop.sitHeading ?? 0,
      });
      showNotice(player.isSitting ? prop.description : 'Stood up from bench.');
    } else {
      showNotice(prop.description);
    }
  }, [nearbyProp, showNotice]);

  // Apply customization live to 3D student character
  useEffect(() => {
    playerRef.current?.applyCustomization(customization);
  }, [customization]);

  // Apply graphics quality live to Babylon.js scene
  useEffect(() => {
    const scene = sceneRef.current;
    const env = envRef.current;
    if (scene && env) {
      applyGraphicsQuality(scene, quality, env.shadowGenerator);
    }
  }, [quality]);

  // Initialize Babylon.js scene & game loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const onLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const onRestored = () => setContextLost(false);
    canvas.addEventListener('webglcontextlost', onLost);
    canvas.addEventListener('webglcontextrestored', onRestored);

    let engine: Engine;
    try {
      engine = new Engine(canvas, true, {
        preserveDrawingBuffer: false,
        stencil: true,
        antialias: true,
      });
    } catch (err) {
      queueMicrotask(() =>
        setWebglError(err instanceof Error ? err.message : 'Unable to initialize WebGL.'),
      );
      return () => {
        canvas.removeEventListener('webglcontextlost', onLost);
        canvas.removeEventListener('webglcontextrestored', onRestored);
      };
    }

    const scene = new Scene(engine);
    sceneRef.current = scene;

    const env = buildKotaStreetEnvironment(scene, quality);
    envRef.current = env;

    const player = new StudentCharacterController(
      scene,
      customization,
      env.shadowGenerator,
      new Vector3(0, 0.9, 1.5),
    );
    playerRef.current = player;

    const camCtrl = new ThirdPersonCameraController(scene, canvas, player.collider);
    cameraCtrlRef.current = camCtrl;

    const keys = new Set<string>();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        setMenuOpen((prev) => !prev);
        keys.clear();
        return;
      }

      if (
        menuOpenRef.current ||
        document.activeElement?.tagName === 'INPUT' ||
        document.activeElement?.tagName === 'TEXTAREA'
      ) {
        return;
      }

      keys.add(e.code);
      if (e.code === 'Space') {
        e.preventDefault();
        jumpQueuedRef.current = true;
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keys.delete(e.code);
    };

    const onWindowBlur = () => keys.clear();

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onWindowBlur);

    let hudTick = 0;
    engine.runRenderLoop(() => {
      const dt = Math.min(0.05, engine.getDeltaTime() / 1000);

      if (!menuOpenRef.current) {
        let forward = joystickRef.current.y;
        let strafe = joystickRef.current.x;

        if (keys.has('KeyW') || keys.has('ArrowUp')) forward += 1;
        if (keys.has('KeyS') || keys.has('ArrowDown')) forward -= 1;
        if (keys.has('KeyD') || keys.has('ArrowRight')) strafe += 1;
        if (keys.has('KeyA') || keys.has('ArrowLeft')) strafe -= 1;

        forward = Math.max(-1, Math.min(1, forward));
        strafe = Math.max(-1, Math.min(1, strafe));

        const sprint =
          keys.has('ShiftLeft') || keys.has('ShiftRight') || joystickRef.current.sprint;

        const jumpRequested = jumpQueuedRef.current;
        jumpQueuedRef.current = false;

        const { forward: camFwd, right: camRight } = camCtrl.getHorizontalBasis();
        player.update(dt, { forward, strafe, sprint, jumpRequested }, camFwd, camRight);
        camCtrl.update(dt, player.collider.position);

        hudTick += dt;
        if (hudTick >= 0.12) {
          hudTick = 0;
          setAnimState(player.animationState);
          const pos = player.getFootPosition();
          setZoneName(getStreetZoneLabel(pos.x, pos.z));
          setFps(Math.round(engine.getFps()));

          let foundProp: InteractableProp | null = null;
          let bestDist = Infinity;
          for (const prop of env.interactables) {
            const dist = Math.hypot(pos.x - prop.position.x, pos.z - prop.position.z);
            if (dist <= prop.radius && dist < bestDist) {
              bestDist = dist;
              foundProp = prop;
            }
          }
          setNearbyProp(foundProp);
        }
      }

      scene.render();
    });

    const onResize = () => engine.resize();
    window.addEventListener('resize', onResize);

    return () => {
      if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onWindowBlur);
      window.removeEventListener('resize', onResize);
      canvas.removeEventListener('webglcontextlost', onLost);
      canvas.removeEventListener('webglcontextrestored', onRestored);
      player.dispose();
      env.dispose();
      scene.dispose();
      engine.dispose();
      sceneRef.current = null;
      envRef.current = null;
      playerRef.current = null;
      cameraCtrlRef.current = null;
    };
    // Initial scene bootstrap only; live updates handled via dedicated effects
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Separate effect for E key interaction bound to latest nearbyProp
  useEffect(() => {
    const onKeyE = (e: KeyboardEvent) => {
      if (e.code === 'KeyE' && !e.repeat && !menuOpenRef.current) {
        handleInteract();
      }
    };
    window.addEventListener('keydown', onKeyE);
    return () => window.removeEventListener('keydown', onKeyE);
  }, [handleInteract]);

  if (webglError) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-stone-950 p-6 text-stone-100">
        <div className="max-w-md rounded-xl border border-stone-800 bg-stone-900 p-6 text-center">
          <h2 className="font-display text-xl font-bold text-amber-400">WebGL Unavailable</h2>
          <p className="mt-2 text-sm text-stone-300">{webglError}</p>
          <button
            type="button"
            onClick={onExitToSite}
            className="mt-5 rounded-lg bg-amber-500 px-4 py-2 text-xs font-bold text-stone-950"
          >
            Back to Website
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-stone-950 select-none">
      {/* 3D Babylon.js Canvas */}
      <canvas ref={canvasRef} className="block h-full w-full outline-none touch-none" />

      {/* Right-half Mobile Swipe Camera Overlay when Touch Mode is active */}
      {touchMode && !menuOpen && (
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
            if (swipeStartRef.current?.id === e.pointerId) {
              swipeStartRef.current = null;
            }
          }}
          onPointerCancel={() => {
            swipeStartRef.current = null;
          }}
          className="fixed inset-y-0 right-0 z-10 w-1/2 touch-none"
        />
      )}

      {/* Responsive Game HUD */}
      <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-3 sm:p-5">
        {/* Top HUD */}
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="pointer-events-auto flex items-center gap-3 rounded-xl border border-white/10 bg-stone-950/75 px-3.5 py-2 backdrop-blur-md">
            <div>
              <p className="text-[11px] font-medium text-stone-400">
                {customization.name || 'Student'} ·{' '}
                {customization.gender === 'female' ? 'Female' : 'Male'}
              </p>
              <p className="font-display text-sm font-bold text-stone-100">{zoneName}</p>
            </div>
            <div className="h-7 w-px bg-stone-800" aria-hidden="true" />
            <div>
              <p className="text-[11px] font-medium text-stone-400">State</p>
              <p className="font-mono text-xs font-semibold uppercase text-amber-400">
                {animState}
              </p>
            </div>
          </div>

          <div className="pointer-events-auto flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTouchMode((prev) => !prev)}
              className="rounded-lg border border-white/15 bg-stone-950/75 px-3 py-2 text-xs font-semibold text-stone-200 backdrop-blur-md hover:bg-stone-800 whitespace-nowrap"
            >
              {touchMode ? 'Touch HUD: On' : 'Touch HUD: Off'}
            </button>
            <button
              type="button"
              onClick={() => setMenuOpen(true)}
              className="rounded-lg border border-white/15 bg-stone-950/75 px-3.5 py-2 text-xs font-semibold text-stone-100 backdrop-blur-md hover:bg-stone-800 whitespace-nowrap"
            >
              Menu (ESC)
            </button>
          </div>
        </div>

        {/* Center Interaction Prompt & Notice */}
        <div className="flex flex-col items-center gap-2.5">
          {activeNotice && (
            <div className="max-w-md rounded-xl border border-amber-500/40 bg-stone-950/85 px-4 py-2.5 text-center text-xs font-medium text-amber-200 backdrop-blur-md">
              {activeNotice}
            </div>
          )}

          {nearbyProp && !menuOpen && (
            <button
              type="button"
              onClick={handleInteract}
              className="pointer-events-auto rounded-xl border border-amber-400/60 bg-stone-950/85 px-4 py-2 text-xs font-semibold text-amber-300 shadow-lg backdrop-blur-md transition-transform hover:scale-105 sm:text-sm"
            >
              [E]{' '}
              {nearbyProp.kind === 'sit' && playerRef.current?.isSitting
                ? 'Stand Up'
                : nearbyProp.label}
              {nearbyProp.isPlaceholderProp ? ' (Placeholder)' : ''}
            </button>
          )}
        </div>

        {/* Bottom HUD: Desktop Hint Bar OR Mobile Touch Controls */}
        {touchMode ? (
          <div className="flex items-end justify-between pb-2">
            <div className="pointer-events-auto">
              <VirtualJoystick
                onChange={(vec) => {
                  joystickRef.current = vec;
                }}
              />
            </div>

            <div className="pointer-events-auto flex items-center gap-3">
              {nearbyProp && (
                <button
                  type="button"
                  onClick={handleInteract}
                  className="flex h-14 w-14 items-center justify-center rounded-full border border-emerald-400/60 bg-emerald-600/80 text-xs font-bold text-white shadow-lg active:scale-95"
                >
                  Interact
                </button>
              )}
              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  jumpQueuedRef.current = true;
                }}
                onClick={() => {
                  jumpQueuedRef.current = true;
                }}
                className="flex h-16 w-16 items-center justify-center rounded-full border border-amber-400/70 bg-amber-500/85 text-xs font-extrabold text-stone-950 shadow-lg active:scale-95"
              >
                JUMP
              </button>
            </div>
          </div>
        ) : (
          <div className="flex justify-center">
            <div className="rounded-xl border border-white/10 bg-stone-950/75 px-4 py-2 text-xs text-stone-300 backdrop-blur-md">
              <span>WASD Move</span>
              <span className="mx-2 text-stone-600">·</span>
              <span>Mouse Drag Orbit</span>
              <span className="mx-2 text-stone-600">·</span>
              <span>Shift Run</span>
              <span className="mx-2 text-stone-600">·</span>
              <span>Space Jump</span>
              <span className="mx-2 text-stone-600">·</span>
              <span>E Interact / Sit</span>
              <span className="mx-2 text-stone-600">·</span>
              <span>ESC Menu</span>
            </div>
          </div>
        )}
      </div>

      {/* WebGL Context Lost Overlay */}
      {contextLost && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-stone-950/85 backdrop-blur-sm">
          <div className="rounded-xl border border-stone-700 bg-stone-900 px-6 py-4 text-center">
            <p className="font-display text-base font-bold text-amber-400">
              Restoring WebGL Context...
            </p>
          </div>
        </div>
      )}

      {/* ESC Game Menu */}
      {menuOpen && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-stone-950/80 p-4 backdrop-blur-md">
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-xl border border-stone-700 bg-stone-900 p-6 text-stone-100">
            <div className="flex items-center justify-between border-b border-stone-800 pb-4">
              <div>
                <h2 className="font-display text-xl font-bold text-stone-50">
                  Game Menu & Settings
                </h2>
                <p className="font-mono text-xs text-stone-400 tabular-nums">
                  Quality: {quality.toUpperCase()} · {fps} FPS
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMenuOpen(false)}
                className="rounded-lg bg-amber-500 px-4 py-2 text-xs font-bold text-stone-950 hover:bg-amber-400"
              >
                Resume
              </button>
            </div>

            <div className="mt-5">
              <CharacterCustomizePanel
                value={customization}
                onChange={onChangeCustomization}
                quality={quality}
                onChangeQuality={onChangeQuality}
                compact
              />
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-stone-800 pt-4">
              <button
                type="button"
                onClick={() => setTouchMode((prev) => !prev)}
                className="rounded-lg border border-stone-700 bg-stone-950 px-3.5 py-2 text-xs font-semibold text-stone-200 hover:bg-stone-800"
              >
                {touchMode ? 'Disable Touch Controls' : 'Enable Touch Controls'}
              </button>
              <button
                type="button"
                onClick={onExitToSite}
                className="rounded-lg border border-rose-500/40 bg-rose-950/50 px-4 py-2 text-xs font-semibold text-rose-200 hover:bg-rose-900/60"
              >
                Exit to Landing Page
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
