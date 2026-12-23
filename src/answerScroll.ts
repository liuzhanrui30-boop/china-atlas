// Keep a short question with its reply. When the question alone would take
// more than a third of the viewport, leave room for the start of the answer.
export function answerScroll(viewport:number, content:number, answer:number, question?:number, pending=false){
  const end=Math.max(0,content-viewport);
  if(pending)return end;
  const together=question!==undefined && question<answer && answer-question<=viewport/3;
  return Math.min(end,Math.max(0,(together?question:answer)-12));
}
