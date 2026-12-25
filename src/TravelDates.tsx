import { useState } from 'react';
import { Platform, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { daysBetween, displayDate, tripRange, lastArrival, monthGrid, shiftMonth } from './dates';
import { chinaDate, nextDate } from './planner';
import { useLanguage, useTranslate } from './language';
import { Button, common, Icon, IconButton, palette, radius, Sheet, size, T } from './ui';

type Props = {
  start: string;
  onChange: (value: string) => void;
  days?: number;
  onDays?: (n:number) => void;
  past?: boolean;
  type?: 'trip' | 'stay' | 'visit';
  passWindow?: {today:string; latestDate:string};
  disabled?: boolean;
};
export function TravelDates({start, days=1, onChange, onDays, past=false,type='trip',passWindow,disabled=false}: Props) {
  const today = passWindow?.today ?? chinaDate();
  const lang = useLanguage();
  const t = useTranslate();
  const [mode, choose] = useState<'Arrival date'|'Departure date'>();
  const [month, setMonth] = useState(start);
  const end = nextDate(start,days-1);
  const departure = mode === 'Departure date';
  const selected = departure ? end : start;
  const stay = type==='stay';
  const {width,fontScale}=useWindowDimensions();
  const list=Platform.OS==='ios'&&fontScale>1.4;
  const compactStay=stay&&width/fontScale<410;
  const labelOf = (field:string) => {
    if(passWindow) return lang==='zh'?'通行证生效日期':'Pass start date';
    if(stay) return field==='Arrival date'?'Check-in':'Check-out';
    return type==='visit'?'Visit date':field;
  };
  const first = passWindow?.today ?? (departure ? nextDate(start,stay?1:0) : past ? '2000-01-01' : today);
  const last = passWindow?.latestDate ?? (departure ? nextDate(start,stay?30:29) : lastArrival);
  const open = (value:'Arrival date'|'Departure date') => { setMonth(value==='Arrival date'?start:end);choose(value); };
  const submit = (day:string) => {
    if (disabled || day<first || day>last) return;
    if(departure) onDays?.(daysBetween(start,day)+1);
    else onChange(day);
    choose(undefined);
  };
  const field = (label:'Arrival date'|'Departure date', value:string)=>
    <Pressable accessibilityRole="button" accessibilityLabel={t(labelOf(label))} accessibilityHint={displayDate(value,lang)} disabled={disabled} onPress={()=>open(label)}
      style={({pressed})=>[styles.field,list&&{flex:0,alignSelf:'stretch'},pressed && {backgroundColor:palette.tint}]}>
      <T kind="small">{labelOf(label)}</T><T raw kind="card" style={{fontSize:compactStay?size.note:size.body,fontVariant:['tabular-nums']}}>{displayDate(value,lang)}</T>
    </Pressable>;
  return <View style={list?common.stack:common.row}>
    {!list&&!compactStay&&<Icon name="calendar" size={22}/>}{field('Arrival date',start)}
    {onDays && <>{!list&&<Icon name="right" size={16} color={palette.muted}/>}{field('Departure date',end)}</>}
    {!onDays && <Button mode="soft" disabled={disabled} onPress={()=>open('Arrival date')}>Change</Button>}
    {mode && <Sheet title={labelOf(mode)} compact onClose={()=>choose(undefined)}>
      <View style={[common.row,{justifyContent:'space-between'}]}>
        <IconButton label="Previous month" name="back" round onPress={()=>setMonth(shiftMonth(month,-1))}
          disabled={shiftMonth(month,0)<=shiftMonth(first,0)}/>
        <T raw kind="card" style={list&&{flex:1,textAlign:'center'}}>{displayDate(month,lang,true)}</T>
        <IconButton label="Next month" name="chevron" round onPress={()=>setMonth(shiftMonth(month,1))}
          disabled={shiftMonth(month,0)>=shiftMonth(last,0)}/>
      </View>
      {/* Let seven 44-point day buttons fit within a 320-point sheet. */}
      <View style={[styles.grid,width<350&&{marginHorizontal:-12}]}>
        {!list&&(lang==='zh'?['日','一','二','三','四','五','六']:['Su','Mo','Tu','We','Th','Fr','Sa']).map(day=>
          <View key={day} style={[styles.cell,{minHeight:26}]}><T raw kind="small">{day}</T></View>)}
        {monthGrid(month).map(value=>{
          const unavailable = disabled || value < first || value > last;
          const sameMonth = value.slice(0,7)===month.slice(0,7);
          if(!sameMonth) return list?null:<View key={value} style={styles.cell}/>;
          const picked = selected===value;
          const inRange = days>1 && value>=start && value<=end;
          return <Pressable accessibilityRole="button" accessibilityLabel={displayDate(value,lang)} aria-pressed={picked} key={value}
            disabled={unavailable} accessibilityState={{selected:picked,disabled:unavailable}} onPress={()=>submit(value)}
            style={({pressed})=>[styles.cell,list&&{width:'100%',alignItems:'stretch'},inRange && {backgroundColor:palette.tint},pressed && {opacity:.58}]}>
            <View style={[styles.day,list&&{width:'100%',maxWidth:'100%',padding:8},value===today && {borderWidth:1,borderColor:palette.accent},picked && {backgroundColor:palette.accentFill}]}>
              <T raw style={{fontWeight:picked?'700':'500',color:picked?palette.onPhoto:unavailable?palette.control:palette.ink}}>{list?displayDate(value,lang):Number(value.slice(8))}</T>
            </View>
          </Pressable>;
        })}
      </View>
      {passWindow?<T raw kind="small">{(lang==='zh'?'中国时间':'China time')+' · '+tripRange(first,last,lang)}</T>
        :departure?<T kind="small">{stay?'Select between 1 and 30 nights.':'Up to 30 days, including arrival and departure.'}</T>:<>
        <View style={common.wrap}>
          <Button mode="soft" onPress={()=>submit(today)}>Today</Button>
          <Button mode="soft" onPress={()=>submit(nextDate(today,1))}>Tomorrow</Button>
          <Button mode="soft" onPress={()=>setMonth(shiftMonth(month,Math.min(12,Math.max(0,(2100-Number(month.slice(0,4)))*12+12-Number(month.slice(5,7))))))} disabled={month.slice(0,4)==='2100'}>Next year</Button>
        </View>
        {type==='trip' && <T kind="small">Travel dates use China local time. Changing arrival keeps the same trip length.</T>}
      </>}
    </Sheet>}
  </View>;
}
const styles = StyleSheet.create({
  field: {flex:1, minHeight:52, justifyContent:'center', borderRadius:radius.small, paddingVertical:4, gap:2},
  grid:{backgroundColor:palette.paper,borderRadius:radius.image,flexDirection:'row',flexWrap:'wrap',paddingVertical:8},
  cell:{width:'14.2857%',minHeight:44,alignItems:'center',justifyContent:'center'},
  day:{borderRadius:radius.card,width:'95%',maxWidth:39,minHeight:38,alignItems:'center',justifyContent:'center'},
});
