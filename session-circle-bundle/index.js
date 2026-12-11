import { Circle } from './circle.js';
import { installDashboard } from './dashboard.js';
import { fileStore, profileDirFrom, stateFile } from './store.js';

export const inject = ['tools', 'commands', 'agents'];
export function apply(ctx) {
  // Durable state lives beside the profile, not inside the session log.
  const circle = new Circle({lookup:id=>ctx.agents.get(id), store:fileStore(stateFile(profileDirFrom(ctx)))});
  ctx.inject(['webServer','connection','sessionTitle','agents'], web=>installDashboard(web,circle));
  const active = new Map(); // Peer-origin turns only. Never infer origin from message text.
  ctx.on('agent/inbox/claimed', ({agent, message, turn})=>{
    const s=message.source;
    if(s.kind==='agent-message' && (s.circleKind==='question'||s.circleKind==='answer')) {
      active.set(agent.id,{turn,ticket:s.circleTicket,kind:s.circleKind});
      const q=circle.pending.get(s.circleTicket);
      if(q?.messageId===message.id) for(const row of q.rows)row.state='对方正在处理';
    }
  });
  ctx.on('agent/inbox/discarded',({agent,message})=>{
    const q=circle.pending.get(message.source.circleTicket);
    if(q && q.to.id===agent.id && q.messageId===message.id)circle.close(q,'对方已取消排队问题');
  });
  ctx.on('session/event',(session,event)=>{
    if(event.type!=='turn/end')return;
    const info=active.get(session.id);
    if(info?.turn!==event.data.turn)return;
    active.delete(session.id);
    const q=circle.pending.get(info.ticket);
    if(q && info.kind==='question' && q.to.id===session.id)circle.close(q,'对方结束本轮，未发回答复');
  });
  ctx.on('agent/disposed',({agent})=>{active.delete(agent.id);});
  ctx.effect(()=>()=>{circle.dispose();active.clear();});
  ctx.effect(()=>ctx.commands.register({name:'circle',description:'会话协作圈：创建、邀请、查看或退出多会话问答组',input:{hint:'create 别名 | join 邀请码 别名 | status | invite | leave'},recordInput:false,
    handler:({agent,rawInput})=>{try{return {kind:'success',text:circle.command(agent.id,rawInput)};} catch(e){return {kind:'error',text:e.message};}}
  }));
  function tool(name,description,fields,available,run) {
    ctx.effect(()=>ctx.tools.register({name,description,
      parameters:{type:'object',additionalProperties:false,properties:Object.fromEntries(Object.entries(fields).map(([k,v])=>[k,{type:'string',description:v}])),required:Object.keys(fields)},
      output:{schema:{type:'string'},render:(_,v)=>[{type:'text',text:v}]},
      async execute(args,{agent,signal}) {signal.throwIfAborted();if(!agent||!circle.members.has(agent.id)||!available(agent.id))throw Error('本轮不允许此协作操作。');return run(agent.id,args);}
    },{when:({agent})=>circle.members.has(agent.id)&&available(agent.id)}));
  }
  tool('circle_members','List aliases in your own opt-in session circle, without revealing any conversation history.',{},()=>true,id=>[...circle.member(id).room.keys()].join('、'));
  tool('circle_ask','Ask one named member of your session circle a work question. It wakes a separate session; send only relevant, non-secret text. Call once per recipient. The answer comes back asynchronously; end the turn rather than polling.',{to:'Exact recipient alias',question:'Question, up to 4000 characters'},id=>!active.has(id),(id,a)=>circle.ask(id,a.to,a.question));
  tool('circle_reply','Return the answer to this incoming circle question. Only this answer, not your chat history, goes to the original asker. If unable to answer, send a short explanation.',{request_id:'Exact request ID from the incoming question',answer:'Answer safe to share, up to 4000 characters'},id=>active.get(id)?.kind==='question'&&circle.pending.has(active.get(id).ticket),(id,a)=>{
    if(active.get(id).ticket!==a.request_id)throw Error('问题编号与当前提问不符。');return circle.reply(id,a.request_id,a.answer);
  });
}
