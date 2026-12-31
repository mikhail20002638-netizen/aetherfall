import * as THREE from 'three';

export class SoulSpiritSystem {
  constructor(scene, count = 2) {
    if (!scene || typeof scene.add !== 'function') throw new TypeError('SoulSpiritSystem requires a Three.js scene');
    if (!Number.isInteger(count) || count < 1 || count > 6) throw new RangeError('SoulSpiritSystem count must be between 1 and 6');
    this.scene = scene;
    this.disposed = false;
    this.bodyGeometry = new THREE.IcosahedronGeometry(0.22, 1);
    this.haloGeometry = new THREE.TorusGeometry(0.27, 0.025, 8, 24);
    this.eyeGeometry = new THREE.SphereGeometry(0.035, 8, 8);
    this.bodyMaterial = new THREE.MeshStandardMaterial({
      color: 0xcbb7ee,
      emissive: 0x8e55d3,
      emissiveIntensity: 1.2,
      roughness: 0.28,
      metalness: 0.12,
      transparent: true,
      opacity: 0.88,
    });
    this.haloMaterial = new THREE.MeshBasicMaterial({
      color: 0xd8b4ff,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.eyeMaterial = new THREE.MeshBasicMaterial({ color: 0xf7e5ff });
    this.spirits = [];

    for (let index = 0; index < count; index += 1) {
      const group = new THREE.Group();
      const body = new THREE.Mesh(this.bodyGeometry, this.bodyMaterial);
      body.scale.set(0.9, 1.3, 0.9);
      const halo = new THREE.Mesh(this.haloGeometry, this.haloMaterial);
      halo.rotation.x = Math.PI / 2.8;
      halo.scale.setScalar(1.05);
      const leftEye = new THREE.Mesh(this.eyeGeometry, this.eyeMaterial);
      const rightEye = new THREE.Mesh(this.eyeGeometry, this.eyeMaterial);
      leftEye.position.set(-0.075, 0.02, 0.18);
      rightEye.position.set(0.075, 0.02, 0.18);
      group.add(body, halo, leftEye, rightEye);
      group.visible = false;
      this.scene.add(group);
      this.spirits.push({
        group,
        halo,
        body,
        phase: index * Math.PI,
        attackCooldown: 0.7 + index * 1.2,
      });
    }
  }

  update(deltaSeconds, worldTime, ownerPosition, targets, enabled, onAttack) {
    if (this.disposed || !Number.isFinite(deltaSeconds) || deltaSeconds <= 0 ||
        !ownerPosition || !Array.isArray(targets) || typeof onAttack !== 'function') return;
    for (const spirit of this.spirits) {
      spirit.group.visible = enabled;
      if (!enabled) continue;
      const orbit = worldTime * 1.12 + spirit.phase;
      spirit.group.position.set(
        ownerPosition.x + Math.cos(orbit) * 1.32,
        0.95 + Math.sin(worldTime * 2.4 + spirit.phase) * 0.19,
        ownerPosition.z + Math.sin(orbit) * 1.32,
      );
      spirit.group.rotation.y = -orbit;
      spirit.halo.rotation.z += deltaSeconds * 1.8;
      spirit.body.rotation.x += deltaSeconds * 0.9;
      spirit.attackCooldown = Math.max(0, spirit.attackCooldown - deltaSeconds);
      if (spirit.attackCooldown > 0) continue;

      let nearest = null;
      let nearestDistanceSq = 7.5 * 7.5;
      for (const target of targets) {
        if (!target || !target.group) continue;
        const dx = target.group.position.x - spirit.group.position.x;
        const dz = target.group.position.z - spirit.group.position.z;
        const distanceSq = dx * dx + dz * dz;
        if (distanceSq < nearestDistanceSq) {
          nearestDistanceSq = distanceSq;
          nearest = target;
        }
      }
      spirit.attackCooldown = nearest ? 2.65 : 0.45;
      if (nearest && onAttack(nearest, spirit.group.position) === false) break;
    }
  }

  clear() {
    if (this.disposed) return;
    for (const spirit of this.spirits) {
      spirit.group.visible = false;
      spirit.attackCooldown = 0.7;
    }
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    for (const spirit of this.spirits) this.scene.remove(spirit.group);
    this.bodyGeometry.dispose();
    this.haloGeometry.dispose();
    this.eyeGeometry.dispose();
    this.bodyMaterial.dispose();
    this.haloMaterial.dispose();
    this.eyeMaterial.dispose();
    this.spirits.length = 0;
  }
}
