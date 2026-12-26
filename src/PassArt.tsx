import {useId,type RefObject} from 'react';
import Svg,{Circle,Defs,G,Line,LinearGradient,Path,Rect,Stop,Text} from 'react-native-svg';
import {questions,wrapPassText,type PassPage} from './dayPass';

const ink='#102843',blue='#0759B8';
function Viewpoint({scene}:{scene:PassPage['scene']}){
  const cool=scene==='city';
  const id='pass'+useId().replace(/[^a-z0-9]+/gi,'');
  return <>
    <Defs>
      <LinearGradient id={id} x1="0" y1="0.16" x2="1" y2="0.35">
        <Stop offset="0" stopColor={cool?'#17245C':scene==='lake'?'#053065':'#063C50'}/>
        <Stop offset="0.35" stopColor={cool?'#3C398C':scene==='lake'?'#165FA9':'#096D74'}/>
        <Stop offset="0.73" stopColor={cool?'#E58096':scene==='lake'?'#58BCEF':'#73C6AA'}/>
        <Stop offset="1" stopColor={cool?'#FFC692':scene==='lake'?'#FFE0AF':'#F8DF9C'}/>
      </LinearGradient>
    </Defs>
    <Rect width={390} height={170} fill={'url(#'+id+')'}/>
    <Circle cx={314} cy={69} r={55} fill="#FFF2BA" opacity=".15"/>
    <Circle cx={314} cy={69} r={37} fill="#FFF7C8"/>
    <Path d="M225 73l49 -1 30 2 34 -2 52 2v4l-114 -1zM200 87l68 -3 51 3 35 -1 36 2v3H213z" fill="#FFEBBD" opacity=".56"/>
    <Path d="M0 161L80 128 96 131 166 107 184 119 231 95 247 99 274 80 291 88 296 93 315 82 349 99 390 61V170H0Z"
      fill={cool?'#774E83':scene==='hill'?'#277F79':'#357EA8'} opacity=".72"/>
    <Path d="M0 166L146 140 199 118 213 121 225 109 252 112 277 100 300 107 325 99 351 120 390 89V170H0Z"
      fill={cool?'#493D82':scene==='hill'?'#0D5F61':'#265D8D'}/>
    <Path d="M0 148Q110 128 167 135T273 129L390 117V171H0Z" fill={cool?'#302965':scene==='hill'?'#054455':'#083765'}/>
    {scene==='city'?<G fill="#272D65">
      <Path d="M195 138V107H209V116H215V85L224 77L233 85V116H240V101H249V91H260V126H276V90H283V117H298V107H310V100H319V125H327V89H334V120H347V64H354V92H366V85H378V117H390V149Z"/>
      <Path d="M254 129L270 72 266 59 270 24 274 59 270 72 283 128H278L270 89 260 130Z"/>
      <Circle cx={270} cy={67} r={9}/><Circle cx={270} cy={102} r={14}/>
      <Path d="M314 120Q322 60 319 43L331 34L342 111Z"/>
      <Path d="M326 49L333 107M268 63L272 63M345 103V111M355 101V119" stroke="#FFA77A" strokeWidth={1.4}/>
    </G>:scene==='lake'?<G fill="#072F55">
      <Path d="M210 139L236 127 255 128 265 123 303 122 330 114 355 117 390 112V146Z"/>
      <Path d="M274 124L278 67H286L291 124Z"/>
      {[0,1,2,3].map((i)=><G key={i} transform={'translate(282 '+(70+i*14)+') scale('+(0.6+i*.17)+')'}>
        <Path d="M-30 0Q-18 3 0 -12Q18 3 30 0L23 5H-23Z"/>
        <Rect x={-15} y={4} width={30} height={9}/>
        <Path d="M-11 7H-5M-3 7H3M5 7H11" stroke="#FFD67F" strokeWidth={3}/>
      </G>)}
      <Path d="M282 44V64M240 129V113M232 119l8 -7 9 7" stroke="#072F55" strokeWidth={2}/>
    </G>:<Path d="M148 145Q204 122 217 93Q234 39 244 68Q248 54 254 70Q257 107 270 109Q286 110 295 84Q305 72 311 113Q332 141 349 75Q361 23 380 54L390 64V157Z" fill="#074454"/>}
    <Rect x={0} y={137} width={390} height={34} fill={cool?'#393D7B':scene==='hill'?'#0B7680':'#116A9D'}/>
    <Path d="M218 140H362L331 142H274L313 144L291 146L327 147L267 148L299 150L289 151L318 153H248L280 151H202L259 149L246 146H289Z" fill="#FFF1B0" opacity=".64"/>
    <Path d="M0 130Q76 127 140 150T390 154V172H0Z" fill={cool?'#172451':'#082F4F'}/>
    <Path d="M246 30q6 -1 9 5q1 -6 8 -8M226 42q5 -2 8 3q1 -5 5 -6" stroke="#193E60" strokeWidth={1.7} strokeLinecap="round" fill="none"/>
  </>;
}

export function passLayout(p:PassPage){
  let size=174;
  const rows=p.rows.map(row=>{
    const english=wrapPassText(row.name,17);
    const chinese=wrapPassText(row.pin,14.9);
    const y=size;
    size+=53+english.length*21+chinese.length*24;
    return {...row,y,english,chinese};
  });
  return {rows,height:size+128};
}

export function PassArt({value:p,inner,scale,zh}:{value:PassPage;zh:boolean;inner:RefObject<Svg|null>;scale:number}){
  const {rows,height}=passLayout(p);
  const date=new Intl.DateTimeFormat(zh?'zh-CN':'en-US',{weekday:'short',month:zh?'long':'short',day:'numeric',year:'numeric',timeZone:'UTC'})
    .format(new Date(p.date+'T12:00:00Z'));
  const phrase=questions[p.phrase],accent=p.scene==='hill'?'#066864':p.scene==='city'?'#6049B8':blue;
  const title=wrapPassText(p.title,12.8);
  return <Svg width={390*scale} height={height*scale} viewBox={'0 0 390 '+height} ref={inner}>
    <Rect width={390} height={height} fill="#FFFFFF"/>
    <Viewpoint scene={p.scene}/>
    <G fontFamily="Arial, sans-serif">
      <Rect x={21} y={17} rx={12} width={96} height={25} fill="white" fillOpacity=".92"/>
      <Text x={69} y={34} fill={ink} fontSize={13} fontWeight="bold" textAnchor="middle">{zh?'第 '+p.day+' / '+p.total+' 天':'DAY '+p.day+' / '+p.total}</Text>
      {p.pages>1&&<Text x={128} y={34} fontWeight="bold" fontSize={13} fill="white">{zh?'第 '+p.page+' / '+p.pages+' 张':'Part '+p.page+' of '+p.pages}</Text>}
      {title.map((line,i)=><Text key={i} x={20} y={title.length===1?84:67+23*i} fontWeight="bold" fontSize={title.length===1?Math.min(36,325/p.title.length):23} fill="white">{line}</Text>)}
      <Text x={22} y={114} fill="white" fontSize={18} fontWeight="bold">{p.local}</Text>
      <Text x={22} y={148} fontSize={16} fontWeight="bold" fill="#FFFFFF">{date}</Text>
      {rows.map((r,i)=><G key={i} transform={'translate(0 '+r.y+')'}>
        {!!i&&<Line x1={60} x2={368} y1={0} y2={0} stroke="#E0E7F0"/>}
        {i<rows.length-1&&<Line x1={34} x2={34} y1={34} y2={rows[i+1]!.y-r.y+18} stroke="#C1D3E6" strokeWidth={2.2} strokeDasharray="3 4"/>}
        <Circle cx={34} cy={29} r={15} fill={accent}/>
        <Text x={34} y={34} fill="#FFF" fontSize={14} textAnchor="middle" fontWeight="bold">{String(p.offset+i+1)}</Text>
        <Text x={60} y={32} fontSize={14} fontWeight="bold" fill={r.review?'#A2370B':accent}>{r.hint}</Text>
        {r.english.map((line,j)=><Text key={'e'+j} x={60} y={56+j*21} fontSize={17} fontWeight="bold" fill={ink}>{line}</Text>)}
        {r.chinese.map((line,j)=><Text key={'c'+j} x={60} y={62+r.english.length*21+j*24} fontSize={20} fontWeight="bold" fill={ink}>{line}</Text>)}
      </G>)}
      <G transform={'translate(0 '+(height-128)+')'}>
        <Rect x={17} y={6} width={356} height={75} rx={17} fill="#EEF5FC"/>
        <Text x={34} y={34} fontSize={15.5} fill={accent} fontWeight="bold">{phrase[0]}</Text>
        <Text x={34} y={63} fontSize={21} fill={ink} fontWeight="bold">{phrase[1]}</Text>
        <Text x={20} y={109} fontSize={14} fontWeight="bold" fill={ink}>China Atlas</Text>
        <Text x={370} y={109} fontSize={12.5} textAnchor="end" fill="#465E79">{zh?'仅供参考 · 请核对入口和时间':'Plan only · Check gates and times'}</Text>
      </G>
    </G>
  </Svg>;
}
