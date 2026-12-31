export class MovementSystem {
  constructor(collisionSystem) {
    if (!collisionSystem || typeof collisionSystem.moveCircle !== 'function') {
      throw new TypeError('MovementSystem requires a CollisionSystem');
    }
    this.collisionSystem = collisionSystem;
  }

  moveCircle(x, z, deltaX, deltaZ, radius, out) {
    this.collisionSystem.moveCircle(x, z, deltaX, deltaZ, radius, out);
  }

  findSafePosition(preferredX, preferredZ, radius, out) {
    return this.collisionSystem.findFreePosition(preferredX, preferredZ, radius, out);
  }
}
