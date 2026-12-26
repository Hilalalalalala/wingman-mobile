'use strict';
// Shared PCM/WAV and utterance segmentation. Audio stays in memory.
const voiceAudio=(()=>{
  const SAMPLE_RATE=16000,FRAME_SAMPLES=320;
  function wav(frames){
    const samples=frames.reduce((n,frame)=>n+frame.length,0);
    const buffer=new ArrayBuffer(44+samples*2),view=new DataView(buffer);
    function ascii(offset,text){for(let i=0;i<text.length;i++)view.setUint8(offset+i,text.charCodeAt(i))}
    ascii(0,'RIFF');view.setUint32(4,buffer.byteLength-8,true);ascii(8,'WAVE');ascii(12,'fmt ');
    view.setUint32(16,16,true);view.setUint16(20,1,true);view.setUint16(22,1,true);
    view.setUint32(24,SAMPLE_RATE,true);view.setUint32(28,SAMPLE_RATE*2,true);
    view.setUint16(32,2,true);view.setUint16(34,16,true);ascii(36,'data');view.setUint32(40,samples*2,true);
    let offset=44;
    for(const frame of frames)for(const value of frame){view.setInt16(offset,value,true);offset+=2}
    return buffer;
  }
  function level(frame){
    let sum=0;
    for(const sample of frame)sum+=(sample/32768)**2;
    return Math.sqrt(sum/frame.length);
  }
  function segmenter(onSegment){
    let pre=[],frames=[],speech=0,quiet=0,voiced=0,noise=.003,active=false;
    function finish(){
      if(active&&voiced>=5&&frames.length>=10)onSegment(wav(frames),frames.length*20);
      pre=[];frames=[];speech=quiet=voiced=0;active=false;
    }
    function push(frame){
      if(!(frame instanceof Int16Array)||frame.length!==FRAME_SAMPLES)return 0;
      const rms=level(frame),strong=rms>Math.max(.008,noise*3.1);
      if(!active&&!strong)noise=noise*.98+rms*.02;
      if(!active){
        pre.push(frame);if(pre.length>12)pre.shift();
        speech=strong?speech+1:0;
        if(speech>=3){frames=pre;pre=[];active=true;voiced=speech;quiet=0}
      }else{
        frames.push(frame);
        if(strong){voiced++;quiet=0}else quiet++;
        // About 320 ms of silence completes a report. Hard cap limits delay.
        if(quiet>=16||frames.length>=350)finish();
      }
      return rms;
    }
    return {push,flush:finish,listening:()=>active};
  }
  function annotateSelf(text,insertions){
    return text.replace(/(^|[，。！？,!?])我(?=(?:现在|刚刚|已经)?(?:在|活在|到|走到|跑到|转到|进到|抵达|来到|进入|出生))/g,
      (match,punctuation,index)=>{
        insertions?.push(index+punctuation.length);
        return punctuation+'本人：我';
      });
  }
  // Only invert the speaker annotation, never spelling, punctuation or floor changes.
  function rawClause(raw,report,clause){
    if(typeof clause!=='string'||!clause||raw.includes(clause))return clause;
    const start=report.indexOf(clause);
    if(start<0||start!==report.lastIndexOf(clause))return null;
    const insertions=[];
    if(annotateSelf(raw,insertions)!==report)return null;
    const end=start+clause.length;
    let rawStart=start,rawEnd=end;
    const width='本人：'.length;
    for(const [index,offset] of insertions.entries()){
      const at=offset+index*width;
      if(start>at&&start<at+width||end>at&&end<at+width)return null;
      if(at+width<=start)rawStart-=width;
      if(at+width<=end)rawEnd-=width;
    }
    return raw.slice(rawStart,rawEnd);
  }
  function normalize(text,map,self=true){
    let value=String(text||'').trim().replace(/\s+/g,'');
    // Only fix recurrent, map-specific recognition spellings in report contexts.
    const reportTail='(?=(?:[一二三四五六七八九十123456789][楼层Ff])?(?:有|响|枪声|脚步|灭队|搜完|是我|没|没有|[，。！？,!?]|$))';
    if(map.id==='space-base')for(const [wrong,right] of [['中空调','中控桥'],['中空桥','中控桥'],['中控乔','中控桥'],['二元','二员'],['一元','一员'],['西达','西大']])
      value=value.replace(new RegExp(wrong+reportTail,'g'),right);
    const aliases=[...new Set(map.places.flatMap(([name,,,,names=[]])=>[name,...names]))].sort((a,b)=>b.length-a.length);
    const escape=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
    // ASR can insert punctuation inside a known place name. Join it only
    // immediately before an explicit report cue, then split adjacent reports
    // using the existing map-specific grammar.
    const evidenceTail='(?=(?:[一二三四五六七八九十123456789][楼层Ff])?(?:有枪声|有枪响|有脚步|枪声|脚步))';
    for(const place of aliases)for(let split=1;split<place.length;split++){
      value=value.replace(new RegExp(escape(place.slice(0,split))+'[，,、]'+escape(place.slice(split))+evidenceTail,'g'),place);
    }
    const places=aliases.map(escape).join('|');
    const floor='(?:[一二三四五六七八九十123456789][楼层Ff]|[Bb][1-5])?';
    value=value.replace(new RegExp('((?:我们|咱们|本人|我)(?:现在|刚刚|已经)?(?:活在|出生在|到了|走到|跑到|转到|进到|到达|抵达|来到|进入|在|到)(?:'+places+')'+floor+'(?:了)?)(?=(?:'+places+')(?:'+floor+')(?:有|响|脚步|枪声))','g'),'$1，');
    value=value.replace(new RegExp('((?:有脚步声|有脚步|有枪声|有枪响|脚步声|枪声|枪响|响了|搜完了|灭队了))(?=(?:'+places+')(?:'+floor+')(?:有|响|脚步|枪声))','g'),'$1，');
    if(self)value=annotateSelf(value);
    return value.slice(0,600);
  }
  return {SAMPLE_RATE,FRAME_SAMPLES,wav,segmenter,normalize,rawClause,level};
})();
if(typeof module!=='undefined')module.exports=voiceAudio;
