window.__ModuleLoader__.load({
  id:'@local/dsh-session-circle',
  factory(require){
    const R=require('react'), h=R.createElement, ID='session-circle', NS='sessionCircle';
    const zh={
      nav:'交流群',title:'会话交流群',intro:'把几个会话连成群，按名字提问、派任务、收结果。',
      groups:'交流群',members:'成员',pending:'待答问题',refresh:'刷新',newRoom:'新建交流群',
      loading:'正在读取…',retry:'读取失败，请刷新重试',owner:'只有已登录的 DSH 所有者可以打开此看板。',
      emptyRooms:'还没有交流群。点右上角「新建交流群」开始。',emptyRoster:'还没有成员。添加一个会话即可开始交流。',
      view:'从左侧选择一个交流群',directory:'交流群列表',room:'交流群',circleName:'交流群名称',
      rename:'重命名',save:'保存名称',add:'添加成员',delete:'删除交流群',askDelete:'删除后成员关系和待答问题都会取消，无法恢复。',
      confirm:'确认删除',cancel:'取消',invite:'复制邀请码',code:'邀请码',alias:'群内名称',sessions:'选择会话',
      select:'请选择会话',unnamed:'未命名会话',noFree:'没有可添加的会话。已在其他群的会话需先退出。',
      idle:'空闲',running:'运行中',unknown:'未知',recent:'最近问答',emptyHistory:'还没有问答。',
      from:'来自',to:'问',saved:'交流群已更新。',deleted:'交流群已删除。',joined:'已加入交流群。',left:'已移出成员。',
      copied:'邀请码已复制。',copyFail:'请手动复制邀请码：',backendOld:'请完整重启 DSH 以加载新版交流群服务。',
      noCommand:'管理命令不可用；请重启 DSH 后再刷新页面。',leaveMember:'移出',openSession:'打开会话',renameMember:'重命名',saveMember:'保存',renamed:'名称已更新。',pencilHint:'重命名群内名称',askLeaveMember:'移出后，与该成员相关的待答问题将取消，无法恢复。',archived:'已归档',removed:'已移出成员。',
      hiddenMembers:'另有 %n 个成员已归档或不可用，暂时收不到消息。',
      pickCircle:'把它加入交流群',already:'这个会话已在交流群中。',missing:'这个会话已归档、已删除或不可用。',
      menuJoin:'加入交流群',menuTarget:'目标会话',choose:'选择交流群',roomHelp:'新建为空群，不会移动任何会话。',
      invalidAlias:'群内名称限 1–24 个字母、汉字、数字、下划线或短横线。',confirmRemove:'确认移出',stats:'概览',ownerNote:'管理操作不读取对话正文。'
    };
    const en={
      nav:'Groups',title:'Session groups',intro:'Connect sessions into groups: ask by name, assign work, collect results.',
      groups:'Groups',members:'Members',pending:'Open questions',refresh:'Refresh',newRoom:'New group',
      loading:'Loading…',retry:'Could not load. Refresh to retry',owner:'Only the signed-in DSH owner can open this dashboard.',
      emptyRooms:'No groups yet. Choose New group to start.',emptyRoster:'No members yet. Add a session to begin.',
      view:'Select a group on the left',directory:'Groups',room:'Group',circleName:'Group name',
      rename:'Rename',save:'Save name',add:'Add member',delete:'Delete group',askDelete:'Deleting cancels all memberships and open questions. This cannot be undone.',
      confirm:'Delete',cancel:'Cancel',invite:'Copy invite code',code:'Invite code',alias:'Name in group',sessions:'Session',
      select:'Choose a session',unnamed:'Untitled session',noFree:'No available sessions. A session in another group must leave first.',
      idle:'Idle',running:'Running',unknown:'Unknown',recent:'Recent questions',emptyHistory:'No questions yet.',
      from:'From',to:'To',saved:'Group updated.',deleted:'Group deleted.',joined:'Joined the group.',left:'Member removed.',
      copied:'Invite code copied.',copyFail:'Copy this code manually: ',backendOld:'Restart DSH to load the updated group service.',
      noCommand:'Command unavailable. Restart DSH and refresh.',leaveMember:'Remove',openSession:'Open session',renameMember:'Rename',saveMember:'Save',renamed:'Name updated.',pencilHint:'Rename in group',askLeaveMember:'Removing this member cancels their open questions. This cannot be undone.',archived:'Archived',removed:'Member removed.',
      hiddenMembers:'%n member(s) are archived or unavailable and cannot receive messages.',
      pickCircle:'Add it to a group',already:'This session is already in a group.',missing:'This session is archived, deleted, or unavailable.',
      menuJoin:'Join a group',menuTarget:'Session',choose:'Choose a group',roomHelp:'New groups start empty; no session is moved.',
      invalidAlias:'Use 1–24 letters, numbers, underscores or hyphens.',confirmRemove:'Confirm removal',stats:'Overview',ownerNote:'Management never reads chat contents.'
    };

    // Colour comes only from semantic theme tokens; each group keeps a stable accent
    // derived from its own code so the list stays recognisable between refreshes.
    const ACCENTS=[
      'var(--dsw-alias-brand-primary)',
      'var(--dsw-alias-state-success-primary)',
      'var(--dsw-alias-state-warn-primary)',
      'var(--dsw-alias-state-idle-primary)',
    ];
    const accentOf=code=>ACCENTS[[...String(code)].reduce((n,c)=>n+c.charCodeAt(0),0)%ACCENTS.length];

    const css=`
.dsc-board{height:100%;min-height:0;overflow:auto;color:var(--dsw-alias-label-primary);box-sizing:border-box;
  background:linear-gradient(180deg,color-mix(in oklab,var(--dsw-alias-brand-primary) 6%,var(--dsw-alias-bg-base)) 0,var(--dsw-alias-bg-base) 240px);
  background-color:var(--dsw-alias-bg-base)}
.dsc-inner{max-width:1120px;margin:auto;padding:clamp(16px,3vw,40px);display:grid;gap:20px}
.dsc-board h1,.dsc-board h2,.dsc-board h3,.dsc-board p{margin:0}
.dsc-board button{font:inherit;cursor:pointer;color:inherit;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-1);border-radius:8px;padding:7px 13px;transition:background .15s,border-color .15s,opacity .15s,transform .1s}
.dsc-board button:hover:not(:disabled){background:var(--dsw-alias-bg-layer-2);border-color:var(--dsw-alias-border-l2)}
.dsc-board button:active:not(:disabled){transform:translateY(1px)}
.dsc-board button:disabled{opacity:.45;cursor:default}
.dsc-board button:focus-visible,.dsc-board input:focus-visible,.dsc-board select:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}
.dsc-board input,.dsc-board select{font:inherit;color:inherit;background:var(--dsw-alias-bg-base);border:1px solid var(--dsw-alias-border-l2);border-radius:8px;padding:8px 10px;max-width:100%}
.dsc-board input:focus,.dsc-board select:focus{border-color:var(--dsw-alias-brand-primary)}
.dsc-primary{background:linear-gradient(180deg,var(--dsw-alias-brand-primary),color-mix(in oklab,var(--dsw-alias-brand-primary) 82%,#000))!important;
  border-color:var(--dsw-alias-brand-primary)!important;color:#fff!important;font-weight:600;
  box-shadow:0 2px 10px color-mix(in oklab,var(--dsw-alias-brand-primary) 35%,transparent)}
.dsc-danger{color:var(--dsw-alias-state-error-primary)!important;border-color:color-mix(in oklab,var(--dsw-alias-state-error-primary) 55%,var(--dsw-alias-border-l2))!important}
.dsc-danger:hover:not(:disabled){background:color-mix(in oklab,var(--dsw-alias-state-error-primary) 12%,transparent)!important}

.dsc-head{display:flex;align-items:flex-start;justify-content:space-between;gap:16px;flex-wrap:wrap;padding-bottom:18px;border-bottom:1px solid var(--dsw-alias-border-l1)}
.dsc-head h1{font-size:1.55em;letter-spacing:-.01em;display:flex;align-items:center;gap:10px}
.dsc-head h1::before{content:'';width:10px;height:26px;border-radius:6px;
  background:linear-gradient(180deg,var(--dsw-alias-brand-primary),color-mix(in oklab,var(--dsw-alias-brand-primary) 40%,transparent));
  box-shadow:0 0 18px color-mix(in oklab,var(--dsw-alias-brand-primary) 45%,transparent)}
.dsc-head p{margin-top:7px;color:var(--dsw-alias-label-secondary);line-height:1.55}
.dsc-tools{display:flex;gap:8px;align-items:center}

.dsc-stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:12px}
.dsc-stat{position:relative;padding:15px 16px 14px;border-radius:12px;overflow:hidden;
  background:var(--dsw-alias-bg-layer-1);border:1px solid var(--dsw-alias-border-l1);
  box-shadow:inset 0 1px 0 color-mix(in oklab,#fff 8%,transparent)}
.dsc-stat::before{content:'';position:absolute;inset:0 0 auto;height:3px;background:var(--dsc-accent,var(--dsw-alias-brand-primary))}
.dsc-stat::after{content:'';position:absolute;right:-24px;top:-24px;width:74px;height:74px;border-radius:50%;
  background:radial-gradient(circle,color-mix(in oklab,var(--dsc-accent,var(--dsw-alias-brand-primary)) 26%,transparent),transparent 70%)}
.dsc-stat strong{position:relative;font-size:1.7em;font-variant-numeric:tabular-nums;color:var(--dsc-accent,var(--dsw-alias-brand-primary))}
.dsc-stat span{position:relative;font-size:.85em;color:var(--dsw-alias-label-secondary)}

.dsc-split{display:grid;grid-template-columns:minmax(210px,.85fr) minmax(320px,2fr);gap:16px;align-items:start}
.dsc-card{border:1px solid var(--dsw-alias-border-l1);border-radius:14px;background:var(--dsw-alias-bg-layer-1);overflow:hidden;
  box-shadow:0 1px 2px color-mix(in oklab,#000 10%,transparent)}
.dsc-card-head{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:12px 16px;
  border-bottom:1px solid var(--dsw-alias-border-l1);
  background:linear-gradient(180deg,color-mix(in oklab,var(--dsw-alias-brand-primary) 7%,transparent),transparent)}
.dsc-card-head h2{font-size:.92em;font-weight:600;letter-spacing:.02em;text-transform:uppercase;color:var(--dsw-alias-label-secondary)}
.dsc-card-body{padding:14px 16px;display:grid;gap:12px}

.dsc-dir{list-style:none;padding:8px;margin:0;display:grid;gap:4px;max-height:min(52vh,520px);overflow:auto}
.dsc-dir button{width:100%;display:flex;align-items:center;justify-content:space-between;gap:10px;text-align:start;
  padding:10px 12px;border:1px solid transparent;background:transparent;position:relative;border-radius:9px}
.dsc-dir button::before{content:'';width:4px;height:26px;border-radius:4px;flex:none;background:var(--dsc-accent,var(--dsw-alias-border-l2));opacity:.85}
.dsc-dir button:hover{background:color-mix(in oklab,var(--dsc-accent,var(--dsw-alias-brand-primary)) 10%,transparent)}
.dsc-dir button[aria-pressed=true]{background:color-mix(in oklab,var(--dsc-accent,var(--dsw-alias-brand-primary)) 16%,transparent);
  border-color:color-mix(in oklab,var(--dsc-accent,var(--dsw-alias-brand-primary)) 45%,var(--dsw-alias-border-l1))}
.dsc-dir button[aria-pressed=true]::before{opacity:1;box-shadow:0 0 12px var(--dsc-accent,var(--dsw-alias-brand-primary))}
.dsc-dir-name{font-weight:600;overflow-wrap:anywhere;flex:1}
.dsc-count{font-size:.78em;color:var(--dsw-alias-label-secondary);border:1px solid var(--dsw-alias-border-l1);
  border-radius:999px;padding:1px 8px;white-space:nowrap;background:var(--dsw-alias-bg-base)}

.dsc-empty{padding:28px 16px;text-align:center;color:var(--dsw-alias-label-secondary);line-height:1.65}
.dsc-empty::before{content:'◍';display:block;font-size:1.6em;margin-bottom:8px;color:var(--dsw-alias-brand-primary);opacity:.5}
.dsc-room-title{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
.dsc-room-title h2{font-size:1.22em;overflow-wrap:anywhere;display:flex;align-items:center;gap:9px}
.dsc-room-title h2::before{content:'';width:9px;height:9px;border-radius:50%;background:var(--dsc-accent,var(--dsw-alias-brand-primary));
  box-shadow:0 0 10px var(--dsc-accent,var(--dsw-alias-brand-primary))}
.dsc-actions{display:flex;gap:8px;flex-wrap:wrap;align-items:center}

.dsc-roster{list-style:none;margin:0;padding:0;display:grid}
.dsc-member{display:grid;gap:10px;padding:12px 16px;border-top:1px solid var(--dsw-alias-border-l1);transition:background .15s}
.dsc-member:hover{background:color-mix(in oklab,var(--dsc-accent,var(--dsw-alias-brand-primary)) 5%,transparent)}
.dsc-member-main{display:flex;align-items:center;gap:12px;flex-wrap:wrap}
.dsc-avatar{width:36px;height:36px;border-radius:11px;display:grid;place-items:center;font-weight:700;flex:none;
  color:var(--dsc-accent,var(--dsw-alias-brand-primary));
  background:color-mix(in oklab,var(--dsc-accent,var(--dsw-alias-brand-primary)) 16%,var(--dsw-alias-bg-layer-2));
  border:1px solid color-mix(in oklab,var(--dsc-accent,var(--dsw-alias-brand-primary)) 38%,var(--dsw-alias-border-l1))}
.dsc-id{display:grid;gap:2px;min-width:0;flex:1}
.dsc-alias{display:flex;align-items:center;gap:6px;min-width:0}
.dsc-alias strong{overflow-wrap:anywhere}
.dsc-icon{display:inline-grid;place-items:center;padding:3px;border-radius:6px;border:1px solid transparent;background:transparent;color:var(--dsw-alias-label-secondary);opacity:.65}
.dsc-icon:hover:not(:disabled){opacity:1;background:var(--dsw-alias-bg-layer-2);border-color:var(--dsw-alias-border-l1);color:var(--dsw-alias-brand-primary)}
.dsc-id strong{font-size:.98em}
.dsc-id small{color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere}
.dsc-badge{display:inline-flex;align-items:center;gap:6px;font-size:.78em;padding:2px 9px;border-radius:999px;
  border:1px solid var(--dsw-alias-border-l1);color:var(--dsw-alias-label-secondary);white-space:nowrap;background:var(--dsw-alias-bg-base)}
.dsc-badge::before{content:'';width:7px;height:7px;border-radius:50%;background:var(--dsw-alias-state-idle-primary)}
.dsc-badge.busy{color:var(--dsw-alias-state-success-primary);border-color:color-mix(in oklab,var(--dsw-alias-state-success-primary) 45%,var(--dsw-alias-border-l1));
  background:color-mix(in oklab,var(--dsw-alias-state-success-primary) 12%,transparent)}
.dsc-badge.busy::before{background:var(--dsw-alias-state-success-primary);box-shadow:0 0 8px var(--dsw-alias-state-success-primary)}

.dsc-history{list-style:none;margin:0;padding:10px 12px;display:grid;gap:7px;
  background:color-mix(in oklab,var(--dsw-alias-brand-primary) 6%,var(--dsw-alias-bg-layer-2));
  border:1px solid color-mix(in oklab,var(--dsw-alias-brand-primary) 22%,var(--dsw-alias-border-l1));border-radius:10px}
.dsc-history li{display:flex;justify-content:space-between;gap:12px;font-size:.9em}
.dsc-history span:last-child{color:var(--dsw-alias-label-secondary);text-align:end}

.dsc-form{display:grid;gap:12px;padding:14px;border:1px solid color-mix(in oklab,var(--dsw-alias-brand-primary) 26%,var(--dsw-alias-border-l1));
  border-radius:12px;background:color-mix(in oklab,var(--dsw-alias-brand-primary) 7%,var(--dsw-alias-bg-layer-2))}
.dsc-form h3{font-size:.95em}
.dsc-field{display:grid;gap:6px;min-width:0}
.dsc-field span{font-size:.85em;color:var(--dsw-alias-label-secondary)}
.dsc-note{font-size:.85em;color:var(--dsw-alias-label-secondary);line-height:1.55}
.dsc-warn{color:var(--dsw-alias-state-warn-primary)}
.dsc-error{margin:0;color:var(--dsw-alias-state-error-primary);font-size:.9em}

.dsc-toast{position:fixed;left:50%;bottom:26px;transform:translateX(-50%);z-index:40;max-width:min(560px,90vw);
  padding:11px 18px;border-radius:999px;font-size:.9em;pointer-events:none;
  background:var(--dsw-alias-bg-overlay);border:1px solid var(--dsw-alias-border-l2);color:var(--dsw-alias-label-primary);
  box-shadow:0 12px 34px color-mix(in oklab,#000 30%,transparent);animation:dsc-rise .18s ease-out}
.dsc-toast.good{border-color:color-mix(in oklab,var(--dsw-alias-state-success-primary) 60%,var(--dsw-alias-border-l2));
  box-shadow:0 12px 34px color-mix(in oklab,var(--dsw-alias-state-success-primary) 22%,transparent)}
.dsc-toast.bad{border-color:var(--dsw-alias-state-error-primary);color:var(--dsw-alias-state-error-primary);
  box-shadow:0 12px 34px color-mix(in oklab,var(--dsw-alias-state-error-primary) 25%,transparent)}
@keyframes dsc-rise{from{opacity:0;transform:translateX(-50%) translateY(8px)}to{opacity:1;transform:translateX(-50%) translateY(0)}}
@media(prefers-reduced-motion:reduce){.dsc-toast{animation:none}.dsc-board button:active:not(:disabled){transform:none}}
@media(max-width:760px){.dsc-split{grid-template-columns:minmax(0,1fr)}}
`;

    function Icon({size=18}){
      return h('svg',{width:size,height:size,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:1.7,'aria-hidden':true},
        h('path',{d:'M7.5 8.5h9m-10 2.5 3.7 6.4M17.5 11l-3.7 6.4'}),
        ...[ [5,7],[19,7],[12,18] ].map(([cx,cy])=>h('circle',{key:cx,cx,cy,r:2.6})));
    }

    return {inject:['slots','locale','remote','remote.commands','sessions','layout','contextMenus','remoteAccess','workspaces','uiWorkspace'],apply(ctx){
      ctx.effect(()=>ctx.locale.register(NS,{en,zh}));
      const t=ctx.locale.bind(NS);

      // Only a click on the native menu captures a target. No mutation or session open here.
      let request=null, consumed=null;
      const listeners=new Set();
      const subscribe=fn=>{listeners.add(fn);return()=>listeners.delete(fn);};
      const current=()=>request;

      ctx.effect(()=>ctx.contextMenus.register({id:'session-circle.join',target:'session',order:410,
        observe:({sessionId})=>[ctx.workspaces.list,ctx.remoteAccess.source('session',sessionId,'commands/execute'),ctx.locale],
        resolve:async({sessionId,displayTitle},signal)=>{
          if(ctx.workspaces.list.getSnapshot().archivedSessionIds.includes(sessionId))return [];
          if(!ctx.remoteAccess.source('session',sessionId,'commands/execute').getSnapshot())return [];
          try{
            const r=await fetch(new URL('./session-circle/overview',document.baseURI),{method:'HEAD',credentials:'same-origin',cache:'no-store',signal});
            if(!r.ok||signal?.aborted)return [];
          }catch{return [];}
          return [{id:'join',label:t('menuJoin'),run:()=>{
            request={id:sessionId,title:displayTitle||'',serial:(request?.serial||0)+1};
            ctx.layout.selectPanel(ID);
            for(const fn of listeners)fn();
          }}];
        }}));

      function Page(props){
        const next=R.useSyncExternalStore(subscribe,current,current);
        return h(Board,{...props,key:next?.serial||0,target:next});
      }

      function Board({useSessions,useWorkspaces,target}){
        const catalog=useSessions(s=>s.byId);
        const archived=useWorkspaces(s=>s.archivedSessionIds);
        const [guided,G]=R.useState(Boolean(target && target!==consumed));
        const [data,setData]=R.useState(null);
        const [error,E]=R.useState('');
        const [tick,refresh]=R.useReducer(x=>x+1,0);
        const [selected,S]=R.useState(target!==consumed?target?.id||'':'');
        const [alias,A]=R.useState('');
        const [code,C]=R.useState('');
        const [busy,B]=R.useState(false);
        const [toast,T]=R.useState(null);
        const [roomId,setRoom]=R.useState('');
        const [mode,setMode]=R.useState('');
        const [draft,D]=R.useState('');
        const [memberDraft,MD]=R.useState('');
        const lock=R.useRef(false), alive=R.useRef(false), toastSeq=R.useRef(0);
        const say=R.useCallback((text,kind='good')=>{if(alive.current)T({text,kind,id:++toastSeq.current});},[]);
        R.useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
        R.useEffect(()=>{if(!toast)return;const id=setTimeout(()=>{if(alive.current)T(null);},3800);return()=>clearTimeout(id);},[toast]);

        R.useEffect(()=>{
          let dead=false,timer;
          const ac=new AbortController();
          async function read(){
            try{
              const r=await fetch(new URL('./session-circle/overview',document.baseURI),{credentials:'same-origin',cache:'no-store',signal:ac.signal});
              if(!r.ok)throw Error((r.status===401||r.status===403)?t('owner'):`${t('retry')} (${r.status})`);
              const next=await r.json();
              if(!Array.isArray(next.rooms))throw Error(t('backendOld'));
              if(!Array.isArray(next.sessions))throw Error(t('retry'));
              if(!dead){setData(next);E('');}
            }catch(e){if(!dead){E(e.message);setData(null);}}
            finally{if(!dead)timer=setTimeout(read,4000);}
          }
          read();
          return()=>{dead=true;clearTimeout(timer);ac.abort();};
        },[tick]);

        const byId=new Map((data?.sessions||[]).map(s=>[s.id,s]));
        for(const s of Object.values(catalog)){
          if(s.origin==='subagent'||(s.blank&&!s.retainedBy?.mainView&&!byId.has(s.id)&&s.id!==selected))continue;
          if(!byId.has(s.id))byId.set(s.id,{id:s.id,title:s.title||'',status:'cold',name:null,code:null,history:[]});
        }
        for(const id of archived)byId.delete(id);

        const rooms=data?.rooms||[];
        // Persisted memberships outlive live agent instances. Never offer a cold member as free.
        for(const group of rooms)for(const m of group.members){
          const entry=byId.get(m.id);
          if(entry)byId.set(m.id,{...entry,code:group.code,name:m.name});
        }
        const list=[...byId.values()], me=byId.get(selected);
        // A right-clicked session that already belongs somewhere opens that group instead
        // of showing an empty picker, with a floating note explaining why.
        const groupedCode=guided&&data?(byId.get(target?.id||selected)?.code||''):'';

        const room=rooms.find(r=>r.code===(roomId||groupedCode))||(!(roomId||groupedCode)?rooms[0]:null);
        // Host membership is authoritative: it also carries archived sessions that no
        // longer appear in the workspace catalog, and those must remain removable.
        const roster=room
          ? room.members.map(m=>{
              const live=byId.get(m.id);
              return {id:m.id,name:m.name,archived:m.archived===true,status:live?.status,title:live?.title||'',history:live?.history||[]};
            })
          : [];
        const members=roster.filter(x=>!x.archived);
        const free=list.filter(x=>!x.code);
        const naming=mode==='new'||mode==='rename';

        function resetForms(){setMode('');D('');A('');C('');}
        function pickRoom(id){setRoom(id);resetForms();S('');}
        function stopGuided(){if(target)consumed=target;G(false);S('');C('');A('');}

        async function post(body){
          const r=await fetch(new URL('./session-circle/manage',document.baseURI),{
            method:'POST',credentials:'same-origin',cache:'no-store',
            headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
          const v=await r.json().catch(()=>({}));
          if(!r.ok||v.error)throw Error(v.error||t('retry'));
          return v;
        }

        async function manage(e){
          e.preventDefault();
          if(lock.current)return;
          const name=draft.normalize('NFC').trim();
          if(!name||[...name].length>40)return;
          if(mode==='rename'&&!room)return;
          lock.current=true;B(true);
          try{
            const v=mode==='rename'
              ? await post({action:'rename',code:room.code,name})
              : await post({action:'create',name});
            if(!alive.current)return;
            setRoom(v.code);
            resetForms();
            if(guided)C(v.code); else S('');
            say(t('saved'));
            refresh();
          }catch(err){say(err.message,'bad');}
          finally{lock.current=false;if(alive.current)B(false);}
        }

        async function renameMember(member){
          if(!room||lock.current)return;
          const name=memberDraft.normalize('NFC').trim();
          if(!/^[\p{L}\p{N}_-]{1,24}$/u.test(name)){say(t('invalidAlias'),'bad');return;}
          lock.current=true;B(true);
          try{
            await post({action:'rename-member',code:room.code,member:member.id,name});
            if(!alive.current)return;
            setMode('');S('');
            say(t('renamed'));
            refresh();
          }catch(err){say(err.message,'bad');}
          finally{lock.current=false;if(alive.current)B(false);}
        }

        async function removeMember(member){
          if(!room||lock.current)return;
          lock.current=true;B(true);
          try{
            await post({action:'remove',code:room.code,member:member.id});
            if(!alive.current)return;
            setMode('');S('');
            say(t('removed'));
            refresh();
          }catch(err){say(err.message,'bad');}
          finally{lock.current=false;if(alive.current)B(false);}
        }

        async function removeRoom(){
          if(!room||lock.current)return;
          const code0=room.code;
          lock.current=true;B(true);
          try{
            await post({action:'delete',code:code0});
            if(!alive.current)return;
            if(roomId===code0||!roomId)setRoom('');
            setMode('');D('');
            say(t('deleted'));
            refresh();
          }catch(err){say(err.message,'bad');}
          finally{lock.current=false;if(alive.current)B(false);}
        }

        const pretty=x=>`${x.title||t('unnamed')} · ${x.id.slice(-8)}`;

        R.useEffect(()=>{
          if(!groupedCode)return;
          setRoom(groupedCode);
          if(target)consumed=target;
          G(false);
          say(t('already'));
        },[groupedCode]);

        function openSession(id){
          try{ctx.uiWorkspace.openSession(id);}
          catch(err){say(err.message||t('missing'),'bad');}
        }

        async function command(line){
          if(!me||lock.current)return;
          lock.current=true;B(true);
          try{
            const id=me.id;
            if(ctx.workspaces.list.getSnapshot().archivedSessionIds.includes(id))throw Error(t('missing'));
            const r=await ctx.sessions.using(id,{source:'controllerOperation'},async ref=>{
              const s=ref.binding.session.getSnapshot();
              if(s.openState!=='open')throw Error(s.openError?.message||t('missing'));
              if(ctx.workspaces.list.getSnapshot().archivedSessionIds.includes(id))throw Error(t('missing'));
              return ctx.remote.commands.execute(id,`/circle ${line}`,[]);
            });
            if(!r.ok)throw Error(r.error.message);
            if(!r.value)throw Error(t('noCommand'));
            if(r.value.result.kind==='error')throw Error(r.value.result.text);
            if(!alive.current)return;
            if(line.startsWith('join '))setRoom(line.split(' ')[1]);
            resetForms();
            if(target)consumed=target;
            G(false);
            S('');
            say(t('joined'));
          }catch(err){say(err.message,'bad');}
          finally{lock.current=false;if(alive.current){B(false);refresh();}}
        }

        async function copyCode(){
          if(!room)return;
          try{await navigator.clipboard.writeText(room.code);say(t('copied'));}
          catch{say(t('copyFail')+room.code,'bad');}
        }

        const valid=/^[\p{L}\p{N}_-]{1,24}$/u.test(alias.normalize('NFC'));
        const field=(label,control)=>h('label',{className:'dsc-field'},h('span',null,t(label)),control);
        const cardHead=(label,...extra)=>h('div',{className:'dsc-card-head'},h('h2',null,t(label)),...extra);
        const stat=(label,value,accent)=>h('div',{className:'dsc-stat',style:accent?{'--dsc-accent':accent}:undefined},h('strong',null,String(value)),h('span',null,t(label)));
        const aliasInput=()=>h('input',{'aria-label':t('alias'),value:alias,maxLength:48,disabled:busy,onChange:e=>A(e.target.value)});
        const act=(...children)=>h('div',{className:'dsc-actions'},...children);

        function renderHead(){
          return h('header',{className:'dsc-head'},
            h('div',null,h('h1',null,t('title')),h('p',null,t('intro'))),
            act(
              h('button',{type:'button',onClick:refresh,disabled:busy},t('refresh')),
              h('button',{type:'button',className:'dsc-primary',disabled:busy||!data,onClick:()=>{D('');setMode('new');}},t('newRoom'))));
        }

        function renderStats(){
          if(!data)return null;
          return h('div',{className:'dsc-stats'},
            stat('groups',rooms.length,ACCENTS[0]),
            stat('members',rooms.reduce((n,r)=>n+r.memberCount,0),ACCENTS[1]),
            stat('pending',data.pending,ACCENTS[2]));
        }

        function renderRoomForm(){
          if(!data||!naming||(mode==='rename'&&!room))return null;
          const label=mode==='new'?'newRoom':'rename';
          const submit=h('button',{type:'submit',className:'dsc-primary',disabled:busy||!draft.trim()||[...draft.trim()].length>40},t(label));
          return h('form',{className:'dsc-form',onSubmit:manage},
            h('h3',null,t(label)),
            field('circleName',h('input',{autoFocus:true,value:draft,'aria-label':t('circleName'),maxLength:40,disabled:busy,onChange:e=>D(e.target.value)})),
            mode==='new'&&h('p',{className:'dsc-note'},t('roomHelp')),
            act(submit,h('button',{type:'button',disabled:busy,onClick:resetForms},t('cancel'))));
        }

        function renderGuided(){
          if(!data||!guided)return null;
          const target_=me?pretty(me):(target?.title||target?.id||'');
          let body;
          if(!me)body=h('p',{className:'dsc-warn'},t('missing'));
          else if(me.code)body=h('p',{className:'dsc-note'},t('already'));
          else if(!rooms.length)body=h('p',{className:'dsc-note'},t('emptyRooms'));
          else body=field('choose',h('select',{'aria-label':t('choose'),autoFocus:true,value:rooms.some(r=>r.code===code)?code:'',disabled:busy,onChange:e=>C(e.target.value)},
            h('option',{value:''},t('choose')),
            ...rooms.map(r=>h('option',{key:r.code,value:r.code},r.name))));
          const joinable=me&&!me.code&&rooms.length>0;
          return h('section',{className:'dsc-card'},
            cardHead('pickCircle'),
            h('div',{className:'dsc-card-body'},
              h('p',{className:'dsc-note'},t('menuTarget'),' ',h('strong',null,target_)),
              body,
              joinable&&field('alias',aliasInput()),
              act(
                joinable&&h('button',{type:'button',className:'dsc-primary',disabled:busy||!valid||!rooms.some(r=>r.code===code),onClick:()=>command(`join ${code} ${alias}`)},t('menuJoin')),
                h('button',{type:'button',disabled:busy,onClick:stopGuided},t('cancel')))));
        }

        function renderDirectory(){
          const items=rooms.map(r=>h('li',{key:r.code},
            h('button',{type:'button','aria-pressed':r.code===room?.code,disabled:busy,style:{'--dsc-accent':accentOf(r.code)},onClick:()=>pickRoom(r.code)},
              h('span',{className:'dsc-dir-name'},r.name),
              h('span',{className:'dsc-count'},`${r.memberCount} ${t('members')}`))));
          return h('section',{className:'dsc-card'},
            cardHead('directory'),
            rooms.length
              ? h('ul',{className:'dsc-dir'},...items)
              : h('p',{className:'dsc-empty'},t('emptyRooms')));
        }

        function renderHistory(x){
          if(!x.history.length)return h('ul',{className:'dsc-history'},h('li',{key:'none'},h('span',null,t('emptyHistory'))));
          return h('ul',{className:'dsc-history'},
            ...x.history.map(r=>h('li',{key:r.ticket},
              h('span',null,`${t(r.direction==='来自'?'from':'to')} ${r.peer} · #${r.ticket.slice(0,8)}`),
              h('span',null,r.state))));
        }

        function renderMember(x){
          const inspecting=mode==='member'&&selected===x.id;
          const removing=mode==='remove'&&selected===x.id;
          return h('li',{key:x.id,className:'dsc-member'},
            h('div',{className:'dsc-member-main'},
              h('span',{className:'dsc-avatar','aria-hidden':true,style:{'--dsc-accent':accentOf(room.code)}},(x.name||'?').slice(0,1)),
              h('div',{className:'dsc-id'},
                h('span',{className:'dsc-alias'},
                  h('strong',null,x.name),
                  h('button',{type:'button',className:'dsc-icon',title:t('pencilHint'),'aria-label':`${t('pencilHint')} ${x.name}`,disabled:busy,
                    onClick:()=>{setRoom(room.code);S(x.id);MD(x.name);setMode(mode==='rename-member'&&selected===x.id?'':'rename-member');}},
                    h('svg',{width:13,height:13,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:2,'aria-hidden':true},
                      h('path',{d:'M4 20h4l10-10-4-4L4 16v4z'}),
                      h('path',{d:'M14 6l4 4'})))),
                h('small',null,pretty(x))),
              x.archived
                ? h('span',{className:'dsc-badge'},t('archived'))
                : h('span',{className:'dsc-badge '+(x.status==='running'?'busy':'')},t(['running','idle'].includes(x.status)?x.status:'unknown')),
              act(
                !x.archived&&h('button',{type:'button',disabled:busy,onClick:()=>openSession(x.id)},t('openSession')),
                !x.archived&&h('button',{type:'button','aria-expanded':inspecting,disabled:busy,onClick:()=>{S(x.id);setMode(inspecting?'':'member');}},t('recent')),
                h('button',{type:'button',disabled:busy,onClick:()=>{setRoom(room.code);S(x.id);setMode('remove');}},t('leaveMember')))),
            mode==='rename-member'&&selected===x.id&&h('div',{className:'dsc-form'},
              h('p',{className:'dsc-note'},`${x.name} →`),
              h('input',{autoFocus:true,value:memberDraft,maxLength:24,'aria-label':t('renameMember'),disabled:busy,onChange:e=>MD(e.target.value)}),
              act(
                h('button',{type:'button',className:'dsc-primary',disabled:busy||!memberDraft.trim(),onClick:()=>renameMember(x)},t('saveMember')),
                h('button',{type:'button',disabled:busy,onClick:()=>setMode('')},t('cancel')))),
            inspecting&&renderHistory(x),
            removing&&h('div',{className:'dsc-form'},
              h('p',{className:'dsc-warn'},`${x.name}：${t('askLeaveMember')}`),
              act(
                h('button',{type:'button',className:'dsc-danger',disabled:busy,onClick:()=>removeMember(x)},t('confirmRemove')),
                h('button',{type:'button',disabled:busy,onClick:()=>setMode('')},t('cancel')))));
        }

        function renderRoster(){
          if(!roster.length)return h('p',{className:'dsc-empty'},t('emptyRoster'));
          return h('ul',{className:'dsc-roster','aria-label':t('room')},...roster.map(renderMember));
        }

        function renderDeleteForm(){
          if(mode!=='delete')return null;
          return h('div',{className:'dsc-form'},
            h('p',{className:'dsc-warn'},t('askDelete')),
            act(
              h('button',{type:'button',className:'dsc-danger',disabled:busy,onClick:removeRoom},t('confirm')),
              h('button',{type:'button',disabled:busy,onClick:()=>setMode('')},t('cancel'))));
        }

        function renderAddForm(){
          if(mode!=='add')return null;
          const picker=free.length
            ? field('sessions',h('select',{'aria-label':t('sessions'),value:me&&!me.code?selected:'',disabled:busy,onChange:e=>{S(e.target.value);A('');}},
                h('option',{value:''},t('select')),
                ...free.map(x=>h('option',{value:x.id,key:x.id},pretty(x)))))
            : h('p',{className:'dsc-note'},t('noFree'));
          return h('div',{className:'dsc-form'},
            h('h3',null,t('add')),
            picker,
            field('alias',aliasInput()),
            act(
              h('button',{type:'button',className:'dsc-primary',disabled:busy||!me||!!me.code||!valid,onClick:()=>command(`join ${room.code} ${alias}`)},t('menuJoin')),
              h('button',{type:'button',disabled:busy,onClick:resetForms},t('cancel'))));
        }

        function renderRoomCard(){
          if(!data)return null;
          if(!room)return h('section',{className:'dsc-card'},h('p',{className:'dsc-empty'},t('view')));
          return h('section',{className:'dsc-card','aria-label':t('room')},
            cardHead('room',act(
              h('button',{type:'button',disabled:busy,onClick:()=>{setRoom(room.code);D(room.name);setMode('rename');}},t('rename')),
              h('button',{type:'button',disabled:busy,onClick:copyCode},t('invite')),
              h('button',{type:'button',className:'dsc-danger',disabled:busy,onClick:()=>{setRoom(room.code);setMode(mode==='delete'?'':'delete');}},t('delete')))),
            h('div',{className:'dsc-card-body'},
              h('div',{className:'dsc-room-title'},
                h('h2',{style:{'--dsc-accent':accentOf(room.code)}},room.name),
                act(h('button',{type:'button',disabled:busy,onClick:()=>{setRoom(room.code);setMode('add');S('');A('');}},t('add')))),
              renderDeleteForm(),
              renderAddForm(),
              renderRoster()));
        }

        function renderDashboard(){
          if(!data)return null;
          return h('div',{className:'dsc-split'},renderDirectory(),renderRoomCard());
        }

        return h('div',{className:'dsc-board'},
          h('style',null,css),
          h('div',{className:'dsc-inner'},
            renderHead(),
            error&&h('p',{className:'dsc-error',role:'alert'},error),
            !data&&!error&&h('p',{className:'dsc-note'},t('loading')),
            renderStats(),
            renderRoomForm(),
            guided&&!groupedCode&&renderGuided(),
            (!guided||groupedCode)&&renderDashboard(),
            data&&h('p',{className:'dsc-note'},t('ownerNote'))),
          toast&&h('div',{className:'dsc-toast '+(toast.kind==='bad'?'bad':'good'),role:'status',key:toast.id},toast.text));
      }

      ctx.slots.inject('main',()=>ctx.slots.register({name:'main',key:ID,locale:NS},Page));
      ctx.slots.inject('sidebar.panellist',()=>ctx.slots.register({name:'sidebar.panellist',id:ID,order:9,locale:NS,label:()=>t('nav')},Icon));
    }};
  }
});
