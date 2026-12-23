import assert from 'node:assert/strict';

// Midweek museum, early inbound flight, two rail legs, late departure.
// The saved object uses the 0.9.0 schema, without any R4 timing metadata.
export const cityDays=[
  ['arrival',0,'visit:qianmen','dinner','move:qianmen'],
  ['full',1,'visit:palace','lunch','move:palace'],
  ['travel',2,'visit:muslim-quarter','breakfast','terminal'],
  ['departure',6,'visit:bund','breakfast','move:bund'],
];
export const dayStore={
  activeId:'trip-r4',items:[{id:'trip-r4',name:'Beijing → Xi’an → Shanghai',updatedAt:'2030-05-01T00:00:00.000Z',
    trip:{preferences:{start:'2030-05-20',days:7,cities:['beijing','xian','shanghai'],arrival:'beijing',departure:'shanghai',
      pace:'Balanced',budget:'Comfort',interests:['History','Food'],arrivalTime:'09:20',departureTime:'19:30',startTime:'09:00'},
      checked:[],stays:{beijing:'私人地址 425'},days:[
        {date:'2030-05-20',kind:'arrival',city:'beijing',stops:['qianmen']},
        {date:'2030-05-21',kind:'explore',city:'beijing',stops:['palace','jingshan']},
        {date:'2030-05-22',kind:'rail',city:'xian',stops:['muslim-quarter'],rail:{from:'beijing',to:'xian',
          leaving:'Beijing West · 北京西站',arriving:'Xi’an North · 西安北站',estimate:'about 4–6 hours',long:true}},
        {date:'2030-05-23',kind:'explore',city:'xian',stops:['army']},
        {date:'2030-05-24',kind:'rail',city:'shanghai',stops:[],rail:{from:'xian',to:'shanghai',
          leaving:'Xi’an North · 西安北站',arriving:'Shanghai Hongqiao · 上海虹桥站',estimate:'about 6–8 hours',long:true}},
        {date:'2030-05-25',kind:'explore',city:'shanghai',stops:['yuyuan','nanjing-road']},
        {date:'2030-05-26',kind:'departure',city:'shanghai',stops:['bund']},
      ]}}],
};
export async function openDayTrip(page,root,store=dayStore,name=/^(Beijing → Xi’an → Shanghai|北京 → 西安 → 上海)/){
  await page.evaluate(data=>localStorage.setItem('china-atlas:trips-v2',JSON.stringify(data)),store);
  await page.goto(new URL('trips/',root).href);
  await page.getByTestId('atlas-ready').waitFor();
  await page.getByRole('button',{name}).click();
  await page.getByTestId('open-day-0').waitFor();
}

// Check which sheet is interactive after each dismissal. In particular the
// saved address is also printed in the overview under the driver card.
export async function closeHotelCard(page,address,lang='en',doubleClose=false){
  const zh=lang==='zh';
  const button=name=>page.getByRole('button',{name,exact:true});
  const close=button(zh?'关闭':'Close');
  const card=page.getByTestId('day-card');
  assert.match(await card.innerText(),address);
  if(doubleClose)await close.dblclick();
  else await close.click();
  await card.waitFor({state:'detached'});
  await button(zh?'给司机看':'Show to driver').waitFor();
  await close.click();
  await button(zh?'出门前':'Before you go').waitFor();
  await close.click();
  await page.locator('[data-testid^="day-page-"]').waitFor({state:'detached'});
}
