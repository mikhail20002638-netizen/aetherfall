const fs = require('node:fs');
const path = require('node:path');

const SAVE_VERSION = 1;
const MAX_SAVE_BYTES = 1024 * 1024;
const ALLOWED_KEYS = new Set(['aetherfall-meta', 'aetherfall-best', 'aetherfall-combat-loadout']);

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function parseSaveFile(filePath) {
  try {
    if (!fs.existsSync(filePath)) return { version: SAVE_VERSION, values: {} };
    const raw = fs.readFileSync(filePath, 'utf8');
    if (Buffer.byteLength(raw, 'utf8') > MAX_SAVE_BYTES) throw new Error('Save file is too large');
    const parsed = JSON.parse(raw);
    if (!isPlainObject(parsed) || parsed.version !== SAVE_VERSION || !isPlainObject(parsed.values)) {
      throw new Error('Save file format is invalid');
    }
    const values = {};
    for (const key of ALLOWED_KEYS) {
      if (typeof parsed.values[key] === 'string') values[key] = parsed.values[key];
    }
    return { version: SAVE_VERSION, values };
  } catch {
    return null;
  }
}

function readSaveFile(savePath, backupPath) {
  const primary = parseSaveFile(savePath);
  if (primary) return primary;
  const backup = parseSaveFile(backupPath);
  if (backup) {
    try {
      fs.copyFileSync(backupPath, savePath);
    } catch {
      // The backup remains available even if restoration is blocked.
    }
    return backup;
  }
  return { version: SAVE_VERSION, values: {} };
}

function registerSaveStore(ipcMain, app) {
  const directory = app.getPath('userData');
  fs.mkdirSync(directory, { recursive: true });
  const savePath = path.join(directory, 'save.json');
  const backupPath = path.join(directory, 'save.bak');
  const tempPath = path.join(directory, 'save.json.tmp');

  const read = () => readSaveFile(savePath, backupPath);
  const write = (values, replace = false) => {
    try {
      const current = read();
      const nextValues = replace ? { ...values } : { ...current.values, ...values };
      const next = { version: SAVE_VERSION, values: nextValues };
      const serialized = JSON.stringify(next, null, 2);
      if (Buffer.byteLength(serialized, 'utf8') > MAX_SAVE_BYTES) {
        return { ok: false, error: 'Save data exceeds the 1 MB safety limit' };
      }

      fs.writeFileSync(tempPath, serialized, { encoding: 'utf8', mode: 0o600 });
      if (fs.existsSync(savePath) && parseSaveFile(savePath)) fs.copyFileSync(savePath, backupPath);
      fs.renameSync(tempPath, savePath);
      return { ok: true };
    } catch (error) {
      try {
        if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath);
      } catch {
        // Preserve the original storage error.
      }
      return { ok: false, error: error instanceof Error ? error.message : 'Save write failed' };
    }
  };

  ipcMain.on('storage:get-item', (event, key) => {
    if (!ALLOWED_KEYS.has(key)) {
      event.returnValue = null;
      return;
    }
    const data = read();
    event.returnValue = data.values[key] ?? null;
  });

  ipcMain.on('storage:set-item', (event, key, value) => {
    if (!ALLOWED_KEYS.has(key) || typeof value !== 'string') {
      event.returnValue = { ok: false, error: 'Invalid save key or value' };
      return;
    }
    try {
      JSON.parse(value);
    } catch {
      event.returnValue = { ok: false, error: 'Save value must be valid JSON' };
      return;
    }
    event.returnValue = write({ [key]: value });
  });

  ipcMain.on('storage:remove-item', (event, key) => {
    if (!ALLOWED_KEYS.has(key)) {
      event.returnValue = { ok: false, error: 'Unsupported save key' };
      return;
    }
    const values = { ...read().values };
    delete values[key];
    event.returnValue = write(values, true);
  });
}

module.exports = { registerSaveStore };
