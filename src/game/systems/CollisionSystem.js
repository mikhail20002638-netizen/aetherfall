const SKIN = 0.015;
const EPSILON = 1e-8;

export class CollisionSystem {
  constructor(boundaryRadius, obstacles, maxIterations = 5) {
    if (!Number.isFinite(boundaryRadius) || boundaryRadius <= 0) {
      throw new RangeError('boundaryRadius must be a positive finite number');
    }
    if (!Array.isArray(obstacles)) throw new TypeError('obstacles must be an array');
    this.boundaryRadius = boundaryRadius;
    this.obstacles = obstacles;
    this.maxIterations = Math.max(1, Math.floor(maxIterations));
  }

  isCircleFree(x, z, radius) {
    if (!Number.isFinite(x) || !Number.isFinite(z) || !Number.isFinite(radius) || radius < 0) return false;
    const maxCenterRadius = this.boundaryRadius - radius;
    if (maxCenterRadius < 0 || x * x + z * z > maxCenterRadius * maxCenterRadius) return false;
    for (let index = 0; index < this.obstacles.length; index += 1) {
      const obstacle = this.obstacles[index];
      const dx = x - obstacle.x;
      const dz = z - obstacle.z;
      const minimum = radius + obstacle.radius;
      if (dx * dx + dz * dz < minimum * minimum) return false;
    }
    return true;
  }

  findFreePosition(preferredX, preferredZ, radius, out) {
    if (this.isCircleFree(preferredX, preferredZ, radius)) {
      out.x = preferredX;
      out.z = preferredZ;
      return true;
    }

    const sectorCount = 24;
    for (let ring = 1; ring <= 8; ring += 1) {
      const offsetRadius = ring * 0.7;
      for (let sector = 0; sector < sectorCount; sector += 1) {
        const angle = (Math.PI * 2 * sector) / sectorCount;
        const candidateX = preferredX + Math.cos(angle) * offsetRadius;
        const candidateZ = preferredZ + Math.sin(angle) * offsetRadius;
        if (!this.isCircleFree(candidateX, candidateZ, radius)) continue;
        out.x = candidateX;
        out.z = candidateZ;
        return true;
      }
    }
    return false;
  }

  moveCircle(startX, startZ, deltaX, deltaZ, radius, out) {
    if (
      !Number.isFinite(startX) ||
      !Number.isFinite(startZ) ||
      !Number.isFinite(deltaX) ||
      !Number.isFinite(deltaZ) ||
      !Number.isFinite(radius) ||
      radius < 0
    ) {
      throw new TypeError('Circle movement values must be finite and radius non-negative');
    }

    let x = startX;
    let z = startZ;

    // Resolve any existing overlap first. This also repairs numerical drift after a long run.
    for (let pass = 0; pass < this.maxIterations; pass += 1) {
      let corrected = false;
      for (let index = 0; index < this.obstacles.length; index += 1) {
        const obstacle = this.obstacles[index];
        const dx = x - obstacle.x;
        const dz = z - obstacle.z;
        const minimum = radius + obstacle.radius + SKIN;
        const distanceSq = dx * dx + dz * dz;
        if (distanceSq >= minimum * minimum) continue;

        const distance = Math.sqrt(distanceSq);
        const normalX = distance > EPSILON ? dx / distance : (index % 2 === 0 ? 1 : -1);
        const normalZ = distance > EPSILON ? dz / distance : 0;
        const penetration = minimum - distance;
        x += normalX * penetration;
        z += normalZ * penetration;
        corrected = true;
      }
      if (!corrected) break;
    }

    const maxCenterRadius = Math.max(0, this.boundaryRadius - radius - SKIN);
    const startRadiusSq = x * x + z * z;
    if (startRadiusSq > maxCenterRadius * maxCenterRadius) {
      const inverse = maxCenterRadius / Math.sqrt(startRadiusSq);
      x *= inverse;
      z *= inverse;
    }

    let remainingX = deltaX;
    let remainingZ = deltaZ;

    // Sweep the circle as a point against expanded obstacle circles, then project
    // the remaining motion onto the contact tangent to provide wall sliding.
    for (let iteration = 0; iteration < this.maxIterations; iteration += 1) {
      const movementSq = remainingX * remainingX + remainingZ * remainingZ;
      if (movementSq <= EPSILON) break;

      let earliestTime = 1.000001;
      let hitNormalX = 0;
      let hitNormalZ = 0;

      for (let index = 0; index < this.obstacles.length; index += 1) {
        const obstacle = this.obstacles[index];
        const relativeX = x - obstacle.x;
        const relativeZ = z - obstacle.z;
        const expandedRadius = radius + obstacle.radius + SKIN;
        const c = relativeX * relativeX + relativeZ * relativeZ - expandedRadius * expandedRadius;
        const b = relativeX * remainingX + relativeZ * remainingZ;
        if (b >= -EPSILON || c < -EPSILON) continue;

        const discriminant = b * b - movementSq * c;
        if (discriminant < 0) continue;
        const time = (-b - Math.sqrt(discriminant)) / movementSq;
        if (time < 0 || time > 1 || time >= earliestTime) continue;

        const contactX = relativeX + remainingX * time;
        const contactZ = relativeZ + remainingZ * time;
        const contactLength = Math.hypot(contactX, contactZ);
        if (contactLength <= EPSILON) continue;
        earliestTime = time;
        hitNormalX = contactX / contactLength;
        hitNormalZ = contactZ / contactLength;
      }

      if (earliestTime > 1) {
        x += remainingX;
        z += remainingZ;
        remainingX = 0;
        remainingZ = 0;
        break;
      }

      const movementLength = Math.sqrt(movementSq);
      const safeTime = Math.max(0, earliestTime - SKIN / movementLength);
      x += remainingX * safeTime;
      z += remainingZ * safeTime;
      remainingX *= 1 - safeTime;
      remainingZ *= 1 - safeTime;

      const intoSurface = remainingX * hitNormalX + remainingZ * hitNormalZ;
      if (intoSurface < 0) {
        remainingX -= hitNormalX * intoSurface;
        remainingZ -= hitNormalZ * intoSurface;
      } else {
        remainingX = 0;
        remainingZ = 0;
        break;
      }
    }

    x += remainingX;
    z += remainingZ;

    // Keep the entire collider inside the circular arena.
    const finalRadiusSq = x * x + z * z;
    if (finalRadiusSq > maxCenterRadius * maxCenterRadius) {
      const inverse = maxCenterRadius / Math.sqrt(finalRadiusSq);
      x *= inverse;
      z *= inverse;
    }

    // Final correction handles corner cases where two obstacles meet.
    for (let pass = 0; pass < this.maxIterations; pass += 1) {
      let corrected = false;
      for (let index = 0; index < this.obstacles.length; index += 1) {
        const obstacle = this.obstacles[index];
        const dx = x - obstacle.x;
        const dz = z - obstacle.z;
        const minimum = radius + obstacle.radius + SKIN;
        const distanceSq = dx * dx + dz * dz;
        if (distanceSq >= minimum * minimum) continue;
        const distance = Math.sqrt(distanceSq);
        const normalX = distance > EPSILON ? dx / distance : (index % 2 === 0 ? 1 : -1);
        const normalZ = distance > EPSILON ? dz / distance : 0;
        const penetration = minimum - distance;
        x += normalX * penetration;
        z += normalZ * penetration;
        corrected = true;
      }
      if (!corrected) break;
    }

    const resolvedRadiusSq = x * x + z * z;
    if (resolvedRadiusSq > maxCenterRadius * maxCenterRadius) {
      const inverse = maxCenterRadius / Math.sqrt(resolvedRadiusSq);
      x *= inverse;
      z *= inverse;
    }

    out.x = x;
    out.z = z;
  }

  segmentIntersectsCircle(startX, startZ, endX, endZ, centerX, centerZ, radius) {
    const segmentX = endX - startX;
    const segmentZ = endZ - startZ;
    const lengthSq = segmentX * segmentX + segmentZ * segmentZ;
    const t = lengthSq > EPSILON
      ? Math.max(0, Math.min(1, ((centerX - startX) * segmentX + (centerZ - startZ) * segmentZ) / lengthSq))
      : 0;
    const closestX = startX + segmentX * t;
    const closestZ = startZ + segmentZ * t;
    const dx = centerX - closestX;
    const dz = centerZ - closestZ;
    return dx * dx + dz * dz <= radius * radius;
  }

  segmentHitsAnyObstacle(startX, startZ, endX, endZ, movingRadius = 0) {
    for (let index = 0; index < this.obstacles.length; index += 1) {
      const obstacle = this.obstacles[index];
      if (this.segmentIntersectsCircle(
        startX, startZ, endX, endZ, obstacle.x, obstacle.z, obstacle.radius + movingRadius,
      )) return true;
    }
    return false;
  }
}
