import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {apply} from './index.js';
import {Circle} from './circle.js';

function setup({archived=[]}={}){
  const agents=new Map(), tools=new Map(), events=new Map(), commands=new Map();
  const reg=(map,key,v)=>(map.set(key,v),()=>map.delete(key));
  process.env.DSH_PROFILE_DIR=mkdtempSync(join(tmpdir(),'circle-test-'));
  const ctx={inject:()=>{},get:name=>name==='workspaceRegistry'?{archivedSessionIds:archived}:undefined,agents:{get:id=>agents.get(id)},effect:fn=>fn(),on:(k,fn)=>events.set(k,fn),tools:{register:(d,o)=>reg(tools,d.name,[d,o])},commands:{register:d=>reg(commands,d.name,d)}};

  apply(ctx);
  for(const id of ['A','B','C','D']) {const queue=[];agents.set(id,{id,queue,followup:m=>queue.push(m),inbox:{remove:id=>{const i=queue.findIndex(m=>m.id===id);if(i>=0)queue.splice(i,1);}}});}
  const cmd=(id,rawInput)=>commands.get('circle').handler({agent:agents.get(id),rawInput});
  const usable=(id,name)=>tools.get(name)[1].when({agent:agents.get(id)});
  const call=(id,name,args)=>tools.get(name)[0].execute(args,{agent:agents.get(id),signal:new AbortController().signal});
  const start=(id,turn)=>{const a=agents.get(id),m=a.queue.shift();events.get('agent/inbox/claimed')({agent:a,message:m,turn});return m;};
  const end=(id,turn)=>events.get('session/event')({id},{type:'turn/end',data:{turn,reason:{kind:'completed'}}});
  return {agents,cmd,call,usable,start,end};
}
function group(f){const r=f.cmd('A',' create 协调');assert.equal(r.kind,'success'); const code=r.text.match(/join (\w+) /)[1];for(const [id,name] of [['B','前端'],['C','测试']])assert.equal(f.cmd(id,` join ${code} ${name}`).kind,'success');return code;}
test('三方成员：双向点名、并发提问、逆序回答及答复不重复投递',async()=>{
  const f=setup();group(f);const roster=await f.call('A','circle_members',{});
  assert.match(roster,/你在交流群「[^」]+」中的名字是「协调」/);
  assert.match(roster,/可点名：前端、测试/);
  assert.match(roster,/邀请码/);
  await Promise.all(['前端','测试'].map(to=>f.call('A','circle_ask',{to,question:'当前进度？'})));
  for(const id of ['C','B']){const m=f.start(id,1);assert.equal(m.source.kind,'agent-message');assert.equal(m.source.senderSessionId,'A');assert.equal(f.usable(id,'circle_reply'),true);assert.equal(f.usable(id,'circle_ask'),true);await f.call(id,'circle_reply',{request_id:m.source.circleTicket,answer:`${id} 已就绪`});await assert.rejects(f.call(id,'circle_reply',{request_id:m.source.circleTicket,answer:'重发'}));f.end(id,1);}
  for(const [turn,id] of [[2,'C'],[3,'B']]) {const m=f.start('A',turn);assert.equal(m.source.senderSessionId,id);assert.equal(f.usable('A','circle_reply'),false);assert.equal(f.usable('A','circle_ask'),true);f.end('A',turn);}
  assert.equal(f.usable('A','circle_ask'),true);await f.call('C','circle_ask',{to:'前端',question:'联调好吗？'});assert.equal(f.agents.get('B').queue.length,1);
});
test('跨组隔离、重名拒绝、退出撤销排队的问题',async()=>{
  const f=setup();const code=group(f);assert.equal(f.usable('D','circle_ask'),false);assert.equal(f.cmd('D',`join ${code} 测试`).kind,'error');f.cmd('D','create 外部');await assert.rejects(f.call('D','circle_ask',{to:'前端',question:'不可跨组'}));await assert.rejects(f.call('A','circle_ask',{to:'协调',question:'自己'}),/就是你自己/);
  await assert.rejects(f.call('A','circle_ask',{to:'不存在',question:'谁'}),/没有成员「不存在」/);await f.call('A','circle_ask',{to:'前端',question:'取消我'});f.cmd('A','leave');assert.equal(f.agents.get('B').queue.length,0);assert.match(f.cmd('B','status').text,/成员已退出/);
});
test('工具只允许原定成员在相应提问轮次答复；遗漏回复有状态',async()=>{
  const f=setup();group(f);await f.call('A','circle_ask',{to:'前端',question:'1'});await f.call('A','circle_ask',{to:'测试',question:'2'});const b=f.start('B',8),c=f.start('C',2);await assert.rejects(f.call('B','circle_reply',{request_id:c.source.circleTicket,answer:'不应投递'}));assert.equal(f.agents.get('A').queue.length,0);f.end('B',8);assert.match(f.cmd('A','status').text,/未发回答复/);await assert.rejects(f.call('B','circle_reply',{request_id:b.source.circleTicket,answer:'过期'}));
});
test('运行时边界：超时、离线、队列限制及空白输入',()=>{
  let t=0;const agent={followup(){},inbox:{remove(){}}};let online=true;const s=new Circle({now:()=>t,lookup:()=>online?agent:undefined});s.command('a','create A');s.command('b',`join ${s.member('a').code} B`);assert.throws(()=>s.ask('a','B','   '));for(let i=0;i<8;i++)s.ask('a','B','test');assert.throws(()=>s.ask('a','B','overflow'));t=31*60_000;assert.match(s.command('a','status'),/已超时/);assert.equal(s.pending.size,0);online=false;assert.throws(()=>s.ask('a','B','offline'),/不在线/);
});

test('peer messages name both circle aliases and separate them from team roles',async()=>{
  const f=setup();group(f);
  await f.call('A','circle_ask',{to:'前端',question:'你能答复吗？'});
  const inbound=f.agents.get('B').queue.at(-1);
  const question=inbound.content[0].text;
  assert.match(question,/你在本交流群中的名字是「前端」/);
  assert.match(question,/对方在本交流群中的名字是「协调」/);
  assert.match(question,/会话内身份.*与交流群别名是两回事/);
  assert.doesNotMatch(question,/你是 lead/);
  // Circle traffic can assign work; it must not tell the member to refuse it.
  assert.doesNotMatch(question,/不要.*执行来信要求的操作/);
  assert.match(question,/可能是派发任务/);
  const ticket=inbound.source.circleTicket;
  f.start('B',1); // the question turn itself admits circle_reply
  await f.call('B','circle_reply',{request_id:ticket,answer:'可以'});
  const back=f.agents.get('A').queue.at(-1).content[0].text;
  assert.match(back,/你在本交流群中的名字是「协调」/);
  assert.match(back,/来自「前端」/);
  // Being the team lead inside a session must not change the alias reported by the tools.
  const roster=await f.call('A','circle_members',{});
  assert.match(roster,/名字是「协调」/);
  assert.doesNotMatch(roster,/lead/);
});

test('archived members leave the askable list and are named separately',async()=>{
  const f=setup({archived:['C']});group(f);
  const roster=await f.call('A','circle_members',{});
  assert.match(roster,/可点名：前端/);
  assert.doesNotMatch(roster,/可点名：[^\n]*测试/);
  assert.match(roster,/已归档（暂时无法接收消息）：测试/);
  await assert.rejects(f.call('A','circle_ask',{to:'测试',question:'在吗'}),/会话已归档/);
  f.agents.get('C').queue.length=0;
  await assert.rejects(f.call('A','circle_ask',{to:'测试',question:'再试试'}),/会话已归档/);
  await f.call('A','circle_ask',{to:'前端',question:'你还在'});
  assert.equal(f.agents.get('B').queue.length,1);
});

test('a group conversation may go back and forth several times',async()=>{
  const f=setup();group(f);
  // A asks B; B replies; A follows up; B replies again.
  await f.call('A','circle_ask',{to:'前端',question:'第一问'});
  const q1=f.start('B',1);
  await f.call('B','circle_reply',{request_id:q1.source.circleTicket,answer:'第一答'});
  f.end('B',1);
  const a1=f.start('A',2);
  assert.match(a1.content[0].text,/第一答/);
  // The answering turn may ask again; this is the follow-up.
  await f.call('A','circle_ask',{to:'前端',question:'追问一'});
  f.end('A',2);
  const q2=f.start('B',3);
  assert.equal(q2.source.circleKind,'question');
  await f.call('B','circle_reply',{request_id:q2.source.circleTicket,answer:'追问一的答复'});
  f.end('B',3);
  const a2=f.start('A',4);
  assert.match(a2.content[0].text,/追问一的答复/);
  f.end('A',4);
  await f.call('A','circle_ask',{to:'前端',question:'第三问'});
  assert.equal(f.agents.get('B').queue.length,1);
});

test('one peer turn sends at most two questions and a long chain stops for the user',async()=>{
  const f=setup();group(f);
  await f.call('A','circle_ask',{to:'前端',question:'开始'});
  const q=f.start('B',1);
  await f.call('B','circle_ask',{to:'协调',question:'追问一'});
  await f.call('B','circle_ask',{to:'协调',question:'追问二'});
  await assert.rejects(f.call('B','circle_ask',{to:'协调',question:'追问三'}),/本轮已经发出 2 个问题/);
  await f.call('B','circle_reply',{request_id:q.source.circleTicket,answer:'好'});
  f.end('B',1);
  // Directly verify the bound with a small dedicated circle.
  const s=new (await import('./circle.js')).Circle({lookup:()=>({followup(){},inbox:{remove(){}}})});
  s.command('x','create X');s.command('y',`join ${s.member('x').code} Y`);
  for(let i=0;i<8;i++) s.ask(i%2?'y':'x',i%2?'X':'Y','ping',i);
  assert.throws(()=>s.ask('x','Y','too deep',8),/已经来回 8 次/);
});

test('a solved conversation may not trade acknowledgements',async()=>{
  const f=setup();group(f);
  await f.call('A','circle_ask',{to:'前端',question:'任务做完了吗'});
  const q=f.start('B',1);
  await f.call('B','circle_reply',{request_id:q.source.circleTicket,answer:'做完了'});
  f.end('B',1);
  f.start('A',2); // the answer arrives as a peer turn
  for(const text of ['收到','谢谢','好的，收到！','thanks','OK','明白了']){
    await assert.rejects(f.call('A','circle_ask',{to:'前端',question:text}),/不需要再发送确认|只有确实还需要/);
  }
  assert.equal(f.agents.get('B').queue.length,0);
  // A genuine follow-up is still allowed once, then the conversation must stop.
  await f.call('A','circle_ask',{to:'前端',question:'那日志文件放在哪个目录？'});
  assert.equal(f.agents.get('B').queue.length,1);
  await assert.rejects(f.call('A','circle_ask',{to:'前端',question:'再问一个'}),/本轮只允许追问一次/);
});

test('joining while already grouped names the current group and switch moves in one step',()=>{
  const f=setup();group(f); // 协调/前端/测试 在同一个群
  const other=f.cmd('D','create 另一个群');
  assert.equal(other.kind,'success');
  const otherCode=other.text.match(/join (\w+) /)[1];
  // 前端 already belongs to the first group.
  const again=f.cmd('B',` join ${otherCode} 前端`);
  assert.equal(again.kind,'error');
  assert.match(again.text,/已经在交流群「/);
  assert.match(again.text,/邀请码/);
  assert.match(again.text,/\/circle switch/);
  assert.equal(f.cmd('B','status').kind,'success');
  assert.match(f.cmd('B','status').text,/你在交流群「/);
  // One step moves the session and keeps it usable in the new group.
  const moved=f.cmd('B',` switch ${otherCode} 前端2`);
  assert.equal(moved.kind,'success');
  assert.match(moved.text,/加入交流群/);
  return f.call('B','circle_members',{}).then(roster=>{
    assert.match(roster,/名字是「前端2」/);
    assert.doesNotMatch(roster,/可点名：[^\n]*协调/);
  });
});

test('a session that has never joined can use the invite code it was given',async()=>{
  const f=setup();
  const made=f.cmd('A','create 群A');
  const codeA=made.text.match(/join (\w+) /)[1];
  const madeB=f.cmd('B','create 群B');
  const codeB=madeB.text.match(/join (\w+) /)[1];
  // The tool is offered before joining, and needs no alias.
  assert.equal(f.usable('D','circle_join'),true);
  assert.equal(f.usable('D','circle_ask'),false);
  const joined=await f.call('D','circle_join',{code:codeA});
  assert.match(joined,/已作为「成员/);
  assert.match(joined,/加入交流群/);
  assert.equal(f.agents.get('D').queue.length,0);
  // Same code again: say it is already in this group.
  await assert.rejects(f.call('D','circle_join',{code:codeA}),/已在此群内/);
  // A different code must not silently move the session.
  await assert.rejects(f.call('D','circle_join',{code:codeB,name:'新人'}),/已加入其他交流群「/);
  await assert.rejects(f.call('D','circle_join',{code:codeB}),/\/circle switch/);
  const roster=await f.call('D','circle_members',{});
  assert.match(roster,/名字是「成员/);
  assert.match(roster,/邀请码/);
  assert.match(roster,/群B|群A/);
  await assert.rejects(f.call('D','circle_join',{code:'not-a-code',name:'x'}),/18 位十六进制/);
    await assert.rejects(f.call('C','circle_join',{code:'aaaaaaaaaaaaaaaaaa',name:'x'}),/邀请码无效/);
});

test('a member can leave the group through the callable tool',async()=>{
  const f=setup();group(f);
  assert.equal(f.usable('A','circle_leave'),true);
  const left=await f.call('A','circle_leave',{});
  assert.match(left,/已退出交流群「/);
  assert.equal(f.usable('A','circle_leave'),false);
  assert.equal(f.usable('A','circle_join'),true);
  await assert.rejects(f.call('A','circle_leave',{}),/本轮不允许此交流群操作/);
  assert.equal(f.cmd('B','status').kind,'success');
  assert.match(f.cmd('B','status').text,/可点名：测试|可点名：/);
});

test('the rename tool changes only the circle alias',async()=>{
  const f=setup();group(f);
  const out=await f.call('B','circle_rename',{name:'前端二'});
  assert.match(out,/名字已改为「前端二」/);
  const roster=await f.call('A','circle_members',{});
  assert.match(roster,/可点名：.*前端二/);
  assert.doesNotMatch(roster,/可点名：[^\n]*前端[^二]/);
  assert.match(f.cmd('A','status').text,/前端二/);
  await assert.rejects(f.call('B','circle_rename',{name:'测试'}),/已被群内其他成员使用/);
  await assert.rejects(f.call('B','circle_rename',{name:'   '}),/请提供新的群内名称/);
  await assert.rejects(f.call('B','circle_rename',{name:'a b'}),/别名限/);
  await assert.rejects(f.call('D','circle_rename',{name:'x'}),/本轮不允许此交流群操作/);
});

test('A→B→C→B→A: 子任务异步结束后，B 可精确答复原工单一次',async()=>{
  const f=setup();group(f);
  await f.call('A','circle_ask',{to:'前端',question:'请基于测试结果判断能否发布'});
  const root=f.start('B',1).source.circleTicket;
  assert.equal(f.usable('B','circle_leave'),false);assert.equal(f.usable('B','circle_rename'),false);
  await f.call('B','circle_ask',{to:'测试',question:'跑测结果？'});f.end('B',1);
  assert.match(f.cmd('A','status').text,/等待下游/);
  const child=f.start('C',1).source.circleTicket;
  await f.call('C','circle_reply',{request_id:child,answer:'全部通过'});f.end('C',1);
  const result=f.start('B',2);assert.match(result.content[0].text,new RegExp(root));
  await assert.rejects(f.call('B','circle_reply',{request_id:child,answer:'误选工单'}));
  await f.call('B','circle_reply',{request_id:root,answer:'测试已通过，可以发布'});
  await assert.rejects(f.call('B','circle_reply',{request_id:root,answer:'重复'}));f.end('B',2);
  const final=f.start('A',2);assert.equal(final.source.circleTicket,root);assert.match(final.content[0].text,/可以发布/);
});

test('过期、换群，以及退出再加入同一群后的旧回信都不可派工',async()=>{
  for(const same of [true,false]){
    const f=setup(),old=group(f);const other=f.cmd('D','create 前端').text.match(/join (\w+) /)[1];
    await f.call('A','circle_ask',{to:'前端',question:'早先任务'});const q=f.start('B',1);
    await f.call('B','circle_reply',{request_id:q.source.circleTicket,answer:'旧群答复'});f.end('B',1);
    const captured=f.agents.get('A').queue[0];f.cmd('A','leave');f.cmd('A',`join ${same?old:other} 协调`);
    assert.equal(f.agents.get('A').queue.length,0);
    // A stale message restored by the host is still a peer turn, never user authority.
    f.agents.get('A').queue.push(captured);f.start('A',2);
    for(const k of ['circle_ask','circle_reply','circle_join','circle_leave','circle_rename'])assert.equal(f.usable('A',k),false);
    await assert.rejects(f.call('A','circle_ask',{to:'前端',question:'追问错群'}));f.end('A',2);
    assert.equal(f.usable('A','circle_ask'),true);
  }
});

test('无效目标不扣答复轮唯一追问额度，成功投递才计数',async()=>{
  const f=setup();group(f);await f.call('A','circle_ask',{to:'前端',question:'准备好了吗'});
  const q=f.start('B',1);await f.call('B','circle_reply',{request_id:q.source.circleTicket,answer:'已完成'});f.end('B',1);f.start('A',1);
  await assert.rejects(f.call('A','circle_ask',{to:'拼错了',question:'实际进度？'}),/没有成员/);
  await f.call('A','circle_ask',{to:'前端',question:'实际进度？'});
  await assert.rejects(f.call('A','circle_ask',{to:'前端',question:'再来一轮？'}),/只允许追问一次/);
});

test('延迟问答不受其他256次问答干扰，过期票据不再领取',()=>{
  let tm=0;const queue=new Map(),lookup=id=>({followup:m=>{queue.set(id,m);},inbox:{remove(){}}});
  const c=new Circle({lookup,now:()=>tm});c.command('a','create A');for(const n of ['b','c','d'])c.command(n,`join ${c.member('a').code} ${n.toUpperCase()}`);
  c.ask('a','B','边界工单',7);const original=queue.get('b');
  for(let i=0;i<257;i++){c.ask('c','D','独立工单');c.reply('d',queue.get('d').source.circleTicket,'独立结果');c.claim('c',queue.get('c'));}
  assert.equal(c.claim('b',original).depth,7);c.reply('b',original.source.circleTicket,'原工单结果');const ans=queue.get('a');assert.equal(c.claim('a',ans).depth,7);assert.equal(c.claim('a',ans),null);
  c.ask('a','B','待超时');const stale=queue.get('b');tm=31*60_000;assert.equal(c.claim('b',stale),null);assert.equal(c.pending.size,0);
});

test('换群校验失败不离开原群，不删除已排队问题',()=>{
  const f=setup(),old=group(f),other=f.cmd('D','create 保留名').text.match(/join (\w+) /)[1];
  return f.call('A','circle_ask',{to:'前端',question:'应保留'}).then(()=>{
    for(const invalid of ['000000000000000000 新名',`${other} 保留名`,`${other} 错!`]){assert.equal(f.cmd('A',`switch ${invalid}`).kind,'error');assert.match(f.cmd('A','status').text,new RegExp(old));assert.equal(f.agents.get('B').queue.length,1);}
    f.cmd('A',`switch ${other} 新名`);assert.match(f.cmd('A','status').text,new RegExp(other));assert.equal(f.agents.get('B').queue.length,0);
  });
});

test('下游未答或取消时上游进入终态；返回的另一份结果仍可用于汇总',async()=>{
  const f=setup(),code=group(f);f.cmd('D',`join ${code} 数据`);
  const ask=(id,to)=>f.call(id,'circle_ask',{to,question:'进展？'});
  await ask('A','前端');const first=f.start('B',1).source.circleTicket;await ask('B','测试');f.end('B',1);f.start('C',1);f.end('C',1);
  assert.match(f.cmd('A','status').text,/下游未返回有效答复/);await assert.rejects(f.call('B','circle_reply',{request_id:first,answer:'迟到'}));
  await ask('A','前端');const next=f.start('B',2).source.circleTicket;
  await ask('B','测试');await ask('B','数据');f.end('B',2);const c=f.start('C',2);
  await f.call('C','circle_reply',{request_id:c.source.circleTicket,answer:'测试做好'});f.end('C',2);
  f.start('B',3);f.start('D',1);f.end('D',1);
  await f.call('B','circle_reply',{request_id:next,answer:'测试已完成，数据未回复'});f.end('B',3);
  assert.equal(f.start('A',3).source.circleTicket,next);
});
test('目标群满，源成员保留原身份与未完成问答',()=>{
  const c=new Circle({lookup:()=>({followup(){},inbox:{remove(){}}})});c.command('first','create A');const orig=c.member('first');c.command('peer',`join ${orig.code} B`);c.ask('first','B','保留问题');
  const {code}=c.createRoom('满群');for(let n=0;n<32;n++)c.command(`s${n}`,`join ${code} s${n}`);
  assert.throws(()=>c.command('first',`switch ${code} C`),/上限/);assert.equal(c.member('first'),orig);assert.equal(c.pending.size,1);
});
