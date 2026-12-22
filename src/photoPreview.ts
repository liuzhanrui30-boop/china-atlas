// The original file and its name stay in the browser. Canvas creates a new
// JPEG containing only the rendered pixels. Never upload the selected File.
export async function chooseSign():Promise<string|undefined>{
  const file=await new Promise<File|undefined>((resolve,reject)=>{
    const input=document.createElement('input');
    input.type='file';input.accept='image/jpeg,image/png,image/webp';
    input.onchange=()=>resolve(input.files?.[0]);
    input.oncancel=()=>resolve(undefined);
    input.onerror=()=>reject(Error('photo'));
    input.click();
  });
  if(!file)return;
  if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>14*1024*1024)throw Error('photo');
  const url=URL.createObjectURL(file);
  const canvas=document.createElement('canvas');
  try{
    const image=new Image();
    image.src=url;
    await image.decode();
    const width=image.naturalWidth,height=image.naturalHeight;
    if(width*height>60000000||Math.min(width,height)<24)throw Error('photo');
    const context=canvas.getContext('2d');
    if(!context)throw Error('photo');
    for(const [edge,q] of [[1440,.83],[1220,.72],[980,.6]] as const){
      const scale=Math.min(1,edge/Math.max(width,height));
      canvas.width=Math.round(width*scale);
      canvas.height=Math.round(height*scale);
      if(Math.min(canvas.width,canvas.height)<24)throw Error('photo');
      context.fillStyle='#fff';context.fillRect(0,0,canvas.width,canvas.height);
      context.drawImage(image,0,0,canvas.width,canvas.height);
      const encoded=canvas.toDataURL('image/jpeg',q).split(',')[1];
      if(encoded?.startsWith('/9j/')&&encoded.length<=600000)return encoded;
    }
    throw Error('photo');
  }finally{
    canvas.width=canvas.height=0;
    URL.revokeObjectURL(url);
  }
}
