// The global overview is reserved for the authenticated Host owner. A shared-session
// principal must not see the list of other clients, aliases, or invitation codes.
export const path = '/session-circle/overview';

function sameOrigin(req) {
  const origin = req.headers.origin;
  if (typeof origin !== 'string' || origin === 'null') return false;
  let originUrl;
  try { originUrl = new URL(origin); } catch { return false; }
  if (originUrl.protocol !== 'http:' && originUrl.protocol !== 'https:') return false;
  let hostUrl;
  try { hostUrl = new URL(`${originUrl.protocol}//${req.headers.host}`); } catch { return false; }
  // Compare the page origin with the Host the browser actually requested.
  // A raw listener-address string misses localhost, 127.0.0.1, and [::1].
  return originUrl.host === hostUrl.host;
}
export function installDashboard(ctx, circle) {
  ctx.effect(()=>ctx.webServer.register({kind:'exact',path:'/session-circle/manage',handler:async(req,res)=>{
    const answer=(status,body)=>{res.writeHead(status,{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'});res.end(JSON.stringify(body));};
    const fail=(status,error)=>answer(status,{error});
    if(req.method!=='POST')return fail(405,'请使用 POST。');
    const admission=ctx.connection.admit(req);
    if(admission.peer?.principal.kind!=='owner')return fail(admission.rejection||403,'仅限已登录的 DSH 所有者。');
    if(!sameOrigin(req))return fail(403,'不接受跨站或无来源的操作。');
    if(!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type']||''))return fail(415,'请求必须为 JSON。');
    if(Number(req.headers['content-length'])>4096)return fail(413,'内容过长。');
    let args;
    try{const chunks=[];let bytes=0;for await(const chunk of req){const b=Buffer.from(chunk);if((bytes+=b.length)>4096)return fail(413,'内容过长。');chunks.push(b);}args=JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{return fail(400,'请求不是有效 JSON。');}
    if(!args||!['create','rename'].includes(args.action)||typeof args.name!=='string')return fail(400,'圈名或操作无效。');
    try{answer(200,args.action==='create'?circle.createRoom(args.name):circle.renameRoom(args.code,args.name));}catch(e){fail(e.status||500,e.status?e.message:'未能更新协作圈。');}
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
