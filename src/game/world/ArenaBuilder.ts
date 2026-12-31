import * as THREE from 'three';
import { PILLAR_OBSTACLES, RUIN_OBSTACLES } from '../arena/arenaConfig.js';
import { TextureFactory } from './TextureFactory.js';
import {
  attachWindToStandardMaterial,
  createFlameMaterial,
  createPortalMaterial,
  createSunsetSkyMaterial,
  createWaterfallMaterial,
  createWaterMaterial,
  setShaderTime,
} from './WorldShaders.js';

export interface ArenaEnvironment {
  update(worldTime: number, deltaSeconds: number): void;
  setQuality(quality: 'low' | 'medium' | 'high'): void;
  hitProp(startX: number, startZ: number, endX: number, endZ: number, projectileRadius: number, hitPosition: THREE.Vector3): boolean;
  resetProps(): void;
  dispose(): void;
}

export class ArenaBuilder {
  private readonly textures = new TextureFactory();
  private readonly geometries = new Set<THREE.BufferGeometry>();
  private readonly ownedObjects = new Set<THREE.Object3D>();
  private hostScene: THREE.Scene | null = null;
  private previousBackground: THREE.Scene['background'] = null;
  private previousFog: THREE.Scene['fog'] = null;
  private readonly materials = new Set<THREE.Material>();
  private readonly animated: THREE.Material[] = [];
  private readonly windUniforms: Array<{ value: number }> = [];
  private readonly shadowCasters: THREE.Object3D[] = [];
  private quality: 'low' | 'medium' | 'high' = 'medium';
  private sky: THREE.Mesh | null = null;
  private grass: THREE.InstancedMesh | null = null;
  private readonly rotatingGroups: THREE.Object3D[] = [];
  private readonly breakableProps: Array<{
    group: THREE.Group;
    x: number;
    z: number;
    radius: number;
    active: boolean;
  }> = [];
  private disposed = false;

  private geometry<T extends THREE.BufferGeometry>(geometry: T): T {
    this.geometries.add(geometry);
    return this.textures.prepareGeometry(geometry);
  }

  private material<T extends THREE.Material>(material: T): T {
    this.materials.add(material);
    return material;
  }

  private standard(parameters: THREE.MeshStandardMaterialParameters): THREE.MeshStandardMaterial {
    return this.material(new THREE.MeshStandardMaterial(parameters));
  }

  private basic(parameters: THREE.MeshBasicMaterialParameters): THREE.MeshBasicMaterial {
    return this.material(new THREE.MeshBasicMaterial(parameters));
  }

  private addOwned(scene: THREE.Scene, ...objects: THREE.Object3D[]): void {
    for (const object of objects) {
      this.addOwned(scene, object);
      this.ownedObjects.add(object);
    }
  }

  private addMesh(scene: THREE.Scene, geometry: THREE.BufferGeometry, material: THREE.Material, position: THREE.Vector3): THREE.Mesh {
    const mesh = new THREE.Mesh(this.geometry(geometry), material);
    mesh.position.copy(position);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.addOwned(scene, mesh);
    this.shadowCasters.push(mesh);
    return mesh;
  }

  build(scene: THREE.Scene): ArenaEnvironment {
    if (this.hostScene) throw new Error('ArenaBuilder can only build one live environment at a time.');
    this.hostScene = scene;
    this.previousBackground = scene.background;
    this.previousFog = scene.fog;
    scene.background = new THREE.Color(0xf0b875);
    scene.fog = new THREE.Fog(0xd79c5b, 45, 118);

    const skyMaterial = this.material(createSunsetSkyMaterial());
    const skyGeometry = this.geometry(new THREE.SphereGeometry(140, 48, 32));
    this.sky = new THREE.Mesh(skyGeometry, skyMaterial);
    this.sky.name = 'eldoria-sunset-sky';
    this.sky.frustumCulled = false;
    this.addOwned(scene, this.sky);
    this.animated.push(skyMaterial);

    const ambient = new THREE.HemisphereLight(0xffe7c2, 0x47604d, 2.55);
    this.addOwned(scene, ambient);
    const sun = new THREE.DirectionalLight(0xffd18a, 4.2);
    sun.position.set(-22, 31, 16);
    sun.castShadow = true;
    sun.shadow.camera.left = -30;
    sun.shadow.camera.right = 30;
    sun.shadow.camera.top = 30;
    sun.shadow.camera.bottom = -30;
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 85;
    sun.shadow.bias = -0.00015;
    sun.shadow.normalBias = 0.025;
    sun.shadow.mapSize.set(1024, 1024);
    this.addOwned(scene, sun);
    const turquoiseFill = new THREE.DirectionalLight(0x7de7df, 1.65);
    turquoiseFill.position.set(20, 12, -16);
    this.addOwned(scene, turquoiseFill);
    const warmRim = new THREE.PointLight(0xff9a52, 36, 50, 2);
    warmRim.position.set(-8, 7, -12);
    this.addOwned(scene, warmRim);

    this.createIslandPlatform(scene);
    this.createArchitecture(scene);
    this.createRuinDebris(scene);
    this.createWaterAndCliffs(scene);
    this.createVegetation(scene);
    this.createBanners(scene);
    this.createBraziers(scene);
    this.createAmphorae(scene);
    this.createPortal(scene);
    this.setQuality(this.quality);

    return {
      update: (worldTime, deltaSeconds) => {
        if (this.disposed) return;
        for (const material of this.animated) setShaderTime(material, worldTime);
        for (const uniform of this.windUniforms) uniform.value = worldTime;
        if (this.sky) this.sky.rotation.y = Math.sin(worldTime * 0.008) * 0.018;
        for (let index = 0; index < this.rotatingGroups.length; index += 1) {
          const group = this.rotatingGroups[index];
          if (group) group.rotation.z += deltaSeconds * (index % 2 === 0 ? 0.08 : -0.055);
        }
        void deltaSeconds;
      },
      setQuality: (quality) => this.setQuality(quality),
      hitProp: (startX, startZ, endX, endZ, projectileRadius, hitPosition) =>
        this.hitProp(startX, startZ, endX, endZ, projectileRadius, hitPosition),
      resetProps: () => this.resetProps(),
      dispose: () => this.dispose(),
    };
  }

  private createIslandPlatform(scene: THREE.Scene): void {
    const radius = 18.2;
    const shape = this.octagon(radius);
    const platformGeometry = this.geometry(new THREE.ExtrudeGeometry(shape, {
      depth: 1.0,
      bevelEnabled: true,
      bevelSegments: 4,
      steps: 1,
      bevelSize: 0.22,
      bevelThickness: 0.2,
      curveSegments: 2,
    }));
    platformGeometry.rotateX(-Math.PI / 2);
    platformGeometry.computeVertexNormals();
    const platform = new THREE.Mesh(platformGeometry, this.textures.createMaterial('sandstone'));
    platform.name = 'eldoria-octagonal-courtyard';
    platform.position.y = -1.0;
    platform.receiveShadow = true;
    platform.castShadow = true;
    this.addOwned(scene, platform);

    const lowerApron = new THREE.Mesh(
      this.geometry(new THREE.ExtrudeGeometry(this.octagon(19.25), {
        depth: 0.38, bevelEnabled: true, bevelSegments: 2, bevelSize: 0.14, bevelThickness: 0.12,
      })),
      this.textures.createMaterial('basalt'),
    );
    lowerApron.rotation.x = -Math.PI / 2;
    lowerApron.position.y = -1.42;
    lowerApron.receiveShadow = true;
    this.addOwned(scene, lowerApron);

    const innerCourt = new THREE.Mesh(
      this.geometry(new THREE.ExtrudeGeometry(this.octagon(11.25), {
        depth: 0.02, bevelEnabled: true, bevelSegments: 1, bevelSize: 0.01, bevelThickness: 0.01,
      })),
      this.textures.createMaterial('sandstone'),
    );
    innerCourt.rotation.x = -Math.PI / 2;
    innerCourt.position.y = -0.02;
    innerCourt.scale.setScalar(1);
    innerCourt.receiveShadow = true;
    this.addOwned(scene, innerCourt);

    const goldRing = this.addMesh(
      scene,
      new THREE.TorusGeometry(11.7, 0.12, 12, 160),
      this.textures.createMaterial('gold'),
      new THREE.Vector3(0, 0.025, 0),
    );
    goldRing.rotation.x = Math.PI / 2;
    goldRing.castShadow = false;

    const innerRunes = new THREE.Group();
    innerRunes.name = 'eldoria-floor-runes';
    const runeMaterial = this.basic({ color: 0x62c5a6, transparent: true, opacity: 0.74 });
    for (let index = 0; index < 24; index += 1) {
      const angle = (Math.PI * 2 * index) / 24;
      const mark = new THREE.Mesh(
        this.geometry(new THREE.BoxGeometry(0.08, 0.025, index % 3 === 0 ? 0.7 : 0.42)),
        runeMaterial,
      );
      mark.position.set(Math.cos(angle) * 7.1, 0.035, Math.sin(angle) * 7.1);
      mark.rotation.y = -angle;
      innerRunes.add(mark);
    }
    this.addOwned(scene, innerRunes);

    for (let index = 0; index < 8; index += 1) {
      const angle = (Math.PI * 2 * index) / 8 + Math.PI / 8;
      const radiusToPlatform = 16.65;
      const step = new THREE.Mesh(
        this.geometry(new THREE.BoxGeometry(2.9, 0.24, 1.15)),
        this.textures.createMaterial('sandstone'),
      );
      step.position.set(Math.cos(angle) * radiusToPlatform, -0.02, Math.sin(angle) * radiusToPlatform);
      step.rotation.y = -angle;
      step.receiveShadow = true;
      this.addOwned(scene, step);
    }

    for (const x of [-1, 1]) {
      const gallery = new THREE.Mesh(
        this.geometry(new THREE.ExtrudeGeometry(this.rectangle(5.1, 7.4), {
          depth: 0.46, bevelEnabled: true, bevelSegments: 3, bevelSize: 0.12, bevelThickness: 0.08,
        })),
        this.textures.createMaterial('sandstone'),
      );
      gallery.rotation.x = -Math.PI / 2;
      gallery.position.set(x * 13.4, 0.12, 0.2);
      gallery.rotation.z = x * -0.05;
      gallery.name = x < 0 ? 'west-side-gallery' : 'east-side-gallery';
      this.addOwned(scene, gallery);
    }
  }

  private createArchitecture(scene: THREE.Scene): void {
    const columnProfile = [
      new THREE.Vector2(0.48, 0), new THREE.Vector2(0.62, 0.08),
      new THREE.Vector2(0.58, 0.2), new THREE.Vector2(0.42, 0.28),
      new THREE.Vector2(0.36, 0.42), new THREE.Vector2(0.43, 0.58),
      new THREE.Vector2(0.44, 2.95), new THREE.Vector2(0.52, 3.08),
      new THREE.Vector2(0.7, 3.17), new THREE.Vector2(0.72, 3.36),
      new THREE.Vector2(0.55, 3.48), new THREE.Vector2(0.36, 3.55),
    ];
    const columnGeometry = this.geometry(new THREE.LatheGeometry(columnProfile, 20));
    const columnMaterial = this.textures.createMaterial('sandstone');
    const capitalMaterial = this.textures.createMaterial('gold');
    const columnPositions = PILLAR_OBSTACLES.map(({ x, z }) => [x, z] as const);
    for (const [x, z] of columnPositions) {
      const group = new THREE.Group();
      const column = new THREE.Mesh(columnGeometry, columnMaterial);
      column.position.y = 0;
      const base = new THREE.Mesh(this.geometry(new THREE.CylinderGeometry(0.78, 0.9, 0.24, 10)), capitalMaterial);
      base.position.y = 0.12;
      const capital = new THREE.Mesh(this.geometry(new THREE.CylinderGeometry(0.84, 0.66, 0.22, 10)), capitalMaterial);
      capital.position.y = 3.42;
      const collar = new THREE.Mesh(this.geometry(new THREE.TorusGeometry(0.46, 0.055, 9, 48)), capitalMaterial);
      collar.position.y = 0.6;
      const collarTop = new THREE.Mesh(this.geometry(new THREE.TorusGeometry(0.47, 0.04, 9, 48)), capitalMaterial);
      collarTop.position.y = 2.94;
      group.add(column, base, capital, collar, collarTop);
      group.position.set(x, 0, z);
      this.addOwned(scene, group);
      this.shadowCasters.push(group);
    }

    const archCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-2.2, 0.2, 0), new THREE.Vector3(-2.2, 2.9, 0),
      new THREE.Vector3(-1.35, 4.15, 0), new THREE.Vector3(0, 4.55, 0),
      new THREE.Vector3(1.35, 4.15, 0), new THREE.Vector3(2.2, 2.9, 0),
      new THREE.Vector3(2.2, 0.2, 0),
    ]);
    const arch = new THREE.Mesh(
      this.geometry(new THREE.TubeGeometry(archCurve, 56, 0.28, 12, false)),
      capitalMaterial,
    );
    arch.position.set(0, 0, -14.2);
    arch.name = 'eldoria-carved-portal-arch';
    this.addOwned(scene, arch);
    this.shadowCasters.push(arch);

    for (const x of [-2.2, 2.2]) {
      const carvedPier = new THREE.Mesh(
        this.geometry(new THREE.LatheGeometry([
          new THREE.Vector2(0.34, 0), new THREE.Vector2(0.48, 0.12),
          new THREE.Vector2(0.38, 0.24), new THREE.Vector2(0.31, 0.4),
          new THREE.Vector2(0.31, 2.75), new THREE.Vector2(0.44, 2.9),
          new THREE.Vector2(0.5, 3.08), new THREE.Vector2(0.37, 3.2),
        ], 18)),
        columnMaterial,
      );
      carvedPier.position.set(x, 0, -14.2);
      this.addOwned(scene, carvedPier);
    }

    for (let index = 0; index < 16; index += 1) {
      const angle = (Math.PI * 2 * index) / 16;
      const towerRadius = 30 + (index % 4) * 3.5;
      const tower = new THREE.Group();
      const body = new THREE.Mesh(
        this.geometry(new THREE.LatheGeometry([
          new THREE.Vector2(0.48, 0), new THREE.Vector2(0.6, 0.2),
          new THREE.Vector2(0.42, 0.4), new THREE.Vector2(0.38, 3.2),
          new THREE.Vector2(0.58, 3.4), new THREE.Vector2(0.31, 3.65),
          new THREE.Vector2(0.04, 4.5),
        ], 12)),
        columnMaterial,
      );
      tower.add(body);
      tower.position.set(Math.cos(angle) * towerRadius, -1.0, Math.sin(angle) * towerRadius);
      tower.scale.setScalar(1.15 + (index % 3) * 0.42);
      this.addOwned(scene, tower);
    }

    const carvedArchGeometry = this.geometry(new THREE.TorusGeometry(2.25, 0.12, 10, 64, Math.PI));
    for (const side of [-1, 1]) {
      const brokenArch = new THREE.Mesh(carvedArchGeometry, capitalMaterial);
      brokenArch.position.set(side * 13.5, 2.55, -4.5);
      brokenArch.rotation.z = side < 0 ? Math.PI : 0;
      brokenArch.rotation.y = Math.PI / 2;
      this.addOwned(scene, brokenArch);
    }
  }

  private createRuinDebris(scene: THREE.Scene): void {
    const rubbleMaterial = this.textures.createMaterial('basalt');
    const mossMaterial = this.textures.createMaterial('moss');
    const rubbleGeometry = this.geometry(new THREE.IcosahedronGeometry(0.76, 1));
    const positions = rubbleGeometry.getAttribute('position');
    for (let index = 0; index < positions.count; index += 1) {
      const x = positions.getX(index);
      const y = positions.getY(index);
      const z = positions.getZ(index);
      const noise = Math.sin(x * 7.3 + z * 4.1) * 0.09 + Math.cos(y * 6.2 - x * 2.4) * 0.065;
      positions.setXYZ(index, x * (1 + noise), y * (1 + noise * 0.7), z * (1 + noise));
    }
    rubbleGeometry.computeVertexNormals();

    for (let index = 0; index < RUIN_OBSTACLES.length; index += 1) {
      const obstacle = RUIN_OBSTACLES[index];
      if (!obstacle) continue;
      const ruin = new THREE.Group();
      ruin.name = 'eldoria-visible-collision-rubble-' + obstacle.id;
      const footing = new THREE.Mesh(
        this.geometry(new THREE.CylinderGeometry(0.78, 0.98, 0.24, 8)),
        rubbleMaterial,
      );
      footing.position.y = 0.12;
      ruin.add(footing);

      for (let shardIndex = 0; shardIndex < 4; shardIndex += 1) {
        const angle = shardIndex * 2.399963 + index * 0.41;
        const shard = new THREE.Mesh(rubbleGeometry, shardIndex % 2 === 0 ? rubbleMaterial : mossMaterial);
        shard.scale.set(
          0.58 + (shardIndex % 2) * 0.15,
          0.55 + ((shardIndex + index) % 3) * 0.12,
          0.6 + (shardIndex % 3) * 0.09,
        );
        shard.position.set(Math.cos(angle) * 0.28, 0.42 + (shardIndex % 2) * 0.12, Math.sin(angle) * 0.28);
        shard.rotation.set(shardIndex * 0.23, angle, -0.17 + shardIndex * 0.11);
        ruin.add(shard);
      }

      const rune = new THREE.Mesh(
        this.geometry(new THREE.TorusGeometry(0.42, 0.025, 7, 36)),
        this.basic({ color: 0x64c9ad, transparent: true, opacity: 0.54 }),
      );
      rune.rotation.x = Math.PI / 2;
      rune.position.y = 0.28;
      ruin.add(rune);
      ruin.position.set(obstacle.x, 0, obstacle.z);
      this.addOwned(scene, ruin);
      this.shadowCasters.push(ruin);
    }
  }

  private createWaterAndCliffs(scene: THREE.Scene): void {
    const waterMaterial = this.material(createWaterMaterial());
    const pool = new THREE.Mesh(this.geometry(new THREE.PlaneGeometry(74, 74, 96, 96)), waterMaterial);
    pool.rotation.x = -Math.PI / 2;
    pool.position.y = -7.4;
    pool.name = 'eldoria-turquoise-waterfall-basin';
    pool.receiveShadow = false;
    this.addOwned(scene, pool);
    this.animated.push(waterMaterial);

    const waterfallMaterial = this.material(createWaterfallMaterial());
    for (const x of [-9, -3, 3, 9]) {
      const waterfall = new THREE.Mesh(this.geometry(new THREE.PlaneGeometry(2.3, 8.1, 10, 28)), waterfallMaterial);
      waterfall.position.set(x, -3.2, -18.0);
      waterfall.rotation.y = x * 0.012;
      this.addOwned(scene, waterfall);
    }
    this.animated.push(waterfallMaterial);

    const cliffGeometry = this.geometry(new THREE.IcosahedronGeometry(2.8, 2));
    const positions = cliffGeometry.getAttribute('position');
    for (let index = 0; index < positions.count; index += 1) {
      const x = positions.getX(index);
      const y = positions.getY(index);
      const z = positions.getZ(index);
      const ripple = 1 + Math.sin(x * 2.7 + z * 1.9) * 0.1 + Math.cos(y * 3.3 - x) * 0.08;
      positions.setXYZ(index, x * ripple, y * (1 + Math.sin(z * 4.2) * 0.06), z * ripple);
    }
    cliffGeometry.computeVertexNormals();
    const cliffMaterial = this.textures.createMaterial('basalt');
    for (let index = 0; index < 24; index += 1) {
      const angle = (Math.PI * 2 * index) / 24;
      const rock = new THREE.Mesh(cliffGeometry, cliffMaterial);
      rock.position.set(Math.cos(angle) * 19.3, -2.35 - (index % 3) * 0.34, Math.sin(angle) * 19.3);
      rock.scale.set(1.2 + (index % 3) * 0.2, 1.3 + (index % 4) * 0.22, 1.1 + (index % 2) * 0.25);
      rock.rotation.set(index * 0.13, angle, index * 0.09);
      rock.castShadow = true;
      this.addOwned(scene, rock);
      this.shadowCasters.push(rock);
    }

    const shoreline = new THREE.Mesh(
      this.geometry(new THREE.TorusGeometry(23.5, 0.38, 12, 144)),
      this.textures.createMaterial('moss'),
    );
    shoreline.rotation.x = Math.PI / 2;
    shoreline.position.y = -6.9;
    shoreline.scale.set(1.0, 0.92, 1.0);
    this.addOwned(scene, shoreline);

    for (const x of [-7, 7]) {
      const spray = new THREE.PointLight(0x47e0d1, 28, 13, 2);
      spray.position.set(x, -4.8, -15.5);
      this.addOwned(scene, spray);
    }
  }

  private createVegetation(scene: THREE.Scene): void {
    const grassGeometry = this.geometry(new THREE.BufferGeometry());
    const grassPositions = new Float32Array([
      -0.055, 0, 0, 0.055, 0, 0, -0.018, 0.82, 0,
      0.005, 0, 0.025, 0.105, 0, 0.025, 0.035, 0.72, 0.025,
    ]);
    grassGeometry.setAttribute('position', new THREE.Float32BufferAttribute(grassPositions, 3));
    grassGeometry.setAttribute('uv', new THREE.Float32BufferAttribute([
      0, 0, 1, 0, 0.36, 1,
      0, 0, 1, 0, 0.36, 1,
    ], 2));
    grassGeometry.computeVertexNormals();

    const grassMaterial = this.standard({
      color: 0x5e9d55,
      roughness: 0.92,
      metalness: 0.02,
      side: THREE.DoubleSide,
      vertexColors: true,
    });
    this.windUniforms.push(attachWindToStandardMaterial(grassMaterial));

    const grass = new THREE.InstancedMesh(grassGeometry, grassMaterial, 760);
    this.grass = grass;
    grass.name = 'eldoria-instanced-wind-grass';
    grass.instanceMatrix.setUsage(THREE.StaticDrawUsage);
    const dummy = new THREE.Object3D();
    for (let index = 0; index < 760; index += 1) {
      const angle = index * 2.399963;
      const radius = 9.3 + ((index * 37) % 530) / 100;
      dummy.position.set(Math.cos(angle) * radius, 0.04, Math.sin(angle) * radius);
      dummy.rotation.set(0, angle * 0.62, 0);
      const scale = 0.55 + ((index * 19) % 50) / 100;
      dummy.scale.set(scale, scale, scale);
      dummy.updateMatrix();
      grass.setMatrixAt(index, dummy.matrix);
      const tint = new THREE.Color().setHSL(0.27 + ((index * 7) % 10) * 0.003, 0.42, 0.34 + ((index * 11) % 8) * 0.015);
      grass.setColorAt(index, tint);
    }
    grass.instanceMatrix.needsUpdate = true;
    if (grass.instanceColor) grass.instanceColor.needsUpdate = true;
    grass.castShadow = false;
    grass.receiveShadow = true;
    this.addOwned(scene, grass);

    const mossPatches = new THREE.Group();
    mossPatches.name = 'eldoria-moss-patches';
    for (let index = 0; index < 22; index += 1) {
      const angle = index * 2.4;
      const patch = new THREE.Mesh(
        this.geometry(new THREE.CircleGeometry(0.7 + (index % 4) * 0.15, 12)),
        this.textures.createMaterial('moss'),
      );
      patch.rotation.x = -Math.PI / 2;
      patch.position.set(Math.cos(angle) * (8.5 + (index % 5) * 1.15), 0.012, Math.sin(angle) * (8.5 + (index % 5) * 1.15));
      patch.scale.set(1.2, 0.65, 0.85);
      patch.rotation.z = angle * 0.3;
      mossPatches.add(patch);
    }
    this.addOwned(scene, mossPatches);

    const flowerMaterial = this.material(new THREE.PointsMaterial({ color: 0xf7b7a3, transparent: true, opacity: 0.92, size: 0.085, sizeAttenuation: true }));
    const petalPositions = new Float32Array(180 * 3);
    for (let index = 0; index < 180; index += 1) {
      petalPositions[index * 3] = Math.sin(index * 71.9) * 18;
      petalPositions[index * 3 + 1] = 1.2 + (index % 17) * 0.28;
      petalPositions[index * 3 + 2] = Math.cos(index * 17.3) * 18;
    }
    const petalsGeometry = this.geometry(new THREE.BufferGeometry());
    petalsGeometry.setAttribute('position', new THREE.Float32BufferAttribute(petalPositions, 3));
    const petals = new THREE.Points(petalsGeometry, flowerMaterial);
    petals.name = 'eldoria-floating-sakura-petals';
    this.addOwned(scene, petals);
  }

  private createBanners(scene: THREE.Scene): void {
    const bannerMaterial = new THREE.MeshStandardMaterial({
      color: 0x963c37,
      roughness: 0.78,
      metalness: 0.04,
      side: THREE.DoubleSide,
      emissive: 0x2d0b0b,
      emissiveIntensity: 0.15,
    });
    this.materials.add(bannerMaterial);
    this.windUniforms.push(attachWindToStandardMaterial(bannerMaterial));
    const clothGeometry = this.geometry(new THREE.PlaneGeometry(1.65, 2.45, 16, 18));
    const staffGeometry = this.geometry(new THREE.LatheGeometry([
      new THREE.Vector2(0.035, 0), new THREE.Vector2(0.06, 0.08), new THREE.Vector2(0.04, 3.8),
      new THREE.Vector2(0.08, 3.9), new THREE.Vector2(0.01, 4.18),
    ], 10));
    for (const [x, z, rotation] of [[-12.5, -7, 0.2], [12.5, -7, -0.2], [-12.5, 7, 0.2], [12.5, 7, -0.2]] as const) {
      const flag = new THREE.Group();
      const pole = new THREE.Mesh(staffGeometry, this.textures.createMaterial('gold'));
      const cloth = new THREE.Mesh(clothGeometry, bannerMaterial);
      cloth.position.set(0.82, 3.1, 0.02);
      const topRail = new THREE.Mesh(this.geometry(new THREE.TubeGeometry(new THREE.LineCurve3(
        new THREE.Vector3(0, 4.0, 0), new THREE.Vector3(1.7, 4.0, 0),
      ), 16, 0.035, 7, false)), this.textures.createMaterial('gold'));
      flag.add(pole, cloth, topRail);
      flag.position.set(x, -0.05, z);
      flag.rotation.y = rotation;
      this.addOwned(scene, flag);
    }
  }

  private createBraziers(scene: THREE.Scene): void {
    const bronze = this.textures.createMaterial('gold');
    const bowlProfile = [
      new THREE.Vector2(0.22, 0), new THREE.Vector2(0.35, 0.08),
      new THREE.Vector2(0.52, 0.34), new THREE.Vector2(0.48, 0.45),
      new THREE.Vector2(0.34, 0.5),
    ];
    const bowlGeometry = this.geometry(new THREE.LatheGeometry(bowlProfile, 20));
    const standGeometry = this.geometry(new THREE.LatheGeometry([
      new THREE.Vector2(0.16, 0), new THREE.Vector2(0.22, 0.1),
      new THREE.Vector2(0.11, 0.22), new THREE.Vector2(0.1, 1.2),
      new THREE.Vector2(0.26, 1.32), new THREE.Vector2(0.18, 1.43),
    ], 16));
    const flameMaterial = this.material(createFlameMaterial());
    this.animated.push(flameMaterial);
    for (const [x, z] of [[-8.8, -9.5], [8.8, -9.5], [-8.8, 9.5], [8.8, 9.5]] as const) {
      const brazier = new THREE.Group();
      const stand = new THREE.Mesh(standGeometry, bronze);
      const bowl = new THREE.Mesh(bowlGeometry, bronze);
      bowl.position.y = 1.38;
      const flame = new THREE.Mesh(this.geometry(new THREE.ConeGeometry(0.27, 1.05, 14, 5, true)), flameMaterial);
      flame.position.y = 2.06;
      flame.scale.set(1, 1.12, 1);
      const halo = new THREE.Mesh(this.geometry(new THREE.TorusGeometry(0.34, 0.022, 6, 28)), this.basic({ color: 0xffc15e, transparent: true, opacity: 0.76 }));
      halo.rotation.x = Math.PI / 2;
      halo.position.y = 1.78;
      brazier.add(stand, bowl, flame, halo);
      brazier.position.set(x, 0, z);
      this.addOwned(scene, brazier);
      const light = new THREE.PointLight(0xff8a36, 18, 10, 2);
      light.position.set(x, 2.2, z);
      this.addOwned(scene, light);
    }
  }

  private createAmphorae(scene: THREE.Scene): void {
    const pottery = this.standard({ color: 0xa45c3a, roughness: 0.55, metalness: 0.18 });
    const glaze = this.basic({ color: 0x4aaea2, transparent: true, opacity: 0.8 });
    const profile = [
      new THREE.Vector2(0.05, 0), new THREE.Vector2(0.22, 0.06),
      new THREE.Vector2(0.36, 0.22), new THREE.Vector2(0.47, 0.55),
      new THREE.Vector2(0.39, 0.92), new THREE.Vector2(0.22, 1.18),
      new THREE.Vector2(0.16, 1.28), new THREE.Vector2(0.2, 1.36),
      new THREE.Vector2(0.15, 1.43),
    ];
    const vesselGeometry = this.geometry(new THREE.LatheGeometry(profile, 24));
    const handleCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.32, 1.08, 0), new THREE.Vector3(0.65, 1.15, 0.04),
      new THREE.Vector3(0.72, 0.78, 0.04), new THREE.Vector3(0.42, 0.55, 0),
    ]);
    const handleGeometry = this.geometry(new THREE.TubeGeometry(handleCurve, 18, 0.045, 8, false));
    for (let index = 0; index < 8; index += 1) {
      const angle = (Math.PI * 2 * index) / 8;
      const vessel = new THREE.Group();
      const body = new THREE.Mesh(vesselGeometry, pottery);
      const handle = new THREE.Mesh(handleGeometry, pottery);
      const band = new THREE.Mesh(this.geometry(new THREE.TorusGeometry(0.36, 0.027, 7, 36)), glaze);
      band.position.y = 0.72;
      vessel.add(body, handle, band);
      const x = Math.cos(angle) * 10.8;
      const z = Math.sin(angle) * 10.8;
      const scale = 0.74 + (index % 3) * 0.08;
      vessel.position.set(x, 0.02, z);
      vessel.rotation.y = angle;
      vessel.scale.setScalar(scale);
      this.addOwned(scene, vessel);
      this.breakableProps.push({ group: vessel, x, z, radius: 0.66 * scale, active: true });
    }
  }

  private hitProp(
    startX: number,
    startZ: number,
    endX: number,
    endZ: number,
    projectileRadius: number,
    hitPosition: THREE.Vector3,
  ): boolean {
    const segmentX = endX - startX;
    const segmentZ = endZ - startZ;
    const lengthSq = segmentX * segmentX + segmentZ * segmentZ;
    for (let index = 0; index < this.breakableProps.length; index += 1) {
      const prop = this.breakableProps[index];
      if (!prop || !prop.active) continue;
      const t = lengthSq > 1e-8
        ? THREE.MathUtils.clamp(((prop.x - startX) * segmentX + (prop.z - startZ) * segmentZ) / lengthSq, 0, 1)
        : 0;
      const nearestX = startX + segmentX * t;
      const nearestZ = startZ + segmentZ * t;
      const dx = prop.x - nearestX;
      const dz = prop.z - nearestZ;
      const combinedRadius = prop.radius + projectileRadius;
      if (dx * dx + dz * dz > combinedRadius * combinedRadius) continue;
      prop.active = false;
      prop.group.visible = false;
      hitPosition.set(prop.x, 0.78, prop.z);
      return true;
    }
    return false;
  }

  private resetProps(): void {
    for (const prop of this.breakableProps) {
      prop.active = true;
      prop.group.visible = true;
    }
  }

  private createPortal(scene: THREE.Scene): void {
    const portalGroup = new THREE.Group();
    portalGroup.name = 'eldoria-ether-gate';
    portalGroup.position.set(0, 4.1, -17.25);
    const portalMaterial = this.material(createPortalMaterial());
    const portal = new THREE.Mesh(this.geometry(new THREE.CircleGeometry(3.12, 96)), portalMaterial);
    portal.name = 'eldoria-vortex-shader';
    portalGroup.add(portal);
    this.animated.push(portalMaterial);

    const ringMaterial = this.textures.createMaterial('gold');
    const outer = new THREE.Mesh(this.geometry(new THREE.TorusGeometry(3.7, 0.18, 14, 96)), ringMaterial);
    const inner = new THREE.Mesh(this.geometry(new THREE.TorusGeometry(3.16, 0.045, 8, 96)), this.basic({ color: 0x80e8dc, transparent: true, opacity: 0.9 }));
    inner.position.z = 0.055;
    const orbit = new THREE.Mesh(this.geometry(new THREE.TorusGeometry(3.42, 0.035, 8, 96)), this.basic({ color: 0xb19aff, transparent: true, opacity: 0.88 }));
    orbit.position.z = 0.08;
    orbit.rotation.z = 0.42;
    portalGroup.add(outer, inner, orbit);

    for (let index = 0; index < 8; index += 1) {
      const angle = (Math.PI * 2 * index) / 8;
      const shard = new THREE.Mesh(this.geometry(new THREE.OctahedronGeometry(0.26, 1)), this.basic({ color: index % 2 ? 0x78e9de : 0xf3bd66, transparent: true, opacity: 0.94 }));
      shard.position.set(Math.cos(angle) * 3.75, Math.sin(angle) * 3.75, 0.12);
      shard.rotation.z = angle;
      portalGroup.add(shard);
    }
    this.addOwned(scene, portalGroup);
    this.rotatingGroups.push(portalGroup);

    const portalLight = new THREE.PointLight(0x48ded7, 38, 22, 2);
    portalLight.position.set(0, 4.2, -15.4);
    this.addOwned(scene, portalLight);
  }

  private octagon(radius: number): THREE.Shape {
    const shape = new THREE.Shape();
    for (let index = 0; index < 8; index += 1) {
      const angle = (Math.PI * 2 * index) / 8 + Math.PI / 8;
      const x = Math.cos(angle) * radius;
      const y = Math.sin(angle) * radius;
      if (index === 0) shape.moveTo(x, y);
      else shape.lineTo(x, y);
    }
    shape.closePath();
    return shape;
  }

  private rectangle(width: number, depth: number): THREE.Shape {
    const shape = new THREE.Shape();
    shape.moveTo(-width / 2, -depth / 2);
    shape.lineTo(width / 2, -depth / 2);
    shape.lineTo(width / 2, depth / 2);
    shape.lineTo(-width / 2, depth / 2);
    shape.closePath();
    return shape;
  }

  private setQuality(quality: 'low' | 'medium' | 'high'): void {
    this.quality = quality;
    if (this.grass) {
      this.grass.count = quality === 'low' ? 180 : quality === 'medium' ? 460 : 760;
    }
    for (const object of this.shadowCasters) {
      object.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          child.castShadow = quality !== 'low';
          child.receiveShadow = quality !== 'low';
        }
      });
    }
  }

  private dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const object of this.ownedObjects) object.removeFromParent();
    this.ownedObjects.clear();
    if (this.hostScene) {
      this.hostScene.background = this.previousBackground;
      this.hostScene.fog = this.previousFog;
    }
    this.hostScene = null;
    this.previousBackground = null;
    this.previousFog = null;
    for (const geometry of this.geometries) geometry.dispose();
    for (const material of this.materials) material.dispose();
    this.textures.dispose();
    this.geometries.clear();
    this.materials.clear();
    this.animated.length = 0;
    this.windUniforms.length = 0;
    this.shadowCasters.length = 0;
    this.rotatingGroups.length = 0;
    this.breakableProps.length = 0;
    this.grass = null;
  }
}
