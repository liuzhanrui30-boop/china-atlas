// Keep a short question with its reply. When the question alone would take
// more than a third of the viewport, leave room for the start of the answer.
export function answerScroll(viewport:number, content:number, answer:number, question?:number, pending=false,
  card?:{top:number;height:number}){
  const end=Math.max(0,content-viewport);
  if(pending)return end;
  const together=question!==undefined && question<answer && answer-question<=viewport/3;
  let top=(together?question:answer)-12;
  if(card){
    // Keep as much of the reply as fits above the whole card. For a long
    // itinerary start at the title, leaving the actions below the fold.
    if(card.height>viewport)top=card.top-12;
    else{
      const gap=Math.min(16,viewport-card.height);
      top=Math.min(card.top,Math.max(top,card.top+card.height+gap-viewport));
    }
  }
  return Math.min(end,Math.max(0,top));
}
