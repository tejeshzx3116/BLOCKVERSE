import * as THREE from 'three';
import {
  ClassicSkinDef,
  getClassicSkinById,
  getCosmeticById,
  PlayerAnimState,
  PlayerAppearancePayload,
} from './cosmeticCatalog';
import { createHeldItemModel } from '../itemModels3D';
import { ItemId } from '../types';

export interface PlayerModelHandle {
  root: THREE.Group;
  setAppearance: (appearance: PlayerAppearancePayload) => void;
  setUsername: (username: string, speaking?: boolean, muted?: boolean, role?: string) => void;
  setNameVisible: (visible: boolean) => void;
  setHeldItemColor: (hex: string | null) => void;
  setHeldItem: (itemId: ItemId | null, crossbowLoaded?: boolean) => void;
  updateAnimation: (dt: number, anim: PlayerAnimState, moveSpeed?: number) => void;
  dispose: () => void;
}

function buildClassicSkinCanvas(skin: ClassicSkinDef): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;

  // Base fill
  ctx.fillStyle = skin.skinTone;
  ctx.fillRect(0, 0, 64, 64);

  // Head region (top-left classic layout aesthetic)
  ctx.fillStyle = skin.hairColor;
  ctx.fillRect(0, 0, 32, 16);
  ctx.fillStyle = skin.skinTone;
  ctx.fillRect(8, 8, 8, 8); // face front
  ctx.fillStyle = skin.hairColor;
  ctx.fillRect(8, 8, 8, 2); // bangs
  ctx.fillRect(8, 10, 1, 2);
  ctx.fillRect(15, 10, 1, 2);
  // Eyes
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(9, 11, 2, 1);
  ctx.fillRect(13, 11, 2, 1);
  ctx.fillStyle = skin.eyeColor;
  ctx.fillRect(10, 11, 1, 1);
  ctx.fillRect(13, 11, 1, 1);
  // Subtle mouth
  ctx.fillStyle = '#9a654a';
  ctx.fillRect(11, 14, 2, 1);

  // Torso (x:16..40, y:16..32)
  ctx.fillStyle = skin.shirtColor;
  ctx.fillRect(16, 16, 24, 16);
  ctx.fillStyle = skin.accentColor;
  ctx.fillRect(20, 16, 8, 2);
  ctx.fillRect(23, 18, 2, 12);
  // Pattern accents
  if (skin.pattern === 'ranger' || skin.pattern === 'miner' || skin.pattern === 'pilot') {
    ctx.fillStyle = skin.shoeColor;
    ctx.fillRect(20, 29, 8, 2);
    ctx.fillStyle = skin.accentColor;
    ctx.fillRect(23, 29, 2, 2);
  } else if (skin.pattern === 'guardian' || skin.pattern === 'ember') {
    ctx.fillStyle = skin.accentColor;
    ctx.fillRect(20, 21, 8, 1);
    ctx.fillRect(20, 25, 8, 1);
  }

  // Arms
  ctx.fillStyle = skin.sleeveColor;
  ctx.fillRect(40, 16, 16, 10);
  ctx.fillStyle = skin.skinTone;
  ctx.fillRect(40, 26, 16, 6);

  // Legs
  ctx.fillStyle = skin.pantsColor;
  ctx.fillRect(0, 16, 16, 12);
  ctx.fillStyle = skin.shoeColor;
  ctx.fillRect(0, 28, 16, 4);

  return c;
}

function makeMat(color: string, opts?: Partial<THREE.MeshStandardMaterialParameters>) {
  return new THREE.MeshStandardMaterial({
    color: new THREE.Color(color),
    roughness: 0.78,
    metalness: 0.06,
    ...opts,
  });
}

function makeBox(
  w: number,
  h: number,
  d: number,
  mat: THREE.Material,
  x = 0,
  y = 0,
  z = 0
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  m.renderOrder = 1;
  return m;
}

function createFaceCanvasTexture(skinTone: string, eyeColor = '#1e293b'): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 16;
  c.height = 16;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = skinTone;
  ctx.fillRect(0, 0, 16, 16);

  // Subtle shading cheeks
  ctx.fillStyle = 'rgba(215, 110, 90, 0.16)';
  ctx.fillRect(2, 10, 2, 2);
  ctx.fillRect(12, 10, 2, 2);

  // Eyes
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(3, 6, 3, 2);
  ctx.fillRect(10, 6, 3, 2);
  ctx.fillStyle = eyeColor;
  ctx.fillRect(4, 6, 2, 2);
  ctx.fillRect(10, 6, 2, 2);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(4, 6, 1, 1);
  ctx.fillRect(10, 6, 1, 1);

  // Brows
  ctx.fillStyle = 'rgba(30, 20, 15, 0.45)';
  ctx.fillRect(3, 4, 3, 1);
  ctx.fillRect(10, 4, 3, 1);

  // Gentle smile
  ctx.fillStyle = 'rgba(80, 42, 30, 0.55)';
  ctx.fillRect(6, 11, 4, 1);

  const tex = new THREE.CanvasTexture(c);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function drawNameTag(
  canvas: HTMLCanvasElement,
  username: string,
  speaking: boolean,
  muted: boolean,
  role: string
) {
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const badge =
    role === 'owner' ? '★ ' : role === 'moderator' ? '◆ ' : speaking ? '● ' : muted ? '× ' : '';
  const text = `${badge}${username}`;
  ctx.font = '700 28px "Oxanium", "Plus Jakarta Sans", sans-serif';
  const metrics = ctx.measureText(text);
  const w = Math.min(canvas.width - 8, Math.max(96, metrics.width + 32));
  const h = 46;
  const x = (canvas.width - w) / 2;
  const y = (canvas.height - h) / 2;

  ctx.fillStyle = 'rgba(10, 15, 22, 0.72)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 8);
  ctx.fill();

  if (speaking) {
    ctx.strokeStyle = 'rgba(74, 222, 128, 0.9)';
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle =
    role === 'owner'
      ? '#fde047'
      : role === 'moderator'
        ? '#7dd3fc'
        : speaking
          ? '#86efac'
          : '#f8fafc';
  ctx.fillText(text, canvas.width / 2, canvas.height / 2 + 1);
}

function disposeGroupContents(group: THREE.Group) {
  group.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) {
      mesh.geometry.dispose();
    }
    if (mesh.material) {
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) {
        const sm = m as THREE.MeshStandardMaterial;
        if (sm.map) sm.map.dispose();
        m.dispose();
      }
    }
  });
  group.clear();
}

export function createPlayerModel(initialAppearance?: PlayerAppearancePayload): PlayerModelHandle {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  // Pivots matching classic Minecraft/BLOCKVERSE voxel scale (~1.8 units tall)
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 1.38, 0);
  bodyPivot.add(headPivot);

  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 1.05, 0);
  bodyPivot.add(torsoPivot);

  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(-0.34, 1.32, 0);
  bodyPivot.add(leftArmPivot);

  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(0.34, 1.32, 0);
  bodyPivot.add(rightArmPivot);

  const leftLegPivot = new THREE.Group();
  leftLegPivot.position.set(-0.125, 0.72, 0);
  bodyPivot.add(leftLegPivot);

  const rightLegPivot = new THREE.Group();
  rightLegPivot.position.set(0.125, 0.72, 0);
  bodyPivot.add(rightLegPivot);

  const backPivot = new THREE.Group();
  backPivot.position.set(0, 1.08, -0.14);
  bodyPivot.add(backPivot);

  const heldItemGroup = new THREE.Group();
  heldItemGroup.position.set(0, -0.55, 0.16);
  rightArmPivot.add(heldItemGroup);
  const heldMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.16, 0.16, 0.16),
    new THREE.MeshStandardMaterial({ color: '#4ade80', roughness: 0.5 })
  );
  heldMesh.visible = false;
  heldItemGroup.add(heldMesh);
  let heldCustomModel: THREE.Group | null = null;
  let heldCustomKey = '';

  // Special orbiting aura group
  let auraGroup: THREE.Group | null = null;
  let haloMesh: THREE.Mesh | null = null;
  let capePivot: THREE.Group | null = null;

  // Floating username tag
  const nameCanvas = document.createElement('canvas');
  nameCanvas.width = 512;
  nameCanvas.height = 72;
  const nameTexture = new THREE.CanvasTexture(nameCanvas);
  nameTexture.colorSpace = THREE.SRGBColorSpace;
  const nameSprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: nameTexture, transparent: true, depthTest: false })
  );
  nameSprite.scale.set(1.9, 0.27, 1);
  nameSprite.position.set(0, 2.15, 0);
  nameSprite.renderOrder = 20;
  nameSprite.visible = false;
  root.add(nameSprite);

  let animTime = Math.random() * 10;
  let currentLabel = '';
  let currentSpeaking = false;
  let currentMuted = false;
  let currentRole = 'member';
  let lastActionPhase = 0;

  function clearParts() {
    // Detach heldItemGroup before disposing arm geometry so shared 3D item models are never disposed
    if (heldItemGroup.parent === rightArmPivot) {
      rightArmPivot.remove(heldItemGroup);
    }
    disposeGroupContents(headPivot);
    disposeGroupContents(torsoPivot);
    disposeGroupContents(leftArmPivot);
    disposeGroupContents(rightArmPivot);
    disposeGroupContents(leftLegPivot);
    disposeGroupContents(rightLegPivot);
    disposeGroupContents(backPivot);
    rightArmPivot.add(heldItemGroup);
    auraGroup = null;
    haloMesh = null;
    capePivot = null;
  }

  function setAppearance(appearance: PlayerAppearancePayload) {
    clearParts();

    if (appearance.mode === 'classic') {
      const skin = getClassicSkinById(appearance.skinId);
      const canvas = buildClassicSkinCanvas(skin);
      const skinTex = new THREE.CanvasTexture(canvas);
      skinTex.magFilter = THREE.NearestFilter;
      skinTex.minFilter = THREE.NearestFilter;
      skinTex.colorSpace = THREE.SRGBColorSpace;

      const skinMat = makeMat(skin.skinTone);
      const faceTex = createFaceCanvasTexture(skin.skinTone, skin.eyeColor);
      const headMats = [
        skinMat,
        skinMat,
        makeMat(skin.hairColor),
        skinMat,
        new THREE.MeshStandardMaterial({ map: faceTex, roughness: 0.78 }),
        makeMat(skin.hairColor),
      ];
      const headMesh = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.46, 0.46), headMats);
      headMesh.position.set(0, 0.23, 0);
      headMesh.castShadow = true;
      headPivot.add(headMesh);

      // Classic hair cap overlay
      headPivot.add(makeBox(0.49, 0.14, 0.49, makeMat(skin.hairColor), 0, 0.42, 0));
      headPivot.add(makeBox(0.49, 0.34, 0.1, makeMat(skin.hairColor), 0, 0.26, -0.21));

      // Torso with accent stripe
      torsoPivot.add(makeBox(0.48, 0.66, 0.24, makeMat(skin.shirtColor)));
      torsoPivot.add(makeBox(0.12, 0.62, 0.255, makeMat(skin.accentColor), 0, 0, 0));
      torsoPivot.add(makeBox(0.49, 0.08, 0.255, makeMat(skin.shoeColor), 0, -0.22, 0));

      // Arms
      const armMat = makeMat(skin.sleeveColor);
      const handMat = makeMat(skin.skinTone);
      leftArmPivot.add(makeBox(0.2, 0.44, 0.2, armMat, 0, -0.22, 0));
      leftArmPivot.add(makeBox(0.195, 0.22, 0.195, handMat, 0, -0.52, 0));
      rightArmPivot.add(makeBox(0.2, 0.44, 0.2, armMat, 0, -0.22, 0));
      rightArmPivot.add(makeBox(0.195, 0.22, 0.195, handMat, 0, -0.52, 0));

      // Legs
      const pantMat = makeMat(skin.pantsColor);
      const shoeMat = makeMat(skin.shoeColor);
      leftLegPivot.add(makeBox(0.22, 0.56, 0.22, pantMat, 0, -0.28, 0));
      leftLegPivot.add(makeBox(0.23, 0.16, 0.25, shoeMat, 0, -0.64, 0.015));
      rightLegPivot.add(makeBox(0.22, 0.56, 0.22, pantMat, 0, -0.28, 0));
      rightLegPivot.add(makeBox(0.23, 0.16, 0.25, shoeMat, 0, -0.64, 0.015));

      skinTex.dispose();
      return;
    }

    // ---- Custom BLOCKVERSE modular 3D clothing system (13 categories) ----
    const tone = appearance.skinTone || '#f0c49b';
    const skinMat = makeMat(tone);
    const faceTex = createFaceCanvasTexture(tone, '#1e293b');
    const headMats = [
      skinMat,
      skinMat,
      skinMat,
      skinMat,
      new THREE.MeshStandardMaterial({ map: faceTex, roughness: 0.78 }),
      skinMat,
    ];
    const headMesh = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.46, 0.46), headMats);
    headMesh.position.set(0, 0.23, 0);
    headMesh.castShadow = true;
    headPivot.add(headMesh);

    const hair = getCosmeticById(appearance.hairstyle);
    const headwear = getCosmeticById(appearance.headwear);
    const faceAcc = getCosmeticById(appearance.faceAccessory);
    const shirt = getCosmeticById(appearance.shirt);
    const jacket = getCosmeticById(appearance.jacket);
    const hoodie = getCosmeticById(appearance.hoodie);
    const trousers = getCosmeticById(appearance.trousers);
    const shorts = getCosmeticById(appearance.shorts);
    const shoes = getCosmeticById(appearance.shoes);
    const boots = getCosmeticById(appearance.boots);
    const backAcc = getCosmeticById(appearance.backAccessory);
    const specialAcc = getCosmeticById(appearance.specialAccessory);

    // 1. Hairstyles
    if (hair) {
      const hMat = makeMat(hair.primaryColor);
      const hAccent = hair.secondaryColor ? makeMat(hair.secondaryColor) : hMat;
      headPivot.add(makeBox(0.49, 0.11, 0.49, hMat, 0, 0.43, 0));
      headPivot.add(makeBox(0.49, 0.12, 0.12, hMat, 0, 0.38, 0.19));
      headPivot.add(makeBox(0.49, 0.32, 0.1, hMat, 0, 0.26, -0.2));
      if (hair.style === 'spiky') {
        headPivot.add(makeBox(0.14, 0.16, 0.16, hAccent, -0.11, 0.52, 0.04));
        headPivot.add(makeBox(0.14, 0.2, 0.18, hAccent, 0.04, 0.54, 0.02));
        headPivot.add(makeBox(0.13, 0.15, 0.15, hAccent, 0.14, 0.5, -0.04));
      } else if (hair.style === 'long') {
        headPivot.add(makeBox(0.1, 0.42, 0.36, hMat, -0.26, 0.12, -0.06));
        headPivot.add(makeBox(0.1, 0.42, 0.36, hMat, 0.26, 0.12, -0.06));
        headPivot.add(makeBox(0.48, 0.28, 0.12, hMat, 0, -0.02, -0.22));
      } else if (hair.style === 'bun') {
        headPivot.add(makeBox(0.2, 0.18, 0.2, hMat, 0, 0.56, -0.08));
      } else if (hair.style === 'ponytail') {
        headPivot.add(makeBox(0.16, 0.34, 0.14, hMat, 0, 0.16, -0.3));
      }
    }

    // 2. Headwear
    if (headwear) {
      const m1 = makeMat(headwear.primaryColor);
      const m2 = makeMat(headwear.secondaryColor || headwear.primaryColor);
      const acc = makeMat(headwear.accentColor || '#fef08a', {
        emissive: new THREE.Color(headwear.accentColor || '#000000'),
        emissiveIntensity: headwear.style === 'hardhat' ? 0.8 : 0.2,
      });
      if (headwear.style === 'cap') {
        headPivot.add(makeBox(0.51, 0.15, 0.51, m1, 0, 0.43, 0));
        headPivot.add(makeBox(0.42, 0.045, 0.24, m2, 0, 0.36, 0.31));
      } else if (headwear.style === 'beanie') {
        headPivot.add(makeBox(0.52, 0.2, 0.52, m1, 0, 0.44, 0));
        headPivot.add(makeBox(0.54, 0.09, 0.54, m2, 0, 0.36, 0));
        headPivot.add(makeBox(0.14, 0.12, 0.14, m2, 0, 0.57, 0));
      } else if (headwear.style === 'hardhat') {
        headPivot.add(makeBox(0.54, 0.18, 0.54, m1, 0, 0.44, 0));
        headPivot.add(makeBox(0.58, 0.05, 0.62, m1, 0, 0.35, 0.04));
        headPivot.add(makeBox(0.14, 0.11, 0.08, acc, 0, 0.43, 0.29));
      } else if (headwear.style === 'crown') {
        const gm = makeMat(headwear.primaryColor, { metalness: 0.72, roughness: 0.25 });
        headPivot.add(makeBox(0.52, 0.08, 0.52, gm, 0, 0.46, 0));
        for (let i = -1; i <= 1; i++) {
          headPivot.add(makeBox(0.1, 0.14, 0.06, gm, i * 0.16, 0.55, 0.23));
          headPivot.add(makeBox(0.1, 0.12, 0.06, gm, i * 0.16, 0.54, -0.23));
        }
        headPivot.add(makeBox(0.08, 0.08, 0.04, acc, 0, 0.47, 0.27));
      } else if (headwear.style === 'hood') {
        headPivot.add(makeBox(0.54, 0.52, 0.52, m1, 0, 0.26, -0.02));
        headPivot.add(makeBox(0.56, 0.1, 0.1, m2, 0, 0.46, 0.21));
      }
    }

    // 3. Face Accessories
    if (faceAcc) {
      const m1 = makeMat(faceAcc.primaryColor, { roughness: 0.28, metalness: 0.45 });
      const lens = makeMat(faceAcc.accentColor || '#38bdf8', {
        roughness: 0.15,
        metalness: 0.25,
        transparent: faceAcc.style === 'visor',
        opacity: faceAcc.style === 'visor' ? 0.78 : 1,
        emissive: new THREE.Color(faceAcc.accentColor || '#000000'),
        emissiveIntensity: faceAcc.style === 'visor' ? 0.45 : 0.05,
      });
      if (faceAcc.style === 'glasses') {
        headPivot.add(makeBox(0.49, 0.03, 0.04, m1, 0, 0.26, 0.24));
        headPivot.add(makeBox(0.16, 0.09, 0.04, m1, -0.11, 0.25, 0.245));
        headPivot.add(makeBox(0.16, 0.09, 0.04, m1, 0.11, 0.25, 0.245));
      } else if (faceAcc.style === 'goggles') {
        headPivot.add(makeBox(0.5, 0.05, 0.5, m1, 0, 0.34, 0));
        headPivot.add(makeBox(0.15, 0.12, 0.08, lens, -0.11, 0.33, 0.25));
        headPivot.add(makeBox(0.15, 0.12, 0.08, lens, 0.11, 0.33, 0.25));
      } else if (faceAcc.style === 'mask') {
        headPivot.add(makeBox(0.49, 0.18, 0.49, m1, 0, 0.09, 0.01));
        headPivot.add(makeBox(0.42, 0.04, 0.04, makeMat(faceAcc.secondaryColor || '#4ade80'), 0, 0.15, 0.245));
      } else if (faceAcc.style === 'visor') {
        headPivot.add(makeBox(0.5, 0.14, 0.08, lens, 0, 0.25, 0.24));
        headPivot.add(makeBox(0.51, 0.04, 0.5, m1, 0, 0.26, 0));
      }
    }

    // 4-6. Torso (Shirt base + optional Hoodie + optional Jacket outer layer)
    const shirtColor = shirt?.primaryColor || '#334155';
    const shirtSec = shirt?.secondaryColor || '#1e293b';
    torsoPivot.add(makeBox(0.48, 0.66, 0.24, makeMat(shirtColor)));
    torsoPivot.add(makeBox(0.18, 0.09, 0.255, makeMat(shirtSec), 0, 0.28, 0));

    // Default bare arms + shirt sleeves
    const sleeveMat = makeMat(shirtColor);
    leftArmPivot.add(makeBox(0.2, 0.28, 0.2, sleeveMat, 0, -0.14, 0));
    leftArmPivot.add(makeBox(0.19, 0.36, 0.19, skinMat, 0, -0.45, 0));
    rightArmPivot.add(makeBox(0.2, 0.28, 0.2, sleeveMat, 0, -0.14, 0));
    rightArmPivot.add(makeBox(0.19, 0.36, 0.19, skinMat, 0, -0.45, 0));

    if (hoodie) {
      const hm = makeMat(hoodie.primaryColor);
      const hs = makeMat(hoodie.secondaryColor || '#cbd5e1');
      torsoPivot.add(makeBox(0.52, 0.64, 0.28, hm, 0, 0, 0));
      torsoPivot.add(makeBox(0.32, 0.18, 0.04, hs, 0, -0.14, 0.145)); // front pocket
      torsoPivot.add(makeBox(0.03, 0.18, 0.03, hs, -0.07, 0.18, 0.15)); // drawstrings
      torsoPivot.add(makeBox(0.03, 0.18, 0.03, hs, 0.07, 0.18, 0.15));
      torsoPivot.add(makeBox(0.44, 0.18, 0.18, hm, 0, 0.26, -0.14)); // resting hood
      leftArmPivot.add(makeBox(0.225, 0.48, 0.225, hm, 0, -0.24, 0));
      rightArmPivot.add(makeBox(0.225, 0.48, 0.225, hm, 0, -0.24, 0));
    }

    if (jacket) {
      const jm = makeMat(jacket.primaryColor, { roughness: 0.62 });
      const js = makeMat(jacket.secondaryColor || '#fde68a');
      // Open-front jacket panels so shirt peeks underneath
      torsoPivot.add(makeBox(0.19, 0.66, 0.3, jm, -0.17, 0, 0));
      torsoPivot.add(makeBox(0.19, 0.66, 0.3, jm, 0.17, 0, 0));
      torsoPivot.add(makeBox(0.53, 0.66, 0.12, jm, 0, 0, -0.1));
      if (jacket.style === 'bomber' || jacket.style === 'parka') {
        torsoPivot.add(makeBox(0.48, 0.1, 0.32, js, 0, 0.3, 0)); // fur/fleece collar
      }
      leftArmPivot.add(makeBox(0.24, 0.5, 0.24, jm, 0, -0.25, 0));
      rightArmPivot.add(makeBox(0.24, 0.5, 0.24, jm, 0, -0.25, 0));
    }

    // 7-8. Legs (Trousers or Shorts)
    const legTopColor = shorts ? shorts.primaryColor : trousers?.primaryColor || '#334155';
    const legAccent = shorts ? shorts.secondaryColor : trousers?.secondaryColor;
    const legMat = makeMat(legTopColor);
    if (shorts) {
      leftLegPivot.add(makeBox(0.23, 0.34, 0.23, legMat, 0, -0.17, 0));
      leftLegPivot.add(makeBox(0.2, 0.26, 0.2, skinMat, 0, -0.45, 0));
      rightLegPivot.add(makeBox(0.23, 0.34, 0.23, legMat, 0, -0.17, 0));
      rightLegPivot.add(makeBox(0.2, 0.26, 0.2, skinMat, 0, -0.45, 0));
    } else {
      leftLegPivot.add(makeBox(0.23, 0.56, 0.23, legMat, 0, -0.28, 0));
      rightLegPivot.add(makeBox(0.23, 0.56, 0.23, legMat, 0, -0.28, 0));
      if (legAccent && trousers?.style === 'cargo') {
        leftLegPivot.add(makeBox(0.05, 0.16, 0.14, makeMat(legAccent), -0.125, -0.25, 0));
        rightLegPivot.add(makeBox(0.05, 0.16, 0.14, makeMat(legAccent), 0.125, -0.25, 0));
      }
      if (legAccent && trousers?.style === 'armored') {
        leftLegPivot.add(makeBox(0.25, 0.1, 0.25, makeMat(legAccent), 0, -0.28, 0));
        rightLegPivot.add(makeBox(0.25, 0.1, 0.25, makeMat(legAccent), 0, -0.28, 0));
      }
    }

    // 9-10. Feet (Boots override Shoes visually)
    const foot = boots || shoes;
    if (foot) {
      const fm = makeMat(foot.primaryColor);
      const fa = makeMat(foot.accentColor || foot.primaryColor);
      const isTall = Boolean(boots);
      const h = isTall ? 0.26 : 0.16;
      const yPos = isTall ? -0.59 : -0.64;
      leftLegPivot.add(makeBox(0.245, h, 0.27, fm, 0, yPos, 0.02));
      leftLegPivot.add(makeBox(0.25, 0.045, 0.28, fa, 0, -0.7, 0.02));
      rightLegPivot.add(makeBox(0.245, h, 0.27, fm, 0, yPos, 0.02));
      rightLegPivot.add(makeBox(0.25, 0.045, 0.28, fa, 0, -0.7, 0.02));
    } else {
      leftLegPivot.add(makeBox(0.21, 0.15, 0.23, skinMat, 0, -0.64, 0.01));
      rightLegPivot.add(makeBox(0.21, 0.15, 0.23, skinMat, 0, -0.64, 0.01));
    }

    // 11. Back Accessories
    if (backAcc) {
      const bm = makeMat(backAcc.primaryColor);
      const bs = makeMat(backAcc.secondaryColor || backAcc.accentColor || '#cbd5e1', {
        emissive:
          backAcc.style === 'jetpack' ? new THREE.Color(backAcc.accentColor || '#f59e0b') : new THREE.Color('#000000'),
        emissiveIntensity: backAcc.style === 'jetpack' ? 0.6 : 0,
      });
      if (backAcc.style === 'backpack') {
        backPivot.add(makeBox(0.38, 0.42, 0.18, bm, 0, 0.02, -0.09));
        backPivot.add(makeBox(0.32, 0.16, 0.06, bs, 0, -0.06, -0.19));
      } else if (backAcc.style === 'cape') {
        capePivot = new THREE.Group();
        capePivot.position.set(0, 0.28, -0.02);
        capePivot.add(makeBox(0.46, 0.92, 0.04, bm, 0, -0.46, -0.04));
        capePivot.add(makeBox(0.47, 0.08, 0.05, bs, 0, -0.88, -0.04));
        backPivot.add(capePivot);
      } else if (backAcc.style === 'wings') {
        const lw = new THREE.Group();
        lw.position.set(-0.08, 0.16, -0.03);
        lw.rotation.set(0.18, 0.25, -0.25);
        lw.add(makeBox(0.55, 0.22, 0.05, bm, -0.27, 0, 0));
        lw.add(makeBox(0.42, 0.1, 0.06, bs, -0.26, -0.08, 0));
        backPivot.add(lw);

        const rw = new THREE.Group();
        rw.position.set(0.08, 0.16, -0.03);
        rw.rotation.set(0.18, -0.25, 0.25);
        rw.add(makeBox(0.55, 0.22, 0.05, bm, 0.27, 0, 0));
        rw.add(makeBox(0.42, 0.1, 0.06, bs, 0.26, -0.08, 0));
        backPivot.add(rw);
      } else if (backAcc.style === 'quiver') {
        const q = makeBox(0.16, 0.46, 0.14, bm, 0.06, 0.06, -0.09);
        q.rotation.z = -0.35;
        backPivot.add(q);
        const f1 = makeBox(0.08, 0.12, 0.08, bs, 0.15, 0.3, -0.09);
        backPivot.add(f1);
      } else if (backAcc.style === 'jetpack') {
        backPivot.add(makeBox(0.16, 0.42, 0.16, bm, -0.14, 0.04, -0.09));
        backPivot.add(makeBox(0.16, 0.42, 0.16, bm, 0.14, 0.04, -0.09));
        backPivot.add(makeBox(0.12, 0.08, 0.12, bs, -0.14, -0.2, -0.09));
        backPivot.add(makeBox(0.12, 0.08, 0.12, bs, 0.14, -0.2, -0.09));
      }
    }

    // 12. Special Accessories
    if (specialAcc) {
      const sm = makeMat(specialAcc.primaryColor);
      const sa = makeMat(specialAcc.accentColor || specialAcc.primaryColor, {
        emissive: new THREE.Color(specialAcc.accentColor || specialAcc.primaryColor),
        emissiveIntensity: specialAcc.style === 'halo' || specialAcc.style === 'aura' ? 0.75 : 0,
      });
      if (specialAcc.style === 'scarf') {
        torsoPivot.add(makeBox(0.52, 0.1, 0.32, sm, 0, 0.32, 0));
        torsoPivot.add(makeBox(0.13, 0.34, 0.05, sm, 0.13, 0.14, 0.165));
      } else if (specialAcc.style === 'pauldrons') {
        leftArmPivot.add(makeBox(0.28, 0.12, 0.28, sm, 0, 0.02, 0));
        leftArmPivot.add(makeBox(0.29, 0.04, 0.29, sa, 0, 0.08, 0));
        rightArmPivot.add(makeBox(0.28, 0.12, 0.28, sm, 0, 0.02, 0));
        rightArmPivot.add(makeBox(0.29, 0.04, 0.29, sa, 0, 0.08, 0));
      } else if (specialAcc.style === 'halo') {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.03, 8, 24), sa);
        ring.rotation.x = Math.PI / 2;
        ring.position.set(0, 0.68, 0);
        haloMesh = ring;
        headPivot.add(ring);
      } else if (specialAcc.style === 'aura') {
        auraGroup = new THREE.Group();
        auraGroup.position.set(0, 1.0, 0);
        for (let i = 0; i < 4; i++) {
          const ang = (i / 4) * Math.PI * 2;
          const mote = new THREE.Mesh(new THREE.OctahedronGeometry(0.065), sa);
          mote.position.set(Math.cos(ang) * 0.62, Math.sin(i * 1.3) * 0.25, Math.sin(ang) * 0.62);
          auraGroup.add(mote);
        }
        torsoPivot.add(auraGroup);
      }
    }
  }

  function setUsername(username: string, speaking = false, muted = false, role = 'member') {
    if (
      username === currentLabel &&
      speaking === currentSpeaking &&
      muted === currentMuted &&
      role === currentRole
    ) {
      return;
    }
    currentLabel = username;
    currentSpeaking = speaking;
    currentMuted = muted;
    currentRole = role;
    drawNameTag(nameCanvas, username || 'Player', speaking, muted, role);
    nameTexture.needsUpdate = true;
    nameSprite.visible = Boolean(username);
  }

  function setNameVisible(visible: boolean) {
    nameSprite.visible = visible && Boolean(currentLabel);
  }

  function setHeldItemColor(hex: string | null) {
    if (heldCustomModel) {
      heldItemGroup.remove(heldCustomModel);
      heldCustomModel = null;
      heldCustomKey = '';
    }
    if (!hex) {
      heldMesh.visible = false;
      return;
    }
    heldMesh.visible = true;
    (heldMesh.material as THREE.MeshStandardMaterial).color.set(hex);
  }

  function setHeldItem(itemId: ItemId | null, crossbowLoaded = false) {
    const nextKey = itemId === null ? '' : `${String(itemId)}:${crossbowLoaded ? 1 : 0}`;
    if (nextKey === heldCustomKey) return;
    heldCustomKey = nextKey;
    if (heldCustomModel) {
      heldItemGroup.remove(heldCustomModel);
      heldCustomModel = null;
    }
    heldMesh.visible = false;
    if (itemId === null) return;
    const model = createHeldItemModel(itemId, 'third', { crossbowLoaded });
    heldCustomModel = model;
    heldItemGroup.add(model);
  }

  function updateAnimation(dt: number, anim: PlayerAnimState, moveSpeed = 1) {
    animTime += dt;
    const damp = Math.min(1, dt * 12);

    let targetBodyY = 0;
    let targetBodyRotX = 0;
    let targetBodyRotZ = 0;
    let targetHeadRotX = 0;
    let targetHeadRotZ = 0;
    let targetLArmX = 0;
    let targetRArmX = 0;
    let targetLArmZ = 0;
    let targetRArmZ = 0;
    let targetLLegX = 0;
    let targetRLegX = 0;
    let targetCapeX = 0.08;

    const spd = Math.max(0.6, Math.min(2.2, moveSpeed));

    switch (anim) {
      case 'idle': {
        const b = Math.sin(animTime * 2.1);
        targetLArmZ = -0.05 - b * 0.03;
        targetRArmZ = 0.05 + b * 0.03;
        targetLArmX = b * 0.03;
        targetRArmX = -b * 0.03;
        targetCapeX = 0.06 + Math.abs(b) * 0.04;
        break;
      }
      case 'walk': {
        const ph = animTime * 7.2 * spd;
        const s = Math.sin(ph);
        targetLLegX = s * 0.65;
        targetRLegX = -s * 0.65;
        targetLArmX = -s * 0.55;
        targetRArmX = s * 0.55;
        targetBodyY = Math.abs(Math.cos(ph)) * 0.04;
        targetCapeX = 0.22 + Math.abs(s) * 0.14;
        break;
      }
      case 'run': {
        const ph = animTime * 11.4 * spd;
        const s = Math.sin(ph);
        targetLLegX = s * 0.98;
        targetRLegX = -s * 0.98;
        targetLArmX = -s * 0.92;
        targetRArmX = s * 0.92;
        targetBodyRotX = 0.16;
        targetBodyY = Math.abs(Math.cos(ph)) * 0.08;
        targetCapeX = 0.6 + Math.abs(s) * 0.22;
        break;
      }
      case 'jump': {
        targetLLegX = -0.35;
        targetRLegX = 0.28;
        targetLArmX = -0.45;
        targetRArmX = -0.3;
        targetLArmZ = -0.35;
        targetRArmZ = 0.35;
        targetCapeX = 0.72;
        break;
      }
      case 'swim': {
        const ph = animTime * 6.5;
        targetBodyRotX = 1.25;
        targetBodyY = 0.35;
        targetLArmX = -1.6 + Math.sin(ph) * 0.7;
        targetRArmX = -1.6 + Math.cos(ph) * 0.7;
        targetLLegX = Math.sin(ph * 1.4) * 0.45;
        targetRLegX = -Math.sin(ph * 1.4) * 0.45;
        targetHeadRotX = -0.9;
        targetCapeX = 0.25;
        break;
      }
      case 'sneak': {
        const ph = animTime * 5;
        const s = Math.sin(ph) * Math.min(1, moveSpeed);
        targetBodyY = -0.18;
        targetBodyRotX = 0.28;
        targetHeadRotX = -0.22;
        targetLLegX = s * 0.35;
        targetRLegX = -s * 0.35;
        targetLArmX = -0.2 - s * 0.25;
        targetRArmX = -0.2 + s * 0.25;
        targetCapeX = 0.24;
        break;
      }
      case 'mine': {
        lastActionPhase += dt * 13.5;
        targetRArmX = -1.25 + Math.sin(lastActionPhase) * 0.95;
        targetRArmZ = 0.18;
        targetBodyRotX = 0.08 + Math.sin(lastActionPhase) * 0.08;
        break;
      }
      case 'place': {
        lastActionPhase += dt * 12;
        targetRArmX = -0.95 + Math.sin(lastActionPhase) * 0.45;
        targetRArmZ = -0.15;
        break;
      }
      case 'attack': {
        lastActionPhase += dt * 16;
        targetRArmX = -1.5 + Math.sin(lastActionPhase) * 1.25;
        targetLArmX = -0.3;
        targetBodyRotX = 0.14;
        break;
      }
      case 'hurt': {
        targetBodyRotX = -0.22;
        targetBodyRotZ = Math.sin(animTime * 40) * 0.12;
        targetLArmZ = -0.45;
        targetRArmZ = 0.45;
        break;
      }
      case 'death': {
        targetBodyRotZ = Math.PI * 0.48;
        targetBodyY = -0.58;
        targetLArmX = 0.2;
        targetRArmX = -0.2;
        break;
      }
      case 'wave': {
        targetRArmX = -2.45;
        targetRArmZ = 0.45 + Math.sin(animTime * 11) * 0.38;
        targetHeadRotZ = Math.sin(animTime * 5) * 0.08;
        targetLArmZ = -0.08;
        break;
      }
      case 'portal_fly': {
        // High-speed streamlined forward interdimensional flight posture
        const s = Math.max(0.25, Math.min(1.6, moveSpeed));
        const flutter = Math.sin(animTime * (7.5 + s * 4.5));
        const sway = Math.cos(animTime * 3.1);
        targetBodyRotX = 1.24 + s * 0.12;
        targetBodyRotZ = sway * 0.09;
        targetBodyY = Math.sin(animTime * 4.2) * 0.06;
        targetHeadRotX = -1.08 - s * 0.05;
        targetHeadRotZ = -sway * 0.04;
        // One arm angled slightly forward/aerodynamic, other swept smoothly along slipstream
        targetLArmX = -2.65 + flutter * 0.06;
        targetRArmX = 0.48 - flutter * 0.08;
        targetLArmZ = -0.22 - sway * 0.05;
        targetRArmZ = 0.28 + sway * 0.05;
        // Trailing legs with gentle wind kick
        targetLLegX = 0.18 + flutter * 0.09;
        targetRLegX = 0.34 - flutter * 0.09;
        // Cape & back accessory streaming flat behind the pitched torso (1.24 + ~0.2 ≈ horizontal)
        targetCapeX = 0.18 + s * 0.08 + Math.abs(flutter) * 0.12;
        break;
      }
    }

    bodyPivot.position.y += (targetBodyY - bodyPivot.position.y) * damp;
    bodyPivot.rotation.x += (targetBodyRotX - bodyPivot.rotation.x) * damp;
    bodyPivot.rotation.z += (targetBodyRotZ - bodyPivot.rotation.z) * damp;
    headPivot.rotation.x += (targetHeadRotX - headPivot.rotation.x) * damp;
    headPivot.rotation.z += (targetHeadRotZ - headPivot.rotation.z) * damp;
    leftArmPivot.rotation.x += (targetLArmX - leftArmPivot.rotation.x) * damp;
    rightArmPivot.rotation.x += (targetRArmX - rightArmPivot.rotation.x) * damp;
    leftArmPivot.rotation.z += (targetLArmZ - leftArmPivot.rotation.z) * damp;
    rightArmPivot.rotation.z += (targetRArmZ - rightArmPivot.rotation.z) * damp;
    leftLegPivot.rotation.x += (targetLLegX - leftLegPivot.rotation.x) * damp;
    rightLegPivot.rotation.x += (targetRLegX - rightLegPivot.rotation.x) * damp;

    if (capePivot) {
      capePivot.rotation.x += (targetCapeX - capePivot.rotation.x) * damp;
    }
    if (haloMesh) {
      haloMesh.position.y = 0.68 + Math.sin(animTime * 3) * 0.04;
      haloMesh.rotation.z += dt * 0.7;
    }
    if (auraGroup) {
      auraGroup.rotation.y += dt * 1.4;
    }
  }

  function dispose() {
    if (heldCustomModel) {
      heldItemGroup.remove(heldCustomModel);
      heldCustomModel = null;
    }
    clearParts();
    nameTexture.dispose();
    nameSprite.material.dispose();
    heldMesh.geometry.dispose();
    (heldMesh.material as THREE.Material).dispose();
  }

  if (initialAppearance) {
    setAppearance(initialAppearance);
  }

  return {
    root,
    setAppearance,
    setUsername,
    setNameVisible,
    setHeldItemColor,
    setHeldItem,
    updateAnimation,
    dispose,
  };
}
