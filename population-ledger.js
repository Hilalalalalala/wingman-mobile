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
