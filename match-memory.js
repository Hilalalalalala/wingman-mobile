'use strict';
// One append-only journal per match. Map markers expire independently of facts.
const matchMemory=(()=>{
  const facilities=typeof module!=='undefined'?require('./facilities.js'):facilityReports;
  const population=typeof module!=='undefined'?require('./battle-intel.js'):battleIntel;
  const clone=value=>JSON.parse(JSON.stringify(value));
  const validId=id=>typeof id==='string'&&/^[a-zA-Z0-9_-]{8,80}$/.test(id);
  const unique=()=>typeof crypto!=='undefined'&&crypto.randomUUID?crypto.randomUUID():require('node:crypto').randomUUID();
  const names='零一二三四五六七八九';
  const count='([0-9]{1,3}|[零一二两三四五六七八九十]{1,3})';
  function numeral(raw){const s=raw.replace(/两/g,'二');if(/^\d+$/.test(s))return +s;if(s.includes('十')){const [a,b]=s.split('十');return (a?names.indexOf(a):1)*10+(b?names.indexOf(b):0)}return names.indexOf(s)}
  const empty=()=>({spawn:null,team:null,looted:[],cleared:[],equipment:{smoke:null,sniper:null,ammo:null,employee2Card:null,employee1Card:null,presidentKeycard:null,westCard:null,eastBridgeCard:null},
    inventory:[],roles:{},aliases:{},completed:[],lastAdvice:null,corrections:[],mapFacts:{},factSources:{},
    difficulty:null,timeLeftSec:null,facilities:{},traversableRoutes:{},safeStatus:{},switches:{},exits:{},preserveBackpack:null,smokeObservedAt:null,goal:'balanced',intel:null,squadReports:[]});
  const fields=new Set(['equipment','roles','aliases','doors','traversableRoutes','safeStatus','switches','exits']);
  const scalars=new Set(['spawn','team','difficulty','timeLeftSec','preserveBackpack','smokeObservedAt','goal','intel']);
  const direct=new Set(['shot','steps','seen','danger','ping','move']);
  function create(map,{id=unique(),startedAt=Date.now(),events=[],onAppend=()=>{},now=Date.now}={}){
    if(!validId(id))throw Error('无效局 ID');
    const journal=[],state=empty();let version=0,ended=false;
    // A route constraint is a projection of a fresh named report, not a location guess.
    Object.defineProperty(state,'doors',{enumerable:true,get:()=>facilities.doors(state.facilities,now())});
    function source(field,event){state.factSources[field]={id:event.id,sourceId:event.data.sourceId||event.id,at:event.at}}
    function reduce(event){
      const d=event.data;
      if(event.type==='matchConfig'&&!state.mode&&d.mapId===map.id){state.mode=clone(d);state.difficulty=d.difficulty;source('difficulty',event)}
      if(event.type==='fact'){
        for(const f of d.facts){
          const field=f.field,key=f.key;
          if(field==='difficulty'&&state.mode)continue;
          if(field==='facility'){
            const previous=state.facilities[key];
            if(previous&&previous.capturedAt>f.value.capturedAt)continue;
            state.facilities[key]={...f.value,sourceId:d.sourceId};
            source('facility.'+key,event);
          }else if(field==='doors')continue; // legacy reports lack reliable facility identity
          else if(fields.has(field)){state[field][key]=f.value;source(field+'.'+key,event)}
          else if(scalars.has(field)){state[field]=f.value;source(field,event)}
          else if(field==='looted'||field==='cleared'){
            const list=state[field],i=list.indexOf(key);
            if(f.value===true&&i<0)list.push(key);else if(f.value===false&&i>=0)list.splice(i,1);
            source(field+'.'+key,event);
          }else if(field==='inventory'||field==='completed'){state[field].push({text:String(f.value),id:event.id,at:event.at});source(field,event)}
        }
      }else if(event.type==='squadReport'){state.squadReports.push({...d,id:event.id,at:event.at});
      }else if(event.type==='population'){
        const input=journal.find(e=>e.id===d.sourceId&&e.type==='input');
        state.intel=population.merge(state.intel||population.start({mapId:map.id}),d.events,{...d.meta,source:input?.data.source||d.meta?.source,speaker:input?.data.speaker||d.meta?.speaker});source('intel',event);
      }else if(event.type==='map'){
        const area=d.outcomes?.find(v=>v.status==='areaOnly'&&v.kind==='areaSelf');
        if(area){state.team=null;state.teamArea={place:area.place,at:event.at,id:event.id};source('team',event)}

        for(const v of d.put||[]){
          state.mapFacts[v.id]={...v,eventId:event.id,at:event.at,status:'reported'};
          if(v.kind==='team'){state.teamArea=null;state.team={place:v.label,floor:v.floor??null,pos:v.pos,at:event.at-(v.age||0)*1000,id:event.id};source('team',event)}
          if(v.kind==='place'&&v.id!=='self-provisional'){state.aliases[v.label]={pos:v.pos,floor:v.floor??null,id:v.id};source('aliases.'+v.label,event)}
        }
        for(const key of d.removed||[]){
          if(state.mapFacts[key])state.mapFacts[key].status='removed';
          for(const [label,alias] of Object.entries(state.aliases))if(alias.id===key){delete state.aliases[label];source('aliases.'+label,event)}
        }
        if(d.corrections?.length)for(const correction of d.corrections)state.corrections.push({...correction,id:event.id,at:event.at});
      }else if(event.type==='expired'){
        for(const key of d.ids||[])if(state.mapFacts[key]?.status==='reported')state.mapFacts[key].status='expired';
      }else if(event.type==='suggestion'){state.lastAdvice={id:event.id,at:event.at,...d.suggestion}}
      else if(event.type==='end')ended=true;
      version=event.snapshotVersion;
    }
    for(const event of events){
      if(!event||event.matchId!==id||event.seq!==journal.length+1||event.id!==`m-${id}-${event.seq}`||!Number.isSafeInteger(event.snapshotVersion)||event.snapshotVersion<version)throw Error('局内日志不连续或串局');
      journal.push(clone(event));reduce(event);
    }
    function append(type,data={},sourceId=null,changes=false){
      if(ended)throw Error('该局已结束');
      const seq=journal.length+1,event={matchId:id,id:`m-${id}-${seq}`,seq,at:now(),snapshotVersion:version+(changes?1:0),type,data:clone({...data,...(sourceId?{sourceId}:{})})};
      journal.push(event);reduce(event);onAppend(event);return event;
    }
    if(!events.length)append('start',{map:map.id,startedAt});
    function input(text,{speech=false,speaker='unknown',asrMs=null,rawText=null,sourceKey=null,source='typed',capturedAt=now(),late=false}={}){return append('input',{text,speech,speaker,asrMs,rawText:rawText||text,sourceKey,source,capturedAt,late})}
    const extra=map.id==='space-base'?['总裁入口','码头','断桥','打印室','吊装室','组装室','黑室随机闸','浮力随机闸','浮力深潜池']:[];
    const knownPlaces=[...map.places.flatMap(([name,,,,aliases=[]])=>[name,...aliases].map(alias=>({alias,name}))),...extra.map(name=>({alias:name,name}))].sort((a,b)=>b.alias.length-a.alias.length);
    const canonical=text=>knownPlaces.find(v=>text.includes(v.alias))?.name??null;
    function recordLocations(events,sourceId){
      const inputEvent=journal.find(e=>e.id===sourceId&&e.type==='input');
      if(!inputEvent||!Array.isArray(events)||!events.length)return null;
      const raw=inputEvent.data.rawText||inputEvent.data.text;
      const accepted=events.filter(v=>v&&typeof v.clause==='string'&&raw.includes(v.clause)&&
        (v.mentionPlace===null||typeof v.rawMention==='string'&&v.clause.includes(v.rawMention)&&map.places.some(p=>p[0]===v.mentionPlace))).slice(0,6);
      if(!accepted.length)return null;
      return append('asrLocation',{events:accepted,capturedAt:inputEvent.data.capturedAt??inputEvent.at,source:inputEvent.data.source,speaker:inputEvent.data.speaker},sourceId,false);
    }
    function recordSquad(inputEvent){
      if(!inputEvent||!inputEvent.data.speech)return null;
      const d=inputEvent.data,place=canonical(d.text);
      const report=population.dropBagReport(d.text);
      const intent=/(?:先别|别上|别进|等一下|撤退|绕|架枪|封烟|推进|搜|撤离|杀一队|打队)/.test(report?d.text.replace(report.raw,''):d.text);
      const member=d.source==='game_mixed'&&/^(?:我|本人|我们|咱们|全队).*(?:在|从|走到|到了|绕|过去)/.test(d.text);
      if(!(intent||member))return null;
      return append('squadReport',{text:d.text,place:place||null,speaker:d.speaker,source:d.source,capturedAt:d.capturedAt,late:d.late,kind:intent?'intent':'location'},inputEvent.id,true);
    }
    function parse(text,currentPlace=null,source='typed',meta={}){
      const {facts,handled,messages,facilityHandled}=facilities.parse(text,map,canonical,state.facilities,{source,speaker:meta.speaker,capturedAt:meta.capturedAt??now(),late:!!meta.late});
      const set=(field,key,value,label)=>{facts.push({field,key,value});if(label)messages.push(label)};
      for(const raw of String(text).split(/[，,。！？!?；;\n]+/).map(v=>v.trim()).filter(Boolean)){
        if(source==='game_mixed'&&/^(?:本人|我(?!们))/.test(raw))continue;
        if(/(?:如果|可能|假如|要是|应该|准备|打算|想要|多少|有没有|是不是|能不能|怎么|吗|么)/.test(raw)||/^(?:敌人|敌方|他们|他|她|对面)/.test(raw))continue;
        const s=raw.replace(/\s/g,'').replace(/^本人[:：]/,'').replace(/^(?:更正|说错了|刚才说错了)[:：]?/,'');
        const mixed=source==='game_mixed',explicitTeam=/^(?:我们|咱们|全队)/.test(s);
        const before=facts.length,beforeMessages=messages.length,place=canonical(s)||(!mixed?canonical(currentPlace||state.team?.place||''):null),firstPerson=/^(?:我|我们|咱们|全队|本人)/.test(s);
        const smoke=s.match(new RegExp('^(?:我|我们|咱们)?(?:现在|还|一共)?(?:有|还剩|剩下|剩)'+count+'(?:颗|个|枚)?(?:烟雾弹|烟)(?:了)?$'));
        if(smoke){const n=numeral(smoke[1]);if(n>=0)set('equipment','smoke',n,'烟雾弹 '+n)}
        else if(/^(?:我|我们|咱们)?(?:现在)?(?:没(?:有)?烟(?:雾弹)?(?:了)?|烟(?:雾弹)?(?:用完|没了|耗尽)(?:了)?)$/.test(s))set('equipment','smoke',0,'烟雾弹 0');
        else if(/^(?:我|我们)(?:刚才|刚刚|已经)?(?:扔|丢|投|打|封)了?(?:一颗|一个|一枚)?烟(?:雾弹)?(?:了)?$/.test(s)){
          if(Number.isInteger(state.equipment.smoke))set('equipment','smoke',Math.max(0,state.equipment.smoke-1),'烟雾弹已使用');
          set('smokeObservedAt',null,now(),'已报投烟');set('completed',null,s,'已执行投烟');
        }else if(/^(?:我|我们)?(?:现在)?(?:烟还在|烟雾还在|烟还没散)$/.test(s))set('smokeObservedAt',null,now(),'烟雾仍在');
        if(/^(?:我|我们)?(?:现在)?(?:有狙(?:击枪)?|拿到狙(?:击枪)?|带了狙|有AWM|拿到AWM)$/i.test(s))set('equipment','sniper',true,'已报有狙');
        if(/^(?:我|我们)?(?:现在)?(?:没(?:有)?狙(?:击枪)?|狙没带|狙丢了)$/i.test(s))set('equipment','sniper',false,'已报无狙');
        const ammo=s.match(new RegExp('^(?:我|我们)?(?:现在)?(?:还有|还剩|剩下|有)'+count+'发子弹$'));
        if(ammo&&numeral(ammo[1])>=0)set('equipment','ammo',numeral(ammo[1]),'弹药 '+numeral(ammo[1])+' 发');
        if(/^(?:我|我们)?(?:现在)?(?:没子弹了|没有子弹|子弹打完了|弹药用完了)$/.test(s))set('equipment','ammo',0,'弹药 0');
        for(const [term,field] of [['二员','employee2Card'],['一员','employee1Card'],['总裁','presidentKeycard'],['西大','westCard'],['东吊','eastBridgeCard']]){
          if(!s.includes(term)||!/卡/.test(s))continue;
          if(/没(?:有|带)?(?:.{0,6})卡|卡(?:没带|没有|丢了)|无.{0,6}卡|卡不在/.test(s))set('equipment',field,false,term+'卡：无');
          else if(/(?:我|我们)?(?:有|带了|拿到|捡到).{0,8}卡/.test(s))set('equipment',field,true,term+'卡：有');
        }
        if(place&&/(?:全)?(?:搜完|搜过|摸完|摸过|吃完)(?:了)?$/.test(s)&&!/没|未|没有|不是/.test(s))set('looted',place,true,place+'已搜');
        if(place&&/(?:还没搜|没搜完|没搜过|未搜完|不是搜完了|没有搜过)$/.test(s))set('looted',place,false,place+'搜刮状态已纠正');
        if(place&&/(?:灭队了|灭了一队|杀了一队|清完一队|打完一队|清队了)$/.test(s)&&!/没|未|没有|不是/.test(s))set('cleared',place,true,place+'已报灭队');
        if(place&&/(?:没灭队|没有灭队|还没灭队|灭队说错了)$/.test(s))set('cleared',place,false,place+'灭队状态已纠正');
        if(place&&/闸/.test(s)){
          const switchPlace=place==='黑室随机闸'?'黑室':place==='浮力随机闸'?'浮力室':place;
          let value=null;if(/(?:已拉|拉了|拉下了|拉完了|拉下|交互完成)$/.test(s))value='pulled';
          else if(/(?:未拉|没拉|可以拉|显示未拉|出现了|刷出来了|出现)$/.test(s))value='available_unpulled';
          else if(/(?:没刷|没有出现|没出现|不存在)$/.test(s))value='absent';
          if(value)set('switches',switchPlace,value,switchPlace+'闸状态已记');
        }
        const exit=['拉闸撤','丢包','飞升'].find(v=>s.includes(v));
        if(exit&&(/(?:已开|开放了|开启了|显示开启|可以撤|开放|开启)$/.test(s)||/^丢包(?:车|撤离车|点|撤离点)(?:已|已经|刚)?(?:打开|开)了$/.test(s)))set('exits',exit,'open',exit+'已开');
        if(exit&&/(?:没开|未开|还没开|关闭|不能撤)$/.test(s))set('exits',exit,'closed',exit+'未开');
        if(place&&/保险(?:箱|柜)?/.test(s)){
          if(/(?:已经开过|开过了|已开|开了|空了|搜过了)$/.test(s)&&!/没开|未开|没开过/.test(s))set('safeStatus',place+':现场保险','opened',place+'现场保险已开');
          else if(/(?:没开|未开|还没开|未打开|没开的)/.test(s)&&/(?:可开|能开|普通|免卡|无需门卡|不用卡)/.test(s))set('safeStatus',place+':现场保险','unopened_accessible',place+'有可开保险');
          else if(/(?:打不开|没卡|锁着|需要.{0,5}卡)/.test(s))set('safeStatus',place+':现场保险','locked_no_card',place+'保险未满足条件');
          else if(/(?:看到|看见|有).{0,12}保险/.test(s))set('safeStatus',place+':现场保险','unknown',place+'已报保险');
        }
        if(/^(?:这把|这局|难度)?(?:是|改成|切换到)?(?:普通|机密|绝密)(?:航天|模式)?$/.test(s)){if(state.mode){messages.push('本局'+(state.difficulty||'难度待核')+'，下一局可改');handled.push(s)}else if(!s.includes('普通'))set('difficulty',null,s.includes('绝密')?'绝密':'机密','难度已记')}
        const time=s.match(new RegExp('^(?:现在|本局)?(?:还剩|剩余|剩下)'+count+'分钟$'));
        if(time&&numeral(time[1])>=0)set('timeLeftSec',null,numeral(time[1])*60,'撤离时间已记');
        if(/^(?:我|我们)?(?:不想|不愿|不要|不)丢背包$/.test(s))set('preserveBackpack',null,true,'保留背包');
        if(/^(?:我|我们)?(?:可以|愿意)丢背包$/.test(s))set('preserveBackpack',null,false,'可丢背包');
        const route=knownPlaces.filter(p=>s.includes(p.alias)).map(p=>p.name).filter((v,i,a)=>a.indexOf(v)===i);
        if(route.length>=2&&/(?:走通了|能走|可以通行|可以从|已通过|走过去了|不能过|走不通|被堵|堵住了)$/.test(s)){
          const fromTo=route.slice(0,2).sort((a,b)=>s.indexOf(a)-s.indexOf(b)).join('→');
          set('traversableRoutes',fromTo,!/(?:不能|不通|被堵|堵住)/.test(s),'通路状态已记');
        }
        if(/^(?:我|我们)?(?:码头)?滑索(?:不能过|走不通|被架住了)$/.test(s))set('traversableRoutes','route-dock-brokenbridge',false,'码头滑索不可走');
        if((place==='码头'||canonical(state.team?.place||'')==='码头')&&/鼠道/.test(s)&&/(?:离斜|离心斜坡|离心机斜坡)/.test(s)&&/(?:能回|能走|可以回|走通了|可通|已经走过)/.test(s))set('traversableRoutes','route-dock-centrifuge-ramp',true,'码头至离斜鼠道已确认');
        if(firstPerson&&/(?:捡到|拾到|拿到|拿了|买了|丢了|放弃了).{1,35}$/.test(s)&&!/烟|门卡|钥匙卡/.test(s))set('inventory',null,s,'装备物资已记');
        if(firstPerson&&/(?:已经|刚刚|刚才)(?:完成|走通|通过|退回|撤回|开了|拉了|补满|补好|架住|躲到|到达|搜过|搜完|打掉|击杀)/.test(s))set('completed',null,s,'已执行动作');
        const role=s.match(/^([一二三123]号)(?:负责|在|已经)(架枪|搜包|搜刮|拉闸|断后|负责掩护)$/);if(role)set('roles',role[1],role[2],role[1]+' '+role[2]);
        if(mixed&&!explicitTeam){
          const environmental=new Set(['doors','traversableRoutes','safeStatus','switches','exits','difficulty']);
          const retained=facts.slice(before).filter(f=>environmental.has(f.field)&&place);
          facts.splice(before,facts.length-before,...retained);
          messages.splice(beforeMessages,messages.length-beforeMessages,...(retained.length?['地图状态已记']:[]));
        }
        if(facts.length>before)handled.push(raw);
      }
      return {facts,handled,messages,facilityHandled};
    }
    function facts(list,sourceId){
      if(state.mode)list=list.filter(f=>f.field!=='difficulty');
      if(!list.length)return null;
      const changes=list.filter(f=>fields.has(f.field)?JSON.stringify(state[f.field][f.key])!==JSON.stringify(f.value):
        scalars.has(f.field)?JSON.stringify(state[f.field])!==JSON.stringify(f.value):f.field==='looted'||f.field==='cleared'?state[f.field].includes(f.key)!==f.value:true);
      // Every observation is retained, even if it repeats a known state.
      return append('fact',{facts:list},sourceId,changes.length>0);
    }
    function acceptModelFacts(list,sourceId,text){
      const inputEvent=journal.find(e=>e.id===sourceId&&e.type==='input');if(!inputEvent)return null;
      const proposed=[];
      for(const item of Array.isArray(list)?list:[]){
        if(typeof item?.sourceText!=='string'||!text.includes(item.sourceText)||!item.sourceText.trim())continue;
        // The model only extracts a literal fragment. The same fact parser
        // validates it; a late result cannot replace a newer observation.
        for(const fact of parse(item.sourceText,null,inputEvent.data.source).facts){
          if(fact.field==='facility'||fact.field==='completed'||fact.field==='inventory'||fact.field==='smokeObservedAt')continue;
          const key=fields.has(fact.field)||fact.field==='looted'||fact.field==='cleared'?fact.field+'.'+fact.key:fact.field;
          const previous=state.factSources[key],sourceEvent=previous&&journal.find(e=>e.id===previous.sourceId);
          if(sourceEvent&&sourceEvent.seq>=inputEvent.seq)continue;
          proposed.push(fact);
        }
      }
      return facts(proposed,sourceId);
    }
    function mapUpdate(before,after,{sourceId,text='',outcomes=[],ops=[],origin='local'}={}){
      before=before.filter(v=>!v.id.startsWith('pg-'));after=after.filter(v=>!v.id.startsWith('pg-'));
      const old=new Map(before.map(v=>[v.id,v]));const removed=before.filter(v=>!after.some(a=>a.id===v.id)).map(v=>v.id);
      const put=after.filter(v=>!old.has(v.id)||JSON.stringify(v)!==JSON.stringify(old.get(v.id))&&(v.age<=old.get(v.id).age||v.label!==old.get(v.id).label||v.floor!==old.get(v.id).floor)||
        outcomes.some(o=>o.status==='marked'&&o.kind===v.kind&&o.floor===v.floor&&v.label.includes(o.anchor.name)));
      const corrections=outcomes.filter(v=>v.kind==='clear').map(v=>({place:v.anchor.name,floor:v.floor??null,status:v.status,text}));
      if(!put.length&&!removed.length&&!corrections.length&&!ops.length&&!outcomes.length)return null;
      const event=append('map',{origin,put,removed,corrections,ops,text,outcomes:outcomes.map(v=>({kind:v.kind,place:v.anchor.name,floor:v.floor??null,status:v.status}))},sourceId,!!(put.length||removed.length||corrections.length));
      const team=put.find(v=>v.kind==='team');if(team&&(outcomes.some(o=>o.spawn&&o.status==='marked'&&(!state.spawn||o.revision))||!state.spawn&&/(?:出生|活在|落地)/.test(text)))facts([{field:'spawn',value:{place:team.label,floor:team.floor??null,pos:team.pos}}],sourceId||event.id);
      return event;
    }
    function progress(){return [...state.looted.map(place=>({kind:'looted',place})),...state.cleared.map(place=>({kind:'cleared',place}))]}
    function context(active=[],request='',at=now()){
      const inputEvents=journal.filter(e=>e.type==='input'),factsEvents=journal.filter(e=>e.type==='fact'||e.type==='map'||e.type==='input');
      const currentPlaces=new Set([canonical(request),state.team?.place,...active.map(v=>canonical(v.label)),...state.looted,...state.cleared].filter(Boolean));
      const recent=journal.filter(e=>e.type!=='start'&&e.type!=='suggestion'&&e.type!=='expired').slice(-12);
      const recentIds=new Set(recent.map(e=>e.id)),prior=new Set(Object.values(state.factSources).map(v=>v.id));
      const selected=factsEvents.filter(e=>{
        if(recentIds.has(e.id))return false;if(prior.has(e.id)||e.data.corrections?.length)return true;
        const value=JSON.stringify(e.data);for(const place of currentPlaces)if(value.includes(place))return true;return false;
      }).slice(-36);
      // Include oldest spawn and persistent state sources even after many later reports.
      const indispensable=journal.filter(e=>prior.has(e.id)&&!recentIds.has(e.id));
      const speechEvidence=[...inputEvents.filter(e=>e.data.speech).slice(-12),...journal.filter(e=>e.type==='squadReport').slice(-12),...journal.filter(e=>e.type==='asrLocation').slice(-12)].filter(e=>!recentIds.has(e.id));
      const history=[...new Map([...indispensable,...selected,...speechEvidence].map(e=>[e.id,e])).values()].sort((a,b)=>a.seq-b.seq);
      const byId=new Map(journal.map(e=>[e.id,e]));
      const compact=e=>({id:e.id,seq:e.seq,at:e.at,age:Math.max(0,Math.floor((at-e.at)/1000)),type:e.type,
        ...(e.type==='input'?{text:e.data.text,speaker:e.data.speaker,source:e.data.source,capturedAt:e.data.capturedAt??e.at,late:!!e.data.late}:e.type==='fact'?{facts:e.data.facts.map(f=>f.field==='facility'?{...f,status:at-f.value.capturedAt>=facilities.fresh?'historical':state.facilities[f.key]?.sourceId===e.data.sourceId?'current':'superseded'}:f.field==='intel'?{field:'intel',value:population.estimate(f.value)}:f),sourceId:e.data.sourceId,text:byId.get(e.data.sourceId)?.data.text}:e.type==='population'?{events:e.data.events,sourceId:e.data.sourceId}:e.type==='map'?{text:e.data.text,sourceId:e.data.sourceId,put:e.data.put?.map(v=>({id:v.id,kind:v.kind,label:v.label,floor:v.floor,pos:v.pos,age:Math.max(0,(v.age||0)+Math.floor((at-e.at)/1000)),status:state.mapFacts[v.id]?.eventId!==e.id?'superseded':direct.has(v.kind)&&at-e.at+(v.age||0)*1000>=45000?'historical':state.mapFacts[v.id]?.status||'historical'})),removed:e.data.removed,corrections:e.data.corrections}: {data:e.data})});
      const activeIds=new Set(active.map(v=>v.id));
      const snapshot={spawn:state.spawn,team:state.team,looted:[...state.looted],cleared:[...state.cleared],equipment:clone(state.equipment),inventory:clone(state.inventory),roles:clone(state.roles),aliases:clone(state.aliases),completed:clone(state.completed),lastAdvice:state.lastAdvice,
        corrections:clone(state.corrections),squadReports:clone(state.squadReports.slice(-24)),factSources:clone(state.factSources),intel:state.intel?population.estimate(state.intel):null};
      const summary=[state.spawn?'出生 '+state.spawn.place:'出生点未报',state.teamArea?'口述区域 '+state.teamArea.place+'（无坐标）':state.team?'末次位置 '+state.team.place:'我方位置未报',`已搜 ${state.looted.join('、')||'未报'}`,`已报灭队 ${state.cleared.join('、')||'未报'}`,`装备烟 ${state.equipment.smoke??'未知'}`,`记忆 ${journal.length} 条，包含 ${inputEvents.length} 条原始报点`,`${Object.values(state.mapFacts).filter(v=>!activeIds.has(v.id)).length} 条历史地图情报，只作历史`].join('；');
      return {matchId:id,mapId:map.id,snapshotVersion:version,elapsedSec:Math.max(0,Math.floor((at-startedAt)/1000)),goal:state.goal,
        team:{...(state.team||{place:null,floor:null}),age:state.team?Math.floor((at-state.team.at)/1000):null,equipment:clone(state.equipment)},
        matchState:{difficulty:state.difficulty,mode:clone(state.mode||null),timeLeftSec:state.timeLeftSec===null?null:Math.max(0,state.timeLeftSec-Math.floor((at-(state.factSources.timeLeftSec?.at||at))/1000)),doors:facilities.doors(state.facilities,at),traversableRoutes:clone(state.traversableRoutes),safeStatus:clone(state.safeStatus),switches:clone(state.switches),exits:clone(state.exits),preserveBackpack:state.preserveBackpack,smokeObserved:state.smokeObservedAt!==null&&at-state.smokeObservedAt<12000},
        matchMemory:{mapId:map.id,state:snapshot,recentEvents:recent.map(compact),relevantHistory:history.map(compact),timelineSummary:summary,
          squadConversation:inputEvents.slice().sort((a,b)=>(a.data.capturedAt??a.at)-(b.data.capturedAt??b.at)||a.seq-b.seq).slice(-12).map(e=>({id:e.id,text:e.data.text,speaker:e.data.speaker,source:e.data.source||'typed',capturedAt:e.data.capturedAt??e.at,late:!!e.data.late}))}};
    }
    return {id,startedAt,state,events:()=>journal,version:()=>version,input,append,parse,recordSquad,recordLocations,facts,acceptModelFacts,mapUpdate,progress,context,end:()=>{if(!ended)append('end',{},null,true)},ended:()=>ended};
  }
  return {create,validId,direct};
})();
if(typeof module!=='undefined')module.exports=matchMemory;
