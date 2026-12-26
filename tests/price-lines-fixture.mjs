// Runs inside the exported app. React Native Web Text is inline until its
// View makes it a flex item. Each sample needs its own copy of that View.
export async function measurePriceLines(card,{rows,width,scale,fraction=1}){
  await document.fonts.ready;
  const box=card.getBoundingClientRect();
  if(innerWidth!==width||box.width<=0||box.left<0||box.right>innerWidth||card.children.length!==2)
    throw Error('Invalid sight summary '+JSON.stringify({viewport:innerWidth,box,children:card.children.length}));
  const metrics=Array.from(card.children,el=>{
    const css=getComputedStyle(el);
    return {font:parseFloat(css.fontSize),height:parseFloat(css.lineHeight)};
  });
  const group=document.createElement('div');
  const sampleWidth=box.width*fraction;
  Object.assign(group.style,{position:'absolute',visibility:'hidden',width:sampleWidth+'px',top:'0',left:'0',height:'0',overflow:'hidden'});
  function sample(values){
    const pair=card.cloneNode(true);
    pair.removeAttribute('data-testid');
    Array.from(pair.children).forEach((el,i)=>{
      el.textContent=values[i];
      if(scale!==1){
        el.style.fontSize=metrics[i].font*scale+'px';
        el.style.lineHeight=metrics[i].height*scale+'px';
      }
    });
    group.append(pair);
    return pair;
  }
  const samples=rows.map(({values})=>sample(values));
  const rulers=sample(['Ag中','Ag中']);

  // Controls use the same flex layout, text styles and ruler as the catalogue.
  const [one,two]=sample(['One','One\nTwo']).children;
  const [three,cut]=sample(['One\nTwo\nThree','One\nTwo']).children;
  const [wide,clamped]=sample(['Wide '.repeat(60),'One\nTwo\nThree']).children;
  Object.assign(cut.style,{height:metrics[1].height*scale+'px',overflow:'hidden'});
  Object.assign(wide.style,{whiteSpace:'nowrap',overflow:'hidden'});
  Object.assign(clamped.style,{display:'-webkit-box',webkitBoxOrient:'vertical',webkitLineClamp:'2',overflow:'hidden'});
  card.append(group);
  try{
    // Use the actual font at this scale, including Chinese fallback. A short
    // line can have glyphs beyond the line box even with no text cut off.
    const overhang=Array.from(rulers.children,el=>{
      const range=document.createRange();
      range.selectNodeContents(el);
      const b=el.getBoundingClientRect(),font=range.getBoundingClientRect();
      return {top:Math.max(0,b.top-font.top),bottom:Math.max(0,font.bottom-b.bottom)};
    });
    function measure(el){
      const css=getComputedStyle(el),lineHeight=parseFloat(css.lineHeight),b=el.getBoundingClientRect();
      const extra=overhang[el.previousElementSibling?1:0];
      const range=document.createRange();
      range.selectNodeContents(el);
      // One visual line may have several fragments, especially with CJK fallback fonts.
      const fragments=Array.from(range.getClientRects()).filter(r=>r.width>0&&r.height>0);
      const centers=fragments.map(r=>(r.top+r.bottom)/2).sort((a,b)=>a-b);
      let lines=0,last=-Infinity;
      for(const y of centers)if(y-last>lineHeight/2){lines++;last=y}
      const expectedWidth=el.parentElement===card?box.width:sampleWidth;
      const problem=!(lineHeight>0&&b.height>0&&lines>0)?'empty':
        Math.abs(b.width-expectedWidth)>=.5?'width':
        parseInt(css.webkitLineClamp,10)>0?'clamped':
        el.scrollWidth>el.clientWidth+1||el.scrollHeight>el.clientHeight+extra.bottom+1||
          b.height+.5<lines*lineHeight||
          fragments.some(r=>r.top<b.top-extra.top-1||r.bottom>b.bottom+extra.bottom+1)?'clipped':
        lines>2||b.height>2*lineHeight+.5?'too many lines':null;
      return {problem,lines,width:b.width,height:b.height,lineHeight};
    }
    const errors=[],wrapped=new Set();
    function check(pair,id,date){
      const [time,price]=pair.children;
      const bounds=pair.getBoundingClientRect(),a=time.getBoundingClientRect(),b=price.getBoundingClientRect();
      if(a.bottom>b.top+.5||a.top<bounds.top-.5||b.bottom>bounds.bottom+.5||
         [a,b].some(r=>r.left<bounds.left-.5||r.right>bounds.right+.5))
        errors.push({id,date,problem:'overlapping or out of bounds',bounds,a,b});
      for(const el of [time,price]){
        const result=measure(el);
        if(result.problem)errors.push({id,date,text:el.textContent,...result});
        if(id&&el===price&&result.lines>1)wrapped.add(id);
      }
    }
    check(card);
    samples.forEach((pair,i)=>check(pair,rows[i].id,rows[i].date));
    const fixture=[one,two,three,cut,wide,clamped].map(el=>{
      const {problem,lines}=measure(el);
      return problem??lines;
    });
    return {errors,wrapped:[...wrapped],fixture};
  }finally{group.remove()}
}
