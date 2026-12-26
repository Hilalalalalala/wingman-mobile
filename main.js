(()=>{
const $=id=>document.getElementById(id), app=$('app'),sheet=$('sheet')
Object.assign(paths,{play:'M6 3v18l15-9Z',book:'M2 4q5-2 10 1 5-3 10-1v16q-5-2-10 1-5-3-10-1ZM12 5v16',history:'M3 10a9 9 0 1 1 2 8M3 4v6h6m3-3v6l4 2',pin:'M12 2v5m0 10v5M2 12h5m10 0h5M12 4a8 8 0 1 1 0 16 8 8 0 1 1 0-16',plus:'M4 12h16M12 4v16'})
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const btn=(a,t,c='',attr='')=>'<button type="button" data-a="'+a+'" class="'+c+'" '+attr+'>'+t+'</button>'
const row=(a,t,v='',i='',selected)=>btn(a,(i?icon(i):'')+t+'<small>'+v+'</small>'+icon('forward',16),'row',selected===undefined?'':'aria-pressed="'+selected+'"')
const info=(t,v)=>'<div class="row">'+t+'<small>'+v+'</small></div>'
const group=t=>'<div class="group">'+t+'</div>'
const seg=(a,opts,k,c='seg')=>'<div class="'+c+'">'+opts.map((t,i)=>btn(a+':'+i,t,i===k?'on':'','aria-pressed="'+(i===k)+'"')).join('')+'</div>'
const sw=(a,t,on)=>btn(a,t+'<i class="switch '+(on?'y':'')+'"></i>','row','role="switch" aria-checked="'+!!on+'"')
const head=(t,back='home',r='<small>本机</small>')=>'<header>'+btn(back,icon('back',16)+'返回')+'<b>'+t+'</b>'+r+'</header>'
const page=(t,body,back='home',foot='',step=0)=>{app.innerHTML=head(t,back,step?'<small>'+step+' / 4</small>':undefined)+(step?'<div class="line"><i style="width:'+25*step+'%"></i></div>':'')+'<div class="scroll"><div class="body">'+body+'</div></div>'+(foot?'<footer>'+foot+'</footer>':'')}
function popup(t,html,back='close'){
 sheet.innerHTML='<div class="bar"><h3>'+t+'</h3>'+btn(back,back==='close'?'完成':'返回')+'</div>'+html+'<div id="hint" role="status"></div>'
 if(!sheet.open)sheet.showModal();sheet.scrollTop=0
}
let toastTimer
function note(t){if(sheet.open){$('hint').innerHTML='<p class="warn">'+esc(t)+'</p>';$('hint').scrollIntoView({block:'nearest'});return}
 $('toast').textContent=t;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').textContent='',2600)}
const storeKey='wingman.mobile.live.1',goals=['均衡','击杀','搜刮','撤离'],inputs=['','','文字报点'],caps=[4,8]
let s={recent:0,done:false,mic:2,style:0,limit:1,ttl:2,risk:true,goal:0,byMap:false,per:[2,0,0,0,0,0],match:null,archive:[]}
try{Object.assign(s,JSON.parse(localStorage.getItem(storeKey)||'{}'))}catch{}
function save(){
 try{localStorage.setItem(storeKey,JSON.stringify(s))}
 catch{note('本地保存失败，请检查浏览器可用空间')}
}
if(!Array.isArray(s.archive))s.archive=[]
function archiveRound(){
 const r=s.match
 if(!r)return
 r.ended=Date.now()
 s.archive.unshift(r)
}
function duration(ms){
 const sec=Math.floor(Math.max(0,ms)/1000)
 return [Math.floor(sec/3600),Math.floor(sec/60)%60,sec%60].map(n=>String(n).padStart(2,'0')).join(':')
}

let screenName='',mapId=s.recent,mode='绝密',members=3,goal=2,studyIntent=false,configBack='settings',draft=null,setup=false,previewRestore=null,changing=false
const actions={close:()=>sheet.close(),rotate:()=>document.querySelector('main').classList.toggle('wide')}
function go(a){const [k,...v]=a.split(':');if(actions[k])actions[k](...v)}
// Touch browsers may postpone :active until release. Paint on contact, while
// leaving activation and scrolling entirely to the browser.
let contact
function releaseLight(){
 contact?.classList.remove('contact')
 contact=null
}
document.addEventListener('pointerdown',e=>{
 if(!e.isPrimary||e.pointerType==='mouse')return
 releaseLight()
 contact=e.target.closest('button:enabled')
 contact?.classList.add('contact')
},{passive:true})
for(const type of ['pointerup','pointercancel','lostpointercapture']){
 document.addEventListener(type,e=>{if(e.isPrimary)releaseLight()},{passive:true})
}
window.addEventListener('blur',releaseLight)
document.addEventListener('click',e=>{const b=e.target.closest('[data-a]');if(!b||b.disabled)return
 if(b.closest('aside')&&b.dataset.a!=='rotate')sheet.close()
 if(b.closest('#sheet')&&!b.closest('.displayChoices'))sheet.close()
 $('toast').textContent=''
 const action=b.dataset.a
 go(action)
 // If a choice rebuilt the panel, animate just the new selection.
 if(!b.isConnected){
   document.querySelector('button[data-a="'+CSS.escape(action)+'"]:is(.on,[aria-pressed="true"])')?.classList.add('justSelected')
 }
})
const cover=(i,t)=>'<div class="cover"><img alt="" src="'+maps[i].hd+'"><div class="word"><h1>三角洲 <span>WINGMAN</span></h1><p>'+icon('map',17)+t+'</p></div></div>'
function home(welcome=false){
 screenName=welcome?'welcome':'home';setup=welcome;changing=false
 const m=s.match
 app.innerHTML='<div class="splash '+(welcome?'welcome':'landing')+'">'+cover(s.recent,welcome?'手机战术助手 · 本机对局':'最近地图　'+maps[s.recent].name)+'<div class="intro">'+(welcome?
'<div class="brow">首次使用</div><h2>把地图和战术放在一起</h2><p>选图开局，点地图或输入短句报点。战况与复盘保存在当前浏览器，无需登录。</p>'+btn('try','先试一局 '+icon('right'),'primary')+'<div class="homeActions">'+btn('study','熟悉地图')+btn('home','进入首页','mint')+'</div>':
 '<div class="bar"><small>'+ (m?'对局保留 · '+maps[m.i].name+' / '+m.mode:'本地对局 · 无需登录')+'</small>'+btn('tour','首次使用','link')+'</div>'+btn(m?'continue':'start',icon('play')+(m?'继续对局':'开始对局'),'primary')+'<div class="homeActions">'+btn('study',icon('book')+'熟图模式')+btn('settings',icon('balanced')+'设置')+(m?btn('start',icon('plus')+'新一局'):btn('recent',icon('map')+'最近地图'))+btn('review',icon('history')+'历史复盘')+'</div>')+'</div></div>'
}
function pickMap(study){
 screenName='pick';studyIntent=study
 app.innerHTML=head(study?'熟图模式':'选择地图',changing?'continue':'home')+'<div class="scroll"><div class="cards">'+maps.map((m,i)=>btn('pick:'+i,'<img src="'+m.hd+'" alt=""><b>'+m.name+'</b><small>'+(study?studyById[m.id].common.length+' 个常用点位':matchRules.list(m.id).join(' / '))+'</small>','card')).join('')+'</div>'
}
const range=a=>a[0]===a[1]?a[0]:a.join('–')
function prep(){
 screenName='prep';const m=maps[mapId],o=matchRules.describe(m.id,mode)
 page('局前准备','<h2>'+m.name+'</h2>'+group('难度')+seg('difficulty',matchRules.list(m.id),matchRules.list(m.id).indexOf(mode))+'<p>'+(o.variant?o.variant+' · 限时参考　':'')+'开局估算 '+range(o.openingRange)+' 人，含我方</p>'+group('我方人数')+seg('members',['1 人','2 人','3 人'],members-1)+group('本局目标')+seg('goalPick',goals,goal)+row('audio','收音设置',inputs[s.mic],'live')+'<p>开局后锁定地图和难度，可随时切换目标。</p>','start',btn('begin',s.match?'结束原局并开始':'开始对局','primary'))
}
Object.assign(actions,{
 home:()=>home(),start:()=>{pickMap(false)},study:()=>{changing=false;pickMap(true)},
 pick:i=>{mapId=+i;if(studyIntent)return studyStart();mode=matchRules.list(maps[i].id).at(-1);goal=s.byMap?s.per[i]:s.goal;prep()},
 difficulty:i=>{mode=matchRules.list(maps[mapId].id)[i];prep()},members:i=>{members=+i+1;prep()},goalPick:i=>{goal=+i;prep()},
 begin:()=>{if(s.match)return confirmReplace('fresh');go('fresh')},
fresh:startRound,recent:()=>{studyIntent=false;go('pick:'+s.recent)},
 continue:()=>{setup=false;screenName='play';liveView()},review:()=>historyList(),
 settings:()=>{screenName='settings';page('设置',row('network','网络与连接','本机运行','net')+row('audio','语音与音频',inputs[s.mic],'live')+row('display','显示与交互',s.style?'详细':'极简','display')+row('ai','AI 与战术','本地规则','map')+row('privacy','隐私与数据','','lock')+row('about','系统与关于','','info')+row('tour','重新体验首次使用','','sync'))}
})
function confirmReplace(a){popup('本局仍在进行','<p>继续会把本局存入历史复盘，然后开始新对局。</p>'+btn(a,'结束本局并继续','primary')+btn('close','保留本局','fill'))}
function display(){popup('显示与交互','<div class="displayChoices">'+group('报点样式')+seg('style',['极简','详细'],s.style)+group('标记容量')+seg('limit',['轻量档（4 个）','标准档（8 个）'],s.limit)+sw('risk','危险区域',s.risk)+group('报点显示时间')+seg('ttl',periodLabels,s.ttl,'seg durations')+'</div>'+'<p>满额时移除最早标记，过期报点保留在历史中。</p>')}
maps.forEach((_,n)=>actions['setPer'+n]=i=>{s.per[n]=+i;save();ai()})
for(const k of ['style','ttl','limit'])actions[k]=i=>{
 if(s[k]===+i)return
 s[k]=+i
 sheet.querySelectorAll('.displayChoices [data-a^="'+k+':"]').forEach(b=>{
   const selected=b.dataset.a===k+':'+i
   b.classList.toggle('on',selected)
   b.setAttribute('aria-pressed',String(selected))
 })
 save();redraw()
}
actions.risk=()=>{
 s.risk=!s.risk
 const button=sheet.querySelector('.displayChoices [data-a="risk"]')
 button.setAttribute('aria-checked',String(s.risk))
 button.querySelector('.switch').classList.toggle('y',s.risk)
 save();redraw()
}
function redraw(){
 if(screenName==='controls')controls()
 if(screenName==='settings')go('settings')
}
Object.assign(actions,{
 tour:()=>home(true),
 try:()=>{s.done=true;save();go('start')},
 home:()=>{s.done=true;s.parked=true;save();home()},
 continue:()=>{s.parked=false;save();screenName='play';liveView()},
 network:()=>popup('网络与连接',info('本机对局','可离线报点')+info('战术 API','未接入')+info('语音识别','未接入')+'<p>本页使用本地规则，不发送报点。重新打开网页需要访问本机服务。</p>'),
 audio:()=>popup('收音设置',info('当前输入','文字与点图')+info('麦克风','未启用')+'<p>本版不采集声音。可在报点中使用系统键盘听写。</p>'),
 privacy:()=>popup('隐私与数据',info('保存位置','当前浏览器')+info('已归档',s.archive.length+' 局')+'<p>清理浏览器网站数据会丢失本机记录，请勿在此输入密钥。</p>'+btn('clearAsk','清空历史复盘','warn fill')),
 clearAsk:()=>popup('清空所有历史复盘？','<p>当前对局会保留。删除后无法恢复。</p>'+btn('close','取消','primary')+btn('clearArchive','确认清空','warn fill')),
 clearArchive:()=>{s.archive=[];reviewRound=null;save();note('已清空历史复盘')},
 about:()=>popup('系统与关于',info('手机版','本地对局 1.0')+info('业务基线','18667')+'<p>无账号，不连接云端。人数是依据报点的估算。危险区域表示近期活动范围推测。</p>'),
 display,ai,defaultGoal:i=>{s.goal=+i;s.byMap=false;save();ai()},
 byMap:()=>{s.byMap=!s.byMap;save();ai()},
 per:i=>popup(maps[i].name,seg('setPer'+i,goals,s.per[i]),'ai')
})
function ai(){
 popup('AI 与战术',info('战术建议','本地规则')+group('通用策略')+seg('defaultGoal',goals,s.goal)+sw('byMap','按地图设置',s.byMap)+(s.byMap?maps.map((m,i)=>row('per:'+i,m.name,goals[s.per[i]])).join(''):'')+'<p>偏好用于新局，局中切换只影响当前对局。</p>')
}
function fitKeyboard(){
 const vv=window.visualViewport
 if(!vv)return
 sheet.style.maxHeight=Math.min(innerHeight*.9,vv.height-12)+'px'
 sheet.style.top=(vv.offsetTop+6)+'px'
 sheet.style.bottom=Math.max(0,innerHeight-vv.offsetTop-vv.height+6)+'px'
 if(sheet.open&&document.activeElement?.matches('input'))document.activeElement.scrollIntoView({block:'nearest'})
}
window.visualViewport?.addEventListener('resize',fitKeyboard)
window.visualViewport?.addEventListener('scroll',fitKeyboard)
fitKeyboard()
function clockTick(){
 if(screenName==='controls'&&$('ctimer'))$('ctimer').textContent=duration(Date.now()-s.match.created)
 if(screenName!=='play'||!$('chart'))return
 paint()
 const guide=$('guide'),a=adviceFor(s.match)
 if(guide.querySelector('h2').textContent!==a[0]||guide.querySelector('p').textContent!=='继续条件'+a[1]||guide.lastElementChild.textContent!=='退路'+a[2])
 guide.innerHTML='<h2 class="advice">'+esc(a[0])+'</h2><p><small>继续条件</small>'+esc(a[1])+'</p><p><small>退路</small>'+esc(a[2])+'</p>'
}


let zoom=false,focusPos=null,historyOpen=true,paused=false,focusPoint=null
const kinds=['team','shot','steps','seen','danger','ping','move','brick'],labels=['我方','枪声','脚步','目击','危险','标记','推测移动','曼德尔砖']
const stamp=t=>new Date(t).toLocaleTimeString('zh-CN',{hour12:false,hour:'2-digit',minute:'2-digit',second:'2-digit'})
function stats(r){
 let {dead,exit,boxes,rest}=tally(r)
 return '<div class="stats">'+['已死亡人数','已撤离人数','剩余敌人人数'].map((n,i)=>'<div><small>'+n+'</small>'+(i===2?'<em>估算 </em><b>'+rest+'</b>':'<b>'+([dead,exit][i]===null?'未上报':[dead,exit][i]+' 人')+'</b>'+(i===0&&boxes?'<em>（'+boxes+'盒）</em>':''))+'</div>').join('')+'</div>'
}
const age=e=>Math.max(0,Math.floor((Date.now()-e.t)/1000)),threats=['steps','shot','seen','danger']
const last=(r,ks)=>r.events.findLast(e=>!e.undo&&ks.includes(e.k))
// The transcript is the durable source. Rebuild from it after undo and reload.
const runs=new WeakMap()
// The study view has calibrated common points missing from the legacy
// six-map dictionary. Preserve original indices and the map boundary.
function mobileAtlas(m){
 const base=atlas.find(x=>x.id===m.id)
 if(m.id==='space-base'||!m.places)return base
 const exact=new Map(m.places.filter(p=>p.pos?.length===2&&p.pos.every(Number.isFinite)).map(p=>[p.name,p.pos]))
 const places=base.places.map(([name,x,y,z,aliases=[]])=>{
   const pos=exact.get(name)||[x,y]
   return [name,...pos,z,aliases.filter(a=>!exact.has(a)||a===name)]
 })
 const names=new Set(places.map(p=>p[0]))
 for(const [name,pos] of exact)if(!names.has(name))places.push([name,...pos,Infinity,[]])
 return {...base,places}
}
const pinKey=p=>p.join(',')
function openRun(r){
 const map=mobileAtlas(maps[r.i])
 const mode=matchRules.describe(map.id,r.mode)
 const run={map,mode,time:r.created,next:0,pins:new Map(),ids:new Map(),intel:battleIntel.start({mapId:map.id})}
 const memory=run.memory=matchMemory.create(map,{id:r.id,startedAt:r.created,now:()=>run.time})
 memory.facts([{field:'difficulty',value:r.mode}])
 run.tally=roundTally.create()
 run.tally.begin(memory,map.id,false,mode)
 run.tally.record(memory.input('我方'+r.members+'人',{speaker:'self',source:'typed'}))
 run.population=run.tally.view(run.intel).population
 run.timeline=realtime.create(map,mapScene.start,()=>run.time-r.created)
 runs.set(r,run)
 return run
}
function projectRound(r){
 const run=runs.get(r)||openRun(r)
 while(run.next<r.events.length){
   const i=run.next++,e=r.events[i]
   if(!e.undo)applyLine(run,r,e,i)
 }
 if(!run.population)run.population=run.tally.view(run.intel).population
 return run
}
function manualText(e){
 if(e.k==='boxes')return '另外看到'+e.num+'个盒子'
 if(e.k==='dead'||e.k==='exit')return e.total?'纠正全场累计'+(e.k==='dead'?'死亡':'撤离')+e.num+'人':(e.k==='dead'?'又死了':'又有')+e.num+'人'+(e.k==='exit'?'撤离了':'')
 return e.name+' · '+(e.uncertain?'疑似':'')+(e.stage||labels[kinds.indexOf(e.k)])
}
function applyLine(run,r,e,i){
 const {memory,timeline,map}=run
 run.time=e.t
 const manual=e.manual,raw=e.text
 // Normalize only the delimited location, never the journal or ledger evidence.
 const slot=raw.match(/^(我在|我现在在|我们在|我们现在在|我们到了|我到了|我刚到|)([\u3400-\u9fff]{2,10}?)(有枪声|有脚步声?|有人|有敌人|)([。!！]*)$/)
 const resolved=slot&&(slot[1]||slot[3])?realtime.resolvePlace(map,slot[2],{speech:true}):null
 const normalized=resolved?.rank>=.9?slot[1]+resolved.name+slot[3]+slot[4]:raw
 const text=/^我(?:在|到|已经到|现在在|刚到)/.test(normalized)?'本人：'+normalized:normalized
 const meta={source:'typed',speaker:'self',sourceKey:r.id+'_'+i,capturedAt:e.t,rawText:raw,elapsedMs:e.t-r.created}
 const source=memory.input(text,meta)
 run.ids.set(source.id,i)
 const mark=(k,name,pos,extra={})=>{
   if(k==='team'||k==='brick'||k==='clear')run.pins.delete(k==='team'?'team':'brick')
   if(!pos||!kinds.includes(k))return
   const key=k==='team'||k==='brick'?k:(threats.includes(k)?'threat':k)+':'+pinKey(pos)
   const pin={k,name,pos,i,t:e.t,...extra}
   run.pins.delete(key);run.pins.set(key,pin)
   Object.assign(e,{name,pos,k,uncertain:pin.uncertain,stage:pin.stage})
 }
 if(manual&&kinds.concat('clear').includes(manual.k)){
   mark(manual.k,manual.name,manual.pos,manual)
   return
 }
 Object.assign(e,{k:manual?.k||'note',pos:null,name:'',stage:null,uncertain:false,feedback:''})
 const asking=roundTally.pure(raw)
 if(!asking)run.tally.record(source)
 const before=timeline.scene().context()
 const info=battleIntel.apply(raw,run.intel,{...meta,matchId:r.id,inputId:source.id,seq:source.seq,at:e.t})
 const job=timeline.submit(text,{allowTeam:true,locationContext:meta})
 const parsed=memory.parse(raw,before.find(v=>v.kind==='team')?.label,'typed',source.data)
 if(info.events.length||info.meta.guns!==null){
   memory.append('population',{events:info.events,meta:info.meta},source.id,true)
   run.intel=memory.state.intel
 }else run.intel=info.state
 timeline.setPopulationGroups(battleIntel.groups(run.intel))
 const changes=tactical.recordProgress(raw,map,memory.progress()).changes
 const extra=changes.filter(c=>!parsed.facts.some(f=>f.field===c.kind&&f.key===c.place)).map(c=>({field:c.kind,key:c.place,value:true}))
 memory.facts([...parsed.facts,...extra],source.id)
 for(const f of Object.values(memory.state.facilities)){
   if(f.sourceId===source.id&&f.pin&&!f.withdrawn){e.pos=f.pin;e.name=f.name;e.k='facility'}
 }
 timeline.skip(job)
 const scene=timeline.scene(),after=scene.context()
 memory.mapUpdate(before,after,{sourceId:source.id,text,outcomes:job.outcomes||[]})
 for(const prev of before)if(!after.some(a=>a.id===prev.id)){
   for(const [key,p] of run.pins)if(p.id===prev.id&&scene.observedAt(prev.id)==null&&prev.age<119)run.pins.delete(key)
 }
 const messages=[...parsed.messages]
 if(normalized!==raw)messages.push(slot[2]+' → '+resolved.name)
 for(const a of after){
   if(scene.observedAt(a.id)!==e.t-r.created||!kinds.includes(a.kind))continue
   const name=map.places.find(p=>p[1]===a.pos[0]&&p[2]===a.pos[1])?.[0]||a.label
   mark(a.kind,name,a.pos,{id:a.id,uncertain:a.uncertain})
   messages.push((a.uncertain?'疑似':'')+labels[kinds.indexOf(a.kind)]+' · '+name)
 }
 const brick=realtime.brickReport(map,raw,run.pins.has('brick'))
 if(brick){
   const name=brick.slice(2),p=map.places.find(p=>p[0]===name)
   if(p){mark('brick',name,p.slice(1,3),{stage:'有砖'});messages.push('曼德尔砖 · '+name)}
 }
 const prev=run.population
 const p=run.population=run.tally.view(run.intel).population
 if(!messages.length){
   if(asking||info.events.length||manual||p.audit.pendingBoxes!==prev?.audit.pendingBoxes||prev.dead!==p.dead||prev.exits!==p.exits||String(prev.enemies)!==String(p.enemies)){
     messages.push([p.dead==null?'':'死亡 '+p.dead+' 人',p.exits==null?'':'撤离 '+p.exits+' 人',p.audit.pendingBoxes?p.audit.pendingBoxes+' 盒待确认':'',p.enemies?'敌人估算 '+range(p.enemies)+' 人':''].filter(Boolean).join(' · '))
   }else if(parsed.facts.length||extra.length)messages.push('已记录战况')
   else messages.push('仅记入历史，可点图补标')
 }
 e.feedback=messages.filter(Boolean).join(' · ')
}
function tally(r){
 const {population:p,mode}=projectRound(r)
 return {dead:p.dead,exit:p.exits,boxes:p.audit.pendingBoxes,open:mode.openingRange,rest:p.enemies?range(p.enemies)+' 人':'待核',basis:p.basis,own:p.ownRange?range(p.ownRange)+' 人':'待核'}
}
function doors(r){
 const run=projectRound(r)
 return Object.values(run.memory.state.facilities).filter(f=>!f.withdrawn).map(f=>{
   const elapsed=f.capturedAt-r.created
   const opening=run.map.id==='space-base'&&f.key==='东吊'&&f.open&&!f.friendly&&f.pin?.length===2&&elapsed>=0&&elapsed<120000
   return {...f,opening,t:f.capturedAt,i:run.ids.get(f.sourceId)}
 }).filter(f=>age(f)<Math.min(periods[s.ttl],f.opening?Infinity:120))
}
function signals(r){
 const all=Array.from(projectRound(r).pins.values())
 return all.filter(x=>['brick','team'].includes(x.k)).concat(all.filter(x=>!['brick','team'].includes(x.k)&&age(x)<periods[s.ttl]).slice(-caps[s.limit]))
}
function adviceFor(r){
 const run=projectRound(r)
 const active=signals(r).map(x=>({...x,kind:x.k,label:x.name,age:age(x)})).filter(p=>p.kind==='team'||(threats.includes(p.kind)&&p.age<45&&!p.uncertain))
 const team=active.find(p=>p.kind==='team'),g=tactical.goals[r.goal]
 const a=!team||team.age>=tactical.TEAM_STALE_SECONDS?tactical.staleTeamAdvice(team,g):
 tactical.coachAdvice(active,run.map,g,run.memory.progress(),run.memory.context(active,'下一步怎么做'))
 return [a.now,a.next,a.fallback]
}
function startRound(){
 if(s.match)archiveRound()
 s.recent=mapId;s.done=true
 s.match={i:mapId,mode,members,goal,id:crypto.randomUUID(),created:Date.now(),events:[]}
 zoom=false;focusPos=null;historyOpen=true
 save();go('continue')
}
function textOf(e){return e.text+(e.feedback?'　'+e.feedback:'')}
function undoAt(i){
 const r=s.match,e=r.events[i]
 if(!e||e.undo)return
 e.undo=true;runs.delete(r);projectRound(r);save();liveView(true);note('已撤回，本局统计已更新')
}
function parseReport(t){
 if(t==='撤回')return go('undo')
 if(!t)return note('请输入报点')
 logEvent(null,t)
}
function logEvent(manual,text=manualText(manual)){
 const r=s.match
 if(/sk-[a-z0-9_-]{12,}/i.test(text))return note('请勿输入密钥')
 const e={...manual,manual,text,t:Math.max(Date.now(),(r.events.at(-1)?.t||r.created)+1)}
 r.events.push(e)
 try{projectRound(r)}catch(err){r.events.pop();runs.delete(r);note('未能处理，请分句重试');throw err}
 save();liveView(false);if(e.feedback)note(e.feedback)
}

function entries(r,readonly=false){return r.events.map((e,i)=>btn(readonly?'noop':'entry:'+i,'<time>'+stamp(e.t)+'</time><i></i><span>'+esc(textOf(e))+(e.undo?' · 已撤回':'')+'</span>'+(readonly?'':icon('forward',14)),'entry '+(e.undo?'dim':e.k==='team'?'mint':threats.includes(e.k)?'warn':''),readonly?'disabled':'')).reverse().join('')||'<p>本局暂无报点</p>'}
function liveView(keep=false){
 const r=s.match,m=maps[r.i],y=keep?$('feed')?.scrollTop||0:0
 const side=last(r,['brick','clear']),a=adviceFor(r)
const source='文字报点'
 app.innerHTML='<section class="split"><div class="chart"><canvas id="chart" aria-label="对局地图"></canvas><div class="hud"><b>'+m.name+'</b><small>'+r.mode+'</small><time id="timer"></time>'+btn('controls',icon('balanced',23),'','aria-label="对局控制"')+'</div><div class="tools">'+btn('riskQuick',icon('alert',19)+'危险区域',s.risk?'risk':'','aria-pressed="'+s.risk+'"')+btn('report',icon('pin',19)+'报点','mint')+btn('zoom',icon(zoom?'shrink':'expand',19)+(zoom?'全图':'放大'))+'</div></div>'+
 '<section class="col panel"><div class="bar"><b class="mint">'+icon('book',17)+'战术助手</b><small>本地 · '+source+'</small>'+'</div>'+
 '<div class="scroll" id="feed">'+
 '<div id="guide"><h2 class="advice">'+esc(a[0])+'</h2><p><small>继续条件</small>'+esc(a[1])+'</p><p><small>退路</small>'+esc(a[2])+'</p></div>'+
 (side?row('brick',icon('loot',16)+'曼德尔砖',esc(side.name+' '+(side.stage||'无砖'))):'')+stats(r)+
 '<div class="bar">'+btn('history',icon('history',17)+'历史报点 · '+r.events.length+' 条'+icon(historyOpen?'up':'down',15))+btn('basis','估算依据 '+icon('info',15))+'</div>'+(historyOpen?entries(r):'')+'</div>'+
 seg('changeGoal',goals.map((n,i)=>icon(['balanced','target','loot','exit'][i],17)+n),r.goal,'tabs')+'</section></section>'
 $('feed').scrollTop=y;mountChart()
}
function report(){
 const m=maps[s.match.i],o=m.places[0].name
 popup('新增报点','<p>输入短句或点选。仅使用本机规则。</p><input enterkeyhint="send" autocomplete="off" id="reportText" maxlength="80" placeholder="例：我在'+o+'"><div class="grid">'+btn('quick:0','我在'+o)+btn('quick:1',m.places[1].name+'有枪声')+btn('quick:2','看到6盒')+btn('quick:3','死3个')+btn('quick:4','是GTI盒')+btn('quick:5','又死3个')+'</div>'+btn('post','提交报点 '+icon('right',18),'primary')+row('place','选择地点与类型','','pin')+row('count','补报 / 纠正人数','','balanced')+(!s.match.i?row('brick','曼德尔砖','','loot'):'')+btn('undo','撤回上一条','fill link'))
 $('reportText').onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){sheet.close();go('post')}}
}
function choosePlace(p){
 focusPoint=p
 popup(esc(p.name)+' · 标记类型','<div class="grid">'+labels.slice(0,7).map((n,i)=>btn('mark:'+i,n)).join('')+btn('mark:2:1','疑似脚步')+'</div><p>疑似报点使用虚线图标，不生成危险区域。</p>','report')
}
let lastFeed=0
function controls(){
 if(screenName==='play')lastFeed=$('feed')?.scrollTop||0
 const top=$('manage')?.scrollTop||0
 screenName='controls'
 const r=s.match,m=maps[r.i]
 app.innerHTML='<div class="col oled">'+head('对局控制','backGame','<time id="ctimer">'+duration(Date.now()-r.created)+'</time>')+
 '<div class="scroll" id="manage"><div class="controlGrid">'+
 '<div class="mission"><img alt="" src="'+m.hd+'"><div class="context"><div class="brow">'+icon('live',17)+'文字报点'+'</div><h2>'+m.name+'</h2><div>'+r.mode+'　·　我方 '+r.members+' 人　·　'+goals[r.goal]+'</div></div></div>'+
 '<div class="controlRows">'+row('display','显示与交互',s.style?'详细':'极简','display')+row('audio','收音设置',inputs[s.mic],'live')+row('network','连接诊断','本机运行','net')+
 row('switch','换地图 / 新一局','','map')+row('home','保留对局，返回首页','','history')+'</div></div></div>'+
 '<footer>'+btn('backGame',icon('play')+'继续对局','primary')+btn('end',icon('exit')+'结束对局','warn')+'</footer></div>'
 $('manage').scrollTop=top
}
actions.backGame=()=>{go('continue');$('feed').scrollTop=lastFeed}
function day(t){const d=new Date(t);return d.getFullYear()+' / '+String(d.getMonth()+1).padStart(2,'0')+' / '+String(d.getDate()).padStart(2,'0')}
function historyList(){
 screenName='archive'
 let prev=''
 app.innerHTML=head('历史复盘','home','<small>'+s.archive.length+' 局</small>')+'<div class="scroll pad">'+
 (s.archive.map((r,i)=>{
 const date=day(r.created),subtitle=prev!==date?'<div class="brow date">'+date+'</div>':''
 prev=date
 return subtitle+btn('recap:'+i,'<img alt="" src="'+maps[r.i].hd+'"><span><b>'+maps[r.i].name+'</b>　'+r.mode+
 '<small>'+stamp(r.created).slice(0,5)+'　·　'+goals[r.goal]+'　·　'+r.events.length+' 条报点'+'</small></span>'+icon('forward',17),'round')
 }).join('')||'<div class="empty">'+icon('history',38)+'<h2>还没有结束的对局</h2><p>结束对局后，可以在这里回看战况和报点。</p>'+btn('home','返回首页','link')+'</div>')+'</div>'
}
let reviewRound,reviewIndex
function summary(i,finished=false){
 const r=s.archive[i]
 if(!r)return historyList()
 screenName='recap';reviewRound=r
 const m=maps[r.i],count=r.events.length
 app.innerHTML=head('对局复盘',finished?'home':'review',btn(finished?'review':'home',finished?'历史复盘':'首页','link'))+
 '<section class="playback"><div class="still"><div class="replayMap"><img src="'+m.hd+'" alt=""><div id="track"></div></div><div class="caption"><b>'+m.name+' · '+r.mode+'</b><small>'+day(r.created)+'　'+stamp(r.created)+'</small></div></div>'+
 '<div class="col pad"><div class="bar meta"><small>'+goals[r.goal]+' · 我方 '+r.members+' 人</small><small>'+(r.ended?'用时 '+duration(r.ended-r.created):'历史记录')+'</small></div>'+stats(r)+
 '<div class="bar navEvents">'+btn('prevEvent',icon('back'),'','aria-label="上一条"')+'<b id="counter"></b>'+btn('nextEvent',icon('forward'),'','aria-label="下一条"')+'</div>'+
 '<div class="scroll" id="events">'+(r.events.map((e,n)=>btn('timeline:'+n,'<time>'+stamp(e.t)+'</time><i></i><span>'+esc(textOf(e))+(e.undo?' · 已撤回':'')+'</span>','entry '+(e.undo?'dim':e.k==='team'?'mint':threats.includes(e.k)?'warn':''))).join('')||'<p>本局没有报点</p>')+'</div></div></section>'+
 '<footer>'+btn('start','再开一局','primary')+'</footer>'
 selectEvent(Math.max(0,count-1))
}
function selectEvent(n){
 const r=reviewRound,total=r.events.length
 reviewIndex=+n
 const e=r.events[n],v=maps[r.i].view
 $('counter').textContent='报点回放　'+(total?Number(n)+1:0)+' / '+total
 for(const [a,d] of [['prevEvent',n<=0],['nextEvent',n>=total-1]])app.querySelector('[data-a="'+a+'"]').disabled=d
 $('track').innerHTML=e?.pos&&!e.undo?'<i class="replayPin '+(threats.includes(e.k)?'warn':'mint')+'" style="left:'+(50+100*(e.pos[0]-v.cx)/v.span)+'%;top:'+(50+100*(e.pos[1]-v.cy)/v.span)+'%">'+icon('target',28)+'</i>':''
 const items=$('events').children
 for(let i=0;i<total;i++)items[i].classList.toggle('selected',i===+n)
 if(total)items[n].scrollIntoView({block:'nearest'})
}
Object.assign(actions,{timeline:selectEvent,prevEvent:()=>selectEvent(reviewIndex-1),nextEvent:()=>selectEvent(reviewIndex+1),recap:i=>summary(+i)})

Object.assign(actions,{
 controls,report,history:()=>{historyOpen=!historyOpen;liveView(true)},
 switch:()=>{changing=true;go('start')},
 changeGoal:i=>{s.match.goal=+i;save();liveView(false)},
 end:()=>popup('结束当前对局？','<p>存入历史复盘。开始新局后将重新统计。</p>'+btn('finishGame','确认结束','primary')+btn('close','继续对局','fill')),
 finishGame:()=>{archiveRound();s.match=null;save();summary(0,true)},
 riskQuick:()=>{s.risk=!s.risk;save();liveView(true);note(s.risk?'危险区域为推演范围，点图标查看依据':'已隐藏危险区域')},
 zoom:()=>{zoom=!zoom;focusPos=zoom?last(s.match,['team'])?.pos:null;liveView(true)},
 basis:()=>{const r=s.match,v=tally(r);popup('估算依据',info('开局估算',range(v.open)+' 人')+info('我方',v.own)+info('已死亡',v.dead??'未上报')+info('已撤离',v.exit??'未上报')+info('剩余敌人估算',v.rest)+'<p>'+esc(v.basis)+'。灰色括号为待确认盒数，不计入死亡。</p>'+btn('count','补报或纠正人数','primary'))},
 entry:i=>{const e=s.match.events[i];popup('报点详情','<h2>'+esc(textOf(e))+'</h2><p>'+stamp(e.t)+' · '+(e.undo?'已撤回':reportAgeText(age(e)))+'</p>'+(e.uncertain?'<p>仅为疑似情报。</p>':threats.includes(e.k)?'<p>危险区域根据报点位置和时间推演，不等同于当前敌人位置。</p>':'')+(e.pos?btn('locate:'+i,'地图定位','primary'):'')+(!e.undo?btn('undo:'+i,'撤回这条报点','fill warn'):''))},
 locate:i=>{zoom=true;focusPos=s.match.events[i].pos;liveView(true);note('已定位到历史区域')},
 undo:i=>{const k=i??s.match.events.findLastIndex(e=>!e.undo);if(k<0)return note('暂无可撤回记录');undoAt(k)},
 post:()=>parseReport($('reportText').value.trim()),quick:i=>parseReport(sheet.querySelectorAll('.grid button')[i].textContent),
 place:()=>popup('选择报点位置','<div class="grid">'+maps[s.match.i].places.map((p,i)=>btn('point:'+i,p.name)).join('')+'</div>','report'),
 point:i=>choosePlace(maps[s.match.i].places[i]),mark:(i,u)=>logEvent({name:focusPoint.name,pos:focusPoint.pos,k:kinds[i],uncertain:!!u}),
 count:()=>popup('人数记录','<select id="ck"><option value="dead">已死亡人数</option><option value="exit">已撤离人数</option><option value="boxes">待确认盒数</option></select><input id="cn" type="number" min="0" max="99" value="3"><div class="grid">'+btn('addCount','新增人数')+btn('addCount:1','纠正总数')+'</div><p>待确认盒数仅可新增，误报请从历史撤回。</p>','report'),
 addCount:t=>{const k=$('ck').value,num=$('cn').valueAsNumber;if(!Number.isInteger(num)||num<0||num>99||k==='boxes'&&(t||!num))return note('请检查数量和记录类型');logEvent({k,num,total:!!t,name:t?'总共':'新增'})},
 brick:()=>popup('曼德尔砖','<select id="brickPos"><option value="">位置未知</option>'+maps[0].places.map((p,i)=>'<option value="'+i+'">'+p.name+'</option>').join('')+'</select><div class="grid">'+['有砖','破译中','破译 60%','已破译','无砖'].map((n,i)=>btn('setBrick:'+i,n)).join('')+'</div>'),
 setBrick:i=>{const p=maps[0].places[$('brickPos').value];logEvent({name:i==4?'':p?.name||'位置未知',pos:i==4?null:p?.pos,k:i==4?'clear':'brick',stage:['有砖','破译中','破译 60%','已破译','无砖'][i]})}
})
 const riskTile=document.createElement('canvas'), N=160;
 riskTile.width=riskTile.height=N;
 const riskCtx=riskTile.getContext('2d'), pixels=riskCtx.createImageData(N,N);
 const signalWeight={danger:1,seen:1,steps:.88,shot:.77,opening:.68};
 let riskKey='';
 function shackle(ctx,x,y,open,color){
   ctx.save();ctx.translate(x,y);ctx.lineWidth=2.1;ctx.lineCap='round';ctx.strokeStyle=color;
   ctx.beginPath();ctx.moveTo(-5,-1);ctx.lineTo(-5,-5);ctx.arc(0,-5,5,Math.PI,2*Math.PI);
   ctx.lineTo(5,open?-5:-1);ctx.stroke();ctx.beginPath();ctx.roundRect(-8,-1,16,11,2);ctx.stroke();
   ctx.fillStyle=color;ctx.fillRect(-1.2,2,2.4,5);ctx.restore();
 }
function drawRanges(g,c,r,pins,proj,scale,w,h){
 const signals=pins.map(({e})=>({...e,kind:e.k,age:age(e)})).filter(e=>!e.uncertain&&threats.includes(e.kind))
 const door=doors(r).find(x=>x.opening)
 if(door&&!signals.some(x=>pinKey(x.pos)===pinKey(door.pin)))signals.push({pos:door.pin,age:age(door),kind:'opening'})
 c.dataset.riskCount=s.risk?signals.length:0
 if(s.risk&&signals.length){
   const side=Math.max(w,h),v={span:side/scale},period=periods[s.ttl],project=p=>proj(p).map(x=>x*N/side)
   const key=JSON.stringify([r.id,period,v.span,w,h,signals.map(m=>[m.kind,proj(m.pos),m.age])])
   if(key!==riskKey){
     const buf=pixels.data;buf.fill(0)
          for(const m of signals){
       const [x,y]=project(m.pos,v,N),t=Math.floor(m.age);
       // Radii are visual atlas units. Expand near the source and soften as the report ages.
       const r=(m.kind==='steps'?31:m.kind==='shot'?37:39)+Math.min(t,33)*.84;
       const radius=r*N/v.span, strength=signalWeight[m.kind]*(1-.56*t/period)*Math.min(1,(period-t)/Math.min(10,period*.15));
       for(let j=Math.max(0,Math.floor(y-radius));j<Math.min(N,y+radius);j++){
         for(let i=Math.max(0,Math.floor(x-radius));i<Math.min(N,x+radius);i++){
           const d2=((i+.5-x)**2+(j+.5-y)**2)/(radius*radius);
           if(d2>=1)continue;
           const k=(j*N+i)*4, w=strength*(1-d2)**1.65;
           const alpha=Math.round(166*w);
           if(alpha<=buf[k+3])continue;
           buf[k]=255;buf[k+1]=86-46*w;buf[k+2]=65-20*w;buf[k+3]=alpha;
         }
       }
     }
     riskCtx.putImageData(pixels,0,0);riskKey=key
   }
   g.drawImage(riskTile,0,0,side,side)
 }
}
function drawDoors(g,c,r,proj,w,h){
 const items=doors(r)
 c.dataset.facilities=JSON.stringify(items.map(d=>[d.key,d.open]))
 let row=0
 for(const d of items){
   const [x0,y0]=d.pin?proj(d.pin):[0,0]
   const inside=d.pin&&x0>12&&x0<w-12&&y0>48&&y0<h-48
   const [x,y]=inside?[x0,y0]:[21,60+row++*24]
   const color=age(d)>=45?'#b8c8cd':d.open?'#63f4d7':'#ffb586'
   const label=d.name+(d.open?'已开':'已关')+(d.pin?'':d.place?' · 区域':' · 位置待核')
   const width=g.measureText(label).width+10
   const tx=x+width+15<w?x+13:x-13-width
   g.fillStyle='#051013ee';g.fillRect(tx,y-10,width,20)
   g.fillStyle=color;g.fillText(label,tx+width/2,y)
   shackle(g,x,y,d.open,color)
   hit.push({x,y,a:'entry:'+d.i},{x:tx+width/2,y,a:'entry:'+d.i})
 }
}

const probe=document.createElement('canvas').getContext('2d')
let currentLayer=0,point=0,query='',hit=[],details=false,dtab=0
const images=new Map()
const layers=()=>mapId===0?['常用','出生点','编号','大红']:['常用点位','大红']
const isRed=()=>currentLayer===layers().length-1
function places(){
 const m=maps[mapId],data=studyById[m.id]
 if(isRed())return data.red.map(([name,pos,items])=>({name,pos,items}))
 if(!currentLayer)return data.common
 return m.space[['','spawn','official'][currentLayer]]
}
function studyStart(){screenName='study';currentLayer=point=dtab=0;details=false;query='';zoom=false;book()}
function book(){
 const m=maps[mapId],items=places(),p=items[point],red=isRed(),dock=!mapId&&p.name==='码头'
 focusPos=p.pos
 let rows=red?p.items:[]
 if(dock)rows=[dockMenuData.red,dockMenuData.containers,dockMenuData.loose.concat(dockMenuData.card),dockMenuData.boss][dtab]
 const more=dock||red
 
 app.innerHTML='<section class="split study"><div class="chart"><canvas id="chart" aria-label="熟图地图"></canvas><div class="hud">'+btn('study',icon('back'))+'<b>'+m.name+'</b><time>熟图</time>'+btn('atlasZoom',icon(zoom?'shrink':'expand'))+'</div><div class="tools">'+btn('home','首页')+btn('atlasZoom',zoom?'返回全图':'放大点位')+'</div></div>'+
 '<div class="col panel">'+seg('layer',layers(),currentLayer)+'<div class="scroll" id="library"><div class="bar"><b class="'+(red?'red':'mint')+'">'+esc(p.name)+'</b>'+(more?btn('more',details?'收起详情':'展开详情','link'):btn('layer:'+(layers().length-1),'大红物资','red'))+'</div>'+
 (more&&details?(dock?seg('dockTab',['大红线索','容器','散落','首领'],dtab):'')+rows.map(([item,where])=>info('<span class="'+(red?'red':'mint')+'">'+esc(item)+'</span>',esc(where))).join('')+'<p>攻略参考 · 标记为区域位置，具体刷新随机。</p>':'')+
 (!red?'<p>'+esc([p.area,p.desc,...(p.aliases||[])].filter((n,i,a)=>n&&a.indexOf(n)===i).join(' · '))+'</p>':'')+
 (red?btn('search',icon('target')+'按物资找','fill link'):'')+items.map((item,i)=>btn('loc:'+i,String(i+1).padStart(2,'0')+'　'+esc(item.name)+'<small>'+(red?item.items.length+' 条线索':esc(item.area||''))+'</small>','row '+(i===point?'on':''))).join('')+'</div></div></section>'
 mountChart()
}
function search(){
 const items=places()
 popup('按物资找','<input id="query" placeholder="输入物资名称，如显卡"><div id="results"></div>')
 const list=()=>{$('results').innerHTML=items.flatMap((p,i)=>p.items.filter(x=>x[0].includes($('query').value.trim())).map(([a,b])=>row('loc:'+i,esc(a),esc(p.name+' · '+b)))).join('')||'<p>未找到对应物资记录</p>'}
 $('query').oninput=list;list()
}
Object.assign(actions,{
 layer:i=>{currentLayer=+i;point=dtab=0;zoom=details=false;book()},
 loc:i=>{point=+i;dtab=0;details=true;zoom=true;book()},
 atlasZoom:()=>{zoom=!zoom;book()},more:()=>{details=!details;book()},dockTab:i=>{dtab=+i;book()},search
})
const observer=new ResizeObserver(()=>paint())
let prior=null
function mountChart(){
 if(prior)observer.unobserve(prior)
 const canvas=prior=$('chart');observer.observe(canvas)
 canvas.onclick=ev=>{
 const b=canvas.getBoundingClientRect(),x=ev.clientX-b.left,y=ev.clientY-b.top
 const dist=h=>Math.hypot(h.x-x,h.y-y)
 const near=hit.slice().sort((a,b)=>dist(a)-dist(b))[0]
 if(near&&dist(near)<23)return go(near.a)
 if(screenName==='study')return
 const pos=canvas.inverse?.(x,y)
 if(pos)choosePlace({name:'自选位置',pos})
 }
 paint()
}
function paint(){
 const c=$('chart');if(!c)return;hit=[]
 if(!["study","play"].includes(screenName))return;const study=screenName==='study',r=s.match,m=maps[study?mapId:r.i],v=m.view
 let img=images.get(m.id)
 if(!img){img=new Image;images.set(m.id,img);img.onload=paint;img.src=m.hd}
 if(!img.naturalWidth)return
 const w=c.clientWidth,h=c.clientHeight,dpr=Math.min(devicePixelRatio||1,3)
 if(!w||!h)return
 const g=c.getContext('2d')
 c.width=w*dpr;c.height=h*dpr;g.scale(dpr,dpr);hit=[]
 const focus=zoom?focusPos||[m.district.cx,m.district.cy]:[v.cx,v.cy]
 const span=zoom?m.district.span:v.span,side=Math.min(w,h*1.13),scale=side/span
 const proj=([a,b])=>[(a-focus[0])*scale+w/2,(b-focus[1])*scale+h/2]
 c.inverse=(x,y)=>{const a=(x-w/2)/scale+focus[0],b=(y-h/2)/scale+focus[1];return Math.max(Math.abs(a-v.cx),Math.abs(b-v.cy))<=v.span/2?[a,b]:null}
 const [left,top]=proj([v.cx-v.span/2,v.cy-v.span/2])
 g.drawImage(img,left,top,v.span*scale,v.span*scale)
 if(study){
 const ps=places()
 for(const i of [...ps.keys()].filter(i=>i!==point).concat(point)){
 const p=ps[i];if(!p.pos)continue
 const [x,y]=proj(p.pos),on=i===point,color=isRed()?'#ff887e':'#63f4d7'
 hit.push({x,y,a:'loc:'+i})
 g.beginPath();g.arc(x,y,on?15:10,0,Math.PI*2);g.fillStyle=on?color:'#081115ef';g.fill();g.strokeStyle=on?'white':color;g.lineWidth=on?2:1;g.stroke()
 g.textAlign='center';g.textBaseline='middle';g.fillStyle=on?'#050e12':color;g.font=(on?'bold 14':'11')+'px sans-serif';g.fillText(i+1,x,y)
 }
 return
 }
 $('timer').textContent=duration(Date.now()-r.created)
 const signalsNow=signals(r),ttl=periods[s.ttl]
c.dataset.pins=JSON.stringify(signalsNow.map(e=>[e.k,e.name,e.i]));
 const pins=signalsNow.map(e=>{const [x,y]=proj(e.pos);return {e,x,y}})
 const taken=[],off=[]
drawRanges(g,c,r,pins,proj,scale,w,h)
 for(const pin of pins.reverse()){
 let {e,x,y}=pin
 if(x<15||x>w-15||y<47||y>h-46){off.push(e);continue}
 const a='entry:'+e.i
 const same=hit.filter(q=>Math.hypot(q.x-x,q.y-y)<35)
 if(same.length){x+=(x<w/2?1:-1)*38}
 hit.push({x,y,a})
 let k=e.k,isBrick=k==='brick'
 if(isBrick)WingmanC.shapes.brick='M6.5 2H17.5L19 6 16.5 22H7.5L5 6Z M5.5 6.36 12 11 18.5 6.36 M12 11V22'
 const timed=k!=='team'&&!isBrick,ageSec=age(e)
 const factor=Math.min(.98,w/405)
 g.save();g.scale(factor,factor)
 const relX=x/factor,relY=y/factor,dir=k==='team'&&relX>96?-1:x<w*.53?1:-1
 const label=k==='team'?'我方 · '+e.name:e.name+(isBrick?e.stage:WingmanC.names[k]||'')
 const targetX=Math.min(465,w/factor-4)
 const dy=relY>h/factor*.56? -28:28
 const dx=k==='team'&&dir<0?-21:dir>0?Math.min(25,targetX-relX-174):Math.max(-25,174-relX)
 const opt={kind:k,x:relX,y:relY,label,side:dir>0?'right':'left',dx,dy:k==='team'&&relY>102?-30:dy,uncertain:e.uncertain,age:ageSec,remaining:timed?ttl-ageSec:undefined,color:isBrick&&e.stage==='已破译'?'#63F4D7':undefined}
 const blocks=taken.concat(pins.map(z=>[z.x-15,z.y-15,30,30]))
 function available(l){
 if(!l)return true
 const X=l.x*factor,Y=l.y*factor,W=l.w*factor,H=l.h*factor
 return X>=3&&X+W<=w-3&&Y>39&&Y+H<h-49&&!blocks.some(([x0,y0,bw,bh])=>X+W+2>x0&&X<x0+bw+2&&Y+H+1>y0&&Y<y0+bh+1)
 }
 let style='simple'
 if(s.style){
 const variants=[opt]
 for(const d of [25,-25,49,-49,70,-70]){
 for(const offset of [22,-22,-50,50,0])variants.push({...opt,side:offset<0?'left':'right',dx:offset,dy:d,align:offset===0?'center':null})
 }
 const best=variants.find(o=>available(WingmanC.draw(probe,o,'detail')?.label))
 if(best){Object.assign(opt,best);style='detail'}
 }
 if(style==='simple'&&!available(WingmanC.draw(probe,opt,'simple')?.label))opt.remaining=undefined
 const info=WingmanC.draw(g,opt,style)
 g.restore()
 const l=info?.label
 if(l)taken.push([l.x*factor,l.y*factor,l.w*factor,l.h*factor])
 taken.push([x-23,y-23,46,46])
 }
 g.font='500 12px "Microsoft YaHei",sans-serif';g.textAlign='center';g.textBaseline='middle'
 for(const p of m.places.filter(x=>x.show!==false)){
 const [x,y]=proj(p.pos),b=g.measureText(p.name).width+10
 if(x<b/2||x>w-b/2||y<67||y>h-64||taken.some(([a,c,d,f])=>x+b/2+4>a&&x-b/2-4<a+d&&y+13>c&&y-13<c+f))continue
 taken.push([x-b/2,y-10,b,20]);g.fillStyle='#030b0edb';g.fillRect(x-b/2,y-10,b,20);g.fillStyle='#dce8e9';g.fillText(p.name,x,y)
 if(taken.length>12)break
 }
 drawDoors(g,c,r,proj,w,h);if(off.length){
 const label='↗ 区外 '+off.slice(0,2).map(e=>e.name).join(' · ')+(off.length>2?' 等 '+off.length+' 条':'')
 g.fillStyle='#0a1115ed';g.fillRect(w/2-93,h-83,186,26);g.fillStyle='#ffb463';g.fillText(label,w/2,h-70)
 hit.push({x:w/2,y:h-70,a:'outside'})
 }
}
actions.outside=()=>{zoom=false;focusPos=null;liveView(true)}

if(s.match&&!s.parked)go('continue');else home(!s.done);setInterval(clockTick,1000);
new ResizeObserver(()=>{if(screenName==='recap')$('events')?.querySelector('.selected')?.scrollIntoView({block:'nearest'})}).observe(app)

})();