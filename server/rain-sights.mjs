// Server-only planning choices. Each ID has its source in docs/rain-sights.md.
export const rainSight=new Map();
for(const id of [
  'army','shaanxi-museum','sh-museum','shenzhen-museum','m-plus','mogao','dunhuang-museum',
  'xinjiang-museum','hh-museum','ly-museum','wh-museum','hs-museum','jd-kiln','jd-museum',
  'cs-museum','km-flower','xn-tibetan','xn-museum','tp-palace',
])rainSight.set(id,'covered');
for(const id of [
  'palace','temple-heaven','summer-palace','wall','tang-city','pagoda','bund','yuyuan','lujiazui',
  'humble-garden','pingjiang','shantang','west-lake','bai','panda-base','chengdu-teahouse','wuhou',
  'jinli','hongyadong','liziba','ciqikou','yulong-river','elephant-hill','black-dragon','chen-clan',
  'shamian','shenzhen-bay','sun-yat-sen','fuzimiao','ming-xiaoling','nanputuo','huandao',
  'saint-sophia','central-street-hl','shazhou-market','tj-river','tj-avenues','tj-old-street',
  'qd-badaguan','qd-zhanqiao','qd-may-fourth','cd-resort','cd-puning','dt-yungang','dt-huayan',
  'py-street','hh-dazhao','ly-old-town','ly-white-horse','wh-crane','hs-hongcun','jd-taoxichuan',
  'cs-orange','gy-xijiang','gy-jiaxiu','km-green-lake','dl-erhai','dl-town','dl-xizhou',
  'sy-nanshan','sys-palace','sys-beiling','yj-folk','yj-university','ls-jokhang','ls-barkhor',
  'kg-old-city','kg-id-kah','mo-senado','mo-taipa','mo-cotai',
])rainSight.set(id,'jacket');
for(const id of [
  'great-wall','wulingyuan','tianmen','golden-whip','jade-dragon','lianhuashan','victoria-peak',
  'ngong-ping','ice-snow-world','crescent-lake','tianchi','cd-putuo','dt-hanging','py-wall',
  'hh-grassland','hs-mountain','cs-yuelu','km-stone-forest','sy-yalong','sy-wuzhizhou',
  'yj-changbai','yc-rock','xn-lake','kg-karakul',
])rainSight.set(id,'avoid');

// Reviewer decisions, independent of guide wording.
for(const id of [
  'ls-potala','lijiang-old-town','gulangyu','hs-tunxi','ly-longmen','xn-kumbum','longjing',
  'tp-jiufen','gy-huangguoshu','victoria-harbour','wh-ferry','yangtze-cableway','li-river',
  'grand-bazaar','yj-market','yc-market','tp-shilin','yc-tombs','sys-marshal','oct-loft','py-bank',
])rainSight.set(id,'jacket');
for(const id of [
  'yellow-dragon-cave',
])rainSight.set(id,'covered');
for(const id of [
  'tower','canton-tower','tp-101',
])rainSight.set(id,'view');
