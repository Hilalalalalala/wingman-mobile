// Windows-side state. A session is bound to one map and round, not chosen by the model.
const mapScene = (() => {
const syllables=new Map();
for(const group of '蓝篮兰栏 室市式事试视世士是 东冬咚 西吸息希 楼搂漏 二儿耳 老牢劳 桥乔侨瞧 中忠钟种 控空 苏宿素速塑 舍社设射 工公功宫 业叶夜页 军均君 营银赢迎影 核合河和 心新欣星兴 区曲趋去 大搭达 斜鞋协 机鸡肌积基 庄装妆 案岸安按暗 罐灌冠惯 裁才财材 浮福服扶付 力利立丽 花化华 调掉吊 变编遍 行形型刑 正政 泥尼 厂场长 管馆 道到 主住注 雷垒擂 木牧目 酒九久 站战占 码马玛 头投 园员元原圆院 储楚处 藏仓 井径经景京 车扯 英樱应鹰 浴玉遇育娱 集即及级急吉 巴八吧 别鳖 博播波伯 婷庭听停汀厅 坪平评屏 南难 离梨黎 桃陶 库酷 港岗 沙纱杀 后厚候 电殿店甸 皇黄 王网 超朝抄'.split(' ')){
  for(const ch of group)syllables.set(ch,group[0]);
}
const soundKey=text=>Array.from(text,ch=>syllables.get(ch)||ch).join('');
  const kinds=['place','team','shot','steps','seen','danger','ping','move'];
  const weight={team:6,shot:5,steps:5,seen:5,danger:4,move:3,ping:2,place:1};
  const modes={
    normal:{limit:8,labels:5,arrows:2,hz:10},
    lean:{limit:4,labels:2,arrows:0,hz:5}
  };
  const validId=s=>typeof s==='string'&&/^[A-Za-z0-9_-]{1,24}$/.test(s);
  const validPos=v=>Array.isArray(v)&&v.length===2&&v.every(n=>Number.isFinite(n)&&n>=0&&n<512);
  const validText=s=>typeof s==='string'&&/^[\p{L}\p{N} ·_\-]{1,12}$/u.test(s)&&s.trim().length>0;
  const validFloor=f=>Number.isInteger(f)&&f!==0&&f>=-5&&f<=30;
  function floorFromText(text){
    const found=new Set();
    const tokens=text.matchAll(/(?:[Bb]([1-5])(?!\d)|((?:地下|负))(\d{1,2}|[一二两三四五六七八九十])[楼层]|(\d{1,2}|[一二两三四五六七八九十])[Ff楼层])/g);
    for(const token of tokens){
      const raw=token[1]||token[3]||token[4];
      const chinese='一二三四五六七八九十'.indexOf(raw)+1;
      const n=(raw==='两'?2:chinese||Number(raw))*(token[1]||token[2]?-1:1);
      if(validFloor(n))found.add(n);
    }
    return found.size===1?[...found][0]:undefined;
  }
  const ageAt=(v,t)=>Math.min(65535,Math.max(0,Math.floor((t-v.born)/1000)));
  const canOwnPosition=meta=>meta.source==='typed'||meta.source==='microphone'&&meta.speaker==='self';
  function previousRound(text,start){
    // Preserve the original time scope when a model quotes only the location.
    const prefix=text.slice(0,start).replace(/\s/g,'');
    const lastRound=/(?:上(?:一|两|几)?|前(?:一|两|几)?|昨(?:天|晚)?(?:那|这|一)?|之前那)(?:把|局|场|盘)|上一轮|上个回合/;
    const parts=prefix.split(/[，,。！？!?；;\n]+/);
    let past=false;
    for(const part of parts){
      if(lastRound.test(part))past=!/(?:上一?[把局盘场]|前一?[把局盘场]).*(?:本局|新一局|这(?:一)?[把局盘场])/.test(part);
      else if(/(?:这(?:一)?[把局场盘]|本局|新一局|这回|目前|现在|这次)/.test(part))past=false;
    }
    return past;
  }
  // Check the rest of the utterance even if the model returned just the first clause.
  function withdrawnPosition(text,end){
    const suffix=text.slice(end).replace(/\s/g,'');
    const next=suffix.split(/[，,。！？!?；;\n]+/).filter(Boolean);
    for(const part of next){
      if(/^(?:哦|啊|哎|等下|等一下|我|我们|本人[:：]?)*(?:不对|说错|报错|报反|口误|搞错|更正|纠正|其实没|还没到|还没进|没到|没进去|没在|并不在|尚未到|刚才说错)/.test(part))return true;
      if(/^(?:本人[:：]?|我|我们|咱们|全队|自己|人已)(?:现在|已经|刚刚)?(?:在|到|进|走到|跑到)/.test(part))break;
    }
    return false;
  }
  function locationEvents(map,events,meta={}){
    if(!Array.isArray(events))return [];
    const raw=String(meta.rawText||meta.text||''),names=new Set(map.places.map(p=>p[0]));
    return events.slice(0,6).flatMap(value=>{
      if(!value||!['self','teammate','enemy','unknown','none'].includes(value.role)||!['arrived','en_route','observed','history','uncertain','none','corrected'].includes(value.state))return [];
      if(value.state==='none'&&value.mentionPlace===null)return [{...value,normalized:false,allowMark:false,floor:null}];
      if(value.mentionPlace!==null&&!names.has(value.mentionPlace)||typeof value.clause!=='string'||!value.clause||!raw.includes(value.clause)||typeof value.rawMention!=='string'||!value.rawMention||!value.clause.includes(value.rawMention))return [];
      const floor=value.floor==null?null:value.floor;
      if(floor!==null&&(!validFloor(floor)||floorFromText(value.clause)!==floor))return [];
      if(map.id==='space-base'&&value.role==='self'&&value.state==='uncertain'&&/^(?:我|我们|本人|我方)(?:现在)?(?:不在|没在|没到|没有到|不是在)/.test(value.clause))return [{...value,mentionPlace:null,normalized:false,allowMark:false,floor:null,reason:'否定位置，不作为当前候选'}];
      const normalized=names.has(value.mentionPlace)&&value.confidence==='high'&&(value.normalized===true||value.allowMark===true);
      const end=value.rawEnd??raw.lastIndexOf(value.clause)+value.clause.lastIndexOf(value.rawMention)+value.rawMention.length;
      if(value.rawStart!==undefined&&(!Number.isInteger(value.rawStart)||value.rawStart<0||end!==value.rawStart+value.rawMention.length||raw.slice(value.rawStart,end)!==value.rawMention))return [];
      const own=value.role==='self'&&canOwnPosition(meta)&&!meta.late&&!previousRound(raw,end)&&!withdrawnPosition(raw,end)&&['arrived','corrected'].includes(value.state);
      const observed=['enemy','teammate'].includes(value.role)&&value.state==='observed';
      return [{...value,normalized,allowMark:normalized&&value.allowMark===true&&(own||observed),floor}];
    });
  }
  // Population counts have their own validator. Only attach a place to the
  // literal source of that event, never to another speaker's nearby clause.
  function bindPopulationLocations(map,rows,proposals,text,meta){
    const raw=meta.rawText||text;
    const locations=locationEvents(map,meta.events,meta);
    return rows.map(row=>{
      const matches=proposals.filter(p=>p?.kind===row.kind&&p.sourceText===row.sourceText);
      const claim=matches.length===1?matches[0]:null;
      const fragment=row.sourceText;
      const start=Number.isInteger(claim?.sourceStart)?claim.sourceStart:text.indexOf(fragment),end=start+fragment.length;
      const specified=claim?.sourceStart!==undefined||claim?.sourceEnd!==undefined;
      const valid=claim&&Number.isInteger(start)&&start>=0&&text.slice(start,end)===fragment&&
        (specified?claim.sourceStart===start&&claim.sourceEnd===end:start===text.lastIndexOf(fragment));
      const rawStart=raw===text?start:raw.indexOf(fragment);
      const aligned=rawStart>=0&&(raw===text||rawStart===raw.lastIndexOf(fragment));
      function bind(field){
        const place=claim?.[field];
        if(!valid||typeof place!=='string'||!place)return null;
        if(row[field]===place&&(row.groupRef||row.eventRef))return place;
        const own=row.scope==='own';
        const parts=fragment.split(/[，,。！？!?；;\n]+/).filter(Boolean);
        const sameActor=part=>{
          if(own)return !/(?:敌人|敌方|对面|他们)/.test(part);
          if(soundCue.test(part)&&!threatCue.test(part))return false;
          return !ownCue.test(part)||threatCue.test(part)||!['observe_group','move_group'].includes(row.kind);
        };
        const related=locations.filter(e=>aligned&&e.mentionPlace===place&&e.rawStart>=rawStart&&
          e.rawEnd<=rawStart+fragment.length);
        if(!related.length){
          if(row[field]!==place)return null;
          return parts.some(p=>p.includes(place)&&sameActor(p))?place:null;
        }
        const supported=related.some(e=>{
          if(!e.normalized||['history','none'].includes(e.state))return false;
          if(own?e.role==='enemy':['self','teammate'].includes(e.role))return false;
          if(e.state==='en_route'&&field!=='to')return false;
          const offset=e.rawStart-rawStart;
          const part=fragment.slice(0,offset).split(/[，,。！？!?；;\n]/).at(-1)+
            fragment.slice(offset).split(/[，,。！？!?；;\n]/)[0];
          return sameActor(part);
        });
        return supported?place:null;
      }
      return {...row,place:bind('place'),from:bind('from'),to:bind('to'),
        ...(valid?{sourceStart:start,sourceEnd:end}:{})};
    });
  }
  const soundCue=/枪声|枪响|响了|开枪|脚步|脚步声/;
  const threatCue=/敌人|敌方|对面|他们|有(?:个|人|队)|看到|看见|目击|危险|手雷|疑似|可能有人/;
  const ownCue=/^(?:本人[:：]?|我|我们|咱们|全队|队友|[一二三123]号)/;
  const namingCue=/叫做|取名|命名|标成|叫它/;
  const correctionCue=/清掉|撤销|删除|清除|说错|更正|纠正|是我开的|是我们开的|我开的枪|我们开的枪|已撤出|已经撤出/;
  const relativeCue=/这里|那边|那里|刚才|这个点|那个点|前面|后面|我方|本人|他们|这队|这组|原地|当前位置/;
  const offsetCue=/东侧|西侧|南侧|北侧|东头|西头|南头|北头|东端|西端|左边|右边|左侧|右侧|前面|后面|旁边|附近|门口|入口|出口|楼梯|拐角|桥底|桥头|平台|窗边/;
  function groundedModelOps(map,active,ops,meta={}){
    if(!Array.isArray(ops))return {ops:[],rejected:0,events:[]};
    const raw=String(meta.rawText||meta.text||''),text=String(meta.text||raw);
    const events=locationEvents(map,meta.events,meta);
    const anchors=map.places.map(([name,x,y,,aliases=[]])=>({name,pos:[x,y],aliases:[name,...aliases]}));
    const lookup=new Map(anchors.flatMap(a=>a.aliases.map(alias=>[alias,a])));
    const clauses=[...new Set((raw+'\n'+text).split(/[，,。！？!?；;\n]+/).filter(Boolean))];
    function spatial(clause,alias){
      const at=clause.indexOf(alias);
      if(at<0)return false;
      const before=clause.slice(0,at),after=clause.slice(at+alias.length);
      return /(?:在|到|到了|到达|抵达|来到|走到|跑到|进到|进入|往|去|从|朝|靠|看见|看到|目击|发现|盯|架|经过|绕到|向)$/.test(before)||
        soundCue.test(after)||threatCue.test(after)||offsetCue.test(after)||/(?:有|没|没有)(?:人|枪|脚步|敌)/.test(after)||
        correctionCue.test(clause)||namingCue.test(clause);
    }
    const allowed=new Map();
    for(const a of anchors){
      const relevant=clauses.filter(clause=>a.aliases.some(alias=>{
        if(!spatial(clause,alias))return false;
        const at=clause.indexOf(alias);
        return !anchors.some(other=>other.name!==a.name&&other.aliases.some(longer=>{
          const start=clause.indexOf(longer);
          return longer.length>alias.length&&start>=0&&start<=at&&start+longer.length>=at+alias.length;
        }));
      }));
      if(relevant.length)allowed.set(a.name,relevant);
    }
    for(const event of events){
      if(!event.normalized||!event.mentionPlace||!event.clause)continue;
      if(event.allowMark||spatial(event.clause,event.rawMention)){const relevant=allowed.get(event.mentionPlace)||[];allowed.set(event.mentionPlace,[...relevant,event.clause])}
    }
    const knownById=new Map(active.filter(v=>v&&typeof v.id==='string').map(v=>[v.id,v]));
    const supported=(a,kind)=>{
      const relevant=allowed.get(a.name)||[];
      if(kind==='team')return events.some(e=>e.allowMark&&e.role==='self'&&e.mentionPlace===a.name);
      if(kind==='place')return relevant.some(c=>namingCue.test(c));
      return relevant.some(c=>{
        if(kind==='shot')return /枪声|枪响|响了|开枪/.test(c)&&!/(?:没|没有)(?:枪|开枪)/.test(c);
        if(kind==='steps')return /脚步/.test(c)&&!/(?:没|没有)脚步/.test(c);
        if(soundCue.test(c)&&!/(?:看到|看见|目击|亲眼见到|敌人|敌方|对面|有人)/.test(c))return false;
        return !ownCue.test(c)||threatCue.test(c);
      });
    };
    function explicitCoordinates(pos){
      const source=(raw+' '+text).replace(/\s/g,'').replace(/，/g,','),pair=pos.join(',');
      return source.includes('['+pair+']')||new RegExp('(?:坐标|点位)'+pair.replace(/\./g,'\\.')+'(?![\\d.])').test(source);
    }
    function position(at,kind){
      if(validPos(at)){
        const anchor=anchors.find(a=>Math.hypot(a.pos[0]-at[0],a.pos[1]-at[1])<1&&supported(a,kind));
        if(anchor)return {at:{ref:anchor.name},anchor};
        if(kind!=='team'){
          if(explicitCoordinates(at))return {at};
          const nearby=anchors.filter(a=>supported(a,kind)&&(allowed.get(a.name)||[]).some(c=>offsetCue.test(c))&&Math.hypot(a.pos[0]-at[0],a.pos[1]-at[1])<=64).sort((a,b)=>Math.hypot(a.pos[0]-at[0],a.pos[1]-at[1])-Math.hypot(b.pos[0]-at[0],b.pos[1]-at[1]))[0];
          if(nearby)return {anchor:nearby,at:{ref:nearby.name,dx:at[0]-nearby.pos[0],dy:at[1]-nearby.pos[1]}};
        }
        return null;
      }
      if(!at||typeof at.ref!=='string')return null;
      const dx=at.dx??0,dy=at.dy??0;
      if(![dx,dy].every(n=>Number.isFinite(n)&&Math.abs(n)<=64))return null;
      if(at.ref.startsWith('@')){
        const prior=knownById.get(at.ref.slice(1));
        if(!prior||kind==='team')return null;
        const anchor=lookup.get(prior.label),mentioned=anchor&&supported(anchor,kind)||clauses.some(c=>prior.label&&c.includes(prior.label));
        if(!mentioned&&!prior.modelGrounded&&(!relativeCue.test(raw+' '+text)||(prior.age??0)>=45))return null;
        if((dx||dy)&&!offsetCue.test(raw+' '+text))return null;
        return {at:{ref:at.ref,...(dx||dy?{dx,dy}:{})},anchor};
      }
      const anchor=lookup.get(at.ref);
      if(!anchor||!supported(anchor,kind))return null;
      if(kind==='team'&&(dx||dy))return null;
      if((dx||dy)&&!(allowed.get(anchor.name)||[]).some(c=>offsetCue.test(c)))return null;
      return {anchor,at:{ref:anchor.name,...(dx||dy?{dx,dy}:{})}};
    }
    const output=[];
    for(const op of ops){
      if(op?.id==='self-provisional')continue;
      if(!op||typeof op!=='object'||!validId(op.id))continue;
      if(op.op==='remove'){
        const prior=knownById.get(op.id);
        const singleRecentShot=canOwnPosition(meta)&&prior?.kind==='shot'&&(prior.age??0)<45&&active.filter(v=>v.kind==='shot'&&(v.age??0)<45).length===1&&/(?:我|我们)开的枪/.test(raw+' '+text);
        if(prior&&prior.kind!=='team'&&correctionCue.test(raw+' '+text)&&(singleRecentShot||relativeCue.test(raw+' '+text)||clauses.some(c=>prior.label&&c.includes(prior.label))||anchors.some(a=>a.aliases.some(alias=>prior.label?.includes(alias))&&allowed.has(a.name))))output.push(op);
        continue;
      }
      if(op.op!=='put'||!kinds.includes(op.kind)||typeof op.label!=='string'||knownById.get(op.id)?.kind==='team'&&op.kind!=='team')continue;
      const at=position(op.at,op.kind),to=op.to===undefined?null:position(op.to,op.kind);
      if(!at||op.to!==undefined&&!to||(op.kind==='move')!==!!to)continue;
      if(op.kind==='place'&&!namingCue.test(raw+' '+text))continue;
      let label=op.label,floor=op.floor;
      if(op.kind==='team'){
        const event=events.find(e=>e.allowMark&&e.role==='self'&&e.mentionPlace===at.anchor?.name);
        if(!event)continue;
        label=event.mentionPlace;floor=event.floor??undefined;
      }else if(at.anchor){
        for(const e of events)if(e.normalized&&e.mentionPlace===at.anchor.name&&e.rawMention)label=label.split(e.rawMention).join(e.mentionPlace);
        if(!at.anchor.aliases.some(alias=>label.includes(alias))&&op.kind!=='move'&&op.kind!=='place'&&!raw.includes(label)&&!text.includes(label)){
          const kindLabel={shot:'枪声',steps:'脚步',seen:'目击',danger:'危险',ping:'标记'}[op.kind]||'';
          label=(at.anchor.name+kindLabel).slice(0,12);
        }
      }
      if(op.kind!=='team'){
        const relevant=at.anchor?allowed.get(at.anchor.name)||[]:clauses;
        if(floor!==undefined&&(!validFloor(floor)||!relevant.some(c=>floorFromText(c)===floor)))floor=undefined;
        const labelFloor=floorFromText(label);
        if(labelFloor!==undefined&&!relevant.some(c=>floorFromText(c)===labelFloor))continue;
      }
      if(!validText(label)||op.uncertain!==undefined&&typeof op.uncertain!=='boolean'||op.ttl!==undefined&&(!Number.isInteger(op.ttl)||op.ttl<1||op.ttl>120))continue;
      const accepted={...op,at:at.at,...(to?{to:to.at}:{}),label};
      if(floor===undefined)delete accepted.floor;else accepted.floor=floor;
      output.push(accepted);knownById.set(op.id,{label,kind:op.kind,modelGrounded:true});
    }
    return {ops:output,rejected:ops.length-output.length,events};
  }
  function start(map,now=()=>performance.now(),seed=null){
    const anchors=new Map();
    for(const [name,x,y,,aliases=[]] of map.places){
      for(const key of [name,...aliases])anchors.set(key,[x,y]);
    }
    let items=new Map(seed?.items),last=seed?.last??-1;
    const prune=t=>{for(const [id,v] of items)if(v.end<=t)items.delete(id)};
    function patch(seq,ops,{manageCapacity=false,observedAt,modelLocation=null}={}){
      const t=now();prune(t);
      const born=Number.isFinite(observedAt)?Math.min(t,observedAt):t;
      if(!Number.isSafeInteger(seq)||seq<=last||!Array.isArray(ops)||ops.length>12)return false;
      if(modelLocation){const checked=groundedModelOps(map,context(),ops,modelLocation);if(checked.rejected)return false;ops=checked.ops}
      const next=new Map(items);
      function locate(at){
        if(validPos(at))return [...at];
        if(!at||typeof at.ref!=='string')return null;
        const base=at.ref.startsWith('@')?next.get(at.ref.slice(1))?.pos:anchors.get(at.ref);
        const {dx=0,dy=0}=at;
        if(!base||![dx,dy].every(n=>Number.isFinite(n)&&Math.abs(n)<=64))return null;
        const result=[base[0]+dx,base[1]+dy];
        return validPos(result)?result:null;
      }
      for(const op of ops){
        if(!op||!validId(op.id))return false;
        if(op.op==='remove'){if(!(next.get(op.id)?.born>born))next.delete(op.id);continue}
        if(op.op!=='put'||!kinds.includes(op.kind)||!validText(op.label))return false;
        const pos=locate(op.at),to=op.to===undefined?null:locate(op.to);
        if(!pos||(op.to!==undefined&&!to)||((op.kind==='move')!==!!to))return false;
        if(op.uncertain!==undefined&&typeof op.uncertain!=='boolean')return false;
        if(op.floor!==undefined&&!validFloor(op.floor))return false;
        const ttl=op.ttl??120;
        if(!Number.isInteger(ttl)||ttl<1||ttl>120)return false;
        const persistent=op.kind==='place'&&op.id!=='self-provisional'||op.kind==='team';
        if(next.get(op.id)?.born>born||!persistent&&born+ttl*1000<=t)continue;
        if(op.kind==='team'){
          if([...next.values()].some(entry=>entry.kind==='team'&&entry.born>born))continue;
          for(const [id,entry] of next)if(entry.kind==='team')next.delete(id);
        }
        next.set(op.id,{id:op.id,kind:op.kind,label:op.label.trim(),pos,to,seq,born,floor:op.floor??floorFromText(op.label),
          uncertain:op.uncertain===true||!!to,end:persistent?Infinity:born+ttl*1000});
        if(!manageCapacity&&next.size>64)return false;
      }
      if(manageCapacity){
        // Equivalent repeated AI reports refresh one mark. Defer merging
        // until all references in this patch have been resolved.
        const seen=new Set(),latest=[...next.values()].reverse().sort((a,b)=>b.born-a.born||b.seq-a.seq);
        for(const item of latest){
          if(item.kind==='team'||item.kind==='place')continue;
          const key=JSON.stringify([item.kind,item.label,item.pos,item.to,item.floor,item.uncertain]);
          if(seen.has(key))next.delete(item.id);else seen.add(key);
        }
        const protectedIds=new Set(ops.flatMap(op=>[op.id,op.at?.ref,op.to?.ref].filter(v=>typeof v==='string').map(v=>v.replace(/^@/,''))));
        const oldest=[...next.values()].filter(v=>v.kind!=='team'&&v.kind!=='place'&&!protectedIds.has(v.id))
          .sort((a,b)=>a.born-b.born||weight[a.kind]-weight[b.kind]);
        while(next.size>64&&oldest.length)next.delete(oldest.shift().id);
        if(next.size>64)return false;
      }
      last=seq;items=next;return true;
    }
    function publicItem(v,t){
      const {id,kind,label,pos,to,uncertain,end,floor}=v;
      return {id,kind,label,pos:[...pos],to:to?[...to]:undefined,uncertain,floor,age:ageAt(v,t),
        ttl:end===Infinity?undefined:Math.ceil((end-t)/1000)};
    }
    function context(){
      const t=now();prune(t);
      return [...items.values()].map(v=>publicItem(v,t));
    }
    function frame(view,mode='normal'){
      const policy=modes[mode], t=now();prune(t);
      let arrows=0;
      const project=([x,y])=>[Math.round(240+(x-view.cx)*480/view.span),Math.round(240+(y-view.cy)*480/view.span)];
      const onScreen=([x,y])=>x>=20&&x<460&&y>=76&&y<407;
      const visible=[...items.values()].sort((a,b)=>{
        // Preserve the team and newest direct reports before inference and place names.
        const score=p=>p.kind==='team'?10:weight[p.kind]-(p.uncertain?1:0);
        return score(b)-score(a)||b.seq-a.seq;
      });
      const list=[],outside=[];
      let overflow=0,clippedRoutes=0,routeBudget=0;
      for(const v of visible){
        const xy=project(v.pos),target=v.to&&project(v.to);
        if(!onScreen(xy)){outside.push(publicItem(v,t));continue}
        if(target&&!onScreen(target)){clippedRoutes++;continue}
        if(target&&arrows>=policy.arrows){routeBudget++;continue}
        if(list.length===policy.limit){overflow++;continue}
        if(target)arrows++;
        list.push({...v,xy,target,label:list.length<policy.labels?Array.from(v.label).slice(0,6).join(''):''});
      }
      // Small full snapshot so the next successful update also removes any stale symbols.
      const buf=new ArrayBuffer(12+list.length*40), dv=new DataView(buf);
      const set=(offset,value)=>dv.setUint16(offset,value,true);
      dv.setUint8(0,1);dv.setUint8(1,view.id);dv.setUint8(2,list.length);dv.setUint8(3,mode==='lean'?1:0);
      dv.setBigUint64(4,BigInt(Math.max(last,0)),true);
      list.forEach((v,i)=>{
        const off=12+i*40;
        dv.setUint8(off,kinds.indexOf(v.kind));dv.setUint8(off+1,+v.uncertain);
        set(off+2,v.xy[0]);set(off+4,v.xy[1]);set(off+6,v.target?.[0]??0);set(off+8,v.target?.[1]??0);
        set(off+10,v.end===Infinity?0:Math.ceil((v.end-t)/100));
        const label=new TextEncoder().encode(v.label);
        dv.setUint8(off+12,label.length);
        new Uint8Array(buf,off+13,label.length).set(label);
        // The preceding format reserved the last three bytes of each item.
        dv.setInt8(off+37,v.floor??0);
        set(off+38,ageAt(v,t));
      });
      return {buf,hidden:items.size-list.length,outside,overflow,clippedRoutes,routeBudget};
    }
    // Presentation order only. Preserve the public/model context and original positions.
    function displayContext(){
      const t=now();prune(t);
      return [...items.values()].sort((a,b)=>a.born-b.born||a.seq-b.seq).map(v=>publicItem(v,t));
    }
    return {patch,context,displayContext,observedAt:id=>items.get(id)?.born,frame,fork(clock=now){return start(map,clock,{items,last})}};
  }
  function unpack(buf){
    if(!(buf instanceof ArrayBuffer)||buf.byteLength<12)throw Error('报文过短');
    const dv=new DataView(buf),n=dv.getUint8(2),read=off=>dv.getUint16(off,true);
    const profile=dv.getUint8(3),policy=profile?modes.lean:modes.normal;
    if(dv.getUint8(0)!==1||dv.getUint8(1)>1||profile>1||n>policy.limit||buf.byteLength!==12+n*40)throw Error('报文头无效');
    let arrows=0;
    return Array.from({length:n},(_,i)=>{
      const off=12+i*40,kind=kinds[dv.getUint8(off)],len=dv.getUint8(off+12),floor=dv.getInt8(off+37);
      const xy=[read(off+2),read(off+4)],target=kind==='move'?[read(off+6),read(off+8)]:null;
      if(!kind||len>24||(floor!==0&&!validFloor(floor))||(i>=policy.labels&&len)||xy.concat(target||[]).some(v=>v>=480)||
          (target&&++arrows>policy.arrows))throw Error('标记数据无效');
      const label=new TextDecoder('utf-8',{fatal:true}).decode(new Uint8Array(buf,off+13,len));
      if(label&&(!validText(label)||Array.from(label).length>6))throw Error('标名无效');
      return {kind,xy,target,uncertain:!!dv.getUint8(off+1),label,ttl:read(off+10),floor:floor||undefined,age:read(off+38)};
    });
  }
  // Poll on the host after a report or expiry. There is one latest snapshot and no paint queue.
  function sender(scene,now=()=>performance.now()){
    let profile='lean',healthy=0,next=0,dirty=true;
    function feedback({paintMs,spareBytes,dmaReady}){
      if(!Number.isFinite(paintMs)||paintMs<0||!Number.isFinite(spareBytes)||!dmaReady||
          paintMs>75||spareBytes<512*1024){
        healthy=0;profile='lean';
      }else if(paintMs<=40&&spareBytes>=1024*1024){
        if(++healthy>=10)profile='normal';
      }else healthy=0;
      dirty=true;
    }
    function poll(view){
      const t=now();
      if(!dirty||t<next)return null;
      next=t+1000/modes[profile].hz;
      dirty=false;
      return scene.frame(view,profile).buf;
    }
    return {changed(){dirty=true},feedback,poll,mode:()=>profile};
  }
  // Route observations have evidence, never a pixel centre or an inferred arrival.
  function routeObservation(map,raw,meta={},context=null){
    if(map.id!=='space-base'||!raw||/上局|上一局|上把|上一把|假如|如果|要是|可能|好像|似乎|没看|没见|看不到|看不清|没发现|没人|没有人|有没有|是不是|想看|准备看|会不会|疑似|假设|假报|听说|[？?]/.test(raw))return null;
    const features=raw.match(/滑索|索道|道路|小路|路上|路口|桥头|附近|旁边|左侧|右侧|[东西南北](?:边|侧|面)|山坡/g);
    if(!features||/没瞅见|没瞧见|没见着|没有发现|看不见|看见了吗|有敌人吗|有人吗|要是有|万一|据说|别报|猜的|不确定|上一场|上盘|上一盘|说不准|死亡盒|盒子|倒地|被击杀|击倒|人机|机器人/.test(raw))return null;
    const names=map.places.flatMap(([name,x,y,w,a=[]])=>[name,...a].map(alias=>({name,alias})));
    names.push({name:'码头',alias:'码头'},{name:'断桥',alias:'断桥'});
    const hits=names.filter(x=>raw.includes(x.alias)).sort((a,b)=>b.alias.length-a.alias.length);
    const anchors=[...new Set(hits.filter(x=>!hits.some(o=>o.alias!==x.alias&&o.alias.includes(x.alias))).map(x=>x.name))];
    const zip=/滑索|索道/.test(raw),dest=raw.match(/(?:通往|前往|往|去|到)([^的，。]{1,8})(?:的)?(?:滑索|索道)/)?.[1]?.replace(/(?:这|那|一)条$|那根$|这根$/,'');
    const named=dest?names.find(x=>x.alias===dest)?.name:anchors.length===1&&!(zip&&/我(?:们)?(?:现在)?(?:在|到了|到达).+?[，,。；;].*?(?:滑索|索道)/.test(raw)&&!raw.split(/[，,。；;]/).some(c=>/滑索|索道/.test(c)&&hits.some(h=>c.includes(h.alias))))?anchors[0]:null;
    const inferred=!named&&anchors.length===0&&!dest&&zip&&context?.feature==='滑索'&&context?.area&&/这条|那条|刚才那|同一条/.test(raw)?context.area:null;
    const seen=/(?:看到|看见|瞅见|发现|目击|瞧见|看着|看清|见到|有)(?:了|过|大概)?(?:对面|敌方)?([一二两三四五六七八九十俩仨1-9]|十[一二三四五六七八九]|1\d|20)?(?:个|名|位)?(敌人|玩家|人影|敌方干员|人|队友|敌方|对手|干员|对面)(?!机|头|数)/.exec(raw);
    if(/(?:准备|等会|打算|要去|想去|计划|去找|希望).*(?:看见|看到|发现)|(?:没|未|没有)(?:有)?(?:看到|发现|看见)|能不能|看错了|原来是队友|是自己人|是我方/.test(raw))return null;
    const foe=/敌人|对面|敌方|敌军|对手/.test(raw),friend=/(?:看到|看见|目击|发现|见到|有)了?(?:[一二两三123]个?)?(?:我方|自己人|队友)/.test(raw);
    if(!seen&&!(/敌人|对手|对面/.test(raw)&&/我看见了|我看到了|亲眼|敌人在|对面在/.test(raw)))return null;
    if(!zip&&!named&&!/路口|路上|道路|小路|桥头/.test(raw))return null;
    const n=seen?.[1],people=n?(Number(n)||(n.length===2&&n[0]==='十'?10+'零一二三四五六七八九'.indexOf(n[1]):0)||({一:1,二:2,两:2,俩:2,三:3,仨:3,四:4,五:5,六:6,七:7,八:8,九:9,十:10})[n]||null):seen?.[0].includes('个')?1:null;
    const role=/队友(?:说|报|喊|看)|[一二三123]号(?:说|报|喊|看)|他(?:说|看见|看到)/.test(raw)?'teammate':canOwnPosition(meta)?'self':'unknown';
    const area=named||inferred||null,feature=zip?'滑索':features.find(x=>/道路|路上|小路/.test(x))||features[0],relative=raw.match(/左侧|右侧|[东西南北](?:边|侧|面)|桥头|路口|附近|旁边/)?.[0]||null;
    const label=area?((dest?'往':'')+area+(dest?'的':'')+(relative||'')+(feature===relative?'':feature)):feature;
    const target=friend?'friendly':foe?'enemy':'unknown';
    return {kind:'area_observation',area,feature,relative,role,target,people,position:null,precision:'unlocated',contextId:inferred?context.id:null,
      basis:area==='码头'?'loc-dock，西南区域资料，滑索端点未校准':area?'地标关联，无偏移实测':'无法确定具体设施',
      label:label+' · '+(role==='teammate'?'队友报':'')+'目击'+(friend?'队友':foe?'敌人':'')+(people?' '+people+' 人':'，人数待确认'),
      reason:target==='unknown'?'阵营和位置待确认':'具体位置待确认',raw,source:meta.source,speaker:meta.speaker,capturedAt:meta.capturedAt};
  }
  function areaFeed(map,memory){
    if(!memory||map.id!=='space-base')return [];
    const records=[],seen=new Set(),inputs=memory.events().filter(e=>e.type==='input').sort((a,b)=>(a.data.capturedAt??a.at)-(b.data.capturedAt??b.at)||a.seq-b.seq);
    for(const e of inputs){
      const d=e.data,at=d.capturedAt??e.at,raw=d.rawText||d.text;
      if(at<memory.startedAt||!e.id.startsWith('m-'+memory.id+'-')||d.sourceKey&&seen.has(d.sourceKey))continue;
      if(d.sourceKey)seen.add(d.sourceKey);
      const prev=records.findLast(r=>!r.supersededBy&&at-r.capturedAt<=45000&&r.source===d.source&&r.speaker===d.speaker);
      const correcting=/说错|看错|报错|更正|纠正|撤回|认错|是队友|是自己人|是我方/.test(raw);
      let fresh=routeObservation(map,raw,d,prev);
      if(prev&&correcting&&(!/滑索|索道/.test(raw)||prev.feature==='滑索')&&(!fresh?.area||fresh.area===prev.area)&&/滑索|索道|刚才那人|刚才那个|刚才的目击/.test(raw)&&!d.late){
        if(!fresh&&/撤回|没人|看错|是队友|是自己人|是我方|认错/.test(raw)&&(!prev.area||!/(码头|断桥)/.test(raw)||raw.includes(prev.area))){prev.supersededBy=e.id;prev.correction={id:e.id,raw,capturedAt:at};continue}
        if(fresh){prev.supersededBy=e.id;fresh.corrects=prev.id}
      }
      if(!fresh)continue;
      if(fresh.contextId&&prev&&!d.late&&!correcting&&prev.people==null&&fresh.people!=null){prev.supersededBy=e.id;fresh.refines=prev.id}
      if(prev&&raw===prev.raw&&at-prev.capturedAt<8000)continue;
      records.push({...fresh,id:e.id,matchId:memory.id,capturedAt:at,late:!!d.late,historyOnly:e.at-at>=120000});
    }
    return records;
  }


  return {soundKey,routeObservation,areaFeed,start,kinds,modes,unpack,sender,locationEvents,bindPopulationLocations,groundedModelOps,canOwnPosition,withdrawnPosition,previousRound};
})();
if(typeof module!=='undefined')module.exports=mapScene;

;
// Reference frame: the same official map_htjd tiles as atlas.js, 512 logical units per side.
// Source: https://www.playdeltaforce.com/act/mapswiki/js/lib/map_htjd.js
const spaceData = (() => {
  const raw = [
    [102,641868,-472453.8125,'宿舍'],[101,642030.5625,-454288.5625,'西大'],
    [205,665390.3125,-479538.90625,'中控西'],[204,671809.125,-478740,'中控东'],
    [203,679688.5,-467399.6875,'二员'],[202,689175.5625,-480478.71875,'老大'],
    [103,699009.125,-459608.375,'老二附近'],[201,691724.3125,-445028.25,'老三'],
    [301,657532.8125,-419005.40625,'发射']
  ];
  const transform=(x,y)=>[256+(x-669337)*256/65442.871094,256+(y+446449.75)*256/65442.871094];
  const official = raw.map(([id,x,y,area])=>({
    id,name:String(id),pos:transform(x,y),area,aliases:[],desc:'官方地图工具编号 '+id+'，'+area+'方向。编号只用于核对图层。'
  }));
  const point=id=>official.find(p=>p.id===id).pos;
  const spawn=[
    [102,'宿舍','宿舍区西北角',['宿舍出生','宿舍复活点'],'宿舍楼群西北侧，和西大沿西墙上下分布。'],
    [101,'西大','宿舍区西南角',['西大出生','西大复活点'],'西墙南端靠水边。西大门口在它东面，门口和出生点分开标。'],
    [205,'中控','中控楼西北侧',['中控出生','中控复活点'],'玩家八点图标在中控楼西北侧。官方工具还有东侧 204，不能据此推断刷两队。'],
    [203,'二员','中控桥东端',['员二','二员出生','二号员工通道','2员'],'二号员工通道方向。更新改过出生位置，室内落脚处待核。',true],
    [202,'老大','工业区北端',['牢大','牢一','老一','牢区老大'],'按北往南编号。靠近工业区北端的道路，打印室一带有过调整。',true],
    [103,'老二','工业区组装室',['牢二','牢区老二','组装室','组装'],'按玩家图标在组装室东侧。官方工具的 103 在更南边，两个位置保留对照。',true],
    [201,'老三','罐装区南侧',['牢三','牢区老三'],'按罐装区南端的历史点标示。S9 有向东吊方向前移的报道，暂按区域使用。',true],
    [301,'发射','发射区南段',['发射出生','发射复活点','发射区出生'],'发射区长桥南段的平台附近，与火箭撤离点分开标。']
  ].map(([id,name,area,aliases,desc,approx=false])=>({
    id,name,area,aliases,desc,approx,
    // Community image center (946,278) registered against seven common spawn centers.
    pos:id===103?[366,184]:point(id)
  }));
  const places=rows=>rows.map(([name,x,y,area,aliases,approx=false])=>({
    name,pos:[x,y],area,aliases,approx,desc:area+'。'+(approx?'依照地形和玩家称呼定位到区域，不表示精确入口。':'按官方地图区域中心标示，楼层需另报。')
  }));
  const routes=places([
    ['宿舍沙地',205,138,'宿舍与中控之间',['西沙地'],true],
    ['牢区沙地',302,137,'中控与老大之间',['牢沙','东沙地'],true],
    ['一员',204,175,'浮力室西北侧',['员一','一号员工通道','1员'],true],
    ['二员',...point(203),'中控桥东端 · 二号员工通道附近',['员二','二号员工通道','2员'],true],
    ['中控桥',255.82,172.12,'中控至核心的桥面',['中控大桥']],
    ['西大门',196,216,'西侧进核心的门口',['西区大门','西大门口'],true],
    ['东吊',312,244,'罐装区通往黑室方向',['东区吊桥','东吊桥'],true],
    ['拉闸撤',266.71,277.9,'中心花园南侧',['直升机撤','直升机撤离点','拉闸撤离点']],
    ['丢包',327.07,330.46,'水平试车场东南侧',['丢包撤','丢包撤离点']],
    ['飞升',219.67,373.88,'发射平台一带',['火箭撤','飞升撤','行动撤离点']]
  ]);
  routes.push({"name":"码头","pos":[213.5625,284.5],"area":"核心区西南岸","aliases":["航天码头","码头区","西南码头"],"desc":"离心机室南侧，发射大桥西侧。","show":true,"id":"dock-v2","approx":false});
  const core=places([
    ['浮力室',236.25,217.75,'核心西北',['浮力','福利','福利室']],
    ['蓝室',278.35,209.05,'核心东北',['蓝市','蓝房']],
    ['离心机',231.33,240.80,'核心西南',['离心','离心机室']],
    ['黑室',269.03,234.84,'核心东南',['黑市','黑房']],
    ['总裁',253.92,237.14,'核心中央上层',['总裁室']],
    ['花园',254.08,268.93,'总裁下方南侧',['中心花园','中花']],
    ['蓝斜',292,222,'蓝室东侧斜坡',['蓝斜坡'],true],
    ['离斜',215,229,'离心机室西侧斜坡',['离斜坡'],true]
  ]);
  // Shared with the reference page and the 480px in-device study viewport.
  const coreStudy={cx:254,cy:236,span:400/3,focusSpan:400/4.5};
  return {spawn,official,routes,core,coreStudy};
})();
if(typeof module!=='undefined')module.exports=spaceData;

;
// UI coordinates in a 512 × 512 square, origin at the top left. No game state is read.
// [label, x, y, minimum zoom, aliases]. Only the overview entries are shown initially.
const space = typeof module!=='undefined' ? require('./space-data.js') : spaceData;
function spawnLabel(p) {
  // Keep a building and its spawn distinct. These labels appear on the six-map view only on a report.
  const name=[101,102,205,301].includes(p.id)?p.name+'出生':p.name;
  return [name,...p.pos,Infinity,p.aliases.filter(alias=>alias!==name)];
}
const atlas = [
  {
    id: 'space-base', name: '航天基地', short: '航天', tile: 'map_htjd',
    frame: [255, 239, 390], source: '航天基地 · 区域报点', note: '西大指西大门附近。出生位置和版本差异见上方专图。',
    places: [
      ['宿舍',164,176,1,['宿舍区']], ['西大',196,216,1,['西大门','西区大门','西大门口']],
      ['中控',251,138,1,['中控区','中控楼']], ['工业区',349,181], ['核心',253,221,1,['核心区']],
      ['罐装区',360,242], ['试车场',316,318,1,['水平试车场']], ['发射区',214,364],
      ...space.spawn.map(spawnLabel),
      ...space.routes.filter(p=>!['西大门','二员','码头'].includes(p.name)).map(p=>[p.name,...p.pos,p.name==='中控桥'?1.45:2.2,p.aliases]),
      ...space.core.map(p=>[p.name,...p.pos,p.name==='花园'?1.7:2.6,p.aliases]),
      ...space.routes.filter(p=>p.id==='dock-v2').map(p=>[p.name,...p.pos,1,p.aliases])
    ],
    demo: ['宿舍','西大','中控']
  },
  {
    id:'zero-dam', name:'零号大坝', short:'大坝', tile:'map_db',
    frame:[256,187,382], source:'官方地图工具', note:'放大行政区可查看东西楼。',
    places:[
      ['军营',188,120],['水泥厂',187,173],['行政区',276,137,1,['行政楼','行政辖区']],
      ['主变',298,199,1,['主变电站']],['游客中心',364,256],['管道',152,112,1.9,['管道区域']],
      ['东楼',289,140,2.6,['行政东楼']],['西楼',270,131,2.6,['行政西楼']]
    ],
    demo:['水泥厂','行政区','主变']
  },
  {
    id:'longbow-valley', name:'长弓溪谷', short:'长弓', badge:'2.0',
    frame:[254,258,410], source:'长弓溪谷 2.0 · S11', note:'地表区域参考，溪谷岩洞仅为地表投影。',
    places:[["雷达站",265.104,164.896,1,["哈夫克雷达站"]],["超星车站",251.438,216.146],["小火车站",388.958,268.25],["牧场",119.042,328.042,1,["沙径牧场"]],["酒店",236.063,323.771,1,["钻石皇后酒店"]],["码头",306.104,359.646,1,["蓝港码头"]],["小庄园",141.25,250.313,1,["小型庄园"]],["储藏站",318.063,180.271,1.4],["变电站",201.896,239.208,1.8],["加尔比旧址",115.625,270.813,2.2],["检查站",192.5,362.208,1.6],["荒废村庄",400.917,301.563,1.7],["阿米亚小镇",317.208,258,1.5]],
    demo:['酒店','雷达站','牧场']
  },
  {
    id:'brakkesh', name:'巴克什', short:'巴克什', tile:'map_bks2',
    frame:[265,264,380],source:'官方地图工具',note:'巴别塔标记按建筑轮廓估算。',
    places:[
      ['浴场',257,151,1,['大浴场','巴克什大浴场']],['集市',265,190,1,['巴克什集市']],
      ['博物馆',251,240,1,['皇家博物馆']],['巴别塔',263,354],['樱桃小镇',174,157],
      ['营地',325,206,1,['阿萨拉营地']],['蓝调山城',331,148,1.6],['蓝汀旅馆',198,196,1.6],
      ['停车场',233,190,2.3],['阿坦亚遗址',195,238,2.3]
    ],
    demo:['集市','博物馆','巴别塔']
  },
  {
    id:'tide-prison',name:'潮汐监狱',short:'监狱',badge:'参考',
    frame:[333,251,363],source:'Delta Game Hub · 社区预览',note:'左侧是楼层插图，岛上标记只表示大致区域。',
    places:[['停机坪',403,220],['主楼',327,196],['南码头',333,370],['西岸',250,270]],
    demo:['南码头','主楼','停机坪']
  },
  {
    id:'az3',name:'AZ3 核电站',short:'AZ3',badge:'参考',
    frame:[256,241,465],source:'Delta Game Hub · 社区总图',note:'只标注大致方位，暂不区分反应堆楼层。',
    places:[['核心区',258,188],['西桥',103,234],['东桥',434,193],['西南厂区',160,304],['东南厂区',385,269]],
    demo:['西桥','核心区','东桥']
  }
];

// UI input boundary. Each map selection starts a new round. Late updates cannot cross rounds.
function createReports() {
  let round = 0, active, last = -1;
  const marks = new Map();
  function switchTo(map) {
    active = map;
    last = -1;
    marks.clear();
    return ++round;
  }
  function apply(event) {
    if (!active || !event || event.map !== active.id || event.round !== round ||
        !Number.isSafeInteger(event.seq) || event.seq <= last ||
        !['team','shot','clear'].includes(event.type)) return false;
    const entry = active.places.find(p => p[0] === event.place || p[4]?.includes(event.place));
    if (!entry) return false;
    last = event.seq;
    if (event.type === 'team') marks.set('team',entry[0]);
    else if (event.type === 'shot') marks.set(entry[0],entry[0]);
    else marks.delete(entry[0]);
    return true;
  }
  return {switchTo,apply,marks};
}
if (typeof module !== 'undefined') module.exports = {atlas, createReports};


;
'use strict';
// Presentation and immediate guidance calculated on the host from active reports.
const tactical=(()=>{
  const titles={team:'我方',shot:'枪声',steps:'脚步',seen:'目击',danger:'危险',move:'推测',place:'地名',ping:'标记'};
  const direct=new Set(['shot','steps','seen','danger']);
  const threatKinds=new Set([...direct,'ping','move']);
  const THREAT_ACTIVE_SECONDS=45;
  const TEAM_STALE_SECONDS=45;
  const goals=['balanced','hunt','loot','extract'];
  const goalLabels={balanced:'均衡',hunt:'击杀',loot:'搜刮',extract:'撤离'};
  const goalHints={balanced:'兼顾交火与资源，先保安全',hunt:'等待有利枪线与队友补枪',loot:'确保安全后逐个搜刮可见容器',extract:'优先核对撤离条件与安全通路'};
  // Reference search candidates from the published Space City map guide. Actual
  // containers, access and loot are match-dependent.
  const resourceAreas=[
    {name:'离心机',value:3,focus:'密集物资房间'},
    {name:'浮力室',value:2,focus:'医疗和补给'},
    {name:'蓝室',value:3,focus:'保险柜和容器'},
    {name:'黑室',value:2,focus:'航空储物箱和保险箱'},
    {name:'总裁',value:3,focus:'高价值物资，注意入口条件'}
  ];
  const chokePoints=['西大','一员','二员','中控桥','东吊','蓝斜','离斜'];
  // Terrain references: official map guide (2024-07), Space City 2.0 timing
  // guide (2026-03), and the player's bridge/stair example. Access, enemy
  // occupancy and equipment are conditional on the current match.
  const terrain={
    '中控桥':{features:'桥底缺口、上桥楼梯、中控楼二层平台、桥面长枪线',hunt:['桥底缺口或楼梯转角藏一人，其余队友在中控侧架桥。','等过桥敌人越过己方枪线，再从低位转角切其侧后。','若对方先占二楼平台，退回中控侧掩体，封烟换角。'],loot:['先沿桥侧掩体进入核心方向，避免在桥面开包。','若桥面被架，封烟或改可用员工通道，再去蓝室。']},
    '中控':{features:'二楼平台能俯瞰中控桥、西侧后门、东侧二楼窗口、二楼保险柜',hunt:['一人占二楼平台架桥，一人盯西侧后门或楼梯回防。','敌人过桥或推门时，高位压制、低位队友打侧面。','被双向夹击就从有掩体的入口撤回，换角再打。'],loot:['从当前安全入口进楼，优先搜二楼保险柜。','离楼前避开桥面枪线，有卡可走员工通道。']},
    '二员':{features:'员工通道卡门、管道中尾段、右侧围墙、蓝室斜坡、黑室楼梯',hunt:['有卡就封烟过管道中尾段，沿右侧围墙转蓝斜。','若听见东吊开启，在蓝斜箱边或黑室楼梯架过点。','对方未现身先留退路，遭反架就撤回蓝室入口。'],loot:['有门卡时封烟通过管道，越墙后优先蓝室。','一人架正门，另一人搜高价值容器，听到尾随就从安全侧撤。']},
    '一员':{features:'西侧员工通道、门卡入口、通向浮力室一带',hunt:['以门框和墙边作掩体，一人架通道出口，一人保后路。','敌人出入口后从门框侧探头，形成交叉枪线。'],loot:['有卡先过员工通道，进浮力室搜医疗补给。','保留一人架出口，遇到压枪就退回门侧。']},
    '西大':{features:'西区大门、宿舍停车场、围墙、宿舍平台附近',hunt:['沿停车场围墙接近宿舍，顶棚位置可观察平台过点。','队友从门侧压枪，等对手暴露再用侧角击杀。','如果宿舍已架住西大，退回墙后换线。'],loot:['靠西侧围墙走向可用入口，避开宿舍平台枪线。','优先宿舍楼内桌面及容器，随后转员工通道。']},
    '宿舍':{features:'南侧停车场、中庭、两层宿舍楼、楼外平台、围墙',hunt:['一人守楼外二层平台，一人盯停车场围墙方向。','等西大方向来人越过墙角，楼上压枪，楼下夹侧面。','高位被反架就退入楼内楼梯，换另一个出口。'],loot:['优先扫近侧楼的桌面、置物架和房间容器。','留队友看中庭与停车场，再沿围墙去下一资源区。']},
    '老大':{features:'工业北端、牢区沙地、二员管道、打印室出口',hunt:['靠沙地低位观察管道；队友反架打印室二楼出口。','若二员尾端有人过点，从掩体侧集火，避免背露中控。','枪线被中控截住就回工业外侧，别追上坡。']},
    '老二':{features:'打印室和组装室连接处、二楼办公区、楼梯',hunt:['抢打印室二楼连接角，一人架二员管道尾段。','队友盯牢大沙地方向，出现过点时同时集火。','被夹击就退回组装室内层，利用楼梯换高度。'],loot:['先搜打印与组装室二楼工具盒和办公区。','听到外侧交火时留一人架连接处，其余从安全侧转移。']},
    '老三':{features:'罐装区南侧、东吊入口、黑室楼梯枪线',hunt:['沿罐装区外缘接近东吊，开桥前留一人架后侧。','东吊开后先封烟过暴露段，小心蓝斜与黑室楼梯。','若过桥点被架就退回罐装区，换其他可用入口。']},
    '东吊':{features:'东区吊桥、黑室楼梯、蓝斜箱边',hunt:['在桥头掩体停住，一人压蓝斜，一人盯黑室楼梯。','有烟再过桥，敌方转枪线时从侧面跟进。','桥头压不住就回罐装区，保留退路。']},
    '黑室':{features:'正门两侧入口、航空储物箱、左侧楼梯通二楼和上层',hunt:['一人守正门侧，一人贴左侧楼梯转角形成高低交叉。','听到敌人上楼，等过转角后侧后夹击。','对方楼层不明时先守转角，避免全队进同一楼梯。'],loot:['队友架左侧楼梯，先搜航空箱与保险箱。','上层有脚步就带物资从安全入口撤，不全队抢楼梯。']},
    '蓝室':{features:'正门、下沉平台、正面通二楼楼梯、保险柜、拉闸点',hunt:['一人守正门楼梯，一人下沉平台侧位预瞄。','若敌从高位下楼，等其出转角再打高低差交叉。','被两侧压制就从安全出口封烟去花园。'],loot:['一人架正门，另一人搜下沉平台与保险柜。','二楼有脚步则转低位安全出口，有威胁就封烟撤。']},
    '浮力室':{features:'深潜池高低落差、楼梯、滑索、右侧门禁、左侧楼梯',hunt:['占靠深潜池的高位边缘，一人架楼梯，一人看门禁。','敌人走低位时从侧边集火，避免直接跳进深池。','被压高位时沿楼梯退至有掩体的平台。'],loot:['先搜工作区，走楼梯或滑索下深潜池搜保险柜。','队友架上方入口，搜完沿可用楼梯撤回。']},
    '离心机':{features:'正门楼梯通二楼物资房、左侧控制平台、一楼拉闸点',hunt:['一人卡正门楼梯，另一人从控制平台形成侧枪线。','敌人上楼时在转角集火，击倒后再补位搜包。','若一楼被包就退二楼可用房间，封门换角。'],loot:['先扫二楼物资房，一人看正门楼梯。','一楼有拉闸点，若撤离条件满足可顺路转花园。']},
    '总裁':{features:'核心上层、黑室及浮力室楼梯、会议室和门口转角',hunt:['分人守上层楼梯入口和门口转角。','敌人上楼时侧面双架，击倒后再推进，避免扎堆。'],loot:['先搜已有访问条件的高价值房间，队友守上楼口。','搜完从当前未被压制的楼梯下楼撤离。']},
    '蓝斜':{features:'蓝室东侧斜坡、箱体掩体、东吊方向、黑室楼梯',hunt:['贴蓝斜箱体架东吊过点，队友改看黑室楼梯。','敌人从桥头入核心后打侧面，压不住退蓝室入口。']},
    '离斜':{features:'离心机一侧斜坡、离心机门口与控制平台',hunt:['一人沿斜坡侧掩体架离心门口，一人保后路。','待对方出门脱离掩体再交叉集火。']},
    '花园':{features:'核心中央开阔区域、周围建筑入口、直升机撤离点',hunt:['先占花园边缘建筑门侧，队友架对侧出入口。','敌人穿过开阔区时集中打侧身，避免在花园中心站死。']},
    '发射区':{features:'发射区桥段、火箭撤离平台、核心方向长通道',hunt:['靠桥侧结构留掩体，一人架核心来路，一人防侧边。','出现回撤队伍再双角截击，交火不利退平台侧。']}
  };
  function terrainName(label=''){
    const clean=String(label).replace(/牢/g,'老').replace(/员二/g,'二员').replace(/员一/g,'一员');
    return Object.keys(terrain).sort((a,b)=>b.length-a.length).find(name=>clean.includes(name));
  }
  function adviceSteps(plan,target,active,map){
    const team=active.find(v=>v.kind==='team'),name=terrainName(target),teamName=terrainName(team?.label),info=terrain[name||teamName];
    if(plan==='loot_body')return ['一人架已报交火方向，另一人逐个搜盒。','先拿大价值小体积物资和完整装备，装满后撤离。'];
    if(plan==='retreat')return ['沿已有掩体避开最新枪声，向目标撤离点推进。','到点核对本局开启条件；未开启则先藏在掩体内准备替代路线。'];
    if(plan==='loot')return info?.loot||['从目标区有遮挡的入口进入，留一人架出口。','先搜高价值容器，遇敌即分人掩护撤回。'];
    if(plan==='avoid')return ['从有掩体的一侧退离已报威胁，封住暴露枪线。','换邻近未搜过的资源区，优先能迅速撤出的容器。'];
    // Respond to the reported opponent from our own position, rather than
    // using a spawn-running route intended for a squad already at the target.
    if(['counter','thirdparty','intercept'].includes(plan)&&name&&teamName&&name!==teamName){
      if(['中控','中控桥'].includes(teamName)&&name==='二员')return [
        '中控二层平台架二员管道尾端，一人藏桥底缺口。','若脚步向桥头靠近，平台压枪，低位从楼梯切侧后。','若管道和平台被反架，退回中控侧掩体。'];
      if(name==='中控桥'&&teamName==='二员')return ['从二员室内或管道入口侧边架中控桥，不急着露桥面。','对方露出桥侧枪线时，两人分别压制与侧探头打。','被中控二楼反架时封烟撤回二员室内。'];
      if((teamName==='西大'&&name==='宿舍')||(teamName==='宿舍'&&name==='西大'))return terrain[teamName].hunt;
      if(teamName==='二员'&&['老三','东吊','黑室','蓝斜'].includes(name))return terrain['二员'].hunt;
      if(info?.hunt)return ['从'+teamName+'当前安全侧沿掩体接近'+target+'，保留原路退回。',
        '到达目标区再分工：'+info.hunt[0],plan==='thirdparty'?'若交火停顿，分人从可用侧角收割，避免正面硬冲。':'等敌人脱离掩体或出入口后交叉集火；未击倒就退回。'];
    }
    if(info?.hunt){
      const targetPoint=map?.places.find(p=>p[0]===name),far=team&&targetPoint&&distance(team.pos,targetPoint.slice(1,3))>55;
      return far?['沿'+target+'方向有掩体的路线推进，先封住暴露枪线。',...info.hunt.slice(0,2)]:info.hunt;
    }
    return ['先沿墙边接近目标，避免在开阔区域直接露身。','分成压枪与侧绕两组，等对方出掩体再交叉打。','未能快速击倒就退回当前掩体，避免被第三队夹击。'];
  }
  const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
  function floorName(floor){return floor?(floor<0?'B'+(-floor):floor+'F'):''}
  function ageName(age=0){
    if(age<1)return '刚刚';
    return age<60?age+'秒前':Math.floor(age/60)+'分前';
  }
  const isActiveThreat=report=>threatKinds.has(report.kind)&&(report.age??0)<THREAT_ACTIVE_SECONDS;
  const isHistoricalThreat=report=>threatKinds.has(report.kind)&&!isActiveThreat(report);
  function adviceFresh(active,ids=[],target=null){
    const team=active.find(v=>v.kind==='team');
    if(!team||(team.age??0)>=TEAM_STALE_SECONDS)return false;
    const required=target?.startsWith('@')?[...ids,target.slice(1)]:ids;
    return required.every(id=>{
      const evidence=active.find(v=>v.id===id);
      return evidence&&!isHistoricalThreat(evidence);
    });
  }
  function staleTeamAdvice(team,goal='balanced'){
    const next={
      balanced:'更新我方位置和来路敌情，确认安全后再决定搜刮或交火。',
      hunt:'更新我方位置，看到实际可射击目标且队友能补枪时才交火。',
      loot:'更新我方位置，确认可见未搜容器和架枪条件，再逐个搜刮。',
      extract:'更新我方位置，确认撤离点实际开启、倒计时及通路后再移动。'
    };
    const question={
      balanced:'现在位于哪个地标？附近有哪些有效情报？',
      hunt:'现在位于哪个地标？有没有实际可见的敌人？',
      loot:'现在位于哪个地标？有哪些可见未搜容器？',
      extract:'现在位于哪个地标？哪个撤离点已开启？'
    };
    return {now:team?'若你们仍在'+team.label+'，先靠实际可挡弹的掩体预瞄来路。':'先在当前位置靠实际可挡弹的掩体，预瞄来路。',
      next:next[goal]||next.balanced,fallback:'若已转移或遇到新威胁，先以当前位置的掩体保护自己。',
      reason:team?'末次报位 '+ageName(team.age):'我方位置未报',question:question[goal]||question.balanced,evidenceIds:[]};
  }
  function reportName(report){
    const type=titles[report.kind]||'报点',label=report.label||type;
    const level=floorName(report.floor);
    let result=label;
    if(level&&!label.toUpperCase().includes(level))result+=' '+level;
    if(!label.includes(type)&&direct.has(report.kind))result+=' '+type;
    return result;
  }
  function direction(from,to){
    if(!from)return null;
    const dx=to[0]-from[0],dy=to[1]-from[1];
    if(Math.hypot(dx,dy)<1)return null;
    const index=(Math.round(Math.atan2(dy,dx)/(Math.PI/4))+8)%8;
    return ['东','东南','南','西南','西','西北','北','东北'][index];
  }
  function rankReports(reports,team,nearFirst=false){
    return reports.filter(item=>direct.has(item.kind)&&isActiveThreat(item)).sort((a,b)=>
      Number(a.uncertain)-Number(b.uncertain)||
      (nearFirst?Math.floor((a.age||0)/5)-Math.floor((b.age||0)/5):(a.age||0)-(b.age||0))||
      (team?distance(a.pos,team.pos)-distance(b.pos,team.pos):0));
  }
  function outsideAlert(outside,active,zoomed){
    const team=active.find(v=>v.kind==='team'),reports=rankReports(outside,team);
    if(!reports.length)return null;
    const first=reports[0],bearing=direction(team?.pos,first.pos);
    return {heading:(bearing?(team.uncertain?'约':'')+bearing+' · ':'')+(zoomed?'区外':'屏外')+' '+reports.length+' 条 · '+ageName(first.age),
      text:reportName(first),count:reports.length,kind:first.kind,uncertain:first.uncertain};
  }
  function markerLayout(items,reserved=[]){
    const placed=[];
    for(const item of items.filter(v=>!v.target)){
      const [x,y]=item.xy;
      const radius=item.kind==='place'?8:item.kind==='team'?17:15;
      const free=(point,r)=>point[0]>=r+2&&point[0]<=478-r&&point[1]>=90&&point[1]<=382&&
        reserved.every(box=>point[0]+r+3<box.x||point[0]-r-3>box.x+box.w||point[1]+r+3<box.y||point[1]-r-3>box.y+box.h)&&
        placed.every(v=>distance(point,v.displayXY)>=r+v.radius+4);
      let displayXY=[Math.max(radius+2,Math.min(478-radius,x)),Math.max(90,Math.min(382,y))],size=radius;
      if(!free(displayXY,radius)){
        size=Math.min(radius,13);
        // Keep the highest-priority marker at its actual position. Offset others
        // only as far as necessary, drawing a leader back to the exact point.
        const candidates=[];
        for(const r of [34,48,66,90,116,144])for(let i=0;i<8;i++){
          const a=(i*Math.PI)/4;
          candidates.push([Math.round(x+Math.cos(a)*r),Math.round(y+Math.sin(a)*r)]);
        }
        const candidate=candidates.find(point=>free(point,size));
        if(candidate)displayXY=candidate;
        else{
          let best=Infinity;
          for(let py=90;py<=382;py+=8)for(let px=size+2;px<=478-size;px+=8){
            const d=(px-x)**2+(py-y)**2;
            if(d<best&&free([px,py],size)){best=d;displayXY=[px,py]}
          }
        }
      }
      placed.push({...item,displayXY,radius:size,shifted:distance(displayXY,item.xy)>0});
    }
    return placed;
  }
  function recordProgress(text,map,prior=[]){
    const next=prior.map(v=>({...v})),changes=[],handled=[];let matched=0;
    const clauses=String(text).split(/[，,。！？!?；;\n]+/).map(v=>v.trim()).filter(Boolean);
    for(const clause of clauses){
      if(/(?:没|没有|别|不要|可能|如果|要是|准备|想|等|计划)/.test(clause))continue;
      for(const [name,,, ,aliases=[]] of map.places){
        const terms=[name,...aliases].filter(Boolean);
        const clear=terms.some(term=>['灭队了','灭了一队','杀了一队','清完一队','打完一队'].some(end=>
          ['','我们','我们在'].some(start=>clause===start+term+end)));
        const looted=terms.some(term=>['搜完了','搜过了','摸完了','物资搜完了'].some(end=>clause===term+end)||
          ['搜完','搜过','摸完','我们搜完','我们搜过'].some(start=>clause===start+term||clause===start+term+'了'));
        if(!clear&&!looted)continue;
        const kind=looted?'looted':'cleared';
        matched++;handled.push(clause);
        const old=next.find(v=>v.place===name&&v.kind===kind);
        if(!old){next.push({place:name,kind});changes.push({place:name,kind})}
        break;
      }
    }
    return {progress:next,changes,handled,complete:matched===clauses.length&&clauses.length>0};
  }
  function lootChoice(active,map,progress){
    const team=active.find(v=>v.kind==='team');
    if(!team||!map)return null;
    const searched=new Set(progress.filter(v=>v.kind==='looted').map(v=>v.place));
    const threats=active.filter(v=>direct.has(v.kind)&&isActiveThreat(v));
    const candidates=resourceAreas.filter(v=>!searched.has(v.name)).map(area=>{
      const anchor=map.places.find(p=>p[0]===area.name);
      if(!anchor)return null;
      const pos=anchor.slice(1,3);
      const risk=threats.reduce((score,v)=>score+(distance(v.pos,pos)<38?(v.uncertain?1:3):0),0);
      return {...area,pos,score:area.value*1.7-distance(team.pos,pos)/38-risk-(area.name==='总裁'?1:0)};
    }).filter(Boolean).sort((a,b)=>b.score-a.score);
    return candidates[0]||null;
  }
  function immediateAdvice(active,map=null,goal='balanced',progress=[]){
    const team=active.find(v=>v.kind==='team'),reports=rankReports(active,team,true);
    const result=(reason,action,evidenceIds,plan,target)=>({reason:(team&&team.age>=TEAM_STALE_SECONDS?'按末次我方报位 '+team.label+'（'+ageName(team.age)+'） · ':'')+reason,action,evidenceIds,plan,target,
      steps:adviceSteps(plan,target,active,map)});
    if(!team){
      return result('尚无我方报位。',goal==='hunt'?'就近抢掩体，争取先手击杀。':'先从安全入口搜高价值物资。',[],goal==='hunt'?'intercept':'loot',null);
    }
    const searched=new Set(progress.filter(v=>v.kind==='looted').map(v=>v.place));
    const won=progress.filter(v=>v.kind==='cleared'&&!searched.has(v.place)).reverse().find(v=>{
      const p=map?.places.find(a=>a[0]===v.place);
      return p&&distance(team.pos,p.slice(1,3))<95;
    });
    if(won&&goal!=='hunt')return result(won.place+' · 本局已报灭队','搜刮'+won.place+'战利品，优先装备和高价值物资。',[team.id],'loot_body',won.place);
    const first=reports.find(v=>!v.uncertain&&distance(v.pos,team.pos)<(goal==='hunt'?145:85));
    if(first&&goal!=='loot'){
      const target=first.label.replace(/(?:枪声|脚步|目击|危险)$/,'')+(first.floor?' '+floorName(first.floor):'');
      const action=first.kind==='shot'?'贴近'+target+'交火边缘，尝试收掉交战方并搜包。':
        '卡住'+target+'方向，争取先手击杀并搜包。';
      return result(reportName(first)+' · '+ageName(first.age),action,[first.id,team.id],first.kind==='shot'?'thirdparty':'counter',target);
    }
    if(goal==='hunt'&&map){
      const choices=chokePoints.map(name=>map.places.find(p=>p[0]===name)).filter(Boolean);
      choices.sort((a,b)=>distance(team.pos,a.slice(1,3))-distance(team.pos,b.slice(1,3)));
      if(choices.length){const position=terrainName(team.label),target=position&&terrain[position].hunt?position:choices[0][0];
        return result('我方 '+team.label+' · 附近暂无近期敌情','利用'+target+'地形抢先手',[team.id],'intercept',target)}
    }
    const target=lootChoice(active,map,progress);
    if(target)return result(target.name+' · '+target.focus,'转向'+target.name+'搜刮，优先高价值物资。',[team.id],'loot',target.name);
    if(searched.size>=resourceAreas.length)return result('核心重点区域已记录搜索','带已获物资转向撤离点，兑现本局收益。',[team.id],'retreat',null);
    return result('当前暂无明确目标','就近寻找可用容器，优先高价值物资。',[team.id],'loot',team.label);
  }
  function adviceEvidence(active,ids){
    const reports=ids.map(id=>active.find(v=>v.id===id)).filter(Boolean);
    return reports.find(v=>direct.has(v.kind))||reports[0];
  }
  function coachAdvice(active,map,goal,progress,context={}){
    const team=active.find(v=>v.kind==='team'),place=team?.label||context.team?.place||null;
    if(!team||(team.age??0)>=TEAM_STALE_SECONDS)return staleTeamAdvice(team,goal);
    const state=context.matchState||{},memory=context.matchMemory?.state||{},gear=context.team?.equipment||{};
    const nearby=rankReports(active,team,true).find(v=>!v.uncertain&&(!team||distance(v.pos,team.pos)<100));
    const target=nearby?nearby.label.replace(/(?:脚步|枪声|目击|危险)$/,''):null;
    const result={plan:'hold',target:place,reason:place?'我方 '+place+(team&&team.age>=45?'（末次报位）':''):'我方位置未报',evidenceIds:[team?.id,nearby?.id].filter(Boolean),
      now:`${place?'在'+place:'在当前区域'}找能挡弹的实体掩体蹲下，准星架${target?target+'方向':'主要来路'}`,
      next:'看见敌人露身再开枪；脚步移到侧面就转枪',fallback:'被反架就缩回原掩体，换一个实际可见的角度',question:place?'':'你现在在哪个地标？',generated:false};
    if(gear.ammo===0){result.now=`${place?'在'+place:'原地'}背靠挡弹掩体，先换有弹武器或补弹`;result.next='装弹完成再从掩体边预瞄';return result}
    if(goal==='extract'){
      const available=Object.entries(state.switches||{}).find(([name,value])=>value==='available_unpulled'&&place?.includes(name));
      if(available){result.plan='retreat';result.target=available[0];result.now=`在${available[0]}靠现场挡弹物预瞄入口，没新近脚步再按交互拉闸`;result.next='撤离点显示已开放且倒计时来得及，再沿已清路线走';result.fallback='有近脚步就停交互，缩回原掩体';return result}
      const exit=Object.entries(state.exits||{}).find(([name,value])=>value==='open'&&!(name==='丢包'&&state.preserveBackpack===true));
      if(exit){result.plan='retreat';result.target=exit[0];result.now=`${place||'当前区域'}贴挡弹物架来路，核对${exit[0]}倒计时`;result.next=`确认路径可走且来得及，再沿已清掩体线去${exit[0]}`;result.fallback='出口关闭或来不及就退回原掩体';return result}
      result.next='本局撤离点显示开启且倒计时能赶到再移动';result.question='现在哪个闸可拉或撤离点已开？';return result;
    }
    if(goal==='loot'||goal==='balanced'&&!nearby){
      const local=place&&state.safeStatus?.[place.replace(/出生$/,'')+':现场保险'];
      if(local==='unopened_accessible'&&!memory.looted?.includes(place)){
        result.plan='loot';result.target=place;result.now=`贴${place}能挡弹的实体掩体，准星扫入口，再靠近可见保险箱`;
        result.next='没有新近脚步、保险可开就交互开箱';result.fallback='收到近脚步就停搜退回原掩体';return result;
      }
      if(place&&memory.looted?.includes(place)){result.now=`在${place}靠挡弹物架住出口，整理背包和弹匣`;result.next='确认未搜区域入口可达后沿遮挡路线转移';result.question='附近哪个未搜区域的入口能看到？';return result}
      if(place){result.now=`在${place}从挡弹物后预瞄入口，靠近当前能看到的未搜容器`;result.next='无新脚步且容器可开就交互；一次搜完一个';result.fallback='遇到脚步就停搜，退回刚才的挡弹物';return result}
    }
    if(place==='中控桥'&&!target){result.now='中控桥找能挡弹又能看桥面的掩体蹲下，预瞄过桥方向';result.next='看到人露身才出枪；有侧向脚步就转枪';result.fallback='被反架就缩回掩体，换可见角度';}
    return result;
  }
  return {titles,floorName,ageName,reportName,direction,outsideAlert,markerLayout,immediateAdvice,adviceEvidence,
    goals,goalLabels,goalHints,resourceAreas,chokePoints,terrain,adviceSteps,coachAdvice,recordProgress,TEAM_STALE_SECONDS,THREAT_ACTIVE_SECONDS,isActiveThreat,isHistoricalThreat,adviceFresh,staleTeamAdvice};
})();
if(typeof module!=='undefined')module.exports=tactical;

;
'use strict';
// The map catalogue is authoritative. The reading index proposes spellings only.
// This module neither writes to a match nor creates a coordinate.
const mapSpeech=(()=>{
 const readings=new Map(),cache=new WeakMap();
 const groups={"yi":"一乁乂义乊乙亄亦亿以仪伇伊伿佁佚佾侇依俋倚偯儀億兿冝刈劓劮勚勩匇匜医吚呓呭呹咦咿唈噫囈圛圯坄垼埶埸墿壱壹夁夷奕姨媐嫕嫛嬄嬑嬟宐宜宧寱寲屹峄峓崺嶧嶬嶷已巸帟帠幆庡廙异弈弋弌弬彛彜彝彞役忆怈怡怿恞悒悘悥意憶懌懿扅扆抑拸挹掜揖撎攺敡敼斁旑旖易晹暆曀曎杙枍枻柂栘栧栺桋棭椅椬椸榏槸檍檥檹欥欭欹歝殔殪殹毅毉沂沶泆洢浂浥浳渏湙溢漪潩澺瀷炈焲熠熤熪熼燚燡燱狋猗獈玴珆瑿瓵畩異疑疫痍痬瘗瘞瘱癔益眙睪瞖矣硛礒祎禕秇移稦穓竩笖箷簃籎縊繄繶繹绎缢羛羠義羿翊翌翳翼耛耴肄肊胰膉臆舣艗艤艺芅苅苡苢萓萟蓺薏藙藝蘙虉蚁蛜蛡蛦蜴螔螘螠蟻衣衤衪衵袘袣裔裛裿褹襼觺訑訲訳詍詑詒詣誃誼謻譩譯議讉讛议译诒诣谊豙豛豷貖貤貽賹贀贻跇跠踦軼輢轙轶辷迆迤迻逘逸遗遺邑郼酏醫醳醷釔釴鈘鈠鉯銥鎰鏔鐿钇铱镒镱陭隿霬靾頉頤頥顊顗颐飴饐饴駅驛驿骮鮨鯣鳦鶂鶃鶍鷁鷊鷖鷧鷾鸃鹝鹢鹥黓黟黳齮齸","ding":"丁仃叮啶奵定嵿帄忊椗濎玎疔盯矴碇碠磸耵聢腚萣薡虰蝊訂订酊釘鋌錠鐤钉铤锭靪頂顁顶飣饤鼎鼑","kao":"丂尻拷攷栲洘烤犒考銬铐靠髛鮳鯌鲓","qi":"七乞亓亝企俟倛僛其凄剘启呇呮咠唘唭啓啔啟嘁噐器圻埼夡奇契妻娸婍屺岂岐岓崎嵜帺弃忔忯悽愭慼慽憇憩懠戚捿掑摖攲斉斊旂旗晵暣期杞柒栔栖桤桼棄棊棋棨棲榿槭檱櫀欫欺歧气気氣汔汽沏泣淇淒湆湇漆濝炁猉玂玘琦琪璂甈畦疧盀盵矵砌碁碕碛碶磜磧磩祁祇祈祺禥竒簯簱籏粸紪綥綦綨綮綺緀緕纃绮缼罊耆肵脐臍艩芑芞芪萁萋萕葺蕲藄蘄蚑蚔蚚蛣蛴蜝蜞螧蟿蠐褀褄訖諆諬諿讫豈起跂踑蹊軝迄迉邔郪釮錡鏚锜闙霋頎颀騎騏騹骐骑鬐鬿魌鯕鰭鲯鳍鵸鶀鶈麒麡鼜齊齐","shang":"丄上伤傷商垧墒尙尚恦慯扄晌殇殤滳漡熵緔绱蔏螪裳觞觴謪賞贘赏鑜鞝鬺","xia":"丅下乤侠俠傄匣叚吓嚇圷夏夓峡峽懗敮暇柙梺炠烚煆狎狭狹珨瑕疜疨睱瞎硖硤碬磍祫筪縀縖罅翈舝舺蕸虲虾蝦谺赮轄辖遐鍜鎋鎼鏬閕閜陜陿霞颬騢魻鰕鶷黠","han":"丆佄傼兯函凾厈含咁哻唅喊圅垾娢嫨寒屽岾崡嵅悍憨憾捍撖撼旱晗晘暵梒歛汉汗浛浫涆涵漢澏瀚焊焓熯爳猂琀甝皔睅筨罕翰肣莟菡蔊蘫虷蚶蛿蜬蜭螒譀谽豃邗邯酣釬銲鋎鋡閈闬阚雗韓韩頇頷顄顸颔馠馯駻鬫魽鶾鼾","wan":"万丸倇刓剜卍卐唍埦塆壪妧婉婠完宛岏帵弯彎忨惋抏挽捖捥晚晥晩晼杤梚椀汍湾潫澫灣烷玩琓琬畹皖盌睕瞣碗笂紈綩綰纨绾翫脕脘腕芄菀萖萬薍蜿蟃豌貦贃贎踠輐輓鋄鋔錽鎫頑顽","zhang":"丈仉仗傽墇嫜嶂帐帳幛幥张張彰慞扙掌暲杖樟涨涱漲漳獐璋痮瘬瘴瞕礃章粀粻胀脹蔁蟑賬账遧鄣鏱長长障餦騿鱆麞","san":"三仐伞俕傘厁叁壭帴弎散橵毵毶毿犙糁糂糝糣糤繖鏒鏾閐饊馓鬖","ji":"丌丮乩亟亼亽伋伎佶偈偮僟兾冀几击刉刏剂剞剤劑勣卙即卽及叝叽吉咭哜唧喞嗘嘰嚌圾坖垍基塈塉墼妀妓姞姫姬嫉季寂寄屐岌峜嵆嵇嵴嶯己幾庴廭彐彑彶徛忌忣急悸惎愱懻戟戢技挤掎揤撃撠擊擠敧旡既旣暨暩曁朞机极枅梞棘楫極槉槣樭機橶檕檝檵櫅殛毄汲泲洎济済湒漃漈潗激濈濟瀱焏犄犱狤玑璣畸畿疾痵瘠癠癪皀皍矶磯祭禝禨积稘稩稷稽穄穊積穖穧笄笈筓箕箿簊籍紀紒級継緝績繋繼级纪继绩缉罽羁羇羈耤耭肌脊膌臮艥芨芰茍茤荠葪蒺蓟蔇蕀蕺薊薺藉蘎蘮蘻虀虮螏蟣裚襀襋覉覊覬觊觙觭計記誋諅譏譤计讥记诘谻賫賷赍趌跡跻跽踖蹐蹟躋躤躸輯轚辑迹郆鄿銈銡錤鍓鏶鐖鑇鑙际際隮集雞雦雧霁霵霽鞿韲飢饑饥驥骥髻鬾魕魢鯚鰶鰿鱀鱭鱾鲚鲫鳮鵋鶏鶺鷄鷑鸄鸡鹡麂齌齎齏齑","bu":"不佈勏卟吥咘哺喸埔埗埠峬布庯廍怖悑抪捕捗晡柨步歨歩瓿篰簿荹蔀补補誧踄轐逋部郶醭鈽钚钸餔餢鳪鵏鸔","yu":"与乻予于亐伃伛余俁俞俣俼偊傴儥兪匬唹喅喐喩喻噊噳圄圉圫域堉堣堬妤妪娛娯娱媀嫗嬩宇寓寙屿峪峿崳嵎嵛嶎嶼庽庾彧御忬悆惐愈愉愚慾懙戫扜扵挧揄敔斔斞於旕旟昱杅桙棛棜棫楀楡楰榆櫲欎欝欤欲歈歟歶毓浴淢淤淯渔渝湡滪漁潏澚澞澦灪焴煜燏燠爩牏狱狳獄玉玗玙琙瑀瑜璵畭瘀瘉瘐癒盂盓睮矞砡硢硲礇礖礜祤禦禹禺秗稢稶穥穻窬窳竽箊篽籅籞籲紆緎繘纡罭羭羽聿肀育腴臾舁舆與艅艈芋芌茟茰萭萮萸蒮蓣蓹蕍蕷薁蘌蘛虞虶蜟蜮蝓螸衧袬裕褕覦觎誉語諛諭謣譽语谀谕豫貐踰軉輍輿轝込迂迃逳逾遇遹邘郁鄅酑醧鈺銉鋊鋙錥鍝鐭钰閾阈陓隅雓雨雩霱預頨预飫餘饇饫馀馭騟驈驭骬髃鬰鬱鬻魊魚鮽鯲鰅鱊鱼鳿鴥鴧鴪鵒鷠鷸鸆鸒鹆鹬麌齬龉龥","mian":"丏偭免冕勉勔喕娩婂媔嬵宀愐杣棉檰櫋汅沔渑湎澠眄眠矈矊矏糆絻綿緜緬绵缅腼臱芇葂蝒面靣鮸麪麫麵麺黽黾","gai":"丐乢侅匃匄垓姟峐忋戤摡改晐杚概槩槪溉漑瓂畡盖祴絠絯荄葢蓋該该豥賅賌赅郂鈣钙阣陔隑","chou":"丑丒仇侴俦偢儔吜嚋婤嬦帱幬怞惆愁懤抽搊杻杽栦椆殠燽犨犫畴疇瘳皗瞅矁稠筹篘籌紬絒綢绸臭臰菗薵裯讎讐踌躊遚酧酬醜醻雔雠魗","zhuan":"专僎叀啭囀堟塼嫥孨専專撰灷瑑瑼甎砖磗磚竱篆篹籑腞膞蒃蟤襈諯譔賺赚転轉转鄟顓颛饌馔鱄","qie":"且切匧厒妾怯悏惬愜挈朅洯淁癿穕窃竊笡箧篋籡緁聺苆藒蛪踥郄鍥鐑锲鯜","pi":"丕仳伓伾僻劈匹啤噼噽嚊嚭圮坯埤壀媲嫓屁岯崥庀悂憵批披抷揊擗旇朇枇毗毘毞淠潎澼炋焷狉狓琵甓疈疋疲痞癖皮睥砒磇礔礕秛秠稫篺紕纰罴羆翍耚肶脴脾腗膍芘苉蚍蚽蚾蜱螷蠯諀譬豼豾貔辟邳郫釽鈈鈚鈹鉟銔銢錃錍铍闢阰陴霹駓髬魮魾鮍鲏鴄鵧鷿鸊鼙","shi":"世丗乨乭亊事仕似佦使侍兘冟势勢匙十卋叓史呞呩嗜噬埘塒士失奭始姼媞嬕实実室宩寔實尸屍屎峕崼嵵市师師式弑弒徥忕恀恃戺拭拾揓施时旹是昰時枾柹柿栻榁榯氏浉湜湤湿溡溮溼澨濕炻烒煶狮獅瑡眂眎眡睗矢石示礻祏竍笶筮篒簭籂絁舐舓莳葹蒒蒔蓍虱蚀蝕蝨螫褷襫襹視视觢試詩誓諟諡謚識识试诗谥豉豕貰贳軾轼辻适逝遈適遾邿釈释釋釶鈰鉂鉃鉇鉈鉐鉽銴鍦铈食飠飾餙餝饣饰駛驶鮖鯴鰘鰣鰤鲥鲺鳲鳾鶳鸤鼫鼭","qiu":"丘丠俅叴唒囚坵媝崷巯巰恘扏搝梂楸殏毬求汓泅浗渞湭煪犰玌球璆皳盚秋秌穐篍糗紌絿緧肍莍萩蓲蘒虬虯蚯蛷蝤蝵蟗蠤裘觓觩訄訅賕赇趥逎逑遒邱酋醔釓釚釻銶鞦鞧鮂鯄鰌鰍鰽鳅鶖鹙鼽龝","bing":"丙並仌仒併倂偋傡兵冫冰垪寎并幷庰怲抦掤摒昞昺柄栤棅氷炳病眪禀秉稟窉竝苪蛃誁邴鈵鉼鋲陃靐鞆鞞餅餠饼鮩","ye":"业也亪亱倻僷冶叶吔啘嘢噎嚈埜堨墷壄夜嶪嶫抴捓捙掖揶擛擨擪擫晔暍曄曅曗曳曵枼枽椰楪業歋殗洂液漜潱澲烨燁爗爷爺璍皣瞱瞸礏耶腋葉蠮謁谒邺鄓鄴野釾鋣鍱鎁鎑鐷铘靥靨頁页餣饁馌驜鵺鸈","cong":"丛从匆叢囪囱婃孮従徖從忩怱悤悰慒憁暰枞棇樅樬樷欉淙漎漗潀潨灇焧熜爜琮瑽璁瞛篵緫繱聡聦聪聰苁茐葱蓯蔥藂蟌誴謥賨賩鍯鏦騘驄骢","dong":"东侗倲働冬冻凍动動咚垌埬墥姛娻嬞岽峒崠崬徚恫懂戙挏昸東栋棟氡氭洞涷湩硐笗箽絧胨胴腖苳菄董蕫蝀諌迵霘駧鮗鯟鶇鶫鸫鼕鿴","si":"丝亖佀価俬儩兕凘厮厶司咝嗣嘶噝四姒娰媤孠寺巳廝思恖撕斯杫柶楒榹死汜泀泗泤洍涘澌瀃燍牭磃祀禗禠禩私竢笥籭糹絲緦纟缌罳耜肂肆蕬蕼虒蛳蜤螄蟖蟴覗貄釲鈶鈻鉰銯鋖鐁锶颸飔飤飼饲駟騦驷鷥鸶鼶","cheng":"丞乗乘侱偁僜呈城埕堘塍塖娍宬峸庱徎悜惩憆憕懲成承挰掁摚撐撑晟朾枨柽棖棦椉橕橙檉檙泟洆浾湞溗澂澄瀓爯牚珵珹琤畻睈瞠碀秤称程稱穪窚竀筬絾緽罉脀脭荿蛏蟶裎誠诚赪赬逞郕酲鋮鏳鏿鐣铖阷靗頳饓騁騬骋鯎","diu":"丟丢銩铥","liang":"両两亮俍兩凉哴唡啢喨墚悢掚晾梁椋樑涼湸煷簗粮粱糧綡緉脼良蜽裲諒谅踉輌輛輬辆辌量鍄魉魎","you":"丣亴优佑侑偤優卣又友右呦哊唀嚘囿姷孧宥尢尤峟峳幼幽庮忧怣怮悠憂懮攸斿有柚栯梄楢槱櫌櫾沋油泑浟游湵滺瀀牖牗牰犹狖猶猷由疣祐禉秞糿纋羐羑耰聈肬脜苃莜莠莸蒏蕕蚰蚴蜏蝣訧誘诱貁輏輶迶逌逰遊邮郵鄾酉酭釉鈾銪铀铕駀魷鮋鱿鲉麀黝鼬","yan":"严乵俨偃偐偣傿儼兖兗剦匽厌厣厭厳厴咽唁啱喭噞嚥嚴堰塩墕壛壧夵奄妍妟姲姸娫娮嫣嬊嬮嬿孍宴岩崦嵃嵒嵓嶖巌巖巗巘巚延弇彥彦恹愝懕懨戭扊抁掩揅揜敥昖晏暥曕曣曮棪椻椼楌樮檐檿櫩欕沇沿淊淹渰渷湮溎滟演漹灎灔灧灩炎烟烻焉焑焔焰焱煙熖燄燕爓牪狿猒珚琂琰甗盐眼研砚硏硯硽碞礹筵篶簷綖縯罨胭腌臙艳艶艷芫莚菸萒葕蔅虤蜒蝘衍裺褗覎觃觾言訁訮詽諺讌讞讠谚谳豓豔贋贗赝躽軅遃郔郾鄢酀酓酽醃醶醼釅閆閹閻闫阉阎隁隒雁顏顔顩颜餍饜騐験騴驗驠验鬳魇魘鰋鳫鴈鴳鶠鷃鷰鹽麣黡黤黫黬黭黶鼴鼹齞齴龑","sang":"丧喪嗓搡桑桒槡磉褬鎟顙颡","gun":"丨惃棍滚滾璭睔睴磙緄绲蓘蔉衮袞謴輥辊鮌鯀鲧","jiu":"丩久乆九乣倃僦勼匓匛匶厩咎啾奺就廄廏廐慦捄揂揪揫摎救旧朻杦柩柾桕樛欍殧汣灸牞玖疚究糺糾紤纠臼舅舊舏萛赳酒镹阄韭韮鬏鬮鯦鳩鷲鸠鹫麔齨","ge":"个仡佮個割匌各呄咯哥哿嗝嗰圪塥彁愅戈戓戨挌搁搿擱敋格槅櫊歌滆滒牫牱犵獦疙硌箇纥肐胳膈臵舸茖葛虼蛒袼裓觡諽謌輵轕鎶铬镉閣閤阁隔革鞈鞷韐韚騔骼鬲鮯鴐鴚鴿鸽鿔","ya":"丫乛亚亜亞伢俹劜厊压厑厓吖呀哑唖啞圔圠圧垭埡堐壓娅婭孲岈崕崖庌庘押挜掗揠枒桠椏氩氬涯漄牙犽猚猰玡琊瑘痖瘂睚砑稏窫笌聐芽蕥蚜衙襾訝讶軋轧迓錏鐚铔雅鴉鴨鵶鸦鸭齖齾","qiang":"丬呛唴嗆嗴墏墙墻嫱嬙嶈廧強强戕戗戧抢搶斨枪椌槍樯檣溬漒炝熗牄牆猐獇玱瑲篬繈繦羌羗羟羥羫羻腔艢蔃蔷薔蘠蜣襁謒跄蹌蹡錆鎗鏘鏹锖锵镪","zhong":"中仲伀众偅冢刣喠堹塚塜妐妕媑尰幒彸忠柊歱汷泈炂煄狆瘇盅眾祌种種穜筗籦終终肿腫舯茽蔠蚛螤螽衆衳衶衷諥踵蹱重鈡銿鍾鐘钟锺鴤鼨","jie":"丯介借倢偼傑刦刧刼劫劼卩卪吤喈喼嗟堦堺姐婕媎媘媫嫅孑尐屆届岊岕崨嵥嶻巀幯庎徣悈戒截拮捷接掲掶揭擑擮昅杰桀桝椄楐楬楶榤檞櫭毑洁湝滐潔煯犗玠琾界畍疌疖疥痎癤皆睫砎碣礍秸稭竭節結絜结羯脻节芥莭菨蓵蚧蛶蜐蝍蝔蠘蠞蠽街衱衸袺褯解觧訐詰誡誱謯讦诫踕迼鉣鍻鎅阶階鞂鞊颉飷骱魝魪鮚鲒鶛","feng":"丰仹俸偑僼冯凤凨凬凮唪堸夆奉妦寷封峯峰崶捀摓枫桻楓檒沣沨浲湗溄漨灃烽焨煈犎猦琒甮疯瘋盽砜碸篈綘縫缝艂葑蘴蜂蠭覂諷讽豐賵赗逢鄷酆鋒鎽鏠锋闏霻靊風飌风馮鳯鳳鴌麷","guan":"丱倌关冠官悹悺惯慣掼摜棺樌毌泴涫潅灌爟琯瓘痯瘝癏盥矔礶祼窤筦管罆罐舘莞蒄覌観觀观貫贯躀輨遦錧鏆鑵関闗關雚館馆鰥鱞鱹鳏鳤鸛鹳","chuan":"串传傳僢剶喘圌巛川暷椽歂氚汌猭玔瑏穿篅舛舡舩船荈賗踳輲遄釧钏鶨","chan":"丳产僝儃儳冁刬剗剷劖啴嘽嚵囅壥婵嬋嵼巉幝幨廛忏懴懺搀摌摲攙斺旵梴棎欃毚浐湹滻潹潺澶瀍瀺灛煘燀獑產産硟磛禅禪簅緾繟纏纒缠羼艬蒇蕆蝉蟬蟾裧襜覘觇誗諂譂讇讒谄谗躔辴辿鄽酁鉆鋋鋓鏟鑱铲镡镵閳闡阐韂顫颤饞馋骣","lin":"临亃僯冧凛凜厸吝啉壣崊嶙廩廪恡悋懍懔拎撛斴晽暽林橉檁檩淋潾澟瀶焛燐獜琳璘甐疄痳癛癝瞵碄磷箖粦粼繗翷膦臨菻蔺藺賃赁蹸躏躙躪轔轥辚遴邻鄰鏻閵隣霖驎鱗鳞麐麟","zhuo":"丵倬劅卓叕啄啅圴妰娺彴拙捉撯擆擢斀斫斱斲斵晫桌梲棁棳椓槕櫡汋浊浞涿濁濯灂灼炪烵犳琸硺禚穛穱窡窧篧籗籱罬茁蠗蠿諁諑謶诼酌鋜鐯鐲镯鵫鷟","zhu":"丶主伫佇住侏劚助劯嘱囑坾墸壴孎宔嵀拄斸曯朱杼柱株槠樦橥櫧櫫欘殶泏注洙渚潴濐瀦灟炢炷烛煑煮燭爥猪珠疰瘃眝瞩矚砫硃祝祩秼窋竚竹竺笁笜筑筯箸築篫紵紸絑纻罜羜翥舳苎茱茿莇蛀蛛蝫蠋蠩蠾袾註詝誅諸诛诸豬貯贮跓跦躅軴迬逐邾鉒銖鋳鑄钃铢铸陼霔馵駐駯驻鮢鯺鱁鴸麆麈鼄","ba":"丷仈八叐叭吧哵坝坺垻墢壩夿妭岜峇巴巼弝扒把抜拔捌朳柭欛灞炦爸犮玐疤癹矲笆粑紦罢罷羓耙胈芭茇菝蚆覇詙豝跁跋軷釛釟鈀钯霸靶颰魃魞鮊鲃鲅鲌鼥","dan":"丹亶伔但僤儋刐勯匰单単啖啗啿單嘾噉嚪妉媅帎弹弾彈惮憚憺抌担掸撢撣擔旦柦殚殫氮沊泹淡澸澹狚玬瓭甔疍疸瘅癉癚眈砃禫窞箪簞紞繵耼耽聃聸胆腅膽萏蓞蛋蜑衴褝襌觛誕诞贉赕躭郸鄲霮頕饏馾駳髧鴠黕黮鿕","wei":"为伟伪位偉偎偽僞儰卫危厃叞味唯喂喡喴囗围圍圩墛壝委威娓媁媙媦寪尉尾屗峗峞崣嵔嵬嶶巍帏帷幃徫微惟愄愇慰懀捤揋揻撱斖暐未桅梶椲椳楲欈沩洈洧浘涠渨渭湋溈溦潍潙潿濰濻瀢炜為烓煀煒煟煨熭燰爲犚犩猥猬玮琟瑋璏畏痏痿癓硊硙碨磈磑維緭緯縅纬维罻胃腲艉芛苇苿荱菋萎葦葨葳蒍蓶蔚蔿薇薳藯蘶蜲蜼蝛蝟螱衛衞褽覣覹詴諉謂讆讏诿谓踓躗躛軎轊违逶違鄬醀鍏鍡鏏闈闱隇隈霨霺韋韑韙韡韦韪頠颹餧餵饖骩骪骫魏鮇鮠鮪鰃鰄鲔鳂鳚","jing":"丼井京亰俓倞傹儆兢净凈刭剄坓坕坙境妌婙婛婧宑巠幜弪弳径徑惊憬憼敬旌旍景晶暻曔桱梷橸汫汬泾浄涇淨瀞燝猄獍璄璟璥痉痙睛秔稉穽竞竟竧竫競竸粳精経經经聙肼胫脛腈茎荆荊莖菁葏蟼誩警踁迳逕鏡镜阱靓靖静靚靜頚頸颈驚鯨鲸鵛鶁鶄麖麠鼱","li":"丽例俐俚俪傈儮儷兣凓刕利剓剺劙力励勵历厉厘厤厯厲吏呖哩唎唳喱嚟嚦囄囇坜塛壢娌娳婯嫠孋孷屴岦峛峢峲巁廲悡悧悷慄戾搮攊攦攭斄暦曆曞朸李杝枥栃栎栗栛梨梩梸棃棙樆檪櫔櫟櫪欐欚歴歷沥沴浬涖溧漓澧濿瀝灕爄爏犁犂犡狸猁珕理琍瑮璃瓅瓈瓑瓥疠疬痢癘癧皪盠盭睝砅砺砾磿礪礫礰礼禮禲离秝穲立竰笠筣篥篱籬粒粝粴糎糲綟縭纚缡罹脷艃苈苙茘荔荲莅莉菞蒚蒞蓠蔾藜藶蘺蚸蛎蛠蜊蜧蝷蟍蟸蠇蠡蠣蠫裏裡褵觻詈謧讈豊貍赲跞躒轢轣轹逦邌邐郦酈醨醴里鉝鋫鋰錅鎘鏫鑗锂隶隷隸離雳靂靋驪骊鬁鯉鯏鯬鱧鱱鱳鱺鲡鲤鳢鳨鴗鵹鷅鸝鹂麗麜黎黧","ju":"举乬侷俱倨倶僪具冣凥剧劇勮匊句咀啹埧埾壉姖娵婅婮寠局居屦屨岠崌巈巨巪弆怇怐怚惧愳懅懼抅拒拘拠挙挶据掬據擧昛桔梮椇椈椐榉榘橘檋櫸欅歫毩毱沮泃泦洰涺淗湨澽炬烥焗爠犋犑狊狙琚疽痀眗矩砠秬窭窶筥簴粔粷罝耟聚聥腒舉艍苣苴莒菊菹蒟蘜虡蚷蜛袓裾襷詎諊讵豦貗趄趜跔跙距跼踘踞踽蹫躆躹輂遽邭郹醵鉅鋦鋸鐻钜锔锯閰陱雎鞠鞫颶飓駏駒駶驧驹鮈鮔鴡鵙鵴鶋鶪鼰鼳齟龃","pie":"丿嫳撆撇暼氕瞥苤鐅","fu":"乀乶付伏伕佛俌俘俛俯偩傅冨冹凫刜副匐呋呒咈咐哹嘸坿垘垺复夫妇妋姇娐婦媍嬔孚孵富尃岪峊巿幅幞府弗弣彿復怤怫懯扶抚拂拊捬撨撫敷斧旉服枎柎柫栿桴棴椨椱榑氟泭洑浮涪滏澓炥烰焤父玞玸琈甫甶畉畐痡癁盙砆砩祓祔福禣秿稃稪竎符笰筟箙簠粰糐紨紱紼絥綍綒緮縛绂绋缚罘罦翇肤胕腐腑腹膚艀艴芙芣苻茀茯荂荴莩菔萯葍蕧虙蚥蚨蚹蛗蜅蜉蝜蝠蝮衭袝袱複褔襆襥覄覆訃詂諨讣豧負賦賻负赋赙赴趺跗踾輔輹輻辅辐邞郙郛鄜酜釜釡鈇鉘鉜鍑鍢阜阝附陚韍韨頫颫馥駙驸髴鬴鮄鮒鮲鰒鲋鳆鳧鳬鳺鴔鵩鶝麩麬麱麸黻黼","nai":"乃倷奈奶妳嬭孻廼摨柰氖渿熋疓耏耐腉艿萘螚褦迺釢錼鼐","wu":"乄乌五仵伆伍侮俉倵儛兀剭务務勿午卼吳吴吾呉呜唔啎嗚圬坞塢奦妩娪娬婺嫵寤屋屼岉嵍嵨巫庑廡弙忢忤怃悞悟悮憮戊扤捂摀敄无旿晤杇杌梧橆歍武毋汙汚污洖洿浯溩潕烏焐無熃熓物牾玝珷珸瑦璑甒痦矹碔祦禑窏窹箼粅舞芜芴茣莁蕪蘁蜈螐蟱誈誣誤譕诬误躌迕逜邬郚鄔鋈錻鎢钨铻阢隖雺雾霚霧靰騖骛鯃鰞鴮鵐鵡鶩鷡鹀鹉鹜鼯鼿齀","tuo":"乇仛佗侂咃唾坨堶妥媠嫷岮庹彵托扡拕拖挩捝杔柝椭楕槖橐橢毤毻汑沰沱沲涶狏砣砤碢箨籜紽脫脱莌萚蘀袉袥託讬跅跎迱酡陀陁飥饦馱駄駝駞騨驒驝驮驼鬌魠鮀鰖鴕鵎鸵鼉鼍鼧","me":"么嚒嚜濹癦麼","zhi":"之乿侄俧倁値值偫傂儨凪制劕劧卮厔只吱咫嗭址坁坧垁埴執墆墌夂妷姪娡嬂寘峙崻巵帋帙帜幟庢庤廌彘徏徔徝徵志忮怾恉慹憄懥懫戠执扺扻抧挃指挚掷搘搱摭摯擲擳支旘旨晊智枝枳柣栀栉桎梔梽植椥楖榰樴櫍櫛止殖汁汥汦沚治泜洔洷淔淽滍滞滯漐潌瀄炙熫犆狾猘瓆瓡畤疐疷疻痔痣直知砋礩祉祑祗祬禃禔秓秖秩秪秲秷稙稚稺穉窒筫紙紩絷綕緻縶織纸织置翐聀职職肢胑胝脂膣膱至致臸芖芝芷茋藢蘵蛭蜘螲蟙衹衼袟袠製襧覟觗觯觶訨誌豑豒豸貭質贄质贽趾跖跱踬踯蹠躑躓軄軹軽輊轵轾迣郅酯釞鉄銍鋕鑕铚锧阤阯陟隲隻雉馶馽駤騭騺驇骘鯯鳷鴙鴲鷙鸷黹鼅鿵","zha":"乍偧劄厏吒咤哳喳奓宱扎抯拃挓揸搩搾摣札柞柤査栅楂榨樝渣溠灹炸煠牐甴痄皶皻眨砟箚耫苲蚱蚻觰詐譇譗诈踷醡鍘铡閘闸霅鮓鮺鲊鲝齄齇","hu":"乎乕乥乯互俿冱冴匢匫呼唬唿喖嗀嘑嘝嚛囫垀壶壷壺婟媩嫭嫮寣岵帍幠弖弧忽怘怙恗惚戯戶户戸戽扈抇护搰摢斛昈昒曶枑楛楜槲槴歑汻沍沪泘浒淴湖滬滸滹瀫烀焀煳熩狐猢琥瑚瓠瓳祜笏箶簄粐糊絗綔縠胡膴芐苸萀葫蔛蔰虍虎虖虝蝴螜衚觳謼護軤轷鄠醐錿鍙鍸隺雐雽韄頀頶餬鬍魱鯱鰗鱯鳠鳸鵠鶘鶦鸌鹕鹱","fa":"乏伐佱傠发垡姂彂栰橃沷法浌灋珐琺疺発發瞂砝笩筏罚罰罸茷蕟藅醱鍅閥阀髪髮","le":"乐了仂叻忇扐楽樂氻泐玏砳竻簕肋艻阞韷餎饹鰳鳓","yin":"乑乚侌冘凐印吟吲喑噖噾嚚囙因圁垔垠垽堙堷夤姻婣婬寅尹峾崟崯嶾廕廴引愔慇慭憖憗懚斦朄栶檃檭檼櫽歅殥殷氤泿洇洕淫淾湚溵滛濥濦烎犾狺猌珢璌瘖瘾癊癮碒磤禋秵筃粌絪緸胤苂茚茵荫荶蒑蔩蔭蘟蚓螾蟫裀訔訚訡誾諲讔赺趛輑鄞酳鈏鈝銀銦铟银闉阥阴陰陻隂隐隠隱霒霠霪靷鞇音韾飮飲饮駰骃鮣鷣齗龂","ping":"乒俜凭凴呯坪塀娉屏屛岼帡帲幈平慿憑枰檘泙洴涄淜焩玶瓶甁甹砯竮箳簈缾聠胓艵苹荓萍蓱蘋蚲蛢評评軿輧郱頩鮃鲆","pang":"乓厐厖嗙嫎庞徬旁沗滂炐耪肨胖胮膖舽螃覫逄雱霶鳑龎龐","qiao":"乔侨俏僑僺劁喬嘺墝墽嫶峭嵪巧帩幧悄愀憔撬撽敲桥槗樵橇橋殻毃燆犞癄瞧硗硚磽礄窍竅繑缲翘翹荍荞菬蕎藮誚譙诮谯趫趬跷踍蹺躈郻鄡鄥釥鍫鍬鐈鐰锹陗鞒鞘鞩鞽韒頝顦骹髚髜","guai":"乖叏夬怪恠拐掴摑枴柺箉","mie":"乜吀咩哶孭幭懱搣櫗滅灭烕篾蔑薎蠛衊覕鑖鱴鴓","xi":"习係俙傒僖兮凞匸卌卥厀吸呬咥唏唽喜喺嘻噏嚱囍墍壐夕奚媳嬆嬉屃屖屣屭嵠嶍嶲巇希席徆徙徯忚忥怬怸恄恓息悉悕惁惜慀憘憙戏戱戲扱扸昔晞晰晳暿曦析枲桸椞椺榽槢樨橀橲檄欯欷歖氥汐洗浠淅渓溪滊漇漝潝潟澙烯焁焈焟焬煕熂熄熈熙熹熺熻燨爔牺犀犔犠犧狶玺琋璽瘜皙盻睎瞦矖矽硒磎磶礂禊禧稀稧穸窸粞糦系細綌緆縘縰繥繫细绤羲習翕翖肸肹膝舃舄舾莃菥葈葸蒠蒵蓆蓰蕮薂虩蜥螅螇蟋蟢蠵衋袭襲西覀覡覤觋觹觽觿諰謑謵譆谿豀豨豯貕赥赩趇趘蹝躧邜郋郗郤鄎酅醯釐釳釸鈢鉨鉩錫鎴鏭鑴铣锡闟阋隙隟隰隵雟霫霼飁餏餼饩饻騱騽驨鬩鯑鰼鱚鳛鵗鸂黖鼷","xiang":"乡享亯佭像勨厢向响啌嚮塂姠嶑巷庠廂忀想晑曏栙楿橡欀湘珦瓖瓨相祥稥箱絴緗缃缿翔膷芗萫葙薌蚃蟓蠁衖襄襐詳详象跭郷鄉鄊鄕銄銗鐌鑲镶響項项飨餉饗饟饷香驤骧鮝鯗鱌鱜鱶鲞麘","shu":"书侸倏倐儵叔咰塾墅姝婌孰尌尗属屬庶庻怷恕戍抒捒掓摅攄数數暏暑曙書朮术束杸枢树梳樞樹橾殊殳毹毺沭淑漱潄潻澍濖瀭焂熟瑹璹疎疏癙秫竖竪糬紓絉綀纾署腧舒荗菽蒁蔬薥薯藷虪蜀蠴術裋襡襩豎贖赎跾踈軗輸输述鄃鉥錰鏣陎隃鮛鱪鱰鵨鶐鸀黍鼠鼡","dou":"乧兜兠吺唗唞抖斗斣枓梪橷毭浢痘窦竇篼脰荳蔸蚪豆逗郖都酘鈄閗闘阧陡餖饾鬥鬦鬪鬬鬭","nang":"乪儾嚢囊囔擃攮曩欜灢蠰譨饢馕鬞齉","jia":"乫价伽佳假傢價加唊嘉圿埉夹夾婽嫁家岬幏徦忦恝戛戞扴抸拁斚斝架枷梜椵榎榢槚檟毠泇浃浹犌猳玾珈甲痂瘕稼笳糘耞胛腵茄荚莢葭蛱蛺袈裌豭貑賈贾跏跲迦郏郟鉀鉫鉿鋏鎵钾铗镓頬頰颊餄駕驾鴶鵊麚","mao":"乮兞冃冇冐冒卯堥夘媢峁帽愗懋戼旄昴暓枆柕楙毛毷氂泖渵牦犛猫瑁皃眊瞀矛笷罞耄芼茂茅茆萺蓩蝐蝥蟊袤覒貌貓貿贸軞鄚鄮酕錨铆锚髦髳鶜","mai":"买佅劢勱卖嘪埋売脈脉荬蕒薶衇買賣迈邁霡霢霾鷶麥麦鿏鿺","luan":"乱亂卵圝圞奱娈孌孪孿峦巒挛攣曫栾欒滦灓灤癴癵羉脔臠虊釠銮鑾鵉鸞鸾","zi":"乲仔倳兹剚吇呰咨啙嗞姉姊姕姿子字孜孳孶崰嵫恣杍栥梓椔榟橴淄渍湽滋滓漬澬牸玆璾眥眦矷禌秄秭秶稵笫籽粢紎紫緇缁耔胏胔胾自芓茊茡茲荢葘蓻虸觜訾訿諮谘貲資赀资赼趑趦輜輺辎鄑釨鈭錙鍿鎡锱镃頾頿髭鯔鰦鲻鶅鼒齍龇","ru":"乳侞儒入嗕嚅如媷嬬孺嶿帤扖擩曘杁桇汝洳渪溽濡燸筎縟缛肗茹蒘蓐蕠薷蝡蠕袽褥襦辱邚鄏醹銣铷顬颥鱬鳰鴑鴽","xue":"乴削吷坹壆学學岤峃嶨斈桖樰泶澩瀥燢狘疶穴膤艝茓蒆薛血袕觷謔谑趐踅轌辥辪雤雪靴鞾鱈鳕鷽鸴","sha":"乷倽傻儍刹剎厦唦唼啑啥喢帹廈杀桬榝樧歃殺毮沙煞猀痧砂硰箑粆紗繌纱翜翣莎萐蔱裟鎩铩閯霎魦鯊鯋鲨","na":"乸吶呐哪嗱妠娜拏拿挐捺笝納纳肭蒳衲袦豽貀軜那鈉鎿钠镎雫靹魶","gan":"乹亁仠倝凎凲坩尲尴尶尷干幹忓感扞擀攼敢旰杆柑桿榦橄檊汵泔淦漧澉灨玕甘疳皯盰矸秆稈竿笴筸簳粓紺绀肝芉苷衦詌贑贛赣赶趕迀酐骭魐鰔鱤鳡鳱","suo":"乺傞唆唢嗍嗦嗩娑惢所摍暛桫梭溑溹琐琑瑣璅睃簑簔索縮缩羧莏蓑蜶褨趖逤鎈鎍鎖鎻鏁锁髿鮻","cui":"乼伜倅催凗啐啛墔崔嶉忰悴慛摧榱槯毳淬漼濢焠獕璀疩瘁皠磪竁粋粹紣綷縗缞翆翠脃脆脺膬膵臎萃襊趡鏙顇","zhe":"乽厇哲啠啫喆嗻嚞埑嫬悊折摺晢晣柘樜歽浙淛潪着矺砓磔禇籷粍者著蔗虴蛰蜇蟄蟅袩褶襵詟謫謺讁讋谪赭輒輙轍辄辙这這遮銸锗馲鮿鷓鹧","qian":"乾仟仱佥俔倩偂傔僉儙兛凵刋前千嗛圱圲堑塹墘壍奷婜媊嬱孅孯岍岒嵌嵰忴悓悭愆慊慳扦扲拑拪掔掮揵搴撁攐攑攓杄棈椠榩槏槧橬檶櫏欠欦歉歬汘汧浅淺潛潜濳灊牵牽瓩皘竏签箝箞篏篟簽籖籤粁綪縴繾缱羬肷脥膁臤芊芡茜茾蒨蔳蕁虔蚈蜸褰諐謙譴谦谴谸軡輤迁遣遷釺鈆鈐鉗鉛銭錢鎆鏲鑓钎钤钱钳铅阡雃靬韆顅騚騝騫骞鬜鬝鰜鰬鵮鹐黔黚","gui":"亀佹傀刽刿劊劌匦匭匱厬圭垝妫姽媯嫢嬀宄嶡巂帰庋庪廆归恑摫撌攰攱昋晷朹柜桂桧椝椢槶槻槼檜櫃櫷歸氿湀炔猤珪瑰璝瓌癐癸皈瞡瞶硅祪禬窐筀簂簋胿膭茥蓕蛫螝蟡袿襘規规觤詭诡貴贵跪軌轨邽郌閨闺陒鞼騩鬶鬹鬼鮭鱖鱥鲑鳜龜龟","jue":"亅倔傕决刔劂勪匷厥噘噱嚼孒孓屩屫崛嶥弡彏憠憰戄抉挗捔掘撅撧攫斍桷橛橜欔欮殌氒決泬灍焳熦爑爝爴爵獗玃玦玨珏瑴疦瘚矍矡砄絕絶绝臄芵蕝蕨虳蚗蟨蟩覐覚覺觉觖觼訣譎诀谲貜赽趉趹蹶蹷蹻躩逫鈌鐍鐝钁镢駃鴂鴃鶌鷢龣","ma":"亇傌吗唛嗎嘛嘜妈媽嫲嬤嬷孖杩榪溤犘犸獁玛瑪痲睰码碼礣祃禡罵蔴蚂螞蟆蟇遤鎷閁馬駡马骂鬕鰢鷌麻","zheng":"争佂凧埩塣姃媜峥崝崢帧幀征徰徴怔愸抍拯挣掙掟揁撜政整晸正氶炡烝爭狰猙症癥眐睁睜筝箏篜糽聇蒸証諍證证诤踭郑鄭鉦錚钲铮鬇鯖鴊","er":"二佴侕儿児兒刵厼咡唲尒尓尔峏弍弐栭栮樲毦洏洱爾珥粫而耳聏胹荋薾衈袻誀貮貳贰趰輀轜迩邇鉺铒陑隭餌饵駬髵鮞鲕鴯鸸","chu":"亍俶傗储儊儲処出刍初厨嘼埱处媰岀幮廚怵憷拀搐摴敊斶杵柷椘楚楮榋樗橱橻檚櫉櫥欪歜滀滁濋犓珿琡璴畜矗础礎竌竐篨絀绌耡臅芻蒢蒭蓫蕏藸處蜍蟵褚触觸諔豖豠貙趎踀蹰躇躕鄐鉏鋤锄閦除雏雛鶵黜齣齭齼","kui":"亏刲匮喟喹嘳夔奎媿嬇尯岿巋巙悝愦愧憒戣揆晆暌楏楑樻櫆欳溃潰煃犪盔睽瞆窥窺篑簣籄聧聩聭聵腃葵蒉蕢藈蘬蘷虁虧蝰謉跬蹞躨逵鄈鍨鍷鐀鑎闚隗頄頍頯顝餽饋馈馗騤骙魁","yun":"云伝傊允勻匀喗囩夽奫妘孕恽惲愠愪慍抎抣昀晕暈枟橒殒殞氲氳沄涢溳澐煴熅熉熨狁畇眃磒秐筠筼篔紜緷緼縕縜繧纭缊耘耺腪芸荺蒀蒕蒷蕓蕴薀藴蘊蝹褞賱贇赟运運郓郧鄆鄖酝醖醞鈗鋆阭陨隕雲霣韗韞韫韵韻頵餫馧馻齫齳","sui":"亗倠哸埣夊嬘岁嵗旞檖歲歳浽滖澻濉瀡煫熣燧璲瓍眭睟睢砕碎祟禭穂穗穟綏繀繐繸绥膸芕荽荾葰虽襚誶譢谇賥遀遂邃鐆鐩隋随隧隨雖鞖韢髄髓","gen":"亘亙哏揯搄根艮茛跟","xie":"些亵伳偕偞偰僁写冩劦勰协協卨卸嗋噧垥塮夑奊娎媟寫屑屓屟屧峫嶰廨徢恊愶懈拹挟挾揳携撷擕擷攜斜旪暬械楔榍榭歇泄泻洩渫澥瀉瀣灺炧炨烲焎熁燮燲爕猲獬瑎祄禼糏紲絏絬綊緤緳繲纈绁缬缷翓胁脅脇脋膎薢薤藛蝎蝢蟹蠍蠏衺褉褻襭諧謝讗谐谢躞邂邪鞋鞢鞵韰頡齂齘齛齥龤","tou":"亠偷偸头妵婾媮投敨紏綉緰蘣透鋀鍮钭頭飳骰黈","wang":"亡亾仼兦妄尣尩尪尫彺往徃徍忘惘旺暀望朢枉棢汪瀇王盳網网罒罔莣菵蚟蛧蝄誷輞辋迋魍","kang":"亢伉匟囥嫝嵻康忼慷扛抗摃槺漮炕犺砊穅粇糠躿邟鈧鏮钪閌闶鱇","da":"亣剳匒呾咑哒嗒噠垯墶大妲怛打搭撘汏沓炟燵畗畣瘩眔笚笪答繨羍耷荅荙薘蟽褡詚跶躂达迏迖迚逹達鎉鎝鐽阘靼鞑韃龖龘","jiao":"交佼侥僥僬儌剿劋叫呌嘂嘄嘦噍噭姣娇嬌嬓孂峤峧嶕嶠嶣徺徼恔憍憿挍挢捁搅摷撟撹攪敎教敫敽敿斠晈暞曒椒櫵浇湫湬滘漖潐澆灚烄焦煍燋燞狡獥珓璬皎皦皭矫矯礁穚窌窖笅簥絞繳纐绞缴胶脚腳膠膲臫艽芁茭茮蕉藠虠蛟蟜蟭角訆譑譥賋趭跤踋較轇轎轿较郊酵醮釂鉸鐎铰隦餃饺驕骄鮫鱎鲛鵁鵤鷦鷮鹪","hai":"亥咍咳嗐嗨嚡塰妎孩害氦海烸胲还還酼醢頦餀饚駭駴骇骸","heng":"亨哼啈堼姮恆恒悙桁横橫涥烆胻脝蘅衡鑅鴴鵆鸻","mu":"亩仫凩募坶墓墲姆峔幕幙慔慕拇暮木朰楘母毣毪氁沐炑牡牧牳狇畆畒畝畞畮目睦砪穆縸胟艒苜莯蚞踇鉧鉬钼雮霂鞪","ting":"亭侹停厅厛听圢娗婷嵉庁庭廰廳廷挺桯梃楟榳汀涏渟烃烴烶珽町甼筳綎耓聤聴聼聽脡艇艼莛葶蜓蝏誔諪邒閮霆鞓頲颋鼮","qin":"亲侵勤吢吣唚嗪噙坅埁媇嫀寑寝寢寴嵚嶔庈慬懃懄抋捦揿搇撳擒斳昑梫檎欽沁溱澿瀙珡琴琹瘽禽秦笉綅耹芩芹菣菦菳藽蚙螓螼蠄衾親誛赾鈙鈫鋟钦锓雂靲顉駸骎鬵鮼鳹鵭","bo":"亳仢伯侼僠僰剝剥勃博卜哱啵嚗孹嶓帗帛愽懪拨挬搏撥播檗欂波浡淿渤溊煿牔犦犻狛猼玻瓝瓟癶癷盋砵碆礡礴秡箔箥簙簸糪紴缽肑胉脖膊舶艊苩菠萡葧蔔蘗袚袯袰袹襏襮譒豰跛踣蹳郣鈸鉑鉢鋍鎛鑮钵钹铂镈餑餺饽馎馛馞駁駮驋驳髆髉鮁鱍鵓鹁","lian":"亷僆劆匲匳嗹噒堜奁奩媡嫾嬚帘廉怜恋慩憐戀摙敛斂梿楝槤櫣殓殮浰涟湅溓漣潋澰濂濓瀲炼煉熑燫琏瑓璉磏簾籢籨練縺纞练羷翴联聨聫聮聯脸臁臉莲萰蓮蔹薕蘝蘞螊蠊裢裣褳襝覝謰蹥连連鄻錬鍊鎌鏈鐮链镰鬑鰊鰱鲢","duo":"亸凙刴剁剟剫咄哆哚喥嚉嚲垛垜埵堕墮墯多夛夺奪奲尮崜嶞惰憜挅挆掇敓敚敠敪朵朶柁柮桗椯毲畓痥綞缍舵裰趓跢跥跺踱躱躲軃鈬鍺鐸铎陊陏飿饳鮵鵽","men":"亹们們悶懑懣扪捫暪椚焖燜玧璊菛虋鍆钔門閅门闷","ren":"人亻仁仞仭任刃刄壬妊姙屻岃忈忍忎扨朲杒栠栣梕棯牣祍秂秹稔紉紝絍綛纫纴肕腍芢荏荵葚衽袵訒認认讱躵軔轫鈓銋靭靱韌韧飪餁饪魜鵀","shen":"什伸侁侺兟呻哂堔妽姺娠婶嬸审宷審屾峷弞愼慎扟敒昚曋曑柛棽椹榊氠沈涁深渖渗滲瀋燊珅甚甡甧申瘆瘮眒眘瞫矤矧砷神祳穼籶籸紳绅罙罧肾胂脤腎莘葠蓡蔘薓蜃蜄裑覾訠訷詵諗讅诜谂谉身邥鋠頣駪魫鯓鯵鰰鰺鲹鵢","ze":"仄伬则則唶啧嘖夨嫧崱帻幘庂択择捑擇昃昗樍歵汄沢泎泽溭澤皟瞔矠礋笮箦簀舴蔶蠌襗諎謮責賾责赜迮鸅齚齰","jin":"仅今伒侭僅僸儘兓凚劤劲勁卺厪唫噤嚍埐堇堻墐壗妗嫤嬧寖尽嶜巹巾廑惍搢斤晉晋枃槿歏殣津浕浸溍漌濅濜烬煡燼珒琎琻瑨瑾璡璶盡矜矝砛祲禁筋紟紧緊縉缙荕荩菫蓳藎衿襟覲觐觔謹谨賮贐赆近进進金釒釿錦钅锦靳饉馑鹶黅齽","pu":"仆僕匍噗圃圑圤墣巬巭扑撲擈攴攵普暜曝朴樸檏氆浦溥潽濮瀑炇烳獛璞瞨穙纀脯舖舗莆菐菩葡蒱蒲諩譜谱贌蹼酺鋪鏷鐠铺镤镨陠鯆","reng":"仍扔礽芿辸陾","fo":"仏坲梻","lun":"仑伦侖倫囵圇埨婨崘崙惀抡掄棆沦淪溣碖磮稐綸纶耣腀菕蜦論论踚輪轮錀陯鯩","cang":"仓仺伧倉傖嵢欌沧滄濸獊舱艙苍蒼藏螥賶鑶鶬鸧","ta":"他侤咜嚃嚺塌塔墖她它崉拓挞搨撻榙榻橽毾涾溚溻澾濌牠狧獭獺祂禢褟誻譶趿踏蹋蹹躢遝遢錔铊闒闥闧闼鞜鞳鮙鰨鳎鿎","xian":"仙仚伣伭佡僊僩僲僴先冼县咞咸哯唌啣嘕垷壏奾妶姭娊娨娴娹婱嫌嫺嫻嬐宪尟尠屳岘峴崄嶮幰廯弦忺憪憲憸挦掀搟撊撏攇攕显晛暹杴枮橌櫶毨氙涀涎湺澖瀗灦烍燹狝猃献獫獮獻玁现珗現甉痫癇癎県睍瞯硍礥祆禒秈稴筅箲籼粯糮絃絤綫線縣繊纎纖纤线缐羡羨胘腺臔臽舷苋苮莧莶薟藓藖蘚蚬蚿蛝蜆衔衘褼襳誢誸諴譣豏賢贒贤赻跣跹蹮躚輱酰醎銑銛銜鋧錎鍁鍌鑦铦锨閑閒闲限陥险陷険險霰韅韯韱顕顯餡馅馦鮮鱻鲜鶱鷳鷴鷼鹇鹹麙麲鼸","hong":"仜叿吰吽呍哄嗊嚝垬妅娂宏宖弘彋揈撔晎汯泓洪浤渱渹潂澋澒灴烘焢玒玜硔硡竑竤粠紅紘紭綋红纮翃翝耾苰荭葒葓蕻薨虹訇訌讧谹谼谾軣輷轟轰鈜鉷銾鋐鍧閎閧闀闂闳霐霟鞃鬨魟鴻鸿黉黌","tong":"仝佟僮勭同哃嗵囲峂峝庝彤恸慟憅捅晍曈朣桐桶樋橦氃浵潼炵烔燑犝狪獞痌痛眮瞳砼秱童筒筩粡統綂统膧茼蓪蚒衕詷赨通酮鉖鉵銅铜餇鮦鲖","dai":"代侢傣叇呆呔垈埭岱帒带帯帶廗待怠懛戴曃柋歹殆瀻獃玳瑇甙簤紿緿绐艜蚮袋襶貸贷蹛軑軚軩轪迨逮霴靆骀鮘鴏黛黱","ling":"令伶凌刢另呤囹坽夌姈婈孁岭岺嶺彾掕昤朎柃棂櫺欞泠淩澪瀮灵炩燯爧狑玲琌瓴皊砱祾秢竛笭紷綾绫羚翎聆舲苓菱蓤蔆蕶蘦蛉衑袊裬詅跉軨酃醽鈴錂铃閝阾陵零霊霗霛霝靈領领駖魿鯪鲮鴒鸰鹷麢齡齢龄龗","chao":"仦仯勦吵嘲巐巢巣弨怊抄晁朝樔欩漅潮炒焣焯煼牊眧窲罺耖觘訬謿超轈鄛鈔钞麨鼂鼌","chang":"仧仩伥倀倡偿僘償兏厂厰唱嘗嚐场場塲娼嫦尝常廠徜怅悵惝敞昌昶晿暢椙氅淐焻猖玚琩瑒瑺瓺甞畅畼肠腸膓苌菖萇蟐裮誯鋹鋿錩鏛锠镸閶阊韔鬯鯧鱨鲳鲿鼚","sa":"仨卅挱挲摋撒櫒泧洒潵灑脎萨薩虄訯躠鈒钑隡靸颯飒馺","fan":"仮凡凢凣勫匥反噃墦奿婏嬎嬏帆幡忛憣払旙旛杋柉梵棥樊橎氾汎泛渢滼瀪瀿烦煩燔犯璠畈番盕矾礬笲笵範籓籵緐繁繙羳翻膰舤舧范蕃薠藩蘩蠜襎訉販贩蹯軓軬轓返釩鐇鐢钒颿飜飯飰饭鱕鷭","yang":"仰佒佯傟养劷咉坱垟央姎岟崵崸徉怏恙慃懩扬抰揚攁敭旸昜暘杨柍样楊楧様樣殃氜氧氱泱洋漾瀁炀炴烊煬珜疡痒瘍癢眏眻礢禓秧紻羊羏羕羪胦蛘蝆詇諹軮輰鉠鍚鐊钖阦阳陽雵霷鞅颺飏養駚鰑鴦鴹鸉鸯","wo":"仴倭偓卧唩婐媉幄我挝捰捾握撾擭斡枂楃沃涡涴涹渥渦濣焥猧瓁瞃硪窝窩肟腛臒臥莴萵蜗蝸踒雘齷龌","jian":"件俭俴倹健僭儉兼冿减剑剣剪剱劍劎劒劔劗囏囝坚堅堿墹奸姦姧寋尖幵建弿彅徤惤戋戔戩戬拣挸捡揀揃搛撿擶旔暕枧柬栫梘检検椷椾楗榗樫橺檢櫼歼殱殲毽洊涧渐減湔湕溅漸澗濺瀐瀳瀸瀽煎熞熸牋牮犍猏玪珔瑊瑐监監睑睷瞷瞼硷碊碱磵礀礆礛笕笺筧简箋箭篯簡籛糋絸緘縑繝繭缄缣翦肩腱臶舰艦艰艱茧荐菅菺葌葥蒹蔪蕑蕳薦藆虃螹蠒袸裥襇襉襺見覵覸见詃諓諫謇謭譼譾谏谫豜豣賎賤贱趝趼践踐踺蹇轞釼鉴鋻鍳鍵鏩鐗鐧鐱鑑鑒鑬鑯鑳锏键間间鞬鞯韀韉餞餰饯馢鬋鰎鰹鲣鳒鳽鵳鶼鹣鹸鹻鹼麉","yao":"仸倄偠傜吆咬喓嗂垚堯夭妖姚婹媱宎尧尭岆峣崾嶢嶤幺徭愮抭揺搖摇摿暚曜杳枖柼楆榚榣殀溔滧烑熎燿爻狕猺獟珧瑤瑶眑矅磘祅穾窅窈窑窔窯窰筄繇纅耀肴腰舀艞苭药葯葽蓔薬藥蘨袎要覞訞詏謠謡讑谣軺轺遙遥邀邎銚鎐鑰钥闄靿顤颻飖餆餚騕鰩鳐鴁鴢鷂鷕鹞鼼齩","fen":"份偾僨兝兺分吩哛坟墳奋奮妢岎帉幩弅忿愤憤昐朆朌枌梤棻棼橨氛汾濆瀵炃焚燌燓秎竕粉粪糞紛纷羒羵翂肦膹芬蒶蕡蚠蚡衯訜豮豶躮轒酚鈖鐼隫雰餴饙馚馩魵鱝鲼黂黺鼖鼢","di":"仾低俤偙僀厎呧唙啇啲嘀嚁坔坘埊埞堤墑墬奃娣媂嫡嶳帝底廸弟弤彽怟慸抵拞掋摕敌敵旳杕枤柢梊梑棣樀氐涤渧滌滴焍牴狄玓珶甋眱睇砥碲磾祶禘笛第篴籴糴締缔羝翟聜腣苖荻菂菧蒂蔋蔐蔕藡蝃螮袛覿觌觝詆諦诋谛豴趆踶蹢軧迪递逓遞遰邸釱鉪鍉鏑镝阺隄靮鞮頔馰骶髢鬄鯳鸐","fang":"仿倣匚坊埅堏妨彷房放方旊昉昘枋汸淓牥瓬眆紡纺肪舫芳蚄訪访趽邡鈁錺钫防髣魴鰟鲂鴋鶭","pei":"伂佩俖呸培姵嶏帔怌斾旆柸毰沛浿珮肧胚蓜衃裴裵賠赔轡辔配醅锫阫陪霈馷駍","diao":"伄凋刁刟叼吊奝屌弔弴彫扚掉殦汈琱瘹瞗碉窎窵竨簓蓧藋虭蛁訋調调貂釣鈟銱鋽鑃钓铞铫雕雿魡鮉鯛鲷鳭鵰鼦","dun":"伅吨噸囤墩墪庉惇撉撴敦楯橔沌潡炖燉犜獤盹盾砘碷礅蜳趸踲蹲蹾躉逇遁遯鈍钝頓顿驐","xin":"伈伩信俽噺囟妡嬜孞廞心忄忻惞新昕杺枔欣歆炘焮盺脪舋芯薪衅襑訢訫軐辛邤釁鈊鋅鐔鑫锌阠顖馨馫馸","ai":"伌僾凒叆哀哎唉啀嗌嗳嘊噯埃塧壒娭娾嫒嬡愛懓懝挨捱敱敳昹暧曖欸毐溰溾濭爱瑷璦癌皑皚皧瞹矮砹硋碍礙艾蔼薆藹譪譺躷銰鎄鑀锿閡隘霭靄靉餲馤騃鱫鴱","xiu":"休俢修咻嗅岫峀庥朽樇溴滫潃烋烌珛琇璓秀糔綇繍繡绣羞脙脩臹苬螑袖褎褏貅銝銹鎀鏅鏥鏽锈飍饈馐髤髹鮴鱃鵂鸺齅","tang":"伖倘偒傏傥儻劏唐啺嘡坣堂塘帑戃搪摥曭棠榶樘橖汤淌湯溏漟烫煻燙爣瑭矘磄禟篖糃糖糛羰耥膅膛蓎薚蝪螗螳赯趟踼蹚躺鄌醣鎕鎲鏜鐋钂铴镋镗闛隚鞺餳餹饄饧鶶鼞","huo":"伙佸俰剨劐吙咟嚄嚯嚿夥奯惑或捇掝攉旤曤楇檴沎活湱漷濩瀖火獲癨眓矆矐砉祸禍秮秳穫耠耯臛艧获蒦藿蠖謋豁貨货邩鈥鍃鑊钬锪镬閄霍靃騞","hui":"会佪僡儶匯卉咴哕喙嘒噅噕噦嚖囘回囬圚婎媈嬒孈寭屶屷幑廻廽彗彙彚徻徽恚恛恢恵悔惠慧憓懳拻挥揮撝晖晦暉暳會楎槥橞檅檓櫘殨毀毁毇汇泋洃洄浍湏滙潓澮濊瀈灰灳烠烣烩煇燬燴獩珲璤璯痐瘣睳瞺禈秽穢篲絵繢繪绘缋翙翚翬翽芔茴荟蔧蕙薈薉藱蘳虺蚘蛔蛕蜖蟪袆褘詯詼誨諱譓譭譿讳诙诲豗賄贿輝辉迴逥鏸鐬闠阓隓隳靧頮顪颒餯鮰鰴麾","che":"伡俥偖勶唓坼屮彻徹扯掣撤撦澈烢爡瞮砗硨硩聅莗蛼車车迠頙","xun":"伨侚偱勋勛勲勳卂噀噚嚑坃埙塤壎壦奞寻尋峋巡巺巽廵徇循恂愻揗攳旬曛杊栒桪樳殉殾毥汛洵浔潠潯灥焄熏燅燖燻爋狥獯珣璕畃矄稄窨紃纁臐荀荨蔒蕈薫薰蘍蟳訊訓訙詢训讯询賐迅迿逊遜鄩醺鑂顨馴駨驯鱏鱘鲟","nu":"伮傉努女奴孥弩怒恧搙朒沑砮笯籹胬衂衄釹钕駑驽","gu":"估傦僱凅古呱咕唂唃啒嘏固堌夃姑嫴孤尳崓崮愲扢故柧梏棝榖榾橭毂汩沽泒淈濲瀔牯牿痼皷皼盬瞽祻稒穀笟箍箛篐糓縎罛罟羖股脵臌苽菇菰蓇薣蛄蛊蛌蠱觚詁诂谷軱軲轂轱辜逧酤鈲鈷錮钴锢雇顧顾餶馉骨鮕鯝鲴鴣鶻鸪鹄鹘鼓鼔","ni":"伱伲你倪儗儞匿坭埿堄妮婗嫟嬺孴尼屔屰怩惄愵抳拟擬旎昵晲暱柅棿檷氼泥淣溺狔猊眤睨秜籾縌聣聻胒腝腻膩臡苨薿蚭蜺觬誽貎跜輗迡逆郳鈮铌隬霓馜鯢鲵麑齯鿭","ban":"伴办半坂坢姅岅怑扮扳拌搬攽斑斒昄板柈湴版班瓣瓪瘢癍秚粄絆绊舨般蝂螁螌褩辦辬鈑鉡钣闆阪靽頒颁魬鳻","xu":"伵侐俆偦冔勖勗卹叙吁呴喣嘘噓垿墟壻姁婿媭嬃幁序徐怴恤慉戌揟敍敘旭旴昫晇暊朂栩楈槒欨欰歔殈汿沀洫湑溆漵潊烅烼煦獝珝珬疞盢盨盱瞁瞲稰稸窢糈絮続緒緖縃繻續绪续聓聟胥芧蒣蓄蓿蕦藇藚虗虚虛蝑裇訏許訹詡諝譃许诩谞賉鄦酗醑銊鑐需須頊须顼驉鬚魆魖魣鱮","zhou":"伷侜僽冑周呪咒咮喌噣妯宙州帚徟掫昼晝晭洲淍炿烐珘甃疛皱皺盩睭矪箒籀籒籕粙粥紂縐纣绉肘胄舟荮菷葤詋詶謅譸诌诪賙赒軸輈輖轴辀週郮酎銂霌駎駲騆驟骤鯞鵃鸼","qu":"伹佉佢刞劬匤区區厺去取呿唟坥娶屈岖岨岴嶇忂憈戵抾敺斪曲朐欋氍浀淭渠灈璖璩癯瞿磲祛竘竬筁籧粬紶絇翑耝胊胠臞菃葋蕖蘧蛆蛐蝺螶蟝蠷蠼衐衢袪覰覷覻觑詓詘誳诎趋趣趨躣躯軀軥迲鑺镼閴闃阒阹駆駈驅驱髷魼鰸鱋鴝鸜鸲麮麯麴麹黢鼁鼩齲龋","ci":"伺佌佽偨刺刾呲垐堲嬨庛慈朿柌栨次此泚濨玼珁瓷甆疵皉磁礠祠糍絘縒茈茦茨莿薋蛓螆蠀詞词賜赐趀跐辝辞辤辭雌飺餈骴髊鮆鴜鶿鷀鹚齹","beng":"伻傰嘣埄埲塴奟崩嵭揼泵琣琫甏甭痭祊絣綳繃绷菶蹦迸逬鏰镚閍鞛","dian":"佃傎典厧嚸坫垫墊壂奌奠婝婰嵮巅巓巔店惦扂掂攧敁敟椣槇槙橂橝殿淀滇澱点猠玷琔电甸瘨癜癫癲碘簟蒧蕇蜔跕踮蹎钿阽電靛顚顛颠驔點齻","bi":"佊佖俾偪匕吡哔啚嗶坒堛壁夶奰妣妼婢嬖嬶屄币幣幤庇庳廦弊弻弼彃彼必怭怶愊愎敝斃朼枈柀柲梐楅榌比毕毖毙毴沘湢滗滭潷濞煏熚狴獘獙珌璧畀畁畢疕疪痹痺皕睤碧禆秕笓笔筆筚箄箅箆篦篳粃粊綼縪繴罼聛腷臂舭苾荜荸萆萞蓖蓽蔽薜蜌螕袐裨襅襞襣觱詖诐豍貏貱賁贔赑跸蹕躃躄逼避邲鄙鄨鄪鉍鎞鏎鐴铋閇閉閟闭陛鞸韠飶饆馝駜驆髀髲魓鮅鰏鲾鵖鷝鷩鼊鼻","zhao":"佋兆召啁垗妱巶找招旐昭曌枛棹櫂沼炤照燳爪爫狣瑵皽盄瞾窼笊罀罩羄肁肇肈詔诏赵趙釗鉊鍣钊駋鮡","zuo":"佐作侳做咗唑坐岝岞左座怍捽昨椊琢祚秨稓筰糳繓胙莋葃葄蓙袏鈼阼飵","ti":"体倜偍剃剔厗啼嗁嚏嚔屉屜崹徲悌悐惕惖惿戻挮掦提揥擿替朑梯楴歒殢洟涕漽瑅瓋碮禵稊笹籊綈緹绨缇罤苐荑蕛薙蝭裼褅褆謕趧趯踢蹄蹏躰軆逖逷遆醍銻鍗锑題题騠骵體髰鬀鮧鮷鯷鳀鴺鵜鶗鶙鷈鷉鷤鹈","zhan":"佔偡占噡嫸展崭嶃嶄嶘嶦惉战戦戰搌斩斬旃旜枬栈栴桟棧榐橏毡氈氊沾湛琖盏盞瞻站粘綻绽菚薝蘸虥虦蛅覱詀詹譧譫讝谵趈輚輾轏邅醆閚霑颭飐飦饘驏驙魙鱣鳣鸇鹯黵","he":"何佫劾合呵咊和哬啝喝嗃嗬垎壑姀寉峆惒抲敆曷柇核楁欱毼河涸渮澕焃煂熆熇燺爀狢癋皬盇盉盍盒碋礉禾秴穒篕籺粭紇翮翯荷菏萂蚵螛蠚袔褐覈訶訸詥謞诃貈賀贺赫輅郃鉌鑉闔阂阖靍靎靏鞨頜颌饸魺鲄鶡鶮鶴鸖鹖鹤麧齕龁龢","she":"佘厍厙奢射弽慑慴懾捨摂摄摵攝檨欇歙涉涻渉滠灄猞畬畲社舌舍舎蔎虵蛇蛥蠂設设賒賖赊赦輋韘騇麝","gou":"佝冓勾坸垢够夠姤媾岣彀搆撀构枸構沟溝煹狗玽笱篝簼緱缑耇耈耉芶苟茩蚼袧褠覯觏訽詬诟豿購购遘鈎鉤钩雊鞲韝","ning":"佞侫倿儜凝咛嚀嬣宁寍寕寗寜寧拧擰柠橣檸泞澝濘狞獰甯矃聍聹苧薴鑏鬡鸋","yong":"佣俑傛傭勇勈咏喁嗈噰埇塎墉壅嫞嵱庸廱彮怺恿悀惥愑愹慂慵拥揘擁柡栐槦永泳涌湧滽澭灉牅用甬痈癕癰砽硧禜臃苚蛹詠踊踴邕郺鄘醟鏞镛雍雝顒颙饔鯒鰫鱅鲬鳙鷛","wa":"佤劸咓哇嗗嗢娃娲媧屲挖搲攨洼溛漥瓦瓲畖砙穵窊窪聉腽膃蛙袜襪邷韈韤鼃","ka":"佧卡咔咖喀垰擖胩衉裃鉲","bao":"佨保儤勹勽包堡堢報媬嫑孢宝宲寚寳寶忁怉报抱暴曓枹煲爆珤窇笣緥胞苞菢葆蕔薄藵虣蚫袌褒褓襃豹賲趵鉋鑤铇闁雹靌靤飹飽饱駂骲髱鮑鲍鳵鴇鸨齙龅","lao":"佬僗劳労勞咾哰唠嗠嘮姥嫪崂嶗恅憥憦捞撈朥栳橑橯浶涝潦澇烙牢狫珯痨癆硓磱窂簩粩老耂耢耮荖蛯蟧躼軂轑酪醪銠鐒铑铹顟髝鮱","bai":"佰庍拜拝挀捭掰摆擘擺敗柏栢猈瓸白百稗竡粨粺絔薭襬贁败韛","ming":"佲冥凕名命姳嫇慏掵明暝朙椧榠洺溟猽眀眳瞑茗蓂螟覭詺鄍酩銘铭鳴鸣","hen":"佷很恨拫狠痕詪鞎","quan":"佺全券劝勧勸啳圈圏埢奍姾婘孉峑巏弮恮悛惓拳搼权棬椦楾権權汱泉洤湶烇牶牷犈犬犭瑔畎痊硂筌絟綣縓绻荃葲虇蜷蠸觠詮诠跧踡輇辁醛銓鐉铨闎韏顴颧駩騡鬈鰁鳈齤","tiao":"佻嬥宨岧岹庣恌挑斢旫晀朓条條樤眺祒祧窕窱笤粜糶絩聎脁芀萔蓚蓨蜩螩覜誂趒跳迢鋚鎥鞗髫鯈鰷鲦齠龆","xing":"侀倖兴刑哘型垶姓娙婞嬹幸形性悻惺擤星曐杏洐涬滎煋猩瑆皨睲硎箵篂緈腥臖興荇荥莕蛵行裄觪觲謃邢郉醒鈃鉶銒鋞钘铏陉陘騂骍鮏鯹","kan":"侃偘冚刊勘坎埳堪塪墈崁嵁惂戡栞槛檻欿歁看瞰矙砍磡竷莰衎輡轗闞顑龕龛","lai":"來俫倈唻婡崃崍庲徕徠来梾棶櫴涞淶濑瀨瀬猍琜癞癩睐睞筙箂籁籟莱萊藾襰賚賴赉赖逨郲錸铼頼顂騋鯠鵣鶆麳","chi":"侈侙傺勅勑卶叱叺吃呎哧啻喫嗤噄坻垑墀妛媸尺岻弛彨彲彳恜恥慗憏懘抶持摛攡敕斥杘欼歭歯池湁漦灻炽烾熾瓻痓痴痸瘈瘛癡眵瞝硳竾笞筂箎篪粚絺翄翅翤翨耻肔胣胵腟茌荎蚇蚩蚳螭袲袳裭褫訵誺謘貾赤赿趍趩跮踟迟遅遟遫遲鉓鉹銐雴飭饎饬馳驰魑鴟鵄鶒鷘鸱麶黐齒齝齿","kua":"侉咵垮夸姱挎胯舿誇跨銙骻","guang":"侊俇僙光咣垙姯广広廣撗桄欟洸灮炗炚炛烡犷獷珖胱臦臩茪輄逛銧黆","mi":"侎冖冞冪咪嘧塓孊宓宻密峚幂幎幦弥弭彌戂擟攠敉榓樒櫁汨沕沵泌洣淧渳滵漞濔濗瀰灖熐爢猕獼瓕眫眯瞇祕祢禰秘簚米粎糜糸縻羃羋脒芈葞蒾蔝蔤藌蘼蜜袮覓覔覛觅詸謎謐谜谧迷醚醾醿釄銤镾靡鸍麊麋麛鼏","an":"侒俺儑唵啽垵埯堓婩媕安岸峖庵按揞晻暗案桉氨洝犴玵痷盦盫罯胺腤荌菴萻葊蓭誝諳谙豻貋銨錌铵闇隌雸鞌鞍韽馣鮟鵪鶕鹌黯鿷","lu":"侓侣侶僇儢剹勎勠勴卢卤吕呂噜嚕嚧圥坴垆垏塶塷壚娽寽屡屢履峍嵂庐廘廬彔录律慮戮挔捋捛掳摝撸擄擼攎旅曥枦栌梠椂榈樐樚橹櫓櫖櫚櫨氀氇氌氯泸淕淥渌滤滷漉潞澛濾瀂瀘炉焒熝爈爐獹率玈琭璐璷瓐甪盝盧睩矑硉硵碌磠祣祿禄稆稑穋穞穭箓箻簏簬簵簶籙籚粶絽綠緑縷繂纑绿缕罏胪膂膐膔膟膢臚舮舻艣艪艫芦菉葎蓾蔍蕗藘蘆虂虏虑虜螰蠦褛褸觮謢賂赂趢路踛蹗轆轤轳辂辘逯郘醁鈩鋁錄録錴鏀鏕鏴鐪鑢鑥鑪铝镥閭闾陆陸露顱颅馿騄騼驢驴髗魯魲鯥鱸鲁鲈鵦鵱鷜鷺鸕鸬鹭鹵鹿麓黸","mou":"侔劺哞恈某洠牟眸瞴繆缪蛑謀谋踎鉾鍪鴾麰","cha":"侘偛叉嗏垞奼姹察岔嵖差扠挿插揷搽杈查槎檫汊猹疀碴秅紁肞臿艖茬茶衩詧詫诧蹅銟鍤鑔锸镲靫餷馇","gong":"供公共功匑匔厷唝塨宫宮工巩幊廾弓恭愩慐拱拲攻杛栱汞熕珙碽糼羾肱莻蚣觥觵貢贡躬躳輁鞏髸龏龔龚","cun":"侟刌吋存寸忖拵村澊皴竴籿膥踆邨","zhen":"侦侲偵圳塦嫃寊屒帪弫抮挋振揕搸敶斟昣朕枕栕栚桢桭楨榛樼殝浈潧澵獉珍珎瑧瑱甄甽畛疹眕眞真眹砧碪祯禎禛稹箴籈紖紾絼縥纼缜聄胗臻萙葴蒖蓁薽袗裖診誫诊貞賑贞赈軫轃轸遉酖酙針鉁鋴錱鍼鎭鎮针镇阵陣震靕駗鬒鱵鴆鸩黰","ce":"侧側冊册厕厠墄廁恻惻憡拺敇测測畟笧策筞筴箣簎粣荝萗萴蓛","kuai":"侩儈凷哙噲圦块塊墤巜廥快擓旝狯獪筷糩脍膾蒯郐鄶鱠鲙","chai":"侪儕喍囆拆柴犲瘥祡芆茝虿蠆袃訍豺釵钗齜","nong":"侬儂农哝噥弄挊挵檂欁浓濃燶癑禯秾穠繷脓膿蕽襛農辳醲齈","hou":"侯候厚后吼喉垕堠帿後洉犼猴瘊睺矦篌糇翭翵葔豞逅郈鄇鍭餱骺鮜鯸鱟鲎鲘齁","jiong":"侰僒冂冋冏囧坰埛扃泂浻澃炅炯烱煚煛熲燛窘絅綗蘏蘔褧迥逈颎駉駫","tui":"侻俀僓娧尵弚推煺穨腿蓷藬蘈蛻蜕褪蹆蹪退隤頹頺頽颓駾骽魋","nan":"侽南喃囡娚婻戁抩揇暔枏柟楠湳煵男畘腩莮萳蝻諵赧遖难難","xiao":"侾俲傚効呺咲哓哮啸嘋嘐嘨嘯嘵嚣嚻囂婋孝宯宵小崤庨彇恷憢揱效敩斅斆晓暁曉枭枵校梟櫹歊歗殽毊洨消涍淆潇瀟灱灲焇熽猇獢痚痟皛皢硝硣穘窙笑筊筱筿箫篠簘簫綃绡翛肖膮萧萷蕭藃虈虓蟂蟏蟰蠨訤詨誟誵謏踃逍郩銷销霄驍骁髇髐魈鴞鴵鷍鸮","bian":"便匾卞变変峅弁徧忭惼扁抃揙昪汳汴炞煸牑猵獱玣甂砭碥稨窆笾箯籩糄編緶缏编艑苄萹藊蝙褊覍變貶贬辡辧辨辩辫辮辯边辺遍邉邊釆鍽閞鞭鯾鯿鳊鴘","cu":"促噈媨徂憱殂猝瘄瘯簇粗縬脨蔟觕誎趗踧蹙蹴蹵酢醋顣麁麄麤鼀","e":"俄偔僫匎卾厄吪呃呝咢咹噁噩囮垩堊堮妸妿姶娥娿婀屙屵岋峉峨峩崿廅恶悪惡愕戹扼搤搹擜枙櫮歞歺涐湂珴琧痾皒睋砈砐砨硆磀礘腭苊莪萼蕚蚅蛾蝁覨訛詻誐諤譌讍讹谔豟軛軶轭迗遌遏遻鄂鈋鈪鍔鑩锇锷閼阏阨阸頋頞頟額顎颚额餓餩饿騀魤魥鰐鰪鱷鳄鵈鵝鵞鶚鹅鹗齃齶","ku":"俈刳哭喾嚳圐堀崫库庫廤扝枯桍焅狜瘔矻秙窟絝绔苦袴裤褲趶跍郀酷骷鮬","jun":"俊儁军君呁均埈姰寯峻懏捃攈攟晙桾棞汮浚濬焌燇珺畯皲皸皹碅竣箘箟莙菌蚐蜠袀覠軍郡鈞銁銞鍕钧陖餕馂駿骏鮶鲪鵔鵕鵘麇麏麕","zu":"俎傶卆卒哫唨崒崪族爼珇祖租箤組组葅蒩詛诅足踤踿鎺鏃镞阻靻","hun":"俒倱圂堚婚忶惛慁掍昏昬梡棔殙浑涽混渾溷焝琿睧睯繉荤葷觨諢诨轋閽阍餛馄魂鼲","su":"俗傃僳嗉囌塐塑夙嫊宿愫愬憟梀榡樎樕橚櫯殐泝洬涑溯溸潚潥玊珟璛甦碿稣穌窣簌粛粟素縤肃肅膆苏莤蔌藗蘇蘓觫訴謖诉谡趚蹜速遡遬酥鋉餗驌骕鯂鱐鷫鹔","lia":"俩倆","pai":"俳哌廹徘拍排棑派渒湃牌犤猅簰簲蒎輫鎃","biao":"俵儦墂婊幖彪摽杓标標檦淲滮瀌灬熛爂猋瘭磦穮脿膘臕蔈藨表裱褾諘謤贆錶鏢鑣镖镳颩颮颷飆飇飈飊飑飙飚驃驫骉骠髟鰾鳔","fei":"俷剕匪厞吠啡奜妃婓婔屝废廃廢悱扉斐昲暃曊朏杮棐榧櫠沸淝渄濷狒猆疿痱癈篚緋绯翡肥肺胇胐腓芾菲萉蕜蜚蜰蟦裶誹诽費费鐨镄陫霏靅非靟飛飝飞餥馡騑騛鯡鲱鼣","bei":"俻倍偝偹備僃北卑呗唄备孛悖悲惫愂憊揹昁杯桮梖椑焙牬犕狈狽珼琲盃碑碚禙糒背苝蓓藣蛽被褙誖貝贝軰輩辈邶郥鄁鉳鋇鐾钡陂鞁鞴骳鵯鹎","zong":"倊倧偬傯堫宗嵏嵕嵸总惣惾愡捴揔搃摠昮朡棕椶潈熧燪猔猣疭瘲碂磫稯粽糉糭綜緃総緵縂縦縱總纵综翪腙葼蓗蝬豵踨踪蹤錝鍐鏓鑁騌騣骔鬃鬉鬷鯮鯼","tian":"倎兲唺塡填天婖屇忝恬悿掭搷晪殄沺淟添湉琠璳甛甜田畋畑畠痶盷睓睼碵磌窴緂胋腆舔舚菾覥觍賟酟鈿錪鍩闐阗靔靝靦餂鴫鷆鷏黇鿬","dao":"倒刀刂到叨噵壔导導岛島嶋嶌嶹忉悼捣捯搗擣朷椡槝檤氘焘燾瓙盗盜祷禂禱稲稻箌纛翢翿舠艔菿衜衟蹈軇道釖陦隝隯魛鱽","tan":"倓傝僋叹嗿嘆坍坛坦埮墰墵壇壜婒忐怹惔憛憳憻探摊擹攤昙暺曇榃檀歎毯湠滩潭灘炭燂璮痑痰瘫癱碳磹罈罎舑舕菼藫袒襢覃談譚譠谈谭貚貪賧贪郯醈醓醰鉭錟钽锬顃餤","chui":"倕吹垂埀捶搥棰椎槌炊箠腄菙錘鎚锤陲顀龡","peng":"倗剻匉嘭堋塳弸彭怦恲憉抨挷捧掽朋梈棚椖椪槰樥淎漰澎烹熢皏砰硑硼碰磞稝竼篣篷纄膨芃莑蓬蘕蟚蟛踫軯輣錋鑝閛韸韼騯髼鬅鬔鵬鹏","kong":"倥埪孔崆恐悾控涳硿空箜躻錓鞚鵼","juan":"倦劵勌勬卷呟埍奆姢娟巻帣慻捐捲桊涓淃焆狷獧瓹眷睊睠絭絹縳绢罥羂脧臇菤蔨蠲裐鄄錈鎸鐫锩镌隽雋飬餋鵑鹃","luo":"倮儸剆啰囉峈摞攞曪椤欏泺洛洜漯濼犖猡玀珞瘰癳硦笿箩籮絡纙络罖罗羅脶腡臝荦萝落蓏蘿螺蠃裸覙覶覼躶逻邏鉻鏍鑼锣镙雒頱饠駱騾驘骆骡鮥鴼鵅鸁","song":"倯傱凇娀宋崧嵩嵷庺忪怂悚愯慫憽松枀枩柗梥楤檧淞濍硹竦耸聳菘蜙訟誦讼诵送鍶鎹頌颂餸駷鬆","leng":"倰冷堎塄崚愣棱楞睖碐稜薐踜輘","ben":"倴坋坌奔奙捹撪本栟桳楍泍渀犇獖畚笨翉苯贲輽逩錛锛","cai":"倸偲啋埰婇寀彩才採材棌毝猜睬綵縩纔菜蔡裁財财跴踩采","zhai":"债債夈宅寨捚摘斋斎榸檡瘵砦窄粂鉙齋","qing":"倾傾儬凊剠勍卿圊埥夝寈庆庼廎情慶掅擎擏晴暒棾樈檠檾櫦殑殸氢氫氰淸清漀濪甠硘碃磬箐罄苘葝蜻請謦请輕轻郬鑋靑青靘頃顷鲭黥","ying":"偀僌啨営嘤噟嚶塋婴媖媵嫈嬰嬴孆孾巊应廮影応愥應摬撄攍攖映暎朠桜梬楹樱櫻櫿浧渶溁溋滢潁潆濙濚濴瀅瀛瀠瀯瀴灐灜煐熒營珱瑛瑩璎瓔甇甖瘿癭盁盈矨硬碤礯穎籝籯緓縈纓绬缨罂罃罌膡膺英茔荧莹莺萤营萦萾蓥藀蘡蛍蝇蝧蝿螢蠅蠳褮覮謍譍譻賏贏赢軈迎郢鍈鎣鐛鑍锳霙鞕韺頴颍颕颖鱦鴬鶑鶧鶯鷪鷹鸎鸚鹦鹰","ruan":"偄堧壖媆撋朊瑌瓀碝礝緛耎軟輭软阮","chun":"偆唇堾媋惷旾春暙杶椿槆橁櫄浱淳湻滣漘犉瑃睶箺純纯脣莼萅萶蒓蓴蝽蠢賰輴醇醕錞陙鯙鰆鶉鶞鹑","ruo":"偌叒嵶弱捼楉渃焫爇箬篛若蒻鄀鰙鰯鶸","pian":"偏囨媥楄楩片犏篇翩胼腁覑諚諞谝貵賆跰蹁鍂駢騈騗騙骈骗骿魸鶣","sheng":"偗剩剰勝升呏圣墭声嵊憴斘昇晠曻枡栍榺橳殅泩渻湦焺牲狌珄琞生甥盛省眚竔笙縄繩绳聖聲胜苼蕂譝貹賸鉎鍟阩陞陹鵿鼪","huang":"偟兤凰喤堭塃墴奛媓宺崲巟幌徨怳恍惶愰慌晃晄曂朚楻榥櫎湟滉潢炾煌熀熿獚瑝璜癀皇皝皩磺穔篁篊簧縨肓艎荒葟蝗蟥衁詤諻謊谎趪遑鍠鎤鐄锽隍韹餭騜鰉鱑鳇鷬黃黄","duan":"偳剬塅媏断斷椴段毈煅瑖短碫端簖籪緞缎耑腶葮褍躖鍛鍴锻","ou":"偶吘呕嘔塸怄慪櫙欧歐殴毆沤漚熰瓯甌筽耦腢膒蕅藕藲謳讴鏂鴎鷗鸥齵","za":"偺匝咂咋喒囋囐帀拶杂沞沯砸磼紥紮臜臢襍迊鉔雑雜雥韴魳","lou":"偻僂剅喽嘍塿娄婁屚嵝嶁廔慺搂摟楼樓溇漊漏熡甊瘘瘺瘻瞜篓簍耧耬艛蒌蔞蝼螻謱軁遱鏤镂陋鞻髅髏","sou":"傁凁叜叟嗖嗽嗾廀廋捜搜摉摗擞擻櫢溲獀瘶瞍籔艘蒐蓃薮藪螋鄋醙鎪锼颼颾飕餿馊騪","yuan":"傆元円冤剈原厡厵员員噮囦园圆圎園圓垣垸塬夗妴媛媴嫄嬽寃怨悁惌愿掾援杬棩榞榬橼櫞沅淵渁渆渊渕湲源溒灁爰猨猿獂瑗盶眢禐笎箢緣縁缘羱肙苑茒葾蒝蒬薗蚖蜎蜵蝝蝯螈衏袁裫裷褑褤謜貟贠轅辕远逺遠邍邧酛鈨鋺鎱院願駌騵魭鳶鴛鵷鶢鶰鸢鸳鹓黿鼋鼘鼝","rong":"傇冗坈媶嫆嬫宂容峵嵘嵤嶸巆戎搈搑曧栄榕榮榵毧氄溶瀜烿熔爃狨瑢穁穃絨縙绒羢肜茙茸荣蓉蝾融螎蠑褣軵鎔镕駥髶","jiang":"傋僵勥匞匠壃夅奖奨奬姜将將嵹弜弶彊摪摾杢桨槳橿櫤殭江洚浆滰漿犟獎畕畺疅疆礓糡糨絳繮绛缰翞耩膙茳葁蒋蔣薑螀螿袶講謽讲豇酱醤醬降韁顜鱂鳉","bang":"傍垹塝帮幇幚幫捠搒梆棒棓榜浜牓玤磅稖綁縍绑膀艕蒡蚌蜯謗谤邦邫鎊镑鞤髈","hao":"傐儫号哠嗥嘷噑嚆嚎壕好恏悎昊昦晧暤暭曍椃毜毫浩淏滈澔濠灏灝獆獋獔皓皜皞皡皥秏竓籇耗聕茠蒿薃薅薧號蚝蠔諕譹豪貉郝鄗鎬顥颢鰝","shan":"傓僐删刪剡剼善嘇圸埏墠墡姍姗嬗山幓彡扇挻掞搧擅敾晱杉柵椫樿檆歚汕潬潸澘灗炶煔煽熌狦珊疝痁睒磰笘縿繕缮羴羶脠膳膻舢芟苫蟮蟺衫覢訕謆譱讪贍赡赸跚軕邖鄯釤銏鐥钐閃閊闪陕陝饍騸骟鯅鱓鱔鳝鿃","zai":"傤儎再哉在宰崽扗栽洅渽溨災灾烖甾睵縡菑賳載载酨","bin":"傧儐宾彬摈擯斌梹椕槟檳殡殯氞汃滨濒濱濵瀕玢瑸璸砏繽缤膑臏虨豩豳賓賔邠鑌镔霦顮髌髕髩鬂鬓鬢","nuo":"傩儺喏愞懦懧挪掿搦搻梛榒橠稬穤糑糥糯諾诺蹃逽郍锘","can":"傪儏参參叄叅喰嬠孱惨惭慘慙慚憯掺摻朁残殘湌澯灿燦爘璨穇篸粲薒蚕蝅蠶蠺謲飡餐驂骖黪黲","lei":"傫儡儽勒厽嘞垒塁壘壨嫘擂攂樏檑櫐櫑欙泪洡涙淚灅瓃畾癗矋磊磥礌礧礨禷类累絫縲纇纍纝缧罍羸耒腂蔂蕌蕾藟蘱蘲蘽虆蠝誄讄诔轠酹銇錑鐳鑘鑸镭雷靁頛頪類颣鱩鸓鼺","zao":"傮凿唕唣喿噪慥早枣栆梍棗澡灶煰燥璪皁皂竃竈簉糟繰艁薻藻蚤譟趮蹧躁造遭醩鑿","ao":"傲凹厫嗷嗸坳垇墺奡奥奧媪媼嫯岙岰嶅嶴廒慠懊扷抝拗摮擙敖柪梎滶澳熬爊獒獓璈磝翱翶翺聱芺蔜螯袄襖謷謸軪遨鏊鏖镺隞隩驁骜鰲鳌鷔鼇鿫","chuang":"傸凔刅创刱剏剙創噇幢床怆愴摐摤牀牎牕疮瘡磢窓窗窻闖闯","piao":"僄剽勡嘌嫖彯徱慓旚殍漂犥瓢皫瞟票篻縹缥翲薸螵醥闝顠飃飄飘魒","man":"僈墁姏嫚屘幔悗慢慲摱曼槾樠満满滿漫澷熳獌睌瞒瞞矕縵缦蔄蔓蘰蛮螨蟎蠻襔謾谩蹒鄤鏋鏝镘鞔顢颟饅馒鬗鬘鰻鳗","zun":"僔噂墫壿尊嶟捘撙樽繜罇譐遵銌鐏鱒鳟鶎鷷","liao":"僚叾嘹嫽寥寮尞尥尦屪嵺嶚嶛廖廫憀憭撂撩敹料暸曢漻炓燎爎爒獠璙疗療瞭窷竂簝繚缭聊膋膫蓼藔蟟豂賿蹘蹽辽遼鄝釕鐐钌镣镽飉髎鷯鹩","tie":"僣呫帖怗聑萜蛈貼贴銕鋨鐡鐵铁飻餮驖鴩","seng":"僧鬙","min":"僶冺刡勄垊姄岷崏忞怋悯惽愍慜憫抿捪敃敏敯旻旼暋民泯湣潣珉琘琝瑉痻皿盿砇碈笢笽簢緍緡缗罠苠蠠鈱錉鍲閔閩闵闽鰵鳘鴖","sai":"僿嗮嘥噻塞愢揌毢毸簺腮賽赛顋鰓鳃","dang":"儅党凼噹圵垱壋婸宕嵣当愓挡擋攩档檔欓氹潒澢灙珰璗璫瓽當盪瞊砀碭礑筜簜簹艡荡菪蕩蘯蟷裆襠譡讜谠趤逿鐺铛闣雼黨","xuan":"儇吅咺喧塇媗嫙宣弲怰悬愃愋懁懸揎旋昍昡晅暄暶梋楥楦檈泫渲漩炫烜煊玄玹琁琄瑄璇璿痃癣癬眩眴睻矎碹禤箮絢縇縼繏绚翧翾萱萲蓒蔙蕿藼蘐蜁蝖蠉衒袨諠諼譞讂谖贙軒轩选選鉉鋗鍹鏇铉镟鞙顈颴駽鰚","tai":"儓冭台囼坮太夳嬯孡忲态態抬擡旲枱檯汰泰溙炱炲燤箈籉粏肽胎臺舦苔菭薹跆邰酞鈦钛颱駘鮐鲐","lan":"儖兰厱嚂囒囕壈婪嬾孄孏岚嵐幱惏懒懢懶拦揽擥攔攬斓斕栏榄欄欖欗浨滥漤澜濫瀾灆灠灡烂燗燣燷爁爛爤爦璼瓓礷篮籃籣糷繿纜缆罱葻蓝藍蘭褴襕襤襴襽覧覽览譋讕谰躝醂鑭钄镧闌阑韊顲","meng":"儚冡勐夢夣孟幪懜懞懵掹擝曚朦梦橗檬氋溕濛猛獴瓾甍甿盟瞢矇矒礞艋艨莔萌蒙蕄蘉虻蜢蝱蠓鄳鄸錳锰霥霿靀顭饛鯍鯭鸏鹲鼆","qiong":"儝卭宆惸憌桏橩焪焭煢熍琼璚瓊瓗睘瞏穷穹窮竆笻筇舼芎茕藑藭蛩蛬赹跫邛銎","lie":"儠冽列劣劽咧哷埒埓姴巤挒挘捩擸栵毟洌浖烈烮煭犣猎猟獵睙聗脟茢蛚裂趔躐迾颲鬛鬣鮤鱲鴷","kuang":"儣况劻匡匩卝哐圹壙夼岲忹恇懬懭抂旷昿曠框況洭爌狂狅眖眶矌矿砿硄礦穬筐筺絋絖纊纩誆誑诓诳貺贶軖軠軦軭邝邼鄺鉱鋛鑛鵟黋","zan":"儧儹兂咱噆寁揝撍攅攒攢昝暂暫桚濽灒瓉瓒瓚禶簪簮糌襸讃讚賛贊赞趱趲蹔鄼酇錾鏨鐕鐟饡","chen":"儭嗔嚫塵墋夦宸尘忱愖抻捵揨敐晨曟榇樄櫬沉煁琛疢瘎瞋硶碜磣綝縝臣茞莀莐蔯薼螴衬襯訦諃諶謓讖谌谶賝贂趁趂趻踸軙辰迧郴醦鈂鍖陈陳霃鷐麎齓齔龀","teng":"儯幐滕漛熥疼痋籐籘縢腾膯藤虅誊謄邆霯駦騰驣鰧鼟","long":"儱咙哢嚨垄垅壟壠屸嶐巃巄徿拢攏昽曨朧栊梇槞櫳泷湰滝漋瀧爖珑瓏癃眬矓砻礱礲窿竉竜笼篢篭籠聋聾胧茏蕯蘢蠪蠬襱豅贚躘鏧鑨陇隆隴霳靇驡鸗龍龒龓龙","rang":"儴勷嚷壌壤懹攘瀼爙獽瓤禳穣穰纕蘘譲讓让躟鬤","xiong":"兄兇凶匂匈哅夐忷恟敻汹洶焸焽熊胷胸訩詗詾讻诇賯雄","chong":"充冲嘃埫宠寵崇崈徸忡憃憧揰摏沖浺爞珫緟罿翀舂艟茺虫蝩蟲衝褈蹖銃铳隀","dui":"兊兌兑垖堆塠对対對嵟怼憝憞懟濧瀩痽碓磓祋綐薱襨譈譵鐓鐜镦队陮隊頧鴭","ke":"克刻勀勊匼可嗑坷堁壳娔客尅岢嵑嵙嶱恪愙揢搕敤柯棵榼樖殼氪渇渴溘炣牁犐珂疴瞌砢碦磕礊礚科稞窠緙缂翗胢艐苛萪薖蝌課课趷軻轲醘鈳錒钶锞顆颏颗騍骒髁","tu":"兎兔凃凸吐唋図图圕圖圗土圡堍堗塗宊屠峹嵞嶀庩廜徒怢悇捈捸揬梌汢涂涋湥潳痜瘏禿秃稌突筡腯荼莵菟葖蒤跿迌途酴釷鈯鋵鍎钍馟駼鵌鵚鵵鶟鷋鷵鼵","nei":"內内娞氝脮腇錗餒馁鮾鯘","liu":"六刘劉嚠塯媹嬼嵧廇懰旈旒柳栁桞桺榴橊橮沠流浏溜澑瀏熘熮珋琉瑠瑬璢畂畄留畱疁瘤癅硫磂磟綹绺罶羀翏蒥蓅藰蟉裗蹓遛鉚鋶鎏鎦鏐鐂锍镏镠雡霤飀飂飅飗餾馏駠駵騮驑骝鬸鰡鶹鷚鹠鹨麍","shou":"兽収受售垨壽夀守寿手扌授收涭狩獣獸痩瘦綬绶膄艏鏉首","ran":"冄冉呥嘫姌媣染橪然燃珃繎肰苒蒅蚦蚺衻袇袡髥髯","gang":"冈冮刚剛堈堽岗岡崗戅戆掆杠棡槓港焵焹牨犅疘矼筻綱纲缸罁罓罡肛釭鋼鎠钢鿍","gua":"冎刮剐剮劀卦叧啩坬寡挂掛栝歄煱瓜絓緺罣罫聒胍褂詿诖趏踻銽颪颳騧鴰鸹","kou":"冦剾劶口叩宼寇彄扣抠摳敂滱眍瞉瞘窛筘簆芤蔲蔻釦鷇","pan":"冸判叛媻幋拚搫攀槃沜泮洀溿潘瀊炍爿牉畔畨盘盤盼眅磐磻縏聁萠蒰蟠袢襻詊跘蹣鋬鎜鑻鞶頖鵥","qia":"冾圶峠帢恰愘拤掐殎洽硈葜袷跒酠鞐髂","mei":"凂呅坆堳塺妹娒媄媒媚媺嬍寐嵄嵋徾抺挴攗旀昧枚栂梅楣楳槑毎每沒没沬浼渼湄湈煝煤燘猸玫珻瑂痗眉眛睂睸矀祙禖穈篃美脄脢腜苺莓葿蘪蝞袂跊躾郿酶鋂鎂鎇镁镅霉韎鬽魅鶥鹛黣黴","zhun":"准凖埻宒準稕窀綧肫衠訰諄谆迍","cou":"凑湊腠輳辏","du":"凟剢匵厾嘟堵妒妬嬻帾度杜椟櫝殬殰毒涜渎渡瀆牍牘犊犢独獨琽瓄皾督睹碡秺笃篤肚芏荰蝳螙蠧蠹裻覩読讀讟读豄賭贕赌醏錖鍍鑟镀闍阇靯韇韣韥騳髑黩黷","kai":"凯凱剀剴勓嘅垲塏奒嵦开忾恺愒愷愾慨揩暟楷欬炌炏烗蒈輆鍇鎎鎧鐦铠锎锴開闓闿颽","deng":"凳噔墱嬁嶝戥朩櫈灯燈璒登瞪磴竳等簦艠覴豋蹬邓鄧鐙镫隥","wen":"刎匁吻呚呡問塭妏彣忟抆揾搵文昷桽榅榲殟汶渂温溫炆玟珳瑥璺瘒瘟稳穏穩紊紋纹聞肳脗芠莬蕰蚉蚊螡蟁豱輼轀辒鎾閺閿闅闦问闻阌雯鞰顐饂馼駇魰鰛鰮鳁鳼鴍鼤","hua":"划劃化华哗嘩埖夻姡婲婳嫿嬅崋搳摦撶杹桦椛槬樺滑澅猾画畫畵硴磆糀繣舙花芲華蒊蕐蘤螖觟話誮諙諣譁譮话釪釫鋘錵鏵铧驊骅鷨黊","yue":"刖妜嬳岄岳嶽彟彠恱悅悦戉抈捳曰曱月樾瀹爚玥矱礿禴箹篗籆籥籰粤粵約约蘥蚎蚏越跀跃躍軏鈅鉞钺閱閲阅鸑鸙黦龠","bie":"別别咇彆徶憋瘪癟莂虌蛂蟞襒蹩鱉鳖鼈龞","pao":"刨匏咆垉奅庖抛拋泡炮炰爮狍疱皰砲礟礮脬萢袍褜跑軳鞄麃麅麭","geng":"刯哽埂堩峺庚挭暅更梗椩浭焿畊絚綆緪縆绠羮羹耕耿莄菮賡赓郠骾鯁鲠鶊鹒","shua":"刷唰耍誜","cuo":"剉剒厝夎嵯嵳挫措搓撮斮棤瑳痤睉矬磋脞莝莡蒫蓌蔖虘蹉躦逪遳酂醝銼錯锉错鹺鹾","kei":"剋","la":"剌啦喇嚹垃拉揦揧搚攋旯柆楋溂爉瓎瘌砬磖翋腊臈臘菈藞蜡蝋蝲蠟辢辣邋鑞镴鞡鬎鯻","pou":"剖咅哣娝婄抔抙捊掊犃箁裒錇","tuan":"剸团団團彖慱抟摶槫檲湍湪漙煓猯疃篿糰褖貒鏄鷒鷻","mo":"劘劰唜嗼嚤嚩嚰圽塻墨妺嫫嫼寞尛帓帞庅怽懡抹摩摸摹擵昩暯末枺模橅歾歿殁沫湐漠瀎爅獏瘼皌眜眽眿瞐瞙砞磨礳秣粖糢絈纆耱膜茉莈莫蓦藦蘑蛨蟔謨謩谟貃貊貘銆鏌镆陌靺饃饝馍驀髍魔魩魹麽麿默黙","keng":"劥吭坑妔挳摼牼硁硜硻誙銵鍞鏗铿阬","shao":"劭勺卲哨娋少弰捎旓柖梢潲烧焼燒玿睄稍筲紹綤绍艄芍苕莦蕱蛸袑輎邵韶颵髾鮹","gao":"勂吿告夰峼搞暠杲槀槁槔槹橰檺櫜滜皋皐睾祮祰禞稁稾稿筶篙糕縞缟羔羙膏臯菒藁藳誥诰郜鋯锆镐韟餻高髙鷎鷱鼛","lang":"勆唥啷埌塱嫏崀廊斏朖朗朤桹榔樃欴浪烺狼琅瑯硠稂筤艆莨蒗蓈蓢蜋螂誏躴郎郒郞鋃鎯锒閬阆駺鿶","weng":"勜嗡塕奣嵡攚暡滃瓮甕瞈罋翁聬蓊蕹螉鎓鶲鹟齆","tao":"匋咷啕夲套嫍幍弢慆掏搯桃梼槄檮洮涛淘滔濤瑫祹絛綯縚縧绦绹萄蜪裪討詜謟讨轁迯逃醄鋾錭陶鞀鞉鞱韜韬飸饀饕駣騊鼗","nao":"匘呶垴堖夒婥嫐孬峱嶩巎怓恼悩惱憹挠撓淖猱獶獿瑙硇碙碯脑脳腦臑蛲蟯詉譊鐃铙閙闹鬧","zang":"匨塟奘弉牂羘脏臓臟臧葬蔵賍賘贓贜赃銺駔驵髒","suan":"匴狻痠祘笇筭算蒜酸","nian":"卄哖唸埝姩年廿念拈捻撚撵攆涊淰焾碾秊秥簐艌蔫跈蹍蹨躎輦辇辗鮎鯰鲇鲶鵇黏","shuai":"卛帅帥摔甩蟀衰","ang":"卬岇昂昻枊盎肮醠骯","que":"却卻埆塙墧崅悫愨慤搉榷燩琷瘸皵硞确碏確碻礐礭缺蒛趞闋闕阕阙雀鵲鹊","zui":"厜嗺嘴噿嶊嶵晬最朘枠栬槜樶檇檌璻祽稡穝絊纗罪蕞蟕辠酔酻醉鋷錊","rou":"厹媃宍揉柔楺渘煣瑈瓇禸粈糅肉腬葇蝚蹂輮鍒鞣韖騥鰇鶔","shuang":"双塽孀孇慡樉欆漺灀爽礵縔艭鏯雙霜騻驦骦鷞鸘鹴","die":"叠哋喋嗲垤堞峌嵽幉恎惵戜挕揲昳曡殜氎爹牃牒瓞畳疂疉疊眣眰碟絰绖耊耋胅臷艓苵蜨蝶褋褺詄諜谍趃跌蹀迭镻鰈鲽","rui":"叡壡婑枘桵橤汭瑞甤睿緌繠芮蕊蕋蕤蘂蘃蚋蜹銳鋭锐","po":"叵嘙坡婆尀岥岶敀昢桲櫇泊泼洦溌潑烞珀皤破砶笸粕蒪蔢謈迫鄱酦醗釙鉕鏺钋钷頗颇駊魄","mang":"吂哤壾娏尨庬忙恾杗杧氓汒浝漭牤牻狵痝盲硥硭笀芒茫茻莽莾蛖蟒蠎邙釯鋩铓駹","tun":"吞呑啍噋坉屯忳旽暾朜氽涒焞畽臀臋芚豘豚軘霕飩饨魨鲀黗","fou":"否妚殕紑缶缹缻裦雬鴀","shun":"吮橓瞚瞬舜蕣順顺鬊","guo":"呙咼啯嘓囯囶囻国圀國埚堝墎崞帼幗彉彍惈慖果椁槨淉漍濄猓瘑粿綶聝腘膕菓蔮虢蜾蝈蟈裹褁輠过過郭鈛錁鍋鐹锅餜馃馘","pen":"呠喯喷噴歕湓瓫盆翸葐","ne":"呢抐疒眲訥讷","m":"呣","ga":"呷嘎嘠噶尕尜尬旮玍錷钆魀","huai":"咶坏壊壞徊怀懐懷槐櫰淮瀤耲蘹蘾褢褱踝","pin":"品嚬姘娦嫔嬪拼榀汖牝玭琕矉礗穦聘薲蠙貧贫頻顰频颦馪驞","ha":"哈奤蛤铪","yo":"哟唷喲","o":"哦喔噢","shuo":"哾妁搠朔槊欶烁爍獡矟硕碩箾蒴說説说鎙鑠铄","huan":"唤喚喛嚾圜奂奐嬛宦寏寰峘嵈幻患愌懽换換擐攌桓梙槵欢歓歡洹浣涣渙漶澣澴烉焕煥犿狟獾环瑍環瓛痪瘓睆糫絙綄緩繯缓缳羦肒荁萈萑藧讙豢豲貆貛轘逭郇酄鉮鍰鐶锾镮闤阛雈驩鬟鯇鯶鰀鲩鴅鵍鹮","nou":"啂槈檽獳羺耨譳鎒鐞","ken":"啃垦墾恳懇掯肎肯肻裉褃豤錹齦龈","a":"啊嗄锕阿","chuai":"啜嘬揣搋膗膪踹","pa":"啪妑帊帕怕掱杷潖爬琶皅筢舥葩袙趴","se":"啬嗇懎擌栜歮歰洓涩渋澀澁濇濏瀒琗瑟璱瘷穑穡穯繬色譅轖銫鏼铯閪雭飋","nie":"啮喦嗫噛嚙囁囓圼孼孽嵲嶭巕帇惗捏揑摰敜枿槷櫱涅湼痆篞籋糱糵聂聶臬臲苶菍蘖蠥讘踂踗踙蹑躡錜鎳鑈鑷钀镊镍闑陧隉顳颞齧","wai":"喎外夞崴歪竵顡","miao":"喵妙媌嫹庙庿廟描杪淼渺玅眇瞄秒竗篎緢緲缈苗藐邈鱙鶓鹋","n":"嗯","cao":"嘈嶆愺懆撡操曹曺槽漕糙肏艚艸艹草蓸螬褿襙鄵鏪騲","de":"嘚地得徳德恴悳惪棏淂的脦鍀锝","hei":"嘿潶黑黒","ceng":"噌层層嶒曽曾竲蹭驓","hm":"噷","ca":"嚓囃擦攃礤礸遪","chuo":"嚽娕娖婼惙戳擉歠涰磭綽繛绰腏趠踔輟辍辵辶逴酫鑡齪龊","zen":"囎怎譖譛谮","lo":"囖","nin":"囜您拰脌","kun":"困坤堃堒壸壼婫尡崐崑悃捆昆晜梱涃潉焜熴猑琨瑻睏硱祵稇稛綑菎蜫裈裍裩褌貇醌錕锟閫閸阃騉髠髡髨鯤鲲鵾鶤鹍","qun":"囷夋宭峮帬羣群裙裠逡","ri":"囸日釰鈤馹驲","lue":"圙掠擽略畧稤鋝鋢锊","zhui":"坠墜娷惴桘沝甀畷硾礈笍綴縋缀缒膇諈贅赘轛追醊錐錣鑆锥隹餟騅骓鵻","hang":"垳夯斻杭沆珩笐筕絎绗航苀蚢貥迒頏颃魧","sao":"埽嫂慅扫掃掻搔氉溞瘙矂繅缫臊螦騒騷骚髞鰠鱢鳋","zeng":"増增憎橧熷璔甑矰磳繒缯罾譄贈赠鄫鋥锃鱛","zhuang":"壮壯壵妆妝娤庄庒戇撞桩梉樁湷漴焋状狀粧糚荘莊装裝","en":"奀峎恩摁煾蒽","zou":"奏揍棷棸楱箃緅菆諏诹走赱邹郰鄒鄹陬騶驺鯐鯫鲰黀齱齺","nuan":"奻暖渜煖煗餪","niu":"妞忸扭汼炄牛牜狃紐纽莥鈕钮靵","rao":"娆嬈扰擾桡橈繞绕荛蕘襓遶隢饒饶","niang":"娘嬢孃酿醸釀","niao":"嫋嬝嬲尿樢脲茑蔦袅裊褭鳥鸟","nen":"嫩嫰恁","sun":"孙孫损損搎榫槂狲猻笋筍箰簨荪蓀蕵薞鎨隼飧飱鶽","kuan":"宽寛寬欵款歀窽窾臗鑧髋髖","cen":"岑嵾梣涔笒","cuan":"巑撺攛櫕欑殩汆熶爨穳窜竄篡簒蹿躥鋑鑹镩","shui":"帨水氵氺涗涚睡瞓祱稅税脽裞誰閖","kuo":"廓懖扩拡括挄擴桰濶筈萿葀蛞闊阔霩鞟鞹韕頢髺鬠","te":"忑忒慝特螣蟘貣鋱铽","re":"惹热熱","zei":"戝蠈賊贼鯽鰂鱡鲗","den":"扥扽","zhua":"抓檛簻膼髽","shuan":"拴栓涮腨閂闩","zhuai":"拽跩","rua":"挼","zuan":"攥籫繤纂纉纘缵躜鑚鑽钻","shai":"晒曬筛篩簁簛繺酾釃閷","sen":"森椮槮襂","run":"橍润潤瞤膶閏閠闰","chua":"欻歘","nue":"疟瘧硸虐","gei":"給给","neng":"能","fiao":"覅","ei":"誒诶","miu":"謬谬","shei":"谁","eng":"鞥","nun":"黁"};
 for(const [py,chars] of Object.entries(groups))for(const c of chars)readings.set(c,py);
 const read=c=>readings.get(c)||c;
 const dialect=s=>s.replace(/^([zcs])h/,'$1').replace(/^(n|l)(?=[aeiou])/,'l').replace(/(an|en|in)g$/,'$1');
 const py=s=>Array.from(s,read);
 const sig=a=>a.map(dialect).join('/');
 function index(map){
   if(cache.has(map))return cache.get(map);
   const keys=new Map(),sizes=new Set();
   for(const [name,,,,aliases=[]] of map.places)for(const alias of new Set([name,...aliases])){
     if(alias.length<2||alias.length>12)continue;
     const p=py(alias),key=sig(p);sizes.add(alias.length);
     if(!keys.has(key))keys.set(key,[]);
     keys.get(key).push({name,alias,p});
   }
   const table={keys,sizes:[...sizes].sort((a,b)=>b-a)};cache.set(map,table);return table;
 }
 function candidates(raw,map,allowNear=true){
   const p=py(raw),hits=index(map).keys.get(sig(p))||[],best=new Map();
   for(const a of hits){
     const exact=a.alias===raw,shared=a.p.filter((_,i)=>a.alias[i]===raw[i]).length;
     const misses=a.p.filter((s,i)=>s!==p[i]).length;
     if(!exact&&(!allowNear||misses>1||misses===1&&!shared))continue;
     const cost=exact?0:misses?3:1;
     const prev=best.get(a.name);
     if(!prev||prev.cost>cost)best.set(a.name,{name:a.name,raw,alias:a.alias,exact,cost});
   }
   return [...best.values()].sort((a,b)=>a.cost-b.cost);
 }
 function scan(s,map,allowNear=true){
   const found=[],{sizes}=index(map);
   for(let at=0;at<s.length;at++){
     for(const n of sizes){
       if(at+n>s.length)continue;
       const raw=s.slice(at,at+n);
       if(!/^[\u3400-\u9fff0-9A-Za-z]+$/.test(raw))continue;
       const [a,b]=candidates(raw,map,allowNear);
       if(!a||b&&b.cost===a.cost)continue;
       found.push({...a,at,end:at+n});
     }
   }
   // Prefer a full phrase to a subword. Do not let a weaker long guess consume
   // an exact match, e.g. a new suffix attached to a different point.
   const selected=[];
   for(const m of found.sort((a,b)=>b.raw.length-a.raw.length||a.cost-b.cost)){
     if(selected.some(x=>x.at<m.end&&m.at<x.end))continue;
     if(m.cost===3&&found.some(x=>x.exact&&x.at>=m.at&&x.end<=m.end&&x.name!==m.name))continue;
     selected.push(m);
   }
   return selected.sort((a,b)=>a.at-b.at);
 }
 function hints(map,text,legacy=[]){
   const merged=legacy.slice();
   for(const h of scan(text.slice(0,180),map)){
     if(merged.some(x=>x.at===h.at&&x.name===h.name))continue;
     merged.push({raw:h.raw,at:h.at,name:h.name,alias:h.alias,exact:h.exact});
   }
   return merged.sort((a,b)=>a.at-b.at||b.raw.length-a.raw.length).slice(0,8);
 }
 const wrapper=/^(?:(?:嗯+|哦+|啊+|诶+|喂|哎呦|兄弟们?|兄弟|哥们|各位|稳一下|等会儿|注意听|听我说|报告一下|先听我报一下|听我报点|小[\u3400-\u9fff]|老[\u3400-\u9fff]|[\u3400-\u9fff]{1,2}(?:哥|姐)|[一二三123]号(?:别急)?)[，,：:])+/;
 const closing=/[，,](?:等你们?|你们来|你们慢点|你俩慢点|先别动|我先架枪|掩护我|我先看着|来接我|跟上|靠窗|我先蹲着|先别露|我停住了|我看到了|我看见了|我亲眼看见的|小心啊|我先架着|别露头|你俩跟上)$/;
 const correction=/^(?:(?:哦?不对|更正|纠正|口误|我?(?:说错|看错|报错|报反)了?)[，,]?)+(?=我|现在|咱们|本人)/;
 const veto=/[？?吗吧么]|没|不要|不在|不是|不对劲|不会|不去|还未|别标|队友|我方的|我们开的|队里的|自己人|自己开|上(?:一)?[把局]|刚才|之前|刚刚说|转述|朋友说|一号说|二号说|三号说|他说|她说|听说|如果|要是|万一|可能|好像|似乎|大概|应该|打算|准备|计划|等会|想去|快到|还差|路上|击杀|盒子|倒了|打死|撤离|可能|有点像|撤回|取消|先去|别去|错了/;
 const breakAt=/[，,。；;！!\n]+|(?:然后|另外|还有就是|再就是)/;
 const prefix=/^(?:(?:兄弟们?|哥几个|注意一下|注意|小心点|小心|听我说|报个点|报一下|哎|诶|喂|那个|就是|这边|现在|目前|刚刚|更正|纠正|不对|本人[:：])[,，]?)+/;
 const particles=/(?:了|啊|呀|啦|哈|哦|哎|的|呢)+$/;
 const side=/^(?:这儿|那儿|这边|那边|这里|那里|这块|那块|那头|这头|附近|边上|里面|里边|外面|门口|方向|旁边|桥上|上面|上|里|内)/;
 const arrive=/^(?:我方|我们|咱们|全队|我俩|我|本人|自己)(?:人|队)?(?:自己|其实|实际|确定|确实)?(?:(?:目前|已经|现在|刚刚|这会儿|这会|就|刚|人|还|正|都|刚才))*?(?:在|到(?:了|达)?|抵达|跑到|来到|进(?:入|了)?|走到|转到|走进|落在|赶到|进到|站在|停在|蹲在)$/;
 const heard=/^(?:我方|我俩|我们|本人|我)?(?:亲眼|亲耳)?(?:现在|刚刚|已经|刚|又|能|也|好像|清楚地)*(?:听到|听见|听着|听见了|看到|看见|见到|发现|目击|注意到|瞅见|瞅到|瞧见)?(?:了)?/;
 const signalTypes=[
  ['shot',/^(?:(?:有|有人|在|传来|传来了|响起|正在|又有|有点|已经|有人在|响了)?(?:枪声|开枪声|枪响|响枪|响了?[一二两三四五六七八九几0-9]枪|枪响声|开枪|打枪|交火|枪在响|枪声响了|响了枪|响枪声))$/],
  ['steps',/^(?:有|又有|传来|传来了|有点|有个|一阵|有人走路的)?(?:脚步声?|脚步生|角步声?|脚布声?|脚补声?|走路声|跑步声|踩脚步|脚印声|脚步声音)$|^有(?:脚|角|较|缴|教)$/],
  ['danger',/^(?:有|有个|来了|来|出现了|站着|蹲着|有了|有一波|又有)?(?:一整队|一队|一对|[1-4一二两三四]队)(?:敌人|敌军|人|敌方干员|玩家|对面)?$|^(?:有|来|来了|站着|蹲着|出现了|还有|又有)?(?:[1-9一二两俩三四五六七八九](?:个|名|位)?)?(?:敌人|敌军|敌方干员|人影|对面|玩家|人|敌情)$|^有仁$|^友人$/]
 ];
 // Parse sounds as source + motion + optional sound noun. No team or count
 // inference from sound. A bare motion needs an observer, a person or a sound.
 function actionSound(s){
   const p=s.match(/^(有|传来|传来了|听见|听到|响起)?((?:[一二三两四五六七八九几\d]个?|个|一群|几个)?(?:敌人|人|对面|敌方干员))?(在|正在|刚刚|又)?((?:一阵|几声|一串|几下|连续|断断续续|密集|急促|很重|很轻|很近|轻微|明显)(?:的)?)*(走|走动|走路|跑|跑步|奔跑|跑动|踩地|踩脚步|脚踩地|脚步|开枪|交火|打枪|射击|枪响|枪|脚步声|枪声)(?:的)?(声音|声响|声|动静|响动)?$/);
   if(!p)return;
   const [,source,who,,modifier,action,sound]=p;
   if(!who&&!sound&&!/声|响/.test(action)&&!modifier&&source!=='传来'&&source!=='传来了')return;
   if(/^(走|跑)$/.test(action)&&!sound)return;
   if(/^(枪)$/.test(action)&&!sound)return;
   return /枪|交火|射击/.test(action)?'shot':'steps';
 }
 // Closed acoustic vocabulary. Match the whole predicate after a unique
 // map location; never substitute arbitrary substrings in conversation.
 const soundSlots=new Map();
 for(const [kind,forms] of Object.entries({
   steps:['有脚','有脚步','有脚步声','脚步','脚步声','听见脚步','听到脚步声','跑步声'],
   shot:['枪声','枪响','有枪声','响枪','开枪声','有枪响'],
   danger:['有敌人','有一队人','看到敌人','有一队']
 }))for(const word of forms){
   const k=py(word).join('/');
   soundSlots.set(k,soundSlots.has(k)&&soundSlots.get(k)!==kind?null:kind);
 }
 const fight=/^(?:(?:有|来了?)?(?:人|敌人|两队|两拨人|两队人|对面|他们|双方|两边))?(?:已经|也|刚|又|还|正|正在|开始|在|打得|打的)?(?:打架|打起来|打起架来|打上|打成一团|打作一团|打得很凶|打得很激烈|交战|交上火|交火|接火|接战|开打|对枪|互打|互射|对射|干架|干起来|打得正凶)(?:了|呢|中|着|着呢)?$/;
 function battle(s){
    const tail=s.replace(heard,'').replace(particles,'');
    if(fight.test(tail))return 'fight';
    const parts=tail.match(/^(?:正在|在|又在|已经在)([\u3400-\u9fff]{2,4})$/);
    if(parts&&['da/jia','jiao/huo','dui/qiang','da/qi/lai'].includes(py(parts[1]).join('/')))return 'fight';
    if(!/^(?:有|友|油|又|右|由|优|尤|游|邮|铀|幽|犹|枪|呛|墙|抢|脚|角|叫|焦|响|想|听|厅|跑|开|看)/.test(tail))return;
    if(/^(?:又叫|有角度|有人叫|叫声|有胶|有脚架|有脚本)$/.test(tail))return;
    return soundSlots.get(py(tail).join('/'));
 }

 function signal(s){
   const spoken=s.replace(heard,'').replace(/^(?:传来了?|有)(?:一阵|几声|几下|一串)/,'').replace(/^(?:这边|那边|这儿|那儿|这里|那里)/,'').replace(particles,'');
   if(/^(?:人|玩家|对面)$/.test(spoken)&&!/(?:看到|看见|瞧见|发现|瞅见)/.test(s))return;
   if(/^(?:一对|一队|有一对)$/.test(spoken)&&!/(?:看|发现|有|目击|瞅|瞧)/.test(s))return;
   const predicate=battle(s);if(predicate)return predicate;
   const acoustic=actionSound(spoken);
   if(acoustic)return acoustic;
   return signalTypes.find(x=>x[1].test(spoken))?.[0];
 }
 // Spoken status can omit 在 or 到. Require a first-person subject plus
 // a present-time cue or completed arrival, and consume the full place slot.
 function shortArrival(raw,map,lookup,parseFloor,speech){
   const m=raw.match(/^(?:本人[:：])?(现在|目前|这会儿?)?(我们|我方|咱们|我俩|全队|我|本人)(现在|目前|这会儿?|已经|都已经)?[，,]?([\u3400-\u9fffA-Za-z0-9]{2,12}?)([一二两三四五六七八九1-9][楼层Ff]|[Bb][1-5])?(了|啦)?(?:啊|呀|哈)?$/);
   if(!m||(!m[1]&&!m[3]&&!m[6])||/^(?:在|到了?|去|进|要|往|准备|快到|想去|可能)/.test(m[4]))return;
   const [h,next]=candidates(m[4],map,speech);
   if(!h||h.cost>1||next?.cost===h.cost||!h.exact&&(!speech||!m[1]&&!m[3]))return;
   const anchor=lookup.get(h.name);
   if(!anchor||/出生$|复活点|撤离|拉闸撤|丢包|飞升/.test(h.name))return;
   return {kind:'team',anchor,floor:m[5]?parseFloor(m[5]):undefined,clause:raw,spawn:false,
     rank:h.exact?1:.88,evidence:{mention:h.raw,canonical:h.name,match:h.exact?'catalog':'reading',role:'self'}};
 }

 function identify(raw,map,lookup,parseFloor){
   const here=shortArrival(raw,map,lookup,parseFloor,true);
   if(here)return here;
   const s=raw.replace(prefix,'').replace(particles,'');
   const hits=scan(s,map);
   if(hits.length!==1)return;
   const h=hits[0],anchor=lookup.get(h.name);
   if(!anchor||/出生$/.test(h.name))return;
   let left=s.slice(0,h.at),right=s.slice(h.end).replace(side,'');
   const level=right.match(/^(?:[一二两三四五六七八九1-9][楼层Ff]|[Bb][1-5])/);
   const floor=level?parseFloor(level[0]):undefined;
   if(level)right=right.slice(level[0].length).replace(side,'');
   let kind;
   const spawn=/^(?:现在)?(?:我们|咱们|我)?(?:这把|开局|这局|本局)(?:我们|我|咱们)?(?:刷|复活|活|出生)(?:的是|在|于|的)?$/.test(left);
   if(spawn&&!right)kind='team';
   else if(arrive.test(left)&&(!right||/^(?:在|刚|正在)?(?:开枪|打枪|开了枪|开的枪)$/.test(right)))kind='team';
   else if(/^(?:我|我们)?(?:亲眼)?(?:看见|看到|发现|瞅见|目击)?(?:了)?(?:敌人|对面)(?:已经|就)?在$/.test(left)&&/^(?:蹲着|卡着|守着|等着|架枪|架着)?$/.test(right))kind='danger';
   else if(!left||/^(?:我|我们)?(?:刚刚|现在|刚)?(?:在|看见|看到|见到|发现|目击|听到|听见|瞅见|瞧见)(?:了|在)?$/.test(left))kind=signal(right);
   else if(!right)kind=signal(left.replace(/(?:就在|来自|方向是|位置是|在|从)$/,''));
   else if(/^(?:在|从|是|就在)$/.test(right))kind=signal(left);
   if(!kind||/^(fight|shot|steps)$/.test(kind)&&/^(?:我|我们)在$/.test(left)&&!/听|看到|看见/.test(right))return;
   // Relative frontage does not justify a precise location inside the building.
   const provisional=kind==='team'&&(h.cost>=3||/门口|外面|附近|方向/.test(s.slice(h.end)));
   const evidence={mention:h.raw,canonical:h.name,match:h.exact?'catalog':h.cost===1?'reading':'near',role:kind==='team'?'self':'observation'};
   return {kind:provisional?'ping':kind==='fight'?'danger':kind,combat:kind==='fight',provisional,anchor,floor,clause:raw,spawn,rank:provisional ? .81 : h.cost ? .88 : 1,evidence};
 }
 function decode(text,map,meta,lookup,parseFloor){
   if(!text||text.length>144||meta?.late||meta?.speaker!=='self')return;
   if(meta.source==='typed'){
     const typed=shortArrival(text.trim().replace(/[。！!]+$/,''),map,lookup,parseFloor,false);
     return typed?[typed]:undefined;
   }
   if(meta.source!=='microphone')return;
   const s=text.replace(/\s/g,'').replace(/[。！!]+$/,'')
     .replace(wrapper,match=>scan(match,map).length?match:'').replace(correction,'').replace(closing,'').replace(/才对$/,'')
     .replace(/^(?:[\u3400-\u9fff]{1,3}(?:哥|姐)|[一二三123]号|兄弟们?|各位)(?:别急|听我说|听好了)?[，,：:](?=我|咱们|这局|这把|注意|刚)/,'')
     .replace(/[，,](?:来接我|快过来|你们跟上|帮我看着|小心点|注意点|小心|注意|当心|听见没|知道了没)$/,'');
   if(/(?:哪|谁|怎么|有没有|是不是|多少|几个人).*[呢？?]|(?:人|敌人|枪声|脚步)呢$/.test(s))return;
   // Evaluate scope outside registered place names only. A suffix in a catalogue
   // entry can also be a combat verb. Unverified homophones get no exemption.
   let scope=s;
   if(veto.test(scope)){
     for(const h of scan(s,map,false).reverse()){
       if(h.exact)scope=scope.slice(0,h.at)+'@'+scope.slice(h.end);
     }
     if(veto.test(scope))return;
   }
   const chunks=s.split(breakAt).filter(Boolean);if(!chunks.length||chunks.length>6)return;
   // Consume the entire statement or defer. A pause can split an event and its location.
   const parsed=[];
   for(let i=0;i<chunks.length;i++){
     let a=identify(chunks[i],map,lookup,parseFloor);
     if(!a&&i+1<chunks.length){
       a=identify(chunks[i]+chunks[i+1],map,lookup,parseFloor);
       if(a)i++;
     }
     if(!a||a.spawn&&!(meta.elapsedMs>=0&&meta.elapsedMs<=90000))return;
     parsed.push(a);
   }
   if(parsed.filter(x=>x.kind==='team'||x.provisional).length>1)return;
   return parsed;
 }
 // Broader acoustic matches are for contextual questions only.
 function weakReading(raw,map){
   const p=py(raw),matches=index(map).keys.get(sig(p))||[],names=new Set();
   if(matches.some(a=>a.p.every((x,i)=>x===p[i])))return;
   for(const a of matches){
     const diff=a.p.map((x,i)=>x===p[i]?-1:i).filter(i=>i>=0);
     if(diff.length!==1||/出生|丢包|飞升|撤离|拉闸撤/.test(a.name))continue;
     const i=diff[0];
     if(/^[nl]/.test(p[i])&&/^[nl]/.test(a.p[i])&&p[i].slice(1)===a.p[i].slice(1))names.add(a.name);
   }
   if(names.size===1)return [...names][0];
 }
 return {decode,hints,candidates,weakReading};
})();
if(typeof module!=='undefined')module.exports=mapSpeech;

;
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

;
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

;
'use strict';
const lootAudit=(()=>{
function auditLoot(lines,digits){
  const history=[],pending=[],areas=new Map();
  let floor=0,last=null,guns=null,previousGuns=null,plausible=0;
  const num='[一二两三四五六七八九十零俩仨0-9]+';
  const box=RegExp('('+num+')(?:个|只|具|堆)?(?:不同的?|独立的?|新的?|额外的?|新鲜的?)?(?:个)?(?:(?:真人|玩家|干员|死亡|死人|敌人|敌方|对面|尸体|尸|阵亡|旧|老|人头|的|死|冷|冰冷|硬|新|个|名|人|掉落|空|没摸过的|大|战利品)){0,6}盒(?:子)?|(?:真人|玩家|死亡)?盒(?:子)?(?:一共|总共|总数|是|有|算上|数了|加起来|共|合计|就|还剩|算|数到|只有|点了|数出来|总计|总数是|我数了|这边|这里|是有|确认|加一块|：|为|到|有了|现在|应该){0,4}('+num+')(?:个|只)?(?!把|支|条|杆|队|名)','g');
  const gun=RegExp('('+num+')(?:把|支|只|条|杆|个)(?:突击|主|满改|精确射手|长|大|改满的|改装|自动|玩家|的|狙击){0,3}(?:步枪|枪械|枪|武器)|(?:步枪|长枪|主武器|枪械|枪)(?:我数了|一共|共|有|还剩|剩下|计|是|数了|看到|加起来|总共|总数|合计|合起来|合在一起|总计|数到|就那|还是那|就|整整|：|确认|目前|数出来){0,4}('+num+')(?:把|支|条|杆)','g');
  const correction=/更正|纠正|数错|说错|点错|看错|报错|不对|算错|其实|只有|改成|改为|实际|重数|重算|刚才多算/;
  const extra=/又见|又瞅见|新一批|另(?:外|一)?|又(?:多|出|来|有|添|发现|看见|看到|找到|数|摸|点)|新增|再加|多了|还要加|新(?:增|的|发现|出来|出)|不重[复叠]|不同一批|没算过|没数过|没见过|不算之前|之外/;
  const total=/合起来|合在一起|一共|总共|合计|总计|加起来|算上|算一起|累计|总数|一块算|总的|加一块|全场|全图|目前为止|全部/;
  const repeat=/还是那|就这|之前的|刚才的|重复|原来那|同一[批个堆组]|别再算|算过|数过|点过|报过|别重复|刚刚那/;
  const exclude=/人机|机哥|机器[人狗]|哈夫[克币]|小兵|士兵|boss|首领|物资|弹药|武器箱|工具|保险|医疗|补给|装备箱|子弹|模型|空投|电脑|配件|盲盒|快递|礼盒|上把|上一[局把]/i;
  const unclear=/好像|可能|猜|不知道|没看清|估计|大概|应该|疑似|看不清|也许|不确定|是不是|假如|如果|听说|似乎|好似|多少|吗|几个|几把|几支|[?？]/;
  for(const [idx,[id,,,text]] of lines.entries()){
    const normalized=text.replace(/(?:刚才|之前)?(?:那)?[一二两三四五六七八九十0-9]+个?盒子?(?:实际|更正|纠正|应|改)(?:为|成|是)([一二两三四五六七八九十零0-9]+)个?(?:盒子?)?/g,'更正为$1个盒子')
      .replace(/(?:改成|改为|更正为|纠正为)([一二两三四五六七八九十零0-9]+)个(?=[，,。！!]|$)/g,'更正为$1个盒子');
    const chunks=normalized.split(/[，,。；;！？!?\n]/).filter(Boolean);
    // When the speaker checks several places and then gives a total, require
    // the sum to match. Never add the trailing total on top of its components.
    const header=chunks.findIndex(c=>/数|点|查|清|统计/.test(c)&&/盒/.test(c)&&!exclude.test(c));
    if(header>=0&&!unclear.test(text)&&!exclude.test(text)){
      const parts=chunks.slice(header+1);
      const values=parts.map(s=>s.match(RegExp('^([^一二三四五六七八九十两俩仨0-9]*)('+num+')(?:个|只|具)(?:才对|了)?$')));
      const lastItem=values.at(-1);
      const components=values.slice(0,-1).filter(m=>m&&m[1]&&!/枪|人机|击杀|队|步枪|物资|箱/.test(m[1]));
      if(lastItem&&components.length>=2&&new Set(components.map(m=>m[1])).size===components.length&&
         digits(lastItem[2])[0]===components.reduce((n,m)=>n+digits(m[2])[0],0)){
        const n=digits(lastItem[2])[0];
        if(n>0&&n<=21){
          last={id,idx,n,text,part:text,mode:'verified_sum',base:0,prior:floor,after:Math.max(floor,n),newDeath:false};
          history.push(last);plausible=floor=last.after;
        }
      }
    }
    const batchLocation=text.match(/中路角|中控桥|中控|宿舍|黑室|蓝室|总裁|浮力室|离心机|工业区|西大|东吊|发射区|试车|打印室|组装室/)?.[0];
    const sAll=text.replace(/[\s，,]/g,'');
    for(const [j,part] of chunks.entries()){
      const prior=chunks[j-1]||'';
      const location=part.match(/中路角|中控桥|中控|宿舍|黑室|蓝室|总裁|浮力室|离心机|工业区|西大|东吊|发射区|试车|打印室|组装室/)?.[0]||batchLocation;
      const usePrev=/盒|步枪|主武器/.test(prior)&&!digits(prior).length&&/^[一二两三四五六七八九十0-9]/.test(part)&&!/盒|步枪/.test(part);
      const s=(usePrev?prior+part:part).replace(/(?:这儿|这里|地上)?有个盒子/,'有一个盒子').replace(/([一二三四五六七八九十两0-9]+)个?盒子?里(?:面)?有([一二三四五六七八九十两0-9]+)把步枪/,'$1个盒子里有$2把步枪').replace(/(?:^|(?<=[有着是了]))个(?=(?:玩家|死亡|真人|干员){1,3}盒)/g,'一个');
      const reclassified=/^(?:其实|实际|实际上|原来|确认|看错了|全|都|全部|这几个)*(?:是|为)(?:人机|机哥|物资|弹药|医疗|补给|装备箱)/.test(chunks[j+1]||'');
      const ignored=reclassified||exclude.test(s)||/盒装|弹匣|手雷|只有枪|没盒子|没有盒子/.test(s)||/盒饭|一盒一把|一盒一支|每盒|一人一盒|盒弹|盒药/.test(s)||/撤离盒|没看到|没有看到|没发现|没见到|没找到|没摸到|没数|没有.*盒|没出盒|不要算|别算|不算这|不是.*盒|还没|想找|要是|准备找/.test(s);
      const doubtful=unclear.test(s)||text.includes(s+'？')||text.includes(s+'?')||/差不多|好像|可能/.test(prior.slice(-4))||new RegExp(num+'(?:到|至|或|、|[-~])'+num+'个?盒').test(s);
      const fix=(correction.test(s)||correction.test(prior))&&!/重新看|重数.*还是|又看了一遍/.test(text);
      let bs=[...s.matchAll(box)];
      if(!bs.length&&fix&&last&&/盒/.test(text+last.text)&&!/(?:枪|个人|人头|支队|击杀|把|支|队|人机)/.test(s)){
        const m=s.match(RegExp('(?:不对|实际|其实|只有|是|更正|改成|改为|数错了|剩|重数了|说错了|^)(?:只有|只有这|是)?('+num+')个(?:而已|才对|$)'));if(m)bs=[m];
      }
      for(const m of bs){
        const n=digits(m[1]||m[2])[0];if(n==null||n>21||n<0||!n&&!fix)continue;
        if(ignored||doubtful||/^(武器|弹药|物资|道具|补给|装备|保险|盒饭)/.test(s.slice(m.index+m[0].length))){pending.push({id,n,part,kind:'box',reason:ignored?'exclude':'ambiguous'});continue}
        const groupTotal=total.test(s)||total.test(prior)&&!digits(prior).length;
        const fresh=/又[一二两三四五六七八九十0-9]|还(?:新增|发现|找到|看到)|另外又/.test(s)||extra.test(s)&&!/(?:别|不要|不是)再加/.test(s)||extra.test(prior)&&prior.length<10&&!digits(prior).length;
        const explicitRepeat=/还是(?:那|刚才|之前|同一)|同一批|同一堆|重复报|之前那批|别重复|别再算|重新看|又看了一遍|刚才那批|再看一遍/.test(text)&&!/不是同一|不同一|不重复|不含之前/.test(text);
        const echo=last&&!/第二批|另一批|另外一批/.test(text)&&last.text.trim()===text.trim()&&lines[idx][1]-lines[last.idx][1]<=8;
        const same=explicitRepeat||echo||repeat.test(s)&&!fresh||repeat.test(prior)&&!fresh&&!groupTotal;
        const site=location||(fix&&!groupTotal?last?.location:null);
        const correctionBase=site&&areas.has(site)&&location&&location!==last?.location?floor-areas.get(site):last?.base||0;
        const old=floor,prevMax=plausible;
        let mode='recount';
        if(fix&&last&&!/枪|步枪/.test(s)){
          mode='correct';
          floor=(groupTotal&&!location?0:correctionBase)+n;plausible=floor;
          if(site)areas.set(site,Math.max(0,(areas.get(site)||0)+floor-old));
        }else if(groupTotal||/全部|一共|合计|总共/.test(s)){
          mode='total';floor=location&&areas.has(location)?floor+Math.max(0,n-areas.get(location)):Math.max(floor,n);plausible=floor;
        }else if(fresh&&!same){
          mode='add';floor+=n;plausible+=n;
        }else if(same){mode='repeat';floor=old;plausible=Math.max(floor,plausible);}
        else if(location&&areas.size&&!areas.has(location)&&last?.location&&location!==last.location&&(/看到|这边|这里|地上|门口|有|脚下|数|发现|看见/.test(sAll)||s===location+m[0])&&!/(?:转述|听说|之前|刚才|带到|拉到|中间|连廊|之间|通往|交界|刚出|从.+到)/.test(text)){
          mode='distinct_site';floor+=n;plausible+=n;
        }else{
          const oldAt=location?areas.get(location):null;
          floor=Math.max(floor,n,oldAt!=null?floor+Math.max(0,n-oldAt):0);
          plausible=Math.max(plausible,floor);
          if(!location&&last&&n!==last.n&&!same)plausible=Math.min(21,Math.max(plausible,prevMax+n));
        }
        if(floor>21){floor=old;plausible=prevMax;pending.push({id,n,part,kind:'box',reason:'above_capacity'});continue}
        if(location&&mode!=='repeat'&&mode!=='correct')areas.set(location,mode==='add'?(areas.get(location)||0)+n:Math.max(areas.get(location)||0,n));
        const v={id,idx,n,part,text,location,mode,base:mode==='correct'&&!groupTotal?correctionBase:mode==='add'||mode==='distinct_site'?old:0,prior:old,after:floor,distinctFromKills:/另[外有]|不含|不包括|之外|不算我们杀|不是我们打|和我们.*不重/.test(sAll)&&/击杀|杀的|补的|我们打|我们.*人头|人头|打死/.test(sAll),newDeath:/刚(?:刚)?(?:变|成|出)|眼前|刚新增死|刚死|新死|刚被|亲眼.*成盒/.test(sAll)};
        history.push(v);if(mode!=='repeat')last=v;
      }
      for(const m of s.matchAll(gun)){
        const perBox=s.match(RegExp('('+num+')(?:个|只)?(?:玩家|死亡|真人)?盒(?:子)?(?:里)?(?:各|每个|一盒)(?:有|装|带)?'))||
          (/^每(?:个|只)?盒/.test(s)&&last?.id===id&&last.part===prior?[null,String(last.n)]:null);
        const n=digits(m[1]||m[2])[0]*(perBox?digits(perBox[1])[0]:1);
        if(n<1||n>60||ignored||doubtful||/手枪|信号枪|气枪|发令枪|玩具枪|开了|扫了|打了|听到|枪声|我带|我有|我身上|咱们带|自己带|我包|我捡|留给|带进来|带出来/.test(s)){
          pending.push({id,n,part,kind:'gun',reason:'not_death_evidence'});continue;
        }
        const slots=/(?:原装|原本|原始|原来|只算|只点|装备|身上|原带|原配|原挂|只数|只清点|携行).{0,10}(?:主枪位|主武器位|主武器栏|装备栏|主武器槽|枪位|武器槽|装备位)|(?:主枪位|主武器位|主武器栏|主武器槽|枪位|武器槽|装备位)/.test(text);
        const repeated=repeat.test(s)&&!extra.test(s);
        const more=(extra.test(s)||/也带了|还有一把|也有一把|再多一把/.test(s))&&!repeat.test(s);
        const count=more&&!total.test(s)&&!fix&&previousGuns?previousGuns.count+n:n;
        const owners=slots&&!perBox&&!/盒子?里|从盒|这批盒|同一批|转运|捡来/.test(text)&&/死亡|死者|尸体|真人|玩家|阵亡|成盒/.test(text)&&!/(?:含背包|连背包|算背包|混在|地上捡|散落|武器箱|人机|机哥)/.test(text.replace(/不算背包|不含背包/g,''));
        if(!repeated||!guns||count>guns.count)guns={id,idx,count,quote:s,mode:owners?'equipped_only':'weak',owners:owners?[Math.ceil(count/2),count]:null,scenario:[Math.ceil(count/2),count],assumption:'仅当全是阵亡玩家原配主武器且每人一至两把时成立',sameBoxes:/盒里|盒子里|这几个盒|这批盒|刚才的盒|同一批/.test(text)||!!perBox};
        previousGuns=guns;
      }
    }
  }
  return {boxes:floor,possibleBoxes:Math.max(plausible,floor),guns,history,pending};
}
return {auditLoot};
})();
if(typeof module!=='undefined')module.exports=lootAudit;

;
'use strict';
const populationLedger=(()=>{
const {dropBagReport}=typeof module==='undefined'?battleIntel:require('./battle-intel.js');
const {auditLoot}=typeof module==='undefined'?lootAudit:require('./loot-audit.js');
function transcript(rows){
  const seen=new Set(),out=[];
  for(const r of rows){
    if(r.resetMatch||r.mapSwitch){seen.clear();out.length=0}
    if(r.discarded||r.foreignMatch||!r.raw)continue;
    const key=r.sourceKey;
    if(key&&seen.has(key))continue;
    if(key)seen.add(key);
    out.push([r.index,r.capturedT??r.t,r.speaker==='self'&&r.source==='microphone'||r.source==='typed'?'主':'混',r.raw]);
  }
  return out.sort((a,b)=>a[1]-b[1]||a[0]-b[0]);
}
function digits(t){
  return (t.match(/\d+|[一二两三四五六七八九零十俩仨]+/g)||[]).map(s=>{
    if(/^\d+$/.test(s))return Number(s);
    s=s.replace(/[俩两]/g,'二').replace(/仨/g,'三');
    const n=c=>'零一二三四五六七八九'.indexOf(c);
    if(s.includes('十')){const [a,b]=s.split('十');return (a?n(a):1)*10+(b?n(b):0)}
    return n(s);
  });
}

const lossNumber=/(?:全场|全图|场上|场内|全局|全地图|开局|战局统计)[^，,。；;]{0,8}(?:击杀|死亡|死了?|淘汰|阵亡|撤走|撤了|撤离|损失|减员|杀了|倒了|倒地|走了)(?:人数)?[了共约有掉过为是]*[零一二三四五六七八九十两0-9]+/;
function scan(lines){
  const found=[];
  const number='[零一二三四五六七八九十两俩仨0-9]+';
  const p=new RegExp('('+number+')(?:个?人|名玩家|名干员)','g'),q=new RegExp('('+number+')(?:支|个)?(?:小|整)?队','g');
  for(const [idx,[id,,who,s]] of lines.entries()){
    if(lossNumber.test(s)||/上把|上一局|如果|是不是|好像|应该|可能|大概|猜|估计|不知道|记不清|多少人|不确定/.test(s))continue;
    const cue=s.match(/全场|全图|全地图|场上|场内|地图上|场况|场次条|开场|战局更新|当前在场|开局|人数[栏条]|战局统计|全局|场面板|全服|画面上写的|全员统计|右上角人数|全区统计|最后画面.{0,4}(?:还有|剩)/);
    if(!cue){
      // "还剩八人" is a scope anchor only when uttered directly by the user.
      if(who==='主'){
        const direct=s.match(new RegExp('^(?:现在|目前)?(?:还剩|剩余|只剩|剩下|还有)('+number+')(?:个)?人[。！!，,\\s]*$'));
        if(direct){const n=digits(direct[1])[0];if(n>=1&&n<=21)found.push({id,idx,p:n,team:null})}
      }
      continue;
    }
    const bounds=s.slice(cue.index).match(/([一二两三四五六七八九十0-9]+)\s*(?:至|到|~|–|—|-)\s*([一二两三四五六七八九十0-9]+)人/);
    if(bounds){const [lo,hi]=digits(bounds[0]);if(lo>=1&&hi<=21&&hi>lo)found.push({id,idx,p:hi,min:lo,team:null});continue}
    const part=s.slice(cue.index).split(/我还以为|原以为|楼下|这边|附近|我们队|对面还有|局部/)[0];
    if(/(?:不是|说错|看错|不对|纠正|看串)/.test(part)&&!/(?:现在|改成|正确|实际|应是|应该是|才是)/.test(part))continue;
    const people=[...part.matchAll(p)],teams=[...part.matchAll(q)];
    const down=part.match(new RegExp('(?:掉到|降到|变成|变到|还剩|剩下)('+number+')'));
    if(!people.length&&!down)continue;
    const hit=people[0];
    if(hit&&/(?:有|看见|看到).{0,4}(?:敌人|击杀|补死)|我方.{0,5}$|咱们.{0,4}$|看到.{0,6}$/.test(part.slice(0,hit.index)))continue;
    const count=digits(down?.[1]??hit[1])[0];
    let team=teams.length?digits(teams[0][1])[0]:null;
    if(count>21||count<1||team!=null&&(team<1||team>7||team>count||3*team<count))team=null;
    if(count>=1&&count<=21)found.push({id,idx,p:count,team});
  }
  return found.at(-1);
}
function reportScore(raw,source){
  if(!Array.isArray(raw))return null;
  const [id,nums,i,who]=raw,l=source.get(Number(id)),s=l?.text||'';
  if(!l||!Array.isArray(nums)||nums.length!==3||!nums.every(n=>Number.isInteger(n)&&n>=0&&n<=21)||!/战绩|结算|统计|人头|击杀|一人|各杀/.test(s)||/好像|可能|估计|猜|应该|大概/.test(s))return null;
  const v=digits(s.replace(/零蛋/g,'零').replace(/零杀/g,'零'));
  const same=nums.every(n=>n===nums[0])&&/一人|每人|都是|各/.test(s);
  if(!nums.every(n=>v.includes(n)||n===0&&/没杀|没拿|挂零|零蛋/.test(s)))return null;
  if(!same&&v.length<3&&!/各.{0,4}杀/.test(s))return null;
  const credit=source.get(Number(who));
  const ok=Number.isInteger(i)&&i>=0&&i<=2&&credit?.who==='主';
  return {id:l.idx,squad:nums.reduce((a,b)=>a+b,0),personal:same?nums[0]:ok?nums[i]:null};
}

function reconcileExits(lines,events){
  // An explicit drop-bag extraction is separate from a movement towards the exit.
  const mentioned=new Set(),out=[];
  for(const [idx,[id,,who,s]] of lines.entries()){
    if(!/丢包/.test(s)||/上把|上一局|如果|假如|好像|可能|大概|听说|猜|没走|没有|没撤|未撤|撤离失败|想|准备|打算|往丢包|去丢包|走到|走向|走过|走来|几个|多少|吗|[？?]/.test(s))continue;
    const vehicle=dropBagReport(s);
    const m=s.match(/丢包(?:车|点|口|撤离点)?(?:那边|这边|那里|这里|刚才|刚|这次|又|新|已经|成功|一共|总共|到底|只|实际|是)*(?:走|撤出|撤离|撤走|撤)(?:掉|成|成功)?了?([一二三四五六七八九十两俩仨0-9]+)(?:个|名)?(?:人|玩家|干员)?(?!队)/);
    if(!vehicle&&(!m||/队|把枪|盒子|支步枪/.test(s.slice(m.index+m[0].length).slice(0,3))))continue;
    const n=vehicle?.n??digits(m[1])[0];if(!(n>0&&n<=9))continue;
    const k=(vehicle?vehicle.own:/(?:我们|我和|我跟|咱们|我方|队友)/.test(s))?'X':'E';
    if(k==='X'&&n>3)continue;
    const prior=out.filter(v=>v.k===k);
    const correction=/纠正|不对|刚才说错|更正|报错|实际|其实|数错/.test(s);
    if(correction&&prior.length){const j=out.indexOf(prior.at(-1));out.splice(j,1);}
    mentioned.add(id);
    if(!correction&&prior.length&&/总共|一共|累计|合计/.test(s)){
      if(prior.reduce((z,v)=>z+v.n,0)===n)continue;
      if(prior.length===1&&prior[0].n<n){out.push({id,k,n:n-prior[0].n,idx,target:'丢包累计差额',quote:s});continue;}
    }
    if(!correction&&prior.some(e=>e.n===n)&&!/又|另[一外]|新增|第二批/.test(s))continue;
    out.push({id,k,n,idx,target:'丢包确认',quote:s});
  }
  return events.filter(e=>!mentioned.has(e.id)||!['E','X'].includes(e.k)).concat(out).sort((a,b)=>a.idx-b.idx);
}

function reconcile(lines,raw){
  const byId=new Map(lines.map(([id,t,who,text],idx)=>[id,{t,idx,who,text}]));
  const loot=auditLoot(lines,digits);
  const rejects=[],warnings=[],totals=new Map(),seen=new Set();let events=[];
  const assertCount=(n,max)=>Number.isInteger(n)&&n>=0&&n<=max;
  const asId=v=>typeof v==='string'&&/^\d+$/.test(v)?Number(v):v;
  const exit=/出来啦|也成了|也撤成|都成功了|已离场|离场提示|读完了|读条结束|撤离读完|撤离完成|撤退成功|出去了|撤出去了|成功离开|撤成功|撤离读条完成|已出|撤掉|撤了|已走|安全撤|成功离场|走了|撤成|撤离成功|成功撤|撤完|已撤|撤了|撤出|撤走|撤掉|走了|走掉|丢包走|都出|全出|结算|人出|出来了|上飞机|飞走|走完/;
  const death=/黑屏|观战|击倒转|确认加|杀了|收了|跳字|跳了|赚了个头|秒了|换掉|干掉|个头|击破|人没了|补|击败|击杀|淘汰|死|阵亡|人头|灭队|盒|没了|杀|尸体|带走|收掉|出局|结算/;
  const wipe=/队伍淘汰|整支|队清|清队|清光|队都|一整支|团灭|灭队|全灭|整队|全队|一队|一整队|清队|清完|灭了|队没了|队清了/;
  let anchor=null;
  if(Array.isArray(raw.anchor)){
    const [ref,p,t]=raw.anchor,id=asId(ref),l=byId.get(id);
    if(l&&!lossNumber.test(l.text)&&p>0&&assertCount(p,21)&&digits(l.text).includes(p)&&/全场|全图|全地图|场上|场内|全局|地图上|开局|系统.*(?:播|显示)|存活|画面上写的|全图人数|(?:^|，)[一二三四五六七八九十0-9]+个?人[，、]?[一二三四五六七0-9]+(?:个|支)?队|全服|战局统计/.test(l.text)&&!/(?:好像|猜|估计|大概|可能|是不是|还有多少|上把|上一[把局])/.test(l.text)){
      const team=assertCount(t,7)&&digits(l.text).includes(t)&&/队/.test(l.text)&&p<=3*t&&t<=p?t:null;
      anchor={id,p,team,idx:l.idx};
    }else rejects.push(['anchor',id]);
  }
  let priorTeam=anchor?.team!=null?anchor:null;
  for(const [i,[id,,,s]] of lines.entries()){
    if(!/开场|开局|场次条|战局更新|在场|场况|全图|全场|剩余|当前|^.{0,5}[一二三四五六七八九十0-9]+个?人.{0,3}[一二三四五六七八九十0-9]+[个支]?队/.test(s))continue;
    const team=s.match(/([一二三四五六七0-9]+)(?:个|支)?(?:小)?队/);
    if(!team||/好像|可能|大概|估计|猜|局部|附近|还有几队|上一局|上把|只剩我们|敌队/.test(s))continue;
    const t=digits(team[1])[0];
    if(t<=7&&t>=1&&i>(priorTeam?.idx??-1)&&/在场|场况|全图|全场|战局更新|开场|开局|场次条/.test(s))priorTeam={id,idx:i,team:t};
  }
  const explicit=scan(lines);
  if(explicit&&(!anchor||explicit.idx>=anchor.idx))anchor=explicit;
  const board=reportScore(raw.board,byId);
  for(const value of raw.events.slice(0,64)){
    if(!value)continue;
    let [id,k,n,target]=Array.isArray(value)?value:[value['句号'],value['类型'],value['人数'],value['目标短称']];
    if(/^[SMKsmkDXEOW]$/.test(id)&&Number.isInteger(k))[id,k]=[k,id];
    id=asId(id);
    const l=byId.get(id),s=l?.text||'',key=id+'/'+k+'/'+target;
    if(!l||!['S','M','K','D','X','O','E','W','s','m','k'].includes(k)||!assertCount(n,6)||seen.has(key)||(!n&&k!=='W')){rejects.push(['format',value]);continue}
    if(/[SMKOsmk]/.test(k)&&/机哥|人机|小兵|机器人/.test(s)&&!/玩家|真人|干员/.test(s)){rejects.push(['non_player',value]);continue}
    if(/[SMKsmk]/.test(k)&&lossNumber.test(s)&&!/我们|本人|我方|我杀|我击杀|队友/.test(s))k='O';
    if(/[SMK]/.test(k)&&/算别人的|没给我们|算对面|不算咱|记在对面|没算我方/.test(s))k='O';
    if(k==='O'&&/盒/.test(s)&&!/(?:补死|击杀|死亡提示|淘汰|打死)/.test(s)){rejects.push(['counted_by_loot',value]);continue}
    if(k==='W'&&/我方|我队|己方|我们|咱们/.test(target||'')||k==='W'&&/(?:我们|我方|咱们|咱仨|全队).{0,6}(?:全撤|撤走|撤离成功|被灭|淘汰|团灭|撤出)/.test(s)&&!/(?:敌|对方|对面)/.test(s)){rejects.push(['not_enemy_team',value]);continue}
    if(events.some(e=>e.id===id&&e.k===k&&e.n===n)&&!digits(s).some(x=>x>1)&&!/(?:另|还|又|两|俩|和|跟|也|各)/.test(s)){rejects.push(['duplicate',value]);continue}
    if(/[SXDMKOEsmk]/.test(k)&&/(?:假如|如果|上一局|上一把|有没有|到底|谁能|准备去|打算去|要是|想要)/.test(s)&&!/(?:确定|提示|结算|已经)/.test(s)){rejects.push(['hypothetical',value]);continue}
    const vehicle=/[XE]/.test(k)&&dropBagReport(s);
    const match=k==='W'?wipe:/[XE]/.test(k)?(vehicle&&vehicle.n===n?/丢包/:exit):death;
    if(!match.test(s)||/上把|上一[把局]|假如|要是|听说|可能|好像|似乎|大概|不确定|说不准/.test(s)&&!/确认|结算|确定是/.test(s)){rejects.push(['weak',value]);continue}
    const distinctPair=n===2&&/(?:打死|击杀|秒掉|带走|补死|炸死).{0,14}(?:另|也|再|又).{0,4}(?:补完|补了|击杀|打死|秒了)/.test(s);
    if(n>1&&!distinctPair&&!digits(s).includes(n)&&!(n<=3&&/全队|团灭|灭队|全灭|全撤|全出|都出|都撤|我和|我跟|我们|咱们|都死|全死/.test(s))){rejects.push(['count',value]);continue}
    if(/[XE]/.test(k)&&/失败|没撤|没有撤|未撤|没走|没成功|没出去|没出来|准备撤|打算撤|要撤|还没撤/.test(s)&&!/成功撤|撤离成功|我撤成|已撤|撤成了/.test(s)){rejects.push(['exit',value]);continue}
    if(/[SMKOsmk]/.test(k)&&/别补|没补|没法补|没能补|没死|没有死|不算|不补|补不了|没击杀|没杀/.test(s)&&!/出了击败|补死了|击杀提示/.test(s)){rejects.push(['down',value]);continue}
    if(/[SMKsmk]/.test(k)&&!/死|收了|秒了|跳了|干掉|换掉|补|击败|击杀|淘汰|打死|杀|人头|带走|收掉|灭队/.test(s)){rejects.push(['kill',value]);continue}
    const priorSelf=lines.slice(Math.max(0,l.idx-4),l.idx).some(a=>a[2]==='主'&&/我/.test(a[3])&&/击倒|打倒|放倒|撂倒/.test(a[3]));
    if(k==='M'&&l.who==='混'&&priorSelf&&/(?:帮你|给你|替你)补/.test(s)&&/记你|你的头|算你|你拿分/.test(s))k='S';
    if(k.toLowerCase()==='s'&&!(priorSelf&&/记你|算你|你的头|你拿分|你的一杀/.test(s))&&(l.who!=='主'||!/我|本人|自己|我的|给我|跳了|击败|收了/.test(s)||/被我方|我们|我方/.test(s)))k=k==='s'?'k':'K';
    if(/[smk]/.test(k)&&!lines.some((a,i)=>i>l.idx&&/救起|扶起|拉起|复活|救活/.test(a[3])))k=k.toUpperCase();
    seen.add(key);events.push({id,k,n:k==='W'?1:n,idx:l.idx,target,quote:s});
  }
  events=reconcileExits(lines,events);
  // Target names alone (e.g. "敌人") aren't identities. Require a concrete
  // shared identifier or an explicit reference to the same casualty.
  const deadTargets=new Set(),seenLosses=new Set();
  const targetKey=e=>typeof e.target==='string'&&e.target.length>=2&&
    !/^(?:敌人|对面|敌方|敌队|目标|玩家|未知|其他|丢包.*|队友|敌人组|敌方小队)$/.test(e.target)&&
    e.quote.includes(e.target)?e.target:null;
  for(const e of events)if('SMKOD'.includes(e.k)&&e.n===1&&targetKey(e))deadTargets.add(e.target);
  events=events.filter(e=>{
    const key=targetKey(e);
    if('XE'.includes(e.k)&&(key&&(deadTargets.has(key)||loot.history.some(h=>h.text.includes(key+'的盒')||h.text.includes(key+'的死亡盒')))||loot.boxes&&/同一(?:个|名)死者|刚才(?:那个)?死者|成盒的那个人/.test(e.quote))){
      warnings.push('exit_overlaps_death');return false;
    }
    if(key&&e.n===1&&'SMKODXE'.includes(e.k)){
      const ref=('XE'.includes(e.k)?'exit':'death')+key;
      if(seenLosses.has(ref)&&!/另一个|另一名|不同的/.test(e.quote))return false;
      seenLosses.add(ref);
    }
    return true;
  });
  for(const value of raw.totals.slice(0,32)){
    if(!Array.isArray(value))continue;
    const [ref,k,n]=value,id=asId(ref),l=byId.get(id),s=l?.text||'';
    if(!l||!['exit','dead','squad','self'].includes(k)||!assertCount(n,/exit|dead/.test(k)?3:21)||!digits(s).includes(n)&&!(n===3&&/全队|全出|全灭|团灭|全撤/.test(s))||/也许|好像|大概|应该|可能|该是/.test(s)){rejects.push(['total',value]);continue}
    if(k==='self'&&(l.who!=='主'||!/我|本人|个人/.test(s))||k==='squad'&&!/我们|我方|咱|小队|全队|队伍|合计|总共|一共|队里/.test(s))continue;
    if(k==='exit'?!exit.test(s):k==='dead'?!death.test(s):!/击败|杀|人头|个头|淘汰/.test(s))continue;
    if((totals.get(k)?.idx??-1)<l.idx)totals.set(k,{id,k,n,idx:l.idx,quote:s});
  }
  const sum=(keys,after=-1,until=Infinity)=>events.filter(e=>keys.includes(e.k)&&e.idx>after&&e.idx<=until).reduce((a,e)=>a+e.n,0);
  const tally=(k,keys)=>{const a=totals.get(k);return a?a.n+sum(keys,a.idx):sum(keys)};
  for(const [id,l] of byId){
    const s=l.text;
    if(l.who!=='主'||/好像|不对|没跳|我方|估计|应该|可能|上一局|上把|咱们|我们|队友|你有/.test(s))continue;
    const hit=s.match(/(?:我(?:这儿|这边|个人|战绩|这里|现在)?(?:已经|一共|累计|总共|加了|有了|是|跳了)?|我第)([零一二三四五六七八九十两俩0-9]+)(?:个)?(?:杀|击杀|人头)/);
    if(!hit||l.idx<=(totals.get('self')?.idx??-1))continue;
    const n=digits(hit[1])[0];if(n<=21)totals.set('self',{id,k:'self',n,idx:l.idx,quote:s});
  }
  let personal=tally('self','Ss'),mate=sum('Mm');
  let own=Math.max(personal,tally('squad','SMKsmk'));
  if(board&&board.id>=Math.max(-1,...events.filter(e=>'SMKsmk'.includes(e.k)).map(e=>e.idx))){
    if(board.personal!=null)personal=board.personal;
    if(board.squad>=personal)own=board.squad;
  }
  if(personal+mate>own)warnings.push('credit_conflict');
  if(explicit&&explicit.team==null&&priorTeam&&priorTeam.idx<explicit.idx)warnings.push('separate_team_snapshot');
  for(const [id,l] of byId){
    if(l.who!=='主'||/猜|好像|上把|上局|没确认|似乎|可能/.test(l.text))continue;
    const shared=l.text.match(/我(?:跟|和|与).{1,6}各(?:加|拿|有|得|记)([一二两三四五六七八九十0-9]+)(?:杀|个|人头)/);
    if(shared&&l.idx>0&&/击败|淘汰|补完|击杀|灭队/.test(lines[l.idx-1][3])&&l.idx>=(totals.get('self')?.idx??-1)){
      personal=digits(shared[1])[0]+sum('Ss',l.idx);
    }
    const direct=l.text.match(/(?:战绩|结算|击杀数).{0,12}我([零一二三四五六七八九十0-9]+)(?:个|杀|人头)/);
    if(direct&&l.idx>=(totals.get('self')?.idx??-1))personal=digits(direct[1])[0]+sum('Ss',l.idx);
    if(/我跟.{1,6}一人一个/.test(l.text)&&/助攻|没记杀|击杀|结算|战绩/.test(l.text))personal=1+sum('Ss',l.idx);
  }
  own=Math.max(personal,own);
  let deaths=tally('dead','D'),exits=tally('exit','X');
  const goneLine=byId.get(asId(Array.isArray(raw.gone)?raw.gone[0]:raw.gone));
  const explicitGone=goneLine&&!/没撤|撤离失败|没走|上把|上一局|未撤|还没|准备|打算|如果|是不是/.test(goneLine.text)&&/全队|团灭|全灭|都出|全出|都撤|全撤|全没|全死|全走|都走|全员|整队|全淘汰|三人|三个|仨/.test(goneLine.text)&&/结算|出局|撤|淘汰|没了|死|全出|都出|团灭|全灭|走了/.test(goneLine.text);
  if(deaths+exits>3){warnings.push('own_overlap');if(totals.has('exit'))deaths=Math.max(0,3-exits);else exits=Math.max(0,3-deaths)}
  if(explicitGone&&deaths+exits<3){

    if(/全撤|都撤|都出|撤了|全出|撤离成功|撤离完成|全走/.test(goneLine.text)&&!/(?:失败|没撤)/.test(goneLine.text))exits=Math.max(exits,3-deaths);
    else if(/团灭|全死|全没|全队淘汰|都死|全灭/.test(goneLine.text))deaths=Math.max(deaths,3-exits);
  }
  if(explicitGone&&deaths+exits<3&&deaths===0&&exits>0&&events.some(e=>e.k==='X'&&e.id===goneLine.id)&&/撤出|出来|成功撤|读完/.test(goneLine.text))exits=3;
  if(explicitGone&&deaths+exits<3&&deaths>0&&exits===0&&/死|没了|白给|寄了|淘汰/.test(goneLine.text))deaths=3;
  const departed=Math.min(3,explicitGone?3:deaths+exits);
  const idx=anchor?.idx??-1;
  const before=(explicitGone&&goneLine.idx<=idx)?departed:Math.min(departed,['exit','dead'].reduce((n,k)=>{const a=totals.get(k),keys=k==='exit'?'X':'D';return n+(a&&a.idx<=idx?a.n+sum(keys,a.idx,idx):sum(keys,-1,idx));},0));
  const selfLoss=departed-before;
  const lossFloor=anchor?0:Math.max(0,own-sum('SMKsmk'));
  const boxes=loot.boxes;
  const deathsSeen=sum('SMKOD')+lossFloor;
  const uniqueAdditional=loot.history.filter(h=>h.distinctFromKills&&h.after>h.prior).reduce((n,h)=>n+h.after-h.prior,0);
  const confirmedDead=Math.max(boxes,deathsSeen+Math.min(boxes,uniqueAdditional));
  const hasOpening=anchor&&(/开局|开场|场次条|落地|出生|刷在/.test(byId.get(anchor.id).text));
  const afterBox=loot.history.filter(h=>h.idx>idx&&(h.newDeath||hasOpening||!anchor)&&h.mode!=='repeat');
  const compatible=Math.max(0,confirmedDead-deathsSeen);
  const boxLoss=!anchor||hasOpening?compatible:Math.min(compatible,afterBox.reduce((n,h)=>n+Math.max(0,h.after-h.prior),0));
  const baseLoss=sum('SMKOE',idx)+selfLoss+lossFloor;
  const losses=baseLoss+boxLoss;
  loot.confirmedDead=confirmedDead;
  loot.additionalCharged=boxLoss;
  if(compatible>boxLoss)warnings.push('boxes_may_predate_snapshot');
  if(boxes&&deathsSeen&&!uniqueAdditional)warnings.push('kills_and_boxes_may_overlap');
  const gun=loot.guns;
  if(gun){
    gun.additionalEstimate=!gun.owners?null:gun.sameBoxes?[0,0]:[Math.max(0,gun.scenario[0]-confirmedDead),Math.max(0,gun.scenario[1]-confirmedDead)];
    if(!gun.owners)warnings.push('guns_unverified_origin');
  }
  const teamAnchor=anchor?.team!=null?anchor:priorTeam;
  const teamIdx=teamAnchor?.idx??-1;
  const enemyWipes=sum('W',teamIdx);
  const teamLoss=enemyWipes+Number(departed===3&&(!teamAnchor||!(explicitGone&&goneLine.idx<=teamIdx)&&sum('XD',-1,teamIdx)<3));
  const squadLeft=3-departed;
  const floor=0,upper=Math.min((anchor?.p??21)-losses,21-boxes-sum('E')-exits);
  let upperT=Math.min(upper,(teamAnchor?.team??7)-teamLoss);
  if(anchor&&upper>=floor&&upper>upperT*3){warnings.push('team_conflict');upperT=Math.min(upper,7)}
  let people=null,teams=null;
  if(upper>=floor&&upperT>=0&&upper<=3*upperT){
    people=[Math.max(floor,Math.min(upper,(anchor?.min??anchor?.p??16)-losses)),upper];
    const minTeams=Math.ceil(people[0]/3);
    const teamUnclear=!teamAnchor||warnings.includes('team_conflict')||sum('SMKOE',teamIdx)>0||boxLoss>0;
    teams=[teamUnclear?minTeams:Math.max(minTeams,teamAnchor?.team!=null?upperT:Math.min(upperT,Math.max(0,5-teamLoss))),upperT];
    if(teams[0]>teams[1]){teams=null;warnings.push('team_conflict')}
  }else warnings.push('population_conflict');
  const uncertain=Array.isArray(raw.uncertain)?raw.uncertain.map(v=>asId(Array.isArray(v)?v[0]:v)).filter(id=>byId.has(id)):[];
  if(!anchor)warnings.push('opening_reference_only');
  warnings.push('unreported_departures_not_included');
  if(people&&gun?.owners&&(!anchor||hasOpening)&&!gun.sameBoxes){
    gun.remainingScenario=[Math.max(floor,people[0]-gun.additionalEstimate[1]),Math.max(floor,people[1]-gun.additionalEstimate[0])];
  }
  const label=people?(anchor?(hasOpening?'按开局与已报事件':'按最近全场报数与后续事件')+'最多 '+people[1]+' 人':'开局参考推算 '+people.join('–')+' 人')+'，未计未报交战与撤离':'证据冲突，人数待确认';
  return {people,teams,label,loot,board,own,personal,mate,unknownCredit:Math.max(0,own-personal-mate),deaths,exits,departed,squadLeft,enemyExit:sum('E'),losses,teamLoss,anchor,accepted:events,totals:[...totals.values()],uncertain,rejects,warnings};
}

// The host should display local evidence before any network request completes.
function brief(result){
  const {people,teams,loot,personal,own}=result,gun=loot.guns;
  const fmt=p=>!p?'待核对':p[0]===p[1]?String(p[0]):p.join('–');
  const evidence=loot.boxes?'已确认 '+loot.boxes+' 个玩家死亡盒，至少 '+loot.boxes+' 人死亡':'尚无确认的玩家死亡盒';
  const rifle=!gun?'':gun.sameBoxes?gun.count+' 把枪与盒子同批，不另扣人':gun.owners?gun.count+' 把主武器，按每人 1–2 把推算关联 '+fmt(gun.owners)+' 人，未单独扣减':gun.count+' 把枪，来源待确认，不另扣人';
  return {evidence,rifle,remaining:people?result.label:'人数证据冲突，待核对',teams:'按已报事件 '+fmt(teams)+' 队',credit:'已记小队 '+own+' 杀，其中本人 '+personal+' 杀',exit:'已记我方 '+result.exits+' 人撤离，其他队 '+result.enemyExit+' 人撤离',possibleExtra:gun?.remainingScenario?'仅按枪位假设，场内可能剩 '+fmt(gun.remainingScenario)+' 人':null};
}
// Only a bounded, numeric view crosses the HTTP boundary. Never return quotes,
 // model output, map actions or the transcript as part of the review.
function summary(r){
  const {people,teams,own,personal,exits,enemyExit,losses,anchor,loot}=r;
  return {people,teams,own,personal,exits,enemyExit,losses,anchor,boxes:loot.boxes,dead:loot.confirmedDead,departed:r.departed,
    wipes:r.accepted.filter(e=>e.k==='W').length,
    uncertain:r.rejects.length>0||r.uncertain.length>0||r.warnings.includes('exit_overlaps_death'),
    remaining:brief(r).remaining};
}
function immediate(lines){
  const events=[];
  for(const [id,,who,raw] of lines){
    const s=raw.replace(/[。！!\s]/g,'');
    const ownExit=s.match(/^(?:我们|我方|本队)([一二两三123])个?人(?:已|已经)?(?:顺利)?(?:撤离成功|成功撤离|成功撤出)了?$/);
    if(ownExit&&!events.some(e=>e[1]==='X'))events.push([id,'X',digits(ownExit[1])[0],'我方撤离']);
    const kill=s.match(/^(我|我们|我方|又)(?:又|刚刚|刚)?(?:击杀|打死|补死|淘汰)了?([一二两三四五六七八九十0-9]+)(?:个|名)?(?:人|敌人|玩家)?$/);
    if(kill&&(kill[1]!=='又'||who==='主')&&!events.some(e=>e[3]===s))events.push([id,who==='主'&&kill[1]==='我'?'S':'K',digits(kill[2])[0],s]);
    if(/^(?:我们队?|我方|咱们队?)(?:三个人|三人|仨|全队)(?:都|全部)?(?:成功撤了|撤离成功了?|撤出去了)$/.test(s)&&!events.some(e=>e[1]==='X'))events.push([id,'X',3,'我方三人']);
  }
  return reconcile(lines,{events,totals:[]});
}
return {transcript,reconcile,brief,summary,immediate};
})();
if(typeof module!=='undefined')module.exports=populationLedger;

;
'use strict';
// Independent read model. Never write inferred losses back to the match journal.
const confirmedRules=(()=>{
 const modes={normal:'普通',普通:'普通',常规:'普通',confidential:'机密',机密:'机密',top_secret:'绝密',绝密:'绝密'};
 function lock(mapId,matchId,config={}){
   const difficulty=modes[config.difficulty]||config.difficulty||null;
   const special=mapId==='az3'&&(difficulty==='绝密'||config.variant==='超临界');
   const reference=(!special||config.openingVariant==="超临界"&&config.variant==="超临界"&&config.openingSource)&&Array.isArray(config.openingRange)&&config.openingRange.length===2&&
     config.openingRange.every(x=>Number.isInteger(x)&&x>0&&x<=99)&&config.openingRange[0]<=config.openingRange[1]?config.openingRange.slice():null;
   const historical=mapId==='space-base'&&['机密','绝密'].includes(difficulty)?
     {capacity:difficulty==='机密'?3:1,unit:'people',verified:false,source:'航天试车场 2025-11 攻略'}:null;
   return Object.freeze({matchId,mapId,difficulty,variant:config.variant||null,rulesVersion:config.rulesVersion||1,reference,openingTeams:special&&reference&&config.openingTeams===8?8:null,openingSource:config.openingSource,openingDate:config.openingDate,openingConfidence:config.openingConfidence,dropBag:Object.freeze({...(special?{}:config.dropBag||historical||{})})});
 }
 const digits='零一二三四五六七八九';
 function number(s){
   if(!s)return null;
   s=s.replaceAll('两','二').replaceAll('俩','二').replaceAll('仨','三');
   if(/^\d+$/.test(s))return Number(s);
   if(s.includes('十')){const [a,b]=s.split('十');return (a?digits.indexOf(a):1)*10+(b?digits.indexOf(b):0)}
   return digits.indexOf(s);
 }
 const n='([零一二两三四五六七八九十俩仨0-9]+)';
 const count=s=>number(s.match(new RegExp(n))?.[1]);
 const maybe=/差不多|没看清|不确定|大概|好像|应该|可能|猜|估计|约莫|大约|似乎|听说|是不是|有没有|说不准|[？?]|[吗么吧]$/;
 const denial=/未成功|没有撤|没撤|未离场|没离场|没有离场|尚未|失败|没走|没离开|还没|未撤|没补|没死|没看到|没发现|未看到|没有看|还在读|准备|打算|计划|正在|如果|假如|要是|倒计时|名额|还在等|去撤|往.*撤离点|想撤|没开|别算|不要算|并未/;
 const npc=/小兵|人机|机哥|士兵|机器人|机器狗|首领|boss|物资|医疗箱|弹药|装备箱|礼盒|盲盒|快递/i;
 const player=/干员|真人|玩家/;
 const fix=/说错|纠正|更正|不对|看错|数错|改成|改为|其实|实际(?:只|是)|报错/;
 const more=/又|另[一外]|额外|新增|新一批|第二批|第三批|再有/;
 const same=/同样的?(?:人?数|数量)|一样多|相同的?人数|同样多/;
 const globalCount=new RegExp('^(?:现在|目前|这局|本局|确认|系统显示|开局|开场)*(?:全场|全图|场上|场内|全局|总共)?(?:现在|当前|人数|还有|还剩下?|剩余|剩下?|一共|有|是|为|仅剩|只剩|共|存活)*'+n+'(?:个?人|名干员|名玩家|个)?$');
 const points=/中控桥|中控|宿舍|黑室|蓝室|西大|总裁|工业区|发射区|浮力室|打印室|中路角|东吊|试车场|行政楼|水泥厂|酒店/;
 const trusted=row=>row.source==='typed'||row.speaker==='self'&&row.source==='microphone';
 const last=(a,fn=()=>true)=>a.findLast(x=>!x.void&&fn(x));
 function project(v,r,intel,cfg){
   const deaths=[],events=[],warnings=new Set(),exits=[],kills=[],boxes=[],snapshots=[],actions=[];
   
   let roster=null,ownCountAt=-1,opening=cfg.reference,correct=false,deadTotal=null,exitTotal=null;
   const rows=[...r.rows].sort((a,b)=>a.t-b.t||a.index-b.index);
   // Only explicit type changes can be undone. Preserve the previous split of a mixed batch.
   const classifications=[];
   function beforeType(box){
     classifications.push({box,players:box.players,npcs:box.npcs,status:box.status});
   }
   let serial=0;
   for(const row of rows){
     if(row.matchId&&row.matchId!==cfg.matchId||row.mapId&&row.mapId!==cfg.mapId)continue;
     const who=trusted(row);let fragment='',route='';
     const raw=row.raw.replace(/[ \t]+/g,'').replace(/^本人[:：]/,'');
     if(/^(?:上把|上局|上一[把局]|昨天|下局|如果|假如|假设)/.test(raw))continue;
     const add=(kind,value,status='confirmed',extra={})=>{
       const ev={id:row.index,order:++serial,at:row.t,source:row.source,speaker:row.speaker,raw:row.raw,fragment,kind,value,status,...extra};
       events.push(ev);return ev;
     };
     const chunks=raw.match(/[^，,。；;！？!?\n]+[？?]?/g)||[];
     correct=false;
     for(let part of chunks){
       fragment=part;
       if(/训练|物资|补给箱|弹药箱|装备箱|不是.*盒|并非.*盒|不算.*盒/.test(part))continue;
       part=part.replace(/^(?:这一把|这把|本局|后来|随后|接着|然后)/,'').replace(/GTI(?=(?:的)?盒)/ig,'干员');
       if(/^(?:我)?(?:撤回|撤销|取消)(?:上一条|上条|刚才的?)?(?:死[亡了]?|报死)(?:记录|报点)?$/.test(part)&&who){
         const p=deaths.at(-1);if(p&&!p.void){p.void=true;add('death_cancel',0,'confirmed',{ref:p.id})}continue
       }
       if(/丢包车?(?:开了|打开|启动)/.test(part))route='丢包';
       if(fix.test(part)){correct=true;part=part.replace(/^(?:我)?(?:说错了?|纠正|更正|不对|报错了?|刚才说错了?)[：:]?/,'')}
       if(!part||/^上[一]?[把局]/.test(part))continue;
       if(maybe.test(part)){
         if(/人|剩|全场|还有|盒|撤|走|队|杀/.test(part)){add('estimate',count(part),'uncertain');}
         continue;
       }
       const wasFix=correct;correct=fix.test(part)&&!/撤|走|盒|补死|击杀|打死|淘汰|补掉/.test(part);
       const rosterM=part.match(/^(?:我们(?:队)?|我方|我队|本队)(?:还有|还剩|有|剩|一共)?([零一二两三0-3])个?人(?:在场)?$/);
       if(rosterM&&who){roster=number(rosterM[1]);ownCountAt=++serial;continue}
       // The spoken total and squad count share the same capture time and scope.
       const combined=part.match(/^(.+人)(?:共|还有|合计)?([零一二两三四五六七八九十0-9]+)(?:个|支)?队$/);
       if(combined&&globalCount.test(combined[1])&&/全场|全图|场上|场内|全局|剩|还有/.test(combined[1]))part=combined[1];
       const m=part.match(globalCount);
       if(m&&/全场|全图|场上|场内|开局|开场|全局|剩|还有/.test(part)&&(who||/全场|全图|场上|场内/.test(part))){
         const qty=number(m[1]);if(qty<0||qty>99||qty===0&&/开局|开场/.test(part))continue;
         if(/开局|开场/.test(part)){opening=[qty,qty];add('opening',qty)}
         else snapshots.push(add('anchor',qty,'confirmed',{teamCount:combined?number(combined[2]):null}));
         continue;
       }
       const total=part.match(new RegExp('^(?:现在|目前)?(?:全场|全图)(?:累计|已)?(死亡|撤离|阵亡)(?:了|人数|为|是)*'+n+'人$'));
       if(total){const a=add('total',number(total[2]));if(total[1]==='撤离')exitTotal=a;else deadTotal=a;continue}
       if(/^(?:一个都没走成功|一个都没撤|没一个撤|没人撤出|撤离失败了)$/.test(part)&&wasFix&&last(exits)&&!exits.at(-1).void){
         last(exits).void=true;add('withdraw',0);continue
       }
       // A withdrawal is a correction to a single earlier report, never an additional exit.
       if(who&&/^(?:撤回|撤销|取消)(?:上条|上一条|刚才|刚刚)?的?(?:那条|那次|那批)?(?:丢包|拉闸|直升机|飞升)?撤离(?:记录|报点|消息)?$/.test(part)){
         const site=part.match(/丢包|拉闸|直升机|飞升/)?.[0];
         const previous=exits.findLast(x=>!site||x.target===site);
         if(previous&&!previous.void){previous.void=true;add('withdraw',0,'confirmed',{ref:previous.id})}
         else if(previous)add('repeat',0,'confirmed',{ref:previous.id});
         else add('unresolved_batch',null,'uncertain');
         continue;
       }
       if((wasFix||/刚才说错|第二批/.test(raw))&&/没走成|没撤成|没能撤离/.test(part)){
         const both=who&&/我们俩|我们两个|我和队友/.test(part);
         const targets=both?exits.filter(x=>!x.void&&x.side==='own'):[exits.at(-1)];
         for(const x of targets)if(x&&!x.void&&(!/第二批/.test(part)||exits.length>=2)&&(!/^我没/.test(part)||x.side==='own')){
           x.void=true;add('withdraw',0,'confirmed',{ref:x.id});
         }continue
       }
       if(/说.*(?:撤了|走了)/.test(part)&&fix.test(raw))continue;
       if(wasFix&&/没补死|没击杀/.test(part)&&last(kills)){
         last(kills).void=true;add('death_cancel',0);continue
       }
       if(denial.test(part))continue;
       // Casualty reports never grant personal credit or classify nearby boxes.
       const unit='([一二两三123])';
       const prevTeam=deaths.findLast(x=>x.squads&&!x.void);
       const relatedBoxes=last(boxes);
       if(who&&prevTeam&&relatedBoxes&&/^(?:这|那)(?:批|些|[一二两三四五六七八九\d]+个)?(?:干员)?盒子?就是(?:刚才|之前)?(?:灭的|打死的)?那?(?:两|二|2)(?:支)?队的?$/.test(part)){
         if(prevTeam.squads!==2||prevTeam.value!==relatedBoxes.value||relatedBoxes.npcs){
           add('team_unclear',0,'uncertain');continue
         }
         prevTeam.overlap=relatedBoxes.id;
         add('team_overlap',0,'confirmed',{ref:prevTeam.id,box:relatedBoxes.id});continue
       }
       const teamCue=/(?:灭了?|清掉|打掉|打死了?的?|消灭了?|团灭了?)/;
       const memberOnly=/(?:名|个人|人|个敌人|个干员)(?:都|各|分别|是|属|来)|来自|分别是|各自|各属于|队里的|队中的|各死|每队只/.test(part);
       const batch=part.match(new RegExp('^(?:我方|我们|队友|我)?(?:刚才|刚刚|刚|另外|又|再|额外|新)?(?:灭掉|打掉|打死|全灭|团灭|消灭|灭|清掉)(?:了|的|的是)?'+unit+'(?:支|个)?(?:队|支队伍|个队伍)?(?:都|每队|各)?(?:是|为)?'+unit+'人(?:的)?队$'));
       const followTeam=part.match(new RegExp('^(?:之前|刚才)?(?:那|这)?(?:两|二|2)?(?:支|个)?(?:队|队伍)?(?:都|每队|各)(?:是|有|为)?'+unit+'人队?$'));
       const unspecified=part.match(new RegExp('^(?:我们|我|队友)?(?:刚|又|另外)?(?:全灭|团灭|灭掉|打掉|消灭|灭)了?'+unit+'(?:支|个)?队(?:伍)?$'));
       if(who&&/^(?:撤回|取消|撤销)(?:刚才的?|上条|上一条)?(?:灭队|两队|队伍死亡)(?:报点|记录)?$/.test(part)){
         const p=deaths.findLast(x=>x.squads);
         if(p&&!p.void){p.void=true;add('death_cancel',0,'confirmed',{ref:p.id})}else add('repeat',0);
         continue
       }
       if(!memberOnly&&(batch||unspecified||followTeam&&prevTeam&&row.t-prevTeam.at<=45)){
         const groups=number(batch?.[1]||unspecified?.[1])||prevTeam?.squads;
         const per=number(batch?.[2]||followTeam?.[1])||0;
         const newReport=more.test(part)&&!wasFix;
         const prior=!newReport&&prevTeam&&(prevTeam.squads===groups||wasFix)?prevTeam:null;
         if(!who||!groups||/听说|他说|他们说|上把|上一局|如果|可能|不确定|没灭|还没/.test(raw)){
           add('team_unclear',0,'uncertain');continue
         }
         if(prior&&(!per||prior.per===per)){add('repeat',0,'confirmed',{ref:prior.id});continue}
         if(prior&&prior.per&&!wasFix){add('team_unclear',0,'uncertain',{ref:prior.id});continue}
         const linked=/上面那|包括在|同一批|同一拨|就是那/.test(raw);
         const qty=groups*per;
         const pair=last(kills,x=>x.value===groups&&row.t-x.at<=45&&/打死|击杀|淘汰/.test(x.raw)&&!newReport&&/^(?:打死|灭)的/.test(part));
         if(pair&&!prior&&/个人|名|敌人/.test(pair.raw)){
           add('team_unclear',0,'uncertain',{ref:pair.id});continue
         }
         const p=add('death_report',qty,per?'confirmed':'unknown',{squads:groups,per,included:pair?.value||0,extra:prior?prior.extra:!linked,ref:prior?.id});
         if(prior){prior.void=true;p.order=prior.order}
         deaths.push(p);continue
       }
       if(who&&prevTeam&&wasFix&&/^(?:这|那)?两队(?:没灭|并没灭|还活着|没死)$/.test(part)){
         prevTeam.void=true;add('death_cancel',0,'confirmed',{ref:prevTeam.id});continue
       }
       if(teamCue.test(part)&&/人队|支队|个队/.test(part)&&!memberOnly){
         add('team_unclear',0,'uncertain');continue
       }
       const dm=part.match(new RegExp('^(?:这次|刚刚|刚才|刚|现在|全场|总共|一共|目前|又|再|新增|额外)*(?:死亡|死|阵亡)了?'+n+'(?:个|个人|人|名干员|名玩家)?$'));
       if(dm){
         const q=number(dm[1]),p=last(deaths);if(q<0||q>99)continue;
         if(wasFix&&p)p.void=true;
         const ev=add('death_report',q,'confirmed',{extra:more.test(part)||!!(wasFix&&p?.extra)});
         if(wasFix&&p)ev.order=p.order;
         deaths.push(ev);continue
       }
       if(wasFix&&/^(?:其实)?(?:是|只有|只看到)[一二两三四五六七八九十\d]+个$/.test(part)){
         const latest=last(events,x=>x.kind==='box'||x.kind==='exit');
         if(latest?.kind==='box')part=count(part)+'个盒子'
       }
       if(who&&/^(?:我)?(?:撤回|撤销|取消)(?:刚才的?|上一次|上一条|上条)?(?:盒子?|盒型)(?:的)?(?:类型确认|分类|确认)$/.test(part)){
         const prev=classifications.at(-1);
         if(prev&&!prev.undone&&!prev.box.void){
           const {box,players,npcs,status}=prev;
           Object.assign(box,{players,npcs,status});
           prev.undone=true;add('classification_cancel',0,'confirmed',{ref:box.id});
         }else add('repeat',0);
         continue;
       }
       const short=part.match(/^(?:(?:中控桥|中控|宿舍|黑室|蓝室|西大|总裁|工业区|发射区|浮力室|打印室|中路角|东吊|试车场|行政楼|水泥厂|酒店))?(?:这批|那批|这些|刚才的|刚刚的)?(?:确认|全部|全|都)?(?:是|全是|都是)?(干员|玩家|真人|人机|小兵|机哥)的?盒子?$/);
       if(short){
         const loc=part.match(points)?.[0],eligible=boxes.filter(x=>!x.void&&(!loc||x.location===loc));
         const pool=eligible.filter(x=>x.status==='unknown');
         const p=pool.length===1?pool[0]:!pool.length&&wasFix?eligible.at(-1):null;
         if(!p){
           if(!pool.length&&eligible.length&&((player.test(part)?eligible.at(-1).players:eligible.at(-1).npcs)===eligible.at(-1).value))add('repeat',0);
           else {add('box_ambiguous',0,'uncertain');warnings.add('请指出哪一批盒子')}
           continue
         }
         beforeType(p);
         if(player.test(part)){if(wasFix)p.npcs=0;p.players=p.value-p.npcs}
         else {if(wasFix)p.players=0;p.npcs=p.value-p.players}
         p.status='confirmed';add('classification',p.players,'confirmed',{ref:p.id});continue
       }
       const priorBox=last(boxes);
       const type=npc.test(part)?'npc':player.test(part)?'player':null;
       const follow=priorBox&&(/^(?:其中|有|这批|那批|这几|那几|这[零一二两三四五六七八九十\d]+个|那[零一二两三四五六七八九十\d]+个|剩下|其余|全是|都是|全部|是人机|是小兵|是干员|是玩家|全都|确认是)/.test(part)||wasFix)&&
         (type||/(?:其中.*(?:他的|我补|我杀|队友补)|盒子是刚才我补死的)/.test(part))&&!more.test(part)&&!/撤|走了/.test(part);
       if(follow){
         const k=last(kills),linked=k&&/(?:其中.*(?:他的|我补|我杀|队友补)|盒子是刚才我补死的)/.test(part);
         if(/其中|^有/.test(part)&&!linked&&type&&(count(part)??0)>priorBox.value){warnings.add('盒型数量冲突，待核');continue}
         beforeType(priorBox);
         if(linked||/剩下|其余/.test(part)&&type==='player')priorBox.players=priorBox.value-priorBox.npcs;
         else if(/剩下|其余/.test(part)&&type==='npc')priorBox.npcs=priorBox.value-priorBox.players;
         else if(type){
           const qty=/其中|^有/.test(part)?count(part)??priorBox.value:priorBox.value;
           if(type==='npc'){priorBox.npcs=qty;priorBox.players=Math.min(priorBox.players,priorBox.value-qty)}
           else {priorBox.players=qty;priorBox.npcs=Math.min(priorBox.npcs,priorBox.value-qty)}
         }
         priorBox.status=priorBox.players+priorBox.npcs===priorBox.value?'confirmed':'unknown';
         add('classification',priorBox.players,priorBox.status,{ref:priorBox.id});continue
       }
       const box=part.match(new RegExp(n+'(?:个|只|具)?(?:不同的?|独立的?|新鲜的?|新的?|额外的?)?(?:玩家|干员|死亡|真人|敌人|小兵|人机|士兵|机哥|尸体|物资|的|敌方|对面|阵亡|旧|新|人头|个)*盒(?:子)?|盒子?(?:一共|共计|总共|有|是|为|数了)*'+n+'个?$'));
       if(box&&!/每盒|盒饭|盒装|盒弹|枪|药品/.test(part)){
         const qty=number(box[1]||box[2]);if(qty<0||qty>99)continue;
         const location=part.match(points)?.[0]||'';
         const p=last(boxes,x=>!location||!x.location||location===x.location);
         const distinct=/另外|独立|不含|不包括/.test(part)&&!/(?:其中|包含).*(?:他的|我补|我杀|队友补)/.test(raw);
         if(p&&!more.test(part)){
           if(p.value===qty&&!wasFix&&(!type||(type==='npc'?p.npcs:p.players)===qty)){add('repeat',0,'confirmed',{ref:p.id});continue}
           if(wasFix||/一共|总共|累计/.test(part)||p.value<=qty&&(!p.players||type==='player'))p.void=true;
           else {add('box_ambiguous',qty,'uncertain');warnings.add('盒子是否新增待核');continue}
         }
         const ev=add('box',qty,type?'confirmed':'unknown',{players:type==='player'?qty:0,npcs:type==='npc'?qty:0,location,distinct});
         if(p?.void)ev.order=p.order;
         boxes.push(ev);continue;
       }
       const squadAll=who&&/^我们[三3]个全出/.test(part);
       const isExit=squadAll||/已(?:经)?离场|离场了|离场成功|成功离开战场|有[一二两三四五六七八九十0-9]+人撤离$|撤了|撤走|走了|撤离(?:成功|了|完成)|撤出|已撤|成功撤|撤掉|已离场|安全撤|走掉|撤成|撤完|成功离场|出去了/.test(part)&&!/走了.*(?:米|步)|走了过来|撤离点|经过|走向/.test(part);
       const teamFix=!/盒|击杀|补死/.test(part)&&(wasFix||who&&fix.test(raw)&&/我还在/.test(raw)||/刚才那队|那队是|那队只有/.test(part))&&/那队|这队|他们|只有|其实|^(?:是|就)?[一二两三123]/.test(part)&&last(exits);
       if((isExit&&(squadAll||same.test(part)||more.test(part)&&!!last(exits)&&/走了/.test(part)||/丢包|拉闸|直升机|飞升|撤|离场|对面|敌|他们|那队/.test(part)))||teamFix){
         const target=part.match(/丢包|拉闸|飞升|直升机|火箭/)?.[0]||route;
         const prev=last(exits,e=>!target||target===e.target);
         const ours=who&&/^(?:我|我们|咱们|本队|队友|我方|[一二三123]号)/.test(part)&&!/对面|他们|敌/.test(part);
         const side=(teamFix||same.test(part)||!ours&&!/对面|敌|他们/.test(part)&&more.test(part))&&prev?prev.side:ours?'own':/对面|敌|他们/.test(part)?'enemy':'unknown';
         const squad=/(?:一[支个]?|整|全|那|这)队/.test(part);
         const cleaned=part.replace(/(?:[一二三123]号|一[支个]?队|第一批|第二批|第三批)/g,'');
         let qty=count(cleaned),assumed=false;
         if(ours&&/^我和.*队友/.test(part)&&qty!=null)qty++;
         if(same.test(part)){
           if(!prev||!more.test(part)||prev.status==='estimated'||!target&&new Set(exits.filter(x=>!x.void).map(x=>x.target)).size>1){add('unresolved_batch',null,'uncertain');continue}
           qty=prev.value;
         }
         if(qty===null&&squad){qty=3;assumed=true}
         if(qty===null&&/^(?:我(?!们|方)|队友|[一二三123]号)/.test(part))qty=1;
         if(!(qty>=1&&qty<=99))continue;
         const site=target||(teamFix||same.test(part)||more.test(part)&&!ours)&&prev?.target||'';
         const actor=ours?part.match(/队友|[一二三123]号|我们|我方|我/)?.[0]:'';
         const prior=last(exits,e=>e.target===site&&(e.side===side&&e.actor===actor||
           (side==='unknown'||e.side==='unknown')&&e.side!=='own'&&side!=='own'));
         
         if(squadAll){for(const x of exits)if(x.side==='own')x.void=true}
         else if((wasFix||teamFix||/累计|一共|总共/.test(part))&&prev){
           if(/累计|一共|总共/.test(part))for(const x of exits){if(x.target===site&&x.side===side)x.void=true}
           else prev.void=true;
         }else if(prior?.value===qty&&!more.test(part)){add('repeat',0,'confirmed',{ref:prior.id});continue}
         const ev=add('exit',qty,assumed?'estimated':'confirmed',{target:site,side,actor});
         if(prev?.void)ev.order=prev.order;
         exits.push(ev);continue;
       }
       const kill=part.match(new RegExp('(?:打死|补死|击杀)的'+n+'(?:名|个人|人|个敌人|个干员)'))||part.match(new RegExp('(?:补死|击杀|打死|淘汰|补掉)了?'+n))||
         (/(?:把(?:他|刚才那个人|那个|倒地的给?)|其中一个我|另一个被队友)(?:补死|击杀|补掉)了?$/.test(part)&&[part,'一']);
       if(kill&&!npc.test(part)&&!/我被|被补|没杀|没打死|没击杀|假报|不算|击杀数|战绩/.test(part)){
         const qty=number(kill[1]);const side=/队友|[一二三123]号/.test(part)?'mate':/对面|敌方|他们/.test(part)?'other':who&&/^我(?!们|方)/.test(part)?'self':'unknown';
         const p=last(kills,x=>x.side===side||wasFix&&side==='unknown');
         if(wasFix&&p)p.void=true;
         else if(p?.value===qty&&!more.test(part)){add('repeat',0,'confirmed',{ref:p.id});continue}
         kills.push(add('kill',qty,'confirmed',{side}));continue;
       }
       if(who&&/^(?:队友|我|[一二三123]号)(?:已经|被)?(?:阵亡|死了|成盒|被补了|复活)/.test(part)){
         const actor=part.match(/^队友|^[一二三123]号|^我/)[0];
         const prev=last(actions,a=>a.actor===actor),revive=part.includes('复活');
         if(revive?prev&&prev.kind==='allyDeath':!prev||prev.kind==='revive')actions.push(add(revive?'revive':'allyDeath',1,'confirmed',{actor}));
       }
     }
   }

   // For complex utterances retain verified events outside the local grammar.
   const validated=new Set();
   for(const e of intel.events||[]){
     if(e.status!=='confirmed'||e.operation==='repeat'||e.matchId&&e.matchId!==cfg.matchId||
        intel.matchId&&intel.matchId!==cfg.matchId||intel.mapId&&intel.mapId!==cfg.mapId)continue;
     const row=rows.find(x=>x.index===e.seq);
     if(!row||!e.sourceText||!row.raw.includes(e.sourceText)||e.inputId&&e.inputId!=='m-'+cfg.matchId+'-'+row.index)continue;
     const fragment=(row.raw.match(/[^，,。；;！？!?\n]+[？?]?/g)||[]).find(x=>x.includes(e.sourceText))||e.sourceText;
     if(maybe.test(fragment)||denial.test(fragment)||/上局|上把|上一局|上一把|假如|如果/.test(row.raw))continue;
     const isExit=['extract','team_extract'].includes(e.kind);
     if(/没走成|没补死|撤回|上一把/.test(row.raw)||!isExit&&e.kind!=='eliminated'||/小兵|人机|机哥/.test(e.sourceText)&&!isExit)continue;
     const kind=isExit?'exit':'kill',list=isExit?exits:kills;
     if(!isExit&&events.some(x=>x.id===e.seq&&(x.squads||x.kind==='team_unclear'||x.kind==='death_cancel')&&
       (fragment.includes(x.fragment)||e.sourceText.includes(x.fragment)||x.fragment.includes(e.sourceText))))continue;
     const claim=events.some(x=>x.id===e.seq&&(x.kind===kind||x.kind==='repeat'||x.kind==='withdraw'||x.kind==='total'||
       !isExit&&['allyDeath','box','classification','death_report','death_cancel'].includes(x.kind)||x.status==='uncertain')&&
       (fragment.includes(x.fragment)||x.fragment.includes(e.sourceText)||e.sourceText.includes(x.fragment)));
     const key=[e.seq,kind,fragment].join(':');
     if(claim||validated.has(key))continue;
     const team=e.kind==='team_extract'&&e.people==null&&e.teams===1;
     const q=team?3:e.people;if(!Number.isInteger(q)||q<1||q>99)continue;
     const prior=e.eventRef&&list.find(x=>x.externalId===e.eventRef||x.id===intel.events.find(y=>y.id===e.eventRef)?.seq);
     if(e.operation==='correct'){if(!prior)continue;prior.void=true}
     else if(prior||!more.test(fragment)&&list.some(x=>x.fragment===fragment&&x.value===q&&!x.void))continue;
     validated.add(key);
     const own=e.scope==='own'&&trusted(row)&&!/对面|敌方|他们/.test(fragment);
     const target=fragment.includes('丢包')?'丢包':e.place||'';
     const fact={id:e.seq,externalId:e.id,at:row.t,order:prior?.order??(events.find(x=>x.at>row.t)?.order??++serial)-0.1,kind,value:q,status:team?'estimated':'confirmed',raw:row.raw,fragment,source:row.source,speaker:row.speaker,side:own?'own':'unknown',target,via:'validated'};
     list.push(fact);events.push(fact)
   }
   const sum=(a,p=()=>true,k='value')=>a.reduce((n,x)=>n+(!x.void&&p(x)?x[k]:0),0);
   const boxCount=sum(boxes,()=>true,'players'),pendingBoxes=sum(boxes)-boxCount-sum(boxes,()=>true,'npcs');
   const exitAt=t=>exitTotal&&exitTotal.order<=t?exitTotal.value+sum(exits,x=>x.order>exitTotal.order&&x.order<=t):sum(exits,x=>x.order<=t);
   const deathAt=t=>{
     const base=events.findLast(x=>x.kind==='total'&&x.order<=t&&/^纠正全场累计死亡\d+人$/.test(x.raw));
     const at=x=>x.order<=t&&(!base||x.order>base.order),players=sum(boxes,at,'players'),unique=sum(boxes,x=>at(x)&&x.distinct,'players');
     const k=sum(kills,at)+sum(actions,x=>at(x)&&x.kind==='allyDeath');
     // A bare count is a floor on overlapping evidence. Only explicit extra losses add.
     let count=base?Math.max(players,base.value+k+unique):Math.max(players,k+unique);
     const reports=deaths.filter(x=>!x.void&&at(x)).sort((a,b)=>a.order-b.order);
     for(const x of reports){
       if(!x.squads){count=x.extra?count+x.value:Math.max(count,x.value);continue}
       if(!x.per)continue;
       // Count the pre-report evidence once, so boxes noticed later do not add this batch twice.
       const before=y=>y.order<x.order&&at(y)&&!(y.kind==='box'&&y.id===x.overlap);
       let base=Math.max(sum(boxes,before,'players'),sum(kills,before)+sum(actions,y=>before(y)&&y.kind==='allyDeath')+sum(boxes,y=>before(y)&&y.distinct,'players'));
       for(const y of reports)if(before(y))base=y.extra?base+y.value:Math.max(base,y.value);
       count=Math.max(count,(x.extra?Math.max(0,base-(x.included||0)):0)+x.value);
     }
     return deadTotal&&(!base||deadTotal.order>base.order)&&deadTotal.order<=t?Math.max(count,deadTotal.value):count;
   };
   const dead=deathAt(Infinity),e=exitAt(Infinity),estimatedExits=sum(exits,x=>x.status==='estimated'&&(!exitTotal||x.order>exitTotal.order));
   const spent=sum(exits,x=>x.target==='丢包');
   const cap=cfg.dropBag;
   const over=Number.isInteger(cap.capacity)&&spent>cap.capacity&&['人','people'].includes(cap.unit);
   if(over)warnings.add('丢包容量存疑，已报'+spent+'人，'+(cap.verified?'已核':'历史')+'名额'+cap.capacity+'人，保留原报待核');
   else if(spent&&(!cap.verified||!cap.unit))warnings.add('丢包容量待核，已报'+spent+'人');
   const ownLoss=sum(exits,x=>x.side==='own'&&x.order>ownCountAt)+sum(actions,x=>x.kind==='allyDeath'&&x.order>ownCountAt)-sum(actions,x=>x.kind==='revive'&&x.order>ownCountAt);
   const ownRange=roster===null?[Math.max(0,1-ownLoss),Math.max(0,3-ownLoss)]:[roster-ownLoss,roster-ownLoss];
   if(ownRange[0]<0||ownRange[1]>3){warnings.add('我方人数存疑');ownRange.splice(0,2,0,3)}
   let total=opening,anchor=null,offset=0;
   const net=t=>deathAt(t)+exitAt(t)-sum(actions,x=>x.kind==='revive'&&x.order<=t);
   for(const snap of snapshots){
     const expected=total?.map(v=>v-net(snap.order)+offset);
     if(expected&&(anchor||opening!==cfg.reference)&&(snap.value<expected[0]||snap.value>expected[1])){
       snap.status='disputed';snap.previous=expected;
       warnings.add('存疑，口述'+snap.value+'，账本'+fmt(expected));
     }
     total=[snap.value,snap.value];anchor=snap;offset=net(snap.order);
   }
   // Boxes first noticed after an in-round anchor are not proven new deaths.
   const lateEvidence=anchor?sum(boxes,x=>x.order>anchor.order&&!/刚死|刚变|新死|新鲜/.test(x.raw),'players'):0;
   const afterKills=anchor?sum(kills,x=>x.order>anchor.order)+sum(actions,x=>x.kind==='allyDeath'&&x.order>anchor.order):0;
   const oldBoxes=anchor?Math.min(lateEvidence,Math.max(0,dead-deathAt(anchor.order)-afterKills)):0;
   if(total)total=total.map(n=>n-net(Infinity)+offset+oldBoxes);
   if(total&&anchor&&total[1]>=0&&total[1]<ownRange[0]){
     warnings.add('全场与我方人数矛盾，待核');ownRange.splice(0,2,0,total[1]);
   }
   if(total&&(total[1]<ownRange[0]||total[1]<0)){warnings.add('全场与我方人数矛盾，待核');total=null}
   if(total){total[0]=Math.max(total[0],ownRange[0]);ownRange[1]=Math.min(ownRange[1],total[1])}
   // Eight teams include ours. Bind the friendly count to each endpoint before subtraction.
   const teamBound=total&&!anchor&&opening===cfg.reference&&cfg.openingTeams;
   if(teamBound){
     const left=net(Infinity)-ownLoss;
     total=ownRange.map((n,i)=>n+Math.max(0,(teamBound-1)*(i?3:1)-left));
   }
   const enemies=teamBound?total.map((n,i)=>n-ownRange[i]):total?[Math.max(0,total[0]-ownRange[1]),Math.max(0,total[1]-ownRange[0])]:null;
   const uncertain=events.filter(x=>x.status==='uncertain');
   const summary=[anchor?'口述全场 '+anchor.value+' 人':total?(opening===cfg.reference?'开局参考估算 ':'开局口述 ')+fmt(opening)+' 人':'开局参考待核',
     pendingBoxes?'盒型待确认 '+pendingBoxes+' 个':'',estimatedExits?'一队按 3 人估算，可补报两人队':'',uncertain.length?'不确定报数未入账':'',oldBoxes?'旧盒不重扣':'',...warnings].filter(Boolean).join(' · ');
   const checked=r.last?.version===r.version?r.last.value:null;
   const review=checked?{version:r.version,dead:checked.dead,exits:checked.exits+checked.enemyExit,people:checked.people,disagrees:
      checked.dead!==dead||checked.exits+checked.enemyExit!==e||!!total&&String(checked.people)!==String(total)}:null;
   const audit={opening,openingEstimated:opening===cfg.reference,openingSource:cfg.openingSource,openingConfidence:cfg.openingConfidence,openingDate:cfg.openingDate,review,matchId:cfg.matchId,mapId:cfg.mapId,difficulty:cfg.difficulty,variant:cfg.variant,rulesVersion:cfg.rulesVersion,version:r.version,events,warnings:[...warnings],summary,pendingBoxes,estimatedExits,confirmedExits:Math.max(0,e-estimatedExits),dropBag:{...cap,reported:spent,over},status:warnings.size?'disputed':estimatedExits?'estimated':!total||pendingBoxes||uncertain.length?'unknown':'confirmed'};
   const death=dead||deadTotal?dead:null,exit=e||exitTotal?e:null;
   const basis=[summary,opening===cfg.reference&&!anchor&&cfg.openingSource?[cfg.openingSource,cfg.openingDate,cfg.openingConfidence==='低'?'低置信度':''].filter(Boolean).join(' · '):'', '我方 '+fmt(ownRange)+' 人',total?'全场在场 '+fmt(total)+' 人':'',enemies?'敌方估算 '+fmt(enemies)+' 人':'',dead?'已计死亡 '+dead+' 人':'',e?'已计撤离 '+e+' 人':''].filter(Boolean).join(' · ');
   const pop={...v.population,mode:cfg.difficulty||'',audit,total,ownRange,own:ownRange[0]===ownRange[1]?ownRange[0]:null,enemies,dead:death,exits:exit,basis,reason:total?'':'缺少可靠全场人数',receipt:summary,estimated:!!estimatedExits||!anchor||!!warnings.size,anchor:anchor?{id:anchor.id,p:anchor.value}:null,batch:last(boxes)||null};
   v.population=pop;v.ledger={...v.ledger,dead:death,exits:exit,ownGone:ownRange[1]===0};v.boxes=boxCount||null;
   v.confirmedExtracted=[Math.max(0,e-estimatedExits),Math.max(0,e-estimatedExits)];
   v.reportedEliminated=[dead,dead];v.peopleRange=total;v.people=fmt(total);v.peopleReported=!!anchor&&net(Infinity)===offset&&!warnings.size;
   v.remainingAnchor=anchor?{seq:anchor.id,people:anchor.value}:null;v.tally=summary;v.basis=basis;
   const teams=anchor?.teamCount;
   if(teams!=null&&total&&teams<=total[0]&&teams*3>=total[1]&&net(Infinity)===offset){
     v.teamsReported=true;v.teamRange=[teams,teams];
   }else if(!total||!v.teamsReported||!v.teamRange||v.teamRange[1]>total[1]||v.teamRange[1]*3<total[0]){
     v.teamsReported=false;v.teamRange=null;
   }
   v.teams=fmt(v.teamRange);
   v.uncertain=[...(v.uncertain||[]),...uncertain];return v;
 }
 function fmt(pair){return !pair?'未知':pair[0]===pair[1]?String(pair[0]):pair.join('–')}
 return {lock,project}
})();
if(typeof module!=='undefined')module.exports=confirmedRules;

;
'use strict';
const roundTally=(()=>{
  const rules=typeof module==='undefined'?confirmedRules:require('./confirmed-rules.js');
  const model=typeof module==='undefined'?populationLedger:require('./population-ledger.js');
  const population=typeof module==='undefined'?battleIntel:require('./battle-intel.js');
  const fmt=r=>!r?'未知':r[0]===r[1]?String(r[0]):r.join('–');
  const ask=/(?:多少|几)(?:个|名|支|把|只|条|堆)?(?:玩家|敌人|队伍|人|队|盒|死亡盒|步枪|枪|杀|击杀)|(?:人数|队数|击杀|人头|剩余|还剩|盒子|步枪).{0,6}(?:多少|几个|几把)|(?:复核|清点|统计)(?:下|一下)?(?:人数|战况|战绩|击杀|盒子|步枪)/;
  function pure(text){
    return ask.test(text)&&text.split(/[，,。；;！？!?\n]/).map(s=>s.trim()).filter(Boolean).every(s=>
      /^(?:帮我|问一下|现在|那|我们|我方|我|全图|全场|场内|场上|一共|总共|目前|大概|可能|估计|这局|这把|还有|剩下|还剩|剩余|还|有|存活|活着|玩家|真人|敌人|人头|杀了|击杀了?|队伍|人数|队数|盒子|步枪|枪|是|数|算|能|的|了|呢|啊|到底|给我|查一下|复核|清点|统计|一下|下|战况|战绩|多少|几|个|名|支|把|只|条|堆|死亡盒|人|队|杀|盒|\s)+$/.test(s));
  }
  // Historical scenarios (see sources.md). No implicit difficulty outside Space Base.
  const scenarios={
    'space-base':{'':[16,21],机密:[16,19],绝密:[16,18]},
    'zero-dam':{机密:[15,15]},
    'longbow-valley':{机密:[21,30]},brakkesh:{绝密:[18,21]},
    'tide-prison':{绝密:[19,21]},az3:{普通:[20,24]}
  };
  const nOf=c=>Number(c) || ({零:0,一:1,二:2,两:2,俩:2,三:3,仨:3,四:4,五:5,六:6,七:7,八:8,九:9,十:10})[c]||0;
  const exact=x=>[x,x];
  function fact(text,mapId){
    const t=text.replace(/\s|[。！!]/g,'').replace(/^(?:一名|一个)队友/,'队友').replace(/^(?:我们|我方)有(?:一名|一个)队友/,'队友').replace(/^(队友|我|本人|[一二三123]号)(?:已经|已)?离开了?$/,'$1离场').replace(/^(?:这把|本局|这局|我们这局|我们这把)(?:是|打的是|打)?/,'');
    const named=t.match(/航天基地|航天|零号大坝|大坝|长弓溪谷|长弓|巴克什|潮汐监狱|监狱|(?:AZ3)?核电站|AZ3/i)?.[0];
    const alias={'space-base':/航天/,'zero-dam':/大坝/,'longbow-valley':/长弓/,'brakkesh':/巴克什/,'tide-prison':/监狱/,az3:/核电站|AZ3/i};
    if(named&&mapId&&!alias[mapId]?.test(named))return null;
    let m=(named?t.replace(named,''):t).match(/^(普通|机密|绝密)(?:模式|难度)?$/);
    if(m)return {mode:m[1]};
    m=t.match(/^(?:我|我们|本队|我方)?(?:是|打)?(单|双|三)(?:人)?排(?:不补位|不补人)?$/);
    if(m)return {size:({单:1,双:2,三:3})[m[1]]};
    m=t.match(/^(?:我方|我们(?:队)?|本队|我队|咱们|己方)(?:还剩|只剩|还有|剩下|现在|目前|一共|共|有|是|存活|在场|为|剩)*([0-9零一二三两俩仨四])个?人(?:都在场|在场|存活|还活着|都在)?$/);
    if(m)return {size:nOf(m[1])};
    m=t.match(/^(?:目前|现在|本局)?(?:全场|全图)(?:累计|已)?(死亡|阵亡|撤离)(?:人数)?(?:为|是|了)?(\d{1,2}|[零一二三四五六七八九十两])人$/);
    if(m)return {[m[1]==='撤离'?'exits':'dead']:nOf(m[2])};
    m=t.match(/^(又有|又|另有|另外)?(我方|我队|我们队?|本队|队友|我|本人|[123一二三]号(?:队友)?)(?:又有|又|有|还剩|的)?(?:队友)?([123一二三两])?(?:个人|人|名队友)?(?:都|已|已经|成功|刚刚|刚|顺利)*(阵亡|死亡|死了|成盒|被补了?|撤离成功|成功撤离|撤走|撤出|已撤|撤了|撤离|离开了对局|离开对局|离场|复活|复活成功|被复活)(?:了)?([123一二三两])?(?:个?人)?$/);
    if(!m)return null;
    if(m[4]==='撤离'&&!/已|成功|撤离了|撤离[一二三123两]人/.test(t))return null;
    if(!m[3]&&!m[5]&&/^(我方|我们队?|我队|本队)$/.test(m[2])&&!t.includes('队友'))return null;
    return {kind:/复活/.test(m[4])?'revive':/撤|离/.test(m[4])?'exit':'death',
      who:/^(我|本人)$/.test(m[2])?'self':/号/.test(m[2])?nOf(m[2][0])+'号':'mate',
      count:nOf(m[3]||m[5])||1,another:!!m[1]||t.includes('又')};
  }
  function collect(rows,mapId){
    const facts=[];
    for(const row of rows){
      const self=row.source==='typed'||row.speaker==='self';
      const raw=row.raw.trim();
      if(!self&&!/^(我方|本队|全场|全图)/.test(raw)||/可能|大概|估计|应该|上局|上把|上一局|上一把|昨把|之前那局|下把|下局|下一局|下一把|听说|如果|假如|不确定|[？?]|了吗|了吧|准备|计划/.test(raw))continue;
      const undo=/^(撤回|撤销|报错了|说错了|刚才说错了|不对)[。！!]*$/.test(raw);
      if(undo){if(facts.at(-1)?.id===rows[rows.indexOf(row)-1]?.index)facts.pop();continue}
      const correct=/^(?:纠正|更正|不对|说错了|报错了|刚才说错了)/.test(raw);
      const pieces=raw.replace(/^(?:纠正|更正|不对|说错了|报错了|刚才说错了)[，,:： ]*/,'').split(/[，,；;。]/);
      for(const part of pieces){
        const f=fact(part,mapId);
        if(!f)continue;
        if(correct&&f.kind){
          const i=facts.findLastIndex(e=>e.kind&&e.who===f.who);
          if(i>=0)facts.splice(i,1);
        }
        facts.push({...f,id:row.index});
      }
    }
    return facts;
  }
  // Replay the same inputs on recovery. An ally leaving changes BOTH the
  // total and our roster. Downed players never enter the departed set.
  function squad(rows,anchorId,mapId){
    let range=[1,3],ownAt=null,mode='',dead=null,exits=null,invalid=false;
    let deaths=0,revives=0,gone=0,delta=0,after=anchorId==null;
    const away=new Map(),byRow=new Map();
    for(const e of collect(rows,mapId)){
      if(!byRow.has(e.id))byRow.set(e.id,[]);
      byRow.get(e.id).push(e);
    }
    for(const row of rows){
      if(row.index===anchorId)after=true;
      for(const e of byRow.get(row.index)||[]){
        if(e.mode)mode=e.mode;
        if(e.size!=null){range=exact(e.size);ownAt=e.id;invalid=e.size>3;continue}
        if(e.dead!=null)dead=e.dead;
        if(e.exits!=null)exits=e.exits;
        if(!e.kind)continue;
        // Anonymous exits cannot suppress another ally's death (or revive).
        const key=e.who==='mate'?(e.kind==='exit'?'mate-exit':'mate-death'):e.who;
        const prev=away.get(key);
        let n=e.count;
        if(e.kind==='revive'){
          if(prev?.kind!=='death')continue;
          n=Math.min(n,prev.count);prev.count-=n;if(!prev.count)away.delete(key);
          revives+=n;
        }else{
          if(prev&&(!e.another||e.who!=='mate'||prev.kind!==e.kind))continue;
          if(e.who!=='self'&&range[0]!==range[1])range[0]=Math.max(range[0],Math.min(range[1],n+1));
          away.set(key,{kind:e.kind,count:n+(prev?.count||0)});
          if(e.kind==='death')deaths+=n;else gone+=n;
          n=-n;
        }
        if(after)delta+=n;
        range=range.map(x=>x+n);
        if(range[1]<0||range[0]>3)invalid=true;
        range=[Math.max(0,range[0]),Math.min(3,range[1])];ownAt=e.id;
      }
    }
    return {mode,range,ownAt,deaths,gone,revives,dead,exits,delta,invalid};
  }
  // One versioned projection for OLED and all population summaries.
  function project(v,r,result,verified){
    const {loot,anchor}=result;
    const rows=r.sorted??=[...r.rows].sort((a,b)=>a.t-b.t||a.index-b.index);
    const remain=anchor&&!/开局|开场|落地|出生/.test(rows.find(x=>x.index===anchor.id)?.raw||'');
    const checkpoint=v.remainingAnchor?.seq??(remain?anchor.id:null);
    if(!r.team||r.checkpoint!==checkpoint){r.team=squad(rows,checkpoint,r.mapId);r.checkpoint=checkpoint}
    const team=r.team;
    const {mode,ownAt}=team;
    const ref=scenarios[r.mapId]?.[mode];
    const point=r.mapId==='zero-dam';
    const explicit=v.openingAnchor?.people!=null?exact(v.openingAnchor.people):anchor&&!remain?[anchor.min??anchor.p,anchor.p]:null;
    const base=explicit||ref;
    const old=remain&&loot.history.some(h=>h.idx>anchor.idx&&!h.newDeath);
    const batch=loot.history.at(-1)||null;
    const ledgerDeaths=verified?.dead??Math.max(loot.confirmedDead,v.reportedEliminated?.[0]||0);
    const ownExits=Math.max(team.gone,verified?.exits??result.exits);
    const exits=Math.max(team.exits??0,ownExits+(verified?.enemyExit??result.enemyExit),v.confirmedExtracted?.[0]||0);
    const dead=Math.max(team.dead??0,ledgerDeaths+team.deaths);
    const roster=team.range.slice();
    const missing=ownExits-team.gone;
    if(missing&&(!ownAt||rows.some(e=>e.index>ownAt&&/撤/.test(e.raw)))){
      roster[0]=Math.max(0,roster[0]-missing);roster[1]-=missing;
    }
    let total=null,reason='';
    const net=dead+exits-team.revives;
    if(checkpoint!=null){
      const confirmed=v.remainingAnchor?.people??anchor.p;
      const same=remain&&anchor.id===checkpoint;
      const diff=same?(verified?.losses??result.losses??0):0;
      const ownRecorded=same?result.accepted.filter(a=>a.k==='X'&&a.id>checkpoint).reduce((n,a)=>n+(a.n||1),0):0;
      total=(v.remainingAnchor&&v.peopleRange?v.peopleRange:exact(confirmed)).map(x=>Math.min(x,confirmed-diff)+team.delta+ownRecorded);
      if(explicit&&total[1]+net>explicit[1])reason='开局与在场、离场人数冲突';
    }else if(base){
      total=base.map(p=>p-net);
      // Retain range evidence, including independent losses after correction.
      if(!explicit&&r.mapId==='space-base'&&v.peopleRange&&!verified)
        total=total.map((p,i)=>Math.min(p,v.peopleRange[i]+base[i]-[16,21][i]+team.revives));
      if(point&&!explicit&&total[1]<roster[0])reason='超出历史点估计，请报全场人数';
    }else reason=mode?'缺少该难度开局人数':'请报难度或全场人数';
    if(team.invalid||roster[1]<roster[0]||total&&(total[1]<roster[0]||!total.every(Number.isFinite)||total[0]>total[1]))
      reason=reason||'人数冲突，请更正报数';
    if(reason)total=null;
    if(total){total[0]=Math.max(total[0],roster[0]);roster[1]=Math.min(roster[1],total[1])}
    const enemies=total?[Math.max(0,total[0]-roster[1]),Math.max(0,total[1]-roster[0])]:null;
    const own=roster[0]===roster[1]?roster[0]:null;
    const ownSource=team.invalid?'我方人数冲突':ownAt||missing?'本局队伍报点':'标准小队参考';
    const source=checkpoint!=null?'场上口述 '+(v.remainingAnchor?.people??anchor.p):explicit?'开局口述 '+fmt(explicit):
      ref?(mode||'航天通用')+(r.mapId==='az3'?' S10':'')+' 攻略参考 '+(point?'约 ':'')+fmt(ref):'暂无开局范围';
    const basis=[source,old?'旧盒不重复扣除':'',total?'全场在场 '+fmt(total)+' 人':'',
      ownSource+(team.invalid?'':' '+fmt(roster)+' 人'),enemies?'敌方估算 '+fmt(enemies)+' 人':'',reason,
      dead?'已计死亡 '+dead+' 人':'',exits?'已计撤离 '+exits+' 人':'',team.revives?'已计复活 '+team.revives+' 人':'',
      '仅据本局已报信息，非实时统计'].filter(Boolean).join(' · ');
    const zeroDeath=rows.some(e=>/^(?:目前|本局|现在)?(?:全场|全图)(?:累计|已)?(?:死亡|阵亡)(?:人数)?(?:为|是)?[零0]人[。！!]*$/.test(e.raw));
    const zeroExit=rows.some(e=>/^(?:目前|本局|现在)?(?:全场|全图)(?:累计|已)?撤离(?:人数)?(?:为|是)?[零0]人[。！!]*$/.test(e.raw));
    const receipt=batch&&batch.id===r.version?(batch.mode==='correct'?'已更正为 '+batch.after+' 个，原记录 '+batch.prior+' 个':batch.mode==='repeat'?'已记录这 '+batch.n+' 个，同批不重复计入':batch.mode==='total'?'累计 '+batch.after+' 个，已含先前记录':batch.after>batch.prior?'新增 '+(batch.after-batch.prior)+' 个死亡盒':'数量无变化，请确认是否为另外一批')+' · 累计死亡 '+dead+' 人':'';
    return {version:r.version,matchId:r.id,mapId:r.mapId,mode,ownRange:team.invalid?null:roster,ownSource,estimated:!!enemies,reason,dead:dead||batch||zeroDeath||team.dead===0?dead:null,exits:exits||zeroExit||team.exits===0?exits:null,total,own,ownAt,enemies,basis,batch,receipt,anchor:verified?.anchor||anchor||null};
  }


  function create(review){
    let active;
    function close(){active?.controller?.abort();active=null}
    function begin(memory,mapId,restore=false,config={}){
      close();
      if(!memory)return;
      active={rules:rules.lock(mapId,memory.id,{difficulty:memory.state?.difficulty,...config}),mapId,id:memory.id,start:memory.startedAt,version:0,rows:[],keys:new Set(),seqs:new Set(),status:''};
      for(const e of memory.events()){
        if(e.type==='input')record(e);
        if(restore&&e.type==='ledgerReview'&&e.matchId===active.id&&e.data.version===active.version&&e.data.summary?.people){
          active.last={version:e.data.version,value:e.data.summary};
          active.status=e.data.summary.uncertain?'上次复核 · 部分证据待核对':'已恢复上次复核';
        }
      }
    }
    function record(e){
      const r=active,d=e.data,raw=d.rawText||d.text,at=d.capturedAt??e.at;
      if(!r||e.matchId&&e.matchId!==r.id||e.mapId&&e.mapId!==r.mapId||e.id!=='m-'+r.id+'-'+e.seq||!Number.isSafeInteger(e.seq)||r.seqs.has(e.seq)||
        !Number.isFinite(at)||at<r.start||e.at-at>=120000||d.sourceKey&&r.keys.has(d.sourceKey)||
        typeof raw!=='string'||!raw.trim()||raw.length>600||/sk-[a-z0-9_-]{12,}/i.test(raw)||pure(d.text||raw))return false;
      r.controller?.abort();r.controller=null;r.busy=null;r.status='';r.local=null;r.team=null;r.sorted=null;
      r.version=Math.max(r.version,e.seq);r.seqs.add(e.seq);
      if(d.sourceKey)r.keys.add(d.sourceKey);
      r.rows.push({index:e.seq,t:(at-r.start)/1000,raw,speaker:d.speaker,source:d.source});
      return true;
    }
    function local(r){
      if(!r.local){
        const lines=model.transcript(r.rows),result=model.immediate(lines);
        r.local={lines,result,brief:model.brief(result)};
      }
      return r.local;
    }
    function view(intel){
      const r=active;
      if(!r)return population.estimate(intel);
      if(r.mapId!==intel.mapId||intel.matchId&&r.id!==intel.matchId)intel=population.start({mapId:r.mapId});
      const {result,brief}=local(r),{loot}=result;
      // Exclude the former box count before combining the remaining event
      // ranges. A death observed twice consumes one slot, never two.
      const v=population.estimate({...intel,boxes:null,guns:null,events:intel.events.filter(e=>e.kind!=='death_box')});
      const verified=r.last?.version===r.version?r.last.value:null;
      const evidence=[loot.boxes||loot.history.length?brief.evidence:'',brief.rifle,brief.possibleExtra,
        loot.pending.some(p=>p.reason==='ambiguous')?'未确认的清点未扣人':''].filter(Boolean).join(' · ');
      v.boxes=r.version?loot.boxes:null;v.guns=loot.guns?.count??null;
      const prior=r.last&&!verified?'上次复核 '+fmt(r.last.value.people)+' 人（旧）':'';
      v.tally=[evidence,r.status,prior].filter(Boolean).join(' · ');
      if(verified){
        v.peopleRange=verified.people;v.teamRange=verified.teams;
        v.confirmedExtracted=Array(2).fill(verified.exits+verified.enemyExit);
        v.confirmedEliminated=Array(2).fill(verified.own);
        v.peopleReported=!!verified.anchor&&!verified.losses&&v.peopleReported;
        v.teamsReported=v.teamsReported&&v.teams===fmt(verified.teams);
        v.basis=verified.remaining;
        v.tally+=' · 已记小队 '+verified.own+' 杀（本人 '+verified.personal+'） · 已记我方撤离 '+verified.exits+' 人 · 其他队撤离 '+verified.enemyExit+' 人';
      }else if(r.mapId==='space-base'&&loot.boxes&&v.peopleRange){
        // Use a single reconstruction when every recorded loss has a local
        // counterpart, including corrections and repeated extraction reports.
        const covered=intel.events.every(e=>e.status!=='confirmed'||e.operation==='repeat'||
          !['extract','team_extract','eliminated','team_eliminated','remaining_snapshot','opening_snapshot'].includes(e.kind)||
          (e.kind.endsWith('_snapshot')?result.anchor&&e.seq<=result.anchor.id:
            result.accepted.some(a=>a.id===e.seq&&('EX'.includes(a.k)===e.kind.includes('extract')))||
            e.kind==='extract'&&/丢包/.test(e.sourceText)&&result.accepted.some(a=>a.target==='丢包确认')));
        if(covered&&result.people){
          v.peopleRange=result.people;v.teamRange=result.teams;
          v.peopleReported=!!result.anchor&&!result.losses&&v.peopleReported;
          v.teamsReported=v.teamsReported&&v.teams===fmt(result.teams);
          v.confirmedExtracted=Array(2).fill(result.exits+result.enemyExit);
          if(result.own)v.confirmedEliminated=Array(2).fill(result.own);
          v.basis=result.label;
        }else{
          const snapshot=v.remainingAnchor;
          const opening=v.openingAnchor?.people??result.anchor?.p;
          const newBoxes=loot.history.filter(h=>h.newDeath&&h.id>snapshot?.seq).reduce((n,h)=>n+Math.max(0,h.after-h.prior),0);
          const independent=loot.history.filter(h=>h.distinctFromKills).reduce((n,h)=>n+Math.max(0,h.after-h.prior),0);
          const base=snapshot?[snapshot.people,snapshot.people]:opening?[opening,opening]:[16,21];
          const applicable=snapshot?Math.min(newBoxes,loot.boxes):loot.boxes;
          if(applicable){
            v.peopleRange=v.peopleRange.map((n,i)=>{
              const exits=snapshot?0:Math.max(v.confirmedExtracted[1-i],result.enemyExit+result.exits);
              const dead=snapshot?0:v.reportedEliminated[1-i];
              return Math.max(0,Math.min(n,base[i]-exits-Math.max(applicable,dead+Math.min(applicable,independent))));
            });
            v.peopleReported=false;
            if(v.teamRange)v.teamRange=[Math.ceil(v.peopleRange[0]/3),Math.min(v.teamRange[1],v.peopleRange[1])];
            v.teamsReported=false;
          }
          v.basis+=snapshot&&!applicable?' · 旧盒不再扣人':' · 盒与击杀按重合处理';
        }
      }
      v.ledger={dead:verified?.dead??Math.max(v.boxes||0,v.reportedEliminated[0]||0),exits:v.confirmedExtracted[0],ownGone:verified?.departed===3};
      v.population=project(v,r,result,verified);
      v.peopleRange=v.population.total;
      if(v.population.mode&&!v.teamsReported)v.teamRange=r.mapId==='space-base'&&v.peopleRange?[Math.ceil(v.peopleRange[0]/3),Math.max(Math.ceil(v.peopleRange[1]/3),Math.min(v.peopleRange[1],v.population.mode==='绝密'?6:7))]:null;
      if(!v.peopleRange){v.teamRange=null;v.peopleReported=false;v.teamsReported=false;}
      v.ledger.dead=v.population.dead;v.ledger.exits=v.population.exits;
      v.basis=v.population.basis;
      if(v.population.receipt)v.tally=[v.population.receipt,v.tally].filter(Boolean).join(' · ');
      v.people=fmt(v.peopleRange);v.teams=fmt(v.teamRange);v.modeled=!v.peopleReported||!v.teamsReported;
      return rules.project(v,r,intel,r.rules);
    }
    function refresh(){
      const r=active;
      if(r?.mapId!=='space-base'||!r.version||r.last?.version===r.version)return Promise.resolve(false);
      if(r.busy)return r.busy;
      const {lines,result}=local(r),version=r.version;
      if(JSON.stringify(lines).length>40000){r.status='记录过长，保留本地清点';return Promise.resolve(false)}
      const controller=r.controller=new AbortController();
      r.status='本地清点 · 正在复核';
      const current=()=>r===active&&r.version===version&&r.controller===controller;
      r.busy=Promise.resolve().then(async()=>{
        if(!current())return false;
        const answer=await review({matchId:r.id,mapId:'space-base',snapshotVersion:version,lines},controller.signal);
        if(!current())return false;
        const value=answer.summary;
        if(answer.matchId!==r.id||answer.mapId!=='space-base'||answer.snapshotVersion!==version||
           !value?.people||value.boxes!==result.loot.boxes||
           (result.anchor&&!value.anchor)||value.exits<result.exits)throw Error('inconsistent');
        // An empty model extraction cannot erase a direct confirmed loss.
        // Never add its count to a model total: choose one source per field.
        if(value.own<result.own&&!lines.some(row=>/说错|报错|不对|改口|纠正|更正|没给我|不算我|没算我|结算/.test(row[3]))){
          if(value.people[1]>result.people?.[1])throw Error('missing loss');
          value.own=result.own;value.personal=result.personal;value.uncertain=true;
        }
        r.last={version,value};r.status=value.uncertain?'已复核 · 部分证据待核对':'已复核';
        return answer;
      }).catch(()=>{if(current())r.status='复核未完成，保留本地清点 · 可重新询问';return false})
        .finally(()=>{if(current()){r.busy=null;r.controller=null}});
      return r.busy;
    }
    return {begin,close,record,refresh,view,reviewStatus:()=>active?.status||'',version:()=>active?.version,enabled:()=>active?.mapId==='space-base'};
  }
  return {create,pure,fact,asks:text=>ask.test(text)};
})();
if(typeof module!=='undefined')module.exports=roundTally;

;
'use strict';
// Facility reports are separate from people, sounds, movements and route clearance.
const facilityReports=(()=>{
  const fresh=45000,ttl=120000,repeat=fresh;
  const split=/[，,。！？!?；;\n]+/;
  const cue=/吊桥|东吊|入口|大门|门口|通道|门/;
  const open=/(?:能过|可通行|已开|开着|开了|开啦|打开了|开启了?|开放了?)$/;
  const closed=/(?:关了|关啦|关上了|关着|关闭了?|未开|没开|没打开|没开了|没开着|没开成|没有开|没有打开|打不开|不能过|进不去|未开启|没开启|不通)$/;
  const unreliable=/可能|好像|貌似|好象|估计|感觉|万一|或许|听说|据说|转述|听到|好似|据传|听他们|大概|如果|假如|要是|会不会|不一定|没看|没听|说不准|不确定|准备|打算|别开|想开|快开|要开|要关|快关|不是|不算|没有关|没关|没被|没能|没有被|不开|并没|没法|没说|并非|别信|尚不|是否|应该|疑似|据称|说|[?？]|吗|么|没准|有没有|是不是|能不能|怎么|上(?:一)?(?:把|局|盘|场)|昨天|之前|曾经|刚才|以前|上一轮|上轮|刚刚那局/;
  const fix=/^(?:哦|啊)?(?:不对|报错了?|说错了?|更正|纠正|改口|看错了?)[：:]?/;
  const fmt=r=>r.name+' · '+(r.open?'已开':'未开')+(r.pin?'':r.place?' · 区域参考':' · 位置待确认');
  function identify(s,map,canonical){
    const bridge=/吊桥|东吊/.test(s);
    if(bridge&&map.id==='space-base'&&/东区吊桥|东吊桥|东吊/.test(s)&&!/(?:西|北|南)吊桥|东吊(?:桥)?(?:边上|附近|旁|对面|那边)/.test(s)){
      const p=map.places.find(p=>p[0]==='东吊');
      if(p)return {key:'东吊',name:'东吊',place:'东吊',pin:p.slice(1,3)};
    }
    // Only a directly attached place can qualify an entrance. Never borrow the team's position.
    const before=s.replace(/^.*?(?:本人[:：]|队友[:：]|我们在|我在|这把|这局|现在)/,'');
    const place=canonical(before);
    const names=place?[place,...(map.places.find(p=>p[0]===place)?.[4]||[])]:[];
    const direct=names.some(alias=>before.includes(alias)&&/^(?:的)?(?:吊桥|入口|大门|门|通道)/.test(before.split(alias).pop()));
    if(place&&(direct||/西大门/.test(before)&&place==='西大')){
      const name=place+(bridge?'吊桥':/入口|大门|通道|门$/.test(place)?'':'入口');
      return {name,place,key:bridge?name:place};
    }
    const name=s.match(/[东西南北]吊桥/)?.[0]||(bridge?'吊桥':s.includes('通道')?'通道':'入口');
    return {name,key:'?'+name,place:null};
  }
  function parse(text,map,canonical,state,meta){
    const facts=[],handled=[],messages=[],pending=new Map();
    const clauses=String(text).split(split).map(x=>x.trim()).filter(Boolean);
    const clean=t=>t.replace(/\s/g,'').replace(/^本人[:：]/,'');
    const eastern=map.id==='space-base'&&meta.source==='microphone'&&meta.speaker==='self';
    // Only resolve the short homophone in a bridge-state sentence on Space Base.
    function normalizeEast(t){
      if(map.id!=='space-base')return t;
      return t.replace(/^((?:(?:开局|这把|这局|现在|刚刚|我看到|看到|我看见|看见|撤回|更正|纠正|刚才的?)*)东)(?:调|吊)(桥?)((?:已经|刚刚|刚|又)?(?:开了|开的|关了|没开|已开|开着|打开了|关闭了|开桥了|未开|开了吗|开了吧|可能开了|开的吧|开了没|开了报错了)|报错了|说错了|撤回|)$/,(all,a,b,c)=>c||/撤回|报错|说错/.test(a)?a+'吊'+b+c.replace(/^开的$/,'开了'):all);
    }
    const eye=/^(?:我|我们)?(?:刚刚|刚)?(?:亲眼)?(?:看到|看见|目击)(?:了)?东郊(?:那边的?)?(?:开桥了|桥开了|吊桥开了|吊桥打开了)$/;
    if(!cue.test(text)&&!clauses.some(x=>normalizeEast(clean(x))!==clean(x)||eastern&&eye.test(clean(x))))return {facts,handled,messages};
    let prior=null,guard=false;
    for(let i=0;i<clauses.length;i++){
      const raw=clauses[i],heard=normalizeEast(clean(raw)),s=eastern&&eye.test(heard)?heard.replace('东郊','东吊'):heard,next=clean(clauses[i+1]||'');
      const correction=fix.test(s),body=s.replace(fix,'').replace(/(东吊(?:桥)?|东区吊桥)(?:开桥了|桥开了)$/, '$1开了');
      if(correction&&prior){
        pending.delete(prior.key);
        if(!body){handled.push(raw);if(!next||!cue.test(next)&&!closed.test(next)&&!open.test(next))messages.push('已撤回本句设施报点');continue}
      }
      if(!cue.test(s)&&!prior){
        if(unreliable.test(s)||/队友|有人|他报/.test(s)){guard=true;if(s.length<10&&!/枪|脚步|盒|我在|有人/.test(s))handled.push(raw)}
        continue;
      }
      if(!cue.test(s)&&(!prior||!(correction||fix.test(clean(clauses[i-1]||'')))))continue;
      if(/保险|门卡|开枪|闸门|撤离|丢包车|枪声|脚步/.test(body))continue;
      if(cue.test(body)&&/(?:撤回|报错|说错|看错|取消)/.test(body)&&!unreliable.test(body.replace(/^刚才的?/,''))&&!meta.late&&!closed.test(body)&&!open.test(body)){
        const r=identify(body,map,canonical),old=state[r.key];
        handled.push(raw);
        if(old&&!old.withdrawn&&old.source===meta.source&&meta.capturedAt>=old.capturedAt&&meta.capturedAt-old.capturedAt<fresh){
          pending.set(r.key,{...r,withdrawn:true,source:meta.source,capturedAt:meta.capturedAt});
        }else messages.push(r.name+' · 无匹配的近期报点');
        continue;
      }
      if(!open.test(body)&&!closed.test(body)){if(/没关|没有关|没开吧|开了吗|开了吧|关了吗|开了没|开没开/.test(body)){handled.push(raw);messages.push('设施状态待确认，未改动')}continue}
      const facility=cue.test(body)?identify(body,map,canonical):prior;
      if(!facility)continue;
      handled.push(raw);prior=facility;
      const uncertain=/没看到|没看见|没开桥|未开桥|没开成|还没|别开|不要开|等到|等会/.test(heard)||guard||unreliable.test(body)||/离开了|走开了|躲开了|绕开了|被炸开还|以为|听人|传闻|可能性|应该|上把|没确认|还没法|不清楚|不敢确定|猜测|误报|好像|可能|听队友/.test(body)||/(?:看错|报错|说错|别信|撤回|不确定|开玩笑)/.test(next)&&!open.test(next)&&!closed.test(next)||/[?？]/.test(text)||/^(?:不确定|可能吧|我猜|听说的|我也不知道|不一定|别信|撤回)/.test(next);
      if(uncertain||meta.late){
        messages.push(facility.name+(meta.late?' · 迟报，仅留历史':' · 状态待确认，未改动'));
        continue;
      }
      pending.set(facility.key,{...facility,open:!closed.test(body),...(facility.key==='东吊'&&/我方|我队|我们|本人开|我开|自己|队友|友军|自家|本队/.test(body)?{friendly:true}:{}),capturedAt:meta.capturedAt,source:meta.source});
    }
    if(!messages.length&&!pending.size)return {facts:[],handled:[],messages:[]};
    for(const r of pending.values()){
      const prev=state[r.key],age=r.capturedAt-(prev?.capturedAt??0);
      if(prev&&age<0){messages.push(r.name+' · 早于已有报点，仅留历史');continue}
      if(prev&&!r.withdrawn&&!prev.withdrawn&&prev.open===r.open&&age<repeat){messages.push(fmt(r)+' · 重复');continue}
      facts.push({field:'facility',key:r.key,value:r});messages.push(r.withdrawn?r.name+' · 已撤回':fmt(r));
    }
    return {facts,handled,messages,facilityHandled:[...handled]};
  }
  function doors(state,at){
    return Object.fromEntries(Object.values(state).filter(r=>!r.withdrawn&&r.place&&at>=r.capturedAt&&at-r.capturedAt<fresh).map(r=>[r.key,r.open]));
  }
  return {parse,doors,fmt,fresh,ttl};
})();
if(typeof module!=='undefined')module.exports=facilityReports;

;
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

;
'use strict';
// Shared PCM/WAV and utterance segmentation. Audio stays in memory.
const voiceAudio=(()=>{
  const SAMPLE_RATE=16000,FRAME_SAMPLES=320;
  function wav(frames){
    const samples=frames.reduce((n,frame)=>n+frame.length,0);
    const buffer=new ArrayBuffer(44+samples*2),view=new DataView(buffer);
    function ascii(offset,text){for(let i=0;i<text.length;i++)view.setUint8(offset+i,text.charCodeAt(i))}
    ascii(0,'RIFF');view.setUint32(4,buffer.byteLength-8,true);ascii(8,'WAVE');ascii(12,'fmt ');
    view.setUint32(16,16,true);view.setUint16(20,1,true);view.setUint16(22,1,true);
    view.setUint32(24,SAMPLE_RATE,true);view.setUint32(28,SAMPLE_RATE*2,true);
    view.setUint16(32,2,true);view.setUint16(34,16,true);ascii(36,'data');view.setUint32(40,samples*2,true);
    let offset=44;
    for(const frame of frames)for(const value of frame){view.setInt16(offset,value,true);offset+=2}
    return buffer;
  }
  function level(frame){
    let sum=0;
    for(const sample of frame)sum+=(sample/32768)**2;
    return Math.sqrt(sum/frame.length);
  }
  function segmenter(onSegment){
    let pre=[],frames=[],speech=0,quiet=0,voiced=0,noise=.003,active=false;
    function finish(){
      if(active&&voiced>=5&&frames.length>=10)onSegment(wav(frames),frames.length*20);
      pre=[];frames=[];speech=quiet=voiced=0;active=false;
    }
    function push(frame){
      if(!(frame instanceof Int16Array)||frame.length!==FRAME_SAMPLES)return 0;
      const rms=level(frame),strong=rms>Math.max(.008,noise*3.1);
      if(!active&&!strong)noise=noise*.98+rms*.02;
      if(!active){
        pre.push(frame);if(pre.length>12)pre.shift();
        speech=strong?speech+1:0;
        if(speech>=3){frames=pre;pre=[];active=true;voiced=speech;quiet=0}
      }else{
        frames.push(frame);
        if(strong){voiced++;quiet=0}else quiet++;
        // About 320 ms of silence completes a report. Hard cap limits delay.
        if(quiet>=16||frames.length>=350)finish();
      }
      return rms;
    }
    return {push,flush:finish,listening:()=>active};
  }
  function annotateSelf(text,insertions){
    return text.replace(/(^|[，。！？,!?])我(?=(?:现在|刚刚|已经)?(?:在|活在|到|走到|跑到|转到|进到|抵达|来到|进入|出生))/g,
      (match,punctuation,index)=>{
        insertions?.push(index+punctuation.length);
        return punctuation+'本人：我';
      });
  }
  // Only invert the speaker annotation, never spelling, punctuation or floor changes.
  function rawClause(raw,report,clause){
    if(typeof clause!=='string'||!clause||raw.includes(clause))return clause;
    const start=report.indexOf(clause);
    if(start<0||start!==report.lastIndexOf(clause))return null;
    const insertions=[];
    if(annotateSelf(raw,insertions)!==report)return null;
    const end=start+clause.length;
    let rawStart=start,rawEnd=end;
    const width='本人：'.length;
    for(const [index,offset] of insertions.entries()){
      const at=offset+index*width;
      if(start>at&&start<at+width||end>at&&end<at+width)return null;
      if(at+width<=start)rawStart-=width;
      if(at+width<=end)rawEnd-=width;
    }
    return raw.slice(rawStart,rawEnd);
  }
  function normalize(text,map,self=true){
    let value=String(text||'').trim().replace(/\s+/g,'');
    // Only fix recurrent, map-specific recognition spellings in report contexts.
    const reportTail='(?=(?:[一二三四五六七八九十123456789][楼层Ff])?(?:有|响|枪声|脚步|灭队|搜完|是我|没|没有|[，。！？,!?]|$))';
    if(map.id==='space-base')for(const [wrong,right] of [['中空调','中控桥'],['中空桥','中控桥'],['中控乔','中控桥'],['二元','二员'],['一元','一员'],['西达','西大']])
      value=value.replace(new RegExp(wrong+reportTail,'g'),right);
    const aliases=[...new Set(map.places.flatMap(([name,,,,names=[]])=>[name,...names]))].sort((a,b)=>b.length-a.length);
    const escape=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
    // ASR can insert punctuation inside a known place name. Join it only
    // immediately before an explicit report cue, then split adjacent reports
    // using the existing map-specific grammar.
    const evidenceTail='(?=(?:[一二三四五六七八九十123456789][楼层Ff])?(?:有枪声|有枪响|有脚步|枪声|脚步))';
    for(const place of aliases)for(let split=1;split<place.length;split++){
      value=value.replace(new RegExp(escape(place.slice(0,split))+'[，,、]'+escape(place.slice(split))+evidenceTail,'g'),place);
    }
    const places=aliases.map(escape).join('|');
    const floor='(?:[一二三四五六七八九十123456789][楼层Ff]|[Bb][1-5])?';
    value=value.replace(new RegExp('((?:我们|咱们|本人|我)(?:现在|刚刚|已经)?(?:活在|出生在|到了|走到|跑到|转到|进到|到达|抵达|来到|进入|在|到)(?:'+places+')'+floor+'(?:了)?)(?=(?:'+places+')(?:'+floor+')(?:有|响|脚步|枪声))','g'),'$1，');
    value=value.replace(new RegExp('((?:有脚步声|有脚步|有枪声|有枪响|脚步声|枪声|枪响|响了|搜完了|灭队了))(?=(?:'+places+')(?:'+floor+')(?:有|响|脚步|枪声))','g'),'$1，');
    if(self)value=annotateSelf(value);
    return value.slice(0,600);
  }
  return {SAMPLE_RATE,FRAME_SAMPLES,wav,segmenter,normalize,rawClause,level};
})();
if(typeof module!=='undefined')module.exports=voiceAudio;
