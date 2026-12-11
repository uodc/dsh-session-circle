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
  assert.equal(profileDirFrom({ ...ctx, get: key => key === 'profileContext' ? {dir: join(dir,'custom-profile')} : undefined }), join(dir,'custom-profile'));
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

test('unknown or malformed state fails closed and preserves the original snapshot', () => {
  const file = stateFile(mkdtempSync(join(tmpdir(), 'circle-corrupt-')));
  for(const invalid of [{version:99,rooms:[]},{version:1,rooms:'invalid'},null]){
    const store=fileStore(file);store.save(invalid);const before=readFileSync(file,'utf8');
    assert.throws(()=>new Circle({lookup:()=>undefined,store}));
    assert.equal(readFileSync(file,'utf8'),before);
  }
  let saves=0;const store={load(){throw Error('unreadable');},save(){saves++;}};
  assert.throws(()=>new Circle({lookup:()=>undefined,store}));assert.equal(saves,0);
});

test('interrupted status is consistent after restart without restoring an unanswered ticket', () => {
  let saved;const store={load:()=>saved,save:value=>{saved=structuredClone(value);}};
  const lookup=()=>({followup(){},inbox:{remove(){}}});const c=new Circle({lookup,store});const r=c.createRoom('重启');
  c.command('a',`join ${r.code} 甲`);c.command('b',`join ${r.code} 乙`);c.ask('a','乙','示例问题');c.dispose();
  const next=new Circle({lookup,store});assert.equal(next.pending.size,0);
  for(const id of ['a','b'])assert.equal(next.member(id).history.at(-1).state,'已因重启中断');
});

test('failed persistent changes leave old room, identity and pending question intact', () => {
  let fail=false;let saves=0;const store={load(){},save(){saves++;if(fail)throw Error('write failed');}};
  const c=new Circle({lookup:()=>({followup(){},inbox:{remove(){}}}),store});
  const x=c.createRoom('原群'),y=c.createRoom('新群');c.command('a',`join ${x.code} 甲`);c.command('b',`join ${x.code} 乙`);c.ask('a','乙','示例');
  const before=saves;fail=true;assert.throws(()=>c.createRoom('失败群'));assert.throws(()=>c.renameMember('a','新名'));assert.throws(()=>c.command('a',`switch ${y.code} 新名`));
  assert.ok(saves>before);assert.equal(c.rooms.size,2);assert.equal(c.member('a').name,'甲');assert.equal(c.member('a').code,x.code);assert.equal(c.pending.size,1);
});
