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
  TransformNode,
  Vector3,
  Vector4,
} from '@babylonjs/core';
import {
  HOSTEL_BUILDING_BOXES,
  HOSTEL_SPAWNS,
  KOTA_BUILDINGS,
  KOTA_DISTRICTS,
  KOTA_INTERSECTIONS,
  KOTA_LANDMARKS,
  KOTA_ROADS,
  KOTA_ROAD_SIGNS,
  NOTE_RARITIES,
  WORLD_BENCHES,
  WORLD_HALF_EXTENT,
  type BuildingKind,
  type DistrictId,
  type NoteRarity,
} from '@kota/game-config';
import { applyGraphicsQuality } from './KotaStreetBuilder.ts';
import type { GraphicsQuality } from './types.ts';

export interface NoteVisualHandle {
  id: string;
  rarity: NoteRarity;
  title: string;
  points: number;
  x: number;
  y: number;
  z: number;
  phaseOffset: number;
  root: TransformNode;
  halo?: Mesh;
  crest?: Mesh;
  dispose: () => void;
}

export interface KotaOpenWorldHandle {
  shadowGenerator: ShadowGenerator;
  upsertNote: (note: {
    id: string;
    rarity: NoteRarity;
    title: string;
    points: number;
    x: number;
    y: number;
    z: number;
  }) => void;
  removeNote: (id: string) => void;
  playNoteCollectEffect: (x: number, y: number, z: number, rarity: NoteRarity) => void;
  syncNoteSet: (
    notes: Map<
      string,
      {
        id: string;
        rarity: NoteRarity;
        title: string;
        points: number;
        x: number;
        y: number;
        z: number;
      }
    >,
  ) => void;
  setWaypoint: (target: { x: number; z: number } | null) => void;
  updateFrame: (playerPos: Vector3, elapsedSec: number) => void;
  animateNotes: (elapsedSec: number) => void;
  dispose: () => void;
}

function createFacadeAtlasTexture(scene: Scene): DynamicTexture {
  const tex = new DynamicTexture('kotaFacadeAtlas', { width: 1024, height: 1024 }, scene, true);
  const ctx = tex.getContext();

  // Quadrant (0,0): Coaching Glass Curtain (top-left UV: u 0..0.5, v 0.5..1)
  ctx.fillStyle = '#CBD5E1';
  ctx.fillRect(0, 0, 512, 512);
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 6; col++) {
      ctx.fillStyle = (row + col) % 3 === 0 ? '#0284C7' : '#0EA5E9';
      ctx.fillRect(20 + col * 80, 20 + row * 60, 62, 42);
    }
  }

  // Quadrant (1,0): Hostel & Residential Balconies (top-right)
  ctx.fillStyle = '#EAE2D3';
  ctx.fillRect(512, 0, 512, 512);
  for (let row = 0; row < 6; row++) {
    ctx.fillStyle = '#B45309';
    ctx.fillRect(528, 30 + row * 80, 480, 10);
    for (let col = 0; col < 4; col++) {
      ctx.fillStyle = '#334155';
      ctx.fillRect(544 + col * 116, 44 + row * 80, 74, 46);
    }
  }

  // Quadrant (0,1): Shops, Markets, Photocopy, Chai Awnings (bottom-left)
  ctx.fillStyle = '#D6CFC2';
  ctx.fillRect(0, 512, 512, 512);
  for (let col = 0; col < 8; col++) {
    ctx.fillStyle = col % 2 === 0 ? '#D97706' : '#FEF3C7';
    ctx.fillRect(col * 64, 512, 64, 90);
  }
  ctx.fillStyle = '#1E293B';
  ctx.fillRect(36, 640, 440, 280);
  ctx.fillStyle = '#F59E0B';
  ctx.fillRect(54, 660, 404, 40);

  // Quadrant (1,1): Libraries & Institutional Stone (bottom-right)
  ctx.fillStyle = '#D5CFC3';
  ctx.fillRect(512, 512, 512, 512);
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 4; col++) {
      ctx.fillStyle = '#0F766E';
      ctx.fillRect(540 + col * 118, 540 + row * 116, 86, 82);
    }
  }

  tex.update();
  return tex;
}

function getAtlasFaceUV(kind: BuildingKind | 'hostel'): Vector4 {
  // Babylon DynamicTexture UV origin is bottom-left
  if (kind === 'coaching') return new Vector4(0, 0.5, 0.5, 1);
  if (kind === 'hostel' || kind === 'residential') return new Vector4(0.5, 0.5, 1, 1);
  if (
    kind === 'market' ||
    kind === 'photocopy' ||
    kind === 'stationery' ||
    kind === 'chai' ||
    kind === 'mess' ||
    kind === 'restaurant'
  ) {
    return new Vector4(0, 0, 0.5, 0.5);
  }
  return new Vector4(0.5, 0, 1, 0.5);
}

function createBannerTex(
  scene: Scene,
  name: string,
  topText: string,
  subText: string,
  bgHex: string,
  fgHex: string,
): DynamicTexture {
  const tex = new DynamicTexture(name, { width: 512, height: 144 }, scene, true);
  const ctx = tex.getContext();
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 512, 144);
  ctx.strokeStyle = fgHex;
  ctx.lineWidth = 6;
  ctx.strokeRect(6, 6, 500, 132);

  ctx.fillStyle = fgHex;
  ctx.font = 'bold 30px sans-serif';
  const w1 = ctx.measureText(topText).width;
  ctx.fillText(topText, Math.max(14, (512 - w1) / 2), 62);

  ctx.font = '20px sans-serif';
  const w2 = ctx.measureText(subText).width;
  ctx.fillText(subText, Math.max(14, (512 - w2) / 2), 106);
  tex.update();
  return tex;
}

export function buildKotaOpenWorld(
  scene: Scene,
  initialQuality: GraphicsQuality,
): KotaOpenWorldHandle {
  scene.collisionsEnabled = true;
  scene.clearColor = new Color4(0.84, 0.78, 0.69, 1);
  scene.fogMode = Scene.FOGMODE_EXP2;
  scene.fogColor = new Color3(0.84, 0.78, 0.69);

  const hemiLight = new HemisphericLight('kotaHemi', new Vector3(0.15, 1, 0.1), scene);
  hemiLight.intensity = 0.74;
  hemiLight.diffuse = new Color3(1, 0.96, 0.9);
  hemiLight.groundColor = new Color3(0.36, 0.32, 0.28);

  const sunLight = new DirectionalLight('kotaSun', new Vector3(-0.45, -0.82, -0.35), scene);
  sunLight.position = new Vector3(95, 140, 85);
  sunLight.intensity = 1.1;
  sunLight.diffuse = new Color3(1, 0.94, 0.82);

  const shadowGenerator = new ShadowGenerator(1024, sunLight);
  shadowGenerator.useBlurExponentialShadowMap = true;
  shadowGenerator.blurKernel = 12;

  const disposableMaterials: StandardMaterial[] = [];
  const disposableTextures: DynamicTexture[] = [];

  // District detail streaming groups (area-based LOD/culling of small street props)
  const districtDetailGroups = new Map<
    DistrictId,
    { root: TransformNode; cx: number; cz: number }
  >();
  KOTA_DISTRICTS.forEach((d) => {
    const root = new TransformNode(`districtDetail_${d.id}`, scene);
    districtDetailGroups.set(d.id, {
      root,
      cx: (d.minX + d.maxX) / 2,
      cz: (d.minZ + d.maxZ) / 2,
    });
  });

  const registerStatic = (mesh: Mesh, castsShadow = false, collidable = true) => {
    mesh.checkCollisions = collidable;
    mesh.isPickable = collidable;
    mesh.freezeWorldMatrix();
    if (castsShadow) {
      shadowGenerator.addShadowCaster(mesh);
    }
  };

  // Shared Facade Atlas Material
  const atlasTex = createFacadeAtlasTexture(scene);
  disposableTextures.push(atlasTex);
  const matAtlas = new StandardMaterial('matKotaFacadeAtlas', scene);
  matAtlas.diffuseTexture = atlasTex;
  matAtlas.specularColor = new Color3(0.08, 0.08, 0.08);
  disposableMaterials.push(matAtlas);

  // 1. Base Master Ground (480m x 480m)
  const baseGround = MeshBuilder.CreateBox(
    'kotaWorldGround',
    { width: WORLD_HALF_EXTENT * 2 + 12, height: 0.6, depth: WORLD_HALF_EXTENT * 2 + 12 },
    scene,
  );
  baseGround.position = new Vector3(0, -0.32, 0);
  const matBaseGround = new StandardMaterial('matMpBaseGround', scene);
  matBaseGround.diffuseColor = new Color3(0.24, 0.22, 0.2);
  matBaseGround.specularColor = new Color3(0.04, 0.04, 0.04);
  baseGround.material = matBaseGround;
  baseGround.receiveShadows = true;
  registerStatic(baseGround, false, true);
  disposableMaterials.push(matBaseGround);

  // 2. District Ground Pads (All 6 Kota Districts)
  KOTA_DISTRICTS.forEach((d) => {
    const w = d.maxX - d.minX;
    const depth = d.maxZ - d.minZ;
    const pad = MeshBuilder.CreateBox(
      `districtPad_${d.id}`,
      { width: w - 2, height: 0.06, depth: depth - 2 },
      scene,
    );
    pad.position = new Vector3((d.minX + d.maxX) / 2, -0.02, (d.minZ + d.maxZ) / 2);
    const mat = new StandardMaterial(`matDist_${d.id}`, scene);
    mat.diffuseColor = Color3.FromHexString(d.groundColor);
    mat.specularColor = new Color3(0.03, 0.03, 0.03);
    pad.material = mat;
    pad.receiveShadows = true;
    registerStatic(pad, false, false);
    disposableMaterials.push(mat);
  });

  // 3. Connected Road Network + Sidewalk Shoulders + Instanced Lane Dashes
  const matRoad = new StandardMaterial('matKotaRoad', scene);
  matRoad.diffuseColor = new Color3(0.14, 0.15, 0.17);
  matRoad.specularColor = new Color3(0.05, 0.05, 0.05);

  const matSidewalk = new StandardMaterial('matKotaSidewalk', scene);
  matSidewalk.diffuseColor = new Color3(0.65, 0.61, 0.55);
  matSidewalk.specularColor = new Color3(0.04, 0.04, 0.04);

  const matDash = new StandardMaterial('matKotaDash', scene);
  matDash.diffuseColor = new Color3(0.96, 0.76, 0.22);

  disposableMaterials.push(matRoad, matSidewalk, matDash);

  const dashMaster = MeshBuilder.CreateBox(
    'dashMaster',
    { width: 0.35, height: 0.03, depth: 3.2 },
    scene,
  );
  dashMaster.material = matDash;
  dashMaster.position = new Vector3(0, -10, 0);
  dashMaster.isPickable = false;
  dashMaster.checkCollisions = false;
  dashMaster.addLODLevel(140, null);
  dashMaster.freezeWorldMatrix();

  let dashIdx = 0;
  KOTA_ROADS.forEach((r) => {
    // Raised concrete sidewalk strip underneath road wider by 4m
    const walk = MeshBuilder.CreateBox(
      `sidewalk_${r.id}`,
      {
        width: r.orientation === 'ns' ? r.width + 5 : r.width,
        height: 0.06,
        depth: r.orientation === 'ew' ? r.depth + 5 : r.depth,
      },
      scene,
    );
    walk.position = new Vector3(r.x, 0.01, r.z);
    walk.material = matSidewalk;
    walk.receiveShadows = true;
    registerStatic(walk, false, false);

    // Asphalt road bed
    const road = MeshBuilder.CreateBox(
      r.id,
      { width: r.width, height: 0.09, depth: r.depth },
      scene,
    );
    road.position = new Vector3(r.x, 0.02, r.z);
    road.material = matRoad;
    road.receiveShadows = true;
    registerStatic(road, false, false);

    // Instanced dashed centerline markings
    if (r.orientation === 'ns') {
      const half = r.depth / 2 - 8;
      for (let z = r.z - half; z <= r.z + half; z += 10) {
        const inst = dashMaster.createInstance(`dash_${dashIdx++}`);
        inst.position.set(r.x, 0.07, z);
        inst.isPickable = false;
        inst.freezeWorldMatrix();
      }
    } else {
      const half = r.width / 2 - 8;
      for (let x = r.x - half; x <= r.x + half; x += 10) {
        const inst = dashMaster.createInstance(`dash_${dashIdx++}`);
        inst.position.set(x, 0.07, r.z);
        inst.rotation.y = Math.PI / 2;
        inst.isPickable = false;
        inst.freezeWorldMatrix();
      }
    }
  });

  // 4. Chambal Riverfront Water Strip (Kunhadi & North Landmark)
  const matRiver = new StandardMaterial('matChambalRiver', scene);
  matRiver.diffuseColor = new Color3(0.09, 0.43, 0.58);
  matRiver.specularColor = new Color3(0.35, 0.45, 0.55);
  disposableMaterials.push(matRiver);

  const river = MeshBuilder.CreateBox(
    'chambalRiver',
    { width: 470, height: 0.12, depth: 24 },
    scene,
  );
  river.position = new Vector3(0, 0.01, 224);
  river.material = matRiver;
  registerStatic(river, false, false);

  // 5. All Buildings (Coaching, Libraries, Chai, Messes, Restaurants, Photocopy, Stationery, Markets, Residential, Parks, Hangouts)
  const matMetal = new StandardMaterial('matKotaMetal', scene);
  matMetal.diffuseColor = new Color3(0.24, 0.26, 0.29);
  const matHangoutGlow = new StandardMaterial('matHangoutGlow', scene);
  matHangoutGlow.diffuseColor = new Color3(1, 0.65, 0.75);
  matHangoutGlow.emissiveColor = new Color3(0.85, 0.35, 0.48);
  disposableMaterials.push(matMetal, matHangoutGlow);

  KOTA_BUILDINGS.forEach((b) => {
    if (b.solid) {
      const uv = getAtlasFaceUV(b.kind);
      const faceUV = [uv, uv, uv, uv, new Vector4(0, 0, 0.05, 0.05), new Vector4(0, 0, 0.05, 0.05)];
      const body = MeshBuilder.CreateBox(
        `building_${b.id}`,
        { width: b.width, height: b.height, depth: b.depth, faceUV, wrap: true },
        scene,
      );
      body.position = new Vector3(b.x, b.height / 2, b.z);
      body.material = matAtlas;
      body.receiveShadows = true;
      registerStatic(body, true, true);

      const cap = MeshBuilder.CreateBox(
        `buildingCap_${b.id}`,
        { width: b.width + 0.6, height: 0.75, depth: b.depth + 0.6 },
        scene,
      );
      cap.position = new Vector3(b.x, b.height + 0.37, b.z);
      const matCap = new StandardMaterial(`matBldCap_${b.id}`, scene);
      matCap.diffuseColor = Color3.FromHexString(b.accentColor);
      cap.material = matCap;
      cap.addLODLevel(240, null);
      registerStatic(cap, false, false);
      disposableMaterials.push(matCap);

      // Street-facing signboard
      const sign = MeshBuilder.CreatePlane(
        `sign_${b.id}`,
        { width: Math.min(b.width * 0.8, 12), height: 2.5 },
        scene,
      );
      const frontNorth = b.z < 0;
      sign.position = new Vector3(
        b.x,
        Math.min(b.height - 1.2, 5.4),
        frontNorth ? b.z + b.depth / 2 + 0.16 : b.z - b.depth / 2 - 0.16,
      );
      if (frontNorth) sign.rotation.y = Math.PI;
      const signTex = createBannerTex(
        scene,
        `texSign_${b.id}`,
        b.name.toUpperCase(),
        b.kind.toUpperCase(),
        '#1C1917',
        '#FDE68A',
      );
      const signMat = new StandardMaterial(`matSign_${b.id}`, scene);
      signMat.diffuseTexture = signTex;
      signMat.emissiveColor = new Color3(0.22, 0.22, 0.22);
      sign.material = signMat;
      sign.addLODLevel(160, null);
      registerStatic(sign, false, false);
      disposableTextures.push(signTex);
      disposableMaterials.push(signMat);
    } else {
      // Parks & Couple Hangout Spots (non-solid walkable zones with scenic props)
      const pad = MeshBuilder.CreateBox(
        `zone_${b.id}`,
        { width: b.width, height: 0.14, depth: b.depth },
        scene,
      );
      pad.position = new Vector3(b.x, 0.06, b.z);
      const matPad = new StandardMaterial(`matZone_${b.id}`, scene);
      matPad.diffuseColor = Color3.FromHexString(b.color);
      pad.material = matPad;
      pad.receiveShadows = true;
      registerStatic(pad, false, false);
      disposableMaterials.push(matPad);

      if (b.kind === 'hangout') {
        const detailParent = districtDetailGroups.get(b.districtId)?.root ?? null;
        for (const ox of [-4.5, 4.5]) {
          const post = MeshBuilder.CreateCylinder(
            `${b.id}_post_${ox}`,
            { height: 3.4, diameter: 0.25 },
            scene,
          );
          post.position = new Vector3(b.x + ox, 1.7, b.z);
          post.material = matMetal;
          post.parent = detailParent;
          registerStatic(post, false, false);

          const lantern = MeshBuilder.CreateSphere(
            `${b.id}_lantern_${ox}`,
            { diameter: 0.55, segments: 6 },
            scene,
          );
          lantern.position = new Vector3(b.x + ox, 3.6, b.z);
          lantern.material = matHangoutGlow;
          lantern.parent = detailParent;
          registerStatic(lantern, false, false);
        }
        const beam = MeshBuilder.CreateBox(
          `${b.id}_arch`,
          { width: 10, height: 0.28, depth: 1.6 },
          scene,
        );
        beam.position = new Vector3(b.x, 3.4, b.z);
        beam.material = matHangoutGlow;
        beam.parent = detailParent;
        registerStatic(beam, false, false);
      }
    }
  });

  // 6. All 5 Balanced Hostel Spawn Courtyards & Hostel Buildings (Atlas UV)
  HOSTEL_SPAWNS.forEach((h) => {
    const pad = MeshBuilder.CreateCylinder(
      `hostelPad_${h.id}`,
      { diameter: 14, height: 0.1, tessellation: 18 },
      scene,
    );
    pad.position = new Vector3(h.x, 0.04, h.z);
    const padMat = new StandardMaterial(`matHostelPad_${h.id}`, scene);
    padMat.diffuseColor = Color3.FromHexString(h.uniformColor).scale(0.55);
    pad.material = padMat;
    pad.receiveShadows = true;
    registerStatic(pad, false, false);
    disposableMaterials.push(padMat);
  });

  HOSTEL_BUILDING_BOXES.forEach((hb) => {
    const uv = getAtlasFaceUV('hostel');
    const faceUV = [uv, uv, uv, uv, new Vector4(0, 0, 0.05, 0.05), new Vector4(0, 0, 0.05, 0.05)];
    const body = MeshBuilder.CreateBox(
      hb.id,
      { width: hb.width, height: hb.height, depth: hb.depth, faceUV, wrap: true },
      scene,
    );
    body.position = new Vector3(hb.x, hb.height / 2, hb.z);
    body.material = matAtlas;
    body.receiveShadows = true;
    registerStatic(body, true, true);

    const roof = MeshBuilder.CreateBox(
      `${hb.id}_roof`,
      { width: hb.width + 0.8, height: 0.8, depth: hb.depth + 0.8 },
      scene,
    );
    roof.position = new Vector3(hb.x, hb.height + 0.4, hb.z);
    const matRoof = new StandardMaterial(`mat_${hb.id}_roof`, scene);
    matRoof.diffuseColor = Color3.FromHexString(hb.accentColor);
    roof.material = matRoof;
    registerStatic(roof, false, false);
    disposableMaterials.push(matRoof);

    const sign = MeshBuilder.CreatePlane(`${hb.id}_sign`, { width: 9.5, height: 2.3 }, scene);
    const faceZ = hb.z < 0 ? hb.z + hb.depth / 2 + 0.16 : hb.z - hb.depth / 2 - 0.16;
    sign.position = new Vector3(hb.x, 5.4, faceZ);
    if (hb.z < 0) sign.rotation.y = Math.PI;
    const signTex = createBannerTex(
      scene,
      `tex_${hb.id}`,
      hb.name.toUpperCase(),
      'STUDENT HOSTEL SPAWN',
      '#451A03',
      '#FEF3C7',
    );
    const signMat = new StandardMaterial(`matSign_${hb.id}`, scene);
    signMat.diffuseTexture = signTex;
    sign.material = signMat;
    sign.addLODLevel(160, null);
    registerStatic(sign, false, false);
    disposableTextures.push(signTex);
    disposableMaterials.push(signMat);
  });

  // 7. Landmarks (Kota Vidya Archway, Heritage Clock Plaza, Chambal Bridge, Seven-Wonders Mini Plaza)
  const matSandstone = new StandardMaterial('matKotaSandstone', scene);
  matSandstone.diffuseColor = new Color3(0.84, 0.72, 0.56);
  const matArchGold = new StandardMaterial('matKotaArchGold', scene);
  matArchGold.diffuseColor = new Color3(0.88, 0.62, 0.14);
  const matPoolWater = new StandardMaterial('matKotaPoolWater', scene);
  matPoolWater.diffuseColor = new Color3(0.14, 0.58, 0.72);
  disposableMaterials.push(matSandstone, matArchGold, matPoolWater);

  KOTA_LANDMARKS.forEach((lm) => {
    if (lm.kind === 'arch') {
      // Twin pillars on sidewalks flanking x=0, z=20 so road stays drivable/walkable underneath
      for (const px of [-10.5, 10.5]) {
        const pillar = MeshBuilder.CreateBox(
          `archPillar_${px}`,
          { width: 2.2, height: 8.5, depth: 2.2 },
          scene,
        );
        pillar.position = new Vector3(lm.x + px, 4.25, lm.z);
        pillar.material = matSandstone;
        registerStatic(pillar, true, true);
      }
      const span = MeshBuilder.CreateBox(
        'archSpan',
        { width: 23.5, height: 2.1, depth: 2.4 },
        scene,
      );
      span.position = new Vector3(lm.x, 8.6, lm.z);
      span.material = matArchGold;
      registerStatic(span, true, false);
    } else if (lm.kind === 'clocktower') {
      const tower = MeshBuilder.CreateBox(
        'clockTowerBody',
        { width: 5.5, height: 20, depth: 5.5 },
        scene,
      );
      tower.position = new Vector3(lm.x, 10, lm.z);
      tower.material = matSandstone;
      registerStatic(tower, true, true);
      const spire = MeshBuilder.CreateCylinder(
        'clockTowerSpire',
        { diameterTop: 0.4, diameterBottom: 5.8, height: 5, tessellation: 4 },
        scene,
      );
      spire.position = new Vector3(lm.x, 22.5, lm.z);
      spire.material = matArchGold;
      registerStatic(spire, false, false);
    } else if (lm.kind === 'bridge') {
      const deck = MeshBuilder.CreateBox(
        'chambalBridgeDeck',
        { width: 17, height: 0.8, depth: 34 },
        scene,
      );
      deck.position = new Vector3(lm.x, 0.35, lm.z);
      deck.material = matRoad;
      registerStatic(deck, false, false);
      for (const px of [-8.8, 8.8]) {
        const pylon = MeshBuilder.CreateBox(
          `bridgePylon_${px}`,
          { width: 1.4, height: 18, depth: 2.2 },
          scene,
        );
        pylon.position = new Vector3(lm.x + px, 9, lm.z);
        pylon.material = matArchGold;
        registerStatic(pylon, true, false);
      }
    } else if (lm.kind === 'monument') {
      const pool = MeshBuilder.CreateBox(
        'miniPlazaPool',
        { width: 16, height: 0.16, depth: 12 },
        scene,
      );
      pool.position = new Vector3(lm.x, 0.08, lm.z);
      pool.material = matPoolWater;
      registerStatic(pool, false, false);
      const dome = MeshBuilder.CreateSphere('miniPlazaDome', { diameter: 5.5, segments: 8 }, scene);
      dome.position = new Vector3(lm.x, 3.2, lm.z);
      dome.material = matSandstone;
      registerStatic(dome, true, false);
    }
  });

  // 8. Road Signs (KOTA_ROAD_SIGNS)
  KOTA_ROAD_SIGNS.forEach((rs) => {
    const post = MeshBuilder.CreateCylinder(
      `roadSignPost_${rs.id}`,
      { height: 4.4, diameter: 0.2 },
      scene,
    );
    post.position = new Vector3(rs.x, 2.2, rs.z);
    post.material = matMetal;
    registerStatic(post, false, false);

    const board = MeshBuilder.CreateBox(
      `roadSignBoard_${rs.id}`,
      { width: 5.2, height: 1.6, depth: 0.14 },
      scene,
    );
    board.position = new Vector3(rs.x, 4.1, rs.z);
    board.rotation.y = rs.rotY;
    const tex = createBannerTex(
      scene,
      `texRoad_${rs.id}`,
      rs.topLine,
      rs.bottomLine,
      '#065F46',
      '#ECFDF5',
    );
    const mat = new StandardMaterial(`matRoadSign_${rs.id}`, scene);
    mat.diffuseTexture = tex;
    mat.emissiveColor = new Color3(0.15, 0.2, 0.18);
    board.material = mat;
    board.addLODLevel(130, null);
    registerStatic(board, false, false);
    disposableTextures.push(tex);
    disposableMaterials.push(mat);
  });

  // 9. Instanced Streetlights & LOD Street/Park Trees
  const matLampHead = new StandardMaterial('matKotaLampHead', scene);
  matLampHead.diffuseColor = new Color3(1, 0.92, 0.65);
  matLampHead.emissiveColor = new Color3(0.95, 0.72, 0.22);
  const matTrunk = new StandardMaterial('matKotaTrunk', scene);
  matTrunk.diffuseColor = new Color3(0.36, 0.24, 0.15);
  const matLeaves = new StandardMaterial('matKotaLeaves', scene);
  matLeaves.diffuseColor = new Color3(0.2, 0.48, 0.25);
  disposableMaterials.push(matLampHead, matTrunk, matLeaves);

  const lampPoleMaster = MeshBuilder.CreateCylinder(
    'lampPoleMaster',
    { height: 5.8, diameter: 0.2 },
    scene,
  );
  lampPoleMaster.material = matMetal;
  lampPoleMaster.position = new Vector3(0, -15, 0);
  lampPoleMaster.isPickable = false;
  lampPoleMaster.addLODLevel(170, null);
  lampPoleMaster.freezeWorldMatrix();

  const lampHeadMaster = MeshBuilder.CreateBox(
    'lampHeadMaster',
    { width: 0.5, height: 0.22, depth: 1.1 },
    scene,
  );
  lampHeadMaster.material = matLampHead;
  lampHeadMaster.position = new Vector3(0, -15, 0);
  lampHeadMaster.isPickable = false;
  lampHeadMaster.addLODLevel(140, null);
  lampHeadMaster.freezeWorldMatrix();

  let lampCount = 0;
  for (let z = -210; z <= 180; z += 36) {
    for (const lx of [-9.5, 9.5]) {
      const pole = lampPoleMaster.createInstance(`lampP_${lampCount}`);
      pole.position.set(lx, 2.9, z);
      pole.isPickable = false;
      pole.freezeWorldMatrix();

      const head = lampHeadMaster.createInstance(`lampH_${lampCount}`);
      head.position.set(lx + (lx < 0 ? 0.6 : -0.6), 5.8, z);
      head.isPickable = false;
      head.freezeWorldMatrix();
      lampCount += 1;
    }
  }
  for (let x = -170; x <= 170; x += 42) {
    if (Math.abs(x) < 16) continue;
    for (const lz of [-98, 28, 98]) {
      const pole = lampPoleMaster.createInstance(`lampP_${lampCount}`);
      pole.position.set(x, 2.9, lz);
      pole.isPickable = false;
      pole.freezeWorldMatrix();
      const head = lampHeadMaster.createInstance(`lampH_${lampCount}`);
      head.position.set(x, 5.8, lz - 0.5);
      head.isPickable = false;
      head.freezeWorldMatrix();
      lampCount += 1;
    }
  }

  // LOD Tree Master (high-detail foliage close up, box proxy at 85m, culled at 200m)
  const treeTrunkMaster = MeshBuilder.CreateCylinder(
    'treeTrunkMaster',
    { height: 3.2, diameter: 0.48 },
    scene,
  );
  treeTrunkMaster.material = matTrunk;
  treeTrunkMaster.position = new Vector3(0, -15, 0);
  treeTrunkMaster.isPickable = false;
  treeTrunkMaster.addLODLevel(180, null);
  treeTrunkMaster.freezeWorldMatrix();

  const treeCrownMaster = MeshBuilder.CreateSphere(
    'treeCrownMaster',
    { diameter: 3.6, segments: 6 },
    scene,
  );
  treeCrownMaster.material = matLeaves;
  treeCrownMaster.position = new Vector3(0, -15, 0);
  treeCrownMaster.isPickable = false;
  const treeCrownLow = MeshBuilder.CreateBox(
    'treeCrownLowLOD',
    { width: 2.8, height: 2.8, depth: 2.8 },
    scene,
  );
  treeCrownLow.material = matLeaves;
  treeCrownLow.isVisible = false;
  treeCrownLow.isPickable = false;
  treeCrownMaster.addLODLevel(85, treeCrownLow);
  treeCrownMaster.addLODLevel(200, null);
  treeCrownMaster.freezeWorldMatrix();

  const treePositions: Array<[number, number]> = [
    [-172, -162],
    [-144, -162],
    [-172, -134],
    [-144, -134], // Talwandi Park
    [34, 118],
    [56, 118],
    [34, 134],
    [56, 134], // Chambal Garden
    [-36, 31],
    [-80, 31],
    [36, 31],
    [80, 31], // Academic Blvd
    [-36, -100],
    [-80, -100],
    [36, -100],
    [80, -100], // Coaching Blvd
    [-130, 100],
    [130, 100],
    [-130, -200],
    [130, -200],
  ];
  treePositions.forEach(([tx, tz], idx) => {
    const trunk = treeTrunkMaster.createInstance(`tTrunk_${idx}`);
    trunk.position.set(tx, 1.6, tz);
    trunk.isPickable = false;
    trunk.freezeWorldMatrix();
    const crown = treeCrownMaster.createInstance(`tCrown_${idx}`);
    crown.position.set(tx, 4.1, tz);
    crown.isPickable = false;
    crown.freezeWorldMatrix();
  });

  // 10. Live Cycling Traffic Signals at Major Intersections
  const matSigRed = new StandardMaterial('matSigRed', scene);
  matSigRed.diffuseColor = new Color3(0.95, 0.15, 0.15);
  matSigRed.emissiveColor = new Color3(0.9, 0.1, 0.1);
  const matSigAmber = new StandardMaterial('matSigAmber', scene);
  matSigAmber.diffuseColor = new Color3(0.95, 0.7, 0.1);
  matSigAmber.emissiveColor = new Color3(0.8, 0.55, 0.05);
  const matSigGreen = new StandardMaterial('matSigGreen', scene);
  matSigGreen.diffuseColor = new Color3(0.1, 0.85, 0.35);
  matSigGreen.emissiveColor = new Color3(0.1, 0.75, 0.25);
  disposableMaterials.push(matSigRed, matSigAmber, matSigGreen);

  const signalLights: Array<{ red: Mesh; amber: Mesh; green: Mesh; offset: number }> = [];
  KOTA_INTERSECTIONS.forEach((inter, idx) => {
    const sx = inter.x + 10.5;
    const sz = inter.z - 9.5;
    const pole = MeshBuilder.CreateCylinder(
      `sigPole_${inter.id}`,
      { height: 5.2, diameter: 0.22 },
      scene,
    );
    pole.position = new Vector3(sx, 2.6, sz);
    pole.material = matMetal;
    registerStatic(pole, false, false);

    const housing = MeshBuilder.CreateBox(
      `sigBox_${inter.id}`,
      { width: 0.65, height: 1.7, depth: 0.65 },
      scene,
    );
    housing.position = new Vector3(sx, 5.2, sz);
    housing.material = matMetal;
    registerStatic(housing, false, false);

    const red = MeshBuilder.CreateSphere(
      `sigR_${inter.id}`,
      { diameter: 0.34, segments: 6 },
      scene,
    );
    red.position = new Vector3(sx, 5.7, sz);
    red.material = matSigRed;
    const amber = MeshBuilder.CreateSphere(
      `sigA_${inter.id}`,
      { diameter: 0.34, segments: 6 },
      scene,
    );
    amber.position = new Vector3(sx, 5.2, sz);
    amber.material = matSigAmber;
    const green = MeshBuilder.CreateSphere(
      `sigG_${inter.id}`,
      { diameter: 0.34, segments: 6 },
      scene,
    );
    green.position = new Vector3(sx, 4.7, sz);
    green.material = matSigGreen;

    signalLights.push({ red, amber, green, offset: idx * 2.5 });
  });

  // 11. Instanced Benches (WORLD_BENCHES)
  const matBenchWood = new StandardMaterial('matKotaBenchWood', scene);
  matBenchWood.diffuseColor = new Color3(0.48, 0.31, 0.18);
  disposableMaterials.push(matBenchWood);
  WORLD_BENCHES.forEach((b) => {
    const seat = MeshBuilder.CreateBox(
      `benchSeat_${b.id}`,
      { width: 2.4, height: 0.18, depth: 0.75 },
      scene,
    );
    seat.position = new Vector3(b.x, 0.45, b.z);
    seat.material = matBenchWood;
    registerStatic(seat, false, false);
  });

  // 12. Perimeter City Walls
  const matBorder = new StandardMaterial('matKotaBorder', scene);
  matBorder.diffuseColor = new Color3(0.45, 0.4, 0.35);
  disposableMaterials.push(matBorder);
  const extent = WORLD_HALF_EXTENT;
  [
    { x: 0, z: extent, w: extent * 2, d: 2 },
    { x: 0, z: -extent, w: extent * 2, d: 2 },
    { x: extent, z: 0, w: 2, d: extent * 2 },
    { x: -extent, z: 0, w: 2, d: extent * 2 },
  ].forEach((wallSpec, idx) => {
    const wall = MeshBuilder.CreateBox(
      `worldBorder_${idx}`,
      { width: wallSpec.w, height: 4, depth: wallSpec.d },
      scene,
    );
    wall.position = new Vector3(wallSpec.x, 2, wallSpec.z);
    wall.material = matBorder;
    registerStatic(wall, false, true);
  });

  // 13. Navigation Waypoint Beacon Mesh
  const waypointRoot = new TransformNode('navWaypointRoot', scene);
  const matWaypoint = new StandardMaterial('matNavWaypoint', scene);
  matWaypoint.diffuseColor = new Color3(0.98, 0.74, 0.18);
  matWaypoint.emissiveColor = new Color3(0.95, 0.65, 0.12);
  disposableMaterials.push(matWaypoint);

  const wpBeam = MeshBuilder.CreateCylinder(
    'navWaypointBeam',
    { height: 28, diameterTop: 0.2, diameterBottom: 1.6, tessellation: 10 },
    scene,
  );
  wpBeam.parent = waypointRoot;
  wpBeam.position.y = 14;
  wpBeam.visibility = 0.42;
  wpBeam.material = matWaypoint;
  wpBeam.isPickable = false;
  waypointRoot.setEnabled(false);

  // 14. Shared Rarity Study Note Materials, Distinct 3D Models & Burst Effects
  const noteMaterials = new Map<NoteRarity, StandardMaterial>();
  (['normal', 'rare', 'golden', 'legendary'] as NoteRarity[]).forEach((rarity) => {
    const mat = new StandardMaterial(`matNote_${rarity}`, scene);
    const base = Color3.FromHexString(NOTE_RARITIES[rarity].hexColor);
    mat.diffuseColor = base;
    mat.emissiveColor =
      rarity === 'normal'
        ? base.scale(0.28)
        : rarity === 'rare'
          ? base.scale(0.55)
          : base.scale(0.75);
    mat.specularColor = new Color3(0.45, 0.45, 0.45);
    noteMaterials.set(rarity, mat);
    disposableMaterials.push(mat);
  });

  const matNoteInk = new StandardMaterial('matNoteInkTrim', scene);
  matNoteInk.diffuseColor = new Color3(0.12, 0.14, 0.18);
  const matNoteGoldTrim = new StandardMaterial('matNoteGoldTrim', scene);
  matNoteGoldTrim.diffuseColor = new Color3(0.98, 0.78, 0.18);
  matNoteGoldTrim.emissiveColor = new Color3(0.65, 0.45, 0.05);
  disposableMaterials.push(matNoteInk, matNoteGoldTrim);

  interface CollectBurstEffect {
    root: TransformNode;
    ring: Mesh;
    shards: Array<{ mesh: Mesh; vx: number; vy: number; vz: number }>;
    startTime: number;
    duration: number;
  }

  const noteVisuals = new Map<string, NoteVisualHandle>();
  const activeBursts: CollectBurstEffect[] = [];
  let lastElapsedSec = 0;

  const upsertNote = (note: {
    id: string;
    rarity: NoteRarity;
    title: string;
    points: number;
    x: number;
    y: number;
    z: number;
  }) => {
    if (noteVisuals.has(note.id)) return;
    const root = new TransformNode(`noteNode_${note.id}`, scene);
    root.position.set(note.x, note.y, note.z);
    const mat = noteMaterials.get(note.rarity) ?? noteMaterials.get('normal')!;

    let halo: Mesh | undefined;
    let crest: Mesh | undefined;

    if (note.rarity === 'normal') {
      // Spiral notebook sheet + dark binding spine
      const sheet = MeshBuilder.CreateBox(
        `noteSheet_${note.id}`,
        { width: 0.62, height: 0.1, depth: 0.8 },
        scene,
      );
      sheet.parent = root;
      sheet.rotation.x = 0.32;
      sheet.material = mat;
      sheet.isPickable = false;

      const spine = MeshBuilder.CreateBox(
        `noteSpine_${note.id}`,
        { width: 0.08, height: 0.12, depth: 0.82 },
        scene,
      );
      spine.parent = sheet;
      spine.position.x = -0.28;
      spine.material = matNoteInk;
      spine.isPickable = false;
    } else if (note.rarity === 'rare') {
      // Twin stacked topper coaching modules + cyan ring halo
      const lower = MeshBuilder.CreateBox(
        `noteModA_${note.id}`,
        { width: 0.72, height: 0.14, depth: 0.9 },
        scene,
      );
      lower.parent = root;
      lower.rotation.set(0.25, 0.18, 0);
      lower.material = mat;
      lower.isPickable = false;

      const upper = MeshBuilder.CreateBox(
        `noteModB_${note.id}`,
        { width: 0.64, height: 0.12, depth: 0.82 },
        scene,
      );
      upper.parent = root;
      upper.position.y = 0.18;
      upper.rotation.set(0.25, -0.28, 0);
      upper.material = matNoteInk;
      upper.isPickable = false;

      halo = MeshBuilder.CreateTorus(
        `noteHalo_${note.id}`,
        { diameter: 1.25, thickness: 0.055, tessellation: 14 },
        scene,
      );
      halo.parent = root;
      halo.position.y = -0.25;
      halo.material = mat;
      halo.isPickable = false;
    } else if (note.rarity === 'golden') {
      // Thick golden hardcover compendium + hovering diamond crest + halo ring
      const tome = MeshBuilder.CreateBox(
        `noteGolden_${note.id}`,
        { width: 0.78, height: 0.22, depth: 0.98 },
        scene,
      );
      tome.parent = root;
      tome.rotation.x = 0.28;
      tome.material = mat;
      tome.isPickable = false;

      crest = MeshBuilder.CreatePolyhedron(`noteCrest_${note.id}`, { type: 1, size: 0.22 }, scene);
      crest.parent = root;
      crest.position.y = 0.56;
      crest.material = matNoteGoldTrim;
      crest.isPickable = false;

      halo = MeshBuilder.CreateTorus(
        `noteHalo_${note.id}`,
        { diameter: 1.45, thickness: 0.07, tessellation: 16 },
        scene,
      );
      halo.parent = root;
      halo.position.y = -0.15;
      halo.material = mat;
      halo.isPickable = false;
    } else {
      // Legendary Sealed Kota Vault Case + hovering emerald crystal + dual counter-rotating rings
      const vault = MeshBuilder.CreateBox(
        `noteVault_${note.id}`,
        { width: 0.9, height: 0.26, depth: 1.05 },
        scene,
      );
      vault.parent = root;
      vault.rotation.x = 0.22;
      vault.material = mat;
      vault.isPickable = false;

      const clasp = MeshBuilder.CreateBox(
        `noteClasp_${note.id}`,
        { width: 0.94, height: 0.08, depth: 0.24 },
        scene,
      );
      clasp.parent = vault;
      clasp.material = matNoteGoldTrim;
      clasp.isPickable = false;

      crest = MeshBuilder.CreatePolyhedron(`notePrism_${note.id}`, { type: 2, size: 0.28 }, scene);
      crest.parent = root;
      crest.position.y = 0.72;
      crest.material = matNoteGoldTrim;
      crest.isPickable = false;

      halo = MeshBuilder.CreateTorus(
        `noteHalo_${note.id}`,
        { diameter: 1.75, thickness: 0.08, tessellation: 18 },
        scene,
      );
      halo.parent = root;
      halo.position.y = 0.1;
      halo.material = mat;
      halo.isPickable = false;
    }

    const beaconHeight =
      note.rarity === 'legendary'
        ? 5.2
        : note.rarity === 'golden'
          ? 3.8
          : note.rarity === 'rare'
            ? 2.8
            : 2.0;
    const beacon = MeshBuilder.CreateCylinder(
      `noteBeacon_${note.id}`,
      {
        height: beaconHeight,
        diameterTop: note.rarity === 'legendary' ? 0.14 : 0.08,
        diameterBottom: note.rarity === 'legendary' ? 0.72 : 0.44,
        tessellation: 8,
      },
      scene,
    );
    beacon.parent = root;
    beacon.position.y = beaconHeight / 2;
    beacon.visibility =
      note.rarity === 'legendary'
        ? 0.42
        : note.rarity === 'golden'
          ? 0.34
          : note.rarity === 'rare'
            ? 0.26
            : 0.14;
    beacon.material = mat;
    beacon.isPickable = false;

    const phaseOffset = Math.abs((note.x * 0.13 + note.z * 0.17) % (Math.PI * 2));
    noteVisuals.set(note.id, {
      ...note,
      phaseOffset,
      root,
      halo,
      crest,
      dispose: () => root.dispose(false, true),
    });
  };

  const removeNote = (id: string) => {
    const existing = noteVisuals.get(id);
    if (existing) {
      existing.dispose();
      noteVisuals.delete(id);
    }
  };

  const playNoteCollectEffect = (x: number, y: number, z: number, rarity: NoteRarity) => {
    const mat = noteMaterials.get(rarity) ?? noteMaterials.get('normal')!;
    const burstRoot = new TransformNode(`noteBurst_${Date.now()}_${Math.random()}`, scene);
    burstRoot.position.set(x, y, z);

    const ring = MeshBuilder.CreateTorus(
      'burstRing',
      { diameter: 0.9, thickness: 0.09, tessellation: 16 },
      scene,
    );
    ring.parent = burstRoot;
    ring.material = mat;
    ring.isPickable = false;

    const shardCount = rarity === 'legendary' ? 10 : rarity === 'golden' ? 8 : 6;
    const shards: CollectBurstEffect['shards'] = [];
    for (let i = 0; i < shardCount; i++) {
      const angle = (i / shardCount) * Math.PI * 2;
      const shard = MeshBuilder.CreateBox(
        `burstShard_${i}`,
        { width: 0.18, height: 0.18, depth: 0.18 },
        scene,
      );
      shard.parent = burstRoot;
      shard.material = i % 2 === 0 ? mat : matNoteGoldTrim;
      shard.isPickable = false;
      const speed = rarity === 'legendary' ? 3.8 : 2.8;
      shards.push({
        mesh: shard,
        vx: Math.cos(angle) * speed,
        vy: 3.4 + (i % 3) * 0.8,
        vz: Math.sin(angle) * speed,
      });
    }

    activeBursts.push({
      root: burstRoot,
      ring,
      shards,
      startTime: lastElapsedSec,
      duration: 0.72,
    });
  };

  const syncNoteSet = (
    notes: Map<
      string,
      {
        id: string;
        rarity: NoteRarity;
        title: string;
        points: number;
        x: number;
        y: number;
        z: number;
      }
    >,
  ) => {
    for (const id of noteVisuals.keys()) {
      if (!notes.has(id)) {
        removeNote(id);
      }
    }
    notes.forEach((n) => upsertNote(n));
  };

  const animateNotes = (elapsedSec: number) => {
    noteVisuals.forEach((n) => {
      n.root.rotation.y = elapsedSec * 1.7 + n.phaseOffset;
      n.root.position.y = n.y + Math.sin(elapsedSec * 3.1 + n.phaseOffset) * 0.14;
      if (n.halo) {
        n.halo.rotation.x = Math.sin(elapsedSec * 2.2 + n.phaseOffset) * 0.25;
        n.halo.rotation.z = Math.cos(elapsedSec * 1.8 + n.phaseOffset) * 0.2;
      }
      if (n.crest) {
        n.crest.rotation.y = -elapsedSec * 3.2;
        n.crest.position.y = 0.62 + Math.sin(elapsedSec * 4.5 + n.phaseOffset) * 0.08;
      }
    });
  };

  const setWaypoint = (target: { x: number; z: number } | null) => {
    if (!target) {
      waypointRoot.setEnabled(false);
      return;
    }
    waypointRoot.position.set(target.x, 0, target.z);
    waypointRoot.setEnabled(true);
  };

  let lastSignalPhase = -1;
  let lastStreamCheck = -1;

  const updateFrame = (playerPos: Vector3, elapsedSec: number) => {
    lastElapsedSec = elapsedSec;
    animateNotes(elapsedSec);
    if (waypointRoot.isEnabled()) {
      waypointRoot.rotation.y = elapsedSec * 1.5;
    }

    // Step active collection burst animations
    for (let i = activeBursts.length - 1; i >= 0; i--) {
      const b = activeBursts[i];
      const age = elapsedSec - b.startTime;
      const t = Math.min(1, Math.max(0, age / b.duration));
      if (t >= 1) {
        b.root.dispose(false, true);
        activeBursts.splice(i, 1);
        continue;
      }
      const ringScale = 1 + t * 3.2;
      b.ring.scaling.set(ringScale, 1, ringScale);
      b.ring.position.y = t * 1.2;
      b.ring.visibility = 1 - t;
      for (const s of b.shards) {
        s.mesh.position.set(s.vx * age, s.vy * age - 3.6 * age * age, s.vz * age);
        s.mesh.rotation.x += 0.14;
        s.mesh.rotation.y += 0.18;
        const sc = 1 - t * 0.85;
        s.mesh.scaling.set(sc, sc, sc);
      }
    }

    // Cycle traffic signals smoothly every ~2s
    const sigPhase = Math.floor(elapsedSec / 2) % 6;
    if (sigPhase !== lastSignalPhase) {
      lastSignalPhase = sigPhase;
      signalLights.forEach((sig) => {
        const phase = Math.floor((elapsedSec + sig.offset) % 12);
        const isGreen = phase < 5;
        const isAmber = phase >= 5 && phase < 7;
        const isRed = phase >= 7;
        sig.green.isVisible = isGreen;
        sig.amber.isVisible = isAmber;
        sig.red.isVisible = isRed;
      });
    }

    // District detail streaming every 0.4s
    if (elapsedSec - lastStreamCheck >= 0.4) {
      lastStreamCheck = elapsedSec;
      districtDetailGroups.forEach((group) => {
        const d = Math.hypot(playerPos.x - group.cx, playerPos.z - group.cz);
        group.root.setEnabled(d <= 220);
      });
    }
  };

  // Spatial Octree for fast frustum/occlusion culling across the 480m city
  scene.createOrUpdateSelectionOctree(64, 2);
  applyGraphicsQuality(scene, initialQuality, shadowGenerator);

  return {
    shadowGenerator,
    upsertNote,
    removeNote,
    playNoteCollectEffect,
    syncNoteSet,
    setWaypoint,
    updateFrame,
    animateNotes,
    dispose: () => {
      activeBursts.forEach((b) => b.root.dispose(false, true));
      activeBursts.length = 0;
      noteVisuals.forEach((n) => n.dispose());
      noteVisuals.clear();
      disposableTextures.forEach((t) => t.dispose());
      disposableMaterials.forEach((m) => m.dispose());
      shadowGenerator.dispose();
    },
  };
}
