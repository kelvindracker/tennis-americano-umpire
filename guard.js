// Login and access check. The app itself is encrypted; its key is given only to people who can log in.
{
const HOURS=3,EVERY=20,$=i=>document.getElementById(i),KEY='umpire-login'; // offline pass in hours; seconds between checks
const cfg=typeof firebaseConfig==='undefined'?{}:firebaseConfig,ready=!!cfg.apiKey&&!/PASTE/.test(cfg.apiKey+cfg.projectId);
let me=null,token='',running=false,busy=false;
try{me=JSON.parse(localStorage.getItem(KEY))}catch(e){}
const keep=()=>{try{me?localStorage.setItem(KEY,JSON.stringify(me)):localStorage.removeItem(KEY)}catch(e){}};
const post=async(url,body,form)=>{const c=new AbortController(),t=setTimeout(()=>c.abort(),8000);
  try{const r=await fetch(url+'?key='+encodeURIComponent(cfg.apiKey),{method:'POST',cache:'no-store',signal:c.signal,headers:{'Content-Type':form?'application/x-www-form-urlencoded':'application/json'},body:form?new URLSearchParams(body):JSON.stringify(body)});
    return{ok:r.ok,status:r.status,j:await r.json().catch(()=>({}))}}finally{clearTimeout(t)}};

// ---------- the key, kept on the phone in a form that scripts cannot read back ----------
const db=(mode,f)=>new Promise((ok,no)=>{const o=indexedDB.open('umpire-key',1);o.onupgradeneeded=()=>o.result.createObjectStore('k');o.onerror=()=>no(o.error);
  o.onsuccess=()=>{const t=o.result.transaction('k',mode),q=f(t.objectStore('k'));t.oncomplete=()=>{o.result.close();ok(q.result)};t.onerror=()=>no(t.error)}});
const forgetKey=()=>db('readwrite',s=>s.delete('app')).catch(()=>{});
const getKey=async fresh=>{let k=fresh?null:await db('readonly',s=>s.get('app')).catch(()=>null);if(k)return k;
  if(!token&&await check()!=='ok')throw Error('offline');
  const r=await fetch(`https://firestore.googleapis.com/v1/projects/${encodeURIComponent(cfg.projectId)}/databases/(default)/documents/vault/app`,{cache:'no-store',headers:{Authorization:'Bearer '+token}});
  if(!r.ok)throw Error(r.status===404?'nokey':r.status===403?'rules':'server');
  const v=(await r.json()).fields?.k?.stringValue?.trim();if(!v)throw Error('nokey');
  try{k=await crypto.subtle.importKey('raw',Uint8Array.from(atob(v),c=>c.charCodeAt(0)),'AES-GCM',false,['decrypt'])}catch(e){throw Error('badkey')}
  await db('readwrite',s=>s.put(k,'app')).catch(()=>{});return k};
const unlock=async(name,k)=>{const r=await fetch(name+'.enc');if(!r.ok)throw Error('files');const b=await r.arrayBuffer();
  try{return new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:b.slice(0,12)},k,b.slice(12)))}catch(e){throw Error('badkey')}};

// ---------- is this person still allowed? 'ok', 'out' (removed) or 'offline' (cannot tell) ----------
const check=async()=>{if(!me)return'out';const r=await post('https://securetoken.googleapis.com/v1/token',{grant_type:'refresh_token',refresh_token:me.r},true).catch(()=>null);
  if(!me)return'out';
  if(r?.ok&&r.j.id_token){token=r.j.id_token;me.r=r.j.refresh_token||me.r;me.last=me.seen=Date.now();keep();return'ok'}
  return r&&r.status===400&&/USER_NOT_FOUND|USER_DISABLED|TOKEN_EXPIRED|INVALID_REFRESH_TOKEN/.test(r.j.error?.message||'')?'out':'offline'};
const left=()=>{const now=Date.now();if(now<(me.seen||0)-60000)return 0;me.seen=now;keep();return me.last+HOURS*36e5-now}; // 0 if the clock was turned back
const out=async why=>{me=null;keep();await forgetKey();try{sessionStorage.setItem('umpire-why',why)}catch(e){}location.reload()};
const GONE='Your access was removed. Ask the organiser if this is a mistake.',PASS=`Connect to the internet to continue. The app works without it for up to ${HOURS} hours.`;

const show=(m,form)=>{$('lmsg').textContent=m||'';$('lform').hidden=!form;$('retry').hidden=form;$('wait').hidden=true;$('login').hidden=false};
const WHY={offline:'Connect to the internet to finish setting up the app.',nokey:'The app key is missing in Firebase. Check the setup steps.',rules:'Firebase refused access to the app key. Check the rules in the setup steps.',badkey:'The app key in Firebase does not match these files. Check the setup steps.',files:'Some app files are missing from the website.',server:'Firebase is not answering. Try again in a moment.'};
const start=async()=>{$('lform').hidden=$('retry').hidden=true;$('wait').hidden=false;$('lmsg').textContent='';let k,html;
  try{k=await getKey();try{html=await unlock('app',k)}catch(e){if(e.message!=='badkey')throw e;k=await getKey(true);html=await unlock('app',k)}}
  catch(e){if(e.message==='badkey')await forgetKey();show(WHY[e.message]||'The app could not open. Try again.',false);return}
  // the voices are unlocked only when needed
  window.vault=async n=>{const t=await unlock(n,k);return{ok:true,json:async()=>JSON.parse(t)}};
  const d=new DOMParser().parseFromString(html,'text/html'),code=[...d.querySelectorAll('script')].map(s=>{s.remove();return s.textContent});
  $('shellcss').remove();$('login').remove();for(const x of d.head.querySelectorAll('style,link[rel=stylesheet]'))document.head.append(document.adoptNode(x));
  for(const x of[...d.body.childNodes])document.body.append(document.adoptNode(x));
  for(const c of code){const s=document.createElement('script');s.textContent=c;document.body.append(s)}
  const b=document.createElement('button');b.className='ghost';b.id='logout';b.textContent='Log out';b.onclick=()=>out('');$('home').append(b);
  const n=document.createElement('p');n.id='passnote';n.setAttribute('role','status');n.hidden=true;n.style.cssText='position:fixed;left:8px;right:8px;bottom:8px;z-index:9;margin:0;padding:10px 12px;border-radius:6px;background:#dcf23c;color:#10294f;font-weight:700;text-align:center;pointer-events:none';document.body.append(n);
  running=true;setInterval(tick,EVERY*1000)};
const tick=async()=>{if(!running||busy||document.hidden)return;busy=true;try{const r=await check();if(r==='out')return out(GONE);const n=$('passnote');
  if(r==='ok'){n.hidden=true;return}const t=left();if(t<=0){try{sessionStorage.setItem('umpire-why',PASS)}catch(e){}return location.reload()}
  n.hidden=t>18e5;n.textContent=`No internet. Connect within ${Math.ceil(t/6e4)} min to keep using the app.`}finally{busy=false}};
document.addEventListener('visibilitychange',tick);addEventListener('online',tick);

const open=async()=>{let why='';try{why=sessionStorage.getItem('umpire-why')||'';sessionStorage.removeItem('umpire-why')}catch(e){}
  if(!ready)return show('This app is not set up yet: config.js still needs your Firebase details.',false);
  if(!me)return show(why,true);
  const r=await check();if(r==='out'){me=null;keep();await forgetKey();return show(GONE,true)}
  if(r==='offline'&&left()<=0)return show(PASS,false);start()};
$('retry').onclick=()=>location.reload();
$('lform').onsubmit=async e=>{e.preventDefault();const b=$('lgo');b.disabled=true;b.textContent='Logging in…';$('lmsg').textContent='';
  const r=await post('https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword',{email:$('lmail').value.trim(),password:$('lpass').value,returnSecureToken:true}).catch(()=>null);b.disabled=false;b.textContent='Log in';
  if(r?.ok&&r.j.refreshToken){token=r.j.idToken;me={r:r.j.refreshToken,last:Date.now(),seen:Date.now()};keep();$('lpass').value='';return start()}
  const m=r?.j.error?.message||'';$('lmsg').textContent=!r?'No internet connection. You need it to log in.':/USER_DISABLED/.test(m)?GONE:/TOO_MANY/.test(m)?'Too many tries. Wait a few minutes, then try again.':/INVALID|NOT_FOUND|MISSING/.test(m)&&!/API key|API_KEY/i.test(m)?'Wrong email or password.':'Login is not set up correctly in Firebase. Check the setup steps.'};
if('serviceWorker'in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});
open();
}
