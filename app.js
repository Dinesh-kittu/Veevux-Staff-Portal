const T=()=>sessionStorage.getItem('t');
async function api(url,method='GET',body,isForm){
 const h={Authorization:'Bearer '+T()};if(body&&!isForm)h['Content-Type']='application/json';
 const r=await fetch(url,{method,headers:h,body:isForm?body:body&&JSON.stringify(body)});
 const j=await r.json().catch(()=>({}));
 if(r.status===401&&!url.includes('login')&&!url.includes('verify')){sessionStorage.clear();location='/';}
 if(!r.ok)throw new Error(j.error||'Error');return j;}
const $=s=>document.querySelector(s);
const logout=()=>{sessionStorage.clear();location='/'};
const guard=role=>{if(sessionStorage.getItem('r')!==role)location='/'};
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
async function notesHTML(admin){
 const n=await api('/api/notes');
 return n.length?n.map(x=>`<div class="note"><span class="i">📝</span><div style="flex:1"><b>${esc(x.title)}</b><br><small>${x.date}</small></div>
 <a class="btn sm" style="text-decoration:none" href="/api/notes/${x.id}/file?t=${T()}">Download</a>
 ${admin?`<button class="btn sm red" onclick="delNote('${x.id}')">Delete</button>`:''}</div>`).join(''):'<p>No notes yet.</p>';}

const fm=m=>m==null?'--':Math.floor(m/60)+'h '+String(m%60).padStart(2,'0')+'m';
const ft=i=>i?new Date(i).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'}):'--';
if('serviceWorker' in navigator)navigator.serviceWorker.register('/sw.js').catch(()=>{});

function eyeify(root){(root||document).querySelectorAll('input[type=password]').forEach(i=>{if(i.parentElement.classList.contains('pw'))return;
 const w=document.createElement('span');w.className='pw';i.parentNode.insertBefore(w,i);w.appendChild(i);
 const b=document.createElement('button');b.type='button';b.className='eye';b.setAttribute('aria-label','Show or hide password');b.textContent='👁';
 b.onclick=()=>{const s=i.type==='password';i.type=s?'text':'password';b.textContent=s?'🙈':'👁'};w.appendChild(b)})}
document.addEventListener('DOMContentLoaded',()=>eyeify());

// ---- Header profile: photo + first / last name ----
let ME=null;
const avatarURL=()=>'/api/me/avatar?t='+T()+'&v='+ME.avatar;
function paintAvatar(el,src,name){el.textContent='';if(src){const i=new Image();i.src=src;i.alt='';el.appendChild(i)}else el.textContent=(name||'?')[0].toUpperCase()}
function paintMe(){const name=ME.name||(sessionStorage.getItem('r')==='admin'?'Admin':'Staff');sessionStorage.setItem('n',name);
 $('#who').textContent=name;paintAvatar($('#profileInitial'),ME.avatar&&avatarURL(),name)}
async function loadMe(){try{ME=await api('/api/me');paintMe()}catch(e){}}
async function openMe(){
 if($('#meBox'))return;try{ME=await api('/api/me')}catch(e){return alert(e.message)}
 const d=document.createElement('dialog');d.id='meBox';
 d.innerHTML='<form><button type="button" class="me-x" aria-label="Close">✕</button><label class="me-photo"><span class="me-av"></span><input type="file" accept="image/jpeg,image/png,image/webp,image/gif" hidden><b>Add / change photo</b></label>'+
  '<label class="fl">First name<input name="firstName" maxlength="60" required></label><label class="fl">Last name<input name="lastName" maxlength="60"></label>'+
  '<p class="err"></p><button class="btn">Save</button>'+(sessionStorage.getItem('r')==='admin'?'<button type="button" class="btn red me-out">Logout</button>':'')+'</form>';
 document.body.appendChild(d);
 const f=d.querySelector('form'),file=d.querySelector('input[type=file]'),av=d.querySelector('.me-av'),err=d.querySelector('.err');
 f.firstName.value=ME.firstName;f.lastName.value=ME.lastName;paintAvatar(av,ME.avatar&&avatarURL(),ME.name);
 file.onchange=()=>{const x=file.files[0];if(!x)return;if(x.size>5*1024*1024){file.value='';err.textContent='Photo must be under 5 MB';return}err.textContent='';paintAvatar(av,URL.createObjectURL(x))};
 d.querySelector('.me-x').onclick=()=>d.close();d.onclose=()=>d.remove();
 const out=d.querySelector('.me-out');if(out)out.onclick=logout;
 f.onsubmit=async e=>{e.preventDefault();const body=new FormData();body.append('firstName',f.firstName.value);body.append('lastName',f.lastName.value);if(file.files[0])body.append('avatar',file.files[0]);
  try{ME=await api('/api/me','POST',body,true);paintMe();d.close()}catch(x){err.textContent=x.message}};
 d.showModal()}

// ---- Animated left menu: sliding white pill, jumping icons, collapse ----
addEventListener('DOMContentLoaded',()=>{
 const nav=document.querySelector('.side');if(!nav)return;nav.classList.add('fx','intro');
 let last=null,started=false,watch;
 const store=(k,v)=>{try{if(v===undefined)return localStorage.getItem(k);localStorage.setItem(k,v)}catch(e){}};
 if(store('mini')==='1')document.body.classList.add('mini');
 const get=(cls)=>nav.querySelector(':scope>.'+cls)||nav.appendChild(Object.assign(document.createElement('div'),{className:cls}));
 function place(){
  if(!nav.querySelector('button'))return;
  const fresh=!nav.querySelector(':scope>.fx-pill'),pill=get('fx-pill'),rail=get('fx-rail'),tog=get('fx-min'),on=nav.querySelector('button.on');
  if(!tog.firstChild){tog.innerHTML='<span></span>';tog.title='Expand / collapse menu';tog.onclick=()=>{store('mini',document.body.classList.toggle('mini')?'1':'0');setTimeout(place,260)}}
  nav.querySelectorAll('button').forEach(b=>b.title=b.lastChild.textContent.trim()||b.textContent.trim());
  rail.style.height=0;rail.style.height=Math.max(nav.scrollHeight,nav.clientHeight)-16+'px';
  pill.hidden=!on;rail.textContent=on?on.title:'';if(!on)return;
  const to={top:on.offsetTop+'px',left:on.offsetLeft+'px',height:on.offsetHeight+'px',width:rail.offsetLeft-on.offsetLeft+2+'px'};
  if(fresh&&last){pill.style.transition='none';Object.assign(pill.style,last);pill.offsetWidth;pill.style.transition=''}
  Object.assign(pill.style,to);last=to;
  if(!started){started=true;setTimeout(()=>nav.classList.remove('intro'),900)}
 }
 const opts={childList:true,subtree:true,attributes:true,attributeFilter:['class','hidden']};
 watch=new MutationObserver(()=>{place();watch.takeRecords()});watch.observe(nav,opts);
 new ResizeObserver(()=>{place();watch.takeRecords()}).observe(nav);
 place();watch.takeRecords();
});

// ---- Top buttons jump on every tap / click, and once when the page opens ----
addEventListener('DOMContentLoaded',()=>{
 const sel='header.top .search-go,header.top .notification-bell,header.top .profile-chip';
 const bump=(b,wait=0)=>setTimeout(()=>{b.classList.remove('bump');b.offsetWidth;b.classList.add('bump')},wait);
 document.querySelectorAll(sel).forEach((b,i)=>{bump(b,200+i*120);b.addEventListener('animationend',()=>b.classList.remove('bump'))});
 document.addEventListener('click',e=>{const b=e.target.closest(sel);if(b)bump(b)});
});
