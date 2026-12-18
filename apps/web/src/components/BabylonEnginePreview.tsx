import { useEffect, useRef, useState } from 'react';
import {
  ArcRotateCamera,
  Color3,
  Color4,
  DirectionalLight,
  Engine,
  HemisphericLight,
  MeshBuilder,
  Scene,
  StandardMaterial,
  Vector3,
} from '@babylonjs/core';

export function BabylonEnginePreview() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [engineStatus, setEngineStatus] = useState<'initializing' | 'ready' | 'error'>(
    'initializing',
  );
  const [contextLost, setContextLost] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const handleLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const handleRestored = () => setContextLost(false);

    canvas.addEventListener('webglcontextlost', handleLost);
    canvas.addEventListener('webglcontextrestored', handleRestored);

    let engine: Engine;
    try {
      engine = new Engine(canvas, true, { antialias: true });
    } catch {
      queueMicrotask(() => setEngineStatus('error'));
      return () => {
        canvas.removeEventListener('webglcontextlost', handleLost);
        canvas.removeEventListener('webglcontextrestored', handleRestored);
      };
    }

    const scene = new Scene(engine);
    scene.clearColor = new Color4(0.11, 0.1, 0.09, 1);

    const camera = new ArcRotateCamera(
      'previewCam',
      Math.PI / 4,
      1.1,
      14,
      new Vector3(0, 1.5, 0),
      scene,
    );
    camera.attachControl(canvas, true);
    camera.lowerRadiusLimit = 9;
    camera.upperRadiusLimit = 22;

    const hemi = new HemisphericLight('hemi', new Vector3(0, 1, 0), scene);
    hemi.intensity = 0.7;

    const sun = new DirectionalLight('sun', new Vector3(-0.5, -1, -0.4), scene);
    sun.intensity = 1.1;

    // Stylized Kota Campus Blockout Diorama (Engine Readiness Verification Only)
    const plinth = MeshBuilder.CreateBox('plinth', { width: 9, height: 0.4, depth: 9 }, scene);
    const plinthMat = new StandardMaterial('plinthMat', scene);
    plinthMat.diffuseColor = new Color3(0.24, 0.22, 0.19);
    plinth.material = plinthMat;

    const towerMat = new StandardMaterial('towerMat', scene);
    towerMat.diffuseColor = new Color3(0.86, 0.81, 0.72);

    const accentMat = new StandardMaterial('accentMat', scene);
    accentMat.diffuseColor = new Color3(0.85, 0.47, 0.02);
    accentMat.emissiveColor = new Color3(0.25, 0.12, 0.0);

    const blocks = [
      { x: -2.2, z: -1.8, w: 2.2, h: 4.2, d: 2.0 },
      { x: 1.8, z: -1.6, w: 2.8, h: 3.0, d: 2.4 },
      { x: -1.6, z: 2.0, w: 2.0, h: 2.4, d: 1.8 },
      { x: 2.0, z: 1.8, w: 1.8, h: 5.0, d: 1.8 },
    ];

    blocks.forEach((b, idx) => {
      const mesh = MeshBuilder.CreateBox(
        `kotaBlock_${idx}`,
        { width: b.w, height: b.h, depth: b.d },
        scene,
      );
      mesh.position = new Vector3(b.x, b.h / 2 + 0.2, b.z);
      mesh.material = towerMat;

      const crown = MeshBuilder.CreateBox(
        `kotaCrown_${idx}`,
        { width: b.w + 0.15, height: 0.3, depth: b.d + 0.15 },
        scene,
      );
      crown.position = new Vector3(b.x, b.h + 0.35, b.z);
      crown.material = accentMat;
    });

    queueMicrotask(() => setEngineStatus('ready'));

    engine.runRenderLoop(() => {
      camera.alpha += 0.0025;
      scene.render();
    });

    const onResize = () => engine.resize();
    window.addEventListener('resize', onResize);

    return () => {
      window.removeEventListener('resize', onResize);
      canvas.removeEventListener('webglcontextlost', handleLost);
      canvas.removeEventListener('webglcontextrestored', handleRestored);
      scene.dispose();
      engine.dispose();
    };
  }, []);

  return (
    <div className="relative flex h-full min-h-[320px] w-full flex-col overflow-hidden rounded-xl border border-stone-800 bg-stone-900">
      <div className="flex items-center justify-between border-b border-stone-800 px-4 py-2.5 text-xs">
        <span className="font-medium text-stone-200">Babylon.js 3D Viewport Check</span>
        <span className="font-mono text-stone-400">
          {engineStatus === 'ready'
            ? 'WebGL Active'
            : engineStatus === 'error'
              ? 'WebGL Unavailable'
              : 'Initializing...'}
        </span>
      </div>

      {engineStatus === 'error' ? (
        <div className="flex flex-1 items-center justify-center p-6 text-center text-xs text-stone-400">
          WebGL could not initialize in this browser context.
        </div>
      ) : (
        <div className="relative flex-1">
          <canvas ref={canvasRef} className="block h-full w-full outline-none" />
          {contextLost && (
            <div className="absolute inset-0 flex items-center justify-center bg-stone-950/80 text-xs text-amber-400">
              WebGL context paused — waiting for restore
            </div>
          )}
        </div>
      )}
    </div>
  );
}
