import { useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { daysBetween, displayDate, lastArrival, monthGrid, shiftMonth } from './dates';
import { chinaDate, nextDate } from './planner';
import { useLanguage, useTranslate } from './language';
import { Button, common, Icon, IconButton, palette, Sheet, T } from './ui';

type Props = {
  start: string;
  onChange: (value: string) => void;
  days?: number;
  onDays?: (n:number) => void;
  past?: boolean;
  type?: 'trip' | 'stay' | 'visit';
};
export function TravelDates({start, days=1, onChange, onDays, past=false,type='trip'}: Props) {
  const today = chinaDate();
  const lang = useLanguage();
  const t = useTranslate();
  const [mode, choose] = useState<'Arrival date'|'Departure date'>();
  const [month, setMonth] = useState(start);
  const end = nextDate(start,days-1);
  const departure = mode === 'Departure date';
  const selected = departure ? end : start;
  const stay = type==='stay';
  const {width,fontScale}=useWindowDimensions();
  const compactStay=stay&&width/fontScale<410;
  const labelOf = (field:string) => stay ? field==='Arrival date'?'Check-in':'Check-out' : type==='visit'?'Visit date':field;
  const first = departure ? nextDate(start,stay?1:0) : past ? '2000-01-01' : today;
  const last = departure ? nextDate(start,stay?30:29) : lastArrival;
  const open = (value:'Arrival date'|'Departure date') => { setMonth(value==='Arrival date'?start:end);choose(value); };
  const submit = (day:string) => {
    if (day<first || day>last) return;
    if(departure) onDays?.(daysBetween(start,day)+1);
    else onChange(day);
    choose(undefined);
  };
  const field = (label:'Arrival date'|'Departure date', value:string)=>
    <Pressable accessibilityRole="button" accessibilityLabel={t(labelOf(label))} accessibilityHint={displayDate(value,lang)} onPress={()=>open(label)}
      style={({pressed})=>[styles.field,pressed && {backgroundColor:palette.tint}]}>
      <T kind="small">{labelOf(label)}</T><T raw kind="card" style={{fontSize:compactStay?15:16,fontVariant:['tabular-nums']}}>{compactStay?value:displayDate(value,lang)}</T>
    </Pressable>;
  return <View style={common.row}>
    {!compactStay&&<Icon name="calendar" size={22}/>}{field('Arrival date',start)}
    {onDays && <><Icon name="right" size={16} color={palette.muted}/>{field('Departure date',end)}</>}
    {!onDays && <Button mode="soft" onPress={()=>open('Arrival date')}>Change</Button>}
    {mode && <Sheet title={labelOf(mode)} compact onClose={()=>choose(undefined)}>
      <View style={[common.row,{justifyContent:'space-between'}]}>
        <IconButton label="Previous month" name="back" round onPress={()=>setMonth(shiftMonth(month,-1))}
          disabled={shiftMonth(month,0)<=shiftMonth(first,0)}/>
        <T raw kind="card">{displayDate(month,lang,true)}</T>
        <IconButton label="Next month" name="chevron" round onPress={()=>setMonth(shiftMonth(month,1))}
          disabled={shiftMonth(month,0)>=shiftMonth(last,0)}/>
      </View>
      <View style={styles.grid}>
        {(lang==='zh'?['日','一','二','三','四','五','六']:['Su','Mo','Tu','We','Th','Fr','Sa']).map(day=>
          <View key={day} style={[styles.cell,{minHeight:26}]}><T raw kind="small">{day}</T></View>)}
        {monthGrid(month).map(value=>{
          const disabled = value < first || value > last;
          const sameMonth = value.slice(0,7)===month.slice(0,7);
          if(!sameMonth) return <View key={value} style={styles.cell}/>;
          const picked = selected===value;
          const inRange = days>1 && value>=start && value<=end;
          return <Pressable accessibilityRole="button" accessibilityLabel={value} aria-pressed={picked} key={value}
            disabled={disabled} accessibilityState={{selected:picked, disabled}} onPress={()=>submit(value)}
            style={({pressed})=>[styles.cell,inRange && {backgroundColor:palette.tint},pressed && {opacity:.58}]}>
            <View style={[styles.day,value===today && {borderWidth:1,borderColor:palette.accent},picked && {backgroundColor:palette.accentFill}]}>
              <T raw style={{fontWeight:picked?'700':'500',color:picked?palette.onPhoto:disabled?palette.control:palette.ink}}>{Number(value.slice(8))}</T>
            </View>
          </Pressable>;
        })}
      </View>
      {departure?<T kind="small">{stay?'Select between 1 and 30 nights.':'Up to 30 days, including arrival and departure.'}</T>:<>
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
  field: {flex:1, minHeight:52, justifyContent:'center', borderRadius:10, paddingVertical:4, gap:2},
  grid:{backgroundColor:palette.paper,borderRadius:16,flexDirection:'row',flexWrap:'wrap',paddingVertical:8},
  cell:{width:'14.2857%',minHeight:44,alignItems:'center',justifyContent:'center'},
  day:{borderRadius:22,width:'95%',maxWidth:39,minHeight:38,alignItems:'center',justifyContent:'center'},
});
