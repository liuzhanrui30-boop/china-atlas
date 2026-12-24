// Server-only planning choices. Each ID has its source in docs/rain-sights.md.
export const rainSight=new Map();
for(const id of [
  'army','shaanxi-museum','sh-museum','tower','canton-tower','oct-loft','shenzhen-museum','m-plus',
  'mogao','dunhuang-museum','xinjiang-museum','py-bank','hh-museum','ly-museum','wh-museum','hs-museum',
  'jd-kiln','jd-museum','cs-museum','km-flower','sys-marshal','xn-tibetan','xn-museum','tp-palace',
  'tp-101',
])rainSight.set(id,'covered');
for(const id of [
  'palace','temple-heaven','summer-palace','wall','tang-city','pagoda','bund','yuyuan','lujiazui',
  'humble-garden','pingjiang','shantang','west-lake','bai','panda-base','chengdu-teahouse','wuhou',
  'jinli','hongyadong','liziba','ciqikou','yulong-river','elephant-hill','black-dragon','chen-clan',
  'shamian','shenzhen-bay','sun-yat-sen','fuzimiao','ming-xiaoling','nanputuo','huandao','saint-sophia',
  'central-street-hl','shazhou-market','tj-river','tj-avenues','tj-old-street','qd-badaguan',
  'qd-zhanqiao','qd-may-fourth','cd-resort','cd-puning','dt-yungang','dt-huayan','py-street','hh-dazhao',
  'ly-old-town','ly-white-horse','wh-crane','hs-hongcun','jd-taoxichuan','cs-orange','gy-xijiang',
  'gy-jiaxiu','km-green-lake','dl-erhai','dl-town','dl-xizhou','sy-nanshan','sys-palace','sys-beiling',
  'yj-folk','yj-university','ls-jokhang','ls-barkhor','kg-old-city','kg-id-kah','mo-senado','mo-taipa',
  'mo-cotai',
])rainSight.set(id,'jacket');
for(const id of [
  'great-wall','longjing','yangtze-cableway','li-river','wulingyuan','tianmen','golden-whip',
  'yellow-dragon-cave','lijiang-old-town','jade-dragon','lianhuashan','victoria-harbour','victoria-peak',
  'ngong-ping','gulangyu','ice-snow-world','crescent-lake','tianchi','grand-bazaar','cd-putuo',
  'dt-hanging','py-wall','hh-grassland','ly-longmen','wh-ferry','hs-mountain','hs-tunxi','cs-yuelu',
  'gy-huangguoshu','km-stone-forest','sy-yalong','sy-wuzhizhou','yj-changbai','yj-market','yc-tombs',
  'yc-rock','yc-market','xn-lake','xn-kumbum','ls-potala','kg-karakul','tp-shilin','tp-jiufen',
])rainSight.set(id,'avoid');
