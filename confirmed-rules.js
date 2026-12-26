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
