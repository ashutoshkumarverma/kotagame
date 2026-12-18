import {
  Color3,
  Mesh,
  MeshBuilder,
  Ray,
  Scene,
  ShadowGenerator,
  StandardMaterial,
  TransformNode,
  Vector3,
} from '@babylonjs/core';
import type { AnimationState, CharacterCustomization } from './types.ts';

export interface MovementInputState {
  forward: number; // -1..1
  strafe: number; // -1..1
  sprint: boolean;
  jumpRequested: boolean;
}

export class StudentCharacterController {
  public readonly collider: Mesh;
  public readonly rigRoot: TransformNode;
  public animationState: AnimationState = 'idle';
  public isGrounded = true;
  public isSitting = false;

  private readonly scene: Scene;
  private readonly shadowGenerator: ShadowGenerator | null;

  // Articulated rig nodes
  private hips!: TransformNode;
  private torso!: Mesh;
  private head!: Mesh;
  private hairTop!: Mesh;
  private hairBack: Mesh | null = null;
  private leftArmPivot!: TransformNode;
  private rightArmPivot!: TransformNode;
  private leftLegPivot!: TransformNode;
  private rightLegPivot!: TransformNode;
  private backpackBody!: Mesh;

  // Materials updated dynamically when customization changes
  private matSkin!: StandardMaterial;
  private matShirt!: StandardMaterial;
  private matHair!: StandardMaterial;
  private matPack!: StandardMaterial;

  // Physics & animation timers
  private verticalVelocity = 0;
  private walkPhase = 0;
  private idlePhase = 0;
  private landTimer = 0;
  private facingAngle = Math.PI;
  private sitAnchor: { x: number; y: number; z: number; heading: number } | null = null;

  constructor(
    scene: Scene,
    customization: CharacterCustomization,
    shadowGenerator: ShadowGenerator | null,
    spawnPos = new Vector3(0, 0.9, 0),
  ) {
    this.scene = scene;
    this.shadowGenerator = shadowGenerator;

    // Physics collision capsule/ellipsoid proxy
    this.collider = MeshBuilder.CreateBox(
      'studentCollider',
      { width: 0.72, height: 1.76, depth: 0.72 },
      scene,
    );
    this.collider.position = spawnPos.clone();
    this.collider.isVisible = false;
    this.collider.isPickable = false;
    this.collider.checkCollisions = true;
    this.collider.ellipsoid = new Vector3(0.4, 0.88, 0.4);
    this.collider.ellipsoidOffset = Vector3.Zero();

    this.rigRoot = new TransformNode('studentRigRoot', scene);
    this.rigRoot.parent = this.collider;
    this.rigRoot.position = new Vector3(0, -0.88, 0);
    this.rigRoot.rotation.y = this.facingAngle;

    this.initMaterials(customization);
    this.buildCharacterMesh(customization);
  }

  private initMaterials(custom: CharacterCustomization): void {
    this.matSkin = new StandardMaterial('studentSkinMat', this.scene);
    this.matSkin.diffuseColor = Color3.FromHexString(custom.skinColor);

    this.matShirt = new StandardMaterial('studentShirtMat', this.scene);
    this.matShirt.diffuseColor = Color3.FromHexString(custom.shirtColor);

    this.matHair = new StandardMaterial('studentHairMat', this.scene);
    this.matHair.diffuseColor = Color3.FromHexString(custom.hairColor);

    this.matPack = new StandardMaterial('studentPackMat', this.scene);
    this.matPack.diffuseColor = Color3.FromHexString(custom.backpackColor);
  }

  private buildCharacterMesh(custom: CharacterCustomization): void {
    const matPants = new StandardMaterial('studentPantsMat', this.scene);
    matPants.diffuseColor = new Color3(0.14, 0.16, 0.21);

    const matShoes = new StandardMaterial('studentShoesMat', this.scene);
    matShoes.diffuseColor = new Color3(0.1, 0.1, 0.12);

    const matPackTrim = new StandardMaterial('studentPackTrimMat', this.scene);
    matPackTrim.diffuseColor = new Color3(0.88, 0.62, 0.16);

    const isFemale = custom.gender === 'female';
    const shoulderWidth = isFemale ? 0.52 : 0.6;
    const torsoWidth = isFemale ? 0.44 : 0.5;
    const torsoDepth = isFemale ? 0.26 : 0.28;

    this.hips = new TransformNode('avatar_hips', this.scene);
    this.hips.parent = this.rigRoot;
    this.hips.position = new Vector3(0, 0.84, 0);

    // Torso
    this.torso = MeshBuilder.CreateBox(
      'avatar_torso',
      { width: torsoWidth, height: 0.62, depth: torsoDepth },
      this.scene,
    );
    this.torso.parent = this.hips;
    this.torso.position = new Vector3(0, 0.34, 0);
    this.torso.material = this.matShirt;
    this.addShadow(this.torso);

    // Head
    this.head = MeshBuilder.CreateSphere(
      'avatar_head',
      { diameter: 0.36, segments: 10 },
      this.scene,
    );
    this.head.parent = this.torso;
    this.head.position = new Vector3(0, 0.52, 0);
    this.head.material = this.matSkin;
    this.addShadow(this.head);

    // Hair Cap
    this.hairTop = MeshBuilder.CreateBox(
      'avatar_hairTop',
      { width: 0.38, height: 0.15, depth: 0.38 },
      this.scene,
    );
    this.hairTop.parent = this.head;
    this.hairTop.position = new Vector3(0, 0.12, -0.02);
    this.hairTop.material = this.matHair;

    if (isFemale) {
      this.hairBack = MeshBuilder.CreateBox(
        'avatar_hairBack',
        { width: 0.32, height: 0.36, depth: 0.14 },
        this.scene,
      );
      this.hairBack.parent = this.head;
      this.hairBack.position = new Vector3(0, -0.06, -0.18);
      this.hairBack.material = this.matHair;
    }

    // Student Backpack (multi-part)
    this.backpackBody = MeshBuilder.CreateBox(
      'avatar_backpack',
      { width: 0.38, height: 0.48, depth: 0.2 },
      this.scene,
    );
    this.backpackBody.parent = this.torso;
    this.backpackBody.position = new Vector3(0, 0.02, -(torsoDepth / 2 + 0.1));
    this.backpackBody.material = this.matPack;
    this.addShadow(this.backpackBody);

    const packPocket = MeshBuilder.CreateBox(
      'avatar_packPocket',
      { width: 0.3, height: 0.2, depth: 0.06 },
      this.scene,
    );
    packPocket.parent = this.backpackBody;
    packPocket.position = new Vector3(0, -0.08, -0.11);
    packPocket.material = matPackTrim;

    // Arms
    this.leftArmPivot = new TransformNode('avatar_leftArmPivot', this.scene);
    this.leftArmPivot.parent = this.torso;
    this.leftArmPivot.position = new Vector3(-shoulderWidth / 2, 0.24, 0);

    const leftArm = MeshBuilder.CreateBox(
      'avatar_leftArm',
      { width: 0.14, height: 0.52, depth: 0.14 },
      this.scene,
    );
    leftArm.parent = this.leftArmPivot;
    leftArm.position = new Vector3(0, -0.22, 0);
    leftArm.material = this.matShirt;
    this.addShadow(leftArm);

    const leftHand = MeshBuilder.CreateBox(
      'avatar_leftHand',
      { width: 0.12, height: 0.12, depth: 0.12 },
      this.scene,
    );
    leftHand.parent = leftArm;
    leftHand.position = new Vector3(0, -0.3, 0);
    leftHand.material = this.matSkin;

    this.rightArmPivot = new TransformNode('avatar_rightArmPivot', this.scene);
    this.rightArmPivot.parent = this.torso;
    this.rightArmPivot.position = new Vector3(shoulderWidth / 2, 0.24, 0);

    const rightArm = MeshBuilder.CreateBox(
      'avatar_rightArm',
      { width: 0.14, height: 0.52, depth: 0.14 },
      this.scene,
    );
    rightArm.parent = this.rightArmPivot;
    rightArm.position = new Vector3(0, -0.22, 0);
    rightArm.material = this.matShirt;
    this.addShadow(rightArm);

    const rightHand = MeshBuilder.CreateBox(
      'avatar_rightHand',
      { width: 0.12, height: 0.12, depth: 0.12 },
      this.scene,
    );
    rightHand.parent = rightArm;
    rightHand.position = new Vector3(0, -0.3, 0);
    rightHand.material = this.matSkin;

    // Legs
    this.leftLegPivot = new TransformNode('avatar_leftLegPivot', this.scene);
    this.leftLegPivot.parent = this.hips;
    this.leftLegPivot.position = new Vector3(-0.13, 0, 0);

    const leftLeg = MeshBuilder.CreateBox(
      'avatar_leftLeg',
      { width: 0.18, height: 0.72, depth: 0.19 },
      this.scene,
    );
    leftLeg.parent = this.leftLegPivot;
    leftLeg.position = new Vector3(0, -0.36, 0);
    leftLeg.material = matPants;
    this.addShadow(leftLeg);

    const leftShoe = MeshBuilder.CreateBox(
      'avatar_leftShoe',
      { width: 0.19, height: 0.12, depth: 0.26 },
      this.scene,
    );
    leftShoe.parent = leftLeg;
    leftShoe.position = new Vector3(0, -0.4, 0.03);
    leftShoe.material = matShoes;

    this.rightLegPivot = new TransformNode('avatar_rightLegPivot', this.scene);
    this.rightLegPivot.parent = this.hips;
    this.rightLegPivot.position = new Vector3(0.13, 0, 0);

    const rightLeg = MeshBuilder.CreateBox(
      'avatar_rightLeg',
      { width: 0.18, height: 0.72, depth: 0.19 },
      this.scene,
    );
    rightLeg.parent = this.rightLegPivot;
    rightLeg.position = new Vector3(0, -0.36, 0);
    rightLeg.material = matPants;
    this.addShadow(rightLeg);

    const rightShoe = MeshBuilder.CreateBox(
      'avatar_rightShoe',
      { width: 0.19, height: 0.12, depth: 0.26 },
      this.scene,
    );
    rightShoe.parent = rightLeg;
    rightShoe.position = new Vector3(0, -0.4, 0.03);
    rightShoe.material = matShoes;
  }

  private addShadow(mesh: Mesh): void {
    mesh.isPickable = false;
    mesh.checkCollisions = false;
    if (this.shadowGenerator) {
      this.shadowGenerator.addShadowCaster(mesh);
    }
  }

  public applyCustomization(custom: CharacterCustomization): void {
    this.matSkin.diffuseColor = Color3.FromHexString(custom.skinColor);
    this.matShirt.diffuseColor = Color3.FromHexString(custom.shirtColor);
    this.matHair.diffuseColor = Color3.FromHexString(custom.hairColor);
    this.matPack.diffuseColor = Color3.FromHexString(custom.backpackColor);

    const wantsFemale = custom.gender === 'female';
    if (wantsFemale && !this.hairBack) {
      this.hairBack = MeshBuilder.CreateBox(
        'avatar_hairBack',
        { width: 0.32, height: 0.36, depth: 0.14 },
        this.scene,
      );
      this.hairBack.parent = this.head;
      this.hairBack.position = new Vector3(0, -0.06, -0.18);
      this.hairBack.material = this.matHair;
    } else if (!wantsFemale && this.hairBack) {
      this.hairBack.dispose();
      this.hairBack = null;
    }
  }

  public toggleSit(anchor: { x: number; y: number; z: number; heading: number }): void {
    if (this.isSitting) {
      this.standUp();
      return;
    }
    this.isSitting = true;
    this.sitAnchor = anchor;
    this.collider.position.set(anchor.x, anchor.y + 0.88, anchor.z);
    this.facingAngle = anchor.heading;
    this.rigRoot.rotation.y = this.facingAngle;
    this.verticalVelocity = 0;
  }

  public standUp(): void {
    if (!this.isSitting) return;
    this.isSitting = false;
    if (this.sitAnchor) {
      // Step slightly forward off the bench so player doesn't intersect bench collider
      const forwardX = Math.sin(this.sitAnchor.heading) * 0.9;
      const forwardZ = Math.cos(this.sitAnchor.heading) * 0.9;
      this.collider.position.set(
        this.sitAnchor.x + forwardX,
        this.sitAnchor.y + 0.9,
        this.sitAnchor.z + forwardZ,
      );
    }
    this.sitAnchor = null;
  }

  public update(
    dt: number,
    input: MovementInputState,
    cameraForward: Vector3,
    cameraRight: Vector3,
  ): void {
    const moveMag = Math.hypot(input.forward, input.strafe);

    // Stand up automatically if player moves or jumps while sitting
    if (this.isSitting && (moveMag > 0.15 || input.jumpRequested)) {
      this.standUp();
    }

    if (this.isSitting) {
      this.animationState = 'sit';
      this.animateCharacter(dt);
      return;
    }

    // Horizontal movement vector relative to camera
    let moveVec = new Vector3(
      cameraForward.x * input.forward + cameraRight.x * input.strafe,
      0,
      cameraForward.z * input.forward + cameraRight.z * input.strafe,
    );
    const len = moveVec.length();
    if (len > 0.001) {
      moveVec = moveVec.scale(1 / len);
      const targetAngle = Math.atan2(moveVec.x, moveVec.z);
      let diff = targetAngle - this.facingAngle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.facingAngle += diff * Math.min(1, dt * 12);
      this.rigRoot.rotation.y = this.facingAngle;
    }

    const isMoving = len > 0.05;
    const isRunning = isMoving && input.sprint;
    const speed = isRunning ? 9.6 : 5.2;
    const horizontalDisplacement = isMoving
      ? moveVec.scale(speed * Math.min(1, len) * dt)
      : Vector3.Zero();

    // Jump & Gravity
    const wasGrounded = this.isGrounded;
    if (input.jumpRequested && this.isGrounded) {
      this.verticalVelocity = 8.4;
      this.isGrounded = false;
    }

    this.verticalVelocity -= 21.5 * dt;
    const displacement = new Vector3(
      horizontalDisplacement.x,
      this.verticalVelocity * dt,
      horizontalDisplacement.z,
    );

    this.collider.moveWithCollisions(displacement);

    // Ground probe raycast directly underneath collider center
    const groundRay = new Ray(
      new Vector3(this.collider.position.x, this.collider.position.y, this.collider.position.z),
      new Vector3(0, -1, 0),
      0.98,
    );
    const hit = this.scene.pickWithRay(
      groundRay,
      (mesh) => mesh !== this.collider && mesh.checkCollisions && !mesh.name.startsWith('avatar_'),
    );

    if (hit?.hit && this.verticalVelocity <= 0) {
      this.isGrounded = true;
      this.verticalVelocity = 0;
      const desiredCenterY = hit.pickedPoint!.y + 0.88;
      if (Math.abs(this.collider.position.y - desiredCenterY) < 0.25) {
        this.collider.position.y = desiredCenterY;
      }
    } else {
      this.isGrounded = false;
    }

    if (!wasGrounded && this.isGrounded) {
      this.landTimer = 0.22;
    }
    if (this.landTimer > 0) {
      this.landTimer = Math.max(0, this.landTimer - dt);
    }

    if (!this.isGrounded) {
      this.animationState = 'jump';
    } else if (this.landTimer > 0) {
      this.animationState = 'land';
    } else if (isRunning) {
      this.animationState = 'run';
    } else if (isMoving) {
      this.animationState = 'walk';
    } else {
      this.animationState = 'idle';
    }

    this.animateCharacter(dt);
  }

  private animateCharacter(dt: number): void {
    const blend = Math.min(1, dt * 14);
    const lerp = (a: number, b: number) => a + (b - a) * blend;

    if (this.animationState === 'idle') {
      this.idlePhase += dt * 2.2;
      this.hips.position.y = lerp(this.hips.position.y, 0.84 + Math.sin(this.idlePhase) * 0.015);
      this.torso.rotation.x = lerp(this.torso.rotation.x, 0);
      this.leftLegPivot.rotation.x = lerp(this.leftLegPivot.rotation.x, 0);
      this.rightLegPivot.rotation.x = lerp(this.rightLegPivot.rotation.x, 0);
      this.leftArmPivot.rotation.x = lerp(
        this.leftArmPivot.rotation.x,
        Math.sin(this.idlePhase) * 0.04,
      );
      this.rightArmPivot.rotation.x = lerp(
        this.rightArmPivot.rotation.x,
        -Math.sin(this.idlePhase) * 0.04,
      );
      this.leftArmPivot.rotation.z = lerp(this.leftArmPivot.rotation.z, 0.06);
      this.rightArmPivot.rotation.z = lerp(this.rightArmPivot.rotation.z, -0.06);
    } else if (this.animationState === 'walk' || this.animationState === 'run') {
      const isRun = this.animationState === 'run';
      this.walkPhase += dt * (isRun ? 13.5 : 8.5);
      const legAmp = isRun ? 0.85 : 0.52;
      const armAmp = isRun ? 0.92 : 0.45;
      const bob = Math.abs(Math.sin(this.walkPhase)) * (isRun ? 0.075 : 0.035);

      this.hips.position.y = lerp(this.hips.position.y, 0.84 + bob);
      this.torso.rotation.x = lerp(this.torso.rotation.x, isRun ? 0.18 : 0.05);
      this.leftLegPivot.rotation.x = lerp(
        this.leftLegPivot.rotation.x,
        Math.sin(this.walkPhase) * legAmp,
      );
      this.rightLegPivot.rotation.x = lerp(
        this.rightLegPivot.rotation.x,
        -Math.sin(this.walkPhase) * legAmp,
      );
      this.leftArmPivot.rotation.x = lerp(
        this.leftArmPivot.rotation.x,
        -Math.sin(this.walkPhase) * armAmp,
      );
      this.rightArmPivot.rotation.x = lerp(
        this.rightArmPivot.rotation.x,
        Math.sin(this.walkPhase) * armAmp,
      );
      this.leftArmPivot.rotation.z = lerp(this.leftArmPivot.rotation.z, 0.1);
      this.rightArmPivot.rotation.z = lerp(this.rightArmPivot.rotation.z, -0.1);
    } else if (this.animationState === 'jump') {
      this.hips.position.y = lerp(this.hips.position.y, 0.9);
      this.torso.rotation.x = lerp(this.torso.rotation.x, -0.06);
      this.leftLegPivot.rotation.x = lerp(this.leftLegPivot.rotation.x, -0.42);
      this.rightLegPivot.rotation.x = lerp(this.rightLegPivot.rotation.x, 0.34);
      this.leftArmPivot.rotation.x = lerp(this.leftArmPivot.rotation.x, -0.7);
      this.rightArmPivot.rotation.x = lerp(this.rightArmPivot.rotation.x, -0.7);
      this.leftArmPivot.rotation.z = lerp(this.leftArmPivot.rotation.z, 0.35);
      this.rightArmPivot.rotation.z = lerp(this.rightArmPivot.rotation.z, -0.35);
    } else if (this.animationState === 'land') {
      this.hips.position.y = lerp(this.hips.position.y, 0.7);
      this.torso.rotation.x = lerp(this.torso.rotation.x, 0.18);
      this.leftLegPivot.rotation.x = lerp(this.leftLegPivot.rotation.x, -0.36);
      this.rightLegPivot.rotation.x = lerp(this.rightLegPivot.rotation.x, -0.36);
      this.leftArmPivot.rotation.x = lerp(this.leftArmPivot.rotation.x, 0.28);
      this.rightArmPivot.rotation.x = lerp(this.rightArmPivot.rotation.x, 0.28);
      this.leftArmPivot.rotation.z = lerp(this.leftArmPivot.rotation.z, 0.32);
      this.rightArmPivot.rotation.z = lerp(this.rightArmPivot.rotation.z, -0.32);
    } else if (this.animationState === 'sit') {
      this.hips.position.y = lerp(this.hips.position.y, 0.48);
      this.torso.rotation.x = lerp(this.torso.rotation.x, -0.05);
      this.leftLegPivot.rotation.x = lerp(this.leftLegPivot.rotation.x, -1.45);
      this.rightLegPivot.rotation.x = lerp(this.rightLegPivot.rotation.x, -1.45);
      this.leftArmPivot.rotation.x = lerp(this.leftArmPivot.rotation.x, -0.35);
      this.rightArmPivot.rotation.x = lerp(this.rightArmPivot.rotation.x, -0.35);
      this.leftArmPivot.rotation.z = lerp(this.leftArmPivot.rotation.z, 0.08);
      this.rightArmPivot.rotation.z = lerp(this.rightArmPivot.rotation.z, -0.08);
    }
  }

  public getFootPosition(): Vector3 {
    return new Vector3(
      this.collider.position.x,
      this.collider.position.y - 0.88,
      this.collider.position.z,
    );
  }

  public dispose(): void {
    this.collider.dispose();
  }
}
