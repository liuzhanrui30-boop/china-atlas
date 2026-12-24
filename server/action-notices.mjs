import {adviceOnly} from '../src/requestRules.ts';

// Classify the traveller's request, never the wording of a supposed success.
// Keep coordinated advice together ("How do I book and pay?"), but allow a
// separate instruction after it ("... and please move day two").
function advice(s){
  return adviceOnly(s)||
    /^(?:how|where|why|when|what|which|should (?:I|we)|(?:do|will|must) (?:I|we)|(?:can|could) I|(?:can|could) we (?:pay|book|reserve|buy)|is it|is there|are there)\b|\b(?:tell me|explain|show me|do not|don['’]t|never|how to|where to)\b/i.test(s)||
    /(?:怎么|如何|在哪|哪里|何时|是否|什么时候|什么|需要提前|多少钱|要不要|能否自己|可以用|不要|不用|别)|(?:需要|可以|能不能)(?!.*(?:帮我|替我|给我|帮忙|代我)).*(?:吗|么)$/.test(s);
}
const purchase=/\b(?:book|reserve|buy|purchase|pay|make (?:a |the )?(?:booking|reservation|payment))\b|代订|代购|预约|预订|预定|订(?:票|房|座|酒店|餐厅|位)|(?:帮我|替我|给我|帮忙)订|定(?:票|房|酒店)|买|购票|付款|支付(?!宝)|付钱|付(?:定金|押金)/i;
const change=/\b(?:replan|edit|change|update|adjust|swap|switch|reschedule|move|shift|drop|replace|add|remove|skip|shorten|extend|reorder|revise|leave out|slow down|less walking|more relaxed|(?:lower|raise|reduce) (?:my |the |our )?budget|(?:set|start) (?:my |the )?(?:day|trip|start)|(?:start|leave) at|make (?:it|my|our|the|this))\b/i;
const changeZh=/重排|重新(?:规划|安排)|调整|修改|调低|调高|降低预算|改成|改到|改为|调到|换成|换到|移动|移到|挪到|对调|互换|调换|删|去掉|移除|取消|跳过|加上|加入|添加|加一|少走|放慢|轻松|行程太累|把.{1,30}改/;

export function actionNotices(question,lang,attached,readOnly){
  const clauses=question.normalize('NFKC').split(/[.!?,;\n。！？；，]|\band (?=please|can you|could you)|并且?/iu);
  const direct=clauses.map(s=>s.trim()).filter(s=>s&&!advice(s));
  const booking=direct.some(s=>purchase.test(s));
  const edit=attached&&!readOnly&&direct.some(s=>change.test(s)||changeZh.test(s));
  const zh=lang==='zh';
  return (content,proposal)=>{
    const lines=[];
    if(booking)lines.push(zh?'China Atlas 不代订，也不代付款。':'China Atlas does not book or pay for you.');
    if(edit&&!proposal){
      // Normalise a repeated disclosure, including contractions and honorifics.
      content=content.replace(zh?/[您你]的行程没有改动。/g:/Your trip (?:hasn['’]t changed|is unchanged)\./gi,'');
      lines.push(zh?'行程没有改动。':'Your trip has not changed.');
    }
    for(const line of lines)content=content.replaceAll(line,'').trim();
    if(lines.length)content=content.replace(/\n{3,}/g,'\n\n');
    return [content,...lines].filter(Boolean).join('\n');
  };
}
