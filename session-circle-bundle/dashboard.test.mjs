import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import {installDashboard} from './dashboard.js';
import {Circle} from './circle.js';
function fixture(){let route;const peers=new Map();for(const id of ['a','b','c','child'])peers.set(id,{id,session:{header:{origin:id==='child'?'subagent':undefined}},status:'idle',followup:()=>{},inbox:{remove:()=>{}}});const circle=new Circle({lookup:id=>peers.get(id)});const ctx={effect:f=>f(),connection:{admit:({headers})=>headers.has('cookie')?{peer:{principal:{kind:'owner'}}}:{rejection:401}},webServer:{register:r=>{if(r.path==='/session-circle/overview')route=r;return()=>{};}},sessionTitle:{get:()=>({title:'A title'})},agents:{list:()=>[...peers.values()]}};installDashboard(ctx,circle);return {circle,call:(auth,p)=>route.resource(new Request('http://x'+route.path,{headers:auth?{cookie:'fixture'}:{}}),p)};}
test('dashboard refuses anonymous and shared readers, including forwarded shared reads',async()=>{const f=fixture();assert.equal((await f.call(false)).status,401);const r=await f.call(true,{principal:{kind:'guest'}});assert.equal(r.status,403);assert.equal(await r.text(),'');});
test('board reflects all rooms, member details and question status, never question text or subagents',async()=>{const f=fixture(),c=f.circle;c.command('a','create A');c.command('b',`join ${c.member('a').code} B`);c.command('c','create C');c.ask('a','B','private-sample-question');const r=await f.call(true);assert.equal(r.headers.get('cache-control'),'no-store');let d=await r.json();assert.equal(d.roomCount,2);assert.equal(d.pending,1);assert.equal(d.sessions.length,3);assert.equal(d.sessions[0].history[0].peer,'B');assert.ok(!JSON.stringify(d).includes('private-sample-question'));assert.throws(()=>c.command('b','leave-if bad'));c.command('b',`leave-if ${c.member('a').code}`);d=await(await f.call(true)).json();assert.equal(d.sessions[1].name,null);assert.equal(d.pending,0);});
test('global sidebar entry and main view register under the same unique panel id',async()=>{const regs=[];let bundle;vm.runInNewContext(await readFile(new URL('./client.js',import.meta.url),'utf8'),{window:{__ModuleLoader__:{load:b=>{bundle=b;}}}});const client=bundle.factory(k=>{assert.equal(k,'react');return {createElement:()=>null};});client.apply({contextMenus:{register:()=>()=>{}},locale:{register:()=>()=>{},bind:()=>k=>k==='nav'?'交流群':k},effect:fn=>fn(),slots:{inject:(_,fn)=>fn(),register:(def,component)=>{regs.push(def);assert.equal(typeof component,'function');return()=>{};}}});assert.equal(bundle.id,'@local/dsh-session-circle');const icon=regs.find(d=>d.name==='sidebar.panellist');assert.equal(icon.label(),'交流群');assert.equal(regs.find(d=>d.name==='main').key,icon.id);});

test('workspace row selects the captured cold session; changing circle and confirming sends one targeted command',async()=>{
  const src=await readFile(new URL('./client.js',import.meta.url),'utf8');let bundle,menu,page,nav,state=[],cursor=0;const calls=[],retains=[];
  const data={sessions:[{id:'a',title:'Active',name:'开发',code:'111111111111111111',history:[]},{id:'b',title:'Other',name:'测试',code:'222222222222222222',history:[]}],rooms:[{code:'111111111111111111',name:'研发',memberCount:1,members:[{id:'a',name:'开发',archived:false}]},{code:'222222222222222222',name:'发布',memberCount:1,members:[{id:'b',name:'测试',archived:false}]}],roomCount:2,pending:0};
  const React={createElement:(type,props,...children)=>({type,props:props||{},children}),useSyncExternalStore:(_,get)=>get(),useCallback:fn=>fn,useState:init=>{const i=cursor++;if(!(i in state))state[i]=init;return [state[i],x=>{state[i]=x;}];},useEffect(){},useReducer:()=>[0,()=>{}],useRef:x=>({current:x})};
  let authorized=true;const writes=[];vm.runInNewContext(src,{URL,document:{baseURI:'http://fixture/'},fetch:async(_url,opts)=>{if(opts.method==='POST'){writes.push(JSON.parse(opts.body));return {ok:true,json:async()=>({code:'333333333333333333',name:'第三圈'})};}assert.equal(opts.method,'HEAD');return {ok:authorized};},window:{__ModuleLoader__:{load:b=>bundle=b}}});const opened=[];const ctx={uiWorkspace:{openSession:id=>opened.push(id)},contextMenus:{register:m=>{menu=m;return()=>{};}},workspaces:{list:{getSnapshot:()=>({archivedSessionIds:['arch']})}},remoteAccess:{source:(_,id)=>({getSnapshot:()=>id!=='denied'})},locale:{register:()=>()=>{},bind:()=>k=>k},layout:{selectPanel:id=>nav=id},effect:f=>f(),slots:{inject:(_,f)=>f(),register:(d,c)=>{if(d.name==='main')page=c;return()=>{};}},sessions:{using:async(id,_,f)=>{retains.push(id);return f({binding:{session:{getSnapshot:()=>({openState:'open'})}}});}},remote:{commands:{execute:async(...v)=>{calls.push(v);return {ok:true,value:{result:{kind:'success'}}};}}}};
  bundle.factory(()=>React).apply(ctx);assert.equal(menu.target,'session');assert.equal((await menu.resolve({sessionId:'arch'})).length,0);assert.equal((await menu.resolve({sessionId:'denied'})).length,0);authorized=false;assert.equal((await menu.resolve({sessionId:'cold'})).length,0);authorized=true;(await menu.resolve({sessionId:'cold',displayTitle:'历史会话'}))[0].run();assert.equal(nav,'session-circle');assert.equal(retains.length,0);
  const catalog=Object.fromEntries(['a','b','cold','sub','arch'].map(id=>[id,{id,title:id,origin:id==='sub'?'subagent':undefined}]));const props={useSessions:fn=>fn({byId:catalog}),useWorkspaces:fn=>fn({archivedSessionIds:['arch']})};
  function render(){cursor=0;const entry=page(props);assert.equal(entry.props.target.id,'cold');const tree=entry.type(entry.props);function flatten(n){return !n||typeof n!=='object'?[]:[n,...n.children.flatMap(flatten)];}return flatten(tree);}
  render();state[1]=data;let nodes=render();assert.ok(nodes.some(x=>x.type==='strong'&&String(x.children[0]).includes('cold')));const picker=nodes.find(x=>x.props['aria-label']==='choose');assert.ok(picker.children.some(x=>x.children[0]==='发布'));assert.equal(calls.length,0);
  nodes.find(x=>x.type==='select'&&x.props.autoFocus).props.onChange({target:{value:'222222222222222222'}});nodes.find(x=>x.type==='input').props.onChange({target:{value:'评审'}});nodes=render();const join=nodes.find(x=>x.type==='button'&&x.children[0]==='menuJoin');assert.equal(join.props.disabled,false);await join.props.onClick();assert.deepEqual(retains,['cold']);assert.equal(calls[0][0],'cold');assert.equal(calls[0][1],'/circle join 222222222222222222 评审');assert.equal(calls.length,1);
  // Open the ordinary dashboard, select another room, then create a third without a session.
  state=[];const sessionPage=page;page=(props)=>{const e=sessionPage(props);return {...e,props:{...e.props,target:null}};};
  function ordinary(){cursor=0;const e=page(props);const tree=e.type(e.props);const flatten=n=>!n||typeof n!=='object'?[]:[n,...n.children.flatMap(flatten)];return flatten(tree);}
  ordinary();state[1]=data;nodes=ordinary();const text=n=>typeof n==='string'?n:!n||typeof n!=='object'?'':n.children.map(text).join(' ');
  const directory=nodes.find(x=>x.props.className==='dsc-dir');assert.match(text(directory),/研发/);assert.doesNotMatch(text(directory),/开发|测试/);
  const rosters=nodes.filter(x=>x.props.className==='dsc-roster');assert.equal(rosters.length,1);assert.match(text(rosters[0]),/开发/);
  nodes.find(n=>n.type==='button'&&text(n).includes('发布')).props.onClick();nodes=ordinary();assert.match(text(nodes.find(x=>x.props.className==='dsc-roster')),/测试/);
  const create=nodes.find(n=>n.type==='button'&&text(n)==='newRoom');assert.equal(create.props.disabled,false);create.props.onClick();nodes=ordinary();nodes.find(n=>n.props['aria-label']==='circleName').props.onChange({target:{value:'第三圈'}});await ordinary().find(n=>n.type==='form').props.onSubmit({preventDefault(){}});assert.deepEqual(writes,[{action:'create',name:'第三圈'}]);assert.equal(calls.length,1);
});

test('a session already in a group opens that group; members can open their session',async()=>{
  const src=await readFile(new URL('./client.js',import.meta.url),'utf8');
  let bundle,page,state=[],cursor=0;const opened=[];
  const React={createElement:(t,p,...c)=>({type:t,props:p||{},children:c}),useSyncExternalStore:(_,g)=>g(),
    useCallback:fn=>fn,useState:init=>{const i=cursor++;if(!(i in state))state[i]=init;return [state[i],x=>{state[i]=x;}];},
    useEffect(){},useReducer:()=>[0,()=>{}],useRef:x=>({current:x})};
  vm.runInNewContext(src,{URL,document:{baseURI:'http://fixture/'},fetch:async()=>({ok:false}),window:{__ModuleLoader__:{load:b=>bundle=b}}});
  const ctx={uiWorkspace:{openSession:id=>opened.push(id)},contextMenus:{register:()=>()=>{}},
    workspaces:{list:{getSnapshot:()=>({archivedSessionIds:[]})}},remoteAccess:{source:()=>({getSnapshot:()=>true})},
    locale:{register:()=>()=>{},bind:()=>k=>k},layout:{selectPanel:()=>{}},effect:f=>f(),
    slots:{inject:(_,f)=>f(),register:(d,c)=>{if(d.name==='main')page=c;return()=>{};}},
    sessions:{using:async()=>{}},remote:{commands:{execute:async()=>({ok:false})}}};
  bundle.factory(()=>React).apply(ctx);
  const data={sessions:[{id:'mine',title:'我的会话',name:'阿明',code:'111111111111111111',history:[]},
    {id:'peer',title:'另一位',name:'小北',code:'111111111111111111',history:[]}],
    rooms:[{code:'111111111111111111',name:'研发',memberCount:2,members:[{id:'mine',name:'阿明',archived:false},{id:'peer',name:'小北',archived:false}]}],pending:0};
  const catalog={mine:{id:'mine',title:'我的会话'},peer:{id:'peer',title:'另一位'}};
  const props={useSessions:fn=>fn({byId:catalog}),useWorkspaces:fn=>fn({archivedSessionIds:[]})};
  function flatten(n){return !n||typeof n!=='object'?[]:[n,...n.children.flatMap(flatten)];}
  // Right-clicked session already belongs to 研发: the dashboard opens it instead of a picker.
  cursor=0;state=[];const entry=page({...props,target:{id:'mine',title:'我的会话',serial:1}});
  cursor=0;const tree=entry.type(entry.props);state[1]=data;
  cursor=0;const nodes=flatten(entry.type(entry.props));
  const text=n=>typeof n==='string'?n:!n||typeof n!=='object'?'':n.children.map(text).join(' ');
  assert.equal(nodes.some(n=>n.props.className==='dsc-card'&&n.props['aria-label']==='room'),true);
  assert.match(text(nodes.find(n=>n.props.className==='dsc-dir')),/研发/);
  // Open-session action is offered for live members and reaches the workspace service.
  const open=nodes.find(n=>n.type==='button'&&text(n)==='openSession');
  assert.ok(open,'expected an open-session button');
  open.props.onClick();
  assert.deepEqual(opened,['mine']);
  assert.equal(nodes.filter(n=>n.type==='button'&&text(n)==='openSession').length,2);
  // Each member alias carries a small pencil button for renaming.
  const pencils=nodes.filter(n=>n.type==='button'&&String(n.props['aria-label']||'').startsWith('pencilHint'));
  assert.equal(pencils.length,2);
  const again=()=>{cursor=0;return flatten(entry.type(entry.props));};
  // 冷会话只在工作区目录和群成员表中出现，不能再次作为自由成员添加。
  data.sessions=data.sessions.filter(x=>x.id!=='mine');
  again().find(n=>n.type==='button'&&text(n)==='add').props.onClick();
  assert.equal(again().some(n=>n.type==='option'&&n.props.value==='mine'),false);
  // 没有显式选圈时对首群点删除。第二个窗口删掉首群，确认不能滑到下一群。
  state=[];again();state[1]=data;
  again().find(n=>n.type==='button'&&text(n)==='delete').props.onClick();
  assert.ok(again().some(n=>n.type==='button'&&text(n)==='confirm'));
  state[1]={...data,rooms:[{name:'另一个群',code:'222222222222222222',members:[],memberCount:0}]};
  assert.ok(!again().some(n=>n.type==='button'&&text(n)==='confirm'));

});
