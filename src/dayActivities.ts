import type {Language} from './language';
import type {Stop} from './dayModel';

// Daylight routes reuse the exact local stop, pin and trip-wide ID. The
// minutes cover the walk or activity, never the journey to the start.
// A street still counts as a street even when it has a daytime route.
export type Activity='landmark'|'waterfront'|'square'|'market'|'museum'|'street';
type Route=[name:string,kind:Activity,minutes:number,en:string,zh:string];
const routes:Record<string,Route>={
  'lane-chengdu-9':['Funan River at Hejiang Pavilion','waterfront',75,
    'Start at the pavilion where the rivers meet, then follow the Jin River past the cafés and look back at the two channels.',
    '从合江亭看两河交汇，沿锦江走过河畔咖啡馆，再回望两条水道。'],
  'lane-chongqing-5':['Huguang Guild Hall riverbank','waterfront',70,
    'Follow the river below the yellow guild hall walls, then look back at the way the old roofs step up towards the towers.',
    '沿湖广会馆黄墙下的江岸散步，回望老屋顶如何层层升向高楼。'],
  'walk-chongqing-1':['Chaotianmen river view','waterfront',60,
    'Follow the waterfront to the meeting of the Yangtze and Jialing rivers and watch how the boats turn into each channel.',
    '沿江走到长江与嘉陵江交汇处，看船只如何转向两条不同的航道。'],
  'lane-chongqing-2':['Qiansimen Bridge south bank','waterfront',55,
    'Walk along the Jialing River below the bridge for a side view of the stacked neighbourhoods across the water.',
    '沿千厮门大桥下的嘉陵江岸散步，从侧面看对岸层叠的街区。'],
  'walk-pingyao-3':['City wall outside the north gate','landmark',55,
    'Walk outside the north gate along the foot of the wall and look up at the spacing of the battlements.',
    '从北门外沿城墙脚走一段，抬头看看城垛之间的间隔。'],
  'lane-jingdezhen-2':['Guomao ceramic market','market',80,
    'Browse the pottery stalls, comparing the brushwork on a few tea bowls with the same pattern.',
    '逛逛陶瓷摊，挑几只纹样相似的茶碗，比较笔触的差别。'],
  'walk-jingdezhen-0':['Chang River esplanade','waterfront',75,
    'Follow the Chang River towards the bridge and look back at the reflections of the riverside buildings.',
    '沿昌江往桥边走，回望江岸建筑在水中的倒影。'],
  'walk-luoyang-1':['Luo River walkway','waterfront',80,
    'Follow the Luo River from one bridge towards the next, looking back at the different spans from the bank.',
    '沿洛河从一座桥走向下一座桥，从岸边回望不同的桥跨。'],
  'walk-guiyang-0':['Nanming River path','waterfront',80,
    'Walk the bends of the Nanming River and compare the views upstream and downstream from the bridges.',
    '沿南明河的弯道走一段，站在桥上对比上下游的河景。'],
  'lane-kashgar-6':['South Lake waterfront','waterfront',75,
    'Follow the lakeside path under the trees and stop across the water to see their reflections.',
    '沿树下的湖边小径走一段，到对岸看看水中的树影。'],
  'lane-kashgar-0':['Renmin Square','square',45,
    'Cross the square for a wide view of the entrance to the old city, then trace its outline from the opposite corner.',
    '穿过广场看古城入口的全景，再走到对角看城门的轮廓。'],
  'lane-lijiang-7':['Dashui Che square','square',55,
    'Start by the waterwheels and follow a channel past the little bridges before returning to the square.',
    '从大水车出发，沿水渠走过几座小桥，再回到广场。'],
  'lane-guangzhou-0':['Liwan Lake waterfront','waterfront',85,
    'Trace the shoreline of Liwan Lake, crossing a bridge to compare the two banks before a waterside break.',
    '沿荔湾湖岸走，过桥比较两岸的景色，再在水边歇脚。'],
  'lane-guangzhou-8':['Canton Tower East Square','square',60,
    'Walk across the square to the river, then turn back to photograph the tower from its base and from further away.',
    '穿过广场走到江边，回身从塔下和远处两个角度拍广州塔。'],
  'lane-guangzhou-9':['Binjiang East Road','street',80,
    'Take the riverside path along the Pearl River, keeping the towers across the water in view as you walk.',
    '沿滨江东路靠珠江一侧的步道散步，边走边看对岸楼群。'],
  'lane-harbin-7':['Yueliangwan waterfront','waterfront',75,
    'Walk out along the riverbank for a broad view of the Songhua River and the low shoreline opposite.',
    '沿月亮湾江岸走一段，眺望开阔的松花江和对岸低缓的岸线。'],
  'walk-dunhuang-1':['Flying Apsara square','square',45,
    'Look at the dancer from opposite sides of the square to see how the ribbons and instrument are balanced.',
    '从广场两侧看飞天雕像，留意飘带与乐器的姿态。'],
  'food-tianjin':['Xibei Corner','street',55,
    'Walk along the breakfast stalls and watch how the cooks spread batter and fold a jianbing guozi.',
    '沿早点摊走一圈，看看师傅怎样摊面糊、叠煎饼果子。'],
  'lane-tianjin-0':['Jiefang Bridge','waterfront',65,
    'Follow the Hai River to the steel bridge, then cross for a view of the station clock through the trusses.',
    '沿海河走到解放桥，过桥时透过钢桁架看车站钟楼。'],
  'walk-wuhan-3':['Chu River footbridges','waterfront',75,
    'Follow the water from one footbridge to the next, crossing to see Han Street from the opposite bank.',
    '沿楚河从一座人行桥走到下一座，过桥从对岸看汉街。'],
  'lane-lijiang-5':['Nanmen Bridge','waterfront',65,
    'Follow the stream from the bridge, stopping at the little crossings to look back towards the old town.',
    '从南门桥沿溪水慢行，在沿途的小桥上回望古城。'],
  'lane-dali-3':['South Gate square','square',60,
    'Walk out through the south gate for a view of the Cangshan ridge, then cross the square to see the gate tower from the side.',
    '从南门走出古城，远望苍山山脊，再穿过广场从侧面看城楼。'],
  'lane-qingdao-2':['Music Square','square',55,
    'Walk around the musical sculpture, then follow the seafront for a view of the marina against the towers.',
    '绕音乐雕塑走一圈，再沿海边看高楼映衬下的帆船码头。'],
  'lane-tianjin-2':['Dagu Bridge','waterfront',60,
    'Follow the riverbank to the bridge and cross it to compare its two unequal arches from each side.',
    '沿河岸走到大沽桥，过桥从两岸比较一大一小两道桥拱。'],
  'lane-dali-6':['Xizhou market lane','street',65,
    'Follow the market stalls to the round griddles and watch how the bakers turn the local flatbreads.',
    '沿着集市摊位找到圆烤盘，看看师傅怎样给喜洲粑粑翻面。'],
  'walk-qingdao-1':['Zhongshan Road','street',70,
    'Walk along the old shopfronts and compare the arches above the windows with the carved doorways.',
    '沿老店铺散步，对比窗上的石拱和门口的雕饰。'],
  'walk-kunming-0':['Golden Horse archways','square',55,
    'Walk between the two archways and compare the coloured beams, roof corners and lettering on each side.',
    '从两座牌坊之间穿过，对比两侧的彩梁、檐角和题字。'],
  'lane-shenyang-0':['Zhongshan Square','square',50,
    'Follow the curve of the square to compare the entrances and columns of the former banks.',
    '沿广场弧线走一圈，对比几座老银行的门廊和立柱。'],
  'lane-macao-1':['Lilau Square','square',50,
    'Start by the fountain and circle the square for a closer look at the pastel houses and their shutters.',
    '从泉水旁出发，绕广场看淡色房屋和各式百叶窗。'],
  'lane-macao-3':['St Anthony’s square','square',45,
    'Cross the patterned paving to frame the pale church façade and look back towards the adjoining lanes.',
    '踏过拼花地面拍下浅色的教堂立面，再回望旁边的小巷。'],
  'walk-taipei-1':['Dadaocheng wharf','waterfront',75,
    'Follow the railings along the Tamsui River, then walk back along the wharf for views across the water.',
    '沿淡水河边的栏杆走一段，再顺码头走回来眺望对岸。'],
  'lane-taipei-1':['North Gate plaza','square',45,
    'Circle the gate to see the red walls and roof from each side, then stand back for a view of the whole gateway.',
    '绕北门看两侧的红墙和屋顶，再退到广场边拍下城门全景。'],
};

// These already have daytime descriptions. Distinguish an actual market,
// viewpoint or river path from the default street walk.
const landmarks:Record<string,Activity>={
  'Hankou Customs House':'landmark','Flood Control Monument':'landmark','Old town drum tower':'landmark',
  'Tuman River path':'waterfront','Danghe Bridge':'waterfront','Sai Van waterfront':'waterfront',
  'Jiuyan Bridge':'waterfront','Yanbian Bridge':'waterfront','Huangxing Square':'square',
  'People’s Square':'square','Xizhou village square':'square','West Market':'market','Daoli food market':'market',
};
// The same street or bridge name can occur in several cities. Match
// both the stored stop ID and the name so reordered data fails safely.
export function activityAt(id:string,name:string){
  const route=routes[id];
  return route?.[0]===name?route[1]:landmarks[name];
}
export function daytime(stop:Stop,lang:Language):Stop{
  const route=routes[stop.id];
  if(!route||route[0]!==stop.en||stop.indoor||stop.show||stop.place)return stop;
  const [,activity,minutes,en,zh]=route;
  return {...stop,activity,minutes,note:lang==='zh'?zh:en};
}
