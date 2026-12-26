'use strict';
// Local rules only accept complete, unambiguous clauses. All other language
// remains available to the model with the already handled clauses identified.
const realtime=(()=>{
  const recognizer=typeof module!=='undefined'?require('./map-speech.js'):(typeof mapSpeech!=='undefined'?mapSpeech:null);
  const locationGuard=typeof module!=='undefined'?require('./scene.js'):mapScene;
  // Resolve only a delimited place slot. Never replace sounds across an entire utterance.
  const placeIndex=new WeakMap();
  const pronunciation=word=>locationGuard.soundKey(word.replace(/[崂捞涝姥]/g,'老')
    .replace(/[散伞叁叄]/g,'三').replace(/[杉山衫]/g,'三')
    .replace(/[舌蛇奢]/g,'舍').replace(/[玛蚂]/g,'码').replace(/[巧荞]/g,'桥')
    .replace(/[事试仕]/g,'室').replace(/[灌贯惯]/g,'罐').replace(/[圆缘袁]/g,'园')
    .replace(/[仲衷盅]/g,'中').replace(/[孔恐]/g,'控').replace(/[峰锋蜂缝]/g,'风'));
  function indexFor(map){
    if(placeIndex.has(map))return placeIndex.get(map);
    const exact=new Map(),sounds=new Map();
    for(const [name,,,,aliases=[]]of map.places)for(const a of [name,...aliases]){
      if(a.length<2||a.length>12)continue;
      for(const [table,k]of [[exact,a],[sounds,pronunciation(a)]]){
        if(!table.has(k))table.set(k,new Set());table.get(k).add(name);
      }
    }
    placeIndex.set(map,{exact,sounds});return {exact,sounds};
  }
  function resolvePlace(map,s,{speech=false,bridge=false}={}){
    const {exact,sounds}=indexFor(map);
    if(exact.has(s))return exact.get(s).size===1?{name:[...exact.get(s)][0],rank:1}:null;
    if(!speech||s.length<2||s.length>12)return null;
    // The bridge variant needs a bridge-specific movement context, never just 峰/缝.
    if(bridge&&map.id==='space-base'&&/^(中[峰锋风缝]|针缝)[乔桥]$/.test(s)&&exact.has('中控桥'))return {name:'中控桥',rank:.82};
    const candidates=sounds.get(pronunciation(s));
    if(candidates?.size!==1)return null;
    const name=[...candidates][0];
    // Rank expresses a rule priority only, not an ASR confidence or calibrated probability.
    return {name,rank:/[山杉衫]/.test(s)||![...s].some(ch=>name.includes(ch)) ? .82 : .9};
  }
  function brickReport(map,raw,prior=false){
    if(map.id!=='space-base')return null;
    const m=raw.replace(/\s/g,'').match(/^(曼德尔砖|曼德砖|砖|钻|转)(?:现在|已经|刚刚|又)?(?:移到|转到|到|跑到|在|刷在|掉在)了?([\u3400-\u9fff]{2,9}?)(?:上面|上|那边|这里|了)?[。!！]*$/);
    if(!m||m[1]==='转'&&!prior||/^[钻转]$/.test(m[1])&&!prior&&!/^(中控|中空|中峰|针缝)桥$/.test(m[2]))return null;
    const hits=recognizer?.candidates(m[2],map)||[];
    const p=resolvePlace(map,m[2],{speech:true,bridge:true})||(hits.length===1&&hits[0].cost<=1?{name:hits[0].name,rank:.88}:null);
    if(!p||p.rank<.8||/出生$/.test(p.name))return null;
    return '砖在'+p.name;
  }

  function create(map,sceneFactory,now,snapshot=[]){
    const anchors=[];
    map.places.forEach(([name,x,y,,aliases=[]],index)=>{
      anchors.push({name,pos:[x,y],aliases:[name,...aliases],index});
    });
    const lookup=new Map();
    for(const anchor of anchors)for(const alias of anchor.aliases)lookup.set(alias,anchor);
    const names=[...lookup.keys()].sort((a,b)=>b.length-a.length)
      .map(s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('|');
    const numeral='(?:[1-9]|[12][0-9]|30|[一二两三四五六七八九十])';
    const floor='(?:[Bb][1-5]|'+numeral+'[Ff楼层]|(?:地下|负)'+numeral+'[楼层])';
    const point='('+names+')'+'('+floor+')?';
    const rules=[
      ['team',new RegExp('^(?:我们|咱们|全队|本人[:：]?我?)(?:现在|刚刚|已经)?(?:在|活在|活|到|到了|走到|跑到|转到|进到|到达|抵达|来到|进入|出生在|出生于)'+point+'(?:了)?$')],
      ['shot',new RegExp('^'+point+'(?:有枪声|有开枪声|响了|开枪了|有枪响|枪响|枪声)$','i')],
      ['steps',new RegExp('^'+point+'(?:有脚步|有脚步声|脚步|脚步声)$')],
      ['clear',new RegExp('^(?:刚刚|刚才)?'+point+'(?:是我开的(?:枪)?|是我打的|是我们开的(?:枪)?)$')],
      ['clear',new RegExp('^(?:清掉|撤销|删除|清除)'+point+'(?:的)?枪声$')],
      ['ignore',new RegExp('^'+point+'(?:没枪声|没有枪声|没脚步|没有脚步)$')]
    ];
    const labels={team:'我方',shot:'枪声',steps:'脚步',danger:'有人'};
    function parseFloor(value){
      if(!value)return undefined;
      const negative=/^(?:B|地下|负)/i.test(value);
      const digits=value.replace(/^(?:B|地下|负)/i,'').replace(/[F楼层]$/i,'');
      const chinese='一二三四五六七八九十'.indexOf(digits)+1;
      const n=digits==='两'?2:chinese||Number(digits);
      if(!Number.isInteger(n)||n<1||n>30||(negative&&n>5))return undefined;
      return negative?-n:n;
    }
    // Only a complete report can be promoted here. Never infer from a history title.
    const pronunciations=new Map(),exact=new Map();
    for(const a of anchors)for(const alias of a.aliases){
      if(alias.length<2)continue;
      for(const [table,key] of [[exact,alias],[pronunciations,locationGuard.soundKey(alias)]]){
        const set=table.get(key)||new Set();set.add(a);table.set(key,set);
      }
    }
    function lookupReport(raw,asr){
      const set=exact.get(raw)||(asr&&pronunciations.get(locationGuard.soundKey(raw)));
      if(set?.size!==1)return null;
      const a=[...set][0];
      if(!a.aliases.some(s=>s.length===raw.length&&Array.from(s).filter((ch,i)=>ch!==raw[i]).length<=1))return null;
      return a;
    }
    const positive=new RegExp('^(?:本人[:：])?(?:现在|目前|刚刚)?([\\u3400-\\u9fffA-Za-z0-9]{2,12}?)('+floor+')?(?:这边|那里|那边)?(?:[，,])?((?:(?:我|我们|本人[:：]我?)?(?:也|刚刚|刚)?(?:听到|听见|看到|看见|发现)了?)?(?:有)?(?:枪声|枪响|响枪|开枪声|脚步声|脚步)|(?:是)?(?:有人|有敌人|有仁|友人)(?:的|了)?)$','i');
    const spawn=/^(?:本人[:：])?(?:这一?[把局]|本局|开局)(?:本人[:：])?(?:我们|我|咱们|我方|全队)?(?:复?活(?:的|在)?(?:是)?|获得)([\u3400-\u9fffA-Za-z0-9]{2,12})$/;
    function gameClause(raw,meta,allowTeam){
      const speech=meta?.source==='microphone'&&meta.speaker==='self';
      if(!meta||!raw||raw.length>60||meta.late||/[?？吗呢吧]|没|别标|队友|自家|上把|上局|刚才|听说|不|准备|假如|如果|可能|似乎|好像|据说|他说|有人说/.test(raw))return;
      const s=raw.replace(/^本人[:：]/,'');
      const clean=s.replace(/^(?:现在|目前|刚刚)/,'');
      const self=clean.match(/^(?:我们|我|咱们|我方|全队)(?:现在|目前|已经|刚刚)?(?:到了?|到达|抵达|走到|在|进了)(.{2,10}?)(?:了)?$/);
      if(self&&speech&&allowTeam){
        const p=resolvePlace(map,self[1],{speech});
        if(!p||p.rank<.8||/出生$/.test(p.name))return;
        const anchor=lookup.get(p.name);
        if(p.rank<.9){
          const old=current.context().find(x=>x.id==='self-provisional');
          if(!old||old.label!==p.name+'待核')return {kind:'ping',anchor,provisional:true,clause:raw,rank:p.rank};
        }
        return {kind:'team',anchor,clause:raw,rank:p.rank};
      }
      const m=clean.match(signalPattern);
      if(!m)return;
      let [,loc,level,verb]=m;
      const p=resolvePlace(map,loc,{speech});
      if(!p||p.rank<.8)return;
      if(/一对|有角|有仁|友人|有较|有缴/.test(verb)&&!speech)return;
      if(/一对/.test(verb)&&!/(?:看到|看见|发现|目击|有一对)/.test(verb))return;
      const number=parseFloor(level);
      if(level&&!number)return;
      const kind=/枪/.test(verb)?'shot':/脚|角|较|缴/.test(verb)?'steps':'danger';
      return {kind,anchor:lookup.get(p.name),floor:number,clause:raw,rank:p.rank};
    }
    const signalPattern=new RegExp('^([\\u3400-\\u9fffA-Za-z0-9]{2,12}?)('+floor+')?(?:这边|那边|附近|这里|上面|上)?[，,]?((?:(?:我|我们)?(?:刚刚|刚)?(?:听到|听见|看到|看见|发现|目击)了?)?(?:(?:有|在)?(?:枪声|响枪|枪响|开枪声|开枪|脚步声?)|有(?:脚|角|较|缴)|有仁|友人|(?:有|是有)?(?:一队|一对|1队|壹队|一整队)(?:人|敌人|敌军|敌方干员)?|(?:有)?敌人|有人)(?:了|的)?)$','i');

    function strictReport(text,meta,allowTeam){
      const asr=meta?.source==='microphone';
      const raw=(meta?.rawText||text).trim().replace(/\s/g,'').replace(/[。！!]+$/,'');
      if(!raw||/[？?]|不是|上局|上把|队友|朋友|自己人|我方人|没听到|假如|如果|别标/.test(raw))return;
      if(map.id==='space-base'&&allowTeam&&locationGuard.canOwnPosition(meta||{})){
        // Restrict the clipped verb 发射 to an exact first-person location template.
        const here=raw.match(/^(?:本人[:：])?(?:(?:纠正|不对|更正)[，,]?)?(?:现在|目前)?(?:我们|本人|我方|我|全队|咱们)(?:现在|已经|目前|刚刚)?(?:在|到|到了|到达|抵达|进了)(发射区?|西南码头|航天码头|码头区?)(?:了)?$/);
        if(here){
          const name=here[1].startsWith('发射')?'发射区':'码头',anchor=lookup.get(name);
          if(anchor)return {kind:'team',anchor,clause:text};
          if(name==='码头')return {kind:'areaSelf',anchor:{name},clause:text}
        }
        const start=raw.match(/^(?:本人[:：])?(?:这(?:一)?把|本局|这局|开局)(?:我们|本人|我方|我|全队|咱们)?(火|复活|活|出生)(?:的是|的|在|于)?(.{2,10}?)(?:了)?$/);
        const clock=meta.elapsedMs??now();
        if(start&&clock>=0&&clock<=90000){
          const name=start[2]==='发射'?'发射区':start[2],area=lookupReport(name,asr);
          if(area&&area.name!=='码头'&&(start[1]!=='火'||asr&&meta.speaker==='self')){
            const confirmed=current.context().find(v=>v.kind==='team');
            if(confirmed&&confirmed.label!==area.name)return;
            const anchor=area.name==='发射区'?area:lookup.get(area.name+'出生')||area;
            if(start[1]==='火'&&!confirmed){
              const prior=current.context().find(v=>v.id==='self-provisional'&&v.age<30);
              if(!prior||prior.label!==anchor.name+'待核')return {kind:'ping',anchor,provisional:true,clause:text};
            }
            return {kind:'team',anchor,clause:text}
          }
        }
      }
      const specific=gameClause(raw,meta,allowTeam);
      if(specific)return specific;
      const birth=raw.match(spawn);
      if(birth&&allowTeam&&locationGuard.canOwnPosition(meta||{})&&
        (!raw.includes('获得')||asr&&meta.speaker==='self')){
        const area=lookupReport(birth[1],false);
        if(!area)return;
        const anchor=lookup.get(area.name+'出生')||(/出生$/.test(area.name)?area:null);
        if(anchor)return {kind:'team',anchor,clause:text};
        return;
      }
      const m=raw.match(positive);if(!m)return;
      const [,name,level,verb]=m;
      if(/友人|有仁/.test(verb)&&(!asr||meta.speaker!=='self'))return;
      const anchor=lookupReport(name,asr);if(!anchor)return;
      const floorValue=parseFloor(level);
      if(level&&!floorValue)return;
      const kind=/枪/.test(verb)?'shot':/脚步/.test(verb)?'steps':'danger';
      return {kind,anchor,floor:floorValue,clause:text};
    }
    // Explicit "here" needs a same-speaker, current, confirmed anchor.
    // This is a signal at that anchor, never another self-position operation.
    const here=/^(?:本人[:：])?(?:我(?:们)?(?:刚刚|刚)?(?:听见|听到)了?)?(?:这里|这边|我这儿|我这边)(?:我(?:刚刚|刚)?(?:听见|听到)了?)?(?:有|在)?(枪声|枪响|响枪|开枪声|脚步声?|人)(?:了)?$/;
    function localHere(text,meta,allowTeam,ageMs,parsed){
      if(!allowTeam||!locationGuard.canOwnPosition(meta||{})||meta.late||ageMs<0||ageMs>=45000)return;
      const raw=(meta.rawText||text).trim().replace(/\s/g,'').replace(/[。！!]+$/,'');
      const parts=raw.split(/[，,。；;]/);
      const tail=parts.at(-1).replace(/^(附近|我附近|我们附近)/,'这里');
      const cue=(meta.source==='microphone'?tail.replace(/有(?:角|脚|较|缴)(了?)$/,'有脚步$1'):tail).match(here);
      if(!cue||parts.length>2||/听(?:见|到).*(?:有)?人$/.test(parts.at(-1)))return;
      let anchor,level,team;
      if(parts.length===2){
        const match=parts[0].match(/^(?:本人[:：])?(?:我|我们|咱们|全队)(?:现在|已经)?(?:在|到了|到达)([^。？?!！]+)$/);
        if(!match)return;
        const exactPoint=match[1].match(new RegExp('^'+point+'$'));
        if(!exactPoint)return;
        anchor=lookup.get(exactPoint[1]);level=parseFloor(exactPoint[2]);
        if(!anchor||(exactPoint[2]&&!level))return;
        team={kind:'team',anchor,floor:level,clause:parts[0]};
      }else{
        if(pending.length||parsed.actions.length)return;
        const self=current.context().find(m=>m.kind==='team');
        if(!self||self.uncertain||self.age>=45)return;
        // Server timestamps use wall time. The scene uses the current match clock.
        const captured=now()-ageMs;
        const anchorTime=current.observedAt?.(self.id);
        if(!Number.isFinite(anchorTime)||captured<anchorTime)return;
        const hits=anchors.filter(a=>Math.hypot(a.pos[0]-self.pos[0],a.pos[1]-self.pos[1])<1);
        if(hits.length!==1)return;
        anchor=hits[0];level=self.floor;
      }
      const kind=cue[1]==='人'?'danger':cue[1].startsWith('脚')?'steps':'shot';
      const signal={kind,anchor,floor:level,clause:parts.at(-1)};
      parsed.actions=team?[team,signal]:[signal];
      parsed.teamAllowed=!!team;parsed.needsAI=false;
      parsed.handled=text.split(/[，,。！？!?；;\n]+/).map(s=>s.trim()).filter(Boolean);
    }
    function parse(text){
      const pieces=(text.match(/[^，,。！？!?；;\n]+[！？!?]?/g)||[]).map(s=>s.trim()).filter(Boolean);
      const clauses=pieces.map(s=>s.replace(/[！!？?]$/,'').trim());
      const uncertain=/(?:如果|要是|假如|假设|开玩笑|说错了|别标|假报|别当真|误报)/.test(text);
      const quoted=/(?:[他她]说|队友说|[一二三四1234]号说)/.test(text);
      if(clauses.length===1&&/^(?:如果|要是|假如|假设).+/.test(clauses[0]))
        return {actions:[],handled:clauses,needsAI:false,teamAllowed:false};
      const actions=[],handled=[];
      let cursor=0;
      if(!uncertain){
        for(let i=0;i<clauses.length&&handled.length<12;i++){
          const clause=clauses[i];
          cursor=text.indexOf(clause,cursor)+clause.length;
          // A leading explicit self-report remains authoritative even if a
          // teammate quotation follows. Other mixed quotations use the model.
          if(quoted&&!(i===0&&/^本人[:：]/.test(clause)))continue;
          if(/[?？]$/.test(pieces[i])){handled.push(pieces[i]);continue}
          for(const [kind,pattern] of rules){
            const match=clause.replace(/\s/g,'').match(pattern);
            if(!match)continue;
            if(kind==='team'&&(locationGuard.previousRound(text,cursor)||locationGuard.withdrawnPosition(text,cursor)))break;
            handled.push(clause);
            let anchor=lookup.get(match[1]);
            if(kind==='team'&&/(?:活在|出生在|出生于)/.test(clause))
              anchor=lookup.get(anchor.name+'出生')||anchor;
            const level=parseFloor(match[2]);
            if(match[2]&&!level){handled.pop();break}
            if(kind==='ignore')actions.push({kind:clause.includes('枪声')?'ignoreShot':'ignoreSteps',anchor,floor:level});
            else actions.push({kind,anchor,floor:level,clause});
            break;
          }
        }
      }
      const teamAllowed=!uncertain&&clauses.some((s,i)=>
        (!quoted||(i===0&&/^本人[:：]/.test(s)))&&!/[?？]$/.test(pieces[i])&&
        /^(?:我们|咱们|全队|本人[:：]?我?)(?:现在|刚刚|已经)?(?:在|活在|活|到|走到|跑到|转到|进到|抵达|来到|进入|出生)/.test(s));
      return {actions,handled,needsAI:handled.length!==clauses.length||!clauses.length,teamAllowed};
    }
    function samePoint(item,anchor){
      const distance=Math.hypot(item.pos[0]-anchor.pos[0],item.pos[1]-anchor.pos[1]);
      return distance<1||(distance<=24&&anchor.aliases.some(alias=>item.label.includes(alias)));
    }
    function sightStatus(op,text){
      const clauses=(text.match(/[^，,。！？!?；;\n]+[！？!?]?/g)||[]).map(s=>s.trim()).filter(Boolean);
      const relevant=[];
      for(const clause of clauses){
        const mentioned=anchors.filter(anchor=>anchor.aliases.some(alias=>alias&&clause.includes(alias)));
        if(!mentioned.length){
          // A standalone explicit observation may use a temporary, model-resolved place.
          if(clauses.length===1)relevant.push(clause);
          continue;
        }
        const matches=mentioned.some(anchor=>
          (typeof op.at?.ref==='string'&&anchor.aliases.includes(op.at.ref))||
          (Array.isArray(op.at)&&op.at.length===2&&Math.hypot(op.at[0]-anchor.pos[0],op.at[1]-anchor.pos[1])<=24&&
            anchor.aliases.some(alias=>alias&&op.label?.includes(alias))));
        if(matches)relevant.push(clause);
      }
      const denied=s=>/(?:没(?:有)?(?:看|见|目击)|未(?:曾)?(?:看|见|目击)|不是|[?？]|吗|么)/.test(s);
      const uncertain=s=>/(?:不确定|未确认|好像|似乎|可能|疑似|大概|应该|如果|要是|假如)/.test(s);
      if(relevant.some(s=>/(?:看见|看到|目击|亲眼)/.test(s)&&!denied(s)&&!uncertain(s)))return 'confirmed';
      if(relevant.length&&relevant.every(denied))return 'denied';
      return 'uncertain';
    }
    let eventClock=0,committed=sceneFactory(map,()=>eventClock),pending=[],serial=0;
    // Restore the last snapshot when returning from the local map reference.
    // Reapply through the normal scene validator, preserving report ages.
    const old=Array.isArray(snapshot)?snapshot.filter(v=>v&&!v.id?.startsWith('pg-')&&Number.isInteger(v.age)&&v.age>=0).slice(0,64).sort((a,b)=>b.age-a.age):[];
    let restored=0;
    for(const item of old){
      if(item.id==='self-provisional'&&(!(item.ttl>0)||item.age>=30))continue;
      if(item.kind!=='team'&&item.kind!=='place'&&!(item.ttl>0))continue;
      eventClock=now()-item.age*1000;
      const ttl=item.ttl===undefined?120:Math.max(1,Math.min(120,Math.ceil(item.age+item.ttl)));
      committed.patch(++restored,[{op:'put',id:item.id,kind:item.kind,label:item.label,at:item.pos,to:item.to,
        uncertain:item.uncertain,floor:item.floor,ttl}]);
    }
    eventClock=now();serial=Math.ceil(restored/32);
    let current=committed.fork(now),populationGroups=[];
    function overlay(base){
      let composed=base.fork(now),step=serial*32+32;
      for(const group of populationGroups){
        if(!group.active||group.remaining===0)continue;
        const anchor=lookup.get(group.place),target=lookup.get(group.to);
        if(!anchor)continue;
        const age=Math.max(0,Date.now()-group.at),born=now()-age;
        if(age>=120000)continue;
        const moving=!!target&&group.arrival==='en_route';
        const layer=composed.fork(()=>born);
        const size=group.remaining===null?(group.teams===null?'一组':group.teams+'队'):group.remaining+'人';
        layer.patch(step++,[{op:'put',id:group.id,kind:moving?'move':group.status==='confirmed'?'seen':'ping',label:(size+(moving?'往'+target.name:anchor.name)).slice(0,12),
          at:anchor.pos,...(moving?{to:target.pos}:{}),uncertain:group.status!=='confirmed'||moving,ttl:120}],{manageCapacity:true});
        composed=layer.fork(now);
      }
      return composed;
    }
    function setPopulationGroups(groups){populationGroups=groups;refresh()}
    function applyLocal(scene,job){
      job.ambiguous=false;
      job.outcomes=[];
      let step=job.id*32;
      for(const action of job.actions){
        const {kind,anchor,floor}=action;
        const outcome={...action,status:'ignored',count:0};
        job.outcomes.push(outcome);
        if(kind==='areaSelf'){
          const old=scene.context().filter(v=>v.kind==='team'||v.id==='self-provisional');
          if(old.some(v=>scene.observedAt(v.id)>job.observedAt))continue;
          if(old.length)scene.patch(step++,old.map(v=>({op:'remove',id:v.id})),{observedAt:job.observedAt});
          outcome.status='areaOnly';continue
        }
        if(action.provisional){
          if(scene.context().some(v=>v.kind==='team'&&(!action.rank||v.label===anchor.name||scene.observedAt(v.id)>job.observedAt)))continue;
          const ok=scene.patch(step++, [{op:'put',id:'self-provisional',kind:'place',at:anchor.pos,label:anchor.name+'待核',uncertain:true,ttl:30}],{observedAt:job.observedAt});
          outcome.status=ok?'provisional':'rejected';continue
        }
        if(kind==='ignoreShot'||kind==='ignoreSteps')continue;
        const actual=kind==='clear'?'shot':kind;
        if(scene.context().some(v=>v.kind===actual&&(kind==='team'||samePoint(v,anchor))&&eventClock-v.age*1000>job.observedAt+1000))continue;
        let existing=scene.context().filter(v=>v.kind===actual&&samePoint(v,anchor)&&
          (kind==='clear'&&floor===undefined||v.floor===floor));
        if(kind==='clear'){
          const exact=existing.filter(v=>Math.hypot(v.pos[0]-anchor.pos[0],v.pos[1]-anchor.pos[1])<1);
          if(exact.length&&new Set(exact.map(v=>v.floor)).size===1)existing=exact;
          else if(existing.length>1){job.ambiguous=true;outcome.status='ambiguous';continue}
          outcome.status=existing.length?'removed':'unmatched';
          outcome.count=existing.length;
        }
        const ops=existing.map(v=>({op:'remove',id:v.id}));
        if(kind==='team'&&scene.context().some(v=>v.id==='self-provisional'))ops.push({op:'remove',id:'self-provisional'});
        if(kind!=='clear'&&!existing.length&&scene.context().length>=64){
          const active=scene.context(),expendable=active.filter(v=>v.kind!=='team'&&v.kind!=='place').sort((a,b)=>b.age-a.age)[0]||active.find(v=>v.kind!=='team');
          if(expendable)ops.push({op:'remove',id:expendable.id});
        }
        if(kind!=='clear')ops.push({op:'put',id:'local-'+kind+'-'+anchor.index+(floor?'-f'+floor:''),
          kind,at:anchor.pos,floor,label:(kind==='team'?anchor.name:anchor.name+(action.combat?'交战':labels[kind])).slice(0,6)});
        // Remove duplicates in bounded chunks before updating the one canonical marker.
        while(ops.length>12)scene.patch(step++,ops.splice(0,12),{observedAt:job.observedAt});
        if(ops.length){
          const ok=scene.patch(step++,ops,{observedAt:job.observedAt});
          if(!ok)outcome.status='rejected';
          else if(kind!=='clear')outcome.status='marked';
        }
      }
    }
    function applyAI(scene,job){
      if(!job.ops)return {ok:true,changed:[]};
      const at=job.id*32+31;
      const trial=scene.fork(()=>eventClock);
      if(!trial.patch(at,job.ops,{manageCapacity:true,observedAt:job.observedAt,modelLocation:job.locationContext}))return {ok:false,changed:[]};
      const candidate=new Map(trial.context().map(v=>[v.id,v]));
      const before=new Map(scene.context().map(v=>[v.id,v]));
      const guarded=job.actions;
      const localTeam=guarded.some(action=>action.kind==='team');
      const conflict=v=>v&&guarded.some(({kind,anchor,floor})=>{
        const actual=kind==='clear'||kind==='ignoreShot'?'shot':kind==='ignoreSteps'?'steps':kind;
        return actual===v.kind&&samePoint(v,anchor)&&
          ((kind==='clear'||kind.startsWith('ignore'))&&floor===undefined||v.floor===floor);
      });
      const keep=job.ops.filter(op=>{
        const previous=before.get(op.id),next=candidate.get(op.id);
        if((!job.teamAllowed||localTeam)&&(op.kind==='team'||previous?.kind==='team'||next?.kind==='team'))return false;
        return !conflict(previous)&&!conflict(next);
      });
      // A model may use an ID that duplicated one of the local marks as a
      // relative reference. Preserve the derived coordinate without its duplicate.
      const discarded=new Set(job.ops.filter(op=>op.op==='put'&&!keep.includes(op)&&conflict(candidate.get(op.id))).map(op=>op.id));
      function remap(at){
        if(typeof at?.ref!=='string'||!at.ref.startsWith('@'))return at;
        const id=at.ref.slice(1);
        if(!discarded.has(id)||before.has(id))return at;
        const pos=candidate.get(id)?.pos;
        return pos?[pos[0]+(at.dx||0),pos[1]+(at.dy||0)]:at;
      }
      const adjusted=keep.map(op=>op.op==='put'?{...op,at:remap(op.at),...(op.to?{to:remap(op.to)}:{})}:op);
      return {ok:scene.patch(at,adjusted,{manageCapacity:true,observedAt:job.observedAt,modelLocation:job.locationContext}),changed:adjusted};
    }
    function apply(scene,job){
      eventClock=job.at;
      applyLocal(scene,job);
      return applyAI(scene,job);
    }
    function refresh(){
      while(pending.length&&pending[0].done)apply(committed,pending.shift());
      const preview=committed.fork(()=>eventClock);
      for(const job of pending)apply(preview,job);
      current=overlay(preview);
    }
    // A fresh spoken correction can revise the opening. A conflicting
    // unconfirmed report may suggest one point, never silently relocate.
    function openingReport(meta,allowTeam,observed,previous){
      if(!allowTeam||!meta||meta.source!=='microphone'||meta.speaker!=='self'||meta.late||
         !Number.isFinite(meta.elapsedMs)||meta.elapsedMs<0||meta.elapsedMs>90000)return;
      const raw=String(meta.rawText||'').trim().replace(/\s/g,'').replace(/[。！!]+$/,'');
      const r=raw.match(/^(?:本人[:：])?((?:(?:不对|纠正|更正|口误|刚才报错了?|我说错了?|报错了?)[，,]?)+)?(?:我们|我方|我|咱们)?(?:这(?:一)?把|本局|这局|开局)(?:我们|我方|我|咱们)?(火|活|复活|出生|刷)(?:的是|的|在|于|了)?[，,]?([\u3400-\u9fff1-9]{2,10}?)(?:了|啊|呀)?$/);
      if(!r)return;
      const word=map.id==='space-base'&&r[3]==='发射'?'发射区':r[3];
      const hits=recognizer?.candidates(word,map)||[];
      const ref=lookupReport(word,true)||(hits.length===1&&hits[0].cost<=1?lookup.get(hits[0].name):null);
      if(!ref||ref.name==='码头'||/撤|飞升|丢包/.test(ref.name))return;
      const at=current.context(),old=at.find(x=>x.kind==='team'),proposal=at.find(x=>x.id==='self-provisional'&&x.age<30);
      const base=x=>x.replace(/(?:出生|复活点)$/,'');
      const same=old&&base(old.label)===base(ref.name);
      const anchor=same?lookup.get(old.label)||ref:previous?.kind==='team'&&base(previous.anchor.name)===base(ref.name)?previous.anchor:ref;
      if(old&&current.observedAt(old.id)>observed||proposal&&current.observedAt(proposal.id)>observed)return;
      const conflict=old&&!same?old.label:null;
      const repeat=proposal&&base(proposal.label.replace(/待核$/,''))===base(anchor.name)&&observed>current.observedAt(proposal.id);
      const suggested=!same&&!r[1]&&!repeat&&(conflict||r[2]==='火');
      return {kind:suggested?'ping':'team',anchor,clause:raw,spawn:true,
        revision:!!(r[1]||conflict&&repeat),provisional:!!suggested,conflict,rank:suggested ? .82 : 1};
    }

    function submit(text,{forceAI=false,allowTeam=true,ageMs=0,locationContext=null}={}){
      const parsed=parse(text);
      if(locationContext&&(!locationGuard.canOwnPosition(locationContext)||locationContext.late||ageMs>=45000))allowTeam=false;

      // Read raw ASR with provenance. Keep the original clause for model deduplication.
      localHere(text,locationContext,allowTeam,ageMs,parsed);
      const proof=strictReport(text,locationContext,allowTeam);
      if(proof&&!parsed.actions.length){
        parsed.handled=[text.replace(/[。！？!?]+$/,'')];
        parsed.actions=[proof];parsed.needsAI=false;parsed.teamAllowed=proof.kind==='team';
      }
      // Parse concurrent clear reports atomically. An unmatched clause goes back
      // to the normal path with its original speech, speaker and ordering.
      const parts=locationContext?.rawText?.replace(/\s/g,'').split(/[，,。！!；;]+/).filter(Boolean)||[];
      if(allowTeam&&locationContext?.source==='microphone'&&locationContext.speaker==='self'&&parts.length>=2&&parts.length<=4){
        const batch=parts.map(p=>gameClause(p,locationContext,true));
        if(batch.every(x=>x&&!x.provisional)&&batch.filter(x=>x.kind==='team').length<=1){
          parsed.actions=batch;parsed.needsAI=false;parsed.teamAllowed=batch.some(x=>x.kind==='team');
          parsed.handled=text.split(/[，,。！!；;]+/).map(x=>x.trim()).filter(Boolean);
        }
      }

      if(allowTeam&&recognizer&&(!parsed.actions.length||parsed.needsAI)&&ageMs<45000){
        const decoded=recognizer.decode(locationContext?.rawText,map,locationContext,lookup,parseFloor);
        if(decoded&&(!forceAI||decoded.every(a=>['danger','shot','steps'].includes(a.kind)))){
          parsed.actions=decoded;parsed.needsAI=false;
          parsed.teamAllowed=decoded.some(a=>a.kind==='team');
          parsed.handled=text.split(/[，,。！!；;]+/).map(x=>x.trim()).filter(Boolean);
        }
      }
      const opening=openingReport(locationContext,allowTeam,now()-Math.max(0,ageMs),proof);
      if(opening){
        parsed.actions=[opening];parsed.needsAI=false;parsed.teamAllowed=opening.kind==='team';
        parsed.handled=text.split(/[，,。！？!?；;]+/).map(v=>v.trim()).filter(Boolean);
      }
      if(!allowTeam){
        parsed.actions=parsed.actions.filter(action=>action.kind!=='team');
        parsed.handled=parsed.handled.filter(clause=>!rules[0][1].test(clause.replace(/\s/g,'')));
        parsed.teamAllowed=false;forceAI=true;
      }
      if(forceAI)parsed.needsAI=true;
      const at=now(),observedAt=at-Math.max(0,Number.isFinite(ageMs)?ageMs:0);
      if(at-observedAt>=120000){parsed.actions=[];parsed.needsAI=false;}
      const job={id:++serial,at,observedAt,text,...parsed,allowTeamInput:allowTeam,locationContext:locationContext?{...locationContext,text,events:[]}:null,done:!parsed.needsAI,ops:null};
      pending.push(job);
      refresh();
      return job;
    }
    function contextFor(job){
      if(pending[0]!==job)throw Error('Reports must be analyzed in input order');
      eventClock=job.at;
      const preview=committed.fork(()=>eventClock);
      applyLocal(preview,job);
      return preview.context();
    }
    function resolve(job,ops,{locationEvents=[]}={}){
      if(pending[0]!==job||job.done)return {ok:false,changed:[]};
      if(now()-job.observedAt>=120000){skip(job);return {ok:true,changed:[],locationEvents:[]}}
      eventClock=job.at;
      const preview=committed.fork(()=>eventClock);
      let verified=[],locationRejected=0;
      if(job.locationContext){
        if(now()-job.observedAt>=45000)job.locationContext.late=true;
        verified=locationGuard.locationEvents(map,locationEvents,job.locationContext);
        job.locationContext={...job.locationContext,events:verified};
        const raw=job.locationContext.rawText||job.text;
        const latest=verified.filter(v=>v.allowMark&&v.role==='self'&&['arrived','corrected'].includes(v.state))
          .sort((a,b)=>(b.rawStart??raw.lastIndexOf(b.clause))-(a.rawStart??raw.lastIndexOf(a.clause)))[0];
        if(latest&&job.allowTeamInput){
          const anchor=lookup.get(latest.mentionPlace),previous=job.actions.filter(v=>v.kind==='team').at(-1);
          const previousAt=previous?job.text.lastIndexOf(previous.clause):-1;
          const normalizedAt=Math.max(job.text.lastIndexOf(latest.rawMention),job.text.lastIndexOf(latest.mentionPlace));
          if(anchor&&(!previous||previous.anchor.name!==anchor.name||previous.floor!==(latest.floor??undefined))&&
            (!previous||normalizedAt>=0&&previousAt>=0&&normalizedAt>=previousAt)){
            job.actions.push({kind:'team',anchor,floor:latest.floor??undefined,clause:latest.clause});
          }
          job.teamAllowed=true;
        }
      }
      applyLocal(preview,job);
      if(job.locationContext){
        const grounded=locationGuard.groundedModelOps(map,preview.context(),ops,job.locationContext);
        ops=grounded.ops;locationRejected=grounded.rejected;
      }
      const ownLocationOnly=!job.teamAllowed&&/^(?:我|我们|咱们|全队|本人).{0,16}(?:在|到了|走到|从)/.test(job.text)&&!/(?:敌人|他们|对面|看到|看见|枪声|脚步|目击|危险|[，,。；;])/.test(job.text.replace(/[。！？!?]$/,''));
      job.ops=Array.isArray(ops)?ops.filter(op=>!ownLocationOnly||!['shot','steps','seen','danger','ping','move'].includes(op?.kind)).map(op=>op?.op==='put'&&op.kind!=='team'&&op.kind!=='place'?{...op,ttl:120}:op).flatMap(op=>{
        if(op?.op!=='put'||op.kind!=='seen')return [op];
        const source=sightStatus(op,job.text);
        if(source==='denied')return [];
        return [source==='confirmed'?op:{...op,kind:'ping',uncertain:true}];
      }):ops;
      const result=applyAI(preview,job);
      if(!result.ok)job.ops=null;
      job.done=true;
      refresh();
      return {...result,locationEvents:verified,locationRejected};
    }
    function skip(job){
      job.ops=null;job.done=true;refresh();
    }
    return {submit,resolve,skip,contextFor,setPopulationGroups,scene:()=>current,parse};
  }
  return {create,brickReport,resolvePlace};
})();
if(typeof module!=='undefined')module.exports=realtime;
