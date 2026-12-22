import {specificWeather} from './weatherPlaces';
import {directory,findHubs,terminalFrom} from './transport';

export type QuickKind='now'|'bookings'|'spending'|'hotel'|'weather'|'stations'|'prepare'|'currency'|'tools'|'tomorrow'|'translate'|'help';
export type QuickRequest={kind:QuickKind;search?:string;ticket?:'train'|'flight'};
const codes=new Set(directory.filter(h=>h.kind==='air'&&h.code).map(h=>h.code.toLowerCase()));
const englishPlace=/\b(airport|railway station|train station|station|terminal|ferry pier)\b/i;
const placeCN=/(?:机[场場]|機場|[车車]站|高[铁鐵]站|码头|碼頭|航站楼|[东南西北東]站)/;
const startWords=/^(?:please\s+)?(?:(?:how (?:can|do) (?:i|we) (?:get|go) to|(?:give me )?(?:directions?|navigate|taxi|take me|a taxi|a cab) to|i need a (?:taxi|cab) to|(?:show|find|look up)(?: me)?|where(?: is|'s) (?:the )?|(?:what(?: is|'s) the )?chinese (?:name|address) (?:for|of)|whats the chinese for)\s*|(?:导航到|我想去|带我去|带我到|去|查找|查一下|帮我查|请送我到))/i;
function stationQuery(raw:string){
  const q=raw.replace(startWords,'').replace(/\s+(?:please|in chinese)$/i,'')
    .replace(/(?:怎么去|在哪[里儿]?|怎么走|的中文名)$/,'').trim();
  if(!q||q.length>74)return;
  const code=q.match(/^([a-z]{3})(?:[- ]?(?:t|terminal\s*)[1-9][a-e]?)?$/i)?.[1]?.toLowerCase();
  if(code&&codes.has(code)&&(q!==raw||q===q.toUpperCase()||terminalFrom(q)))return q;
  const hint=englishPlace.test(q)||placeCN.test(q)||!!terminalFrom(q);
  const direction=/(?:[东西南北東西]|hongqiao|虹桥|南站|北站|机场|airport| south| north| east| west|nanzhan|beizhan)$/i.test(q);
  if(!hint&&!direction&&!/站$/.test(q)&&!/^[a-z]+$/i.test(q))return;
  // Only recognized place searches trigger this flow. Do not turn ordinary
  // travel questions into searches or treat a hotel address as a rail station.
  const h=findHubs(q)[0];
  if(!h)return;
  if(hint||direction&&q.length>=3||/站$/.test(q))return q;
  if(h.kind==='rail'&&h.code&&q.toLowerCase()===h.code.toLowerCase()&&
    q.toLowerCase()!==h.en.toLowerCase().replace(/\s/g,''))return q;
  if(q!==raw&&h.kind==='pier'&&h.en.toLowerCase()===q.toLowerCase())return q;
}

// Local tools do not append a message to the model transcript. A saved trip
// and an editable AI draft can refer to different dates and different people.
export function quickRequest(raw:string,editing=false):QuickRequest|undefined{
  const text=raw.normalize('NFKC').trim().replace(/[?!.。？！]+$/u,'').replace(/[’]/g,"'").trim();
  if(!text||text.length>180)return;
  const q=text.toLowerCase().replace(/^(?:please |can you |could you |请帮我|请问|麻烦|帮我)/,'')
    .replace(/(?: please|谢谢|一下)$/,'').trim();
  const action=/^(?:show(?: me)?|check|view|open|find|see|go to|review|where (?:are|is)|what(?: is|'s| are)|when(?: is|'s)|take me to|pull up)\s+(?:the\s+)?/;
  const ask=q.replace(action,'').replace(/^(?:看看|查一下|查查|查|打开|查看|看下|显示|我想看|看一下)/,'');
  const personal=/(?:\b(?:my|our|saved|booked)\b|我的|我们|我订|已订|已存|已保存)/.test(q);
  if(/^(?:travel tools|offline tools|旅行工具|工具箱)$/.test(ask))return {kind:'tools'};
  if(/^(?:stations? (?:and|&) airports?|(?:station|airport) (?:lookup|finder|search)|find a station|车站与机场|车站查询|机场查询)$/.test(ask))return {kind:'stations'};
  if(/^(?:currency converter|convert currency|exchange rates?|换算汇率|汇率|货币换算)$/.test(ask))return {kind:'currency'};
  if(/^(?:translator|translate|phrasebook|offline phrases|translation|翻译|翻译器|离线短语)$/.test(ask))return {kind:'translate'};
  if(/^(?:(?:travel |emergency )?help|i(?:'m| am) lost|help me now|紧急求助|旅行帮助|我迷路了)$/.test(ask))return {kind:'help'};
  const weather=specificWeather(q);
  if(weather)return weather;
  if(/^(?:what have (?:i|we) booked|what did (?:i|we) book|我订了什么|我有哪些预订)$/.test(q))return {kind:'bookings'};
  const ticket=/flight|航班|机票/.test(q)?'flight':/train|车票|火车|高铁/.test(q)?'train':undefined;
  if(/^(?:(?:my |our |saved |booked )?(?:next |upcoming |saved |today's )?(?:reservations?|bookings?|tickets?|train ticket|flight ticket|train|flight|ticket times?)(?: today| tomorrow| times?| leaving| departing)?|(?:我|我们)?(?:的|已|已保存的|已订的)?(?:下(?:一|个|一班|趟))?(?:预订在哪|预订|预定|航班|高铁票|高铁|车票|火车|机票|火车票|预订时间表|订单)(?:记录|几点|几点出发|是什么时候)?)$/.test(ask)
      &&(personal||/reservations?|bookings?|tickets|预订|机票|车票|高铁票/.test(ask)))return {kind:'bookings',ticket};
  if(/^(?:what time (?:is|does) (?:my|our) (?:next )?(?:train|flight)(?: leave| depart| take off)?|(?:my|our) (?:train|flight) time|(?:我|我们)(?:订的|的)?(?:车票|航班|火车|高铁)(?:是)?几点(?:开|走|出发|起飞)?)$/.test(q))return {kind:'bookings',ticket};
  if(/^(?:(?:my |our |trip )?(?:expenses?|spending|spending limit|expense tracker|shared costs|cost split)|(?:how much (?:have (?:i|we)|did (?:i|we)) (?:spent|spend)|how much (?:do (?:i|we) have|is) left)(?: (?:so far|on (?:this|my|our) trip|in (?:the|my|our) budget))?|(?:我|我们)?(?:的|已经|一共|总共)?(?:账本|记账|开销|消费记录|开支|支出|花了多少|花了多少钱|还剩多少钱|还剩多少预算|预算还剩多少|费用分摊))$/.test(ask))return {kind:'spending'};
  if(/^(?:add (?:an? )?expense|record (?:an? )?expense|split (?:our|my|the) (?:expenses|costs)|记一笔|添加支出)$/.test(q))return {kind:'spending'};
  if(/^(?:(?:my|our|saved|tonight's) (?:hotel|accommodation)(?: address| tonight)?|directions to (?:my|our) hotel|(?:get|take me|go) back to (?:my|our|the) hotel|back to (?:my|our|the) hotel|(?:我|我们)?(?:的|订的|今晚的|已保存的)?(?:酒店地址|酒店在哪|住处在哪|酒店在哪里)|回酒店|返回酒店)$/.test(ask))return {kind:'hotel'};
  if((personal||!editing)&&/^(?:(?:my |our |departure |pre-trip |travel |packing )?checklist|(?:我的|我们的)?(?:行前清单|出发清单|行前准备|准备清单))$/.test(ask))return {kind:'prepare'};
  if(!editing||personal){
    if(/^(?:next|what(?:'s| is) next(?: for (?:me|us))?|where (?:do|should) (?:i|we) go (?:now|next)|where (?:am i|are we) (?:going|headed) next|what (?:do|should) (?:i|we) do now|what next|on my first day|on our first day|(?:my |our )?(?:first day|next stop|current itinerary|next destination|today|today's (?:plan|route|itinerary)|(?:plan|itinerary) for today)|(?:我|我们)?(?:的)?(?:现在去哪儿?|接下来去哪儿?|下一站|下一站去哪|下一站是哪里|下一站在哪|第一天怎么安排|今天的?行程|今天去哪|今天的?安排))$/.test(ask)||
      /^what(?:'s| is) next(?: for (?:me|us))?$/.test(q))return {kind:'now'};
    if(/^(?:where do i check the weather|查看行程天气|(?:my |our )?(?:weather|forecast)(?: for (?:today|my trip|our trip)| today)?|is it raining|will it rain today|(?:我|我们)?(?:的)?(?:天气|今天天气|今天的天气|天气预报|今天会下雨吗))$/.test(ask))return {kind:'weather'};
    if(/^(?:weather tomorrow|tomorrow's (?:weather|forecast)|will it rain tomorrow|明天天气|明天的天气|明天会下雨吗)$/.test(ask))return {kind:'tomorrow'};
  }
  const search=stationQuery(text);
  if(search)return {kind:'stations',search};
}
