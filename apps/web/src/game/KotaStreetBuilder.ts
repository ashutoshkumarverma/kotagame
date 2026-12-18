import {
  Color3,
  Color4,
  DirectionalLight,
  DynamicTexture,
  HemisphericLight,
  Mesh,
  MeshBuilder,
  Scene,
  ShadowGenerator,
  StandardMaterial,
  Vector3,
} from '@babylonjs/core';
import type { GraphicsQuality, InteractableProp } from './types.ts';

export interface KotaStreetBuildResult {
  sunLight: DirectionalLight;
  hemiLight: HemisphericLight;
  shadowGenerator: ShadowGenerator | null;
  interactables: InteractableProp[];
  shadowCasters: Mesh[];
  dispose: () => void;
}

function createSignboardTexture(
  scene: Scene,
  title: string,
  subtitle: string,
  bgColor: string,
  textColor: string,
): DynamicTexture {
  const tex = new DynamicTexture(`signTex_${title}`, { width: 512, height: 160 }, scene, true);
  const ctx = tex.getContext();
  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, 512, 160);
  ctx.strokeStyle = textColor;
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 496, 144);

  ctx.fillStyle = textColor;
  ctx.font = 'bold 40px sans-serif';
  const titleWidth = ctx.measureText(title).width;
  ctx.fillText(title, (512 - titleWidth) / 2, 74);

  ctx.font = '24px sans-serif';
  const subWidth = ctx.measureText(subtitle).width;
  ctx.fillText(subtitle, (512 - subWidth) / 2, 122);
  tex.update();
  return tex;
}

export function applyGraphicsQuality(
  scene: Scene,
  quality: GraphicsQuality,
  shadowGenerator: ShadowGenerator | null,
): void {
  const engine = scene.getEngine();
  if (quality === 'low') {
    engine.setHardwareScalingLevel(1.5);
    scene.fogEnabled = false;
    if (shadowGenerator) {
      shadowGenerator.getShadowMap()!.refreshRate = 0;
    }
  } else if (quality === 'medium') {
    engine.setHardwareScalingLevel(1.0);
    scene.fogEnabled = true;
    scene.fogDensity = 0.008;
    if (shadowGenerator) {
      shadowGenerator.getShadowMap()!.refreshRate = 0;
    }
  } else {
    engine.setHardwareScalingLevel(1.0);
    scene.fogEnabled = true;
    scene.fogDensity = 0.006;
    if (shadowGenerator) {
      shadowGenerator.getShadowMap()!.refreshRate = 1;
    }
  }
}

export function buildKotaStreetEnvironment(
  scene: Scene,
  initialQuality: GraphicsQuality,
): KotaStreetBuildResult {
  scene.collisionsEnabled = true;
  scene.clearColor = new Color4(0.84, 0.78, 0.69, 1);
  scene.fogMode = Scene.FOGMODE_EXP2;
  scene.fogColor = new Color3(0.84, 0.78, 0.69);

  // Lighting
  const hemiLight = new HemisphericLight('streetHemi', new Vector3(0.1, 1, 0.1), scene);
  hemiLight.intensity = 0.68;
  hemiLight.diffuse = new Color3(1, 0.96, 0.9);
  hemiLight.groundColor = new Color3(0.38, 0.34, 0.3);

  const sunLight = new DirectionalLight('streetSun', new Vector3(-0.48, -0.82, -0.32), scene);
  sunLight.position = new Vector3(32, 46, 28);
  sunLight.intensity = 1.15;
  sunLight.diffuse = new Color3(1, 0.93, 0.8);

  const shadowGenerator = new ShadowGenerator(1024, sunLight);
  shadowGenerator.useBlurExponentialShadowMap = true;
  shadowGenerator.blurKernel = 16;

  // Shared materials to minimize draw calls
  const matAsphalt = new StandardMaterial('matAsphalt', scene);
  matAsphalt.diffuseColor = new Color3(0.17, 0.18, 0.2);
  matAsphalt.specularColor = new Color3(0.05, 0.05, 0.05);

  const matSidewalk = new StandardMaterial('matSidewalk', scene);
  matSidewalk.diffuseColor = new Color3(0.72, 0.69, 0.63);
  matSidewalk.specularColor = new Color3(0.05, 0.05, 0.05);

  const matLine = new StandardMaterial('matRoadLine', scene);
  matLine.diffuseColor = new Color3(0.95, 0.75, 0.22);

  const matHostelWall = new StandardMaterial('matHostelWall', scene);
  matHostelWall.diffuseColor = new Color3(0.91, 0.86, 0.77);

  const matHostelTrim = new StandardMaterial('matHostelTrim', scene);
  matHostelTrim.diffuseColor = new Color3(0.84, 0.45, 0.06);

  const matCoachingWall = new StandardMaterial('matCoachingWall', scene);
  matCoachingWall.diffuseColor = new Color3(0.82, 0.84, 0.86);

  const matCoachingGlass = new StandardMaterial('matCoachingGlass', scene);
  matCoachingGlass.diffuseColor = new Color3(0.15, 0.48, 0.68);
  matCoachingGlass.specularColor = new Color3(0.4, 0.5, 0.6);

  const matTin = new StandardMaterial('matTin', scene);
  matTin.diffuseColor = new Color3(0.32, 0.46, 0.52);

  const matWood = new StandardMaterial('matWood', scene);
  matWood.diffuseColor = new Color3(0.48, 0.31, 0.18);

  const matMetal = new StandardMaterial('matMetal', scene);
  matMetal.diffuseColor = new Color3(0.22, 0.24, 0.27);

  const matLampGlow = new StandardMaterial('matLampGlow', scene);
  matLampGlow.diffuseColor = new Color3(1, 0.9, 0.6);
  matLampGlow.emissiveColor = new Color3(0.95, 0.72, 0.25);

  const matTrunk = new StandardMaterial('matTrunk', scene);
  matTrunk.diffuseColor = new Color3(0.38, 0.26, 0.17);

  const matFoliage = new StandardMaterial('matFoliage', scene);
  matFoliage.diffuseColor = new Color3(0.22, 0.49, 0.26);

  const matWallBorder = new StandardMaterial('matWallBorder', scene);
  matWallBorder.diffuseColor = new Color3(0.55, 0.48, 0.4);

  const shadowCasters: Mesh[] = [];
  const interactables: InteractableProp[] = [];
  const staticColliders: Mesh[] = [];

  const registerStatic = (mesh: Mesh, castsShadow = true, collidable = true) => {
    mesh.checkCollisions = collidable;
    mesh.isPickable = collidable;
    mesh.freezeWorldMatrix();
    if (collidable) staticColliders.push(mesh);
    if (castsShadow) {
      shadowGenerator.addShadowCaster(mesh);
      shadowCasters.push(mesh);
    }
    return mesh;
  };

  // 1. Base Street & Ground (88m x 72m Kota street slice)
  const ground = MeshBuilder.CreateBox('kotaGround', { width: 92, height: 0.5, depth: 76 }, scene);
  ground.position = new Vector3(0, -0.25, 0);
  ground.material = matAsphalt;
  ground.receiveShadows = true;
  registerStatic(ground, false, true);

  // Dashed yellow lane markings down the main road (Z = 0)
  for (let x = -38; x <= 38; x += 6) {
    const dash = MeshBuilder.CreateBox(`dash_${x}`, { width: 3, height: 0.04, depth: 0.28 }, scene);
    dash.position = new Vector3(x, 0.01, 0);
    dash.material = matLine;
    registerStatic(dash, false, false);
  }

  // North & South Sidewalks (raised 0.2m concrete platforms)
  const northSidewalk = MeshBuilder.CreateBox(
    'northSidewalk',
    { width: 88, height: 0.2, depth: 24 },
    scene,
  );
  northSidewalk.position = new Vector3(0, 0.1, 18);
  northSidewalk.material = matSidewalk;
  northSidewalk.receiveShadows = true;
  registerStatic(northSidewalk, false, true);

  const southSidewalk = MeshBuilder.CreateBox(
    'southSidewalk',
    { width: 88, height: 0.2, depth: 24 },
    scene,
  );
  southSidewalk.position = new Vector3(0, 0.1, -18);
  southSidewalk.material = matSidewalk;
  southSidewalk.receiveShadows = true;
  registerStatic(southSidewalk, false, true);

  // 2. HOSTEL EXTERIOR — "Sankalp Residency Hostel" (North-West Side)
  const hostelBody = MeshBuilder.CreateBox(
    'hostelBuilding',
    { width: 18, height: 12, depth: 11 },
    scene,
  );
  hostelBody.position = new Vector3(-16, 6.2, 22);
  hostelBody.material = matHostelWall;
  hostelBody.receiveShadows = true;
  registerStatic(hostelBody, true, true);

  const hostelRoof = MeshBuilder.CreateBox(
    'hostelRoof',
    { width: 18.8, height: 0.8, depth: 11.8 },
    scene,
  );
  hostelRoof.position = new Vector3(-16, 12.6, 22);
  hostelRoof.material = matHostelTrim;
  registerStatic(hostelRoof, true, true);

  // Hostel entrance awning
  const hostelAwning = MeshBuilder.CreateBox(
    'hostelAwning',
    { width: 6, height: 0.3, depth: 3 },
    scene,
  );
  hostelAwning.position = new Vector3(-16, 3.6, 15.2);
  hostelAwning.material = matHostelTrim;
  registerStatic(hostelAwning, true, true);

  // Hostel Signboard
  const hostelSign = MeshBuilder.CreatePlane('hostelSign', { width: 7.2, height: 2.1 }, scene);
  hostelSign.position = new Vector3(-16, 5.2, 16.45);
  const hostelSignMat = new StandardMaterial('hostelSignMat', scene);
  hostelSignMat.diffuseTexture = createSignboardTexture(
    scene,
    'SANKALP HOSTEL',
    'Boys & Girls Residency · Mess Open',
    '#78350F',
    '#FDE68A',
  );
  hostelSign.material = hostelSignMat;
  registerStatic(hostelSign, false, false);

  interactables.push({
    id: 'hostel-gate',
    kind: 'info',
    label: 'Read Hostel Notice Board',
    description:
      'Sankalp Residency: Curfew 10:30 PM. Poha & Chai at 7:00 AM. Keep your study notes safe!',
    position: { x: -16, y: 0.2, z: 14.5 },
    radius: 3.0,
  });

  // 3. COACHING CENTRE EXTERIOR — "Apex Kota Coaching Tower" (North-East Side)
  const coachingBody = MeshBuilder.CreateBox(
    'coachingBuilding',
    { width: 20, height: 15, depth: 12 },
    scene,
  );
  coachingBody.position = new Vector3(16, 7.7, 22);
  coachingBody.material = matCoachingWall;
  coachingBody.receiveShadows = true;
  registerStatic(coachingBody, true, true);

  // Glass facade curtain on coaching tower
  const coachingGlass = MeshBuilder.CreateBox(
    'coachingGlass',
    { width: 15, height: 10, depth: 0.3 },
    scene,
  );
  coachingGlass.position = new Vector3(16, 8.2, 15.95);
  coachingGlass.material = matCoachingGlass;
  registerStatic(coachingGlass, false, true);

  const coachingSign = MeshBuilder.CreatePlane('coachingSign', { width: 8.2, height: 2.3 }, scene);
  coachingSign.position = new Vector3(16, 13.8, 15.8);
  const coachingSignMat = new StandardMaterial('coachingSignMat', scene);
  coachingSignMat.diffuseTexture = createSignboardTexture(
    scene,
    'APEX COACHING',
    'Target AIR Batch · Doubt Desk Open',
    '#0C4A6E',
    '#E0F2FE',
  );
  coachingSign.material = coachingSignMat;
  registerStatic(coachingSign, false, false);

  interactables.push({
    id: 'coaching-entrance',
    kind: 'info',
    label: 'Check Coaching Batch Board',
    description:
      'Apex Coaching Centre: Morning Ranker Test at 8:00 AM. Extra DPP sheets stocked inside.',
    position: { x: 16, y: 0.2, z: 14.2 },
    radius: 3.2,
  });

  // 4. CHAI STALL — "Sharma Ji Tapri" (South Sidewalk) [Placeholder Props Labeled]
  const stallCounter = MeshBuilder.CreateBox(
    'chaiCounter_placeholder',
    { width: 4.8, height: 1.05, depth: 1.8 },
    scene,
  );
  stallCounter.position = new Vector3(-6, 0.72, -14.5);
  stallCounter.material = matWood;
  registerStatic(stallCounter, true, true);

  // Four awning poles + corrugated tin roof
  const poleOffsets = [
    [-2.2, -0.8],
    [2.2, -0.8],
    [-2.2, 0.8],
    [2.2, 0.8],
  ];
  poleOffsets.forEach(([px, pz], idx) => {
    const pole = MeshBuilder.CreateCylinder(
      `chaiPole_${idx}`,
      { height: 2.9, diameter: 0.14 },
      scene,
    );
    pole.position = new Vector3(-6 + px, 1.65, -14.5 + pz);
    pole.material = matMetal;
    registerStatic(pole, true, true);
  });

  const chaiRoof = MeshBuilder.CreateBox(
    'chaiRoof_placeholder',
    { width: 5.4, height: 0.18, depth: 3.0 },
    scene,
  );
  chaiRoof.position = new Vector3(-6, 3.15, -14.5);
  chaiRoof.rotation.x = -0.1;
  chaiRoof.material = matTin;
  registerStatic(chaiRoof, true, false);

  // Placeholder Kettle & Kulhad Cups on Chai Counter
  const kettle = MeshBuilder.CreateCylinder(
    'chaiKettle_placeholder',
    { height: 0.42, diameter: 0.36 },
    scene,
  );
  kettle.position = new Vector3(-7.1, 1.46, -14.3);
  kettle.material = matMetal;
  registerStatic(kettle, false, false);

  const chaiSign = MeshBuilder.CreatePlane('chaiSign', { width: 4.6, height: 1.3 }, scene);
  chaiSign.position = new Vector3(-6, 3.85, -13.1);
  chaiSign.rotation.y = Math.PI;
  const chaiSignMat = new StandardMaterial('chaiSignMat', scene);
  chaiSignMat.diffuseTexture = createSignboardTexture(
    scene,
    'SHARMA CHAI TAPRI',
    'Masala Chai · Bun Maska [Placeholder]',
    '#14532D',
    '#FEF08A',
  );
  chaiSign.material = chaiSignMat;
  registerStatic(chaiSign, false, false);

  interactables.push({
    id: 'chai-counter',
    kind: 'info',
    label: 'Talk at Sharma Chai Tapri',
    description:
      'Sharma Ji (Placeholder Prop): "Arre beta, break lo! Chai stalls & Udhari open in Phase 3."',
    isPlaceholderProp: true,
    position: { x: -6, y: 0.2, z: -12.4 },
    radius: 2.8,
  });

  // 5. Sitting Benches (Chai Stall Bench + Hostel Courtyard Bench)
  const benches = [
    {
      id: 'bench-chai',
      label: 'Sit on Chai Stall Bench',
      x: -1.4,
      z: -12.6,
      rotY: Math.PI,
      sitHeading: 0,
    },
    {
      id: 'bench-hostel',
      label: 'Sit on Hostel Courtyard Bench',
      x: -9.5,
      z: 10.6,
      rotY: 0,
      sitHeading: Math.PI,
    },
    {
      id: 'bench-coaching',
      label: 'Sit on Coaching Plaza Bench',
      x: 8.5,
      z: 10.6,
      rotY: 0,
      sitHeading: Math.PI,
    },
  ];

  benches.forEach((b) => {
    const seat = MeshBuilder.CreateBox(
      `${b.id}_seat`,
      { width: 2.4, height: 0.14, depth: 0.72 },
      scene,
    );
    seat.position = new Vector3(b.x, 0.68, b.z);
    seat.material = matWood;
    registerStatic(seat, true, true);

    const legL = MeshBuilder.CreateBox(
      `${b.id}_legL`,
      { width: 0.14, height: 0.48, depth: 0.64 },
      scene,
    );
    legL.position = new Vector3(b.x - 0.95, 0.42, b.z);
    legL.material = matMetal;
    registerStatic(legL, true, false);

    const legR = MeshBuilder.CreateBox(
      `${b.id}_legR`,
      { width: 0.14, height: 0.48, depth: 0.64 },
      scene,
    );
    legR.position = new Vector3(b.x + 0.95, 0.42, b.z);
    legR.material = matMetal;
    registerStatic(legR, true, false);

    interactables.push({
      id: b.id,
      kind: 'sit',
      label: b.label,
      description: 'Resting on bench — press E or move to stand up.',
      isPlaceholderProp: true,
      position: { x: b.x, y: 0.2, z: b.z },
      sitHeading: b.sitHeading,
      radius: 2.4,
    });
  });

  // 6. Streetlights along both sidewalks
  const lampXs = [-30, -10, 10, 30];
  lampXs.forEach((lx) => {
    [-7.2, 7.2].forEach((lz, sideIdx) => {
      const pole = MeshBuilder.CreateCylinder(
        `lampPole_${lx}_${sideIdx}`,
        { height: 5.5, diameter: 0.18 },
        scene,
      );
      pole.position = new Vector3(lx, 2.95, lz);
      pole.material = matMetal;
      registerStatic(pole, true, true);

      const armDir = lz > 0 ? -0.9 : 0.9;
      const head = MeshBuilder.CreateBox(
        `lampHead_${lx}_${sideIdx}`,
        { width: 0.45, height: 0.2, depth: 1.1 },
        scene,
      );
      head.position = new Vector3(lx, 5.65, lz + armDir * 0.6);
      head.material = matLampGlow;
      registerStatic(head, false, false);
    });
  });

  // 7. Street Trees (Placeholder Foliage)
  const treeCoords = [
    [-32, 11],
    [-2, 11],
    [32, 11],
    [-26, -11],
    [12, -11],
    [28, -11],
  ];
  treeCoords.forEach(([tx, tz], idx) => {
    const trunk = MeshBuilder.CreateCylinder(
      `treeTrunk_${idx}`,
      { height: 3.2, diameter: 0.45 },
      scene,
    );
    trunk.position = new Vector3(tx, 1.8, tz);
    trunk.material = matTrunk;
    registerStatic(trunk, true, true);

    const crown = MeshBuilder.CreateSphere(
      `treeCrown_${idx}_placeholder`,
      { diameter: 3.4, segments: 6 },
      scene,
    );
    crown.position = new Vector3(tx, 4.1, tz);
    crown.material = matFoliage;
    registerStatic(crown, true, false);
  });

  // 8. Perimeter Walls keeping player inside the prototype street
  const borders = [
    { x: 0, z: 32, w: 88, d: 1.5 },
    { x: 0, z: -28, w: 88, d: 1.5 },
    { x: -43, z: 2, w: 1.5, d: 62 },
    { x: 43, z: 2, w: 1.5, d: 62 },
  ];
  borders.forEach((b, idx) => {
    const wall = MeshBuilder.CreateBox(
      `streetBorder_${idx}`,
      { width: b.w, height: 2.4, depth: b.d },
      scene,
    );
    wall.position = new Vector3(b.x, 1.2, b.z);
    wall.material = matWallBorder;
    registerStatic(wall, true, true);
  });

  applyGraphicsQuality(scene, initialQuality, shadowGenerator);

  return {
    sunLight,
    hemiLight,
    shadowGenerator,
    interactables,
    shadowCasters,
    dispose: () => {
      shadowGenerator.dispose();
    },
  };
}
