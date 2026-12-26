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
