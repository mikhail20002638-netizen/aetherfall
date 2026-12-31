import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import saveStore from '../electron/save-store.cjs';

const { registerSaveStore } = saveStore;

function createHarness(directory) {
  const handlers = new Map();
  const ipcMain = {
    on(channel, handler) {
      handlers.set(channel, handler);
    },
  };
  const app = {
    getPath(name) {
      assert.equal(name, 'userData');
      return directory;
    },
  };
  registerSaveStore(ipcMain, app);
  return {
    invoke(channel, ...args) {
      const handler = handlers.get(channel);
      assert.ok(handler, `missing IPC handler: ${channel}`);
      const event = { returnValue: undefined };
      handler(event, ...args);
      return event.returnValue;
    },
  };
}

function withSaveDirectory(t) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'aetherfall-save-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  return directory;
}

test('desktop save store persists allowlisted keys in save.json', (t) => {
  const directory = withSaveDirectory(t);
  const harness = createHarness(directory);

  assert.deepEqual(harness.invoke('storage:set-item', 'aetherfall-meta', JSON.stringify({ version: 2, sigils: 12 })), { ok: true });
  assert.deepEqual(harness.invoke('storage:set-item', 'aetherfall-best', JSON.stringify(340)), { ok: true });
  assert.deepEqual(harness.invoke('storage:set-item', 'aetherfall-combat-loadout', JSON.stringify({
    version: 1,
    classId: 'chronomancer',
    runes: { bolt: ['seeking-glyph'], nova: ['gravity-core'] },
  })), { ok: true });
  assert.equal(harness.invoke('storage:get-item', 'aetherfall-meta'), JSON.stringify({ version: 2, sigils: 12 }));
  assert.equal(harness.invoke('storage:get-item', 'aetherfall-best'), '340');
  assert.equal(JSON.parse(harness.invoke('storage:get-item', 'aetherfall-combat-loadout')).classId, 'chronomancer');

  const saved = JSON.parse(fs.readFileSync(path.join(directory, 'save.json'), 'utf8'));
  assert.equal(saved.version, 1);
  assert.deepEqual(Object.keys(saved.values).sort(), [
    'aetherfall-best',
    'aetherfall-combat-loadout',
    'aetherfall-meta',
  ]);
});

test('desktop save store removes a key without merging the deleted key back in', (t) => {
  const directory = withSaveDirectory(t);
  const harness = createHarness(directory);
  harness.invoke('storage:set-item', 'aetherfall-meta', JSON.stringify({ progress: 1 }));
  harness.invoke('storage:set-item', 'aetherfall-best', JSON.stringify(100));

  assert.deepEqual(harness.invoke('storage:remove-item', 'aetherfall-meta'), { ok: true });
  assert.equal(harness.invoke('storage:get-item', 'aetherfall-meta'), null);
  assert.equal(harness.invoke('storage:get-item', 'aetherfall-best'), '100');
});

test('desktop save store rejects unknown keys and invalid JSON', (t) => {
  const directory = withSaveDirectory(t);
  const harness = createHarness(directory);

  assert.equal(harness.invoke('storage:get-item', 'arbitrary-key'), null);
  assert.deepEqual(harness.invoke('storage:set-item', 'arbitrary-key', '"value"'), {
    ok: false,
    error: 'Invalid save key or value',
  });
  assert.deepEqual(harness.invoke('storage:set-item', 'aetherfall-meta', '{broken'), {
    ok: false,
    error: 'Save value must be valid JSON',
  });
  assert.deepEqual(harness.invoke('storage:remove-item', 'arbitrary-key'), {
    ok: false,
    error: 'Unsupported save key',
  });
  assert.equal(fs.existsSync(path.join(directory, 'save.json')), false);
});

test('desktop save store restores the most recent valid backup after a damaged primary save', (t) => {
  const directory = withSaveDirectory(t);
  const harness = createHarness(directory);
  const savePath = path.join(directory, 'save.json');
  const backupPath = path.join(directory, 'save.bak');

  harness.invoke('storage:set-item', 'aetherfall-meta', JSON.stringify({ progress: 1 }));
  harness.invoke('storage:set-item', 'aetherfall-meta', JSON.stringify({ progress: 2 }));
  assert.equal(fs.existsSync(backupPath), true);

  fs.writeFileSync(savePath, '{"version":');
  assert.equal(harness.invoke('storage:get-item', 'aetherfall-meta'), JSON.stringify({ progress: 1 }));
  assert.deepEqual(JSON.parse(fs.readFileSync(savePath, 'utf8')), {
    version: 1,
    values: { 'aetherfall-meta': JSON.stringify({ progress: 1 }) },
  });
});
