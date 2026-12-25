// Recorded, localized display fields. No prices or periods supplied by the app.
export function storeOffers(zh){
  const name=zh?'中国旅行小助手':'China Atlas Helper';
  const price=zh?'商店价格':'Store price';
  return [
    {product:'membership',type:'subscription',name:name+(zh?'会员订阅':' membership'),price,
      renewal:zh?'商店提供的续订周期':'Renewal period from the store'},
    {product:'travel',type:'pass',name:name+(zh?'旅程通行证':' trip pass'),price},
    {product:'extended',type:'pass',name:name+(zh?'长途旅行多城市路线和跨城列车换乘规划通行证':' pass for longer trips with several cities and train connections'),price},
  ];
}
// Independent account response. Play doesn't decide how long a trip pass lasts.
const lengths={travel:9,extended:17};
export const capabilities=offers=>offers.map(({product,type})=>type==='pass'?
  {product,type,days:lengths[product]}:{product,type});
