import {test} from 'node:test';
import assert from 'node:assert/strict';
import {passLine} from '../src/passDates';
import {listedOffer, type StoreOffer} from '../src/billing';

for(const zone of ['America/Los_Angeles','Australia/Sydney']){
  test(zone+' phones show the same China start, last usable day and timed expiry',()=>{
    const prior=process.env.TZ;
    try{
      process.env.TZ=zone;
      assert.equal(Intl.DateTimeFormat().resolvedOptions().timeZone,zone);
      const at=(time:string)=>Date.parse('2032-04-10T'+time+'+08:00');
      const pass=(time:string)=>({
        product:'fixture',state:'active' as const,today:'2032-04-01',latestDate:'2032-05-01',
        startsAt:at(time)-86400000,endsAt:at(time),
      });
      const scheduled={...pass('00:00'),state:'scheduled' as const,startsAt:at('00:00'),endsAt:at('00:00')+86400000};
      assert.equal(passLine(scheduled,false),'Your pass starts on Apr 10, 2032');
      assert.equal(passLine(scheduled,true),'通行证将于 2032年4月10日 生效');
      assert.equal(passLine(pass('00:00'),false),'Last day: Apr 9, 2032');
      assert.equal(passLine(pass('00:00'),true),'最后可用日：2032年4月9日');
      assert.equal(passLine(pass('12:30'),false),'Ends Apr 10, 2032 at 12:30 China time');
      assert.equal(passLine(pass('12:30'),true),'通行证有效期至 2032年4月10日 12:30（中国时间）');
      assert.equal(passLine(pass('23:45'),false),'Ends Apr 10, 2032 at 23:45 China time');
    }finally{
      if(prior===undefined)delete process.env.TZ;
      else process.env.TZ=prior;
    }
  });
}

test('only the server can supply a pass length, even when the store includes duration text',()=>{
  const offer:StoreOffer={product:'fixture',type:'pass',name:'Trip pass',price:'Play price',duration:'Unverified store description'};
  const listed=(days?:number,zh=false)=>listedOffer(offer,{obfuscatedAccountId:'account',
    supportedProducts:[{type:'pass',product:offer.product,days}]},zh);
  for(const days of [undefined,0,-1,1.5,Infinity])assert.equal(listed(days),undefined);
  assert.deepEqual(listed(1),{...offer,days:1,duration:'1 day'});
  assert.deepEqual(listed(3),{...offer,days:3,duration:'3 days'});
  assert.deepEqual(listed(3,true),{...offer,days:3,duration:'3 天'});
});
