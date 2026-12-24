import {randomKey, valid} from './access.mjs';
import {size, radius, themeCss} from '../src/themeTokens.ts';

const lifetime=43200;
const encoder=new TextEncoder();
async function mac(key) {
  return crypto.subtle.importKey('raw',encoder.encode(key),{name:'HMAC',hash:'SHA-256'},false,['sign','verify']);
}
const message=(origin,nonce,end)=>encoder.encode(JSON.stringify(['atlas-admin-v1',origin,nonce,end]));

// Stateless, short-lived and origin-bound. Rotating the admin key revokes all sessions.
export async function adminCookie(key,origin) {
  const nonce=randomKey(),end=String(Date.now()+lifetime*1000);
  const signature=await crypto.subtle.sign('HMAC',await mac(key),message(origin,nonce,end));
  const hex=Array.from(new Uint8Array(signature),n=>n.toString(16).padStart(2,'0')).join('');
  return `atlas_admin=${nonce}.${end}.${hex}; Max-Age=${lifetime}; Path=/; Secure; HttpOnly; SameSite=Strict`;
}
export async function adminSession(value,key,origin) {
  if(typeof key!=='string'||!key||!value||value.length!==143)return false;
  const [nonce,end,hex]=value.split('.');
  if(!valid(nonce)||!valid(hex)||!/^\d{13}$/.test(end)||Number(end)<=Date.now())return false;
  const signature=Uint8Array.from(hex.match(/../g),pair=>parseInt(pair,16));
  return crypto.subtle.verify('HMAC',await mac(key),signature,message(origin,nonce,end));
}

export function loginHTML(sites,failed) {
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'">
<title>China Atlas · Admin / 管理后台</title><style>${themeCss}
body{font:${size.body}px/1.5 system-ui;background:var(--canvas);color:var(--ink);max-width:440px;margin:10vh auto;padding:20px}
h1{font-size:${size.large}px}form{background:var(--paper);border-radius:${radius.card}px;padding:20px}
a,input,button{display:block;box-sizing:border-box;width:100%;min-height:44px;padding:12px;margin-top:12px;font:inherit}
a{color:var(--accent)}input,button{border:1px solid var(--control);border-radius:${radius.small}px}
button{background:var(--tint);color:var(--accent);cursor:pointer}</style>
<h1>China Atlas · Admin<br><span lang="zh-CN">管理后台</span></h1>
${sites?'<a href="/signin-with-chatgpt?return_to=%2Fmanage" target="_top">Sign in as site owner<br><span lang="zh-CN">使用站点所有者的 ChatGPT 账号登录</span></a>':''}
<form method="post" action="/manage/login"><label>Admin key / <span lang="zh-CN">后台访问密钥</span>
<input name="key" type="password" autocomplete="current-password" required maxlength="80"></label>
<button>Sign in / <span lang="zh-CN">登录</span></button>
${failed?'<p role="alert">Invalid key. <span lang="zh-CN">访问密钥有误。</span></p>':''}</form></html>`;
}
