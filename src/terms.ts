export function questionLimit(value:unknown){
  return typeof value==='number'&&Number.isSafeInteger(value)&&value>0?value:undefined;
}

export function membershipBenefit(zh:boolean,value?:number){
  const n=questionLimit(value);
  if(!n)return zh?'可向小助手提问更多次，每日有上限。':'More Helper questions. Daily limits apply.';
  return zh?'每天最多可向小助手提问 '+n+' 次':'Up to '+n+' Helper '+(n===1?'question':'questions')+' a day';
}

export function membershipTerms(zh:boolean,value?:number,apple=false){
  const limit=questionLimit(value);
  const allowance=limit?membershipBenefit(zh,limit)+(zh?'。每日 UTC 零点重置。':'. The limit resets at midnight UTC.'):
    zh?'每日提问有上限。':'Daily question limits apply.';
  // Expo replaces EXPO_OS at bundle time. This module also runs without React Native.
  if(process.env.EXPO_OS==='ios'||apple)return zh?'会员仅限一个账号使用。'+allowance+'通行证按中国时间计算，生效前可更改日期。删除账号不会取消订阅。请在 Apple 账户中另行取消。有效订阅可在新账号中恢复。':
    'Membership is for one account. '+allowance+' Pass dates use China time. You can change a future start until the pass begins. Deleting your account does not cancel a subscription. Cancel separately in your Apple Account. You can restore an active subscription in a new account.';
  return zh?(limit?'会员仅限一个账号使用。':'会员仅限一个账号使用，')+allowance+'通行证按中国时间计算，生效前可更改日期。请在续订前到 Google Play 取消订阅，删除账号不会取消订阅。':
    'Membership is for one account. '+allowance+' Pass dates use China time. You can change a future start until the pass begins. Cancel subscriptions in Google Play before renewal. Deleting your account does not cancel a subscription.';
}
