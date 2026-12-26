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
