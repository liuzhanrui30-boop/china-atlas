import {useState} from 'react';
import {Pressable, StyleSheet, useWindowDimensions, View} from 'react-native';
import {displayDate, lastArrival, monthGrid, shiftMonth, tripRange} from './dates';
import {holidaysDuring} from './holidays';
import {useLanguage} from './language';
import {dateProblem, preferences, quieterStart, resize, selectDate, type Answers} from './planFlow';
import {nextDate, type Preferences} from './planner';
import {Button, Chip, common, IconButton, palette, radius, T} from './ui';

export function DateWarnings({form,change,editing,today}: {
  form: Preferences; change:(p: Preferences)=>void; editing:boolean; today:string;
}) {
  const zh=useLanguage()==='zh';
  const min=dateProblem(form);
  const past=form.start<today;
  const holidays=past ? [] : holidaysDuring(form.start,nextDate(form.start,form.days-1));
  const busy=holidays.find(h=>h.peak) ?? holidays[0];
  const later=busy ? quieterStart(form.start,form.days) : undefined;
  return <>
    {past && <T raw style={s.warning}>{editing ? zh?'这趟行程已开始。':'This trip starts in the past.' :
      zh?'请选择今天或之后的日期。':'Choose today or a future date.'}</T>}
    {min && <View style={s.alert}>
      <T raw kind="small" style={s.warning}>{zh?'这些城市至少需要 '+min+' 天。':'Allow at least '+min+' days for these cities.'}</T>
      <Button mode="plain" onPress={()=>change({...form,days:min,allocation:undefined})}>
        {zh?'调整为 '+min+' 天':'Use '+min+' days'}
      </Button>
    </View>}
    {!!busy && <View style={s.alert}>
      <T raw kind="small" style={s.warning}>{zh?'预计拥挤 · ':'Crowds likely · '}{busy.name[zh?1:0]}</T>
      {!!later && <Button mode="plain" onPress={()=>change({...form,start:later,flexible:false,month:undefined})}>
        {zh?'改为'+displayDate(later,'zh')+'出发':'Start '+displayDate(later,'en')}
      </Button>}
    </View>}
  </>;
}

export function PlanDates({answers:a,change,route,editing,today}: {
  answers:Answers; change:(a:Answers)=>void; route:boolean; editing:boolean; today:string;
}) {
  const lang=useLanguage(), zh=lang==='zh';
  const {width}=useWindowDimensions();
  const [view,setView]=useState(a.start ?? today);
  const end=a.start&&a.days?nextDate(a.start,a.days-1):undefined;
  const form=preferences(a,today);
  const first=editing?'2000-01-01':today;
  const choosingEnd=!route && !!a.start && !a.days;
  const last=choosingEnd ? nextDate(a.start!,29) : lastArrival;
  const choose=(value:string)=>{
    change(selectDate(a,value,route,today)); setView(value);
  };
  const count=(n:number)=>zh?n+' 天':n+(n===1?' day':' days');
  const prompt=choosingEnd ? zh?'选择离开日期，同一天可点两次':'Choose departure. Tap the same day for a day trip.' :
    zh?'选择抵达日期':'Choose arrival';
  const flexible=!!a.flexible;
  return <View style={common.stack}>
    <View style={common.wrap}>
      <Chip label={zh?'选择日期':'Pick dates'} selected={!flexible} onPress={()=>{
        if (flexible) change({...a,flexible:false,month:undefined,start:undefined,days:route?a.days:undefined});
      }}/>
      <Chip label={zh?'日期还没定':"I don't know yet"} selected={flexible} onPress={()=>{
        if (!flexible) change({...a,flexible:true,start:undefined});
      }}/>
    </View>
    {flexible ? <>
      <T raw kind="card">{zh?'出行月份（可选）':'Month (optional)'}</T>
      <View style={common.wrap}>{Array.from({length:12},(_,i)=>{
        const date=shiftMonth(today,i), key=date.slice(0,7);
        const label=zh?displayDate(date,lang,true):new Intl.DateTimeFormat('en-US',{month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(date+'T00:00Z'));
        return <Chip key={key} label={label} selected={key===a.month}
          onPress={()=>change({...a,month:key===a.month?undefined:key,start:undefined})}/>;
      })}</View>
      {!route && <>
        <T raw kind="card">{zh?'旅行天数':'Number of days'}</T>
        <View style={common.wrap}>{[3,5,7,10,14].map(n=>
          <Chip key={n} label={count(n)} selected={a.days===n} onPress={()=>change(resize(a,n,today))}/>)}</View>
        <View style={s.between}>
          <IconButton label={zh?'减少一天':'One day shorter'} name="minus" disabled={!a.days || a.days<=1}
            onPress={()=>change(resize(a,a.days!-1,today))}/>
          <T raw kind="card">{a.days ? count(a.days) : zh?'1 至 30 天':'1–30 days'}</T>
          <IconButton label={zh?'增加一天':'One day longer'} name="plus" disabled={a.days===30}
            onPress={()=>change(resize(a,(a.days??0)+1,today))}/>
        </View>
      </>}
      {form && <T raw kind="small">{zh?'暂按以下日期安排，可随时修改。':'Tentative dates. You can change them later.'} {tripRange(form.start,nextDate(form.start,form.days-1),lang)}</T>}
    </> : <>
      <View accessibilityLiveRegion="polite" style={{gap:4}}>
        {a.start && (end ? <T raw kind="card">{tripRange(a.start,end,lang)} · {count(a.days!)}</T> :
          <T raw kind="card">{displayDate(a.start,lang)} → …</T>)}
        <T raw kind="small">{end ? zh?'点选新的抵达日期即可重选。':'Pick a new arrival to change dates.' : prompt}</T>
      </View>
      <View style={[s.calendar,width<342 && {marginHorizontal:-12}]}>
        <View style={[s.between,{paddingHorizontal:6}]}>
          <IconButton label="Previous month" name="back" disabled={shiftMonth(view,0)<=shiftMonth(first,0)}
            onPress={()=>setView(shiftMonth(view,-1))}/>
          <T raw kind="card">{displayDate(view,lang,true)}</T>
          <IconButton label="Next month" name="chevron" disabled={shiftMonth(view,0)>=shiftMonth(last,0)}
            onPress={()=>setView(shiftMonth(view,1))}/>
        </View>
        <View style={s.grid}>
          {(zh?['日','一','二','三','四','五','六']:['Su','Mo','Tu','We','Th','Fr','Sa']).map(d=>
            <View key={d} style={[s.cell,{minHeight:28}]}><T raw kind="small">{d}</T></View>)}
          {monthGrid(view).map(date=>{
            if(date.slice(0,7)!==view.slice(0,7))return <View key={date} style={s.cell}/>;
            const disabled=date<first || date>last;
            const selected=date===a.start || date===end;
            const range=!!a.start && !!end && date>=a.start && date<=end;
            return <Pressable key={date} accessibilityRole="button" accessibilityLabel={displayDate(date,lang)} disabled={disabled}
              accessibilityState={{selected,disabled}} aria-pressed={selected} onPress={()=>choose(date)}
              style={({pressed})=>[s.cell,range&&{backgroundColor:palette.tint},pressed&&{opacity:.6}]}>
              <View style={[s.day,date===today&&{borderColor:palette.accent,borderWidth:1},selected&&{backgroundColor:palette.accentFill}]}>
                <T raw style={{color:selected?palette.onPhoto:disabled?palette.control:palette.ink}}>{Number(date.slice(-2))}</T>
              </View>
            </Pressable>;
          })}
        </View>
      </View>
      <View style={common.wrap}>
        <Button mode="plain" onPress={()=>{setView(today);change({...a,start:undefined,days:route?a.days:undefined})}}>
          {zh?'重选日期':'Reset dates'}
        </Button>
        {!choosingEnd && <Button mode="plain" disabled={shiftMonth(view,12)>lastArrival}
          onPress={()=>setView(shiftMonth(view,12))}>{zh?'下一年':'Next year'}</Button>}
      </View>
      {!route && <T raw kind="small">{zh?'按中国当地时间，含首尾两天，最多 30 天。':'Up to 30 days, including arrival and departure. China time.'}</T>}
    </>}
    {form && <DateWarnings {...{form,today,editing}} change={p=>{
      setView(p.start);
      change({...a,start:p.start,days:p.days,flexible:p.flexible,month:p.month,allocation:p.allocation});
    }}/>}
  </View>;
}

const s=StyleSheet.create({
  warning:{color:palette.warning},
  alert:{gap:2,backgroundColor:palette.warningPale,padding:12,borderRadius:radius.image},
  calendar:{backgroundColor:palette.paper,borderRadius:radius.image,gap:8,paddingVertical:10},
  between:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8},
  grid:{flexDirection:'row',flexWrap:'wrap'},
  cell:{width:'14.2857%',minHeight:44,justifyContent:'center',alignItems:'center'},
  day:{width:38,minHeight:38,borderRadius:radius.round,alignItems:'center',justifyContent:'center'},
});
