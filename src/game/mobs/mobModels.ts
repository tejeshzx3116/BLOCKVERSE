import * as THREE from 'three';
import { MobProfile, MobSpeciesId } from './mobRegistry';
import {
  getChargedAuraTexture,
  getMobBodyTexture,
  getMobFaceTexture,
  getPaletteForMob,
} from './mobSkins';

export type MobAnimAction =
  | 'idle'
  | 'walk'
  | 'run'
  | 'hop'
  | 'swim'
  | 'climb'
  | 'sit'
  | 'sleep'
  | 'graze'
  | 'flap'
  | 'roll'
  | 'ram'
  | 'bow_draw'
  | 'fuse_swell'
  | 'pounce'
  | 'rear_up'
  | 'fly';

export interface MobRig {
  root: THREE.Group;
  visualRoot: THREE.Group;
  body: THREE.Object3D;
  head: THREE.Object3D;
  legs: THREE.Object3D[];
  arms: THREE.Object3D[];
  wings: THREE.Object3D[];
  tail?: THREE.Object3D;
  ears?: THREE.Object3D[];
  orbitGroup?: THREE.Group;
  collarMesh?: THREE.Mesh;
  saddleMesh?: THREE.Mesh;
  woolMesh?: THREE.Mesh;
  chargedAuraMesh?: THREE.Mesh;
  chargedAuraTex?: THREE.CanvasTexture;
  burnFlame?: THREE.Group;
  magmaLayers?: THREE.Mesh[];
  materials: THREE.MeshStandardMaterial[];
  faceMaterial?: THREE.MeshStandardMaterial;
  baseHeadY: number;
  baseBodyY: number;
  spiderLegBaseYaw: number[];
  isSpider: boolean;
}

function makeMat(
  colorOrHex: string | number,
  map?: THREE.CanvasTexture,
  opts?: {
    roughness?: number;
    metalness?: number;
    transparent?: boolean;
    opacity?: number;
    emissive?: string;
    emissiveIntensity?: number;
  }
): THREE.MeshStandardMaterial {
  const emissiveColor = opts?.emissive ? new THREE.Color(opts.emissive) : new THREE.Color(0x000000);
  const emissiveIntensity = opts?.emissiveIntensity ?? 0;
  const mat = new THREE.MeshStandardMaterial({
    color: map ? 0xffffff : colorOrHex,
    map: map ?? null,
    roughness: opts?.roughness ?? 0.86,
    metalness: opts?.metalness ?? 0.04,
    transparent: opts?.transparent ?? false,
    opacity: opts?.opacity ?? 1,
    emissive: emissiveColor,
    emissiveIntensity,
  });
  mat.userData.baseEmissiveHex = emissiveColor.getHex();
  mat.userData.baseEmissiveIntensity = emissiveIntensity;
  return mat;
}

function makeBoxWithFace(
  w: number,
  h: number,
  d: number,
  bodyMat: THREE.MeshStandardMaterial,
  faceMat: THREE.MeshStandardMaterial
): THREE.Mesh {
  // Three.js BoxGeometry material order: +x, -x, +y, -y, +z (front), -z
  return new THREE.Mesh(new THREE.BoxGeometry(w, h, d), [
    bodyMat,
    bodyMat,
    bodyMat,
    bodyMat,
    faceMat,
    bodyMat,
  ]);
}

function addBurnFlames(parent: THREE.Group, yOffset: number): THREE.Group {
  const flame = new THREE.Group();
  const f1 = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 0.52, 0.42),
    new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.72 })
  );
  const f2 = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, 0.44, 0.28),
    new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.82 })
  );
  f2.position.y = 0.08;
  flame.add(f1, f2);
  flame.position.y = yOffset;
  flame.visible = false;
  parent.add(flame);
  return flame;
}

/**
 * Builds a complete composite multi-part Three.js skeletal rig pivoted cleanly at bottom-center (y = 0).
 */
export function buildMobRig(
  profile: MobProfile,
  variant: string,
  markVariant?: string,
  isBaby = false
): MobRig {
  const species = profile.id;
  const pal = getPaletteForMob(species, variant);
  const bodyTex = getMobBodyTexture(species, variant, markVariant, false);
  const faceTex = getMobFaceTexture(species, variant, 'normal');

  const bodyMat = makeMat(pal.body, bodyTex);
  const headBaseMat = makeMat(pal.head, bodyTex);
  const faceMat = makeMat(pal.head, faceTex, {
    emissive: pal.emissive,
    emissiveIntensity: pal.emissive ? 0.55 : 0,
  });
  const legMat = makeMat(pal.legs);
  const accentMat = makeMat(pal.accent);
  const snoutMat = makeMat(pal.snout);

  const materials: THREE.MeshStandardMaterial[] = [
    bodyMat,
    headBaseMat,
    faceMat,
    legMat,
    accentMat,
    snoutMat,
  ];

  const root = new THREE.Group();
  const visualRoot = new THREE.Group();
  root.add(visualRoot);

  const legs: THREE.Object3D[] = [];
  const arms: THREE.Object3D[] = [];
  const wings: THREE.Object3D[] = [];
  const ears: THREE.Object3D[] = [];
  let tail: THREE.Object3D | undefined;
  let collarMesh: THREE.Mesh | undefined;
  let saddleMesh: THREE.Mesh | undefined;
  let woolMesh: THREE.Mesh | undefined;
  let chargedAuraMesh: THREE.Mesh | undefined;
  let chargedAuraTex: THREE.CanvasTexture | undefined;
  let magmaLayers: THREE.Mesh[] | undefined;
  let burnFlame: THREE.Group | undefined;
  const spiderLegBaseYaw: number[] = [];
  let isSpider = false;

  let bodyObj: THREE.Object3D = new THREE.Group();
  let headObj: THREE.Object3D = new THREE.Group();
  let baseBodyY = 0.7;
  let baseHeadY = 0.9;

  const makeLeg = (w: number, h: number, d: number, x: number, y: number, z: number, mat = legMat) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, z);
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.y = -h / 2;
    pivot.add(mesh);
    visualRoot.add(pivot);
    legs.push(pivot);
    return pivot;
  };

  switch (profile.archetype) {
    // =========================================================================
    // QUADRUPEDS: Cow, Sheep, Pig
    // =========================================================================
    case 'quadruped': {
      const isPig = species === 'pig';
      const isSheep = species === 'sheep';
      const legH = isPig ? 0.36 : 0.54;
      const bodyW = isPig ? 0.56 : 0.68;
      const bodyH = isPig ? 0.46 : 0.54;
      const bodyL = isPig ? 0.88 : 1.08;
      baseBodyY = legH + bodyH / 2;

      const bodyGroup = new THREE.Group();
      bodyGroup.position.set(0, baseBodyY, 0);
      const torso = new THREE.Mesh(
        new THREE.BoxGeometry(bodyW, bodyH, bodyL),
        isSheep ? makeMat('#e3c5af') : bodyMat
      );
      bodyGroup.add(torso);

      if (isSheep) {
        // Detachable outer fluffy wool coat (hidden when sheared!)
        woolMesh = new THREE.Mesh(
          new THREE.BoxGeometry(bodyW + 0.14, bodyH + 0.14, bodyL + 0.1),
          bodyMat
        );
        bodyGroup.add(woolMesh);
      }
      if (species === 'cow') {
        const udder = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.1, 0.32), makeMat('#e9b5bd'));
        udder.position.set(0, -bodyH / 2 - 0.03, -0.18);
        bodyGroup.add(udder);
      }
      visualRoot.add(bodyGroup);
      bodyObj = bodyGroup;

      // Head
      baseHeadY = isPig ? legH + 0.28 : legH + 0.42;
      const headGroup = new THREE.Group();
      headGroup.position.set(0, baseHeadY, bodyL / 2 + 0.18);
      const headMesh = makeBoxWithFace(
        isPig ? 0.46 : 0.44,
        isPig ? 0.44 : 0.44,
        isPig ? 0.46 : 0.46,
        isSheep ? makeMat('#e3c7b2') : headBaseMat,
        faceMat
      );
      headGroup.add(headMesh);

      if (isPig) {
        const snout = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.1), snoutMat);
        snout.position.set(0, -0.06, 0.25);
        headGroup.add(snout);
      } else if (species === 'cow') {
        // Curved cow horns
        const hornMat = makeMat('#d6d3cb');
        materials.push(hornMat);
        for (const sx of [-1, 1]) {
          const horn = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.22, 0.08), hornMat);
          horn.position.set(sx * 0.23, 0.22, -0.02);
          horn.rotation.z = sx * -0.25;
          headGroup.add(horn);
        }
      }
      visualRoot.add(headGroup);
      headObj = headGroup;

      const lx = bodyW * 0.32;
      const lz = bodyL * 0.34;
      makeLeg(0.2, legH, 0.2, -lx, legH, lz);
      makeLeg(0.2, legH, 0.2, lx, legH, lz);
      makeLeg(0.2, legH, 0.2, -lx, legH, -lz);
      makeLeg(0.2, legH, 0.2, lx, legH, -lz);
      break;
    }

    // =========================================================================
    // HORSE (Tall slender legs, arched neck, mane, snout, tail, optional saddle)
    // =========================================================================
    case 'horse': {
      const legH = 0.86;
      baseBodyY = legH + 0.32;
      const bodyGroup = new THREE.Group();
      bodyGroup.position.set(0, baseBodyY, 0);
      const torso = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.62, 1.38), bodyMat);
      bodyGroup.add(torso);

      // Saddle (visible once tamed!)
      const saddleMat = makeMat('#7c3f1c');
      materials.push(saddleMat);
      saddleMesh = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.14, 0.56), saddleMat);
      saddleMesh.position.set(0, 0.3, -0.04);
      saddleMesh.visible = false;
      bodyGroup.add(saddleMesh);

      // Tail
      const tailPivot = new THREE.Group();
      tailPivot.position.set(0, 0.14, -0.7);
      const tailMesh = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.62, 0.16), accentMat);
      tailMesh.position.y = -0.28;
      tailPivot.rotation.x = 0.32;
      tailPivot.add(tailMesh);
      bodyGroup.add(tailPivot);
      tail = tailPivot;

      visualRoot.add(bodyGroup);
      bodyObj = bodyGroup;

      // Arched neck + head + ears + mane
      baseHeadY = legH + 0.54;
      const neckHead = new THREE.Group();
      neckHead.position.set(0, baseHeadY, 0.56);
      const neck = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.68, 0.38), bodyMat);
      neck.position.set(0, 0.22, 0.08);
      neck.rotation.x = 0.38;
      neckHead.add(neck);

      const mane = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.66, 0.14), accentMat);
      mane.position.set(0, 0.28, -0.08);
      mane.rotation.x = 0.38;
      neckHead.add(mane);

      const head = makeBoxWithFace(0.36, 0.34, 0.44, headBaseMat, faceMat);
      head.position.set(0, 0.54, 0.28);
      neckHead.add(head);

      const muzzle = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.24, 0.32), snoutMat);
      muzzle.position.set(0, 0.47, 0.54);
      neckHead.add(muzzle);

      for (const sx of [-1, 1]) {
        const ear = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.2, 0.08), headBaseMat);
        ear.position.set(sx * 0.12, 0.76, 0.16);
        neckHead.add(ear);
        ears.push(ear);
      }

      visualRoot.add(neckHead);
      headObj = neckHead;

      const sockMat = markVariant === 'white_socks' ? makeMat('#f1efe9') : legMat;
      if (sockMat !== legMat) materials.push(sockMat);
      makeLeg(0.2, legH, 0.2, -0.22, legH, 0.52, sockMat);
      makeLeg(0.2, legH, 0.2, 0.22, legH, 0.52, sockMat);
      makeLeg(0.2, legH, 0.2, -0.22, legH, -0.52, sockMat);
      makeLeg(0.2, legH, 0.2, 0.22, legH, -0.52, sockMat);
      break;
    }

    // =========================================================================
    // CHICKEN (Compact plump bird, flapping wings, yellow beak, red wattle)
    // =========================================================================
    case 'chicken': {
      baseBodyY = 0.44;
      const bodyGroup = new THREE.Group();
      bodyGroup.position.set(0, baseBodyY, 0);
      const torso = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.34, 0.48), bodyMat);
      bodyGroup.add(torso);

      // Left & right flapping wings
      for (const sx of [-1, 1]) {
        const wPivot = new THREE.Group();
        wPivot.position.set(sx * 0.2, 0.08, 0);
        const wing = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.24, 0.36), bodyMat);
        wing.position.y = -0.1;
        wPivot.add(wing);
        bodyGroup.add(wPivot);
        wings.push(wPivot);
      }
      visualRoot.add(bodyGroup);
      bodyObj = bodyGroup;

      baseHeadY = 0.66;
      const headGroup = new THREE.Group();
      headGroup.position.set(0, baseHeadY, 0.24);
      const head = makeBoxWithFace(0.24, 0.3, 0.24, headBaseMat, faceMat);
      headGroup.add(head);
      const beak = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.09, 0.14), snoutMat);
      beak.position.set(0, -0.02, 0.16);
      headGroup.add(beak);
      const wattle = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.11, 0.09), accentMat);
      wattle.position.set(0, -0.11, 0.13);
      headGroup.add(wattle);
      visualRoot.add(headGroup);
      headObj = headGroup;

      makeLeg(0.08, 0.28, 0.08, -0.1, 0.28, 0.02);
      makeLeg(0.08, 0.28, 0.08, 0.1, 0.28, 0.02);
      break;
    }

    // =========================================================================
    // RABBIT (Compact body, long upright ears, fluffy tail, big hind legs)
    // =========================================================================
    case 'rabbit': {
      baseBodyY = 0.24;
      const bodyGroup = new THREE.Group();
      bodyGroup.position.set(0, baseBodyY, 0);
      const torso = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.28, 0.46), bodyMat);
      bodyGroup.add(torso);
      const pom = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.14), accentMat);
      pom.position.set(0, 0.02, -0.26);
      bodyGroup.add(pom);
      tail = pom;
      visualRoot.add(bodyGroup);
      bodyObj = bodyGroup;

      baseHeadY = 0.4;
      const headGroup = new THREE.Group();
      headGroup.position.set(0, baseHeadY, 0.24);
      const head = makeBoxWithFace(0.26, 0.24, 0.28, headBaseMat, faceMat);
      headGroup.add(head);
      for (const sx of [-1, 1]) {
        const ear = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.28, 0.06), headBaseMat);
        ear.position.set(sx * 0.08, 0.22, -0.04);
        ear.rotation.z = sx * -0.12;
        headGroup.add(ear);
        ears.push(ear);
      }
      visualRoot.add(headGroup);
      headObj = headGroup;

      makeLeg(0.1, 0.18, 0.1, -0.11, 0.18, 0.14);
      makeLeg(0.1, 0.18, 0.1, 0.11, 0.18, 0.14);
      makeLeg(0.12, 0.18, 0.22, -0.12, 0.18, -0.14);
      makeLeg(0.12, 0.18, 0.22, 0.12, 0.18, -0.14);
      break;
    }

    // =========================================================================
    // WOLF (Mane ruff, pointed ears, snout, collar when tamed, expressive tail)
    // =========================================================================
    case 'wolf': {
      const legH = 0.44;
      baseBodyY = legH + 0.22;
      const bodyGroup = new THREE.Group();
      bodyGroup.position.set(0, baseBodyY, 0);
      const torso = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.38, 0.62), bodyMat);
      torso.position.z = -0.08;
      bodyGroup.add(torso);
      const mane = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.44, 0.34), bodyMat);
      mane.position.set(0, 0.02, 0.26);
      bodyGroup.add(mane);

      // Collar (shown when tamed!)
      const collarMat = makeMat('#ef4444');
      materials.push(collarMat);
      collarMesh = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.4, 0.1), collarMat);
      collarMesh.position.set(0, 0.02, 0.42);
      collarMesh.visible = false;
      bodyGroup.add(collarMesh);

      const tailPivot = new THREE.Group();
      tailPivot.position.set(0, 0.08, -0.39);
      const tailMesh = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.13, 0.44), bodyMat);
      tailMesh.position.z = -0.2;
      tailPivot.add(tailMesh);
      bodyGroup.add(tailPivot);
      tail = tailPivot;

      visualRoot.add(bodyGroup);
      bodyObj = bodyGroup;

      baseHeadY = legH + 0.26;
      const headGroup = new THREE.Group();
      headGroup.position.set(0, baseHeadY, 0.52);
      const head = makeBoxWithFace(0.36, 0.34, 0.34, headBaseMat, faceMat);
      headGroup.add(head);
      const snout = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.16, 0.22), snoutMat);
      snout.position.set(0, -0.07, 0.24);
      headGroup.add(snout);
      for (const sx of [-1, 1]) {
        const ear = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.14, 0.07), headBaseMat);
        ear.position.set(sx * 0.12, 0.22, -0.02);
        headGroup.add(ear);
        ears.push(ear);
      }
      visualRoot.add(headGroup);
      headObj = headGroup;

      makeLeg(0.14, legH, 0.14, -0.15, legH, 0.28);
      makeLeg(0.14, legH, 0.14, 0.15, legH, 0.28);
      makeLeg(0.14, legH, 0.14, -0.15, legH, -0.28);
      makeLeg(0.14, legH, 0.14, 0.15, legH, -0.28);
      break;
    }

    // =========================================================================
    // FOX (Low agile body, big bushy white-tipped tail, pointed ears & muzzle)
    // =========================================================================
    case 'fox': {
      const legH = 0.28;
      baseBodyY = legH + 0.18;
      const bodyGroup = new THREE.Group();
      bodyGroup.position.set(0, baseBodyY, 0);
      const torso = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.32, 0.68), bodyMat);
      bodyGroup.add(torso);

      const tailPivot = new THREE.Group();
      tailPivot.position.set(0, 0.02, -0.34);
      const tailBase = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.22, 0.34), bodyMat);
      tailBase.position.z = -0.17;
      const tailTip = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.22, 0.22), accentMat);
      tailTip.position.z = -0.43;
      tailPivot.add(tailBase, tailTip);
      bodyGroup.add(tailPivot);
      tail = tailPivot;

      visualRoot.add(bodyGroup);
      bodyObj = bodyGroup;

      baseHeadY = legH + 0.22;
      const headGroup = new THREE.Group();
      headGroup.position.set(0, baseHeadY, 0.44);
      const head = makeBoxWithFace(0.38, 0.3, 0.34, headBaseMat, faceMat);
      headGroup.add(head);
      const muzzle = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.13, 0.2), snoutMat);
      muzzle.position.set(0, -0.07, 0.22);
      headGroup.add(muzzle);
      for (const sx of [-1, 1]) {
        const ear = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.14, 0.07), legMat);
        ear.position.set(sx * 0.13, 0.2, 0.0);
        headGroup.add(ear);
        ears.push(ear);
      }
      visualRoot.add(headGroup);
      headObj = headGroup;

      makeLeg(0.11, legH, 0.11, -0.12, legH, 0.24);
      makeLeg(0.11, legH, 0.11, 0.12, legH, 0.24);
      makeLeg(0.11, legH, 0.11, -0.12, legH, -0.24);
      makeLeg(0.11, legH, 0.11, 0.12, legH, -0.24);
      break;
    }

    // =========================================================================
    // CAT (Slender feline, long curved tail, pointed ears, collar on tame)
    // =========================================================================
    case 'cat': {
      const legH = 0.3;
      baseBodyY = legH + 0.16;
      const bodyGroup = new THREE.Group();
      bodyGroup.position.set(0, baseBodyY, 0);
      const torso = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.28, 0.64), bodyMat);
      bodyGroup.add(torso);

      const collarMat = makeMat('#ef4444');
      materials.push(collarMat);
      collarMesh = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.28, 0.08), collarMat);
      collarMesh.position.set(0, 0.02, 0.31);
      collarMesh.visible = false;
      bodyGroup.add(collarMesh);

      const tailPivot = new THREE.Group();
      tailPivot.position.set(0, 0.08, -0.32);
      const t1 = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.44), bodyMat);
      t1.position.set(0, 0.1, -0.18);
      t1.rotation.x = 0.55;
      tailPivot.add(t1);
      bodyGroup.add(tailPivot);
      tail = tailPivot;

      visualRoot.add(bodyGroup);
      bodyObj = bodyGroup;

      baseHeadY = legH + 0.22;
      const headGroup = new THREE.Group();
      headGroup.position.set(0, baseHeadY, 0.4);
      const head = makeBoxWithFace(0.28, 0.25, 0.26, headBaseMat, faceMat);
      headGroup.add(head);
      const nose = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.1, 0.08), snoutMat);
      nose.position.set(0, -0.05, 0.15);
      headGroup.add(nose);
      for (const sx of [-1, 1]) {
        const ear = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.09, 0.07), headBaseMat);
        ear.position.set(sx * 0.09, 0.16, 0);
        headGroup.add(ear);
        ears.push(ear);
      }
      visualRoot.add(headGroup);
      headObj = headGroup;

      makeLeg(0.1, legH, 0.1, -0.1, legH, 0.22);
      makeLeg(0.1, legH, 0.1, 0.1, legH, 0.22);
      makeLeg(0.1, legH, 0.1, -0.1, legH, -0.22);
      makeLeg(0.1, legH, 0.1, 0.1, legH, -0.22);
      break;
    }

    // =========================================================================
    // POLAR BEAR (Heavy broad torso, thick white legs, stout muzzle)
    // =========================================================================
    case 'polar_bear': {
      const legH = 0.56;
      baseBodyY = legH + 0.42;
      const bodyGroup = new THREE.Group();
      bodyGroup.position.set(0, baseBodyY, 0);
      const rear = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.8, 0.92), bodyMat);
      rear.position.z = -0.22;
      const front = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.76, 0.72), bodyMat);
      front.position.set(0, -0.02, 0.48);
      bodyGroup.add(rear, front);
      visualRoot.add(bodyGroup);
      bodyObj = bodyGroup;

      baseHeadY = legH + 0.48;
      const headGroup = new THREE.Group();
      headGroup.position.set(0, baseHeadY, 0.98);
      const head = makeBoxWithFace(0.5, 0.46, 0.48, headBaseMat, faceMat);
      headGroup.add(head);
      const muzzle = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.22, 0.24), snoutMat);
      muzzle.position.set(0, -0.08, 0.3);
      headGroup.add(muzzle);
      for (const sx of [-1, 1]) {
        const ear = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.08), headBaseMat);
        ear.position.set(sx * 0.22, 0.24, -0.04);
        headGroup.add(ear);
      }
      visualRoot.add(headGroup);
      headObj = headGroup;

      makeLeg(0.28, legH, 0.28, -0.32, legH, 0.54);
      makeLeg(0.28, legH, 0.28, 0.32, legH, 0.54);
      makeLeg(0.3, legH, 0.3, -0.34, legH, -0.42);
      makeLeg(0.3, legH, 0.3, 0.34, legH, -0.42);
      break;
    }

    // =========================================================================
    // PANDA (Round chubby torso, black/brown shoulder band, round ears)
    // =========================================================================
    case 'panda': {
      const legH = 0.44;
      baseBodyY = legH + 0.42;
      const bodyGroup = new THREE.Group();
      bodyGroup.position.set(0, baseBodyY, 0);
      const torso = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.78, 1.18), bodyMat);
      bodyGroup.add(torso);
      visualRoot.add(bodyGroup);
      bodyObj = bodyGroup;

      baseHeadY = legH + 0.46;
      const headGroup = new THREE.Group();
      headGroup.position.set(0, baseHeadY, 0.74);
      const head = makeBoxWithFace(0.62, 0.54, 0.54, headBaseMat, faceMat);
      headGroup.add(head);
      for (const sx of [-1, 1]) {
        const ear = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.09), accentMat);
        ear.position.set(sx * 0.28, 0.28, -0.04);
        headGroup.add(ear);
      }
      visualRoot.add(headGroup);
      headObj = headGroup;

      makeLeg(0.26, legH, 0.26, -0.28, legH, 0.4);
      makeLeg(0.26, legH, 0.26, 0.28, legH, 0.4);
      makeLeg(0.26, legH, 0.26, -0.28, legH, -0.4);
      makeLeg(0.26, legH, 0.26, 0.28, legH, -0.4);
      break;
    }

    // =========================================================================
    // GOAT (Cream wool body, curved horns, goatee beard, horizontal pupils)
    // =========================================================================
    case 'goat': {
      const legH = 0.5;
      baseBodyY = legH + 0.3;
      const bodyGroup = new THREE.Group();
      bodyGroup.position.set(0, baseBodyY, 0);
      const torso = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.54, 0.96), bodyMat);
      bodyGroup.add(torso);
      visualRoot.add(bodyGroup);
      bodyObj = bodyGroup;

      baseHeadY = legH + 0.52;
      const headGroup = new THREE.Group();
      headGroup.position.set(0, baseHeadY, 0.56);
      const head = makeBoxWithFace(0.36, 0.46, 0.54, headBaseMat, faceMat);
      head.rotation.x = 0.24;
      headGroup.add(head);
      const beard = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.2, 0.12), bodyMat);
      beard.position.set(0, -0.28, 0.18);
      headGroup.add(beard);
      if (!isBaby) {
        for (const sx of [-1, 1]) {
          const horn = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.36, 0.09), accentMat);
          horn.position.set(sx * 0.11, 0.34, -0.08);
          horn.rotation.x = -0.3;
          headGroup.add(horn);
        }
      }
      visualRoot.add(headGroup);
      headObj = headGroup;

      makeLeg(0.16, legH, 0.16, -0.18, legH, 0.34);
      makeLeg(0.16, legH, 0.16, 0.18, legH, 0.34);
      makeLeg(0.16, legH, 0.16, -0.18, legH, -0.34);
      makeLeg(0.16, legH, 0.16, 0.18, legH, -0.34);
      break;
    }

    // =========================================================================
    // BIPED ZOMBIES & ZOMBIE VILLAGERS
    // =========================================================================
    case 'biped_zombie':
    case 'biped_villager': {
      const isVillager = profile.archetype === 'biped_villager';
      const legH = 0.72;
      const torsoH = 0.72;
      baseBodyY = legH + torsoH / 2;

      const torso = new THREE.Mesh(new THREE.BoxGeometry(0.5, torsoH, 0.28), bodyMat);
      torso.position.y = baseBodyY;
      visualRoot.add(torso);
      bodyObj = torso;

      baseHeadY = legH + torsoH + (isVillager ? 0.3 : 0.25);
      const headGroup = new THREE.Group();
      headGroup.position.set(0, baseHeadY, 0);
      const head = makeBoxWithFace(
        0.5,
        isVillager ? 0.6 : 0.5,
        0.5,
        headBaseMat,
        faceMat
      );
      headGroup.add(head);
      if (isVillager) {
        // Iconic Minecraft villager nose!
        const nose = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.24, 0.14), snoutMat);
        nose.position.set(0, -0.12, 0.3);
        headGroup.add(nose);
      }
      visualRoot.add(headGroup);
      headObj = headGroup;

      // Outstretched zombie arms
      const armSkinMat = makeMat(pal.head);
      materials.push(armSkinMat);
      for (const sx of [-1, 1]) {
        const armPivot = new THREE.Group();
        armPivot.position.set(sx * 0.36, legH + torsoH - 0.1, 0);
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.68, 0.22), armSkinMat);
        arm.position.y = -0.28;
        armPivot.rotation.x = -Math.PI * 0.42;
        armPivot.add(arm);
        visualRoot.add(armPivot);
        arms.push(armPivot);
      }

      makeLeg(0.22, legH, 0.22, -0.13, legH, 0);
      makeLeg(0.22, legH, 0.22, 0.13, legH, 0);
      if (profile.burnsInSunlight) {
        burnFlame = addBurnFlames(visualRoot, 1.35);
      }
      break;
    }

    // =========================================================================
    // BIPED SKELETONS (Skeleton, Stray, Bogged, Wither Skeleton)
    // =========================================================================
    case 'biped_skeleton': {
      const isWither = species === 'wither_skeleton';
      const tallScale = isWither ? 1.22 : 1.0;
      const legH = 0.74 * tallScale;
      const torsoH = 0.72 * tallScale;
      baseBodyY = legH + torsoH / 2;

      const torso = new THREE.Mesh(
        new THREE.BoxGeometry(0.46 * tallScale, torsoH, 0.24 * tallScale),
        bodyMat
      );
      torso.position.y = baseBodyY;
      visualRoot.add(torso);
      bodyObj = torso;

      baseHeadY = legH + torsoH + 0.25 * tallScale;
      const headGroup = new THREE.Group();
      headGroup.position.set(0, baseHeadY, 0);
      const head = makeBoxWithFace(
        0.48 * tallScale,
        0.48 * tallScale,
        0.48 * tallScale,
        headBaseMat,
        faceMat
      );
      headGroup.add(head);

      // Bogged red & brown mushrooms growing from skull (Bedrock 1.21!)
      if (species === 'bogged') {
        const redMush = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.18), makeMat('#b91c1c'));
        redMush.position.set(0.16, 0.3, 0.04);
        const brownMush = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, 0.16), makeMat('#7c5334'));
        brownMush.position.set(-0.14, 0.28, -0.06);
        headGroup.add(redMush, brownMush);
      }
      visualRoot.add(headGroup);
      headObj = headGroup;

      // Thin bony arms + Bow (Skeleton/Stray/Bogged) or Stone Sword (Wither Skeleton)
      for (const sx of [-1, 1]) {
        const armPivot = new THREE.Group();
        armPivot.position.set(sx * 0.3 * tallScale, legH + torsoH - 0.1, 0);
        const boneArm = new THREE.Mesh(
          new THREE.BoxGeometry(0.12 * tallScale, 0.68 * tallScale, 0.12 * tallScale),
          legMat
        );
        boneArm.position.y = -0.3 * tallScale;
        armPivot.add(boneArm);

        if (sx === 1) {
          if (isWither) {
            const swordBlade = new THREE.Mesh(
              new THREE.BoxGeometry(0.08, 0.82, 0.12),
              makeMat('#4b5563')
            );
            swordBlade.position.set(0, -0.58, 0.36);
            swordBlade.rotation.x = Math.PI * 0.35;
            armPivot.add(swordBlade);
          } else {
            // Visible 3D Bow held forward
            const bowWood = makeMat('#7c5328');
            const bowStr = makeMat('#e2e8f0');
            materials.push(bowWood, bowStr);
            const bowArc = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.66, 0.09), bowWood);
            bowArc.position.set(0, -0.52, 0.22);
            const bowString = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.62, 0.03), bowStr);
            bowString.position.set(0, -0.52, 0.12);
            armPivot.add(bowArc, bowString);
          }
        }
        visualRoot.add(armPivot);
        arms.push(armPivot);
      }

      makeLeg(0.13 * tallScale, legH, 0.13 * tallScale, -0.13 * tallScale, legH, 0);
      makeLeg(0.13 * tallScale, legH, 0.13 * tallScale, 0.13 * tallScale, legH, 0);
      if (profile.burnsInSunlight) {
        burnFlame = addBurnFlames(visualRoot, 1.45);
      }
      break;
    }

    // =========================================================================
    // SPIDER & CAVE SPIDER (Authentic 3-segment body + 8 jointed legs)
    // =========================================================================
    case 'spider': {
      isSpider = true;
      const scale = species === 'cave_spider' || species === 'crawler' ? 0.68 : 1.0;
      baseBodyY = 0.44 * scale;

      const bodyGroup = new THREE.Group();
      bodyGroup.position.set(0, baseBodyY, 0);

      const thorax = new THREE.Mesh(
        new THREE.BoxGeometry(0.46 * scale, 0.36 * scale, 0.42 * scale),
        bodyMat
      );
      thorax.position.set(0, 0, 0.05 * scale);
      bodyGroup.add(thorax);

      const abdomen = new THREE.Mesh(
        new THREE.BoxGeometry(0.68 * scale, 0.46 * scale, 0.78 * scale),
        bodyMat
      );
      abdomen.position.set(0, 0.04 * scale, -0.52 * scale);
      bodyGroup.add(abdomen);
      visualRoot.add(bodyGroup);
      bodyObj = bodyGroup;

      baseHeadY = 0.44 * scale;
      const headGroup = new THREE.Group();
      headGroup.position.set(0, baseHeadY, 0.44 * scale);
      const head = makeBoxWithFace(0.48 * scale, 0.44 * scale, 0.46 * scale, headBaseMat, faceMat);
      headGroup.add(head);
      visualRoot.add(headGroup);
      headObj = headGroup;

      const legAngles = [0.68, 0.24, -0.22, -0.66];
      const legZ = [0.22, 0.09, -0.04, -0.17];
      for (let side = 0; side < 2; side++) {
        const s = side === 0 ? -1 : 1;
        for (let i = 0; i < 4; i++) {
          const hip = new THREE.Group();
          hip.position.set(s * 0.22 * scale, 0.42 * scale, legZ[i] * scale);
          const baseYaw = s * legAngles[i];
          hip.rotation.y = baseYaw;

          const upper = new THREE.Mesh(
            new THREE.BoxGeometry(0.5 * scale, 0.095 * scale, 0.095 * scale),
            legMat
          );
          upper.position.set(s * 0.23 * scale, 0.1 * scale, 0);
          upper.rotation.z = s * 0.42;

          const lower = new THREE.Mesh(
            new THREE.BoxGeometry(0.64 * scale, 0.085 * scale, 0.085 * scale),
            legMat
          );
          lower.position.set(s * 0.62 * scale, -0.14 * scale, 0);
          lower.rotation.z = s * -0.92;

          hip.add(upper, lower);
          visualRoot.add(hip);
          legs.push(hip);
          spiderLegBaseYaw.push(baseYaw);
        }
      }
      break;
    }

    // =========================================================================
    // CREEPER & CHARGED CREEPER (Tall green camo body, 4 short legs, aura shell)
    // =========================================================================
    case 'creeper': {
      const legH = 0.4;
      const torsoH = 0.82;
      baseBodyY = legH + torsoH / 2;

      const torso = new THREE.Mesh(new THREE.BoxGeometry(0.5, torsoH, 0.28), bodyMat);
      torso.position.y = baseBodyY;
      visualRoot.add(torso);
      bodyObj = torso;

      baseHeadY = legH + torsoH + 0.25;
      const headGroup = new THREE.Group();
      headGroup.position.set(0, baseHeadY, 0);
      const head = makeBoxWithFace(0.5, 0.5, 0.5, headBaseMat, faceMat);
      headGroup.add(head);
      visualRoot.add(headGroup);
      headObj = headGroup;

      // Iconic Creeper 4-foot cluster (front pair & back pair)
      makeLeg(0.22, legH, 0.22, -0.13, legH, 0.22);
      makeLeg(0.22, legH, 0.22, 0.13, legH, 0.22);
      makeLeg(0.22, legH, 0.22, -0.13, legH, -0.22);
      makeLeg(0.22, legH, 0.22, 0.13, legH, -0.22);

      if (species === 'charged_creeper') {
        chargedAuraTex = getChargedAuraTexture();
        const auraMat = new THREE.MeshBasicMaterial({
          map: chargedAuraTex,
          transparent: true,
          opacity: 0.72,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
        });
        chargedAuraMesh = new THREE.Mesh(new THREE.BoxGeometry(0.76, 1.88, 0.76), auraMat);
        chargedAuraMesh.position.y = 0.94;
        visualRoot.add(chargedAuraMesh);
      }
      break;
    }

    // =========================================================================
    // SLIME (Translucent outer jelly cube + opaque inner core + eyes/mouth)
    // =========================================================================
    case 'slime': {
      const size = profile.slimeTier === 3 ? 1.8 : profile.slimeTier === 2 ? 0.98 : 0.52;
      baseBodyY = size / 2;
      const cubeGroup = new THREE.Group();
      cubeGroup.position.y = baseBodyY;

      // Inner solid core with face
      const innerMat = makeMat(pal.bodyAlt, getMobBodyTexture(species, variant));
      const innerFaceMat = makeMat(pal.bodyAlt, faceTex);
      materials.push(innerMat, innerFaceMat);
      const core = makeBoxWithFace(size * 0.72, size * 0.72, size * 0.72, innerMat, innerFaceMat);
      cubeGroup.add(core);

      // Outer translucent bouncy jelly membrane
      const jellyMat = makeMat(pal.body, bodyTex, {
        transparent: true,
        opacity: 0.56,
        roughness: 0.28,
      });
      materials.push(jellyMat);
      const outer = new THREE.Mesh(new THREE.BoxGeometry(size, size, size), jellyMat);
      cubeGroup.add(outer);

      visualRoot.add(cubeGroup);
      bodyObj = cubeGroup;
      headObj = core;
      break;
    }

    // =========================================================================
    // MAGMA CUBE (Stacked volcanic slices that accordion apart when jumping!)
    // =========================================================================
    case 'magma_cube': {
      const size = profile.slimeTier === 3 ? 1.8 : profile.slimeTier === 2 ? 0.98 : 0.52;
      baseBodyY = size / 2;
      const cubeGroup = new THREE.Group();
      cubeGroup.position.y = baseBodyY;

      // Molten incandescent inner core
      const emberMat = makeMat('#f97316', undefined, {
        emissive: '#f97316',
        emissiveIntensity: 0.85,
        roughness: 0.35,
      });
      materials.push(emberMat);
      const core = new THREE.Mesh(new THREE.BoxGeometry(size * 0.58, size * 0.64, size * 0.58), emberMat);
      cubeGroup.add(core);

      // 6 horizontal stacked basalt layers that expand accordion-style in mid-air
      magmaLayers = [];
      const sliceCount = 6;
      const sliceH = size / sliceCount;
      for (let i = 0; i < sliceCount; i++) {
        const isEyeSlice = i === 3;
        const sliceMesh = isEyeSlice
          ? makeBoxWithFace(size, sliceH * 0.92, size, bodyMat, faceMat)
          : new THREE.Mesh(new THREE.BoxGeometry(size, sliceH * 0.92, size), bodyMat);
        sliceMesh.position.y = -size / 2 + sliceH * (i + 0.5);
        cubeGroup.add(sliceMesh);
        magmaLayers.push(sliceMesh);
      }

      visualRoot.add(cubeGroup);
      bodyObj = cubeGroup;
      headObj = core;
      break;
    }

    // =========================================================================
    // INFERNO CREATURE 1: CINDER STRIDER (tall stilt-walker with glowing back ridge)
    // =========================================================================
    case 'cinder_strider': {
      const legH = 1.05;
      baseBodyY = legH + 0.36;
      const bodyGroup = new THREE.Group();
      bodyGroup.position.set(0, baseBodyY, 0);
      const torso = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.72, 0.92), bodyMat);
      bodyGroup.add(torso);

      const coreGlowMat = makeMat('#f97316', undefined, {
        emissive: '#fb923c',
        emissiveIntensity: 0.9,
        roughness: 0.3,
      });
      materials.push(coreGlowMat);
      const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.24, 0.76), coreGlowMat);
      ridge.position.set(0, 0.42, 0);
      bodyGroup.add(ridge);
      visualRoot.add(bodyGroup);
      bodyObj = bodyGroup;

      baseHeadY = legH + 0.42;
      const headGroup = new THREE.Group();
      headGroup.position.set(0, baseHeadY, 0.56);
      headGroup.add(makeBoxWithFace(0.62, 0.54, 0.42, headBaseMat, faceMat));
      for (const sx of [-1, 1]) {
        const crest = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.28, 0.14), accentMat);
        crest.position.set(sx * 0.28, 0.32, -0.04);
        headGroup.add(crest);
      }
      visualRoot.add(headGroup);
      headObj = headGroup;

      makeLeg(0.22, legH, 0.24, -0.28, legH, 0.04);
      makeLeg(0.22, legH, 0.24, 0.28, legH, 0.04);
      break;
    }

    // =========================================================================
    // INFERNO CREATURE 2: ASH WRAITH (hovering horned soot spirit with tattered veil)
    // =========================================================================
    case 'ash_wraith': {
      baseBodyY = 1.02;
      const bodyGroup = new THREE.Group();
      bodyGroup.position.set(0, baseBodyY, 0);
      const robe = new THREE.Mesh(
        new THREE.BoxGeometry(0.56, 0.92, 0.38),
        makeMat(pal.body, bodyTex, { transparent: true, opacity: 0.88 })
      );
      bodyGroup.add(robe);
      for (const sx of [-1, 1]) {
        const wingPivot = new THREE.Group();
        wingPivot.position.set(sx * 0.32, 0.18, -0.08);
        const shroud = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.72, 0.44), accentMat);
        shroud.position.y = -0.24;
        wingPivot.add(shroud);
        bodyGroup.add(wingPivot);
        wings.push(wingPivot);
      }
      visualRoot.add(bodyGroup);
      bodyObj = bodyGroup;

      baseHeadY = 1.66;
      const headGroup = new THREE.Group();
      headGroup.position.set(0, baseHeadY, 0);
      headGroup.add(makeBoxWithFace(0.5, 0.52, 0.46, headBaseMat, faceMat));
      for (const sx of [-1, 1]) {
        const horn = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.34, 0.1), accentMat);
        horn.position.set(sx * 0.24, 0.32, 0);
        horn.rotation.z = sx * -0.35;
        headGroup.add(horn);
      }
      visualRoot.add(headGroup);
      headObj = headGroup;

      // Floating wisp arms
      for (const sx of [-1, 1]) {
        const armPivot = new THREE.Group();
        armPivot.position.set(sx * 0.4, 1.24, 0.08);
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.58, 0.16), legMat);
        arm.position.y = -0.24;
        armPivot.rotation.x = -0.55;
        armPivot.add(arm);
        visualRoot.add(armPivot);
        arms.push(armPivot);
      }
      break;
    }

    // =========================================================================
    // INFERNO CREATURE 3: EMBER STALKER (sleek glowing-spine quadruped predator)
    // =========================================================================
    case 'ember_stalker': {
      const legH = 0.48;
      baseBodyY = legH + 0.26;
      const bodyGroup = new THREE.Group();
      bodyGroup.position.set(0, baseBodyY, 0);
      const torso = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.42, 1.06), bodyMat);
      bodyGroup.add(torso);
      const finMat = makeMat('#f59e0b', undefined, { emissive: '#f59e0b', emissiveIntensity: 0.78 });
      materials.push(finMat);
      for (let i = 0; i < 3; i++) {
        const spine = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.2, 0.18), finMat);
        spine.position.set(0, 0.28, -0.32 + i * 0.32);
        bodyGroup.add(spine);
      }
      const tailPivot = new THREE.Group();
      tailPivot.position.set(0, 0.06, -0.54);
      const tMesh = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.56), finMat);
      tMesh.position.z = -0.26;
      tailPivot.add(tMesh);
      bodyGroup.add(tailPivot);
      tail = tailPivot;
      visualRoot.add(bodyGroup);
      bodyObj = bodyGroup;

      baseHeadY = legH + 0.34;
      const headGroup = new THREE.Group();
      headGroup.position.set(0, baseHeadY, 0.62);
      headGroup.add(makeBoxWithFace(0.42, 0.36, 0.42, headBaseMat, faceMat));
      const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.14, 0.26), snoutMat);
      jaw.position.set(0, -0.1, 0.26);
      headGroup.add(jaw);
      visualRoot.add(headGroup);
      headObj = headGroup;

      makeLeg(0.16, legH, 0.16, -0.2, legH, 0.38);
      makeLeg(0.16, legH, 0.16, 0.2, legH, 0.38);
      makeLeg(0.16, legH, 0.16, -0.2, legH, -0.38);
      makeLeg(0.16, legH, 0.16, 0.2, legH, -0.38);
      break;
    }

    // =========================================================================
    // INFERNO CREATURE 4: SULFUR HOPPER (ochre carapace amphibian-beetle)
    // =========================================================================
    case 'sulfur_hopper': {
      const legH = 0.28;
      baseBodyY = legH + 0.28;
      const bodyGroup = new THREE.Group();
      bodyGroup.position.set(0, baseBodyY, 0);
      bodyGroup.add(new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.46, 0.72), bodyMat));
      const sacMat = makeMat('#fef08a', undefined, { emissive: '#ca8a04', emissiveIntensity: 0.65 });
      materials.push(sacMat);
      for (const sx of [-1, 1]) {
        const sac = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.26), sacMat);
        sac.position.set(sx * 0.2, 0.26, -0.06);
        bodyGroup.add(sac);
      }
      visualRoot.add(bodyGroup);
      bodyObj = bodyGroup;

      baseHeadY = legH + 0.32;
      const headGroup = new THREE.Group();
      headGroup.position.set(0, baseHeadY, 0.4);
      headGroup.add(makeBoxWithFace(0.58, 0.36, 0.28, headBaseMat, faceMat));
      visualRoot.add(headGroup);
      headObj = headGroup;

      makeLeg(0.16, legH, 0.18, -0.3, legH, 0.2);
      makeLeg(0.16, legH, 0.18, 0.3, legH, 0.2);
      makeLeg(0.22, legH + 0.06, 0.3, -0.32, legH + 0.06, -0.2);
      makeLeg(0.22, legH + 0.06, 0.3, 0.32, legH + 0.06, -0.2);
      break;
    }

    // =========================================================================
    // INFERNO CREATURE 5: CRIMSON CRAWLER (armored crystal crustacean, 6 legs)
    // =========================================================================
    case 'crimson_crawler': {
      baseBodyY = 0.42;
      const bodyGroup = new THREE.Group();
      bodyGroup.position.set(0, baseBodyY, 0);
      bodyGroup.add(new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.42, 0.94), bodyMat));
      const crysMat = makeMat('#fb7185', undefined, { emissive: '#e11d48', emissiveIntensity: 0.8 });
      materials.push(crysMat);
      for (const [cx, cy, cz] of [[-0.22, 0.28, -0.1], [0.22, 0.34, 0.08], [0, 0.42, -0.28]]) {
        const sp = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.34, 0.16), crysMat);
        sp.position.set(cx, cy, cz);
        bodyGroup.add(sp);
      }
      visualRoot.add(bodyGroup);
      bodyObj = bodyGroup;

      baseHeadY = 0.42;
      const headGroup = new THREE.Group();
      headGroup.position.set(0, baseHeadY, 0.56);
      headGroup.add(makeBoxWithFace(0.54, 0.34, 0.32, headBaseMat, faceMat));
      for (const sx of [-1, 1]) {
        const claw = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 0.34), crysMat);
        claw.position.set(sx * 0.24, -0.06, 0.24);
        claw.rotation.y = sx * -0.25;
        headGroup.add(claw);
      }
      visualRoot.add(headGroup);
      headObj = headGroup;

      for (const lz of [0.28, 0, -0.28]) {
        makeLeg(0.26, 0.14, 0.14, -0.46, 0.32, lz);
        makeLeg(0.26, 0.14, 0.14, 0.46, 0.32, lz);
      }
      break;
    }

    // =========================================================================
    // INFERNO CREATURE 6: ABYSSAL RAY (bioluminescent gliding Infernal Ocean manta)
    // =========================================================================
    case 'abyssal_ray': {
      baseBodyY = 0.36;
      const bodyGroup = new THREE.Group();
      bodyGroup.position.set(0, baseBodyY, 0);
      bodyGroup.add(new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.18, 0.96), bodyMat));
      const finGlow = makeMat('#38bdf8', undefined, { emissive: '#0ea5e9', emissiveIntensity: 0.72 });
      materials.push(finGlow);
      for (const sx of [-1, 1]) {
        const wPivot = new THREE.Group();
        wPivot.position.set(sx * 0.34, 0, 0);
        const wing = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.08, 0.72), bodyMat);
        wing.position.x = sx * 0.36;
        const tip = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.09, 0.56), finGlow);
        tip.position.x = sx * 0.68;
        wPivot.add(wing, tip);
        bodyGroup.add(wPivot);
        wings.push(wPivot);
      }
      const tailPivot = new THREE.Group();
      tailPivot.position.set(0, 0, -0.48);
      const tMesh = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.92), finGlow);
      tMesh.position.z = -0.46;
      tailPivot.add(tMesh);
      bodyGroup.add(tailPivot);
      tail = tailPivot;
      visualRoot.add(bodyGroup);
      bodyObj = bodyGroup;

      baseHeadY = 0.38;
      const headGroup = new THREE.Group();
      headGroup.position.set(0, baseHeadY, 0.52);
      headGroup.add(makeBoxWithFace(0.5, 0.18, 0.24, headBaseMat, faceMat));
      visualRoot.add(headGroup);
      headObj = headGroup;
      break;
    }

    // =========================================================================
    // INFERNO CREATURE 7: FROSTBOUND WARDEN (towering rime-ice sentinel)
    // =========================================================================
    case 'frostbound_warden': {
      const legH = 0.88;
      const torsoH = 0.92;
      baseBodyY = legH + torsoH / 2;
      const torso = new THREE.Mesh(new THREE.BoxGeometry(0.84, torsoH, 0.48), bodyMat);
      torso.position.y = baseBodyY;
      visualRoot.add(torso);
      bodyObj = torso;

      const iceGlow = makeMat('#7dd3fc', undefined, { emissive: '#38bdf8', emissiveIntensity: 0.88 });
      materials.push(iceGlow);
      const core = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.34, 0.52), iceGlow);
      core.position.set(0, baseBodyY + 0.08, 0);
      visualRoot.add(core);

      baseHeadY = legH + torsoH + 0.3;
      const headGroup = new THREE.Group();
      headGroup.position.set(0, baseHeadY, 0);
      headGroup.add(makeBoxWithFace(0.56, 0.56, 0.52, headBaseMat, faceMat));
      for (const sx of [-1, 1]) {
        const crown = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.38, 0.14), iceGlow);
        crown.position.set(sx * 0.26, 0.34, 0);
        crown.rotation.z = sx * -0.18;
        headGroup.add(crown);
      }
      visualRoot.add(headGroup);
      headObj = headGroup;

      for (const sx of [-1, 1]) {
        const armPivot = new THREE.Group();
        armPivot.position.set(sx * 0.58, legH + torsoH - 0.12, 0);
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.96, 0.28), legMat);
        arm.position.y = -0.44;
        const pauldron = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.26, 0.36), iceGlow);
        pauldron.position.y = 0.14;
        armPivot.add(arm, pauldron);
        visualRoot.add(armPivot);
        arms.push(armPivot);
      }

      makeLeg(0.3, legH, 0.3, -0.22, legH, 0);
      makeLeg(0.3, legH, 0.3, 0.22, legH, 0);
      break;
    }

    // =========================================================================
    // APPROVED INFERNO ROSTER: FLAREX (hovering core + orbiting ember rods)
    // =========================================================================
    case 'flarex': {
      baseBodyY = 1.05;
      const coreGlow = makeMat('#f59e0b', undefined, { emissive: '#fb923c', emissiveIntensity: 1.05 });
      const rodGlow = makeMat('#fef08a', undefined, { emissive: '#f59e0b', emissiveIntensity: 0.92 });
      const ringMat = makeMat('#431407');
      materials.push(coreGlow, rodGlow, ringMat);

      const core = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.68, 0.42), coreGlow);
      core.position.y = baseBodyY;
      visualRoot.add(core);
      bodyObj = core;

      baseHeadY = 1.62;
      const headGroup = new THREE.Group();
      headGroup.position.set(0, baseHeadY, 0);
      headGroup.add(makeBoxWithFace(0.54, 0.54, 0.54, headBaseMat, faceMat));
      const crown = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.14, 0.62), ringMat);
      crown.position.y = 0.26;
      headGroup.add(crown);
      visualRoot.add(headGroup);
      headObj = headGroup;

      const orbitGroup = new THREE.Group();
      orbitGroup.position.set(0, baseBodyY + 0.1, 0);
      const rodCount = 6;
      for (let i = 0; i < rodCount; i++) {
        const ang = (i / rodCount) * Math.PI * 2;
        const r = i % 2 === 0 ? 0.78 : 0.62;
        const rod = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.78, 0.14), rodGlow);
        rod.position.set(Math.cos(ang) * r, (i % 2 === 0 ? 0.18 : -0.22), Math.sin(ang) * r);
        rod.rotation.z = Math.sin(ang) * 0.18;
        orbitGroup.add(rod);
        arms.push(rod);
      }
      visualRoot.add(orbitGroup);
      (visualRoot.userData as { orbitGroup?: THREE.Group }).orbitGroup = orbitGroup;
      break;
    }

    // =========================================================================
    // BLADE/END PROGRESSION: BLAZE (floating fiery head + 12 orbiting Blaze Rods)
    // =========================================================================
    case 'blaze': {
      baseBodyY = 1.02;
      const rodMat = makeMat('#f59e0b', undefined, {
        emissive: '#fbbf24',
        emissiveIntensity: 1.05,
        roughness: 0.35,
      });
      const tipMat = makeMat('#fef08a', undefined, {
        emissive: '#f59e0b',
        emissiveIntensity: 1.25,
        roughness: 0.25,
      });
      const smokeCoreMat = makeMat('#451a03', undefined, {
        emissive: '#ea580c',
        emissiveIntensity: 0.65,
      });
      materials.push(rodMat, tipMat, smokeCoreMat);

      const core = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.72, 0.28), smokeCoreMat);
      core.position.y = baseBodyY;
      visualRoot.add(core);
      bodyObj = core;

      baseHeadY = 1.56;
      const headGroup = new THREE.Group();
      headGroup.position.set(0, baseHeadY, 0);
      headGroup.add(makeBoxWithFace(0.56, 0.56, 0.56, headBaseMat, faceMat));
      visualRoot.add(headGroup);
      headObj = headGroup;

      const orbitGroup = new THREE.Group();
      orbitGroup.position.set(0, baseBodyY + 0.08, 0);
      // 3 stacked rings of 4 golden Blaze Rods like Minecraft's iconic silhouette
      const rings = [
        { count: 4, radius: 0.72, y: 0.44, phase: 0 },
        { count: 4, radius: 0.54, y: -0.02, phase: Math.PI / 4 },
        { count: 4, radius: 0.36, y: -0.46, phase: Math.PI / 8 },
      ];
      for (const ring of rings) {
        for (let i = 0; i < ring.count; i++) {
          const ang = ring.phase + (i / ring.count) * Math.PI * 2;
          const rod = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.58, 0.13), i % 2 === 0 ? rodMat : tipMat);
          rod.position.set(Math.cos(ang) * ring.radius, ring.y, Math.sin(ang) * ring.radius);
          orbitGroup.add(rod);
          arms.push(rod);
        }
      }
      visualRoot.add(orbitGroup);
      (visualRoot.userData as { orbitGroup?: THREE.Group }).orbitGroup = orbitGroup;
      break;
    }

    // =========================================================================
    // BLADE/END PROGRESSION: BLAZE (floating fiery head + 12 orbiting Blaze Rods)
    // =========================================================================
    case 'blaze': {
      baseBodyY = 1.02;
      const rodMat = makeMat('#f59e0b', undefined, {
        emissive: '#fbbf24',
        emissiveIntensity: 1.05,
        roughness: 0.35,
      });
      const tipMat = makeMat('#fef08a', undefined, {
        emissive: '#f59e0b',
        emissiveIntensity: 1.25,
        roughness: 0.25,
      });
      const smokeCoreMat = makeMat('#451a03', undefined, {
        emissive: '#ea580c',
        emissiveIntensity: 0.65,
      });
      materials.push(rodMat, tipMat, smokeCoreMat);

      const core = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.72, 0.28), smokeCoreMat);
      core.position.y = baseBodyY;
      visualRoot.add(core);
      bodyObj = core;

      baseHeadY = 1.56;
      const headGroup = new THREE.Group();
      headGroup.position.set(0, baseHeadY, 0);
      headGroup.add(makeBoxWithFace(0.56, 0.56, 0.56, headBaseMat, faceMat));
      visualRoot.add(headGroup);
      headObj = headGroup;

      const orbitGroup = new THREE.Group();
      orbitGroup.position.set(0, baseBodyY + 0.08, 0);
      // 3 stacked rings of 4 golden Blaze Rods like Minecraft's iconic silhouette
      const rings = [
        { count: 4, radius: 0.72, y: 0.44, phase: 0 },
        { count: 4, radius: 0.54, y: -0.02, phase: Math.PI / 4 },
        { count: 4, radius: 0.36, y: -0.46, phase: Math.PI / 8 },
      ];
      for (const ring of rings) {
        for (let i = 0; i < ring.count; i++) {
          const ang = ring.phase + (i / ring.count) * Math.PI * 2;
          const rod = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.58, 0.13), i % 2 === 0 ? rodMat : tipMat);
          rod.position.set(Math.cos(ang) * ring.radius, ring.y, Math.sin(ang) * ring.radius);
          orbitGroup.add(rod);
          arms.push(rod);
        }
      }
      visualRoot.add(orbitGroup);
      (visualRoot.userData as { orbitGroup?: THREE.Group }).orbitGroup = orbitGroup;
      break;
    }

    // =========================================================================
    // APPROVED INFERNO ROSTER: VARKUN (intelligent tusked Inferno humanoid)
    // =========================================================================
    case 'varkun': {
      const legH = 0.72;
      const torsoH = 0.72;
      baseBodyY = legH + torsoH / 2;
      const torso = new THREE.Mesh(new THREE.BoxGeometry(0.54, torsoH, 0.28), bodyMat);
      torso.position.y = baseBodyY;
      visualRoot.add(torso);
      bodyObj = torso;

      const sashMat = makeMat('#eab308', undefined, { metalness: 0.45, roughness: 0.35 });
      const bladeMat = makeMat('#fbbf24', undefined, { metalness: 0.6, roughness: 0.25 });
      const tuskMat = makeMat('#fefce8');
      materials.push(sashMat, bladeMat, tuskMat);

      const belt = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.14, 0.32), sashMat);
      belt.position.set(0, legH + 0.12, 0);
      visualRoot.add(belt);

      baseHeadY = legH + torsoH + 0.28;
      const headGroup = new THREE.Group();
      headGroup.position.set(0, baseHeadY, 0);
      headGroup.add(makeBoxWithFace(0.52, 0.5, 0.48, headBaseMat, faceMat));
      for (const sx of [-1, 1]) {
        const tusk = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.18, 0.1), tuskMat);
        tusk.position.set(sx * 0.2, -0.14, 0.26);
        const ear = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.26, 0.16), headBaseMat);
        ear.position.set(sx * 0.3, 0.02, -0.02);
        ear.rotation.z = sx * -0.4;
        headGroup.add(tusk, ear);
      }
      visualRoot.add(headGroup);
      headObj = headGroup;

      for (const sx of [-1, 1]) {
        const armPivot = new THREE.Group();
        armPivot.position.set(sx * 0.38, legH + torsoH - 0.08, 0);
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.68, 0.22), legMat);
        arm.position.y = -0.3;
        const pauldron = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.18, 0.26), sashMat);
        pauldron.position.y = 0.06;
        armPivot.add(arm, pauldron);
        if (sx === 1) {
          const blade = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.62, 0.12), bladeMat);
          blade.position.set(0, -0.58, 0.24);
          blade.rotation.x = Math.PI * 0.35;
          armPivot.add(blade);
        }
        visualRoot.add(armPivot);
        arms.push(armPivot);
      }
      makeLeg(0.23, legH, 0.23, -0.14, legH, 0);
      makeLeg(0.23, legH, 0.23, 0.14, legH, 0);
      break;
    }

    // =========================================================================
    // APPROVED INFERNO ROSTER: KUMBARON (elite bastion warrior + cleaver)
    // =========================================================================
    case 'kumbaron': {
      const legH = 0.78;
      const torsoH = 0.82;
      baseBodyY = legH + torsoH / 2;
      const torso = new THREE.Mesh(new THREE.BoxGeometry(0.72, torsoH, 0.38), bodyMat);
      torso.position.y = baseBodyY;
      visualRoot.add(torso);
      bodyObj = torso;

      const goldMat = makeMat('#f59e0b', undefined, { metalness: 0.62, roughness: 0.28, emissive: '#92400e', emissiveIntensity: 0.25 });
      const cleaverMat = makeMat('#e5e7eb', undefined, { metalness: 0.78, roughness: 0.22 });
      const hornMat = makeMat('#fef3c7');
      materials.push(goldMat, cleaverMat, hornMat);

      const chestPlate = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.36, 0.42), goldMat);
      chestPlate.position.set(0, baseBodyY + 0.14, 0);
      visualRoot.add(chestPlate);

      baseHeadY = legH + torsoH + 0.3;
      const headGroup = new THREE.Group();
      headGroup.position.set(0, baseHeadY, 0);
      headGroup.add(makeBoxWithFace(0.56, 0.54, 0.52, headBaseMat, faceMat));
      for (const sx of [-1, 1]) {
        const horn = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.32, 0.11), hornMat);
        horn.position.set(sx * 0.28, 0.28, 0.04);
        horn.rotation.z = sx * -0.45;
        const tusk = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.2, 0.1), hornMat);
        tusk.position.set(sx * 0.22, -0.15, 0.28);
        headGroup.add(horn, tusk);
      }
      visualRoot.add(headGroup);
      headObj = headGroup;

      for (const sx of [-1, 1]) {
        const armPivot = new THREE.Group();
        armPivot.position.set(sx * 0.5, legH + torsoH - 0.1, 0);
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.78, 0.28), legMat);
        arm.position.y = -0.34;
        const pauldron = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.28, 0.36), goldMat);
        pauldron.position.y = 0.1;
        armPivot.add(arm, pauldron);
        if (sx === 1) {
          const haft = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.72, 0.08), goldMat);
          haft.position.set(0, -0.62, 0.28);
          haft.rotation.x = Math.PI * 0.36;
          const blade = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.42, 0.34), cleaverMat);
          blade.position.set(0, -0.78, 0.54);
          blade.rotation.x = Math.PI * 0.36;
          armPivot.add(haft, blade);
        }
        visualRoot.add(armPivot);
        arms.push(armPivot);
      }
      makeLeg(0.28, legH, 0.28, -0.19, legH, 0);
      makeLeg(0.28, legH, 0.28, 0.19, legH, 0);
      break;
    }

    // =========================================================================
    // APPROVED INFERNO ROSTER: KRATOS (horned skeletal fortress guardian)
    // =========================================================================
    case 'kratos': {
      const legH = 0.96;
      const torsoH = 0.88;
      baseBodyY = legH + torsoH / 2;
      const torso = new THREE.Mesh(new THREE.BoxGeometry(0.56, torsoH, 0.3), bodyMat);
      torso.position.y = baseBodyY;
      visualRoot.add(torso);
      bodyObj = torso;

      const emberGlow = makeMat('#f97316', undefined, { emissive: '#ea580c', emissiveIntensity: 1.0 });
      const bladeMat = makeMat('#27272a', undefined, { metalness: 0.7, roughness: 0.3, emissive: '#c2410c', emissiveIntensity: 0.35 });
      materials.push(emberGlow, bladeMat);

      const core = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.42, 0.34), emberGlow);
      core.position.set(0, baseBodyY + 0.04, 0);
      visualRoot.add(core);

      baseHeadY = legH + torsoH + 0.3;
      const headGroup = new THREE.Group();
      headGroup.position.set(0, baseHeadY, 0);
      headGroup.add(makeBoxWithFace(0.54, 0.54, 0.5, headBaseMat, faceMat));
      for (const sx of [-1, 1]) {
        const horn = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.44, 0.12), emberGlow);
        horn.position.set(sx * 0.28, 0.34, 0);
        horn.rotation.z = sx * -0.32;
        headGroup.add(horn);
      }
      visualRoot.add(headGroup);
      headObj = headGroup;

      for (const sx of [-1, 1]) {
        const armPivot = new THREE.Group();
        armPivot.position.set(sx * 0.42, legH + torsoH - 0.1, 0);
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.88, 0.18), legMat);
        arm.position.y = -0.4;
        const pauldron = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.2, 0.28), bodyMat);
        pauldron.position.y = 0.06;
        armPivot.add(arm, pauldron);
        if (sx === 1) {
          const sword = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.05, 0.14), bladeMat);
          sword.position.set(0, -0.78, 0.32);
          sword.rotation.x = Math.PI * 0.34;
          const edge = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.84, 0.04), emberGlow);
          edge.position.set(0, -0.78, 0.39);
          edge.rotation.x = Math.PI * 0.34;
          armPivot.add(sword, edge);
        }
        visualRoot.add(armPivot);
        arms.push(armPivot);
      }
      makeLeg(0.18, legH, 0.18, -0.17, legH, 0);
      makeLeg(0.18, legH, 0.18, 0.17, legH, 0);
      break;
    }

    // =========================================================================
    // APPROVED INFERNO ROSTER: GHAST (enormous floating sky specter + tendrils)
    // =========================================================================
    case 'ghast': {
      baseBodyY = 1.85;
      const bodyGroup = new THREE.Group();
      bodyGroup.position.y = baseBodyY;
      bodyGroup.add(makeBoxWithFace(2.1, 2.0, 2.1, bodyMat, faceMat));
      visualRoot.add(bodyGroup);
      bodyObj = bodyGroup;
      headObj = bodyGroup;
      baseHeadY = baseBodyY;

      const tendrilMat = makeMat('#cbd5e1');
      materials.push(tendrilMat);
      for (let i = 0; i < 9; i++) {
        const tx = ((i % 3) - 1) * 0.62;
        const tz = (Math.floor(i / 3) - 1) * 0.62;
        const len = 0.95 + (i % 3) * 0.28;
        const pivot = new THREE.Group();
        pivot.position.set(tx, -1.0, tz);
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.22, len, 0.22), tendrilMat);
        mesh.position.y = -len / 2;
        pivot.add(mesh);
        bodyGroup.add(pivot);
        legs.push(pivot);
      }
      break;
    }

    // =========================================================================
    // APPROVED INFERNO ROSTER: BOAROX (horned 4-legged fungal-forest beast)
    // =========================================================================
    case 'boarox': {
      const legH = 0.46;
      baseBodyY = legH + 0.42;
      const torso = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.72, 1.38), bodyMat);
      torso.position.y = baseBodyY;
      visualRoot.add(torso);
      bodyObj = torso;

      const tuskMat = makeMat('#f5d0c5');
      const maneMat = makeMat('#3f1d12');
      materials.push(tuskMat, maneMat);
      const crest = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 1.18), maneMat);
      crest.position.set(0, baseBodyY + 0.42, 0.04);
      visualRoot.add(crest);

      baseHeadY = baseBodyY + 0.14;
      const headGroup = new THREE.Group();
      headGroup.position.set(0, baseHeadY, 0.86);
      headGroup.add(makeBoxWithFace(0.76, 0.56, 0.62, headBaseMat, faceMat));
      for (const sx of [-1, 1]) {
        const tusk = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.42, 0.14), tuskMat);
        tusk.position.set(sx * 0.42, -0.02, 0.18);
        tusk.rotation.z = sx * -0.45;
        tusk.rotation.x = 0.3;
        headGroup.add(tusk);
      }
      visualRoot.add(headGroup);
      headObj = headGroup;

      makeLeg(0.26, legH, 0.26, -0.32, legH, 0.46);
      makeLeg(0.26, legH, 0.26, 0.32, legH, 0.46);
      makeLeg(0.26, legH, 0.26, -0.32, legH, -0.46);
      makeLeg(0.26, legH, 0.26, 0.32, legH, -0.46);
      break;
    }

    // =========================================================================
    // APPROVED INFERNO ROSTER: ASHWALKER (lava-striding plated dome creature)
    // =========================================================================
    case 'ashwalker': {
      const legH = 0.92;
      baseBodyY = legH + 0.34;
      const domeGroup = new THREE.Group();
      domeGroup.position.y = baseBodyY;
      domeGroup.add(makeBoxWithFace(0.92, 0.68, 0.92, bodyMat, faceMat));

      const emberPlate = makeMat('#fb923c', undefined, { emissive: '#ea580c', emissiveIntensity: 0.48 });
      const bristleMat = makeMat('#fdba74');
      materials.push(emberPlate, bristleMat);
      for (const sx of [-1, 1]) {
        const b1 = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.08, 0.12), bristleMat);
        b1.position.set(sx * 0.56, 0.14, 0.18);
        b1.rotation.z = sx * -0.35;
        const b2 = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.08, 0.12), bristleMat);
        b2.position.set(sx * 0.56, -0.06, -0.18);
        b2.rotation.z = sx * -0.45;
        domeGroup.add(b1, b2);
      }
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.12, 0.98), emberPlate);
      cap.position.y = 0.36;
      domeGroup.add(cap);
      visualRoot.add(domeGroup);
      bodyObj = domeGroup;
      headObj = domeGroup;
      baseHeadY = baseBodyY;

      makeLeg(0.24, legH, 0.24, -0.28, legH, 0);
      makeLeg(0.24, legH, 0.24, 0.28, legH, 0);
      break;
    }

    // =========================================================================
    // APPROVED INFERNO ROSTER: GRAVEMAW (undead Inferno humanoid)
    // =========================================================================
    case 'gravemaw': {
      const legH = 0.72;
      const torsoH = 0.72;
      baseBodyY = legH + torsoH / 2;
      const torso = new THREE.Mesh(new THREE.BoxGeometry(0.5, torsoH, 0.26), bodyMat);
      torso.position.y = baseBodyY;
      visualRoot.add(torso);
      bodyObj = torso;

      const rotGlow = makeMat('#84cc16', undefined, { emissive: '#65a30d', emissiveIntensity: 0.65 });
      materials.push(rotGlow);
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.12, 0.3), rotGlow);
      rib.position.set(0, baseBodyY + 0.06, 0);
      visualRoot.add(rib);

      baseHeadY = legH + torsoH + 0.28;
      const headGroup = new THREE.Group();
      headGroup.position.set(0, baseHeadY, 0);
      headGroup.add(makeBoxWithFace(0.5, 0.5, 0.48, headBaseMat, faceMat));
      visualRoot.add(headGroup);
      headObj = headGroup;

      for (const sx of [-1, 1]) {
        const armPivot = new THREE.Group();
        armPivot.position.set(sx * 0.36, legH + torsoH - 0.08, 0);
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.7, 0.2), legMat);
        arm.position.y = -0.32;
        armPivot.add(arm);
        visualRoot.add(armPivot);
        arms.push(armPivot);
      }
      makeLeg(0.22, legH, 0.22, -0.14, legH, 0);
      makeLeg(0.22, legH, 0.22, 0.14, legH, 0);
      break;
    }

    // =========================================================================
    // APPROVED INFERNO ROSTER: ENDERMEN (tall slender shadowy teleporter)
    // =========================================================================
    case 'endermen': {
      const legH = 1.48;
      const torsoH = 0.76;
      baseBodyY = legH + torsoH / 2;
      const torso = new THREE.Mesh(new THREE.BoxGeometry(0.48, torsoH, 0.26), bodyMat);
      torso.position.y = baseBodyY;
      visualRoot.add(torso);
      bodyObj = torso;

      baseHeadY = legH + torsoH + 0.28;
      const headGroup = new THREE.Group();
      headGroup.position.set(0, baseHeadY, 0);
      headGroup.add(makeBoxWithFace(0.52, 0.52, 0.52, headBaseMat, faceMat));
      visualRoot.add(headGroup);
      headObj = headGroup;

      for (const sx of [-1, 1]) {
        const armPivot = new THREE.Group();
        armPivot.position.set(sx * 0.34, legH + torsoH - 0.06, 0);
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.48, 0.14), legMat);
        arm.position.y = -0.7;
        armPivot.add(arm);
        visualRoot.add(armPivot);
        arms.push(armPivot);
      }
      makeLeg(0.14, legH, 0.14, -0.14, legH, 0);
      makeLeg(0.14, legH, 0.14, 0.14, legH, 0);
      break;
    }

    // =========================================================================
    // APPROVED INFERNO ROSTER: MEGLAROX (armored venomous Sulfur Marsh beast)
    // =========================================================================
    case 'meglarox': {
      const legH = 0.34;
      baseBodyY = legH + 0.32;
      const torso = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.5, 1.24), bodyMat);
      torso.position.y = baseBodyY;
      visualRoot.add(torso);
      bodyObj = torso;

      const venomGlow = makeMat('#a3e635', undefined, { emissive: '#84cc16', emissiveIntensity: 0.9 });
      materials.push(venomGlow);
      for (const sx of [-1, 1]) {
        const sac = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 0.36), venomGlow);
        sac.position.set(sx * 0.42, baseBodyY + 0.12, -0.12);
        visualRoot.add(sac);
      }
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.28, 0.92), venomGlow);
      fin.position.set(0, baseBodyY + 0.36, -0.05);
      visualRoot.add(fin);

      baseHeadY = baseBodyY + 0.04;
      const headGroup = new THREE.Group();
      headGroup.position.set(0, baseHeadY, 0.78);
      headGroup.add(makeBoxWithFace(0.64, 0.42, 0.54, headBaseMat, faceMat));
      visualRoot.add(headGroup);
      headObj = headGroup;

      const tailPivot = new THREE.Group();
      tailPivot.position.set(0, baseBodyY - 0.06, -0.62);
      const tMesh = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.2, 0.86), bodyMat);
      tMesh.position.z = -0.43;
      tailPivot.add(tMesh);
      visualRoot.add(tailPivot);
      tail = tailPivot;

      makeLeg(0.22, legH, 0.22, -0.34, legH, 0.4);
      makeLeg(0.22, legH, 0.22, 0.34, legH, 0.4);
      makeLeg(0.22, legH, 0.22, -0.34, legH, -0.4);
      makeLeg(0.22, legH, 0.22, 0.34, legH, -0.4);
      break;
    }

    // =========================================================================
    // APPROVED INFERNO ROSTER: DRACULA (ancient winged Inferno apex dragon)
    // =========================================================================
    case 'dracula': {
      baseBodyY = 1.45;
      const bodyGroup = new THREE.Group();
      bodyGroup.position.y = baseBodyY;
      const torso = new THREE.Mesh(new THREE.BoxGeometry(1.42, 1.05, 2.5), bodyMat);
      bodyGroup.add(torso);

      const magmaGlow = makeMat('#dc2626', undefined, { emissive: '#ef4444', emissiveIntensity: 0.95 });
      const boneMat = makeMat('#27272a');
      materials.push(magmaGlow, boneMat);

      for (let i = -1; i <= 1; i++) {
        const spine = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.42, 0.36), magmaGlow);
        spine.position.set(0, 0.68, i * 0.68);
        bodyGroup.add(spine);
      }
      const belly = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.16, 2.1), magmaGlow);
      belly.position.set(0, -0.52, 0);
      bodyGroup.add(belly);

      // Sweeping bat wings
      for (const sx of [-1, 1]) {
        const wPivot = new THREE.Group();
        wPivot.position.set(sx * 0.72, 0.32, 0.45);
        const spar = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.18, 0.22), boneMat);
        spar.position.x = sx * 1.3;
        const membrane = new THREE.Mesh(new THREE.BoxGeometry(2.45, 0.08, 1.55), magmaGlow);
        membrane.position.set(sx * 1.35, -0.04, -0.68);
        const outerTip = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.08, 1.15), bodyMat);
        outerTip.position.set(sx * 3.05, 0.08, -0.45);
        wPivot.add(spar, membrane, outerTip);
        bodyGroup.add(wPivot);
        wings.push(wPivot);
      }

      // Long spiked tail
      const tailPivot = new THREE.Group();
      tailPivot.position.set(0, 0.04, -1.25);
      const t1 = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.48, 1.6), bodyMat);
      t1.position.z = -0.8;
      const t2 = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.32, 1.35), boneMat);
      t2.position.z = -2.15;
      const tip = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.36, 0.65), magmaGlow);
      tip.position.set(0, 0.18, -2.95);
      tailPivot.add(t1, t2, tip);
      bodyGroup.add(tailPivot);
      tail = tailPivot;

      visualRoot.add(bodyGroup);
      bodyObj = bodyGroup;

      // Neck & horned dragon head
      baseHeadY = baseBodyY + 0.55;
      const headGroup = new THREE.Group();
      headGroup.position.set(0, baseHeadY, 1.65);
      const neck = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.62, 0.92), bodyMat);
      neck.position.set(0, -0.18, -0.34);
      const skull = makeBoxWithFace(0.96, 0.72, 1.05, headBaseMat, faceMat);
      skull.position.set(0, 0.08, 0.32);
      const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.2, 0.86), magmaGlow);
      jaw.position.set(0, -0.26, 0.44);
      headGroup.add(neck, skull, jaw);
      for (const sx of [-1, 1]) {
        const horn = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.64, 0.18), magmaGlow);
        horn.position.set(sx * 0.34, 0.52, 0.06);
        horn.rotation.x = -0.45;
        horn.rotation.z = sx * -0.2;
        headGroup.add(horn);
      }
      visualRoot.add(headGroup);
      headObj = headGroup;

      makeLeg(0.34, 0.88, 0.34, -0.58, 0.92, 0.72);
      makeLeg(0.34, 0.88, 0.34, 0.58, 0.92, 0.72);
      makeLeg(0.36, 0.92, 0.36, -0.62, 0.96, -0.78);
      makeLeg(0.36, 0.92, 0.36, 0.62, 0.96, -0.78);
      break;
    }
  }

  // Authentic Minecraft big-head Baby scaling
  if (isBaby) {
    const s = profile.babyScale ?? 0.55;
    visualRoot.scale.setScalar(s);
    if (headObj !== bodyObj) {
      headObj.scale.setScalar(1.38);
    }
  }

  return {
    root,
    visualRoot,
    body: bodyObj,
    head: headObj,
    legs,
    arms,
    wings,
    tail,
    ears,
    orbitGroup: (visualRoot.userData as { orbitGroup?: THREE.Group }).orbitGroup,
    collarMesh,
    saddleMesh,
    woolMesh,
    chargedAuraMesh,
    chargedAuraTex,
    burnFlame,
    magmaLayers,
    materials,
    faceMaterial: faceMat,
    baseHeadY,
    baseBodyY,
    spiderLegBaseYaw,
    isSpider,
  };
}

/**
 * Updates face texture dynamically (e.g., angry red-eyed Wolf, sleeping Fox/Cat, sheared Sheep)
 */
export function updateMobRigFace(
  rig: MobRig,
  species: MobSpeciesId,
  variant: string,
  state: 'normal' | 'angry' | 'sleeping' | 'sheared'
) {
  if (!rig.faceMaterial) return;
  const nextTex = getMobFaceTexture(species, variant, state);
  if (rig.faceMaterial.map !== nextTex) {
    rig.faceMaterial.map = nextTex;
    rig.faceMaterial.needsUpdate = true;
  }
}

/**
 * Smooth, zero-allocation skeletal animation update for every Stage 1 mob archetype & state.
 */
export function animateMobRig(
  rig: MobRig,
  profile: MobProfile,
  action: MobAnimAction,
  animTime: number,
  speedRatio: number,
  vy: number,
  onGround: boolean,
  fuseRatio: number,
  hurtFlash: number,
  dt: number
) {
  const damp = (cur: number, target: number, lambda = 12) =>
    THREE.MathUtils.damp(cur, target, lambda, dt);

  // Hurt red tint OR Creeper fuse white strobe flash
  if (fuseRatio > 0) {
    const flash = Math.sin(fuseRatio * 28) > 0 ? 0xffffff : 0x000000;
    const inten = flash === 0xffffff ? 0.55 + fuseRatio * 0.4 : 0;
    for (const m of rig.materials) {
      m.emissive.setHex(flash);
      m.emissiveIntensity = inten;
    }
  } else if (hurtFlash > 0) {
    for (const m of rig.materials) {
      m.emissive.setHex(0x991b1b);
      m.emissiveIntensity = hurtFlash * 2.2;
    }
  } else {
    for (const m of rig.materials) {
      const baseHex = typeof m.userData.baseEmissiveHex === 'number' ? m.userData.baseEmissiveHex : 0x000000;
      const baseInt = typeof m.userData.baseEmissiveIntensity === 'number' ? m.userData.baseEmissiveIntensity : 0;
      m.emissive.setHex(baseHex);
      m.emissiveIntensity = baseInt;
    }
  }

  // Animated lightning scroll on Charged Creeper shell
  if (rig.chargedAuraTex) {
    rig.chargedAuraTex.offset.x = (rig.chargedAuraTex.offset.x + dt * 0.65) % 1;
    rig.chargedAuraTex.offset.y = (rig.chargedAuraTex.offset.y + dt * 0.42) % 1;
  }

  // Creeper fuse swelling
  if (profile.archetype === 'creeper') {
    const swell = 1 + fuseRatio * 0.28 + Math.sin(fuseRatio * 30) * fuseRatio * 0.05;
    rig.visualRoot.scale.set(swell, 1 / Math.sqrt(swell), swell);
  }

  // Slime & Magma Cube squash-and-stretch + accordion separation
  if (profile.archetype === 'slime' || profile.archetype === 'magma_cube') {
    const stretchY = onGround ? 0.82 + Math.sin(animTime * 4) * 0.05 : Math.min(1.36, 1.0 + Math.abs(vy) * 0.045);
    const squashXZ = 1 / Math.sqrt(stretchY);
    rig.body.scale.set(
      damp(rig.body.scale.x, squashXZ, 14),
      damp(rig.body.scale.y, stretchY, 14),
      damp(rig.body.scale.z, squashXZ, 14)
    );
    if (rig.magmaLayers) {
      const gap = onGround ? 0 : Math.min(0.14, Math.abs(vy) * 0.02);
      const count = rig.magmaLayers.length;
      const size = profile.slimeTier === 3 ? 1.8 : profile.slimeTier === 2 ? 0.98 : 0.52;
      const sliceH = size / count;
      for (let i = 0; i < count; i++) {
        const baseY = -size / 2 + sliceH * (i + 0.5);
        const offset = (i - (count - 1) / 2) * gap;
        rig.magmaLayers[i].position.y = damp(rig.magmaLayers[i].position.y, baseY + offset, 15);
      }
    }
    return;
  }

  // Spider 8-leg tetrapod gait
  if (rig.isSpider && rig.legs.length === 8) {
    const stride = action === 'climb' ? 1.0 : Math.min(1, speedRatio);
    const freq = action === 'climb' ? 16 : 12;
    for (let i = 0; i < 8; i++) {
      const side = i < 4 ? -1 : 1;
      const legIdx = i % 4;
      const phase = ((side === -1 ? legIdx : legIdx + 1) % 2 === 0 ? 0 : Math.PI) + legIdx * 0.3;
      const swing = Math.sin(animTime * freq + phase) * 0.28 * stride;
      const lift = Math.max(0, Math.cos(animTime * freq + phase)) * 0.22 * stride;
      rig.legs[i].rotation.y = rig.spiderLegBaseYaw[i] + swing;
      rig.legs[i].rotation.z = side * lift;
    }
    rig.body.position.y = rig.baseBodyY + Math.sin(animTime * 7) * 0.025 * stride;
    rig.head.rotation.x = action === 'climb' ? -0.35 : Math.sin(animTime * 2.5) * 0.06;
    return;
  }

  // Sit / Sleep / Roll / Rear-up body posture
  let targetBodyPitch = 0;
  let targetBodyY = rig.baseBodyY;
  let targetHeadPitch = Math.sin(animTime * 1.9) * 0.05;
  let targetHeadY = rig.baseHeadY;

  if (action === 'sit') {
    targetBodyPitch = -0.52;
    targetBodyY = rig.baseBodyY * 0.72;
    targetHeadY = rig.baseHeadY * 0.85;
  } else if (action === 'sleep') {
    targetBodyY = rig.baseBodyY * 0.42;
    targetHeadY = rig.baseHeadY * 0.45;
    targetHeadPitch = 0.28;
  } else if (action === 'graze') {
    targetHeadPitch = 0.68 + Math.sin(animTime * 9) * 0.14;
    targetHeadY = rig.baseHeadY - 0.18;
  } else if (action === 'ram') {
    targetHeadPitch = 0.58;
    targetBodyPitch = 0.12;
  } else if (action === 'rear_up') {
    targetBodyPitch = -0.68;
    targetBodyY = rig.baseBodyY + 0.24;
    targetHeadY = rig.baseHeadY + 0.34;
  } else if (action === 'roll') {
    rig.visualRoot.rotation.x += dt * 7.5;
  } else if (action === 'pounce') {
    targetBodyPitch = vy > 0 ? -0.45 : 0.55;
  } else {
    rig.visualRoot.rotation.x = damp(rig.visualRoot.rotation.x, 0, 12);
  }

  rig.body.rotation.x = damp(rig.body.rotation.x, targetBodyPitch, 10);
  rig.body.position.y = damp(rig.body.position.y, targetBodyY, 10);
  rig.head.rotation.x = damp(rig.head.rotation.x, targetHeadPitch, 11);
  rig.head.position.y = damp(rig.head.position.y, targetHeadY, 11);

  // Wings / fins / ash-wraith shrouds / dracula dragon wings
  if (rig.wings.length === 2) {
    if (profile.archetype === 'dracula') {
      const beat = Math.sin(animTime * (action === 'run' ? 5.6 : 3.4)) * 0.62 + 0.14;
      rig.wings[0].rotation.z = damp(rig.wings[0].rotation.z, -beat, 12);
      rig.wings[1].rotation.z = damp(rig.wings[1].rotation.z, beat, 12);
    } else if (profile.archetype === 'abyssal_ray') {
      const wave = Math.sin(animTime * (speedRatio > 0.2 ? 5.2 : 2.6)) * 0.28;
      rig.wings[0].rotation.z = damp(rig.wings[0].rotation.z, wave, 10);
      rig.wings[1].rotation.z = damp(rig.wings[1].rotation.z, -wave, 10);
    } else if (profile.archetype === 'ash_wraith') {
      const flutter = Math.sin(animTime * 4.2) * 0.18 + 0.14;
      rig.wings[0].rotation.z = damp(rig.wings[0].rotation.z, -flutter, 10);
      rig.wings[1].rotation.z = damp(rig.wings[1].rotation.z, flutter, 10);
    } else {
      const flapping = !onGround || action === 'flap' || action === 'run';
      const angle = flapping ? 0.55 + Math.sin(animTime * 22) * 0.65 : 0.06;
      rig.wings[0].rotation.z = damp(rig.wings[0].rotation.z, -angle, 18);
      rig.wings[1].rotation.z = damp(rig.wings[1].rotation.z, angle, 18);
    }
  }
  if (profile.archetype === 'ash_wraith') {
    rig.body.position.y = rig.baseBodyY + Math.sin(animTime * 3.1) * 0.14;
    rig.head.position.y = rig.baseHeadY + Math.sin(animTime * 3.1 + 0.4) * 0.14;
  }
  if ((profile.archetype === 'flarex' || profile.archetype === 'blaze') && rig.orbitGroup) {
    rig.orbitGroup.rotation.y += dt * (action === 'run' ? 3.2 : 1.7);
    const bob = Math.sin(animTime * 3.8) * 0.16;
    rig.body.position.y = rig.baseBodyY + bob;
    rig.head.position.y = rig.baseHeadY + bob;
    rig.orbitGroup.position.y = rig.baseBodyY + 0.08 + bob;
  }
  if (profile.archetype === 'ghast') {
    const bob = Math.sin(animTime * 1.9) * 0.25;
    rig.body.position.y = rig.baseBodyY + bob;
    for (let i = 0; i < rig.legs.length; i++) {
      rig.legs[i].rotation.x = Math.sin(animTime * 2.4 + i * 0.7) * 0.24;
      rig.legs[i].rotation.z = Math.cos(animTime * 1.8 + i * 0.9) * 0.14;
    }
  }
  if (profile.archetype === 'dracula') {
    const soar = Math.sin(animTime * 2.8) * 0.22;
    rig.body.position.y = rig.baseBodyY + soar;
    rig.head.position.y = rig.baseHeadY + soar;
  }

  // Tail wagging / swaying
  if (rig.tail) {
    const wagSpeed = action === 'run' ? 11 : 4.2;
    const wagAmp = action === 'sleep' ? 0.02 : profile.archetype === 'dracula' ? 0.28 : 0.18;
    rig.tail.rotation.y = Math.sin(animTime * wagSpeed) * wagAmp;
  }

  // Legs walking / hopping / swimming / sitting
  if (profile.archetype !== 'ghast') {
    const strideAmp =
      action === 'sit' || action === 'sleep'
        ? 0
        : action === 'hop'
          ? 0.65
          : profile.archetype === 'dracula'
            ? 0.18
            : Math.min(1, speedRatio) * (action === 'run' ? 0.78 : 0.56);
    const legFreq = action === 'run' ? 11.5 : action === 'swim' ? 9.0 : 7.5;

    if (action === 'hop' && profile.archetype === 'rabbit') {
      const tuck = onGround ? 0 : vy > 0 ? -0.65 : 0.55;
      for (let i = 0; i < rig.legs.length; i++) {
        rig.legs[i].rotation.x = damp(rig.legs[i].rotation.x, i < 2 ? -tuck * 0.7 : tuck, 16);
      }
    } else {
      for (let i = 0; i < rig.legs.length; i++) {
        const sign = i % 2 === 0 ? 1 : -1;
        const target =
          action === 'sit'
            ? i < 2
              ? -0.25
              : -1.1
            : action === 'sleep'
              ? -1.25
              : Math.sin(animTime * legFreq) * strideAmp * sign;
        rig.legs[i].rotation.x = damp(rig.legs[i].rotation.x, target, 14);
      }
    }
  }

  // Biped arms (Zombie outstretched sway, Skeleton bow-draw aim, Inferno warriors)
  if (rig.arms.length === 2) {
    const strideAmp = action === 'sit' || action === 'sleep' ? 0 : Math.min(1, speedRatio) * (action === 'run' ? 0.78 : 0.56);
    const legFreq = action === 'run' ? 11.5 : 7.5;
    if (profile.archetype === 'biped_skeleton' && action === 'bow_draw') {
      rig.arms[0].rotation.x = damp(rig.arms[0].rotation.x, -Math.PI * 0.48, 14);
      rig.arms[1].rotation.x = damp(rig.arms[1].rotation.x, -Math.PI * 0.5, 14);
      rig.arms[0].rotation.y = damp(rig.arms[0].rotation.y, 0.25, 14);
    } else if (
      profile.archetype === 'biped_zombie' ||
      profile.archetype === 'biped_villager' ||
      profile.archetype === 'gravemaw'
    ) {
      const sway = Math.sin(animTime * 4.5) * 0.12;
      rig.arms[0].rotation.x = -Math.PI * 0.44 + sway;
      rig.arms[1].rotation.x = -Math.PI * 0.44 - sway;
    } else if (profile.archetype === 'varkun' || profile.archetype === 'kumbaron' || profile.archetype === 'kratos') {
      const swing = Math.sin(animTime * legFreq) * strideAmp * 0.7;
      rig.arms[0].rotation.x = damp(rig.arms[0].rotation.x, -swing, 12);
      rig.arms[1].rotation.x = damp(rig.arms[1].rotation.x, action === 'run' ? -0.55 + swing * 0.8 : swing, 12);
    } else {
      const swing = Math.sin(animTime * legFreq) * strideAmp * 0.7;
      rig.arms[0].rotation.x = damp(rig.arms[0].rotation.x, -swing, 12);
      rig.arms[1].rotation.x = damp(rig.arms[1].rotation.x, swing, 12);
      rig.arms[0].rotation.y = damp(rig.arms[0].rotation.y, 0, 12);
    }
  }
}

export function disposeMobRig(rig: MobRig) {
  rig.root.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const mesh = obj as THREE.Mesh;
      mesh.geometry.dispose();
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) {
        m.dispose();
      }
    }
  });
}
