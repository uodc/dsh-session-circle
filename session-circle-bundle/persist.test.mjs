import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { Circle } from './circle.js';
import { fileStore, profileDirFrom, stateFile } from './store.js';

test('profile dir comes from the runtime base URL, not the agent shell environment', () => {
  const dir = mkdtempSync(join(tmpdir(), 'circle-base-'));
  const ctx = { baseUrl: pathToFileURL(`${dir}/`).href };
  assert.equal(profileDirFrom(ctx), dir);
  assert.equal(stateFile(dir), join(dir, 'session-circle/state.json'));
  // A root context and a fiber entry expose the same value in the Host process.
  assert.equal(profileDirFrom({ root: { baseUrl: ctx.baseUrl } }), dir);
  assert.equal(profileDirFrom({ fiber: { entry: { parent: { tree: { ctx: { baseUrl: ctx.baseUrl } } } } } }), dir);
});

test('state survives an unload after members joined and is restored on the next start', () => {
  const dir = mkdtempSync(join(tmpdir(), 'circle-durable-'));
  const file = stateFile(profileDirFrom({ baseUrl: pathToFileURL(`${dir}/`).href }));
  const make = () => new Circle({ lookup: () => undefined, store: fileStore(file) });
  const first = make();
  const room = first.createRoom('发布联调');
  const joined = first.command('session-a', `join ${room.code} 前端`);
  assert.match(joined, /已作为「前端」/);
  first.dispose(); // plugin unload before a restart must keep the circles

  const second = make();
  assert.deepEqual(second.listRooms().map(({code,name,memberCount})=>({code,name,memberCount})), [{ code: room.code, name: '发布联调', memberCount: 1 }]);
  assert.equal(second.member('session-a').name, '前端');
  assert.throws(() => second.ask('session-a', '不存在', 'hi'), /没有成员「不存在」/);
  const saved = JSON.parse(readFileSync(file, 'utf8'));
  assert.equal(saved.version, 1);
  assert.equal(JSON.stringify(saved).includes('已作为'), false);
});

test('a corrupt state file does not break startup and is replaced by the next write', () => {
  const dir = mkdtempSync(join(tmpdir(), 'circle-corrupt-'));
  const file = stateFile(dir);
  fileStore(file).save({ version: 99, rooms: 'nope' });
  const circle = new Circle({ lookup: () => undefined, store: fileStore(file) });
  assert.deepEqual(circle.listRooms(), []);
  circle.createRoom('新的圈');
  assert.equal(new Circle({ lookup: () => undefined, store: fileStore(file) }).listRooms()[0].name, '新的圈');
});
