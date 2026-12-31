import * as THREE from 'three';
import type { WizardRig } from '../animation/AnimationController.js';
import { attachWindToStandardMaterial } from '../world/WorldShaders.js';

export interface WizardVisual {
  readonly rig: WizardRig;
  readonly proceduralRoot: THREE.Group;
  update(deltaSeconds: number, worldTime: number): void;
  dispose(): void;
}

export class WizardBuilder {
  private readonly geometries = new Set<THREE.BufferGeometry>();
  private readonly materials = new Set<THREE.Material>();
  private readonly windUniforms: Array<{ value: number }> = [];

  private geometry<T extends THREE.BufferGeometry>(value: T): T {
    this.geometries.add(value);
    const uv = value.getAttribute('uv');
    if (uv && !value.getAttribute('uv2')) value.setAttribute('uv2', uv.clone());
    return value;
  }

  private standard(parameters: THREE.MeshStandardMaterialParameters): THREE.MeshStandardMaterial {
    const material = new THREE.MeshStandardMaterial(parameters);
    this.materials.add(material);
    return material;
  }

  private basic(parameters: THREE.MeshBasicMaterialParameters): THREE.MeshBasicMaterial {
    const material = new THREE.MeshBasicMaterial(parameters);
    this.materials.add(material);
    return material;
  }

  private mesh<T extends THREE.BufferGeometry>(geometry: T, material: THREE.Material, name: string): THREE.Mesh {
    const mesh = new THREE.Mesh(this.geometry(geometry), material);
    mesh.name = name;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  build(): WizardVisual {
    const root = new THREE.Group();
    root.name = 'aetherfall-player-root';
    const visual = new THREE.Group();
    visual.name = 'wizard-procedural-fallback';
    root.add(visual);

    const torso = new THREE.Group();
    torso.name = 'wizard-torso';
    const head = new THREE.Group();
    head.name = 'wizard-head-pivot';
    head.position.set(0, 1.76, 0);
    const leftArm = new THREE.Group();
    leftArm.name = 'wizard-left-arm';
    const rightArm = new THREE.Group();
    rightArm.name = 'wizard-right-arm';
    const staff = new THREE.Group();
    staff.name = 'wizard-staff-pivot';

    const robeMaterial = this.standard({
      color: 0x263e68,
      roughness: 0.62,
      metalness: 0.18,
      emissive: 0x15294d,
      emissiveIntensity: 0.34,
    });
    const darkCloth = this.standard({ color: 0x111c35, roughness: 0.86, metalness: 0.04 });
    const liningMaterial = this.standard({ color: 0x6b3c58, roughness: 0.64, metalness: 0.12 });
    const gold = this.standard({
      color: 0xd6a34b,
      roughness: 0.32,
      metalness: 0.82,
      emissive: 0x5b3910,
      emissiveIntensity: 0.12,
    });
    const skin = this.standard({ color: 0xc9a98c, roughness: 0.76, metalness: 0.02 });
    const crystal = this.standard({
      color: 0x87f4ef,
      roughness: 0.16,
      metalness: 0.28,
      emissive: 0x20cad8,
      emissiveIntensity: 2.2,
    });
    const eyes = this.basic({ color: 0xaafaff, transparent: true, opacity: 0.96 });

    const robeProfile = [
      new THREE.Vector2(0.24, 0.02), new THREE.Vector2(0.36, 0.12),
      new THREE.Vector2(0.4, 0.5), new THREE.Vector2(0.49, 0.92),
      new THREE.Vector2(0.58, 1.2), new THREE.Vector2(0.55, 1.48),
      new THREE.Vector2(0.42, 1.56), new THREE.Vector2(0.3, 1.47),
    ];
    const robe = this.mesh(new THREE.LatheGeometry(robeProfile, 24), robeMaterial, 'wizard-layered-robe');
    robe.position.y = 0.03;

    const innerRobe = this.mesh(
      new THREE.ConeGeometry(0.36, 1.34, 20, 2, true),
      darkCloth,
      'wizard-inner-robe',
    );
    innerRobe.position.set(0, 0.76, 0.015);

    const mantle = this.mesh(new THREE.SphereGeometry(0.47, 20, 16), robeMaterial, 'wizard-mantle');
    mantle.scale.set(1.03, 0.56, 0.92);
    mantle.position.y = 1.43;

    const collarProfile = [
      new THREE.Vector2(0.34, 0), new THREE.Vector2(0.41, 0.08),
      new THREE.Vector2(0.38, 0.16), new THREE.Vector2(0.28, 0.2),
    ];
    const collar = this.mesh(new THREE.LatheGeometry(collarProfile, 24), gold, 'wizard-collar');
    collar.position.y = 1.39;

    const belt = this.mesh(new THREE.TorusGeometry(0.4, 0.04, 10, 48), gold, 'wizard-ornate-belt');
    belt.rotation.x = Math.PI / 2;
    belt.position.y = 0.64;
    const beltBuckle = this.mesh(new THREE.OctahedronGeometry(0.13, 1), crystal, 'wizard-belt-buckle');
    beltBuckle.scale.set(0.8, 1.1, 0.4);
    beltBuckle.position.set(0, 0.65, 0.405);

    const capeGeometry = this.geometry(new THREE.PlaneGeometry(1.72, 2.42, 18, 24));
    const capeMaterial = this.standard({
      color: 0x4b284e,
      roughness: 0.82,
      metalness: 0.08,
      emissive: 0x28152e,
      emissiveIntensity: 0.32,
      side: THREE.DoubleSide,
    });
    this.windUniforms.push(attachWindToStandardMaterial(capeMaterial));
    const cape = new THREE.Mesh(capeGeometry, capeMaterial);
    cape.name = 'wizard-wind-cape';
    cape.position.set(0, 0.94, -0.36);
    cape.rotation.x = -0.08;
    cape.castShadow = true;
    const capeHem = this.mesh(new THREE.TorusGeometry(0.64, 0.025, 8, 48), gold, 'wizard-cape-hem');
    capeHem.position.set(0, 0.2, -0.38);
    capeHem.scale.set(1.3, 0.5, 0.9);

    const emblemShape = new THREE.Shape();
    emblemShape.moveTo(0, 0.42);
    emblemShape.lineTo(0.23, 0.12);
    emblemShape.lineTo(0.16, -0.28);
    emblemShape.lineTo(0, -0.42);
    emblemShape.lineTo(-0.16, -0.28);
    emblemShape.lineTo(-0.23, 0.12);
    emblemShape.closePath();
    const chestPlate = this.mesh(
      new THREE.ExtrudeGeometry(emblemShape, { depth: 0.08, bevelEnabled: true, bevelSegments: 3, steps: 1, bevelSize: 0.035, bevelThickness: 0.035 }),
      gold,
      'wizard-chest-plate',
    );
    chestPlate.position.set(0, 1.12, 0.43);
    const chestGem = this.mesh(new THREE.OctahedronGeometry(0.18, 1), crystal, 'wizard-chest-gem');
    chestGem.scale.set(0.76, 1.2, 0.5);
    chestGem.position.set(0, 1.18, 0.56);

    const shoulderShape = new THREE.Shape();
    shoulderShape.moveTo(-0.34, 0.14);
    shoulderShape.quadraticCurveTo(0, 0.38, 0.34, 0.14);
    shoulderShape.lineTo(0.25, -0.19);
    shoulderShape.quadraticCurveTo(0, -0.31, -0.25, -0.19);
    shoulderShape.closePath();
    const shoulderGeometry = this.geometry(new THREE.ExtrudeGeometry(shoulderShape, {
      depth: 0.12, bevelEnabled: true, bevelSegments: 3, steps: 1, bevelSize: 0.04, bevelThickness: 0.035,
    }));
    for (const side of [-1, 1]) {
      const pad = new THREE.Mesh(shoulderGeometry, gold);
      pad.name = side < 0 ? 'wizard-left-pauldron' : 'wizard-right-pauldron';
      pad.position.set(side * 0.43, 1.45, 0.025);
      pad.rotation.y = side * -0.16;
      pad.castShadow = true;
      torso.add(pad);
      const pauldronGem = this.mesh(new THREE.OctahedronGeometry(0.095, 0), crystal, 'wizard-pauldron-rune');
      pauldronGem.position.set(side * 0.53, 1.48, 0.17);
      torso.add(pauldronGem);
    }

    const headShapeProfile = [
      new THREE.Vector2(0.12, 0), new THREE.Vector2(0.2, 0.08),
      new THREE.Vector2(0.26, 0.3), new THREE.Vector2(0.24, 0.46),
      new THREE.Vector2(0.18, 0.52),
    ];
    const hood = this.mesh(new THREE.LatheGeometry(headShapeProfile, 24), darkCloth, 'wizard-hood');
    hood.position.y = 0.02;
    hood.scale.set(1.42, 1.22, 1.18);
    const hoodRim = this.mesh(new THREE.TorusGeometry(0.3, 0.045, 10, 40), liningMaterial, 'wizard-hood-rim');
    hoodRim.position.y = 0.09;
    hoodRim.scale.set(1.1, 1.0, 0.92);
    const face = this.mesh(new THREE.SphereGeometry(0.235, 20, 16), skin, 'wizard-face');
    face.scale.set(0.84, 1.12, 0.72);
    face.position.set(0, -0.02, 0.11);
    const brow = this.mesh(new THREE.TorusGeometry(0.17, 0.026, 7, 28, Math.PI), gold, 'wizard-brow-rune');
    brow.position.set(0, 0.13, 0.275);
    brow.rotation.z = Math.PI;
    const leftEye = this.mesh(new THREE.SphereGeometry(0.035, 10, 8), eyes, 'wizard-left-eye');
    leftEye.position.set(-0.09, 0.015, 0.278);
    const rightEye = this.mesh(new THREE.SphereGeometry(0.035, 10, 8), eyes, 'wizard-right-eye');
    rightEye.position.set(0.09, 0.015, 0.278);
    const hoodGem = this.mesh(new THREE.OctahedronGeometry(0.095, 1), crystal, 'wizard-hood-gem');
    hoodGem.position.set(0, 0.48, 0.12);

    const armProfile = [new THREE.Vector2(0.095, 0), new THREE.Vector2(0.14, 0.1), new THREE.Vector2(0.12, 0.52), new THREE.Vector2(0.09, 0.68)];
    const armGeometry = this.geometry(new THREE.LatheGeometry(armProfile, 12));
    const handGeometry = this.geometry(new THREE.SphereGeometry(0.12, 14, 12));
    const forearmGeometry = this.geometry(new THREE.LatheGeometry([
      new THREE.Vector2(0.12, 0), new THREE.Vector2(0.17, 0.08), new THREE.Vector2(0.13, 0.31), new THREE.Vector2(0.1, 0.38),
    ], 16));
    const bootGeometry = this.geometry(new THREE.LatheGeometry([
      new THREE.Vector2(0.12, 0), new THREE.Vector2(0.16, 0.09), new THREE.Vector2(0.15, 0.42), new THREE.Vector2(0.11, 0.52),
    ], 16));

    leftArm.position.set(-0.42, 1.36, 0.02);
    rightArm.position.set(0.42, 1.36, 0.02);
    for (const [pivot, side] of [[leftArm, -1], [rightArm, 1]] as const) {
      const sleeve = new THREE.Mesh(armGeometry, robeMaterial);
      sleeve.position.y = -0.3;
      const bracer = new THREE.Mesh(forearmGeometry, gold);
      bracer.position.set(0, -0.57, 0.02);
      const cuff = this.mesh(new THREE.TorusGeometry(0.14, 0.025, 7, 24), crystal, 'wizard-cuff-rune');
      cuff.rotation.x = Math.PI / 2;
      cuff.position.y = -0.55;
      const hand = new THREE.Mesh(handGeometry, skin);
      hand.position.set(0, -0.76, 0.02);
      pivot.add(sleeve, bracer, cuff, hand);
      if (side < 0) {
        const book = this.createSpellbook();
        book.position.set(-0.1, -0.77, 0.18);
        book.rotation.set(0.28, 0.2, -0.25);
        pivot.add(book);
      }
    }

    const boots = new THREE.Group();
    boots.name = 'wizard-boots';
    for (const side of [-1, 1]) {
      const boot = new THREE.Mesh(bootGeometry, darkCloth);
      boot.position.set(side * 0.22, 0.12, 0.03);
      const toe = this.mesh(new THREE.SphereGeometry(0.15, 12, 10), gold, 'wizard-boot-cap');
      toe.scale.set(1, 0.55, 1.35);
      toe.position.set(side * 0.22, 0.13, 0.17);
      boots.add(boot, toe);
    }

    const staffCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.96, 0),
      new THREE.Vector3(-0.03, -0.2, 0.01),
      new THREE.Vector3(0.04, 0.5, -0.02),
      new THREE.Vector3(0.16, 1.22, 0),
      new THREE.Vector3(0.06, 1.52, 0),
    ]);
    const staffShaft = this.mesh(new THREE.TubeGeometry(staffCurve, 36, 0.052, 9, false), darkCloth, 'wizard-curved-staff');
    const staffGrip = this.mesh(new THREE.LatheGeometry([
      new THREE.Vector2(0.07, 0), new THREE.Vector2(0.08, 0.06), new THREE.Vector2(0.06, 0.42), new THREE.Vector2(0.075, 0.5),
    ], 12), gold, 'wizard-staff-grip');
    staffGrip.position.y = -0.3;
    const staffCrystal = this.mesh(new THREE.OctahedronGeometry(0.29, 2), crystal, 'player-core');
    staffCrystal.scale.set(0.72, 1.24, 0.72);
    staffCrystal.position.set(0.14, 1.42, 0);
    const staffHaloA = this.mesh(new THREE.TorusGeometry(0.38, 0.035, 8, 40), gold, 'wizard-staff-halo-a');
    staffHaloA.position.copy(staffCrystal.position);
    staffHaloA.rotation.x = Math.PI / 2;
    const staffHaloB = this.mesh(new THREE.TorusGeometry(0.28, 0.022, 7, 40), eyes, 'wizard-staff-halo-b');
    staffHaloB.position.copy(staffCrystal.position);
    staffHaloB.rotation.y = 0.7;
    const staffProngs = new THREE.Group();
    staffProngs.name = 'wizard-staff-prongs';
    for (let index = 0; index < 4; index += 1) {
      const angle = (Math.PI * 2 * index) / 4;
      const prong = this.mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
        new THREE.Vector3(Math.cos(angle) * 0.15, 1.12, Math.sin(angle) * 0.15),
        new THREE.Vector3(Math.cos(angle) * 0.28, 1.32, Math.sin(angle) * 0.28),
        new THREE.Vector3(Math.cos(angle) * 0.22, 1.62, Math.sin(angle) * 0.22),
      ]), 12, 0.025, 6, false), gold, 'wizard-staff-prong');
      staffProngs.add(prong);
    }
    staff.position.set(0.25, -0.42, -0.08);
    staff.add(staffShaft, staffGrip, staffCrystal, staffHaloA, staffHaloB, staffProngs);
    rightArm.add(staff);

    const amuletChain = this.mesh(new THREE.TorusGeometry(0.13, 0.018, 6, 32), gold, 'wizard-amulet-chain');
    amuletChain.position.set(0, 1.22, 0.49);
    amuletChain.rotation.x = Math.PI / 2;
    const amulet = this.mesh(new THREE.OctahedronGeometry(0.11, 1), crystal, 'wizard-amulet');
    amulet.position.set(0, 1.04, 0.53);

    torso.add(
      robe, innerRobe, mantle, collar, belt, beltBuckle, cape, capeHem,
      chestPlate, chestGem, amuletChain, amulet,
    );
    head.add(hood, hoodRim, face, brow, leftEye, rightEye, hoodGem);
    visual.add(torso, head, leftArm, rightArm, boots);

    const familiar = new THREE.Group();
    familiar.name = 'wizard-familiar-orbit';
    const familiarCore = this.mesh(new THREE.IcosahedronGeometry(0.18, 2), crystal, 'familiar-core');
    const familiarHalo = this.mesh(new THREE.TorusGeometry(0.31, 0.018, 6, 32), gold, 'familiar-halo');
    familiarHalo.rotation.x = Math.PI / 2;
    familiar.add(familiarCore, familiarHalo);
    familiar.position.set(-1.0, 2.0, -0.3);
    visual.add(familiar);

    const arcaneOrbit = new THREE.Group();
    arcaneOrbit.name = 'wizard-orbiting-runes';
    for (let index = 0; index < 5; index += 1) {
      const angle = (Math.PI * 2 * index) / 5;
      const rune = this.mesh(new THREE.OctahedronGeometry(0.065, 1), index % 2 ? gold : crystal, 'wizard-floating-rune');
      rune.position.set(Math.cos(angle) * 0.85, 1.2 + Math.sin(angle) * 0.3, Math.sin(angle) * 0.72);
      arcaneOrbit.add(rune);
    }
    visual.add(arcaneOrbit);

    const rig: WizardRig = { root, torso, head, leftArm, rightArm, staff };
    return {
      rig,
      proceduralRoot: visual,
      update: (deltaSeconds, worldTime) => {
        for (const uniform of this.windUniforms) uniform.value = worldTime;
        familiar.position.set(
          -1.02 + Math.sin(worldTime * 0.74) * 0.18,
          1.98 + Math.sin(worldTime * 1.8) * 0.14,
          -0.34 + Math.cos(worldTime * 0.74) * 0.2,
        );
        familiar.rotation.y += deltaSeconds * 0.65;
        arcaneOrbit.rotation.y = worldTime * 0.42;
        arcaneOrbit.rotation.x = Math.sin(worldTime * 0.6) * 0.12;
      },
      dispose: () => {
        for (const geometry of this.geometries) geometry.dispose();
        for (const material of this.materials) material.dispose();
        this.geometries.clear();
        this.materials.clear();
      },
    };
  }

  private createSpellbook(): THREE.Group {
    const book = new THREE.Group();
    book.name = 'wizard-spellbook';
    const coverShape = new THREE.Shape();
    coverShape.moveTo(-0.22, -0.28);
    coverShape.lineTo(0.22, -0.28);
    coverShape.lineTo(0.2, 0.28);
    coverShape.quadraticCurveTo(0, 0.33, -0.2, 0.28);
    coverShape.closePath();
    const coverGeometry = this.geometry(new THREE.ExtrudeGeometry(coverShape, {
      depth: 0.035, bevelEnabled: true, bevelSegments: 2, steps: 1, bevelSize: 0.012, bevelThickness: 0.012,
    }));
    const coverMaterial = this.standard({ color: 0x63384b, roughness: 0.62, metalness: 0.16 });
    const cover = new THREE.Mesh(coverGeometry, coverMaterial);
    cover.castShadow = true;
    const pageShape = new THREE.Shape();
    pageShape.moveTo(-0.18, -0.24);
    pageShape.lineTo(0, -0.2);
    pageShape.lineTo(0, 0.23);
    pageShape.lineTo(-0.18, 0.25);
    pageShape.closePath();
    const pageGeometry = this.geometry(new THREE.ShapeGeometry(pageShape));
    const pageMaterial = this.standard({ color: 0xf0d6a5, roughness: 0.94, metalness: 0 });
    const leftPage = new THREE.Mesh(pageGeometry, pageMaterial);
    leftPage.position.set(-0.01, 0, 0.04);
    leftPage.rotation.y = -0.05;
    const rightPage = new THREE.Mesh(pageGeometry, pageMaterial);
    rightPage.position.set(0.01, 0, 0.04);
    rightPage.scale.x = -1;
    const spine = this.mesh(new THREE.TubeGeometry(new THREE.LineCurve3(
      new THREE.Vector3(0, -0.26, 0.05), new THREE.Vector3(0, 0.27, 0.05),
    ), 8, 0.025, 6, false), this.standard({ color: 0xd6a34b, metalness: 0.8, roughness: 0.3 }), 'wizard-book-spine');
    book.add(cover, leftPage, rightPage, spine);
    return book;
  }
}
