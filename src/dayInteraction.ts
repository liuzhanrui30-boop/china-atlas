// A close callback belongs to the sheet that started its exit animation.
// A duplicate callback must never dismiss the newly revealed sheet.
export function dismissLayer<T>(layers:T[],leaving:T){
  return layers.at(-1)===leaving?layers.slice(0,-1):layers;
}

// Let the native ScrollView own vertical and diagonal drags. A short sideways
// movement can cancel a row press without committing a day change.
export function horizontalDrag(dx:number,dy:number){
  return Math.abs(dx)>12&&Math.abs(dx)>Math.abs(dy)*1.6;
}
export function swipeDay(dx:number,dy:number){
  return horizontalDrag(dx,dy)&&Math.abs(dx)>65?(dx<0?1:-1):0;
}
