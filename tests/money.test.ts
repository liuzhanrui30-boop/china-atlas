import test from 'node:test';
import assert from 'node:assert/strict';
import {includedRates,validateRates,publishedCodes,rateAge} from '../src/rates';
import {capsByCurrency,quote,withManual,readMoney,convertedText,convertedBand,currencies,defaultMoney,rateValue,dailyRange,dailyText,parseRate} from '../src/money';
import {findRoutes,type FinderInput} from '../src/routeFinder';
import {places} from '../src/catalog';

const usd={...defaultMoney,currency:'USD' as const};
const now=Date.parse(includedRates.date+'T13:20:00Z');
const request:FinderInput={start:'2030-04-13',days:7,people:2,theme:'Nature',budget:'Comfort',oneHotel:false,limit:1500,limitCurrency:'USD'};
test('published data validates, cross-rates are reversible and unsupported currencies have no implied rate',()=>{
  assert.deepEqual(validateRates(includedRates,now),includedRates);
  assert.equal(validateRates({...includedRates,date:'2099-01-01'},now),undefined);
  assert.equal(validateRates({...includedRates,units:{...includedRates.units,USD:-1}},now),undefined);
  assert.equal(rateAge(includedRates,now+10*86400000),10);
  assert.equal(new Set(currencies).size,currencies.length);
  for(const from of publishedCodes)for(const to of publishedCodes){
    const a=quote(usd,from,to)!,b=quote(usd,to,from)!;
    assert.ok(Number.isFinite(a.factor)&&Math.abs(a.factor*b.factor-1)<1e-12);
    assert.equal(a.source,from===to?'same':'ecb');
  }
  assert.equal(quote(usd,'MOP','USD'),undefined);
  assert.equal(quote(usd,'TWD','CNY'),undefined);
  assert.equal(convertedText(usd,'JPY' as string,[10,100])?.includes('USD'),true);
  assert.equal(convertedText(usd,'TWD',[10,100]),undefined);
});
test('manual quotes apply to exactly one pair and survive a round trip through storage',()=>{
  const state=withManual(usd,'CNY','USD',7.5);
  const parsed=readMoney({...JSON.parse(JSON.stringify(state)),key:'private',custom:{...state.custom,'MOP/USD':-1,'BAD/CNY':1,'TWD/JPY':Infinity}},now);
  assert.deepEqual(parsed.custom,{'USD/CNY':7.5});
  assert.deepEqual(quote(parsed,'CNY','USD'),{factor:1/7.5,source:'manual'});
  assert.equal(quote(parsed,'USD','CNY')!.factor,7.5);
  assert.deepEqual(quote(parsed,'EUR','CNY'),quote(usd,'EUR','CNY'));
  assert.deepEqual(withManual(parsed,'USD','CNY').custom,{});
  assert.equal(quote(withManual(parsed,'USD','CNY',.15),'CNY','USD')?.factor,.15);
  assert.deepEqual(quote(withManual(parsed,'MOP','USD',8.2),'USD','MOP'),{factor:8.2,source:'manual'});
  for(const rate of [1e-7,.000123,1,10,12,120,10350,1e7])assert.equal(parseRate(rateValue(rate)),rate);
  for(const invalid of ['-1','1e3','0','1,000.2','99x','Infinity','1 000','1.2.3','0.00000001'])assert.equal(parseRate(invalid),undefined);
  assert.equal(parseRate('０，０５'),.05);
});
test('group estimates round out, available spending rounds down, daily estimates do not accumulate rounding',()=>{
  const rates=withManual(usd,'CNY','USD',6.75);
  assert.deepEqual(convertedBand(rates,'CNY',[675,1351]),[100,201]);
  assert.equal(dailyText(rates,'CNY',[135,270],2,2),'≈ USD 5–10');
  assert.deepEqual(dailyRange([15,26],2,3),[2,5]);
  assert.equal(capsByCurrency(rates,'USD',5).CNY,33);
  assert.equal(capsByCurrency(rates,'USD',5).MOP,undefined);
  assert.deepEqual(capsByCurrency(rates,'USD',0),{});
});
test('a hard maximum includes only priced whole-group plans inside the selected currency cap',()=>{
  const rates=withManual(usd,'CNY','USD',6.75);
  const results=findRoutes(request,places,rates);
  assert.ok(results.length>0);
  for(const m of results){
    assert.ok(!m.preliminary);
    const conversion=quote(rates,m.currency,'USD');
    assert.ok(conversion);
    assert.ok(m.total[1]*conversion.factor<=request.limit!);
  }
  assert.equal(findRoutes({...request,limit:1},places,rates).length,0);
  assert.equal(findRoutes({...request,theme:'Nature',limitCurrency:'VND'},places,rates).length,0);
});
