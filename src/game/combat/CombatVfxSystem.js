import * as THREE from 'three';

const ELEMENT_COLORS = Object.freeze({
  fire: 0xff7741,
  frost: 0x8beaff,
  storm: 0xc3a5ff,
  void: 0xec8de0,
  time: 0x9df0c2,
});

const RING_VERTEX_SHADER = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const RING_FRAGMENT_SHADER = `
  uniform vec3 uColor;
  uniform float uTime;
  uniform float uOpacity;
  varying vec2 vUv;
  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float radius = length(p);
    float bands = sin(radius * 28.0 - uTime * 5.4) * 0.5 + 0.5;
    float spokes = sin(atan(p.y, p.x) * 12.0 + uTime * 2.1) * 0.5 + 0.5;
    float inner = smoothstep(0.20, 0.42, radius);
    float outer = 1.0 - smoothstep(0.78, 1.0, radius);
    float alpha = (0.25 + bands * 0.45 + spokes * 0.22) * inner * outer * uOpacity;
    vec3 color = uColor * (1.0 + bands * 0.65 + spokes * 0.25);
    gl_FragColor = vec4(color, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export class CombatVfxSystem {
  constructor(scene, capacity = 18, lightningCapacity = 12, trailCapacity = 96) {
    if (!scene || typeof scene.add !== 'function') throw new TypeError('CombatVfxSystem requires a Three.js scene');
    if (!Number.isInteger(capacity) || capacity < 1 ||
        !Number.isInteger(lightningCapacity) || lightningCapacity < 1 ||
        !Number.isInteger(trailCapacity) || trailCapacity < 1) {
      throw new TypeError('CombatVfxSystem capacities must be positive integers');
    }
    this.scene = scene;
    this.disposed = false;
    this.effects = [];
    this.lightnings = [];
    this.trails = [];
    this.nextTrailIndex = 0;
    this.ringGeometry = new THREE.RingGeometry(0.55, 1, 64);
    this.shardGeometry = new THREE.OctahedronGeometry(0.22, 0);
    this.trailGeometry = new THREE.OctahedronGeometry(0.07, 0);
    this.trailMaterials = Object.fromEntries(
      Object.entries(ELEMENT_COLORS).map(([element, color]) => [element, new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.82,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })]),
    );
    for (let index = 0; index < capacity; index += 1) {
      const group = new THREE.Group();
      const ringMaterial = new THREE.ShaderMaterial({
        uniforms: {
          uColor: { value: new THREE.Color(0xffffff) },
          uTime: { value: 0 },
          uOpacity: { value: 0 },
        },
        vertexShader: RING_VERTEX_SHADER,
        fragmentShader: RING_FRAGMENT_SHADER,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      });
      const ring = new THREE.Mesh(this.ringGeometry, ringMaterial);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.08;
      group.add(ring);

      const shards = [];
      const shardMaterials = [];
      for (let shardIndex = 0; shardIndex < 5; shardIndex += 1) {
        const material = new THREE.MeshBasicMaterial({
          color: 0xffffff,
          transparent: true,
          opacity: 0.9,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const shard = new THREE.Mesh(this.shardGeometry, material);
        shard.visible = false;
        group.add(shard);
        shards.push(shard);
        shardMaterials.push(material);
      }
      group.visible = false;
      this.scene.add(group);
      this.effects.push({
        group,
        ring,
        ringMaterial,
        shards,
        shardMaterials,
        life: 0,
        maxLife: 0.52,
        active: false,
        element: 'time',
      });
    }

    for (let index = 0; index < trailCapacity; index += 1) {
      const mesh = new THREE.Mesh(this.trailGeometry, this.trailMaterials.time);
      mesh.visible = false;
      this.scene.add(mesh);
      this.trails.push({ mesh, life: 0, maxLife: 0.18, active: false });
    }

    for (let index = 0; index < lightningCapacity; index += 1) {
      const positions = new Float32Array(7 * 3);
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geometry.setDrawRange(0, 7);
      const material = new THREE.LineBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.94,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const line = new THREE.Line(geometry, material);
      line.frustumCulled = false;
      line.visible = false;
      this.scene.add(line);
      this.lightnings.push({ line, geometry, positions, material, life: 0, active: false });
    }
  }

  spawnImpact(position, element, intensity = 1) {
    if (this.disposed || !position || !Object.hasOwn(ELEMENT_COLORS, element)) return false;
    const effect = this.effects.find((entry) => !entry.active);
    if (!effect) return false;
    const color = ELEMENT_COLORS[element];
    const safeIntensity = THREE.MathUtils.clamp(Number.isFinite(intensity) ? intensity : 1, 0.5, 2.2);
    effect.active = true;
    effect.life = effect.maxLife;
    effect.element = element;
    effect.group.visible = true;
    effect.group.position.set(position.x, 0, position.z);
    effect.ringMaterial.uniforms.uColor.value.setHex(color);
    effect.ringMaterial.uniforms.uOpacity.value = safeIntensity;
    effect.ringMaterial.uniforms.uTime.value = 0;
    effect.ring.scale.setScalar(0.18);
    effect.ring.visible = true;

    for (let index = 0; index < effect.shards.length; index += 1) {
      const shard = effect.shards[index];
      const angle = (Math.PI * 2 * index) / effect.shards.length + Math.random() * 0.14;
      const radius = 0.3 + Math.random() * 0.28;
      if (element === 'fire' && index === 0) {
        shard.position.set(0, 3.6, 0);
        shard.rotation.set(0.4, angle, 0.3);
        shard.scale.set(0.9, 1.45, 0.9);
      } else {
        shard.position.set(Math.cos(angle) * radius, element === 'frost' ? 0.16 : 0.18 + Math.random() * 0.22, Math.sin(angle) * radius);
        shard.rotation.set(Math.random() * 0.8, angle, Math.random() * 0.8);
        if (element === 'frost') shard.scale.set(0.48, 1.55, 0.48);
        else shard.scale.setScalar(0.5 + Math.random() * 0.55);
      }
      shard.material.color.setHex(color);
      shard.material.opacity = 0.9;
      shard.visible = true;
    }
    return true;
  }

  spawnTrail(position, element) {
    if (this.disposed || !position || !Object.hasOwn(ELEMENT_COLORS, element)) return false;
    for (let offset = 0; offset < this.trails.length; offset += 1) {
      const index = (this.nextTrailIndex + offset) % this.trails.length;
      const trail = this.trails[index];
      if (trail.active) continue;
      trail.active = true;
      trail.life = trail.maxLife;
      trail.mesh.position.copy(position);
      trail.mesh.material = this.trailMaterials[element];
      trail.mesh.scale.setScalar(0.9);
      trail.mesh.visible = true;
      this.nextTrailIndex = (index + 1) % this.trails.length;
      return true;
    }
    return false;
  }

  spawnLightning(from, to, element = 'storm') {
    if (this.disposed || !from || !to || !Object.hasOwn(ELEMENT_COLORS, element)) return false;
    const effect = this.lightnings.find((entry) => !entry.active);
    if (!effect) return false;
    const dx = to.x - from.x;
    const dz = to.z - from.z;
    for (let index = 0; index < 7; index += 1) {
      const t = index / 6;
      const offset = index === 0 || index === 6 ? 0 : (Math.random() - 0.5) * 0.72;
      effect.positions[index * 3] = from.x + dx * t + offset;
      effect.positions[index * 3 + 1] = 0.72 + Math.sin(t * Math.PI) * 0.42 + Math.abs(offset) * 0.2;
      effect.positions[index * 3 + 2] = from.z + dz * t - offset * 0.55;
    }
    effect.geometry.attributes.position.needsUpdate = true;
    effect.geometry.computeBoundingSphere();
    effect.material.color.setHex(ELEMENT_COLORS[element]);
    effect.line.visible = true;
    effect.life = 0.19;
    effect.active = true;
    effect.material.opacity = 0.94;
    return true;
  }

  clear() {
    if (this.disposed) return;
    for (const effect of this.effects) {
      effect.active = false;
      effect.life = 0;
      effect.group.visible = false;
      effect.ringMaterial.uniforms.uOpacity.value = 0;
      for (const shard of effect.shards) shard.visible = false;
    }
    for (const effect of this.lightnings) {
      effect.active = false;
      effect.life = 0;
      effect.line.visible = false;
    }
    for (const trail of this.trails) {
      trail.active = false;
      trail.life = 0;
      trail.mesh.visible = false;
    }
    this.nextTrailIndex = 0;
  }

  update(deltaSeconds, worldTime) {
    if (this.disposed || !Number.isFinite(deltaSeconds) || deltaSeconds <= 0) return;
    for (const effect of this.effects) {
      if (!effect.active) continue;
      effect.life = Math.max(0, effect.life - deltaSeconds);
      const progress = 1 - effect.life / effect.maxLife;
      effect.ringMaterial.uniforms.uTime.value = worldTime;
      effect.ringMaterial.uniforms.uOpacity.value = (1 - progress) * 0.9;
      effect.ring.scale.setScalar(0.18 + progress * 2.2);
      for (let index = 0; index < effect.shards.length; index += 1) {
        const shard = effect.shards[index];
        if (effect.element === 'fire' && index === 0) {
          shard.position.y = Math.max(0.1, shard.position.y - deltaSeconds * 8.5);
        } else {
          shard.position.y += deltaSeconds * (0.7 + index * 0.09);
        }
        shard.rotation.x += deltaSeconds * (1.7 + index * 0.13);
        shard.rotation.z += deltaSeconds * (1.2 + index * 0.17);
        shard.scale.multiplyScalar(1 - Math.min(0.04, deltaSeconds * 0.38));
        shard.material.opacity = (1 - progress) * 0.9;
      }
      if (effect.life <= 0) {
        effect.active = false;
        effect.group.visible = false;
        effect.shards.forEach((shard) => { shard.visible = false; });
      }
    }

    for (const trail of this.trails) {
      if (!trail.active) continue;
      trail.life = Math.max(0, trail.life - deltaSeconds);
      const scale = trail.life / trail.maxLife;
      trail.mesh.scale.setScalar(0.9 * scale);
      if (trail.life <= 0) {
        trail.active = false;
        trail.mesh.visible = false;
      }
    }

    for (const effect of this.lightnings) {
      if (!effect.active) continue;
      effect.life = Math.max(0, effect.life - deltaSeconds);
      effect.material.opacity = Math.min(1, effect.life / 0.19);
      if (effect.life <= 0) {
        effect.active = false;
        effect.line.visible = false;
      }
    }
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    for (const effect of this.effects) {
      this.scene.remove(effect.group);
      effect.ringMaterial.dispose();
      effect.shardMaterials.forEach((material) => material.dispose());
    }
    for (const effect of this.lightnings) {
      this.scene.remove(effect.line);
      effect.geometry.dispose();
      effect.material.dispose();
    }
    for (const trail of this.trails) this.scene.remove(trail.mesh);
    Object.values(this.trailMaterials).forEach((material) => material.dispose());
    this.trailGeometry.dispose();
    this.ringGeometry.dispose();
    this.shardGeometry.dispose();
    this.effects.length = 0;
    this.lightnings.length = 0;
    this.trails.length = 0;
  }
}
