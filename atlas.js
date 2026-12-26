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

