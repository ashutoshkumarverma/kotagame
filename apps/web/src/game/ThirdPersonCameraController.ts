import { ArcRotateCamera, Mesh, Ray, Scene, Vector3 } from '@babylonjs/core';

export class ThirdPersonCameraController {
  public readonly camera: ArcRotateCamera;
  private readonly scene: Scene;
  private readonly ignoreMesh: Mesh;
  private desiredRadius = 8.5;

  constructor(scene: Scene, canvas: HTMLCanvasElement, ignoreMesh: Mesh) {
    this.scene = scene;
    this.ignoreMesh = ignoreMesh;

    this.camera = new ArcRotateCamera(
      'thirdPersonCam',
      -Math.PI / 2,
      1.18,
      this.desiredRadius,
      new Vector3(0, 1.5, 0),
      scene,
    );
    this.camera.attachControl(canvas, true);
    this.camera.lowerRadiusLimit = 2.0;
    this.camera.upperRadiusLimit = 15.0;
    this.camera.lowerBetaLimit = 0.42;
    this.camera.upperBetaLimit = 1.48;
    this.camera.panningSensibility = 0;
    this.camera.wheelDeltaPercentage = 0.025;
    this.camera.inertia = 0.72;

    // Track user zoom preferences while preserving anti-clipping clamping
    canvas.addEventListener(
      'wheel',
      (e) => {
        this.desiredRadius = Math.max(
          4.2,
          Math.min(14.5, this.desiredRadius + Math.sign(e.deltaY) * 0.7),
        );
      },
      { passive: true },
    );
  }

  public rotateBySwipe(deltaX: number, deltaY: number): void {
    this.camera.alpha -= deltaX * 0.0065;
    this.camera.beta = Math.max(
      this.camera.lowerBetaLimit ?? 0.42,
      Math.min(this.camera.upperBetaLimit ?? 1.48, this.camera.beta - deltaY * 0.0055),
    );
  }

  public update(dt: number, characterCenter: Vector3): void {
    const desiredTarget = new Vector3(
      characterCenter.x,
      characterCenter.y + 0.62,
      characterCenter.z,
    );
    const lerpFactor = 1 - Math.exp(-12 * dt);
    this.camera.target = Vector3.Lerp(this.camera.target, desiredTarget, lerpFactor);

    // Raycast from target toward camera direction to prevent clipping through buildings
    const target = this.camera.target;
    const camDir = this.camera.position.subtract(target);
    const currentDist = camDir.length();
    if (currentDist > 0.01) {
      const unitDir = camDir.scale(1 / currentDist);
      const ray = new Ray(target, unitDir, this.desiredRadius);
      const hit = this.scene.pickWithRay(
        ray,
        (mesh) =>
          mesh !== this.ignoreMesh &&
          mesh.checkCollisions &&
          mesh.isPickable &&
          !mesh.name.startsWith('avatar_'),
      );

      const safeRadius =
        hit?.hit && hit.distance < this.desiredRadius
          ? Math.max(2.0, hit.distance - 0.45)
          : this.desiredRadius;

      const radiusLerp = 1 - Math.exp(-18 * dt);
      this.camera.radius = this.camera.radius + (safeRadius - this.camera.radius) * radiusLerp;
    }
  }

  public getHorizontalBasis(): { forward: Vector3; right: Vector3 } {
    const forward = this.camera.getForwardRay(1).direction;
    forward.y = 0;
    if (forward.lengthSquared() > 0.0001) {
      forward.normalize();
    } else {
      forward.set(0, 0, 1);
    }
    const right = new Vector3(forward.z, 0, -forward.x);
    return { forward, right };
  }
}
