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
