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
