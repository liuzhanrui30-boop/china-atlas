import type { CityId } from './catalogTypes';
import {addedNotes} from './moreCityGuides';

export const fieldNotes = {
  beijing: {
    ids: ['palace', 'jingshan', 'great-wall'],
    en: 'Start inside the palace, then look back over its roofs from the hill. If the Wall is your priority, give Mutianyu its own day rather than racing back for a timed entry.',
    zh: '先逛故宫，再上景山回望宫殿屋顶。更想去长城的话，给慕田峪单独留一天，不要赶回市区赴分时预约。',
  },
  xian: {
    ids: ['wall', 'muslim-quarter', 'army'],
    en: 'See the old city from the wall before exploring its food lanes on foot. For the warriors, protect a separate block for the journey out of town.',
    zh: '先登城墙俯瞰古城，再步行探访小吃巷。选兵马俑则要单独留出往返城外的时间。',
  },
  shanghai: {
    ids: ['yuyuan', 'bund', 'tower'],
    en: 'Walk the old town and finish on the Bund for the skyline. Cross to the tower only if you want the view from above and visibility is good.',
    zh: '先逛豫园老城，再到外滩看天际线。只有在能见度好且喜欢高空视角时才值得过江登塔。',
  },
  suzhou: {
    ids: ['humble-garden', 'pingjiang', 'lingering'],
    en: 'Pair one classical garden with canal lanes instead of collecting gardens. Choose Lingering Garden for a second study of framed views, not a rushed extra stop.',
    zh: '一座园林配一条水巷，比赶场更舒服。想细看框景手法，再另留时间逛留园。',
  },
  hangzhou: {
    ids: ['west-lake', 'bai', 'longjing'],
    en: 'Choose one lakeside stretch rather than a full circuit. Swap the causeway for the tea hills if you prefer greenery and have time for transfers.',
    zh: '选一段湖岸慢走，不必环湖。偏爱茶山且转场时间充足，可把白堤换成龙井。',
  },
  chengdu: {
    ids: ['wuhou', 'jinli', 'panda-base'],
    en: 'Pair the shrine with Jinli for history and snacks. If pandas are the reason you came, start there instead and leave the afternoon flexible.',
    zh: '武侯祠配锦里，兼顾历史与小吃。如果专程来看熊猫，优先安排基地，下午留出弹性。',
  },
  chongqing: {
    ids: ['hongyadong', 'yangtze-cableway', 'three-gorges-museum'],
    en: 'End by the river for the lights. Check which street level your destination opens onto before walking. Trade the cableway for the museum in poor visibility.',
    zh: '傍晚到江边看灯，步行前先确认入口在哪一层街道。能见度差时，可以把索道换成博物馆。',
  },
  guilin: {
    ids: ['yulong-river', 'west-street', 'reed-flute'],
    en: 'Base this day in Yangshuo for riverside scenery and an evening stroll. Staying in Guilin city? Choose the cave instead of squeezing both areas into one afternoon.',
    zh: '这天以阳朔为落脚点，白天看河岸，晚上逛西街。住桂林市区则可改去芦笛岩，不要把两地挤在一个下午。',
  },
  zhangjiajie: {
    ids: ['wulingyuan', 'golden-whip', 'tianmen'],
    en: 'Choose a park entrance before booking your stay. Keep the stream walk optional and save Tianmen for a separate day near the city.',
    zh: '先选森林公园入口再订住宿，金鞭溪视体力而定。天门山另留一天，从市区出发。',
  },
  lijiang: {
    ids: ['lijiang-old-town', 'black-dragon', 'jade-dragon'],
    en: 'Keep your first day gentle with lanes and a park. Treat the mountain as a separate excursion; Dali and Erhai need an intercity transfer.',
    zh: '第一天慢逛古城和公园。玉龙雪山单独安排；大理、洱海需要跨城交通。',
  },
  guangzhou: {
    ids: ['chen-clan', 'yongqing', 'canton-tower'],
    en: 'Study the carved details first, then slow down in the lanes of Xiguan. Choose the tower instead for a modern skyline evening.',
    zh: '先细看陈家祠雕刻，再慢逛西关街巷。想看现代夜景则改去广州塔。',
  },
  shenzhen: {
    ids: ['nantou', 'oct-loft', 'shenzhen-bay'],
    en: 'Compare old lanes with repurposed industrial spaces. Prefer a quieter finish? Replace the second stop with the waterfront before sunset.',
    zh: '古城街巷和旧厂房创意园形成对照。喜欢安静可把第二站换成日落前的海湾散步。',
  },
  hongkong: {
    ids: ['victoria-harbour', 'm-plus', 'victoria-peak'],
    en: 'Combine the harbourfront with a gallery stop in West Kowloon. Pick the Peak on a clear day and keep a return transport buffer.',
    zh: '海滨散步配西九看展。晴天可改选山顶，记得为下山交通留余量。',
  },
  nanjing: {
    ids: ['ming-xiaoling', 'sun-yat-sen', 'fuzimiao'],
    en: 'Keep the mountain sites together and allow breaks for walking. For a shorter, flatter outing, choose the Qinhuai riverside instead.',
    zh: '把钟山景点放在一起，步行途中留出休息时间。想少走坡路可改逛秦淮河边。',
  },
  xiamen: {
    ids: ['gulangyu', 'zhongshan-road-xm', 'huandao'],
    en: 'Plan around your return ferry before adding an evening food walk. Without a suitable sailing, stay on the main island for a coastal ride.',
    zh: '先确认返程船班，再决定晚上是否逛中山路。船班不合适就在本岛沿环岛路看海。',
  },
  harbin: {
    ids: ['saint-sophia', 'central-street-hl', 'ice-snow-world'],
    en: 'Pair architecture with a walk and indoor breaks. Only build an evening around the ice festival after checking seasonal opening dates.',
    zh: '看建筑、逛街，中间安排室内休息。先核实当季开放日期，再安排冰雪大世界夜游。',
  },
  dunhuang: {
    ids: ['mogao', 'shazhou-market', 'crescent-lake'],
    en: 'Anchor the day to your cave ticket and keep dinner flexible. Save the dunes for a separate weather window rather than rushing a transfer.',
    zh: '以莫高窟票面时间为准，晚餐灵活安排。沙丘另选天气合适的时段，不要赶场。',
  },
  urumqi: {
    ids: ['xinjiang-museum', 'grand-bazaar', 'tianchi'],
    en: 'Start with regional history, then browse the market. Give Tianchi a full excursion day and confirm the return pickup time before leaving.',
    zh: '先了解地方历史，再逛巴扎。天池单独安排一日，出发前确认返程接车时间。',
  },
  ...addedNotes,
} satisfies Record<CityId, { ids: [string, string, string]; en: string; zh: string }>;
