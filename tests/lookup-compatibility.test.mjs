import {test} from 'node:test';
import assert from 'node:assert/strict';
import {chineseText} from '../src/dictionary.ts';
import {toChinese} from '../src/language.ts';
import {browseCities} from '../src/regions.ts';
import {findHubs} from '../src/transport.ts';

// New English lookup keys in e66c79d..ccb91b4, plus the existing Translation
// key whose Chinese value changed. Check whole keys so partial translations fail.
const labels=[
  ["How many people are travelling in total? You can say “2 adults and 1 child”.","同行一共几人？可以说「两位成人和一个孩子」。"],
  ["Preview shared trip","预览共享行程"],
  ["Dates, travellers and budget","日期、人数与预算"],
  ["Customise in planner","自定义行程"],
  ["Check 屿见厦门 up to 15 days ahead. With verified Alipay, add a traveller under 其他证件 (other documents) and use a passport. Confirm your pier. Ask at a staffed counter if scanning fails.","可提前最多 15 天在屿见厦门查询。通过实名支付宝进入后，在「其他证件」下添加护照购票人。确认出发码头，刷证异常时到人工窗口核实。"],
  ["Choose between 1 and 20 travellers.","请选择 1 至 20 位游客。"],
  ["Per traveller for this trip. Excludes flights, intercity travel, admission and shopping.","本次行程每人预计花费，不含机票、城际交通、门票和购物。"],
  ["Travellers","同行人数"],
  ["One fewer traveller","少一人"],
  ["One more traveller","多一人"],
  ["Alipay","支付宝"],
  ["Toilet","厕所"],
  ["Tax refund","退税"],
  ["Remove all trips, addresses, favourites and local request drafts on this device? This cannot be undone.","删除本机所有行程、地址、收藏和请求草稿？删除后无法恢复。"],
  ["Hotel addresses, favourites and notes stay on this device. Trip summaries exclude notes and hotel addresses. Deleting local data does not recall shared copies.","酒店地址、收藏和备注保存在本机。行程摘要不含备注和酒店地址。清除本机数据不会撤回已分享的副本。"],
  ["Choose favourites to keep in this plan. Deselect a stop to make it optional.","选中收藏的景点作为必去项，取消选中即可改为可选。"],
  ["Trips between cities","跨城转场次数"],
  ["Favourites","收藏夹"],
  ["Ticket price (¥)","门票（人民币）"],
  ["Free to use (CC0)","可自由使用（CC0）"],
  ["Shared trip","共享行程"],
  ["Buy through the venue, 12306 or an authorised seller. Avoid paying strangers for supposedly sold-out slots.","通过场馆、12306 或授权渠道购票。遇到陌生人兜售所谓售罄的场次时，勿私下付款。"],
  ["Save favourite","添加收藏"],
  ["Remove favourite","取消收藏"],
  ["Favourites could not be saved on this device.","收藏无法保存到本机。"],
  ["Name any guide city to customise it.","可以说出任何攻略城市来调整。"],
  ["Translation","翻译"],
  ["Favorites","收藏夹"],
];
const guides=[
  ["Distances along the Hexi Corridor are substantial. Reserve Mogao before finalising your Dunhuang dates.","河西走廊路程很长。先约好莫高窟，再确定敦煌日期。"],
  ["Guangzhou South is outside the centre. Allow for the metro ride and station security before boarding.","广州南站不在市中心。上车前要留出坐地铁和安检的时间。"],
  ["Shanhaiguan’s old defences","山海关古城防"],
  ["Chengde South is outside the historic centre. Prearrange transport for remote wall sections and confirm the return.","承德南站不在老城。去偏远长城段要提前订车，并确认回程。"],
  ["Foreign passport holders should confirm Tibet permit arrangements through a licensed travel agency before booking. Keep the first Lhasa days light for acclimatisation.","外国护照持有人订票前，要先通过有资质的旅行社确认进藏许可。到拉萨的头几天放慢节奏，适应高原。"],
  [browseCities.Dalian,'上午沿滨海路走一段，再去市中心附近吃海鲜。海边有些步道没有遮挡，出发前先看好出口。'],
];

test('R9w labels and guide sentences resolve to their complete Chinese entries',()=>{
  const {words,guide}=chineseText();
  for(const [pairs,dictionary] of [[labels,words],[guides,guide]]){
    for(const [en,zh] of pairs){
      assert.equal(dictionary[en],zh,en);
      assert.equal(toChinese(en),zh,en);
    }
  }
});

test('both spellings of each renamed airport still find the original code',()=>{
  const airports=[
    ["Arxan Yi'ershi","YIE"],
    ["Anshan Teng'ao","AOG"],
    ["Baicheng Chang'an","DBC"],
    ["Huai'an Lianshui","HIA"],
    ["Jining Da'an","JNG"],
    ["Shenzhen Bao'an","SZX"],
    ["Qionghai Bo'ao","BAR"],
    ["Panzhihua Bao'anying","PZI"],
    ["Pu'er Simao","SYM"],
    ["Yan'an Nanniwan","ENY"],
    ["Xi'an Xianyang","XIY"],
  ];
  for(const [oldName,code] of airports){
    const name=oldName.replaceAll("'",'’');
    for(const query of [oldName,name,code]){
      const [hub]=findHubs(query,'air');
      assert.equal(hub?.code,code,query);
      assert.equal(hub.en,name);
    }
  }
});
