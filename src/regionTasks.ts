import {currencySign} from './numberText';
import {displayDate,tripRange} from './dateText';
import {accessFor,regionalClosure} from './regionAccess';
import {sources} from './catalog';
import {nextDate} from './planner';
import type {Language} from './language';
import {rideNote,transferList} from './regionArrival';
import {baseName,localCurrency,regionalDays,regionalGuide,regionalStays,trainsFor,travelRules,visitName,type RegionalPreferences,type RegionalStay} from './regionPlan';

export type RegionTask={
  id:string;
  due:string;
  name:string;
  detail:string;
  url?:string;
  label?:string;
  pick?:number;
  checkIn?:string;
};

export function bookingId(p:RegionalPreferences,s:RegionalStay){
  return ['rooms',p.id,s.base,s.checkIn,s.checkOut,p.people].join('-');
}

function taskScope(p:RegionalPreferences,end:string){
  return [p.start,end,p.order.join(''),p.people,p.edges,p.extra.join(''),p.relaxed?1:0].join('-');
}

export function regionalTasks(p:RegionalPreferences,lang:Language='en',keepCode=false){
  const t=(en:string,zh:string)=>lang==='zh'?zh:en;
  const days=regionalDays(p);
  const {data,stops}=regionalGuide(p.id);
  const currency=localCurrency(p.id);
  const unit=keepCode?currency:currency==='CNY'?t('yuan','人民币'):currencySign(currency);
  const entry=travelRules(p.id);
  const tasks:RegionTask[]=[];
  const start=p.start;
  const end=days.at(-1)!.date;
  const scope=taskScope(p,end);
  // Suggested planning dates, never inferred release windows.
  if(p.id==='xz')tasks.push({
    id:'permit-'+scope,due:nextDate(start,-60),name:t('Confirm the tour and permits first','先确认旅行社与入藏手续'),
    detail:t(data.tip,data.tipZh),url:data.reference.url,label:t(data.reference.en,data.reference.zh),
  });
  tasks.push({
    id:'entry-'+start+end+p.people,due:nextDate(start,-30),
    name:t(keepCode?'Check entry for every traveler':'Check entry for every traveller','逐人确认入境资格'),
    detail:t(entry.visit,'按每个人的证件、国籍、停留时长和后续目的地核对入境要求。')+
      t(' Check every border crossing on the way back.','回程重复过境也要逐次确认。'),
    url:entry.entry,label:t(entry.authority,'查看官方入境要求'),
  });
  const stays=regionalStays(days);
  for(const stay of stays){
    const name=baseName(data.bases[stay.base]!,lang);
    tasks.push({
      id:bookingId(p,stay),due:nextDate(stay.checkIn,-21),checkIn:stay.checkIn,
      name:(p.id==='xz'?t('Confirm hotel with operator','向旅行社确认酒店'):t('Book a stay','预订住宿'))+' · '+name,
      detail:tripRange(stay.checkIn,stay.checkOut,lang,keepCode)+' · '+stay.nights+t(stay.nights===1?' night':' nights',' 晚')+
        t('. Ask for the address and drop-off point in Chinese.','。请住宿方提供中文地址与下车点。'),
    });
  }
  const legs=transferList(p,lang);
  const checkRail=!!legs.length||p.order.some(i=>stops[i]!.mode==='k');
  tasks.push({
    id:'rides-'+scope,due:nextDate(start,-14),name:t('Confirm arrival and transfers','确认抵达和换乘方式'),
    detail:(legs.length?legs.join('\n')+'\n':'')+rideNote(p,lang)+(currency==='CNY'&&checkRail?
      t(' For each train, match the stations on both tickets and carry the original ID used to book.','逐段核对车站全名，乘车请携带订票使用的证件原件。'):''),
    url:checkRail?trainsFor(p.id):undefined,label:checkRail?t(p.id==='tw'?'Taiwan Railway':'Check trains','查询列车'):undefined,
  });
  for(const day of days){
    for(const i of day.picks){
      const stop=stops[i]!;
      if(regionalClosure(stop.key,day.date))continue;
      if(stop.type==='w'&&stop.mode==='m')continue;
      const access=accessFor(stop.key,day.date,lang);
      const boat=stop.type==='b';
      const river=stop.key==='gx1';
      const what=access?t('Check entry','核对入馆要求'):river?t('Plan the riverside walk','安排河边步行'):boat?t('Confirm the sailing','确认船班'):stop.type==='m'?t('Check park access','核对景区入口'):t('Check reservations','核对预约要求');
      const detail=access?access.detail:river?stop[lang]:boat?t('Verify both piers, boarding time and bags.','确认起讫码头、检票时间和行李。'):
        stop.type==='m'?t('Check the gate, shuttle, lifts and last descent.','确认入口、摆渡、索道及末班下山时间。'):
        t('Check the visit date and passport option with the venue. Save the booking offline.','向场馆确认日期、证件类型与可用时段，离线保存订单。');
      tasks.push({id:'stop-'+i+'-'+day.date+'-'+p.people,due:nextDate(day.date,-14),pick:i,
        name:what+' · '+visitName(stop,lang,keepCode),detail:displayDate(day.date,lang)+' · '+detail,
        url:access?.url??stop.location.url,label:access?t('Visitor information','参观须知'):t('Local guide','当地资料')});
    }
  }
  const pay=p.id==='mo'?t('Bring exact change for local buses or check Macau Pass.','准备公交零钱或核对澳门通。'):
    p.id==='hk'?t('Compare Octopus with single tickets for your airport and local rides.','比较八达通与单程票在机场及市区的使用。'):
    p.id==='tw'?t('Check which cards your bus and rail operators accept. Confirm the pickup stop on each booking.','确认巴士和铁路接受的支付方式，逐段核对上车点。'):
    t('Set up Alipay or Weixin Pay. Check card support, verification and fees with your bank.','准备支付宝或微信支付，向银行确认卡片支持、验证和费用。');
  const payUrl=p.id==='mo'?'https://www.macaotourism.gov.mo/en/travelessential/before-you-travel/local-transportation':
    p.id==='hk'?'https://www.discoverhongkong.com/eng/plan/traveller-info/getting-around.html':
    p.id==='tw'?trainsFor(p.id):sources.payment;
  tasks.push({
    id:'connect-'+start+p.people,due:nextDate(start,-7),name:t('Set up payments and mobile data','准备支付方式与手机网络'),
    detail:pay+' '+t('Check roaming or a compatible SIM. Keep SMS access and a backup card. Carry some '+unit+' in cash.',
      '确认漫游或手机卡兼容，保留接收短信的方式。带好备用卡和少量'+(unit==='人民币'?unit:' '+unit+' ')+'现金。'),
    url:payUrl,label:currency==='CNY'?t('Payment guide','支付指南'):t('Local transport','当地交通'),
  },{
    id:'offline-'+scope,due:nextDate(start,-1),name:t('Save a copy for the road','离线保存行程资料'),
    detail:t('Download your route. Save tickets, hotel addresses, return pickup points and your insurance contact separately.',
      '下载路线。另行保存车票、酒店地址、返程集合点和旅行保险联系人。'),
  });
  return tasks.sort((a,b)=>a.due.localeCompare(b.due));
}

export function completedFor(p:RegionalPreferences,done:readonly string[]){
  const current=regionalTasks(p).map(t=>t.id);
  // In 0.5 a single check confirmed every night. Only expand an exact match.
  const legacy=done.some(id=>id.startsWith('rooms-20'))&&
    done.includes('rooms-'+taskScope(p,regionalDays(p).at(-1)!.date)+p.budget);
  return current.filter(id=>done.includes(id)||legacy&&id.startsWith('rooms-'));
}
