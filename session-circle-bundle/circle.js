import { randomBytes, randomUUID } from 'node:crypto';

export const HELP = `会话交流群 · 不共享聊天记录，只发送点名的问题和答复。\n1. 在第一个会话输入 /circle create 协调\n2. 在其他会话输入 /circle join 邀请码 别名，例如使用「前端」「测试」\n3. 在任一成员会话直接说：“分别问前端和测试，发布还有哪些阻碍？收到答复后汇总。”\n/circle status 查看所在群、成员和最近问答；/circle invite 再看邀请码；/circle switch 邀请码 新名称 换群；/circle leave 退出。\n一个会话同时只能属于一个交流群；加入前不需要先打开任何群。\n来信会唤醒模型并使用接收会话的额度。仅邀请可信会话；圈与成员会跨重启保留，进行中的问答不会。`;
const limit = 4000, ttl = 30 * 60_000;
// A conversation may go back and forth this many times before it must return to the
// user; without a bound two sessions that keep replying would ping-pong forever.
export const MAX_CHAIN = 8;
export const MAX_ASKS_PER_TURN = 2;
// After an answer the conversation may ask once more, then it must return to the user.
export const MAX_FOLLOWUP_DEPTH = 4;
// Acknowledgements only add noise; they are refused instead of relayed.
// Messages made only of acknowledgements add noise; those are refused instead of relayed.
export const COURTESY = new RegExp(
  '^[\\s,，。!！.~、]*'
  + '(?:(?:收到|好的|好|行|可以|谢谢|感谢|明白|了解|知道|没问题|了|啦|嗯|对|是'
  + '|ok|okay|thanks|thank\\s*you|got\\s*it|noted|roger|sure|cool|great)[\\s,，。!！.~、]*)+$',
  'iu'
);
function alias(x) {
  if (typeof x !== 'string' || !/^[\p{L}\p{N}_-]{1,24}$/u.test(x.normalize('NFC'))) throw Error('别名限 1–24 个字母、汉字、数字、下划线或短横线，不含空格。');
  return x.normalize('NFC');
}
function body(x) {
  if (typeof x !== 'string' || !x.trim() || x.length > limit) throw Error(`正文不能为空且不能超过 ${limit} 个字符。`);
  return x.trim();
}
// Keep the question and answer in DSH's attributed inboxes, not in a shared transcript.
// Both sides are told their group alias explicitly: a session's own role inside its
// team (lead, subagent, parent) is a different axis and must not be reported as its alias.
export function envelope(from, to, kind, ticket, text) {
  const mine = `你在本交流群中的名字是「${to.name}」。`;
  const theirs = `对方在本交流群中的名字是「${from.name}」。`;
  const identity = '会话内身份（例如子智能体团队的 lead、父/子智能体角色）与交流群别名是两回事：回答时用交流群别名自称，不要把会话内身份当作群内身份，也不要据此推断对方是谁。';
  // Group traffic may carry work orders, so a member acts on it under its own
  // permissions. Both directions forbid courtesy traffic: a solved conversation must
  // end locally instead of trading acknowledgements.
  const guidance = kind === 'question'
    ? `${mine}${theirs}这是来自另一个 DSH 会话的群内来信，可能是提问，也可能是派发任务；按本会话的权限和要求正常处理。${identity}处理完成后调用 circle_reply，request_id 为 ${ticket}，返回结果和必要证据；无法完成时简要说明原因。对方会收到你的答复，无需再另发确认消息；如果对方需要继续，会再联系你。`
    : `${mine}${theirs}这是对你在本交流群中所提问题或任务的回复。${identity}如果事情已经清楚或任务已经完成，直接向本会话用户汇报并结束本轮，不要向对方发送确认、感谢或重复内容。只有确实还需要对方补充信息或继续处理时，才用 circle_ask 追问一次；不要为了礼貌而回复。`;
  return Object.freeze({ id: randomUUID(), role: 'user', source: Object.freeze({kind:'agent-message', form:'relay', senderSessionId:from.id, circleKind:kind, circleTicket:ticket}), content:Object.freeze([Object.freeze({type:'text',text:`[会话交流群 · ${kind === 'question' ? '提问' : '答复'} · 来自「${from.name}」 · ${ticket}]\n${guidance}\n\n${JSON.stringify({[kind]:text})}`})]) });
}

export class Circle {
  constructor({lookup, now = Date.now, store, isArchived}) { this.lookup=lookup; this.now=now; this.store=store; this.isArchived=isArchived; this.rooms=new Map(); this.members=new Map(); this.pending=new Map(); this.tickets=new Map(); this.restore(); }
  listRooms() {return [...this.rooms].map(([code,room])=>({code,name:room.label,memberCount:room.size,members:[...room.values()].map(x=>({id:x.id,name:x.name,archived:this.archived(x.id)}))}));}
  // Management removal works without opening the target session, so an archived
  // member can still be taken out of the group from the dashboard.
  // Renaming keeps the same membership and history, only the alias used in this group.
  renameMember(id,raw) {
    const member=this.members.get(id);
    if(!member)throw Object.assign(Error('本会话不在任何交流群中。'),{status:404});
    const name=alias(raw);
    if(member.room.has(name)&&name!==member.name)throw Object.assign(Error('这个名称已被群内其他成员使用，请换一个。'),{status:409});
    if(name===member.name)return {code:member.code,id,name};
    member.room.delete(member.name);
    member.name=name;
    member.room.set(name,member);
    this.persist();
    return {code:member.code,id,name};
  }
  removeMember(code,id) {
    const room=this.rooms.get(code);
    if(!room)throw Object.assign(Error('这个交流群已不存在，请刷新看板。'),{status:404});
    const member=[...room.values()].find(x=>x.id===id);
    if(!member)throw Object.assign(Error('这个会话不在该交流群中，请刷新看板。'),{status:404});
    this.leave(id);
    return {code,id,name:member.name};
  }
  // An archived session keeps its membership but cannot answer, so it must not be
  // offered as an ask target or reported as an available member.
  archived(id) {try {return this.isArchived?.(id)===true;} catch {return false;}}
  others(m) {return [...m.room.values()].filter(x=>x!==m && !this.archived(x.id)).map(x=>x.name);}
  archivedMembers(m) {return [...m.room.values()].filter(x=>this.archived(x.id)).map(x=>x.name);}
  // The alias belongs to this circle only; sessions have other identities of their own.
  rosterText(m) {
    const others=this.others(m), gone=this.archivedMembers(m);
    return `你在交流群「${m.room.label}」中的名字是「${m.name}」，邀请码 ${m.code}。\n群成员：${[...m.room.keys()].join('、')}\n可点名：${others.length?others.join('、'):'（暂时没有其他成员）'}`
      + (gone.length?`\n已归档（暂时无法接收消息）：${gone.join('、')}`:'')
      + '\n一个会话同时只能属于一个交流群；换群用 /circle switch 邀请码 新名称。';
  }
  roomName(raw,except) {
    const name=typeof raw==='string'?raw.normalize('NFC').trim():'';
    if(!name || [...name].length>40 || /[\p{Cc}\u2028\u2029\u202a-\u202e\u2066-\u2069]/u.test(raw))throw Object.assign(Error('圈名须为 1–40 个字符，不能包含控制字符。'),{status:400});
    if([...this.rooms.values()].some(room=>room!==except && room.label.toLowerCase()===name.toLowerCase()))throw Object.assign(Error('圈名已被使用，请换一个。'),{status:409});
    return name;
  }
  createRoom(raw,temporary=false) {
    if(this.rooms.size>=128)throw Object.assign(Error('交流群数量已达上限（128）。'),{status:409});
    const code=randomBytes(9).toString('hex');
    let suggested=raw;
    if(temporary){let n=1;while([...this.rooms.values()].some(r=>r.label.toLowerCase()===`交流群 ${n}`.toLowerCase()))n++;suggested=`交流群 ${n}`;}
    const name=this.roomName(suggested), room=new Map();
    room.label=name;room.temporary=temporary;this.rooms.set(code,room);
    if(!temporary)this.persist();
    return {code,name};
  }
  deleteRoom(code){
    const room=this.rooms.get(code);
    if(!room)throw Object.assign(Error('这个圈已不存在，请刷新看板。'),{status:404});
    // Drop every member association before the room disappears, then persist once.
    for(const member of [...room.values()]){this.members.delete(member.id);for(const q of [...this.pending.values()])if(q.from===member||q.to===member)this.close(q,'协作群已删除',true);}
    this.rooms.delete(code);
    this.persist();
    return {code};
  }
  renameRoom(code,raw){const room=this.rooms.get(code);if(!room)throw Object.assign(Error('这个圈已不存在，请刷新看板。'),{status:404});
    const name=this.roomName(raw,room);room.label=name;room.temporary=false;this.persist();return {code,name};}
  member(id) { const m=this.members.get(id); if (!m) throw Error('尚未加入交流群。请先输入 /circle。'); return m; }
  command(id, input) {
    this.expire();
    const [cmd,...args]=(input.trim() || 'help').split(/\s+/u);
    if(cmd==='help' && !args.length) return HELP;
    if(cmd==='create' || cmd==='join') {
      if(args.length !== (cmd==='create'?1:2)) throw Error('用法：/circle create 自己的别名 或 /circle join 邀请码 自己的别名');
      if(this.members.has(id)) {
        const here=this.members.get(id);
        throw Error(`本会话已经在交流群「${here.room.label}」中（群内名称「${here.name}」，邀请码 ${here.code}），一个会话同时只能属于一个群，所以无法再加入另一个群。要换群：/circle switch ${cmd==='join'?args[0]:'邀请码'} 新名称；只查看现状：/circle status。`);
      }
      const name=alias(args.at(-1));
      const code=cmd==='create'?this.createRoom(undefined,true).code:args[0];
      const room=this.rooms.get(code);
      if(!room) throw Error('邀请码无效或交流群已经结束，请向成员确认 /circle invite。');
      if(room.has(name)) throw Error('这个别名已被占用，请换一个。');
      if(room.size>=32) throw Error('交流群已达到 32 个会话上限。');
      const m={id,name,code,room,history:[]}; room.set(name,m); this.members.set(id,m); this.rooms.set(code,room); this.persist();
      return `你已作为「${name}」${cmd==='create'?'创建':'加入'}交流群。成员：${[...room.keys()].join('、')}。\n在其他会话输入：/circle join ${code} 新成员别名\n成员可以相互唤醒并消耗模型额度。输入 /circle status 查看状态，/circle leave 退出。`;
    }
    // Moving to another group in one step; leaving cancels this session's open questions.
    if(cmd==='switch'){
      if(args.length!==2) throw Error('用法：/circle switch 邀请码 新名称');
      if(this.members.has(id)) this.leave(id);
      return this.command(id,`join ${args[0]} ${args[1]}`);
    }
    // The dashboard confirms one specific membership, never a later membership of the same session.
    if(cmd==='leave-if' && args.length===1){
      if(this.member(id).code!==args[0]) throw Error('成员状态已经改变，请刷新后重试。');
      return this.command(id,'leave');
    }
    if(args.length || !['leave','status','invite'].includes(cmd)) throw Error(HELP);
    const m=this.member(id);
    if(cmd==='invite') return `请在要邀请的会话输入：/circle join ${m.code} 新成员别名`;
    if(cmd==='leave') {this.leave(id); return '已退出交流群；未完成的问题已取消。已被接收的消息无法撤回。';}
    return `${this.rosterText(m)}\n最近问答：\n${m.history.slice(-10).reverse().map(x=>`${x.direction} ${x.peer} · ${x.state} · ${x.ticket}`).join('\n') || '暂无。可直接说：“问一下测试，最新结果是什么？”'}`;
  }
  note(member, peer, direction, ticket) {const row={peer,direction,ticket,state:'已排队，等待答复'}; member.history.push(row); if(member.history.length>48) member.history.shift(); return row;}
  close(q,state,remove=false) {
    this.pending.delete(q.ticket); for(const r of q.rows) r.state=state;
    if(remove) this.lookup(q.to.id)?.inbox.remove(q.messageId);
  }
  expire() {const t=this.now(); for(const q of this.pending.values()) if(q.until<=t) this.close(q,'已超时',true);}
  leave(id) {const m=this.members.get(id); if(!m)return; this.members.delete(id); m.room.delete(m.name); if(!m.room.size&&m.room.temporary)this.rooms.delete(m.code); for(const q of this.pending.values()) if(q.from===m||q.to===m)this.close(q,'成员已退出',true); this.persist();}
  chainDepth(ticket) {return this.tickets.get(ticket) ?? 0;}
  ask(id,name,text,depth=0) {
    this.expire();
    if(depth>=MAX_CHAIN) throw Error(`这段对话已经来回 ${MAX_CHAIN} 次，为避免自动循环，请让用户在任一成员的会话里继续推进。`); const from=this.member(id), to=from.room.get(alias(name)); text=body(text);
    if(to===from) throw Error(`「${from.name}」就是你自己在本交流群中的名字，不能向自己提问。${this.rosterText(from)}`);
    if(!to) throw Error(`本交流群中没有成员「${name}」。${this.rosterText(from)}`);
    if(this.archived(to.id)) throw Error(`「${name}」的会话已归档，暂时无法接收消息。请先在 DSH 会话列表恢复该会话，或把它移出本交流群。${this.rosterText(from)}`);
    const agent=this.lookup(to.id); if(!agent)throw Error('目标会话不在线，未投递。');
    const qs=[...this.pending.values()]; if(qs.filter(q=>q.from===from).length>=8 || qs.filter(q=>q.to===to).length>=8) throw Error('同时在途问题已达上限（每个成员收、发各 8 个）。请等待已有答复。');
    const ticket=randomUUID(), msg=envelope(from,to,'question',ticket,text);
    const q={ticket,from,to,messageId:msg.id,until:this.now()+ttl,depth,rows:[this.note(from,to.name,'问',ticket),this.note(to,from.name,'来自',ticket)]};
    this.pending.set(ticket,q);
    // Tickets outlive their pending question so the answering turn can compute its depth.
    this.tickets.set(ticket,depth);
    if(this.tickets.size>256)this.tickets.delete(this.tickets.keys().next().value);
    try {agent.followup(msg);} catch(e) {this.close(q,'投递异常，请核对目标队列'); throw e;}
    return `你是「${from.name}」。问题已排队给「${to.name}」，尚未收到答复。编号 ${ticket}。不用轮询，可以结束当前轮次；答复会自动回到这里。`;
  }
  reply(id,ticket,text) {
    this.expire(); const to=this.member(id), q=this.pending.get(ticket);
    if(!q || q.to!==to) throw Error('没有可由本会话回答的该问题（可能已回复、取消或超时）。');
    text=body(text); const agent=this.lookup(q.from.id);
    if(!agent){this.close(q,'提问方不在线');throw Error('提问会话不在线，答复未投递。');}
    // Consume before delivery: a duplicate or reentrant reply can never wake the sender twice.
    this.close(q,'答复已排队');
    try {agent.followup(envelope(to,q.from,'answer',ticket,text));} catch(e){for(const r of q.rows)r.state='答复投递异常';throw e;}
    return `你是「${to.name}」。答复已排队给「${q.from.name}」。此问题已关闭。`;
  }
  snapshot() {
    return {version:1,rooms:[...this.rooms].map(([code,room])=>({code,name:room.label,temporary:room.temporary,members:[...room.values()].map(({id,name,history})=>({id,name,history}))}))};
  }
  persist() { this.store?.save(this.snapshot()); }
  dispose() { this.persist(); }
  restore() {
    let saved;
    try { saved=this.store?.load(); } catch { return; }
    if (!saved) return;
    if (saved.version!==1 || !Array.isArray(saved.rooms)) return;
    for (const item of saved.rooms) {
      if (typeof item.code!=='string' || typeof item.name!=='string' || !Array.isArray(item.members)) continue;
      const room=new Map(); room.label=item.name; room.temporary=item.temporary===true;
      for (const member of item.members) {
        if (typeof member.id!=='string' || typeof member.name!=='string') continue;
        const value={id:member.id,name:member.name,code:item.code,room,history:Array.isArray(member.history)?member.history.slice(-48):[]};
        room.set(member.name,value); this.members.set(member.id,value);
      }
      this.rooms.set(item.code,room);
    }
  }
}
