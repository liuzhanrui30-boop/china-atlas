// React Native Web's Linking only sets noopener. Outgoing sites don't need
// the origin used by the embedded Google sign-in button.
export async function openLink(url:string){
  const target=new URL(url,window.location.href);
  if(target.protocol==='tel:')window.location.href=target.href;
  else window.open(target.href,'_blank','noopener,noreferrer');
}
