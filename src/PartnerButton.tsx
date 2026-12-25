import {Platform,View} from 'react-native';
import {cities} from './catalog';
import {useLanguage} from './language';
import {partnerLinks,type PartnerLink} from './partnerLinks';
import {flightOnly,type Rail} from './rail';
import {Button,T} from './ui';

export const partners=partnerLinks(Platform.OS);
type Open={openUrl:(url:string)=>void};

export function PartnerButton({link,openUrl}:Open&{link?:PartnerLink}){
  const zh=useLanguage()==='zh';
  if(!link)return null;
  const site=link.provider==='booking'?'Booking.com':'Trip.com';
  const label={
    hotel:zh?'在 '+site+' 查住宿':'Search hotels on '+site,
    ticket:zh?'在 '+site+' 查门票':'Check tickets on '+site,
    train:zh?'在 '+site+' 查火车票':'Check trains on '+site,
    transfer:zh?'在 '+site+' 查接机服务':'Find airport transfers on '+site,
  }[link.screen];
  return <View style={{gap:4}} testID={'partner-'+link.screen}>
    <Button mode="outline" icon="external" onPress={()=>openUrl(link.url)}>{label}</Button>
    <T raw kind="small">{zh?'China Atlas 可能会获得佣金。':'China Atlas may earn a commission.'}
      {link.samePrice?(zh?'你支付的价格不变。':' Your price stays the same.'):''}</T>
  </View>;
}

export function TrainPartner({leg,date,openUrl}:Open&{leg:Rail;date:string}){
  // A Macao journey can end with a border transfer, not a train to the city.
  if(leg.ferry||flightOnly(leg)||leg.from==='macao'||leg.to==='macao')return null;
  const link=partners.train(cities[leg.from].name,cities[leg.to].name,date);
  return <PartnerButton {...{link,openUrl}}/>;
}
