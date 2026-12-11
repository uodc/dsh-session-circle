// The global overview is reserved for the authenticated Host owner. A shared-session
// principal must not see the list of other clients, aliases, or invitation codes.
export const path = '/session-circle/overview';

function headerValue(value) {
  return Array.isArray(value) ? value[0] : value;
}
function loopback(hostname) {
  if (hostname === 'localhost' || hostname === '[::1]' || hostname === '::1') return true;
  const parts = hostname.split('.');
  return parts.length === 4 && parts[0] === '127' && parts.every(part => /^\d{1,3}$/.test(part) && Number(part) <= 255);
}
function authority(value, protocol = 'http:') {
  try { return new URL(`${protocol}//${value}`); } catch { return undefined; }
}
function allowedPage(req) {
  // Accept the authenticated desktop page even when Origin is omitted.
  const site = headerValue(req.headers['sec-fetch-site']);
  if (site === 'cross-site') return false;
  if (site === 'same-origin' || site === 'same-site') return true;
  const hostUrl = authority(headerValue(req.headers.host));
  if (!hostUrl || !loopback(hostUrl.hostname)) return false;
  const origin = headerValue(req.headers.origin);
  // Embedded DSH pages can omit Origin. The owner cookie is already verified,
  // and a cross-site browser cannot attach that SameSite cookie.
  if (typeof origin !== 'string' || origin === '') return true;
  if (origin === 'null') return false;
  let originUrl;
  try { originUrl = new URL(origin); } catch { return false; }
  if (originUrl.protocol !== 'http:' && originUrl.protocol !== 'https:') return false;
  const requested = authority(headerValue(req.headers.host), originUrl.protocol);
  if (!requested) return false;
  return originUrl.host === requested.host || (loopback(originUrl.hostname) && originUrl.port === requested.port);
}
export function installDashboard(ctx, circle) {
  ctx.effect(()=>ctx.webServer.register({kind:'exact',path:'/session-circle/manage',handler:async(req,res)=>{
    const answer=(status,body)=>{res.writeHead(status,{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'});res.end(JSON.stringify(body));};
    const fail=(status,error)=>answer(status,{error});
    if(req.method!=='POST')return fail(405,'请使用 POST。');
    const admission=ctx.connection.admit(req);
    if(admission.peer?.principal.kind!=='owner')return fail(admission.rejection||403,'仅限已登录的 DSH 所有者。');
    if(!allowedPage(req))return fail(403,'不接受跨站或无来源的操作。');
    if(!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type']||''))return fail(415,'请求必须为 JSON。');
    if(Number(req.headers['content-length'])>4096)return fail(413,'内容过长。');
    let args;
    try{const chunks=[];let bytes=0;for await(const chunk of req){const b=Buffer.from(chunk);if((bytes+=b.length)>4096)return fail(413,'内容过长。');chunks.push(b);}args=JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{return fail(400,'请求不是有效 JSON。');}
    if(!args||!['create','rename','delete','remove','rename-member'].includes(args.action))return fail(400,'圈名或操作无效。');
    if(args.action==='rename-member'){if(typeof args.member!=='string'||typeof args.name!=='string')return fail(400,'缺少要重命名的成员或新名称。');try{answer(200,circle.renameMember(args.member,args.name));}catch(e){fail(e.status||500,e.status?e.message:'未能重命名成员。');}return;}
    if(args.action==='remove'){if(typeof args.code!=='string'||typeof args.member!=='string')return fail(400,'缺少要移出的成员。');try{answer(200,circle.removeMember(args.code,args.member));}catch(e){fail(e.status||500,e.status?e.message:'未能移出成员。');}return;}
    if(args.action==='delete'){if(typeof args.code!=='string')return fail(400,'缺少要删除的协作群。');try{answer(200,circle.deleteRoom(args.code));}catch(e){fail(e.status||500,e.status?e.message:'未能删除协作群。');}return;}
    if(typeof args.name!=='string')return fail(400,'圈名或操作无效。');
    try{answer(200,args.action==='create'?circle.createRoom(args.name):circle.renameRoom(args.code,args.name));}catch(e){fail(e.status||500,e.status?e.message:'未能更新交流群。');}
  }}));
  ctx.effect(() => ctx.webServer.register({kind:'exact', path, resource:async (req, peer)=>{
    const admission = peer ? {peer} : ctx.connection.admit({headers:req.headers});
    const headers={'cache-control':'no-store','x-content-type-options':'nosniff'};
    if (!admission.peer || admission.peer.principal.kind!=='owner') return new Response(null,{headers,status:admission.rejection || 403});
    if(req.method==='HEAD')return new Response(null,{headers,status:200});
    circle.expire();
    const sessions=ctx.agents.list().filter(a=>!a.session.header.origin && !a.session.header.delegationDepth).map(a=>{
      const m=circle.members.get(a.id);
      return {id:a.id,title:ctx.sessionTitle.get(a.session)?.title || '',status:a.status,name:m?.name??null,code:m?.code??null,
        history:m?.history.slice(-10).reverse().map(({ticket,peer,direction,state})=>({ticket,peer,direction,state}))??[]};
    });
    return Response.json({sessions, rooms:circle.listRooms(), roomCount:circle.rooms.size, pending:circle.pending.size},{headers});
  }}));
}
