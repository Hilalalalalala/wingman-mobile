'use strict';
const battleIntel=(()=>{
  const baseline={people:[16,21],teams:[5,7]};
  const count='([0-9]{1,2}|[零一二两三四五六七八九十]{1,3})';
  const kinds=['extract','eliminated','down','death_box','team_eliminated','team_extract','observe_group','move_group','opening_snapshot','remaining_snapshot','query'];
  const lossKinds=['extract','eliminated','death_box','team_eliminated','team_extract'];
  const groupKinds=['observe_group','move_group'];
  const deathKinds=['eliminated','death_box','team_eliminated'];
  const exitKinds=['extract','team_extract'];
  const enumValue=(value,choices,fallback)=>choices.includes(value)?value:fallback;
  function number(text){
    if(/^\d+$/.test(text))return Number(text);
    const digits='零一二三四五六七八九',value=text.replace(/两/g,'二');
    if(value.includes('十')){const [a,b]=value.split('十');return (a?digits.indexOf(a):1)*10+(b?digits.indexOf(b):0)}
    return digits.indexOf(value);
  }
  const numbers=text=>Array.from(text.matchAll(new RegExp(count,'g')),v=>number(v[0]));
  const validCount=n=>Number.isInteger(n)&&n>=0&&n<=99;
  const fields=['people','teams','boxes','guns','initialPeople','initialTeams','eliminated','cleared','baglessLeft','heliLeft','rocketLeft','otherLeft','departedTeams','departedAtPeople','departedAtTeams'];
  const start=({mapId='space-base'}={})=>({...Object.fromEntries(fields.map(field=>[field,null])),events:[],matchId:null,mapId});
  const compare=(a,b)=>(a.at??0)-(b.at??0)||a.seq-b.seq||a.span-b.span||a.index-b.index;
  const family=k=>deathKinds.includes(k)?'death':exitKinds.includes(k)?'exit':k;
  const globalCue=/(?:全场|全图|全局|场上|地图上)/;
  const newBatch=/(?:又|另外|另一|新的一|新增|不同|新打|新杀)/;
  const newGroup=/(?:另一|另外一|新的一|不同(?:一)?队|不是同一)/;
  const ownSubject=/(?:^|[，,。；;\s])(?:本人[:：]?|我(?:们)?|咱们|全队)(?:\s|现在|刚刚|刚才|已经|一共|总共|还|把|在|有|三|两|[0-9])*/;
  const unknownSpeaker=meta=>meta.source==='game_mixed'||meta.source==='microphone'&&meta.speaker!=='self';
  function credit(event){
    if(event.credit)return event.credit;
    const s=event.sourceText||'';
    if(/(?:敌人|对面|其他队|他们).{0,16}(?:击杀|杀了|灭了|补死)/.test(s)||globalCue.test(s)&&!ownSubject.test(s))return 'unknown';
    if(/(?:击杀|杀了|淘汰|补死|灭了|灭掉|灭队|灭一队|打掉|打死)/.test(s)&&(!unknownSpeaker(event)||/^(?:我们|咱们|全队)/.test(s)))return 'own';
    return 'unknown';
  }
  function normalize(previous){
    const state={...start(),...previous};
    if(Array.isArray(previous?.events))return state;
    // Preserve the prior version's aggregate snapshot as a migration baseline.
    const legacy={...state};delete legacy.events;delete legacy.matchId;
    const opening=legacy.initialPeople===null?baseline.people:[legacy.initialPeople,legacy.initialPeople];
    const departure=Math.max((legacy.baglessLeft||0)+(legacy.heliLeft||0)+(legacy.rocketLeft||0),legacy.otherLeft||0,legacy.departedTeams||0);
    const loss=Math.max(legacy.eliminated||0,legacy.boxes||0,legacy.cleared||0)+departure;
    state.legacy={people:legacy.people===null?opening.map(n=>Math.max(0,n-loss)):[legacy.people,legacy.people].map(n=>Math.max(0,n-Math.max(0,departure-(legacy.departedAtPeople||0)))),teams:legacy.teams===null?null:[legacy.teams,legacy.teams],teamLoss:(legacy.cleared||0)+(legacy.departedTeams||0),boxes:legacy.boxes,eliminated:legacy.eliminated,extracted:departure};
    return state;
  }
  function valid(state){return !!state&&typeof state==='object'&&fields.every(field=>state[field]==null||validCount(state[field]))&&(!state.events||Array.isArray(state.events)&&state.events.every(e=>e&&typeof e.id==='string'&&kinds.includes(e.kind)&&Number.isSafeInteger(e.seq)&&typeof e.sourceText==='string'))}
  function merge(previous,events=[],meta={}){
    const state=normalize(previous);state.events=[...state.events];
    if(meta.matchId&&state.matchId&&meta.matchId!==state.matchId)return state;
    state.matchId=meta.matchId||state.matchId;
    const ids=new Set(state.events.map(e=>e.id));
    for(const raw of events){
      if(ids.has(raw.id)||raw.matchId!==state.matchId)continue;
      const event={...raw,source:raw.source||meta.source||'typed',speaker:raw.speaker||meta.speaker||'unknown'};
      if(unknownSpeaker(event)&&['opening_snapshot','remaining_snapshot'].includes(event.kind)&&!globalCue.test(event.sourceText)&&event.status==='confirmed'){event.status='uncertain';event.scope='unknown'}
      if(groupKinds.includes(event.kind)&&ownSubject.test(event.sourceText)&&!/(?:看到|看见|发现|目击|对面|敌人)/.test(event.sourceText))event.scope='own';
      ids.add(event.id);state.events.push(event);
    }
    state.events.sort(compare);
    if(validCount(meta.guns)&&(!unknownSpeaker(meta)||/^(?:地上|盒子里|这些盒子里)/.test(meta.text||'')))state.guns=meta.guns;
    const facts=effective(state.events);
    for(const event of facts){
      if(event.status!=='confirmed')continue;
      if(event.kind==='remaining_snapshot'){if(event.people!==null)state.people=event.people;if(event.teams!==null)state.teams=event.teams}
      if(event.kind==='opening_snapshot'){if(event.people!==null)state.initialPeople=event.people;if(event.teams!==null)state.initialTeams=event.teams}
    }
    const boxes=state.events.filter(e=>e.kind==='death_box'&&e.status==='confirmed');
    if(boxes.length)state.boxes=Math.max(state.legacy?.boxes||0,...boxes.map(e=>e.boxes||0));
    return state;
  }
  function effective(events){
    const facts=[],byId=new Map();
    for(const event of events){
      const prior=byId.get(event.eventRef);
      if(event.operation==='correct'){
        if(prior&&family(prior.kind)===family(event.kind)){
          const corrected={...prior,status:event.status,people:event.people??prior.people,teams:event.teams??prior.teams,boxes:event.boxes??prior.boxes,correctedBy:event.id};
          Object.assign(prior,corrected);byId.set(event.id,prior);
        }
        continue;
      }
      if(event.operation==='repeat'||event.relation==='same'&&prior&&lossKinds.includes(event.kind)){
        if(prior)byId.set(event.id,prior);
        continue;
      }
      const item={...event};facts.push(item);byId.set(item.id,item);
    }
    return facts;
  }
  function groups(state,at=Date.now()){
    const result=new Map();
    for(const event of effective(normalize(state).events)){
      if(!['confirmed','uncertain'].includes(event.status))continue;
      const id=event.groupRef||event.groupId;
      if(!id)continue;
      const prior=result.get(id);
      if(groupKinds.includes(event.kind)){
        if(event.scope==='own'||prior&&prior.at>event.at)continue;
        if(prior?.remaining===0&&event.operation!=='new')continue;
        const arrived=event.kind==='observe_group'||event.arrival==='arrived';
        const place=arrived?(event.to||event.place||prior?.place):(event.from||prior?.place||null);
        result.set(id,{id,matchId:event.matchId,place:place||null,lastConfirmedPlace:event.status==='confirmed'&&place?place:prior?.lastConfirmedPlace||null,lastConfirmedAt:event.status==='confirmed'&&place?event.at:prior?.lastConfirmedAt||null,to:arrived?null:event.to||null,arrival:arrived?'arrived':event.arrival,remaining:event.people??prior?.remaining??null,teams:event.teams??prior?.teams??null,status:event.status,at:event.at,sourceText:event.sourceText,relation:prior?.relation||event.relation});
      }else if(prior&&event.status==='confirmed'&&lossKinds.includes(event.kind)&&event.kind!=='death_box'){
        const whole=event.kind==='team_extract'||event.kind==='team_eliminated';
        result.set(id,{...prior,remaining:whole?0:prior.remaining===null?null:Math.max(0,prior.remaining-(event.people||0)),at:prior.at});
      }
    }
    return [...result.values()].map(g=>({...g,active:g.remaining!==0&&at-g.at<120000}));
  }
  function lossRange(facts,kinds,teamOnly=false){
    let low=0,high=0;
    const seen=[];
    for(const e of facts){
      if(e.status!=='confirmed'||!kinds.includes(e.kind)||teamOnly&&!e.kind.startsWith('team_'))continue;
      const n=teamOnly?e.teams:e.kind==='death_box'?e.boxes:e.people;
      const min=n??e.teams??0,max=n??(teamOnly?0:(e.teams||0)*3);
      // Distinct deaths and boxes may describe the same players unless the
      // report explicitly establishes that these are independent observations.
      const mixed=seen.some(p=>p.kind!==e.kind&&deathKinds.includes(p.kind)&&deathKinds.includes(e.kind));
      const distinct=!seen.length||e.relation==='distinct'&&(!mixed||/(?:另外|新的|新打|新杀|没见过|又|不同)/.test(e.sourceText));
      low=distinct?low+min:Math.max(low,min);
      high+=max;seen.push(e);
    }
    return [low,high];
  }
  const range=values=>values[0]===values[1]?String(values[0]):values.join('–');
  function estimate(previous){
    const state=normalize(previous),facts=effective(state.events),confirmed=facts.filter(e=>e.status==='confirmed');
    const counts=new Map();
    for(const event of confirmed){
      const id=event.groupRef||event.groupId;
      if(!id)continue;
      if(groupKinds.includes(event.kind)&&event.people!==null)counts.set(id,event.people);
      else if(lossKinds.includes(event.kind)&&event.kind!=='death_box'&&counts.has(id)){
        if(event.kind.startsWith('team_')&&event.people===null)event.people=counts.get(id);
        if(event.people!==null)counts.set(id,Math.max(0,counts.get(id)-event.people));
      }
    }
    const latest=(kind,key)=>confirmed.filter(e=>e.kind===kind&&e[key]!==null).at(-1);
    const openingAnchor=latest('opening_snapshot','people'),openingTeams=latest('opening_snapshot','teams');
    const remainingAnchor=latest('remaining_snapshot','people'),remainingTeams=latest('remaining_snapshot','teams');
    const space=state.mapId==='space-base';
    const opening=openingAnchor?[openingAnchor.people,openingAnchor.people]:state.legacy&&state.initialPeople!==null?[state.initialPeople,state.initialPeople]:space?baseline.people:null;
    const startingTeams=openingTeams?[openingTeams.teams,openingTeams.teams]:state.legacy&&state.initialTeams!==null?[state.initialTeams,state.initialTeams]:space?baseline.teams:null;
    const later=(anchor)=>confirmed.filter(e=>!anchor||compare(e,anchor)>0);
    const since=(anchor,kinds,teams=false)=>{
      const result=lossRange(later(anchor),kinds,teams);
      if(anchor&&anchor.snapshotTiming==='unknown'){
        const same=confirmed.filter(e=>e.seq===anchor.seq&&kinds.includes(e.kind));
        if(same.length){const possible=lossRange(same,kinds,teams);return [0,Math.max(result[1],possible[1]+lossRange(confirmed.filter(e=>e.seq>anchor.seq),kinds,teams)[1])]}
      }
      return result;
    };
    const out=since(remainingAnchor,exitKinds),dead=since(remainingAnchor,deathKinds);
    const base=remainingAnchor?[remainingAnchor.people,remainingAnchor.people]:state.legacy?.people||opening;
    const people=base?[Math.max(0,base[0]-out[1]-dead[1]),Math.max(0,base[1]-out[0]-dead[0])]:null;
    const fullOut=since(remainingTeams,exitKinds,true),fullDead=since(remainingTeams,deathKinds,true);
    const teamBase=remainingTeams?[remainingTeams.teams,remainingTeams.teams]:state.legacy?.teams||startingTeams;
    const high=teamBase?Math.min(people?.[1]??99,Math.max(0,teamBase[1]-fullOut[0]-fullDead[0]-(remainingTeams?0:state.legacy?.teamLoss||0))):null;
    // Other maps have no verified team-size/opening baseline. Never inherit
    // aerospace's 16–21 player / 5–7 team assumptions.
    const teams=high===null?null:[space&&people?Math.min(high,Math.ceil(people[0]/3)):0,high];
    if(teams&&remainingTeams&&!later(remainingTeams).some(e=>lossKinds.includes(e.kind)&&!e.kind.startsWith('team_'))){
      teams[0]=Math.min(high,Math.max(teams[0],teamBase[0]-fullOut[1]-fullDead[1]));
    }
    const peopleReported=!!remainingAnchor&&out[1]+dead[1]===0;
    const teamsReported=!!remainingTeams&&fullOut[1]+fullDead[1]===0&&teamBase[0]<=(people?.[1]??99);
    if(teamsReported)teams[0]=teams[1];
    const extracted=lossRange(confirmed,exitKinds),eliminated=lossRange(confirmed,['eliminated','team_eliminated']);
    const own=confirmed.filter(e=>credit(e)==='own');
    const ownEliminated=lossRange(own,['eliminated','team_eliminated']),eliminatedTeams=lossRange(own,['team_eliminated'],true);
    const boxes=lossRange(confirmed,['death_box']);
    const pieces=[openingAnchor?'开局口述'+openingAnchor.people+'人':opening?'开局按'+range(opening)+'人参考':'本地图开局人数待报'];
    if(remainingAnchor)pieces.push('最近口述剩'+remainingAnchor.people+'人');
    if(boxes[1]||state.legacy?.boxes)pieces.push('死亡盒观察 '+range(boxes[1]?boxes:[state.legacy.boxes,state.legacy.boxes])+'（独立人数估计）');
    if(eliminated[1])pieces.push('已报淘汰 '+range(eliminated)+' 人');
    if(extracted[1])pieces.push('已报撤离 '+range(extracted)+' 人');
    if(state.guns!==null)pieces.push(state.guns+'把枪作旁证');
    const uncertain=facts.filter(e=>e.status==='uncertain'||e.relation==='overlap_unknown');
    if(uncertain.length)pieces.push(uncertain.length+'条关联或状态待核实');
    const modeled=!peopleReported||!teamsReported;
    if(modeled)pieces.push('未计未知撤离和其他交战');
    return {matchId:state.matchId,mapId:state.mapId,people:people?range(people):'未知',teams:teams?range(teams):'未知',peopleReported,teamsReported,basis:pieces.join(' · '),modeled,peopleRange:people,teamRange:teams,
      openingAnchor:openingAnchor||null,remainingAnchor:remainingAnchor||null,confirmedExtracted:extracted,confirmedEliminated:ownEliminated,confirmedEliminatedTeams:eliminatedTeams,reportedEliminated:eliminated,boxes:state.boxes,guns:state.guns,groups:groups(state),uncertain:uncertain.slice(-16).map(e=>({kind:e.kind,sourceText:e.sourceText,id:e.id}))};
  }
  function context(previous,before=Infinity,report='',full=false){
    const state=normalize(previous),events=state.events.filter(e=>e.seq<before);
    const candidates=events.filter(e=>e.kind!=='query');
    const relevant=candidates.filter(e=>[e.place,e.from,e.to].some(p=>p&&report.includes(p))||e.kind.endsWith('_snapshot')).slice(-16);
    const priorEvents=full?candidates:[...new Map([...relevant,...candidates.slice(-32)].map(e=>[e.id,e])).values()].sort(compare);
    const historical={...state,events,initialPeople:state.legacy?state.initialPeople:null,initialTeams:state.legacy?state.initialTeams:null,boxes:state.legacy?.boxes??null};
    const allGroups=groups(historical);
    const visibleGroups=full?allGroups:allGroups.sort((a,b)=>b.at-a.at).slice(0,48);
    return {matchId:state.matchId,priorEvents:priorEvents.map(e=>({...e})),groups:visibleGroups,estimate:{...estimate(historical),groups:visibleGroups}};
  }
  function sourceOptions(text,previous,meta={}){
    const state=normalize(previous),seq=meta.seq??Math.max(0,...state.events.map(e=>e.seq))+1;
    const receivedAt=meta.at??Date.now(),at=Number.isFinite(meta.capturedAt)?Math.min(receivedAt,meta.capturedAt):receivedAt;
    return {matchId:meta.matchId||state.matchId||'local-round',seq,inputId:meta.inputId||'local-'+seq,at,source:meta.source||'typed',speaker:meta.speaker||'unknown',sourceKey:meta.sourceKey||null,text};
  }
  // Spoken status callout: the vehicle opening is context, never a loss.
  // Match a complete count clause and retain the literal span for the journal.
  function dropBagReport(text){
    if(!text||/上(?:一)?[局把]|如果|假如|要是|听说|不确定|好像|可能|估计|猜|疑似|大概|似乎|没成功|失败|没撤|未撤|没有撤|没走|还没|不是|不对|说错|取消|开玩笑|假的|别记|不要记|[?？]|是不是|有没有|吗|应该|打算|准备|正在|倒计时|读条|名额|可以撤|还能撤/.test(text))return null;
    const part=/(?:^|[，,。；;！!\n])\s*((?:刚刚|刚才|现在|这把|本局|确认|系统提示|更正|纠正)?丢包(?:车|撤离车|撤离点|点)(?:(?:已经|已|刚刚|刚)?(?:打开|开|开启|开放|启动)了?)?[\s，,。；;、：:！!]*(?:又|另外|新增|刚才|刚刚|刚|已经|已|确认|提示|显示|一共|总共)*(?:有)?(?:我们|我方|咱们|对方|对面|敌方|敌人)?([一二两三四五六七八九1-9])(?:个|名)?(?:人|玩家|干员)(?:都|已|已经|成功|刚刚|刚才)*(?:撤离|撤出|撤走|走了|撤了)(?:成功|完成)?了?)(?=\s*(?:[，,。；;！!\n]|$))/.exec(text);
    if(!part)return null;
    const raw=part[1],n=number(part[2]);
    // Bare “两人撤离” is ambiguous without the status cue.
    if(!/(?:打开|开启|开放|开了|启动|确认|提示|显示|有|已|成功|完成|撤了|走了|撤离了|撤走|撤出)/.test(raw))return null;
    return {raw,n,own:/我们|我方|咱们/.test(raw),another:/又|另外|新增/.test(raw)};
  }
  function makeEvents(text,raw,prior,meta,places=null){
    if(!Array.isArray(raw))return [];
    const output=[],previous=prior.priorEvents||[],knownGroups=prior.groups||[];
    for(const value of raw.slice(0,12)){
      if(!value||!kinds.includes(value.kind)||typeof value.sourceText!=='string'||!value.sourceText.trim())continue;
      const sourceText=value.sourceText,span=text.indexOf(sourceText);
      if(span<0)continue;
      const before=text.slice(0,span),prefix=before.slice(Math.max(...[...'，,。！？!?；;\n'].map(c=>before.lastIndexOf(c)))+1);
      const whole=prefix+sourceText;
      if(['remaining_snapshot','opening_snapshot'].includes(value.kind)&&
        /(?:死亡|死了|击杀|撤离|阵亡|淘汰|减员|撤走|损失)(?:人数)?(?:了|为|是|共|有)*[零一二两三四五六七八九十0-9]+/.test(whole)&&
        !/(?:还剩|剩余|在场|存活|开局|开场)(?:人数)?(?:为|是|共|有)*[零一二两三四五六七八九十0-9]+/.test(whole))continue;
      // A local callout about seats / people by the vehicle is not a global snapshot.
      if(value.kind==='remaining_snapshot'&&!globalCue.test(whole)&&/丢包(?:车|撤离车|撤离点|点)[^。！？!?；;\n]*$/.test(before))continue;
      let status=enumValue(value.status,['confirmed','uncertain','negated','planned','query'],'uncertain');
      const operation=enumValue(value.operation,['new','repeat','update','correct','unknown'],'unknown');
      if(/(?:可能|好像|疑似|不确定|估计|大概|应该)/.test(whole)&&status==='confirmed')status='uncertain';
      if(/(?:吗|么|是不是|有没有)$/.test(sourceText)||/^[？?]/.test(text.slice(span+sourceText.length)))status='query';
      if(/(?:准备|打算|计划|要去)/.test(whole)&&status==='confirmed'&&lossKinds.includes(value.kind))status='planned';
      if(/(?:没(?:有)?(?:撤|走|死|杀|灭|成功)|未(?:撤|走|死|淘汰)|不是)/.test(whole)&&operation!=='correct'&&lossKinds.includes(value.kind))status='negated';
      const implicitTeam=typeof value.place==='string'&&value.place.length&&sourceText.includes(value.place+'队')&&/(?:灭了|灭掉|打掉|杀了)/.test(sourceText);
      const nums=numbers(sourceText),readCount=key=>value[key]==null?null:validCount(value[key])&&(nums.includes(value[key])||key==='teams'&&value[key]===1&&(/(?:整队|全队|这队|那队)/.test(sourceText)||implicitTeam))?value[key]:undefined;
      const people=readCount('people'),teams=readCount('teams'),boxes=readCount('boxes');
      if([people,teams,boxes].includes(undefined))continue;
      if(value.kind==='death_box'&&(boxes===null||people!==null&&!/(?:玩家|个人|人)/.test(sourceText)))continue;
      if(['team_eliminated','team_extract'].includes(value.kind)&&(teams===null||implicitTeam&&teams!==1||
        people!==null&&![...sourceText.matchAll(new RegExp(count+'(?:个?人|名)','g'))].some(match=>number(match[1])===people)))continue;
      if(['extract','eliminated','down','observe_group','move_group','remaining_snapshot','opening_snapshot'].includes(value.kind)&&people===null&&teams===null&&operation!=='correct'&&!(groupKinds.includes(value.kind)&&value.groupRef&&operation==='update'))continue;
      let scope=enumValue(value.scope,['global','local','group','own','unknown'],'local');
      if(groupKinds.includes(value.kind)&&ownSubject.test(whole)&&!/(?:看到|看见|发现|目击|发现了|对面|敌人)/.test(whole))scope='own';
      if(['remaining_snapshot','opening_snapshot'].includes(value.kind)&&scope!=='global'&&!(scope==='unknown'&&unknownSpeaker(meta)))continue;
      if(['remaining_snapshot','opening_snapshot'].includes(value.kind)&&unknownSpeaker(meta)&&!globalCue.test(whole)){scope='unknown';if(status==='confirmed')status='uncertain'}
      if(value.kind==='remaining_snapshot'&&/(?:蓝室|黑室|西大|中控|丢包|宿舍|牢区).{0,12}(?:还剩|还有)/.test(sourceText)&&!/(?:全场|全图|全局)/.test(sourceText))continue;
      const vehicle=value.kind==='extract'&&dropBagReport(text);
      // Only trim trailing ASR punctuation for matching; keep the original quote.
      const vehicleSpan=vehicle&&vehicle.raw.includes(sourceText.replace(/[，,。；;！!\s]+$/g,''));
      const counted=vehicleSpan&&vehicle.n===people&&teams===null&&/撤|走了/.test(sourceText);
      if(vehicleSpan&&!counted)continue;
      if(exitKinds.includes(value.kind)&&status==='confirmed'&&!counted&&!/(?:撤出|撤离了|撤离成功|撤成功|成功撤|撤了|撤走|走了|走掉|走的|走三个|走两个)/.test(sourceText)&&operation!=='correct'&&operation!=='repeat')continue;
      if(exitKinds.includes(value.kind)&&status==='confirmed'&&/(?:往|去|朝|跑向).{0,12}(?:丢包|撤离点|拉闸|飞升)/.test(sourceText)&&!/(?:成功撤|撤离成功|撤成功|撤出了)/.test(sourceText))status='planned';
      if(value.kind==='eliminated'&&status==='confirmed'&&!/(?:死|淘汰|击杀|杀了)/.test(sourceText))continue;
      if(value.kind==='team_eliminated'&&status==='confirmed'&&!/(?:灭|淘汰|杀|打掉)/.test(sourceText))continue;
      if(value.kind==='down'&&!/(?:倒地|打倒|击倒|倒了)/.test(sourceText))continue;
      if(value.kind==='death_box'&&!/(?:盒|装备箱)/.test(sourceText))continue;
      if(groupKinds.includes(value.kind)&&!/(?:人|队|个|名)/.test(sourceText)&&!(value.groupRef&&/(?:他们|那组|这组|刚才)/.test(sourceText)))continue;
      const ref=previous.find(e=>e.id===value.eventRef&&e.seq<meta.seq),group=knownGroups.find(g=>g.id===value.groupRef);
      if(value.eventRef&&!ref||value.groupRef&&!group)continue;
      if(group&&!/(?:刚才|那|他们|这组|这队|同一|另外|剩下|剩余|原来|之前)/.test(sourceText)&&!output.some(e=>e.groupRef===group.id))continue;
      if(ref&&family(ref.kind)!==family(value.kind))continue;
      if(ref&&value.place&&ref.place&&value.place!==ref.place&&['correct','repeat'].includes(operation)&&!/(?:说错地点|位置不是|改成)/.test(sourceText))continue;
      if(operation==='correct'&&(!ref||!/(?:纠正|更正|说错|不是|其实|没有|没(?:有)?撤成功|只有|一共|总共)/.test(sourceText)&&value.kind!=='death_box'))continue;
      if(operation==='update'&&!group&&!ref)continue;
      const readPlace=key=>{
        const p=value[key];if(typeof p!=='string'||!p||p.length>24)return null;
        if(places&&!places.some(v=>v===p))return null;
        return text.includes(p)||group?.place===p||group?.to===p||ref?.place===p?p:null;
      };
      const place=readPlace('place'),from=readPlace('from'),to=readPlace('to');
      const normalized=s=>s.replace(/[\s。！？!?，,]/g,'').replace(/(?:了|个|个人)/g,'').replace(new RegExp(count,'g'),v=>String(number(v)));
      const duplicate=lossKinds.includes(value.kind)?[...previous,...output].find(e=>e.kind===value.kind&&normalized(e.sourceText)===normalized(sourceText)&&e.status===status&&e.people===people&&e.teams===teams&&e.boxes===boxes):null;
      const possibleOverlap=lossKinds.includes(value.kind)&&!newBatch.test(sourceText)&&previous.some(e=>family(e.kind)===family(value.kind)&&(e.place===place||!e.place||!place)&&e.status==='confirmed');
      let relation=enumValue(value.relation,['distinct','same','overlap_unknown'],'overlap_unknown');
      if(possibleOverlap&&!ref||groupKinds.includes(value.kind)&&!group&&knownGroups.some(g=>g.active)&&!newGroup.test(sourceText))relation='overlap_unknown';
      const index=output.length,id='p-'+meta.seq+'-'+span+'-'+value.kind;
      if(output.some(e=>e.id===id))continue;
      let groupId=null;
      if(groupKinds.includes(value.kind)&&scope!=='own'&&!group){
        const similar=knownGroups.find(g=>g.active&&(g.place===place||g.place===from||g.to===to&&to)&&g.remaining===people);
        groupId=similar&&!newGroup.test(sourceText)?similar.id:'pg-'+meta.seq+'-'+span;
      }
      const event={id,matchId:meta.matchId,inputId:meta.inputId,seq:meta.seq,span,index,at:meta.at,source:meta.source||'typed',speaker:meta.speaker,sourceKey:meta.sourceKey,kind:value.kind,sourceText,status,
        operation:duplicate&&operation!=='correct'?'repeat':operation,people,teams,boxes,scope,place,from,to,
        arrival:enumValue(value.arrival,['en_route','arrived','unknown'],'unknown'),direction:typeof value.direction==='string'&&sourceText.includes(value.direction)?value.direction:null,
        eventRef:ref?.id||duplicate?.id||null,groupRef:group?.id||null,groupId,relation:duplicate?'same':relation,snapshotTiming:enumValue(value.snapshotTiming,['current_after_reported_events','before_following_events','unknown'],'unknown')};
      if(deathKinds.includes(event.kind))event.credit=credit(event);
      output.push(event);
    }
    return output;
  }
  function acceptModel(text,previous,raw,meta={},requestContext=null,places=null){
    const source=sourceOptions(text,previous,meta),prior=requestContext||context(previous,source.seq);
    if(prior.matchId&&prior.matchId!==source.matchId)return {events:[],state:normalize(previous),messages:[]};
    const events=makeEvents(text,raw,prior,source,places).filter(e=>!normalize(previous).events.some(p=>p.inputId===e.inputId&&p.kind===e.kind&&p.span===e.span));
    const state=merge(previous,events,source);
    return {events,state,messages:messagesFor(events,state),meta:source};
  }
  const labels={extract:'确认撤离',team_extract:'确认整队撤离',eliminated:'确认淘汰',team_eliminated:'确认灭队',down:'倒地（未确认死亡）',death_box:'死亡盒观察',opening_snapshot:'开局口述',remaining_snapshot:'剩余口述',observe_group:'观察到',move_group:'动向'};
  function messagesFor(events,state){
    const messages=[];
    for(const e of events){
      if(e.kind==='query')continue;
      const qty=e.boxes!==null?e.boxes+' 个盒子':e.people!==null?e.people+' 人':e.teams!==null?e.teams+' 队':'';
      const prefix=e.operation==='repeat'?'重复报点，未重复计数':e.operation==='correct'?'已纠正':e.status!=='confirmed'?'待确认':e.scope==='own'&&groupKinds.includes(e.kind)?'小队位置报告':labels[e.kind];
      messages.push([e.place||e.from,prefix,qty,e.kind==='move_group'&&e.to?(e.arrival==='arrived'?'已到 ':'往 ')+e.to:''].filter(Boolean).join(' '));
    }
    if(events.length){const a=estimate(state);messages.push('场内人数 '+a.people+(a.peopleReported?'（口述）':'（估算）')+' · 队伍 '+a.teams+' · '+a.basis)}
    return messages;
  }
  function apply(text,previous,meta={}){
    const source=sourceOptions(text,previous,meta),prior=context(previous,source.seq,text,true),raw=[],handled=[];
    const clauses=String(text).split(/[，,。！？!?；;\n]+/).map(v=>v.trim()).filter(Boolean);
    let guns=null;
    const add=(original,kind,attrs={})=>{raw.push({kind,sourceText:original,status:'confirmed',operation:'new',scope:'local',relation:'distinct',...attrs});handled.push(original)};
    const exits='(丢包|拉闸|直升机|飞升|火箭|撤离)';
    const vehicle=dropBagReport(text);
    if(vehicle){
      const same=effective(prior.priorEvents).filter(e=>e.kind==='extract'&&e.status==='confirmed'&&e.place==='丢包'&&(e.scope==='own')===vehicle.own);
      const correction=/更正|纠正/.test(text)&&same.length===1;
      const priorExit=correction?same[0]:!vehicle.another&&same.find(e=>e.people===vehicle.n);
      add(vehicle.raw,'extract',{place:'丢包',scope:vehicle.own?'own':'local',people:vehicle.n,
        ...(priorExit?{operation:correction?'correct':'repeat',relation:'same',eventRef:priorExit.id}:{})});
    }
    const correction=text.match(new RegExp('(?:刚才|刚刚|纠正|更正).*?'+exits+'.*?不是(?:走了?|撤了?|撤离了?)?'+count+'(?:个?人?|个人)?[，,、]?是(?:走了?|撤了?)?'+count+'(?:个人|个|人)?(?:了)?'));
    if(correction&&!/[？?]$/.test(text)){
      const matching=effective(prior.priorEvents).filter(e=>exitKinds.includes(e.kind)&&e.place===correction[1]&&e.people===number(correction[2]));
      const ref=matching.length===1?matching[0]:null;
      if(ref){add(correction[0],ref.kind,{people:number(correction[3]),place:ref.place,operation:'correct',relation:'same',eventRef:ref.id});}
    }
    for(const original of clauses){
      if(handled.some(h=>h.includes(original)))continue;
      const s=original.replace(/\s/g,'');
      if(!/(?:蓝室|黑室|西大|中控|丢包|宿舍|牢区)/.test(s)&&(/(?:还剩|还有|剩余|剩下|剩)(?:多少|几)(?:个?人|个人|支?队伍?|堆人|队人)/.test(s)||/^(?:帮我)?(?:估算|算一下|看看|看一下)(?:剩余)?(?:人数|队伍|剩余人数)$/.test(s)||/现在一共可能还有多少个人/.test(s))){
        add(original,'query',{status:'query',scope:'global'});continue;
      }
      if(/(?:可能|估计|大概|好像|如果|要是|没有|没剩|多少|几|不是)/.test(s)||/[？?]/.test(text.slice(text.indexOf(original)+original.length,text.indexOf(original)+original.length+1)))continue;
      let match=s.match(new RegExp('^(?:刚刚|刚才|现在|已经|这把|本局)?(?:又)?'+exits+'(?:撤离)?(?:点)?(?:刚刚|刚才|已经)?(?:又)?(?:走了|撤走了|撤了|撤离了|走掉了|成功撤离|撤出去了)'+count+'(?:个人|个|人|支队伍|支队|队伍|队)?(?:了)?$'));
      let place,qty;
      if(match){place=match[1];qty=number(match[2])}
      else{match=s.match(new RegExp('^(?:刚刚|刚才|刚有|又有|又)?'+count+'(?:个)?(?:人)?(?:已经)?(?:从)?'+exits+'(?:撤离点)?(?:成功)?(?:走了|撤离了|撤了|撤出去了)$'));if(match){qty=number(match[1]);place=match[2]}}
      if(match&&validCount(qty)){
        const whole=/(?:队伍|支队|队)$/.test(s),kind=whole?'team_extract':'extract';
        const same=effective(prior.priorEvents).find(e=>e.kind===kind&&e.status==='confirmed'&&e.place===place&&e.scope!=='own'&&(whole?e.teams:e.people)===qty);
        const distinct=/(?:又|另外|新的一)/.test(s);
        if(same&&!distinct&&dropBagReport(same.sourceText)){
          add(original,kind,{[whole?'teams':'people']:qty,place,relation:'same',operation:'repeat',eventRef:same.id});continue;
        }
        add(original,kind,{[whole?'teams':'people']:qty,place,relation:same&&!distinct?'overlap_unknown':'distinct',operation:same&&!distinct?'unknown':'new'});continue;
      }
      match=s.match(new RegExp('^(?:本人[:：])?(?:(?:我|我们)(?:在里面|在这|目前|现在)?|(?:地上|里面|盒子里|这些盒子里|这里|这边))(?:一共|总共)?(?:有|捡到|捡了|捡到了|拿了|拿到|看到)?'+count+'把枪(?:了)?$'));
      if(match){if(!unknownSpeaker(source)||/^(?:地上|盒子里|这些盒子里)/.test(s))guns=number(match[1]);handled.push(original);continue}
      const patterns=[
        ['opening_snapshot','people','^(?:我们)?(?:这把|这局)?(?:开局|全场开局|初始)(?:一共|总共|有)?'+count+'个?人(?:了)?$','global'],
        ['opening_snapshot','teams','^(?:这把|这局)?(?:开局|初始)(?:一共|总共|有)?'+count+'(?:支|个)?队(?:伍)?(?:了)?$','global'],
        ['remaining_snapshot','people','^(?:现在|目前|这把|这局)?(?:全场|全图)?(?:一共|总共)?(?:还剩|剩余|剩下|还有)'+count+'(?:个)?人(?:了)?$','global'],
        ['remaining_snapshot','teams','^(?:现在|目前|这把|这局)?(?:全场|全图)?(?:一共|总共)?(?:还剩|剩余|剩下|还有)'+count+'(?:支|个)?队(?:伍)?(?:了)?$','global'],
        ['death_box','boxes','^(?:我们)?(?:现在|目前)?(?:地上|地面上|这里|这边|里面)(?:一共|总共)?(?:有|发现|看到)?'+count+'个?(?:死亡盒子|死亡盒|玩家盒子|盒子|盒|装备箱)(?:了)?$','local'],
        ['eliminated','people','^(?:我们|场上|全图|现在)?(?:一共|总共|已经|刚刚|刚|又)?(?:淘汰|击杀|杀了|死了|淘汰了|击杀了|补死了?)'+count+'(?:个人|个|人)(?:了)?$','local'],
        ['team_eliminated','teams','^(?:我们|场上|全图|现在)?(?:一共|总共|已经)?(?:灭了|灭掉了|杀了|打掉了|淘汰了)'+count+'(?:支|个)?队(?:伍)?(?:了)?$','local']
      ];
      for(const [kind,key,pattern,scope] of patterns){
        match=s.match(new RegExp(pattern));if(!match)continue;
        if(kind==='remaining_snapshot'&&!globalCue.test(s)&&/丢包(?:车|撤离车|撤离点|点)[^。！？!?；;\n]*$/.test(text.slice(0,text.indexOf(original))))continue;
        // A larger repeated aggregate box observation replaces the prior count.
        const priorBox=kind==='death_box'?[...prior.priorEvents].reverse().find(e=>e.kind==='death_box'&&!e.place):null;
        const attrs={scope,[key]:number(match[1]),snapshotTiming:'current_after_reported_events'};
        if(priorBox){attrs.operation='correct';attrs.eventRef=priorBox.id;attrs.relation='same'}
        add(original,kind,attrs);break;
      }
    }
    // When a clause is followed by its identity qualifier, leave it for
    // the same turn model so it can establish the correct relation.
    if(/(?:都是新打死的|刚才那|刚才.*?那个|同一批|同一组|另外两个回)/.test(text)&&!correction){
      raw.splice(0,raw.length);handled.splice(0,handled.length);
    }
    const events=makeEvents(text,raw,prior,source),state=merge(previous,events,{...source,guns});
    const messages=messagesFor(events,state);
    if(guns!==null)messages.push('发现枪械 '+guns+' 把');
    return {state,events,meta:{...source,guns},handled,messages,query:events.some(e=>e.kind==='query'),departure:events.some(e=>exitKinds.includes(e.kind)),
      advice:'',complete:clauses.length>0&&(handled.includes(text)||clauses.every(s=>handled.some(h=>h.includes(s))))};
  }
  function requiresModel(text,handled){
    const rest=text.split(/[，,。！？!?；;\n]+/).map(v=>v.trim()).filter(v=>v&&!handled.some(h=>h===v||h.includes(v)));
    return rest.some(v=>/(?:死亡盒|盒子|灭队|灭了|击杀|淘汰|补死|打倒|倒地|死了|还剩.*?(?:人|队)|还有.*?(?:人|队)|[一二两三四五六七八九十0-9]+(?:个?人|支?队)|(?:丢包|撤离|撤出|撤走).*(?:走|撤|[一二两三四五六七八九十0-9])|(?:走|撤|[一二两三四五六七八九十0-9]).*(?:丢包|撤离|撤出|撤走))/.test(v));
  }
  function filterOps(ops,events,text){
    if(!events.length)return ops;
    let residual=text;
    for(const e of events)residual=residual.replace(e.sourceText,'');
    if(!residual.replace(/[\s，,。！？!?；;、]/g,''))return [];
    return ops.filter(op=>{
      if(op.op==='remove')return /(?:撤销|清掉|没枪声|我方开枪|说错)/.test(residual);
      const cues={shot:/枪声|开枪|响了/,steps:/脚步/,team:/我们|全队|本人/,danger:/危险|地雷|手雷/,place:/叫做|命名/,seen:/看到|看见|目击/,ping:/疑似|可能/,move:/往|跑向/};
      return cues[op.kind]?.test(residual);
    });
  }
  return {dropBagReport,start,normalize,valid,apply,merge,estimate,context,groups,acceptModel,filterOps,messagesFor,makeEvents,requiresModel};
})();
if(typeof module!=='undefined')module.exports=battleIntel;
