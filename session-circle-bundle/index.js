import { Circle, COURTESY, MAX_ASKS_PER_TURN, MAX_CHAIN, MAX_FOLLOWUP_DEPTH } from './circle.js';
import { installDashboard } from './dashboard.js';
import { fileStore, profileDirFrom, stateFile } from './store.js';

export const inject = ['tools', 'commands', 'agents'];
export function apply(ctx) {
  // Durable state lives beside the profile, not inside the session log.
  // Archived sessions stay in the circle's records but must not look available.
  const isArchived = id => ctx.get('workspaceRegistry')?.archivedSessionIds?.includes(id) === true;
  const circle = new Circle({lookup:id=>ctx.agents.get(id), isArchived, store:fileStore(stateFile(profileDirFrom(ctx)))});
  ctx.inject(['webServer','connection','sessionTitle','agents'], web=>installDashboard(web,circle));
  const active = new Map(); // Peer-origin turns only. Never infer origin from message text.
  ctx.on('agent/inbox/claimed', ({agent, message, turn})=>{
    const s=message.source;
    if(s.kind==='agent-message' && (s.circleKind==='question'||s.circleKind==='answer')) {
      active.set(agent.id,{turn,ticket:s.circleTicket,kind:s.circleKind,depth:circle.chainDepth(s.circleTicket),asks:0});
      const q=circle.pending.get(s.circleTicket);
      if(q?.messageId===message.id) for(const row of q.rows)row.state='对方正在处理';
    }
  });
  ctx.on('agent/inbox/discarded',({agent,message})=>{
    const q=circle.pending.get(message.source.circleTicket);
    if(q && q.to.id===agent.id && q.messageId===message.id)circle.close(q,'对方已取消排队问题');
  });
  // One agent runs one turn at a time, so any turn end clears its peer marker. Comparing
  // turn numbers here left the marker behind and hid circle_ask from the next turn.
  ctx.on('session/event',(session,event)=>{
    // A new turn is never peer-origin until it claims a peer message, so drop stale state.
    if(event.type==='turn/start'){active.delete(session.id);return;}
    if(event.type!=='turn/end')return;
    const info=active.get(session.id);
    if(info===undefined)return;
    active.delete(session.id);
    const q=circle.pending.get(info.ticket);
    if(q && info.kind==='question' && q.to.id===session.id)circle.close(q,'对方结束本轮，未发回答复');
  });
  ctx.on('agent/disposed',({agent})=>{active.delete(agent.id);});
  ctx.effect(()=>()=>{circle.dispose();active.clear();});
  ctx.effect(()=>ctx.commands.register({name:'circle',description:'会话交流群：创建、邀请、查看或退出多会话问答组',input:{hint:'create 别名 | join 邀请码 别名 | status | invite | leave'},recordInput:false,
    handler:({agent,rawInput})=>{try{return {kind:'success',text:circle.command(agent.id,rawInput)};} catch(e){return {kind:'error',text:e.message};}}
  }));
  // Fields are `text` or `{text, optional}`; `memberOnly: false` makes a tool usable
  // before the session has joined any group.
  function tool(name,description,fields,available,run,{memberOnly=true}={}) {
    const entries=Object.entries(fields);
    const spec=Object.fromEntries(entries.map(([k,v])=>[k,{type:'string',description:typeof v==='string'?v:v.text}]));
    const required=entries.filter(([,v])=>typeof v==='string'||!v.optional).map(([k])=>k);
    ctx.effect(()=>ctx.tools.register({name,description,
      parameters:{type:'object',additionalProperties:false,properties:spec,required},
      output:{schema:{type:'string'},render:(_,v)=>[{type:'text',text:v}]},
      async execute(args,{agent,signal}) {
        signal.throwIfAborted();
        if(!agent)throw Error('本轮不允许此交流群操作。');
        if(memberOnly&&!circle.members.has(agent.id))throw Error('本轮不允许此交流群操作。');
        if(!available(agent.id))throw Error('本轮不允许此交流群操作。');
        return run(agent.id,args);
      }
    },{when:({agent})=>agent!==undefined&&(!memberOnly||circle.members.has(agent.id))&&available(agent.id)}));
  }
  // Slash commands belong to the human composer, so a member cannot run them. This tool
  // gives the model the one group action it is expected to perform for its user.
  tool('circle_join','Join this session to a session group with an invite code from the user. Use it as soon as the user gives you an invite code and asks to join. It never moves a session that already belongs to a group: it reports whether the code is this session\'s own group or a different one, and the user decides.',{
    code:'18-character invite code the user supplied',
    name:{text:'Optional name inside the group, 1-24 letters, digits, _ or -; omitted uses a default like 成员a1b2',optional:true},
  },()=>true,(id,a)=>{
    const code=String(a.code??'').trim();
    const given=String(a.name??'').trim();
    if(!/^[a-f\d]{18}$/i.test(code))throw Error('邀请码应为 18 位十六进制字符，请向用户确认完整邀请码。');
    // Joining never moves a session silently: a second group would surprise its user.
    const here=circle.members.get(id);
    if(here){
      if(here.code===code)throw Error(`已在此群内：你在交流群「${here.room.label}」中的名字是「${here.name}」。`);
      throw Error(`已加入其他交流群「${here.room.label}」（群内名称「${here.name}」）。一个会话同时只能属于一个交流群；如需换群，请让用户发送 /circle switch ${code} 新名称。`);
    }
    const name=given||`成员${String(id).slice(-4)}`;
    return circle.command(id,`join ${code} ${name}`);
  },{memberOnly:false});
  tool('circle_leave','Leave the session group this session currently belongs to. Use it when the user asks to leave the group; leaving cancels this session\'s open questions.',{},()=>true,id=>{
    const here=circle.members.get(id);
    if(!here)throw Error('本会话当前不属于任何交流群。');
    const label=here.room.label;
    circle.command(id,'leave');
    return `已退出交流群「${label}」。本会话相关的待答问题已取消；要再次加入需要邀请码。`;
  });
  tool('circle_rename','Rename how this session appears in its session group. Use it when the user asks to change the name others see.',{name:'New name inside the group: 1-24 letters, digits, _ or -'},()=>true,(id,a)=>{
    const name=String(a.name??'').trim();
    if(!name)throw Error('请提供新的群内名称。');
    const result=circle.renameMember(id,name);
    return `你在交流群中的名字已改为「${result.name}」。`;
  });
  tool('circle_members','List this session group: your own group alias and the aliases you can ask. These aliases exist only inside the group; they are not your session identity.',{},()=>true,id=>circle.rosterText(circle.member(id)));
  tool('circle_ask','Ask one named member of your session group: a question, a follow-up, or a work request. It wakes a separate session, which acts under its own permissions. The reply comes back asynchronously, so end the turn instead of polling.',{to:'Group alias of the recipient, copied from circle_members; never yourself',question:'Question, up to 4000 characters'},()=>true,(id,a)=>{
    const peer=active.get(id);
    if(peer){
      // A reply turn may ask once, and only while the conversation still needs it.
      const cap=peer.kind==='answer'?1:MAX_ASKS_PER_TURN;
      if(peer.kind==='answer'&&COURTESY.test(a.question))throw Error('对方已经答复，不需要再发送确认或感谢类消息；如果任务已经完成，直接向用户汇报并结束本轮。');
      if(peer.asks>=cap)throw Error(peer.kind==='answer'?'本轮只允许追问一次；如果需要更多来回，请让用户在会话里继续。':`本轮已经发出 ${MAX_ASKS_PER_TURN} 个问题，请先结束这一轮，等对方回复后再继续。`);
      if(peer.kind==='answer'&&peer.depth+1>=MAX_FOLLOWUP_DEPTH)throw Error('这段对话已经多次往来，如果任务已经完成，请直接向用户汇报并结束本轮。');
      if(peer.depth+1>=MAX_CHAIN)throw Error(`这段对话已经来回 ${MAX_CHAIN} 次，为避免自动循环，请让用户在任一成员的会话里继续推进。`);
      peer.asks+=1;
    }
    return circle.ask(id,a.to,a.question,peer?peer.depth+1:0);
  });
  tool('circle_reply','Answer this incoming group message as your group alias. Only this answer, not your chat history, reaches the asker. Do not answer as a team role from inside this session.',{request_id:'Exact request ID from the incoming question',answer:'Answer safe to share, up to 4000 characters'},id=>active.get(id)?.kind==='question'&&circle.pending.has(active.get(id).ticket),(id,a)=>{
    if(active.get(id).ticket!==a.request_id)throw Error('问题编号与当前提问不符。');return circle.reply(id,a.request_id,a.answer);
  });
}
