import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {amountRange,numberText} from '../src/numberText.ts';
import {spendText} from '../src/spending.ts';
import {inventory} from './copy-source.mjs';
import {findSections,guideIndex} from '../src/guideSearch.ts';
import {places} from '../src/catalog.ts';
import {regionCaption,regions} from '../src/regions.ts';
import {toChinese} from '../src/language.ts';
import {displayDate,tripRange} from '../src/dateText.ts';

const banned=/\b(?:smart|intelligent|ai[\s‐‑–-]*powered|powered by ai|sync[ -]?tokens?|snapshots?|modules?|models?|ai planner|traveler toolkit|curated routes|as an? ai|happy to help|as a language model|effortlessly|seamless(?:ly)?|game[ -]changing)\b|智能|智慧助手|AI\s*(?:赋能|驱动)|同步令牌|快照|模块|模型|草案|工具箱|退出所有会话|一键|一站式|畅享|很高兴为|✨|🌟/iu;

const spelling=/\b(?:travelers?|traveling|traveled|favorites?|neighborhoods?|centers?|centered|customiz(?:e[sd]?|ing|ation)|authoriz(?:e[sd]?|ing)|prioritiz(?:e[sd]?|ing)|defenses?|finalizing|acclimatization|organize[sd]?|canceled|canceling)\b/i;
const display=/[a-z]'[a-z]|[a-z]s'(?=\s|[’”.,!?]|$)|\bCNY\b|(?:[6-9]\d|\d{3,})\s*-?\s*(?:min(?:ute)?s?\b|分钟)|\b(?:team routes?|shared (?:routes?|itinerar(?:y|ies)))\b|团队路线|共享路线|翻译器|双语翻译|^(?:Translator|Translation)$/i;
const lines=new Map();
function displayViolation({path,text,line}){
  // Official names, source links and original Commons filenames are immutable.
  const copy=text.replace(/https?:\/\/\S+|(?:Civic|Suzhou|Digital Exhibition|Cultural Arts|Cultural) Center|Holiday Inn (?:Express Guilin|Qingdao) City Center/g,'');
  if(!spelling.test(copy)&&!display.test(copy))return false;
  if(/^src\/(?:field|city)Photos\.ts$/.test(path)&&/\.jpe?g$/i.test(text))return false;
  if(!lines.has(path))lines.set(path,readFileSync(path,'utf8').split('\n'));
  const source=lines.get(path)[line-1];
  // Only layout enums, storage keys, routes and ISO values in data expressions.
  if(text==='center'&&/(?:align\w+|justifyContent|textAlign|block)[^,;}\n]{0,38}['"]center/.test(source))return false;
  if(['favorites','favorites-v1','translation'].includes(text)&&/(?:library|type|case |favorites-v1|translation)/.test(source))return false;
  if(text==='CNY'&&/(?:[=?:,\[]\s*|useState<\w+>\(|select\()'CNY'|display\?'':' CNY'/.test(source)&&!/\b(?:label|title|accessibilityLabel)=/.test(source))return false;
  if(text==='cny'&&path==='src/discovery.ts'||text==='CANCELED'&&path==='server/play.mjs')return false;
  // Old lookup keys, protected Discover input and search aliases.
  if(path==='src/zh.json'&&['Traveler toolkit','Favorites','Translation'].includes(text))return false;
  if(text==='Favorites'&&['src/Explore.tsx','src/guideSearch.ts','src/language.ts'].includes(path))return false;
  if(["Xi'an","Tai'an"].includes(text)&&['src/stayRequest.ts','src/regionalNights.ts'].includes(path))return false;
  // Saved rail estimates are reformatted by railDuration. Printing preserves the original copy.
  if(['src/rail.ts','src/zh.json'].includes(path)&&/^(about |约 )(25–60|30–60|45–90|45–100) (minutes|分钟)$/.test(text))return false;
  if(path==='src/regionFiles.ts'&&['Travelers','Check possible closure before traveling.'].includes(text))return false;
  if(path==='src/regionTasks.ts'&&text==='Check entry for every traveler'&&source.includes('keepCode?'))return false;
  // Private provider instructions, schema descriptions and repair messages are not UI.
  if(/^(?:server\/(?:ai-core|region-tools|sign|translate)\.mjs|src\/(?:agent|requestRules)\.ts)$/.test(path)&&
    /^(?:Total number of travelers|Sight IDs the traveler|Per-day customization|You changed a saved must-see|Required total duration|Read visible Chinese)|\b(?:international traveler|traveler’s language)\b/.test(text))return false;
  // Apostrophes in embedded CSS comments are not rendered.
  return !(path==='src/motion.ts'&&!display.test(copy.replace(/\/\*[\s\S]*?\*\//g,'')));
}

// Only exact non-display literals may be exempt. No page or directory is exempt.
function internal({path,text,line}){
  // The operator's literal URL paths contain "intelligent-service".
  if(path==='src/attractions.json'&&['https://www.jiuzhai.com/intelligent-service/tickets',
    'https://www.jiuzhai.com/intelligent-service/arrival-mode'].includes(text))return true;
  // A hidden search term keeps the old query working. It must lead to the new heading.
  if(path==='src/guideSearch.ts'&&text==='Curated routes')return readFileSync(path,'utf8').split('\n')[line-1].trim()===
    "add('Featured routes', 'Discover', 'route', {route: {name: 'routes'}}, ['Browse routes', 'Curated routes']);";
  // Old English lookup keys are retained for saved 0.9.0 copy. The live app uses the new labels.
  if(path==='src/zh.json'&&['AI Planner','Traveler toolkit','Curated routes'].includes(text))return true;
  // 0.9.0 arrival/departure enum. Changing the wire value invalidates saved trips.
  if(text==='smart'&&['src/backupSchema.ts','src/regionPlan.ts','src/RegionOptions.tsx','src/regionPrompt.ts',
    'src/sharedDays.ts','server/region-tools.mjs'].includes(path))return true;
  // Schema instructions to the provider reference that same enum by name.
  if(path==='server/region-tools.mjs'&&text==='Arrival/departure buffers. Use smart unless instructed. Never assume early arrival or late departure.')return true;
  // Build failures are printed to the operator and are never exported as page text.
  return path==='deploy/github-pages.mjs'&&['Expected the module loader in the Expo export.',
    'The module loader cannot be placed inside the page.'].includes(text);
}

test('app, guides, accessibility text, messages, public pages, admin and store copy use plain language',t=>{
  const rows=inventory();
  const paths=new Set(rows.map(row=>row.path));
  for(const path of ['App.tsx','src/zh.json','src/venueZh.json','src/TravelKit.tsx','src/Membership.tsx',
    'src/SharedReview.tsx','src/DepartureReminder.tsx','src/tripFiles.ts','src/regionFiles.ts',
    'deploy/startup.html','deploy/help.js','deploy/store-pages.mjs','deploy/delete-account.js','deploy/move-page.js',
    'server/admin.html','server/mailer.mjs','server/membership.mjs','server/plan-rules.mjs','docs/google-play.md'])
    assert.ok(paths.has(path),path);
  t.diagnostic(rows.length+' source literals and fragments in '+paths.size+' sources, including non-display values');
  assert.deepEqual(rows.filter(row=>banned.test(row.text)&&!internal(row)),[]);
  assert.deepEqual(rows.filter(displayViolation),[]);
  for(const text of ["I don't know yet","Xi'an","travellers' bags",'1 traveler','Favorites','neighborhood','city center','CNY 3,200',
    '60 min','165 minutes','420 分钟','60-minute visit','Team route','团队路线','翻译器','Translator'])
    assert.ok(displayViolation({text,path:'src/Search.tsx',line:1}),text);
  for(const path of [...paths,'deploy/help.css']){
    if(path.endsWith('.json'))continue;
    assert.doesNotMatch(readFileSync(path,'utf8'),/\b(?:Wand)?Sparkles?\b|background-clip\s*:\s*text|backgroundClip\s*:\s*['"]text/i,path);
  }
  for(const sample of ['Smart','intelligent','AI‑powered','sync token','snapshot','module','model','智能','同步令牌','快照','模块','模型'])
    assert.match(sample,banned);
});

test('Chinese directions quote destinations while titles, buttons and ordinary trip references stay plain',()=>{
  const directions={
    'src/AssistantTools.tsx':['请在“行程”中填写订单上的中文地址。'],
    'src/Backup.tsx':['可在“行程”或备份设置中查看'],
    'src/OfflineGuide.tsx':['个人行程请另存到“行程”页。'],
    'src/RegionalItinerary.tsx':['将路线保存到“行程”后，'],
    'src/RegionalJourney.tsx':['已保存到“行程”，可离线查看。','请在“行程”页保存。','已从“行程”移除。'],
    'src/Rescue.tsx':['可在“行程”里点“替换”找备选景点。'],
  };
  for(const [path,phrases] of Object.entries(directions)){
    const source=readFileSync(path,'utf8');
    for(const phrase of phrases)assert.ok(source.includes(phrase),path+' '+phrase);
  }
  for(const [en,zh] of [['Toolkit','工具'],['Trips','行程'],['Discover','发现'],['Helper','小助手'],
    ['Save to Trips','保存到行程'],['Remove from Trips','从行程移除'],['Back to Discover','返回发现']])
    assert.equal(toChinese(en),zh);
  assert.equal(toChinese('Pick your cities and dates. Get a day-by-day plan you can take offline.'),
    '选好城市和日期，生成每日行程，离线也能看。');
});

test('map captions use a single local name in Chinese and retain both spellings in English',()=>{
  assert.equal(regions.length,34);
  for(const region of regions){
    assert.equal(regionCaption(region,true),region.chinese);
    assert.equal(regionCaption(region,false),region.name+' · '+region.chinese);
  }
});

test('the former route heading is searchable and only the current name is shown',()=>{
  const index=guideIndex(places);
  for(const query of ['Curated routes','Featured routes','精选路线']){
    const [hit]=findSections(index,query);
    assert.equal(hit.title,'Featured routes');
    assert.equal(toChinese(hit.title),'精选路线');
    assert.deepEqual(hit.target,{route:{name:'routes'}});
  }
});

test('the helper and both privacy notices disclose AI answers in both languages',()=>{
  for(const path of ['src/AIPlanner.tsx','src/TravelKit.tsx','deploy/store-pages.mjs']){
    const source=readFileSync(path,'utf8');
    assert.match(source,/(?:AI-generated answers can be wrong|Helper answers are generated by AI and can be wrong)\./,path);
    assert.match(source,/回答由 AI 生成，可能有误。/,path);
  }
});

test('full calendar dates and trip headers use the app language across month and year boundaries',()=>{
  const date='2032-04-10';
  assert.equal(displayDate(date,'en'),'Apr 10, 2032');
  assert.equal(displayDate(date,'zh'),'2032年4月10日');
  assert.equal(displayDate(date,'zh',true),'2032年4月');
  assert.equal(tripRange(date,date,'zh'),'2032年4月10日');
  assert.equal(tripRange(date,'2032-04-13','zh'),'2032年4月10日至13日');
  assert.equal(tripRange(date,'2032-05-02','zh'),'2032年4月10日至5月2日');
  assert.equal(tripRange('2032-12-30','2033-01-03','zh'),'2032年12月30日至2033年1月3日');
  assert.equal(tripRange(date,date,'en'),'Apr 10, 2032');
  assert.match(tripRange(date,'2032-04-12','en'),/^Apr 10\s*–\s*12, 2032$/);
});

test('display amounts group thousands without losing cents, signs or range endpoints',()=>{
  for(const zh of [false,true]){
    assert.equal(numberText(1234567.89,zh),'1,234,567.89');
    assert.equal(amountRange([1234,5678],zh),'1,234–5,678');
    assert.equal(amountRange([1234,1234],zh),'1,234');
    assert.equal(spendText(-123405,zh),'−1,234.05');
  }
});
