import test from 'node:test';
import assert from 'node:assert/strict';
import {Readable} from 'node:stream';
import {Circle} from './circle.js';
import {installDashboard} from './dashboard.js';

// The admit stub simulates identity only; production DSH first validates Host and
// any supplied Origin, then credentials. These tests cover the plugin's additional
// restriction, not browser-cookie or reverse-proxy integration.
function setup(){
  const circle=new Circle({lookup:()=>undefined}),routes=new Map();
  installDashboard({effect:f=>f(),webServer:{register:r=>{routes.set(r.path,r);return()=>routes.delete(r.path);}},connection:{admit:req=>req.headers.cookie==='ok'?{peer:{principal:{kind:'owner'}}}:req.headers.cookie==='shared'?{peer:{principal:{kind:'guest'}}}:{rejection:401}}},circle);
  async function post(payload,headers={},chunks,method='POST'){
    const req=Object.assign(Readable.from(chunks??[Buffer.from(JSON.stringify(payload))]),{method,headers:{cookie:'ok',host:'localhost:5000',origin:'http://localhost:5000','content-type':'application/json',...headers}});
    let status,body;await routes.get('/session-circle/manage').handler(req,{writeHead(s){status=s;},end(b){body=JSON.parse(b);}});return {status,body};
  }
  return {circle,post};
}
test('create a second circle with no session; rename without changing membership, invite or pending question',async()=>{
  const {circle:c,post}=setup();const make=name=>post({action:'create',name});const {body:a,status}=await make('  研发  ');assert.equal(status,200);assert.equal(a.name,'研发');c.command('one',`join ${a.code} 一`);c.command('two',`join ${a.code} 二`);c.lookup=()=>({followup(){},inbox:{remove(){}}});c.ask('one','二','状态？');const {body:b}=await make('发布');assert.notEqual(a.code,b.code);assert.deepEqual(c.listRooms().map(({code,name,memberCount})=>({code,name,memberCount})),[{...a,memberCount:2},{...b,memberCount:0}]);
  const rename=await post({action:'rename',name:'接口组',code:a.code});assert.deepEqual(rename.body,{name:'接口组',code:a.code});assert.equal(c.member('one').code,a.code);assert.equal(c.pending.size,1);c.leave('one');c.leave('two');assert.equal(c.listRooms().length,2);c.command('three',`join ${a.code} 三`);assert.equal(c.member('three').name,'三');
});
test('name validation: normalization, duplicate, invalid/unknown name and reasonable bound',()=>{const {circle:c}=setup();const x=c.createRoom('café');assert.throws(()=>c.createRoom('CAFE\u0301'),{status:409});assert.throws(()=>c.createRoom('x'.repeat(41)),{status:400});assert.throws(()=>c.renameRoom(x.code,'a\nb'),{status:400});assert.throws(()=>c.renameRoom('missing','new'),{status:404});assert.equal(c.listRooms()[0].name,'café');for(let i=1;i<128;i++)c.createRoom(`圈${i}`);assert.throws(()=>c.createRoom('过多'),{status:409});});
test('temporary command-created circles still work, renaming keeps their identity',()=>{const {circle:c}=setup();c.command('a','create A');let a=c.member('a').code;assert.ok(c.listRooms()[0].name);c.leave('a');assert.equal(c.rooms.size,0);c.command('b','create B');a=c.member('b').code;c.renameRoom(a,'保留圈');c.leave('b');assert.deepEqual(c.listRooms().map(({code,name,memberCount})=>({code,name,memberCount})),[{code:a,name:'保留圈',memberCount:0}]);});
test('mutations reject unauthorized, cross-origin, invalid and oversized requests without changing rooms',async()=>{const {circle,post}=setup(),payload={action:'create',name:'研发'};for(const [headers,chunks,status] of [[{cookie:''},null,401],[{cookie:'shared'},null,403],[{origin:'https://other.test'},null,403],[{origin:'null'},null,403],[{host:'evil.test',origin:''},null,403],[{'sec-fetch-site':'cross-site'},null,403],[{'content-type':'text/plain'},null,415],[{'content-length':'5000'},null,413],[{},[Buffer.alloc(2100),Buffer.alloc(2000)],413],[{},[Buffer.from('{')],400]]){const r=await post(payload,headers,chunks);assert.equal(r.status,status);assert.ok(r.body.error);}assert.equal((await post(payload,{},null,'GET')).status,405);assert.equal(circle.rooms.size,0);
  // Missing headers differ from empty/literal-null ones. Desktop may omit Origin on loopback.
  for (const headers of [{origin:undefined},{origin:undefined,'sec-fetch-site':'same-origin'}]) {
    const ok=await post(payload,headers);
    assert.equal(ok.status,200);
    circle.rooms.clear();
  }
  for(const headers of [{origin:''},{'sec-fetch-site':'same-site',origin:'http://localhost:5001'},{'sec-fetch-site':'same-origin',origin:'http://localhost:5000',host:'127.0.0.1:5000'},{origin:'https://localhost:5000'},{origin:undefined,'sec-fetch-site':'same-site'}])assert.equal((await post(payload,headers)).status,403);
  // Identical trusted authorities, including standard port normalization.
  for (const [host, origin] of [['127.0.0.1:55079','http://127.0.0.1:55079'],['[::1]:55079','http://[::1]:55079'],['localhost:80','http://localhost']]) {
    const ok=await post(payload,{host,origin,cookie:'ok'});
    assert.equal(ok.status,200,`${origin} vs ${host}`);
    circle.rooms.clear();
  }
});

test('deleting a circle drops its members and pending questions and survives a reload',async()=>{
  const {circle:c,post}=setup();
  const {body:room}=await post({action:'create',name:'待删除'});
  c.lookup=()=>({followup(){},inbox:{remove(){}}});
  c.command('one',`join ${room.code} 一`);
  c.command('two',`join ${room.code} 二`);
  c.ask('one','二','会被取消');
  assert.equal(c.pending.size,1);
  const del=await post({action:'delete',code:room.code});
  assert.equal(del.status,200);
  assert.deepEqual(del.body,{code:room.code});
  assert.deepEqual(c.listRooms().map(({code,name,memberCount})=>({code,name,memberCount})),[]);
  assert.equal(c.members.size,0);
  assert.equal(c.pending.size,0);
  assert.throws(()=>c.command('one','status'),/尚未加入/);
  assert.equal((await post({action:'delete',code:room.code})).status,404);
  assert.equal((await post({action:'delete'})).status,400);
  c.command('three','create 三');
  const kept=c.member('three').code;
  assert.deepEqual(c.listRooms().map(r=>r.code),[kept]);
});

test('an archived member stays listed and can be removed through the management endpoint',async()=>{
  const {circle:c,post}=setup();
  const {body:room}=await post({action:'create',name:'含归档'});
  c.command('live',`join ${room.code} 在线`);
  c.command('gone',`join ${room.code} 归档`);
  c.isArchived=id=>id==='gone';
  const before=(await c.listRooms())[0];
  assert.deepEqual(before.members.map(m=>({name:m.name,archived:m.archived})),
    [{name:'在线',archived:false},{name:'归档',archived:true}]);
  assert.equal(before.memberCount,2);
  const removed=await post({action:'remove',code:room.code,member:'gone'});
  assert.equal(removed.status,200);
  assert.equal(removed.body.name,'归档');
  assert.deepEqual(c.listRooms()[0].members.map(m=>m.name),['在线']);
  assert.equal(c.members.has('gone'),false);
  assert.equal((await post({action:'remove',code:room.code,member:'gone'})).status,404);
  assert.equal((await post({action:'remove',code:room.code})).status,400);
});

test('a member can be renamed from the dashboard without losing history or pending questions',async()=>{
  const {circle:c,post}=setup();
  const {body:room}=await post({action:'create',name:'改名群'});
  c.lookup=()=>({followup(){},inbox:{remove(){}}});
  c.command('one',`join ${room.code} 旧名`);
  c.command('two',`join ${room.code} 另一位`);
  c.ask('one','另一位','还在吗');
  assert.equal(c.pending.size,1);
  const renamed=await post({action:'rename-member',code:room.code,member:'one',name:'新名'});
  assert.equal(renamed.status,200);
  assert.deepEqual({code:renamed.body.code,id:renamed.body.id,name:renamed.body.name},{code:room.code,id:'one',name:'新名'});
  assert.equal(c.member('one').name,'新名');
  assert.equal(c.pending.size,1);
  assert.equal(c.listRooms()[0].members.find(m=>m.id==='one').name,'新名');
  // Duplicate names and invalid ones are refused.
  assert.equal((await post({action:'rename-member',code:room.code,member:'one',name:'另一位'})).status,409);
  assert.equal((await post({action:'rename-member',code:room.code,member:'one',name:'空格 不行'})).status,400);
  assert.equal((await post({action:'rename-member',member:'one',name:'缺群'})).status,400);
  const other=c.createRoom('另一个群');
  assert.equal((await post({action:'rename-member',code:other.code,member:'one',name:'目标已失效'})).status,409);
  assert.equal(c.member('one').name,'新名');
  assert.equal((await post({action:'rename-member',code:room.code,member:'missing',name:'x'})).status,404);
  assert.equal((await post({action:'rename-member',code:room.code,member:'one'})).status,400);
  // Renaming to the same value is a no-op.
  assert.deepEqual((await post({action:'rename-member',code:room.code,member:'one',name:'新名'})).body,{code:room.code,id:'one',name:'新名'});
});
