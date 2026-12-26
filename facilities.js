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
