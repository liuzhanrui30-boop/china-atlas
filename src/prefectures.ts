import {cities,cityIds} from './catalog';
import {regions} from './regions';
import {searchText,spellingMatch} from './searchWords';
import {cityNicknames,normalize} from './sightNames';

// Search-only index. Province key followed by pinyin + Simplified Chinese.
// The other 29 prefecture-level cities have full guides in the catalogue.
// Keep homonyms separate and never apply typo correction to this list.
const names=`ah hefei合肥 wuhu芜湖 bengbu蚌埠 huainan淮南 maanshan马鞍山 huaibei淮北 tongling铜陵 anqing安庆 chuzhou滁州 fuyang阜阳 suzhou宿州 luan六安 bozhou亳州 chizhou池州 xuancheng宣城
fj fuzhou福州 putian莆田 sanming三明 quanzhou泉州 zhangzhou漳州 nanping南平 longyan龙岩 ningde宁德
gs lanzhou兰州 jiayuguan嘉峪关 jinchang金昌 baiyin白银 tianshui天水 wuwei武威 zhangye张掖 pingliang平凉 jiuquan酒泉 qingyang庆阳 dingxi定西 longnan陇南
gd shaoguan韶关 zhuhai珠海 shantou汕头 foshan佛山 jiangmen江门 zhanjiang湛江 maoming茂名 zhaoqing肇庆 huizhou惠州 meizhou梅州 shanwei汕尾 heyuan河源 yangjiang阳江 qingyuan清远 dongguan东莞 zhongshan中山 chaozhou潮州 jieyang揭阳 yunfu云浮
gx nanning南宁 liuzhou柳州 wuzhou梧州 beihai北海 fangchenggang防城港 qinzhou钦州 guigang贵港 yulin玉林 baise百色 hezhou贺州 hechi河池 laibin来宾 chongzuo崇左
gz liupanshui六盘水 zunyi遵义 anshun安顺 bijie毕节 tongren铜仁
hi haikou海口 sansha三沙 danzhou儋州
he shijiazhuang石家庄 tangshan唐山 qinhuangdao秦皇岛 handan邯郸 xingtai邢台 baoding保定 zhangjiakou张家口 cangzhou沧州 langfang廊坊 hengshui衡水
hl qiqihar齐齐哈尔 jixi鸡西 hegang鹤岗 shuangyashan双鸭山 daqing大庆 yichun伊春 jiamusi佳木斯 qitaihe七台河 mudanjiang牡丹江 heihe黑河 suihua绥化
ha zhengzhou郑州 kaifeng开封 pingdingshan平顶山 anyang安阳 hebi鹤壁 xinxiang新乡 jiaozuo焦作 puyang濮阳 xuchang许昌 luohe漯河 sanmenxia三门峡 nanyang南阳 shangqiu商丘 xinyang信阳 zhoukou周口 zhumadian驻马店
hb huangshi黄石 shiyan十堰 yichang宜昌 xiangyang襄阳 ezhou鄂州 jingmen荆门 xiaogan孝感 jingzhou荆州 huanggang黄冈 xianning咸宁 suizhou随州
hn zhuzhou株洲 xiangtan湘潭 hengyang衡阳 shaoyang邵阳 yueyang岳阳 changde常德 yiyang益阳 chenzhou郴州 yongzhou永州 huaihua怀化 loudi娄底
jl changchun长春 jilin吉林 siping四平 liaoyuan辽源 tonghua通化 baishan白山 songyuan松原 baicheng白城
js wuxi无锡 xuzhou徐州 changzhou常州 nantong南通 lianyungang连云港 huaian淮安 yancheng盐城 yangzhou扬州 zhenjiang镇江 taizhou泰州 suqian宿迁
jx nanchang南昌 pingxiang萍乡 jiujiang九江 xinyu新余 yingtan鹰潭 ganzhou赣州 jian吉安 yichun宜春 fuzhou抚州 shangrao上饶
ln dalian大连 anshan鞍山 fushun抚顺 benxi本溪 dandong丹东 jinzhou锦州 yingkou营口 fuxin阜新 liaoyang辽阳 panjin盘锦 tieling铁岭 chaoyang朝阳 huludao葫芦岛
nm baotou包头 wuhai乌海 chifeng赤峰 tongliao通辽 eerduosi鄂尔多斯 hulunbeier呼伦贝尔 bayannaoer巴彦淖尔 wulanchabu乌兰察布
nx shizuishan石嘴山 wuzhong吴忠 guyuan固原 zhongwei中卫
qh haidong海东
sn tongchuan铜川 baoji宝鸡 xianyang咸阳 weinan渭南 yanan延安 hanzhong汉中 yulin榆林 ankang安康 shangluo商洛
sd jinan济南 zibo淄博 zaozhuang枣庄 dongying东营 yantai烟台 weifang潍坊 jining济宁 taian泰安 weihai威海 rizhao日照 linyi临沂 dezhou德州 liaocheng聊城 binzhou滨州 heze菏泽
sx taiyuan太原 yangquan阳泉 changzhi长治 jincheng晋城 shuozhou朔州 jinzhong晋中 yuncheng运城 xinzhou忻州 linfen临汾 lvliang吕梁
sc zigong自贡 panzhihua攀枝花 luzhou泸州 deyang德阳 mianyang绵阳 guangyuan广元 suining遂宁 neijiang内江 leshan乐山 nanchong南充 meishan眉山 yibin宜宾 guangan广安 dazhou达州 yaan雅安 bazhong巴中 ziyang资阳
xz rikaze日喀则 changdu昌都 linzhi林芝 shannan山南 naqu那曲
xj kelamayi克拉玛依 tulufan吐鲁番 hami哈密
yn qujing曲靖 yuxi玉溪 baoshan保山 zhaotong昭通 puer普洱 lincang临沧
zj ningbo宁波 wenzhou温州 jiaxing嘉兴 huzhou湖州 shaoxing绍兴 jinhua金华 quzhou衢州 zhoushan舟山 taizhou台州 lishui丽水`;
export type Province=typeof regions[number];
const provinces=new Map<string,Province[]>();
for(const row of names.split('\n')){
  const [id,...entries]=row.split(' ');
  const region=regions.find(r=>r.id===id)!;
  for(const entry of entries){
    const [,pinyin,han]=/^([a-z]+)(.+)$/.exec(entry)!;
    if(region.cities.some(city=>normalize(city)===pinyin))continue;
    for(const key of [pinyin!,han!])provinces.set(key,[...provinces.get(key)??[],region]);
  }
}

const aliases:Record<string,string>={
  luliang:'lvliang',ordos:'eerduosi',hulunbuir:'hulunbeier',bayannur:'bayannaoer',ulanqab:'wulanchabu',
  shigatse:'rikaze',chamdo:'changdu',nyingchi:'linzhi',nagqu:'naqu',karamay:'kelamayi',turpan:'tulufan',
};
const covered=cityIds.map(id=>({city:cities[id],keys:[id,cities[id].name,cities[id].chinese,...cityNicknames[id]??[]].map(normalize)}));
// Some names have a short city guide on the regional page only.
const regional=new Set(regions.flatMap(r=>r.cities.map(normalize)));
export function missingCity(key:string){
  const name=key.replace(/市$|city$/,'');
  if(regional.has(name))return;
  return provinces.get(Object.hasOwn(aliases,name)?aliases[name]!:name);
}

export function cityLookup(input:string){
  const key=normalize(searchText(input)).replace(/市$|city$/,'');
  if(!key)return {};
  const exact=covered.find(item=>item.keys.includes(key));
  if(exact)return {city:exact.city};
  const provinces=missingCity(key);
  if(provinces)return {provinces};
  if(regional.has(key))return {};
  return {guess:covered.find(item=>spellingMatch(key,item.keys))?.city};
}
