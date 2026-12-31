export class ChronoHistory {
  constructor(capacity = 181, sampleInterval = 1 / 30) {
    if (!Number.isInteger(capacity) || capacity < 2 || !Number.isFinite(sampleInterval) || sampleInterval <= 0) {
      throw new TypeError('ChronoHistory requires a valid capacity and sample interval');
    }
    this.capacity = capacity;
    this.sampleInterval = sampleInterval;
    this.samples = Array.from({ length: capacity }, () => ({ time: 0, x: 0, z: 0, health: 0 }));
    this.nextIndex = 0;
    this.count = 0;
    this.lastSampleTime = Number.NEGATIVE_INFINITY;
  }

  record(time, x, z, health) {
    if (
      !Number.isFinite(time) ||
      !Number.isFinite(x) ||
      !Number.isFinite(z) ||
      !Number.isFinite(health) ||
      health < 0
    ) return false;
    if (time < this.lastSampleTime) return false;
    if (time - this.lastSampleTime < this.sampleInterval * 0.8) return false;
    const sample = this.samples[this.nextIndex];
    sample.time = time;
    sample.x = x;
    sample.z = z;
    sample.health = health;
    this.nextIndex = (this.nextIndex + 1) % this.capacity;
    this.count = Math.min(this.capacity, this.count + 1);
    this.lastSampleTime = time;
    return true;
  }

  getAvailableSeconds(currentTime) {
    if (!Number.isFinite(currentTime) || this.count < 2) return 0;
    const newestIndex = (this.nextIndex - 1 + this.capacity) % this.capacity;
    const oldestIndex = (this.nextIndex - this.count + this.capacity) % this.capacity;
    const newest = this.samples[newestIndex];
    const oldest = this.samples[oldestIndex];
    if (currentTime < newest.time || currentTime - newest.time > this.sampleInterval * 2) return 0;
    return Math.max(0, Math.min(3, newest.time - oldest.time));
  }

  read(secondsAgo, currentTime, out) {
    if (!Number.isFinite(secondsAgo) || secondsAgo <= 0 || !Number.isFinite(currentTime) ||
        !out || typeof out !== 'object' || this.count < 2) return false;
    const targetTime = currentTime - secondsAgo;
    const newestIndex = (this.nextIndex - 1 + this.capacity) % this.capacity;
    const newestSample = this.samples[newestIndex];
    if (currentTime - newestSample.time > this.sampleInterval * 2) return false;
    for (let offset = 0; offset < this.count; offset += 1) {
      const index = (newestIndex - offset + this.capacity) % this.capacity;
      const sample = this.samples[index];
      if (sample.time <= targetTime) {
        if (targetTime - sample.time > this.sampleInterval * 2) return false;
        out.time = sample.time;
        out.x = sample.x;
        out.z = sample.z;
        out.health = sample.health;
        return true;
      }
    }
    return false;
  }

  clear() {
    this.nextIndex = 0;
    this.count = 0;
    this.lastSampleTime = Number.NEGATIVE_INFINITY;
  }
}
