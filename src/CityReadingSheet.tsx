import {View} from 'react-native';
import {holidays, mealNames, monthOrder, months, topics, type CityReading, type Topic} from './cityReading';
import type {CityId} from './catalog';
import type {CitySection} from './guideSections';
import type {Trip} from './planner';
import {useLanguage} from './language';
import {Button, GroupedList, Sheet, spacing, T} from './ui';
import {useChinaDate} from './useChinaDate';

export function CityReadingSheet({topic, guide, failed, name, city, trip, close, onSection}:{
  topic:Topic; guide?:CityReading; failed:boolean; name:string; city:CityId; trip?:Trip;
  close:()=>void; onSection:(s:CitySection)=>void;
}) {
  const zh = useLanguage() === 'zh', i = zh ? 1 : 0;
  const today = useChinaDate();
  const header = {title:topics[topic][0][i], detail:name, onClose:close};
  if (!guide) return <Sheet {...header}>
    <T raw>{failed
      ? (zh ? '指南未能载入。请联网后重新打开城市页。' : 'The guide couldn’t load. Open the city again when you’re online.')
      : (zh ? '正在载入指南…' : 'Loading guide…')}</T>
  </Sheet>;
  const travel = trip?.days.find(day => day.city === city && day.date >= today)?.date;
  const note = (title:string, body:string) => <View key={title} style={{padding:spacing.md, gap:spacing.xs}}>
    <T raw kind="card">{title}</T>
    <T raw selectable>{body}</T>
  </View>;
  return <Sheet {...header}>
    {topic === 'Districts' && <>
      <GroupedList>{guide.areas.map(area => note(area.name[i], area.note[i]))}</GroupedList>
      <Button mode="soft" onPress={() => onSection('Areas')}>{zh ? '按街区看景点' : 'Sights by neighbourhood'}</Button>
    </>}
    {topic === 'Seasons' && <>
      <T raw kind="small">{zh ? '市区常见气温范围，仅供安排行程参考。' : 'Typical city temperatures, rounded for trip planning.'}</T>
      <T raw>{holidays[i]}</T>
      <GroupedList>{monthOrder(today,travel).map(index => {
        const {low, high, note:weather} = guide.months[index]!;
        const month = zh ? (index+1)+'月' : months[index]!;
        return note(month+' · '+low+(zh ? ' 至 ' : ' to ')+high+' °C',weather[i]);
      })}</GroupedList>
    </>}
    {topic === 'Meals' && <>
      <GroupedList>{guide.meals.map((meal,n) => note(mealNames[n]![i],meal[i]))}</GroupedList>
      <Button mode="soft" onPress={() => onSection('Food')}>{zh ? '看菜名和点餐卡' : 'Dishes and ordering cards'}</Button>
    </>}
    {topic === 'Travel' && <>
      <T raw selectable>{guide.transport[i]}</T>
      <Button mode="soft" onPress={() => onSection('Transit')}>{zh ? '机场与火车' : 'Airport and rail'}</Button>
    </>}
    {topic === 'Outings' && <GroupedList>{guide.trips.map(trip => note(trip.name[i],trip.note[i]))}</GroupedList>}
    {topic === 'Advice' && <>
      <GroupedList>
        {note(zh ? '适合谁' : 'Who it suits',guide.suits[i])}
        {note(zh ? '玩几天' : 'How many days',guide.stay[i])}
        {note(zh ? '当地习惯' : 'Local customs',guide.customs[i])}
      </GroupedList>
      <T raw kind="heading">{zh ? '容易出错的地方' : 'Common mistakes'}</T>
      {guide.mistakes.map(mistake => <T key={mistake[0]} raw>{mistake[i]}</T>)}
      <Button mode="soft" onPress={() => onSection('Tips')}>Local tips</Button>
    </>}
  </Sheet>;
}
