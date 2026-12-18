import {
  Color3,
  DynamicTexture,
  Mesh,
  MeshBuilder,
  Scene,
  StandardMaterial,
  TransformNode,
  Vector3,
} from '@babylonjs/core';
import type { AnimationState } from './types.ts';

export interface RemotePlayerSnapshot {
  sessionId: string;
  name: string;
  gender: 'male' | 'female';
  skinColor: string;
  shirtColor: string;
  hairColor: string;
  backpackColor: string;
  x: number;
  y: number;
  z: number;
  rotY: number;
  animState: AnimationState;
  interactionState: string;
  rank: number;
  alive: boolean;
  connected: boolean;
}

export class RemoteStudentRig {
  public readonly sessionId: string;
  public readonly root: TransformNode;

  private hips!: TransformNode;
  private torso!: Mesh;
  private head!: Mesh;
  private leftArmPivot!: TransformNode;
  private rightArmPivot!: TransformNode;
  private leftLegPivot!: TransformNode;
  private rightLegPivot!: TransformNode;
  private nameplate!: Mesh;
  private nameplateTex!: DynamicTexture;

  private targetPos = new Vector3(0, 0, 0);
  private targetRotY = Math.PI;
  private currentAnim: AnimationState = 'idle';
  private interactionState = 'none';
  private walkPhase = 0;
  private idlePhase = Math.random() * Math.PI * 2;
  private lastRank = -1;
  private lastConnected = true;
  private lastName = '';

  private readonly materials: StandardMaterial[] = [];

  constructor(scene: Scene, initial: RemotePlayerSnapshot) {
    this.sessionId = initial.sessionId;
    this.root = new TransformNode(`remotePlayer_${initial.sessionId}`, scene);
    this.root.position.set(initial.x, initial.y, initial.z);
    this.root.rotation.y = initial.rotY;
    this.targetPos.set(initial.x, initial.y, initial.z);
    this.targetRotY = initial.rotY;

    this.buildMesh(scene, initial);
    this.updateSnapshot(initial);
  }

  private buildMesh(scene: Scene, snap: RemotePlayerSnapshot): void {
    const matSkin = new StandardMaterial(`rSkin_${snap.sessionId}`, scene);
    matSkin.diffuseColor = Color3.FromHexString(snap.skinColor);
    const matShirt = new StandardMaterial(`rShirt_${snap.sessionId}`, scene);
    matShirt.diffuseColor = Color3.FromHexString(snap.shirtColor);
    const matHair = new StandardMaterial(`rHair_${snap.sessionId}`, scene);
    matHair.diffuseColor = Color3.FromHexString(snap.hairColor);
    const matPack = new StandardMaterial(`rPack_${snap.sessionId}`, scene);
    matPack.diffuseColor = Color3.FromHexString(snap.backpackColor);
    const matPants = new StandardMaterial(`rPants_${snap.sessionId}`, scene);
    matPants.diffuseColor = new Color3(0.14, 0.16, 0.21);

    this.materials.push(matSkin, matShirt, matHair, matPack, matPants);

    const isFemale = snap.gender === 'female';
    const shoulderWidth = isFemale ? 0.52 : 0.6;
    const torsoWidth = isFemale ? 0.44 : 0.5;
    const torsoDepth = isFemale ? 0.26 : 0.28;

    this.hips = new TransformNode(`rHips_${snap.sessionId}`, scene);
    this.hips.parent = this.root;
    this.hips.position = new Vector3(0, 0.84, 0);

    this.torso = MeshBuilder.CreateBox(
      `rTorso_${snap.sessionId}`,
      { width: torsoWidth, height: 0.62, depth: torsoDepth },
      scene,
    );
    this.torso.parent = this.hips;
    this.torso.position = new Vector3(0, 0.34, 0);
    this.torso.material = matShirt;
    this.torso.isPickable = false;

    this.head = MeshBuilder.CreateSphere(
      `rHead_${snap.sessionId}`,
      { diameter: 0.36, segments: 6 },
      scene,
    );
    this.head.parent = this.torso;
    this.head.position = new Vector3(0, 0.52, 0);
    this.head.material = matSkin;
    this.head.isPickable = false;

    const hairTop = MeshBuilder.CreateBox(
      `rHairTop_${snap.sessionId}`,
      { width: 0.38, height: 0.15, depth: 0.38 },
      scene,
    );
    hairTop.parent = this.head;
    hairTop.position = new Vector3(0, 0.12, -0.02);
    hairTop.material = matHair;
    hairTop.isPickable = false;

    if (isFemale) {
      const hairBack = MeshBuilder.CreateBox(
        `rHairBack_${snap.sessionId}`,
        { width: 0.32, height: 0.34, depth: 0.14 },
        scene,
      );
      hairBack.parent = this.head;
      hairBack.position = new Vector3(0, -0.06, -0.18);
      hairBack.material = matHair;
      hairBack.isPickable = false;
    }

    const backpack = MeshBuilder.CreateBox(
      `rPack_${snap.sessionId}`,
      { width: 0.38, height: 0.48, depth: 0.2 },
      scene,
    );
    backpack.parent = this.torso;
    backpack.position = new Vector3(0, 0.02, -(torsoDepth / 2 + 0.1));
    backpack.material = matPack;
    backpack.isPickable = false;

    this.leftArmPivot = new TransformNode(`rLArmP_${snap.sessionId}`, scene);
    this.leftArmPivot.parent = this.torso;
    this.leftArmPivot.position = new Vector3(-shoulderWidth / 2, 0.24, 0);

    const leftArm = MeshBuilder.CreateBox(
      `rLArm_${snap.sessionId}`,
      { width: 0.14, height: 0.52, depth: 0.14 },
      scene,
    );
    leftArm.parent = this.leftArmPivot;
    leftArm.position = new Vector3(0, -0.22, 0);
    leftArm.material = matShirt;
    leftArm.isPickable = false;

    this.rightArmPivot = new TransformNode(`rRArmP_${snap.sessionId}`, scene);
    this.rightArmPivot.parent = this.torso;
    this.rightArmPivot.position = new Vector3(shoulderWidth / 2, 0.24, 0);

    const rightArm = MeshBuilder.CreateBox(
      `rRArm_${snap.sessionId}`,
      { width: 0.14, height: 0.52, depth: 0.14 },
      scene,
    );
    rightArm.parent = this.rightArmPivot;
    rightArm.position = new Vector3(0, -0.22, 0);
    rightArm.material = matShirt;
    rightArm.isPickable = false;

    this.leftLegPivot = new TransformNode(`rLLegP_${snap.sessionId}`, scene);
    this.leftLegPivot.parent = this.hips;
    this.leftLegPivot.position = new Vector3(-0.13, 0, 0);

    const leftLeg = MeshBuilder.CreateBox(
      `rLLeg_${snap.sessionId}`,
      { width: 0.18, height: 0.72, depth: 0.19 },
      scene,
    );
    leftLeg.parent = this.leftLegPivot;
    leftLeg.position = new Vector3(0, -0.36, 0);
    leftLeg.material = matPants;
    leftLeg.isPickable = false;

    this.rightLegPivot = new TransformNode(`rRLegP_${snap.sessionId}`, scene);
    this.rightLegPivot.parent = this.hips;
    this.rightLegPivot.position = new Vector3(0.13, 0, 0);

    const rightLeg = MeshBuilder.CreateBox(
      `rRLeg_${snap.sessionId}`,
      { width: 0.18, height: 0.72, depth: 0.19 },
      scene,
    );
    rightLeg.parent = this.rightLegPivot;
    rightLeg.position = new Vector3(0, -0.36, 0);
    rightLeg.material = matPants;
    rightLeg.isPickable = false;

    // Overhead billboard nameplate
    this.nameplate = MeshBuilder.CreatePlane(
      `rNameplate_${snap.sessionId}`,
      { width: 2.1, height: 0.52 },
      scene,
    );
    this.nameplate.parent = this.root;
    this.nameplate.position = new Vector3(0, 2.25, 0);
    this.nameplate.billboardMode = Mesh.BILLBOARDMODE_ALL;
    this.nameplate.isPickable = false;

    this.nameplateTex = new DynamicTexture(
      `rNameTex_${snap.sessionId}`,
      { width: 256, height: 64 },
      scene,
      false,
    );
    this.nameplateTex.hasAlpha = true;
    const plateMat = new StandardMaterial(`rNameMat_${snap.sessionId}`, scene);
    plateMat.diffuseTexture = this.nameplateTex;
    plateMat.emissiveColor = new Color3(1, 1, 1);
    plateMat.disableLighting = true;
    plateMat.backFaceCulling = false;
    this.nameplate.material = plateMat;
    this.materials.push(plateMat);
  }

  public updateSnapshot(snap: RemotePlayerSnapshot): void {
    this.targetPos.set(snap.x, snap.y, snap.z);
    this.targetRotY = snap.rotY;
    this.currentAnim = snap.animState;
    this.interactionState = snap.interactionState;

    const visible = snap.alive;
    this.root.setEnabled(visible);

    if (
      snap.rank !== this.lastRank ||
      snap.connected !== this.lastConnected ||
      snap.name !== this.lastName
    ) {
      this.lastRank = snap.rank;
      this.lastConnected = snap.connected;
      this.lastName = snap.name;
      this.redrawNameplate(snap.name, snap.rank, snap.connected);
    }
  }

  private redrawNameplate(name: string, rank: number, connected: boolean): void {
    const ctx = this.nameplateTex.getContext();
    ctx.clearRect(0, 0, 256, 64);
    ctx.fillStyle = connected ? 'rgba(12, 10, 9, 0.78)' : 'rgba(127, 29, 29, 0.85)';
    ctx.fillRect(4, 8, 248, 48);
    ctx.strokeStyle = rank === 1 ? '#F59E0B' : 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 3;
    ctx.strokeRect(4, 8, 248, 48);

    const label = connected ? `AIR ${rank} · ${name}` : `${name} (Reconnecting)`;
    ctx.fillStyle = rank === 1 ? '#FDE68A' : '#F5F5F4';
    ctx.font = 'bold 20px sans-serif';
    const textW = ctx.measureText(label).width;
    ctx.fillText(label, Math.max(10, (256 - textW) / 2), 40);
    this.nameplateTex.update();
  }

  public update(dt: number): void {
    // Smooth interpolation toward latest server position/heading
    const distSq = Vector3.DistanceSquared(this.root.position, this.targetPos);
    if (distSq > 64) {
      this.root.position.copyFrom(this.targetPos);
    } else {
      const alpha = 1 - Math.exp(-15 * dt);
      Vector3.LerpToRef(this.root.position, this.targetPos, alpha, this.root.position);
    }

    let angleDiff = this.targetRotY - this.root.rotation.y;
    while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
    while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;
    this.root.rotation.y += angleDiff * Math.min(1, dt * 14);

    // Procedural animation matching server state
    const blend = Math.min(1, dt * 14);
    const lerp = (a: number, b: number) => a + (b - a) * blend;

    if (this.interactionState === 'wave') {
      this.idlePhase += dt * 7;
      this.rightArmPivot.rotation.z = lerp(
        this.rightArmPivot.rotation.z,
        -2.2 + Math.sin(this.idlePhase) * 0.35,
      );
      this.leftArmPivot.rotation.z = lerp(this.leftArmPivot.rotation.z, 0.1);
      this.leftLegPivot.rotation.x = lerp(this.leftLegPivot.rotation.x, 0);
      this.rightLegPivot.rotation.x = lerp(this.rightLegPivot.rotation.x, 0);
      return;
    }

    if (this.interactionState === 'dance') {
      this.idlePhase += dt * 8;
      this.hips.position.y = lerp(
        this.hips.position.y,
        0.84 + Math.abs(Math.sin(this.idlePhase)) * 0.1,
      );
      this.leftArmPivot.rotation.z = lerp(
        this.leftArmPivot.rotation.z,
        0.8 + Math.sin(this.idlePhase) * 0.6,
      );
      this.rightArmPivot.rotation.z = lerp(
        this.rightArmPivot.rotation.z,
        -0.8 - Math.sin(this.idlePhase) * 0.6,
      );
      this.leftLegPivot.rotation.x = lerp(
        this.leftLegPivot.rotation.x,
        Math.sin(this.idlePhase) * 0.35,
      );
      this.rightLegPivot.rotation.x = lerp(
        this.rightLegPivot.rotation.x,
        -Math.sin(this.idlePhase) * 0.35,
      );
      return;
    }

    if (this.currentAnim === 'walk' || this.currentAnim === 'run') {
      const isRun = this.currentAnim === 'run';
      this.walkPhase += dt * (isRun ? 13.5 : 8.5);
      const legAmp = isRun ? 0.85 : 0.52;
      const armAmp = isRun ? 0.92 : 0.45;
      this.hips.position.y = lerp(
        this.hips.position.y,
        0.84 + Math.abs(Math.sin(this.walkPhase)) * (isRun ? 0.075 : 0.035),
      );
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
    } else if (this.currentAnim === 'jump') {
      this.hips.position.y = lerp(this.hips.position.y, 0.9);
      this.leftLegPivot.rotation.x = lerp(this.leftLegPivot.rotation.x, -0.42);
      this.rightLegPivot.rotation.x = lerp(this.rightLegPivot.rotation.x, 0.34);
      this.leftArmPivot.rotation.x = lerp(this.leftArmPivot.rotation.x, -0.7);
      this.rightArmPivot.rotation.x = lerp(this.rightArmPivot.rotation.x, -0.7);
    } else if (this.currentAnim === 'sit') {
      this.hips.position.y = lerp(this.hips.position.y, 0.48);
      this.torso.rotation.x = lerp(this.torso.rotation.x, -0.05);
      this.leftLegPivot.rotation.x = lerp(this.leftLegPivot.rotation.x, -1.45);
      this.rightLegPivot.rotation.x = lerp(this.rightLegPivot.rotation.x, -1.45);
      this.leftArmPivot.rotation.x = lerp(this.leftArmPivot.rotation.x, -0.35);
      this.rightArmPivot.rotation.x = lerp(this.rightArmPivot.rotation.x, -0.35);
    } else {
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
    }
  }

  public dispose(): void {
    this.nameplateTex.dispose();
    this.root.dispose(false, true);
    this.materials.forEach((m) => m.dispose());
  }
}
