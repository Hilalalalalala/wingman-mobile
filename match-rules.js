'use strict';
// 国服「微光」赛季。限时入口按公告预计窗口，实际开放以客户端为准。
// 本局配置只在开局解析一次。回放旧局时不能用今天的限时窗口改写历史。
const matchRules=(()=>{
  // Historical estimates, not live totals. Freeze only when starting a new round.
  const openings=[
    {"mapId":"space-base","difficulty":"机密","openingRange":[16,19],"openingSource":"旧版航天机密统计","openingDate":"2025-08-02","openingConfidence":"低","openingVariant":null},
    {"mapId":"space-base","difficulty":"绝密","openingRange":[18,18],"openingSource":"用户指定航天绝密参考值","openingDate":"2026-12-23","openingConfidence":"用户指定估算","openingVariant":null},
    {"mapId":"zero-dam","difficulty":"普通","openingRange":[15,15],"openingSource":"旧版普坝约 15 人","openingDate":"2025-12-01","openingConfidence":"低","openingVariant":null},
    {"mapId":"zero-dam","difficulty":"机密","openingRange":[15,15],"openingSource":"旧版机密大坝约 15 人","openingDate":"2025-08-02","openingConfidence":"低","openingVariant":null},
    {"mapId":"longbow-valley","difficulty":"普通","openingRange":[18,24],"openingSource":"旧长弓两档参考，2.0 待核","openingDate":"2025-11-24","openingConfidence":"低","openingVariant":null},
    {"mapId":"longbow-valley","difficulty":"机密","openingRange":[21,30],"openingSource":"沿用旧版机密长弓，2.0 待核","openingDate":"2025-08-02","openingConfidence":"低","openingVariant":null},
    {"mapId":"brakkesh","difficulty":"机密","openingRange":[18,21],"openingSource":"旧巴克什同图代理，未分难度","openingDate":"2025-08-02","openingConfidence":"低","openingVariant":null},
    {"mapId":"brakkesh","difficulty":"绝密","openingRange":[18,21],"openingSource":"旧巴克什同图代理，未分难度","openingDate":"2025-08-02","openingConfidence":"低","openingVariant":null},
    {"mapId":"tide-prison","difficulty":"绝密","openingRange":[19,21],"openingSource":"监狱历史地图参考","openingDate":"2025-08-02","openingConfidence":"低","openingVariant":null},
    {"mapId":"az3","difficulty":"普通","openingRange":[20,24],"openingSource":"S10 普通和机密合并参考","openingDate":"2026-06-15","openingConfidence":"低","openingVariant":null},
    {"mapId":"az3","difficulty":"机密","openingRange":[20,24],"openingSource":"S10 普通和机密合并参考","openingDate":"2026-06-15","openingConfidence":"低","openingVariant":null},
    {"mapId":"az3","difficulty":"绝密","openingRange":[8,24],"openingSource":"S12 超临界约 8 队，每队 1–3 人推算","openingDate":"2026-11-17","openingConfidence":"低","openingVariant":"超临界","openingTeams":8}
  ];
  const catalog={
    'space-base':['机密','绝密'], 'zero-dam':['普通','机密'],
    'longbow-valley':['普通','机密'], brakkesh:['机密','绝密'],
    'tide-prison':['绝密'], az3:['普通','机密','绝密']
  };
  const criticalEnabled=true;
  const opens=Date.parse('2026-11-05T00:00:00+08:00'),closes=Date.parse('2027-01-21T02:00:00+08:00');
  function list(id,at=Date.now()){
    return (Object.hasOwn(catalog,id)?catalog[id]:[]).filter(d=>id!=='az3'||d!=='绝密'||criticalEnabled&&at>=opens&&at<closes);
  }
  function describe(mapId,difficulty){
    const d=Object.hasOwn(catalog,mapId)&&catalog[mapId].includes(difficulty)?difficulty:null;
    const variant=mapId==='az3'&&d==='绝密'?'超临界':null;
    const resourceProfile=mapId==='space-base'&&d?'航天静态参考 · '+d:'待核';
    const dropBag=mapId==='space-base'&&d?{capacity:d==='机密'?3:1,unit:'人',verified:false,source:'试车场历史攻略 2025-11 · 当季容量待核'}:null;
    const estimate=openings.find(r=>r.mapId===mapId&&r.difficulty===d&&r.openingVariant===variant);
    return {...(estimate&&{...estimate,openingRange:estimate.openingRange.slice()}),rulesVersion:"cn-20261223.2",mapId,difficulty:d,variant,label:d?(variant?'绝密 · 超临界':d):'旧局 · 难度待核',resourceProfile,dropBag};
  }
  function select(id,d,at){
    if(!list(id,at).includes(d))throw Error('难度不可用，请重新选择');
    return describe(id,d);
  }
  return {list,select,describe};
})();
if(typeof module!=='undefined')module.exports=matchRules;
else window.matchRules=matchRules;
