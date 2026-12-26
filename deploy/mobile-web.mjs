import {size,themeColor} from '../src/themeTokens.ts';

export function webManifest(root){
  return {name:'China Atlas',short_name:'China Atlas',id:root,scope:root,start_url:root,lang:'en',display:'standalone',
    background_color:themeColor.light,theme_color:themeColor.light,
    icons:[192,512].map(n=>({src:root+'pwa-'+n+'.png',sizes:n+'x'+n,type:'image/png',purpose:'any'})),
    shortcuts:[{name:'Trips',url:root+'trips/'},{name:'Toolkit',url:root+'toolkit/'}]};
}

export function mobileShell(html,root){
  // Expo can change the order or spacing of the viewport attributes. Keep a
  // single zoomable viewport. SafeAreaProvider handles the app's top and bottom.
  const meta=/<meta\b[^>]*\bname=["']viewport["'][^>]*>/gi;
  const manifest=webManifest(root);
  return html.replace(meta,'').replace('</head>',`<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="${manifest.short_name}">
<link rel="manifest" href="${root}manifest.webmanifest"><link rel="apple-touch-icon" href="${manifest.icons[0].src}">
<style>
html,body{background:var(--canvas)}
body{overscroll-behavior-y:none}
#root{box-sizing:border-box;padding-left:env(safe-area-inset-left);padding-right:env(safe-area-inset-right);--atlas-top:env(safe-area-inset-top);--atlas-bottom:env(safe-area-inset-bottom)}
@supports(height:100dvh){html,body,#root{height:100dvh;min-height:0}#boot{height:100dvh;box-sizing:border-box}}
:is(body,#root) :where(input,textarea,select){font-size:max(${size.body}px,1em)}
</style></head>`);
}
