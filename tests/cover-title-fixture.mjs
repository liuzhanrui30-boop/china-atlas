// Playwright runs this on the mounted heading. Keep the ruler and the controls
// on the same page so they use the browser's actual fonts and fallback glyphs.
export async function measureCoverTitle(heading,controls){
  await document.fonts.ready;
  const panel=heading.closest('[data-testid="illustrated-title"]'),hero=panel.closest('[data-hero]');
  const rect=({left,right,top,bottom})=>({left,right,top,bottom});
  const box=el=>rect(el.getBoundingClientRect());
  const range=document.createRange();

  // A Range measures the font box, which can extend above or below a CSS
  // line box. Measure each edge independently on an unconstrained single line.
  const probe=heading.cloneNode(false);
  probe.textContent=heading.textContent;
  Object.assign(probe.style,{position:'fixed',left:'0',top:'0',display:'block',whiteSpace:'nowrap',
    visibility:'hidden',width:'max-content',height:'auto',maxHeight:'none',overflow:'visible',webkitLineClamp:'none'});
  panel.append(probe);
  let overhang;
  try{
    range.selectNodeContents(probe);
    const line=box(probe),font=range.getBoundingClientRect();
    overhang={top:Math.max(0,line.top-font.top),bottom:Math.max(0,font.bottom-line.bottom)};
  }finally{probe.remove()}

  function measure(title,backing,frame){
    const css=getComputedStyle(title),clips=[];
    let clamped=false,hidden=false;
    for(let node=title;node;node=node.parentElement){
      const style=getComputedStyle(node);
      if(parseInt(style.webkitLineClamp,10)>0||parseInt(style.lineClamp,10)>0)clamped=true;
      if(style.visibility!=='visible'||Number(style.opacity)===0)hidden=true;
      const x=style.overflowX!=='visible',y=style.overflowY!=='visible';
      if(!x&&!y)continue;
      const b=box(node),left=b.left+node.clientLeft,top=b.top+node.clientTop;
      clips.push({x,y,left,top,right:left+node.clientWidth,bottom:top+node.clientHeight});
    }
    // Wrapped spaces can hang outside the line. Measure the words, including
    // each fragment of a Chinese run that spans more than one line.
    const words=[],walker=document.createTreeWalker(title,NodeFilter.SHOW_TEXT);
    for(let node; (node=walker.nextNode());){
      for(const word of node.data.matchAll(/\S+/gu)){
        range.setStart(node,word.index);
        range.setEnd(node,word.index+word[0].length);
        for(const r of range.getClientRects())if(r.width&&r.height)words.push(rect(r));
      }
    }
    const covered=words.some(r=>[.1,.5,.9].some(fraction=>{
      const hit=document.elementFromPoint(r.left+(r.right-r.left)*fraction,(r.top+r.bottom)/2);
      return !hit||!title.contains(hit);
    }));
    // The fade is positioned above the panel. All in-flow content, including
    // the secondary name, must fit down to its lower edge.
    const bottom=box(backing).bottom;
    const spills=Array.from(backing.children).some(child=>getComputedStyle(child).position!=='absolute'&&box(child).bottom>bottom+1);
    return {words,clips,overhang,clamped,hidden,covered,spills,width:innerWidth,hero:box(frame),backing:box(backing),
      background:getComputedStyle(backing).backgroundColor,color:css.color,lineHeight:parseFloat(css.lineHeight),
      text:title.innerText.trim(),overflow:[title,backing].some(el=>el.scrollWidth>el.clientWidth+1)};
  }

  // The caption normally lets taps through to the photograph. Include it
  // and non-interactive overlays in hit testing without changing paint order.
  const hits=document.createElement('style');
  hits.textContent='[data-hero] * {pointer-events:auto!important}';
  document.head.append(hits);
  const stage=document.createElement('div');
  try{
    const actual=measure(heading,panel,hero),fixture={};
    if(controls){
      stage.setAttribute('data-hero','');
      Object.assign(stage.style,{position:'fixed',inset:'0',zIndex:'2147483647',overflow:'hidden'});
      const backing=panel.cloneNode(false),wrapper=document.createElement('div'),title=heading.cloneNode(false);
      backing.removeAttribute('data-testid');
      Object.assign(backing.style,{position:'relative',padding:'1em',height:4*actual.lineHeight+'px'});
      Object.assign(wrapper.style,{display:'flex',flexDirection:'column'});
      title.style.whiteSpace='pre-wrap';
      wrapper.append(title);
      backing.append(wrapper);
      stage.append(backing);
      document.body.append(stage);
      const take=()=>measure(title,backing,stage);
      title.textContent='Atlas';
      fixture.one=take();
      title.textContent='Atlas\nChina';
      fixture.two=take();
      Object.assign(wrapper.style,{height:actual.lineHeight+'px',overflow:'hidden'});
      fixture.cut=take();
      Object.assign(wrapper.style,{height:'auto',overflow:'visible'});
      Object.assign(title.style,{display:'-webkit-box',webkitBoxOrient:'vertical',webkitLineClamp:'1',overflow:'hidden'});
      fixture.clamp=take();
      Object.assign(title.style,{display:'block',webkitLineClamp:'none',overflow:'visible',whiteSpace:'nowrap'});
      title.textContent='Atlas '.repeat(12);
      fixture.wide=take();
      title.textContent='Atlas';
      const mask=document.createElement('div');
      Object.assign(mask.style,{position:'absolute',inset:'0',backgroundColor:'black',pointerEvents:'none'});
      backing.append(mask);
      fixture.covered=take();
      mask.remove();
      title.style.transform='translateY('+backing.clientHeight+'px)';
      fixture.low=take();
    }
    return {actual,fixture};
  }finally{stage.remove();hits.remove()}
}

export function titleResult(m){
  if(m.hidden||!m.text||!m.words.length||!(m.lineHeight>0))return 'missing';
  if(m.color!=='rgb(255, 255, 255)'||/^rgba\(.*,[ ]*0\)$/.test(m.background))return 'colour';
  if(m.clamped)return 'clamped';
  const {backing,hero,overhang}=m;
  if(m.overflow||backing.right<=backing.left||backing.left< -1||backing.right>m.width+1)return 'width';
  if(m.spills)return 'backing';
  const centers=[];
  for(const r of m.words){
    if(r.left<Math.max(0,hero.left,backing.left)-1||r.right>Math.min(m.width,hero.right,backing.right)+1)return 'width';
    if(r.top<Math.max(hero.top,backing.top)-1||r.bottom>Math.min(hero.bottom,backing.bottom)+1)return 'backing';
    for(const c of m.clips){
      if(c.x&&(r.left<c.left-1||r.right>c.right+1))return 'clipped';
      if(c.y&&(r.top<c.top-overhang.top-.5||r.bottom>c.bottom+overhang.bottom+.5))return 'clipped';
    }
    const y=(r.top+r.bottom)/2;
    if(!centers.some(center=>Math.abs(center-y)<m.lineHeight/2))centers.push(y);
  }
  return m.covered?'covered':centers.length;
}
