require('dotenv').config();
const express=require('express'),fs=require('fs'),path=require('path'),crypto=require('crypto'),
 bcrypt=require('bcryptjs'),multer=require('multer');
const app=express();app.use(express.json());
// ---- Speed: compress pages and data, let the browser keep images ----
const zlib=require('zlib'),zc=new Map();
const TYPES={'.html':'html','.css':'css','.js':'js','.svg':'svg','.webmanifest':'application/manifest+json'};
app.use((req,res,next)=>{ // smaller API replies
 const json=res.json.bind(res);res.json=body=>{const s=JSON.stringify(body);
  if(!s||s.length<1024||!/\bgzip\b/.test(req.headers['accept-encoding']||''))return json(body);
  res.set({'Content-Encoding':'gzip','Vary':'Accept-Encoding'});res.type('json');return res.send(zlib.gzipSync(s));};next();});
app.use((req,res,next)=>{ // smaller pages, compressed once and kept in memory
 const p=req.path==='/'?'/index.html':req.path,ext=path.extname(p);
 if(req.method!=='GET'||!TYPES[ext]||!/^\/[\w-]+\.\w+$/.test(p)||!/\bgzip\b/.test(req.headers['accept-encoding']||''))return next();
 const f=path.join(__dirname,'public',p);
 fs.stat(f,(e,st)=>{if(e)return next();let c=zc.get(f);
  if(!c||c.m!==st.mtimeMs){c={m:st.mtimeMs,b:zlib.gzipSync(fs.readFileSync(f))};zc.set(f,c);}
  res.set({'Content-Encoding':'gzip','Vary':'Accept-Encoding','Cache-Control':'no-cache'});res.type(TYPES[ext]);res.send(c.b);});});
app.use(express.static('public',{setHeaders:(res,f)=>{if(/\.(png|jpe?g|svg|ico)$/.test(f))res.set('Cache-Control','public, max-age=604800');}}));
fs.mkdirSync('data/uploads',{recursive:true});
const F='data/db.json';
const db=fs.existsSync(F)?JSON.parse(fs.readFileSync(F)):{};
for(const[k,v]of Object.entries({users:[],punches:[],leaves:[],perms:[],eod:[],finance:[],profiles:{},todos:[],messages:[],ot:[],projects:[],tasks:[],taskComments:[],notifications:[],notes:[],settings:{satOff:false,autoClose:'18:00'}}))if(!db[k])db[k]=v;
if(!db.tasks)db.tasks=[];if(!db.taskComments)db.taskComments=[];
if(db.settings.autoClose===undefined)db.settings.autoClose='18:00';
if(db.settings.satOff===undefined)db.settings.satOff=false;delete db.settings.weekendOff;
// ---- Teams: admin creates them and puts each staff member in one team ----
if(!db.teams)db.teams=['Digital Marketing Executive','Business Development Executive','Customer Relationship Manager','Full Stack Developer','Designer & Video Editor'].map((name,i)=>({id:'team'+(i+1),name,members:[]}));
const teamById=i=>db.teams.find(x=>x.id===i);
// who a task belongs to: the whole team (team task) or one person (older tasks)
const who=t=>t.team?(teamById(t.team)||{members:[]}).members.filter(e=>db.users.some(u=>u.email===e&&u.role==="staff")):[t.assignee];
const mine=(t,u)=>u.role==='admin'||who(t).includes(u.email);
const nowKey=()=>new Date().toLocaleDateString('en-CA');
const offDay=dt=>{const w=dt.getDay();return w===0||(w===6&&!!db.settings.satOff)}; // Sunday always off, Saturday optional
for(const[k,v]of Object.entries({yearlyLeaves:18,monthlyLeaves:1,monthlyPerm:1}))if(db.settings[k]===undefined)db.settings[k]=v;
const save=()=>fs.writeFileSync(F,JSON.stringify(db,null,1));
const notify=(to,title,body,from='system')=>{db.notifications=db.notifications||[];const recipients=Array.isArray(to)?to:[to];recipients.filter(Boolean).forEach(email=>db.notifications.push({id:id(),to:email,title,body,from,read:false,ts:new Date().toISOString()}));};

// ---- Seed admins + staff from seed-users.json (only emails that do not exist yet) ----
try{const s=JSON.parse(fs.readFileSync('seed-users.json'));
 for(const[role,list]of[['admin',s.admins||[]],['staff',s.staff||[]]])for(const x of list){
  const e=x.email.toLowerCase().trim();
  if(e&&!(db.retired||[]).includes(e)&&!db.users.find(u=>u.email===e))db.users.push({email:e,name:x.name,role,created:nowKey(),hash:bcrypt.hashSync(x.password,10)});}
 save();}catch(e){console.log('No seed-users.json found - copy seed-users.example.json to seed-users.json and edit it, then restart.')}

// ---- Attendance summary (SUM-START) ----
function summarize(list,live,closeAt){
 const s={status:'none',in:null,out:null,cur:null,used:[],nb:0,ms:{break:0,lunch:0}};let last=0,auto=false;
 for(const p of list){const t=new Date(p.ts).getTime();last=t;
  if(p.action==='in'){s.in=t;s.status='working'}
  else if(p.action==='start'){const k=p.kind==='lunch'?'lunch':'break';s.cur={kind:k,at:t};s.used.push(k);if(k==='break')s.nb++;s.status='break'}
  else if(p.action==='back'&&s.cur){s.ms[s.cur.kind]+=t-s.cur.at;s.cur=null;s.status='working'}
  else if(p.action==='end'){if(s.cur){s.ms[s.cur.kind]+=t-s.cur.at;s.cur=null}s.out=t;s.status='ended'}}
 let endT;
 if(s.out)endT=s.out;
 else if(s.in&&closeAt&&Date.now()>=closeAt){endT=Math.max(closeAt,last);s.out=endT;s.status='ended';auto=true}
 else endT=live?Date.now():last;
 if(s.cur){s.ms[s.cur.kind]+=Math.max(0,endT-s.cur.at)}
 const brk=s.ms.break+s.ms.lunch,m=x=>Math.round(x/60000);
 return{status:s.status,in:s.in&&new Date(s.in).toISOString(),out:s.out&&new Date(s.out).toISOString(),auto,
  cur:s.cur&&s.cur.kind,curAt:s.cur&&new Date(s.cur.at).toISOString(),used:s.used,breaks:s.nb,
  break:m(s.ms.break),lunch:m(s.ms.lunch),break2:0,
  workMin:s.in?Math.max(0,m(endT-s.in-brk)):0};}
// (SUM-END)
const cAt=d=>db.settings.autoClose?new Date(d+'T'+db.settings.autoClose+':00').getTime():0;
const dkey=d=>new Date(d).toLocaleDateString('en-CA'),today=()=>dkey(Date.now());

const sessions=new Map(),otps=new Map(),id=()=>crypto.randomBytes(6).toString('hex');
const auth=role=>(req,res,next)=>{
 const u=sessions.get((req.headers.authorization||'').replace('Bearer ',''));
 if(!u||(role&&u.role!==role))return res.status(401).json({error:'Not allowed'});req.user=u;next();};

// ---- Login ----
app.post('/api/login',async(req,res)=>{
 const{role,password}=req.body,email=(req.body.email||'').toLowerCase().trim();
 const u=db.users.find(x=>x.email===email&&x.role===role);
 if(!u||!u.hash||!bcrypt.compareSync(password||'',u.hash))return res.status(401).json({error:'Wrong email or password'});
 if(role==='admin'){ // 6-digit code is shown on screen as a popup message (no email, no QR)
  const tid=id(),code=String(crypto.randomInt(100000,999999));
  otps.set(tid,{email,code,exp:Date.now()+5*60000,tries:0});
  return res.json({otp:true,tid,code});
 }
 const token=id()+id();sessions.set(token,u);res.json({token,role:'staff',name:u.name||u.email});
});
app.post('/api/verify',(req,res)=>{
 const o=otps.get(req.body.tid);
 if(!o||o.exp<Date.now()||o.tries>=5){otps.delete(req.body.tid);return res.status(401).json({error:'Code expired. Login again'});}
 o.tries++;
 if(String(req.body.code).trim()!==o.code)return res.status(401).json({error:'Wrong code'});
 const u=db.users.find(x=>x.email===o.email);otps.delete(req.body.tid);
 const token=id()+id();sessions.set(token,u);res.json({token,role:'admin',name:u.name||'Admin'});});

// ---- My header profile (photo + first/last name), each user edits only their own ----
const avUp=multer({dest:'data/uploads',limits:{fileSize:5*1024*1024},fileFilter:(r,f,cb)=>cb(null,/^image\/(jpeg|png|webp|gif)$/.test(f.mimetype))});
const me=u=>{const name=u.name||'',kept=[u.firstName,u.lastName].filter(Boolean).join(' ')===name,p=name.split(' ');
 return{firstName:kept?u.firstName||'':p[0]||'',lastName:kept?u.lastName||'':p.slice(1).join(' '),name,avatar:u.avatar?u.avatar.file:''};};
app.get('/api/me',auth(),(req,res)=>res.json(me(req.user)));
app.post('/api/me',auth(),avUp.single('avatar'),(req,res)=>{
 const first=String(req.body.firstName||'').trim().slice(0,60),last=String(req.body.lastName||'').trim().slice(0,60),u=req.user;
 if(!first){if(req.file)fs.unlink(req.file.path,()=>{});return res.status(400).json({error:'Enter your first name'});}
 u.firstName=first;u.lastName=last;u.name=[first,last].filter(Boolean).join(' ');
 if(req.file){if(u.avatar)fs.unlink(path.resolve('data/uploads',u.avatar.file),()=>{});u.avatar={file:req.file.filename,type:req.file.mimetype};}
 save();res.json(me(u));});
app.get('/api/me/avatar',(req,res)=>{const u=sessions.get(req.query.t);if(!u)return res.status(401).end();if(!u.avatar)return res.status(404).end();
 res.set('X-Content-Type-Options','nosniff');res.type(u.avatar.type);res.sendFile(path.resolve('data/uploads',u.avatar.file));});

// ---- Staff ----
const S=auth('staff');
app.get('/api/notifications',auth(),(req,res)=>{const list=(db.notifications||[]).filter(n=>n.to===req.user.email).sort((a,b)=>b.ts.localeCompare(a.ts));res.json({items:list,unread:list.filter(n=>!n.read).length});});
app.put('/api/notifications/read',auth(),(req,res)=>{(db.notifications||[]).forEach(n=>{if(n.to===req.user.email)n.read=true;});save();res.json({ok:1});});

app.get('/api/state',S,(req,res)=>{
 const e=req.user.email,d=today(),mine=db.punches.filter(p=>p.email===e),tp=mine.filter(p=>p.date===d);
 const days=[...new Set(mine.map(p=>p.date))].filter(x=>x!==d).sort().reverse().slice(0,7);
 res.json({name:req.user.name,holiday:offDay(new Date()),
  today:{punches:tp,sum:summarize(tp,true,cAt(d))},
  history:days.map(x=>({date:x,sum:summarize(mine.filter(p=>p.date===x),false,cAt(x))})),
  ot:db.ot.filter(o=>o.email===e),projects:db.projects.filter(p=>p.email===e),leaves:db.leaves.filter(l=>l.email===e).map(lv),perms:db.perms.filter(p=>p.email===e),bal:balance(e,d),unread:db.messages.filter(m=>m.to===e&&!m.read).length,
  eod:db.eod.filter(x=>x.email===e).slice(-20).reverse().map(({file,...r})=>r)});});
app.post('/api/punch',S,(req,res)=>{
 const bad=m=>res.status(400).json({error:m||'Not allowed now'});
 if(offDay(new Date()))return res.status(403).json({error:'Holiday - no entries today'});
 const e=req.user.email,d=today(),{action,kind}=req.body;
 if(cAt(d)&&Date.now()>=cAt(d))return res.status(403).json({error:'Day is closed for today'});
 const s=summarize(db.punches.filter(p=>p.email===e&&p.date===d),true,cAt(d));
 const add=(a,k)=>db.punches.push({email:e,date:d,action:a,kind:k,ts:new Date().toISOString()});
 if(action==='in'){if(s.status!=='none')return bad('Already started today');add('in');}
 else if(action==='start'){const k=kind==='lunch'?'lunch':'break';
  if(s.status==='none'||s.status==='ended')return bad();
  if(k==='lunch'&&s.used.includes('lunch'))return bad('Lunch already taken today');
  if(s.status==='break'&&s.cur===k)return bad('Close the current '+k+' first');
  if(s.status==='break')add('back');add('start',k);}
 else if(action==='back'){if(s.status!=='break')return bad();add('back');}
 else if(action==='end'){if(s.status==='none'||s.status==='ended')return bad();if(s.status==='break')add('back');add('end');}
 else return bad();
 save();res.json({ok:1});});
app.post('/api/ot',S,(req,res)=>{
 const{date,start,end}=req.body;if(!date||!start||!end)return res.status(400).json({error:'Fill all OT fields'});
 db.ot.push({id:id(),email:req.user.email,date,start,end});save();res.json({ok:1});});
app.delete('/api/ot/:id',S,(req,res)=>{db.ot=db.ot.filter(o=>!(o.id===req.params.id&&o.email===req.user.email));save();res.json({ok:1});});
app.post('/api/projects',S,(req,res)=>{
 const e=req.user.email,{pid,name,status,report}=req.body;
 if(!name)return res.status(400).json({error:'Project name required'});
 let p=pid&&db.projects.find(x=>x.id===pid&&x.email===e);
 if(!p){p={id:id(),email:e};db.projects.push(p);}
 Object.assign(p,{name,status,report,updated:today(),adminHidden:false});notify(db.users.filter(u=>u.role==='admin').map(u=>u.email),'Staff project update',`${req.user.name||e} updated ${name}`,e);save();res.json({ok:1});});

// ---- Project task tracker (shared admin + staff workspace) ----
const taskUser=u=>({email:u.email,name:u.name||u.email,role:u.role});
app.get('/api/taskboard',auth(),(req,res)=>{
 const tasks=db.tasks.map(t=>({...t,assignee:t.team?{email:'',name:'👥 '+((teamById(t.team)||{}).name||'Team')}:taskUser(db.users.find(u=>u.email===t.assignee)||{email:t.assignee}),
  createdByName:(db.users.find(u=>u.email===t.createdBy)||{}).name||t.createdBy,
  comments:db.taskComments.filter(c=>c.taskId===t.id).length}));
 const visible=req.user.role==='admin'?tasks:tasks.filter(t=>mine(t,req.user)||t.createdBy===req.user.email);
 res.json({tasks:visible,team:db.users.filter(u=>u.role==='staff').map(taskUser),admins:db.users.filter(u=>u.role==='admin').map(taskUser),projects:[...new Set(db.tasks.map(t=>t.project).filter(Boolean))]});
});
app.post('/api/taskboard/projects',auth('admin'),(req,res)=>{
 const name=(req.body.name||'').trim().slice(0,120);if(!name)return res.status(400).json({error:'Project name required'});
 const project={id:id(),name,description:(req.body.description||'').slice(0,500),createdBy:req.user.email,created:today()};
 db.taskProjects=db.taskProjects||[];db.taskProjects.push(project);notify(db.users.filter(u=>u.role==='staff').map(u=>u.email),'New project added',`${req.user.name||req.user.email} added project: ${name}`,req.user.email);save();res.json(project);
});
app.post('/api/taskboard/tasks',auth('admin'),(req,res)=>{
 const title=(req.body.title||'').trim().slice(0,160),project=(req.body.project||'').trim().slice(0,120),team=teamById(req.body.team);
 if(!title||!project||!team)return res.status(400).json({error:'Choose a team, project name and task title'});
 const members=who({team:team.id});if(!members.length)return res.status(400).json({error:'Add members to this team first'});
 const t={id:id(),project,title,description:(req.body.description||'').slice(0,2000),team:team.id,assignee:'',status:'To Do',priority:['Low','Medium','High'].includes(req.body.priority)?req.body.priority:'Medium',progress:0,due:req.body.due||'',createdBy:req.user.email,created:new Date().toISOString(),updated:new Date().toISOString(),updates:[]};
 db.tasks.push(t);notify(members,'New team project',`${req.user.name||req.user.email} assigned ${project}: ${title} to ${team.name}`,req.user.email);save();res.json({ok:1,task:t});
});
app.put('/api/taskboard/tasks/:id',auth(),(req,res)=>{
 const t=db.tasks.find(x=>x.id===req.params.id);if(!t)return res.status(404).json({error:'Task not found'});
 if(!mine(t,req.user))return res.status(403).json({error:'Not your task'});
 if(req.body.status!==undefined){const allowed=['To Do','In Progress','In Review','Completed'];if(!allowed.includes(req.body.status))return res.status(400).json({error:'Invalid status'});t.status=req.body.status;}
 if(req.body.progress!==undefined)t.progress=Math.max(0,Math.min(100,Number(req.body.progress)||0));
 if(req.body.update){const body=String(req.body.update).trim().slice(0,3000);if(body){t.updates=t.updates||[];t.updates.push({id:id(),email:req.user.email,name:req.user.name||req.user.email,body,ts:new Date().toISOString()});}}
 t.updated=new Date().toISOString();const recipients=req.user.role==='staff'?db.users.filter(u=>u.role==='admin').map(u=>u.email):who(t);notify(recipients,'Task updated',`${req.user.name||req.user.email} updated ${t.title}`,req.user.email);save();res.json({ok:1});
});
const taskUpload=multer({dest:'data/uploads',limits:{fileSize:10*1024*1024}});
app.post('/api/taskboard/tasks/:id/attachment',auth(),taskUpload.single('file'),(req,res)=>{const t=db.tasks.find(x=>x.id===req.params.id);if(!t||(!mine(t,req.user)))return res.status(404).json({error:'Not found'});if(!req.file)return res.status(400).json({error:'Choose a file'});t.attachments=t.attachments||[];t.attachments.push({file:req.file.filename,original:req.file.originalname,email:req.user.email,ts:new Date().toISOString()});save();res.json({ok:1});});
app.get('/api/taskboard/tasks/:id/attachment/:index',auth(),(req,res)=>{const t=db.tasks.find(x=>x.id===req.params.id);if(!t||(!mine(t,req.user)))return res.status(404).end();const a=(t.attachments||[])[Number(req.params.index)];if(!a)return res.status(404).end();res.download(path.resolve('data/uploads',a.file),a.original);});
app.get('/api/taskboard/tasks/:id/comments',auth(),(req,res)=>{const t=db.tasks.find(x=>x.id===req.params.id);if(!t||(!mine(t,req.user)))return res.status(404).json({error:'Not found'});res.json(db.taskComments.filter(c=>c.taskId===t.id));});
app.post('/api/taskboard/tasks/:id/comments',auth(),(req,res)=>{const t=db.tasks.find(x=>x.id===req.params.id),body=String(req.body.body||'').trim().slice(0,2000);if(!t||(!mine(t,req.user)))return res.status(404).json({error:'Not found'});if(!body)return res.status(400).json({error:'Write a message'});db.taskComments.push({id:id(),taskId:t.id,email:req.user.email,name:req.user.name||req.user.email,role:req.user.role,body,ts:new Date().toISOString()});const recipients=req.user.role==='staff'?db.users.filter(u=>u.role==='admin').map(u=>u.email):who(t);notify(recipients,'New task message',`${req.user.name||req.user.email}: ${body.slice(0,120)}`,req.user.email);save();res.json({ok:1});});
app.get('/api/taskboard/team',auth(),(req,res)=>{
 const person=u=>({email:u.email,name:u.name||u.email}),staff=db.users.filter(u=>u.role==='staff');
 const teams=db.teams.map(g=>({id:g.id,name:g.name,members:staff.filter(u=>g.members.includes(u.email)).map(person),
  projects:[...new Set(db.tasks.filter(t=>t.team===g.id).map(t=>t.project))]}));
 res.json({teams,unassigned:staff.filter(u=>!db.teams.some(g=>g.members.includes(u.email))).map(person),staff:staff.map(person)});});
app.post('/api/admin/teams',auth('admin'),(req,res)=>{const name=String(req.body.name||'').trim().slice(0,80);
 if(!name||db.teams.some(g=>g.name.toLowerCase()===name.toLowerCase()))return res.status(400).json({error:'Enter a new team name'});
 db.teams.push({id:id(),name,members:[]});save();res.json({ok:1});});
app.put('/api/admin/teams/:id',auth('admin'),(req,res)=>{const g=teamById(req.params.id);if(!g)return res.status(404).json({error:'Team not found'});
 const list=(Array.isArray(req.body.members)?req.body.members:[]).filter(e=>db.users.some(u=>u.email===e&&u.role==='staff'));
 db.teams.forEach(o=>o.members=o.members.filter(e=>!list.includes(e)));g.members=list;save();res.json({ok:1});});
app.delete('/api/admin/teams/:id',auth('admin'),(req,res)=>{if(db.tasks.some(t=>t.team===req.params.id))return res.status(400).json({error:'This team has projects assigned, so it cannot be deleted'});
 db.teams=db.teams.filter(g=>g.id!==req.params.id);save();res.json({ok:1});});

// ---- Notes ----
const up=multer({dest:'data/uploads',limits:{fileSize:20*1024*1024}});
app.get('/api/notes',auth(),(req,res)=>res.json(db.notes));
app.get('/api/notes/:id/file',(req,res)=>{
 if(!sessions.get(req.query.t))return res.status(401).end();
 const n=db.notes.find(x=>x.id===req.params.id);
 n?res.download(path.resolve('data/uploads',n.file),n.original):res.status(404).end();});
app.post('/api/admin/notes',auth('admin'),up.single('file'),(req,res)=>{
 if(!req.file)return res.status(400).json({error:'Choose a file'});
 db.notes.push({id:id(),title:req.body.title||req.file.originalname,file:req.file.filename,original:req.file.originalname,date:today()});
 save();res.json({ok:1});});
app.delete('/api/admin/notes/:id',auth('admin'),(req,res)=>{
 const n=db.notes.find(x=>x.id===req.params.id);if(n)fs.unlink(path.resolve('data/uploads',n.file),()=>{});
 db.notes=db.notes.filter(x=>x.id!==req.params.id);save();res.json({ok:1});});

// ---- Leave / permission / EOD report / finance ----
// (LEAVE-START)
const yr=d=>String(d).slice(0,4),mo=d=>String(d).slice(0,7);
const lv=l=>({...l,type:(!l.type||l.type==='normal')?'paid':l.type,from:l.from||l.date,to:l.to||l.from||l.date,days:l.days||1,reason:l.reason||l.message||''});
function balance(email,ref){const st=db.settings,L=db.leaves.map(lv).filter(l=>l.email===email),Y=yr(ref),M=mo(ref);
 const used=L.filter(l=>yr(l.from)===Y).reduce((a,l)=>a+l.days,0);
 return{yearly:st.yearlyLeaves,used,left:Math.max(0,st.yearlyLeaves-used),monthLimit:st.monthlyLeaves,
  monthNormal:L.filter(l=>mo(l.from)===M&&l.type==='paid').reduce((a,l)=>a+l.days,0),
  permLimit:st.monthlyPerm,permUsed:db.perms.filter(p=>p.email===email&&mo(p.date)===M).length};}
function countDays(from,to){let n=0;const d=new Date(from+'T12:00:00'),e=new Date(to+'T12:00:00');
 while(d<=e){const w=d.getDay();if(!offDay(d))n++;d.setDate(d.getDate()+1)}return n}
// (LEAVE-END)
app.post('/api/leave',S,(req,res)=>{
 const bad=m=>res.status(400).json({error:m}),{type,from,reason}=req.body;
 if(!/^\d{4}-\d\d-\d\d$/.test(from||''))return bad('Choose the leave date');
 if(!(reason||'').trim())return bad('Write a reason');
 const days=countDays(from,from);if(!days)return bad('That day is already a holiday');
 const t=['paid','urgent','extra','sick'].includes(type)?type:'paid',b=balance(req.user.email,from);
 if(db.leaves.map(lv).some(l=>l.email===req.user.email&&l.from<=from&&l.to>=from))return bad('You already have leave on this date');
 if(t==='paid'){
  if(b.monthNormal+days>b.monthLimit)return bad('Only '+b.monthLimit+' Paid leave per month. Choose Urgent, Extra or Sick leave.');
  if(b.used+days>b.yearly)return bad('Yearly leave ('+b.yearly+') finished. Choose Urgent, Extra or Sick leave.');}
 db.leaves.push({id:id(),email:req.user.email,type:t,from,to:from,days,reason:reason.trim(),date:today(),over:t!=='paid'&&b.used+days>b.yearly});
 save();res.json({ok:1});});
app.delete('/api/leave/:id',S,(req,res)=>{db.leaves=db.leaves.filter(l=>!(l.id===req.params.id&&l.email===req.user.email&&(l.from||l.date)>=today()));save();res.json({ok:1});});
app.post('/api/perm',S,(req,res)=>{
 const bad=m=>res.status(400).json({error:m}),{date,start,end,reason}=req.body;
 if(!date||!start||!end||!(reason||'').trim())return bad('Fill all fields');
 const tm=t=>{const[a,b]=t.split(':');return a*60+ +b},mins=tm(end)-tm(start);
 if(!(mins>0&&mins<=60))return bad('Permission can be up to 1 hour');
 const b=balance(req.user.email,date);if(b.permUsed>=b.permLimit)return bad('Only '+b.permLimit+' permission per month');
 db.perms.push({id:id(),email:req.user.email,date,start,end,mins,reason:reason.trim()});save();res.json({ok:1});});
app.delete('/api/perm/:id',S,(req,res)=>{db.perms=db.perms.filter(p=>!(p.id===req.params.id&&p.email===req.user.email&&p.date>=today()));save();res.json({ok:1});});
app.post('/api/eod',S,up.single('file'),(req,res)=>{
 const subject=(req.body.subject||'').trim();if(!subject)return res.status(400).json({error:'Write a subject'});
 db.eod.push({id:id(),email:req.user.email,date:today(),subject,body:req.body.body||'',file:req.file&&req.file.filename,
  original:req.file&&req.file.originalname,hasFile:!!req.file,ts:new Date().toISOString()});save();res.json({ok:1});});
app.get('/api/eod/:id/file',(req,res)=>{const u=sessions.get(req.query.t);if(!u)return res.status(401).end();
 const x=db.eod.find(y=>y.id===req.params.id);if(!x||!x.file||(u.role!=='admin'&&u.email!==x.email))return res.status(404).end();
 res.download(path.resolve('data/uploads',x.file),x.original);});

// ---- Staff personal profile (visible only to the staff member and admin) ----
const SLOTS=['photo','aadhaar_doc','pan_doc','degree_doc','other_doc'];
const pup=multer({dest:'data/uploads',limits:{fileSize:10*1024*1024},fileFilter:(r,f,cb)=>cb(null,/^(application\/pdf|image\/(jpeg|png|webp))$/.test(f.mimetype))});
const safeProfile=(p,email)=>({loginEmail:email,...(p||{}),docs:Object.fromEntries(Object.entries((p&&p.docs)||{}).map(([k,v])=>[k,{original:v.original}]))});
app.get('/api/profile',S,(req,res)=>res.json(safeProfile(db.profiles[req.user.email],req.user.email)));
app.post('/api/profile',S,pup.fields(SLOTS.map(name=>({name,maxCount:1}))),(req,res)=>{
 const bad=m=>res.status(400).json({error:m});let d;try{d=JSON.parse(req.body.data||'{}')}catch(e){return bad('Bad data')}
 const cl=(v,n=300)=>String(v||'').trim().slice(0,n);
 const aad=String(d.aadhaar||'').replace(/\s/g,''),pan=String(d.pan||'').replace(/\s/g,'').toUpperCase();
 if(aad&&!/^\d{12}$/.test(aad))return bad('Aadhaar must be 12 digits');
 if(pan&&!/^[A-Z]{5}\d{4}[A-Z]$/.test(pan))return bad('PAN must look like ABCDE1234F');
 if(d.passout&&!/^(19|20)\d\d$/.test(String(d.passout).trim()))return bad('Pass-out year must be like 2024');
 const ph=/^[+\d][\d\s-]{6,15}$/;
 for(const k of['mobile','emPhone'])if(d[k]&&!ph.test(String(d[k]).trim()))return bad('Check the phone number');
 const old=db.profiles[req.user.email]||{docs:{}},p={docs:old.docs||{}};
 for(const k of['name','dob','gender','blood','mobile','email','college','degree','passout','bankName','account','ifsc','emName','emRelation','emPhone'])p[k]=cl(d[k],120);
 p.address=cl(d.address,500);p.aadhaar=aad;p.pan=pan;p.ifsc=p.ifsc.toUpperCase();
 p.family=(Array.isArray(d.family)?d.family:[]).slice(0,15).map(f=>({name:cl(f.name,100),relation:cl(f.relation,50),phone:cl(f.phone,30),work:cl(f.work,100)})).filter(f=>f.name||f.phone);
 for(const sl of SLOTS){const f=req.files&&req.files[sl]&&req.files[sl][0];
  if(f){if(p.docs[sl]&&p.docs[sl].file)fs.unlink(path.resolve('data/uploads',p.docs[sl].file),()=>{});p.docs[sl]={file:f.filename,original:f.originalname}}}
 p.updated=new Date().toISOString();db.profiles[req.user.email]=p;save();res.json({ok:1});});
app.get('/api/profile/doc/:email/:slot',(req,res)=>{
 const u=sessions.get(req.query.t);if(!u)return res.status(401).end();
 const em=(req.params.email||'').toLowerCase();if(u.role!=='admin'&&u.email!==em)return res.status(404).end();
 const d=((db.profiles[em]||{}).docs||{})[req.params.slot];if(!d)return res.status(404).end();
 res.set('X-Content-Type-Options','nosniff');res.type(path.extname(d.original)||'bin');res.sendFile(path.resolve('data/uploads',d.file));});

// ---- Calendar (green = worked, red = leave / absent, blue = Sunday holiday) ----
app.get('/api/calendar',S,(req,res)=>{
 const m=/^\d{4}-\d\d$/.test(req.query.month||'')?req.query.month:today().slice(0,7);
 const e=req.user.email,ins=db.punches.filter(p=>p.email===e&&p.action==='in').map(p=>p.date),worked=new Set(ins);
 const joined=[req.user.created,ins.slice().sort()[0]].filter(Boolean).sort()[0]||today();
 const L=db.leaves.map(lv).filter(l=>l.email===e),[Y,M]=m.split('-').map(Number),n=new Date(Y,M,0).getDate(),T=today();
 const days=[],c={present:0,leave:0,absent:0,holiday:0};
 for(let i=1;i<=n;i++){const d=m+'-'+String(i).padStart(2,'0');let s;
  if(worked.has(d))s='present';else if(offDay(new Date(d+'T12:00:00')))s='holiday';else if(d<joined)s='none';
  else if(L.some(l=>l.from<=d&&l.to>=d))s='leave';else if(d>=T)s='none';else s='absent';
  if(c[s]!==undefined)c[s]++;days.push({d,s});}
 res.json({month:m,days,counts:c,first:new Date(m+'-01T12:00:00').getDay()});});

// ---- To-do list (personal) ----
app.get('/api/todos',S,(req,res)=>res.json(db.todos.filter(t=>t.email===req.user.email)));
app.post('/api/todos',S,(req,res)=>{const text=(req.body.text||'').trim().slice(0,200);if(!text)return res.status(400).json({error:'Write the task'});
 db.todos.push({id:id(),email:req.user.email,text,done:false,ts:new Date().toISOString()});save();res.json({ok:1});});
app.put('/api/todos/:id',S,(req,res)=>{const t=db.todos.find(x=>x.id===req.params.id&&x.email===req.user.email);if(t){t.done=!!req.body.done;save();}res.json({ok:1});});
app.delete('/api/todos/:id',S,(req,res)=>{db.todos=db.todos.filter(t=>!(t.id===req.params.id&&t.email===req.user.email));save();res.json({ok:1});});

// ---- Staff to staff messages (chat) ----
const staffUsers=()=>db.users.filter(u=>u.role==='staff');
const thread=(a,b)=>db.messages.filter(m=>(m.from===a&&m.to===b)||(m.from===b&&m.to===a));
app.get('/api/chat/contacts',S,(req,res)=>{const e=req.user.email;
 res.json(staffUsers().filter(u=>u.email!==e).map(u=>{const th=thread(e,u.email),l=th[th.length-1];
  return{email:u.email,name:u.name,unread:th.filter(m=>m.to===e&&!m.read).length,last:l?{text:l.text.slice(0,40),ts:l.ts}:null}}));});
app.get('/api/chat/:email',S,(req,res)=>{const e=req.user.email,o=(req.params.email||'').toLowerCase();
 if(!staffUsers().some(u=>u.email===o))return res.status(404).json({error:'Not found'});
 let ch=false;db.messages.forEach(m=>{if(m.from===o&&m.to===e&&!m.read){m.read=true;ch=true}});if(ch)save();
 res.json(thread(e,o).map(m=>({id:m.id,mine:m.from===e,text:m.text,ts:m.ts})));});
app.post('/api/chat/:email',S,(req,res)=>{const e=req.user.email,o=(req.params.email||'').toLowerCase(),text=(req.body.text||'').trim().slice(0,1000);
 if(!text||o===e||!staffUsers().some(u=>u.email===o))return res.status(400).json({error:'Cannot send'});
 db.messages.push({id:id(),from:e,to:o,text,ts:new Date().toISOString(),read:false});notify(o,'New message',`${req.user.name||e}: ${text.slice(0,120)}`,e);save();res.json({ok:1});});

// ---- Admin ----
const A=auth('admin'),lower=s=>(s||'').toLowerCase().trim();
// Change a login email (username): all old records move to the new email
function emailError(u,email){if(email===u.email)return'';
 if(!/^[a-z0-9._+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(email))return'Enter a valid email';
 return db.users.some(x=>x.email===email)||db.profiles[email]?'This email is already used':'';}
function changeEmail(u,email){const old=u.email;if(email===old)return false;
 const walk=o=>{for(const k of Object.keys(o)){if(o[k]===old)o[k]=email;else if(o[k]&&typeof o[k]==='object')walk(o[k]);
  if(k===old){o[email]=o[k];delete o[k];}}};
 walk(db);db.retired=(db.retired||[]).filter(x=>x!==email&&x!==old).concat(old); // stops seed-users.json re-creating the old login
 return true;}
app.get('/api/admin/attendance',A,(req,res)=>{
 const d=req.query.date||today(),staff=db.users.filter(u=>u.role==='staff');
 const rows=staff.map(u=>{const l=db.leaves.map(lv).find(x=>x.email===u.email&&x.from<=d&&x.to>=d);
  return{name:u.name,email:u.email,leave:l?l.type:null,sum:summarize(db.punches.filter(p=>p.email===u.email&&p.date===d),d===today(),cAt(d))}});
 const present=rows.filter(r=>r.sum.status!=='none').length;
 res.json({rows,total:staff.length,present,absent:staff.length-present,onLeave:rows.filter(r=>r.leave&&r.sum.status==='none').length});});
app.get('/api/admin/overview',A,(req,res)=>res.json({
 staff:db.users.filter(u=>u.role==='staff').map(u=>({email:u.email,name:u.name})),
 admins:db.users.filter(u=>u.role==='admin').map(u=>({email:u.email,name:u.name})),
 leaves:db.leaves.map(lv),perms:db.perms,eod:db.eod.map(({file,...r})=>r),
 bal:db.users.filter(u=>u.role==='staff').map(u=>({name:u.name,email:u.email,...balance(u.email,today())})),ot:db.ot,projects:db.projects.filter(p=>!p.adminHidden),settings:db.settings}));
// Admin 'removes' a finished project from the admin list only; staff still see it and are not told.
app.delete('/api/admin/projects/:id',A,(req,res)=>{const p=db.projects.find(x=>x.id===req.params.id);if(p){p.adminHidden=true;save();}res.json({ok:1});});
app.post('/api/admin/staff',A,(req,res)=>{
 const email=lower(req.body.email),pw=req.body.password||'';
 if(!email||pw.length<6||db.users.find(u=>u.email===email))return res.status(400).json({error:'Need email + password (min 6) and email must be new'});
 db.users.push({email,name:req.body.name||email,role:'staff',created:nowKey(),hash:bcrypt.hashSync(pw,10)});save();res.json({ok:1});});
app.put('/api/admin/staff/:email',A,(req,res)=>{
 const u=db.users.find(x=>x.email===lower(req.params.email)&&x.role==='staff');if(!u)return res.status(404).json({error:'Not found'});
 const email=lower(req.body.email)||u.email,pw=req.body.password,bad=emailError(u,email);
 if(bad)return res.status(400).json({error:bad});
 if(pw&&pw.length<6)return res.status(400).json({error:'Password min 6 characters'});
 if(req.body.name)u.name=req.body.name;
 const moved=changeEmail(u,email);
 if(pw)u.hash=bcrypt.hashSync(pw,10);
 if(pw||moved)for(const[k,v]of sessions)if(v===u)sessions.delete(k);
 save();res.json({ok:1});});
app.delete('/api/admin/staff/:email',A,(req,res)=>{
 const e=lower(req.params.email);db.users=db.users.filter(x=>!(x.email===e&&x.role==='staff'));
 for(const[k,v]of sessions)if(v.email===e)sessions.delete(k);save();res.json({ok:1});});
app.post('/api/me/password',A,(req,res)=>{
 const{current,password}=req.body;
 if(!bcrypt.compareSync(current||'',req.user.hash))return res.status(400).json({error:'Current password is wrong'});
 if((password||'').length<8)return res.status(400).json({error:'New password: min 8 characters'});
 req.user.hash=bcrypt.hashSync(password,10);save();res.json({ok:1});});
app.put('/api/admin/admins/:email',A,(req,res)=>{
 const u=db.users.find(x=>x.email===lower(req.params.email)&&x.role==='admin');if(!u)return res.status(404).json({error:'Not found'});
 const email=lower(req.body.email)||u.email,pw=req.body.password,bad=emailError(u,email);
 if(bad)return res.status(400).json({error:bad});
 if(pw&&pw.length<8)return res.status(400).json({error:'Password min 8 characters'});
 const moved=changeEmail(u,email);
 if(pw)u.hash=bcrypt.hashSync(pw,10);
 if((pw||moved)&&u!==req.user)for(const[k,v]of sessions)if(v===u)sessions.delete(k);
 save();res.json({ok:1});});
app.delete('/api/admin/leaves/:id',A,(req,res)=>{db.leaves=db.leaves.filter(l=>l.id!==req.params.id);save();res.json({ok:1});});
app.delete('/api/admin/perms/:id',A,(req,res)=>{db.perms=db.perms.filter(p=>p.id!==req.params.id);save();res.json({ok:1});});
// Finance = office expenses (EB bill, rent, water, staff purchases ...) - admin only
const CATS=['EB Bill','Rent','Water Bill','Internet','Staff Purchase','Maintenance','Other'];
app.get('/api/admin/finance',A,(req,res)=>{
 const Y=req.query.year||yr(today());
 const E=db.finance.filter(f=>yr(f.date)===Y).map(f=>({...f,category:f.category||'Other',name:f.email?((db.users.find(x=>x.email===f.email)||{}).name||f.email):''}));
 const grp=(key,mk)=>{const m={};for(const f of E){const k=key(f);if(!k)continue;const r=m[k]=m[k]||{...mk(f),count:0,total:0};r.count++;r.total+=f.amount}return Object.values(m).sort((a,b)=>b.total-a.total)};
 res.json({year:Y,cats:CATS,total:E.reduce((a,f)=>a+f.amount,0),byCategory:grp(f=>f.category,f=>({category:f.category})),
  byStaff:grp(f=>f.email,f=>({email:f.email,name:f.name})),entries:E.slice().sort((a,b)=>b.date.localeCompare(a.date))});});
app.post('/api/admin/finance',A,(req,res)=>{
 const amt=Number(req.body.amount),email=lower(req.body.email),cat=(req.body.category||'').trim();
 if(!req.body.date||!cat||req.body.amount===''||!(amt>=0))return res.status(400).json({error:'Choose date, category and amount'});
 if(email&&!db.users.find(u=>u.email===email&&u.role==='staff'))return res.status(400).json({error:'Unknown staff'});
 db.finance.push({id:id(),date:req.body.date,category:cat,amount:amt,email,note:req.body.note||''});save();res.json({ok:1});});
app.put('/api/admin/finance/:id',A,(req,res)=>{const f=db.finance.find(x=>x.id===req.params.id);if(!f)return res.status(404).json({error:'Not found'});
 if(req.body.amount!==undefined&&Number(req.body.amount)>=0)f.amount=Number(req.body.amount);
 for(const k of['note','date','category'])if(req.body[k]!==undefined)f[k]=req.body[k];save();res.json({ok:1});});
app.delete('/api/admin/finance/:id',A,(req,res)=>{db.finance=db.finance.filter(x=>x.id!==req.params.id);save();res.json({ok:1});});
// Staff personal details - admin read-only view
const PKEYS=['name','dob','mobile','address','aadhaar','pan','college','degree','passout'];
const pdone=p=>{if(!p)return 0;const n=PKEYS.filter(k=>p[k]).length+((p.family||[]).length?1:0)+['aadhaar_doc','pan_doc','photo','degree_doc'].filter(k=>p.docs&&p.docs[k]).length;return Math.round(n/14*100)};
app.get('/api/admin/profiles',A,(req,res)=>res.json(db.users.filter(u=>u.role==='staff').map(u=>{const p=db.profiles[u.email]||null;
 return{name:u.name,email:u.email,mobile:p&&p.mobile||'',degree:p&&p.degree||'',aadhaar:p&&p.aadhaar?'XXXX XXXX '+p.aadhaar.slice(-4):'',pan:p&&p.pan||'',done:pdone(p),updated:p&&p.updated||''}})));
app.get('/api/admin/profile/:email',A,(req,res)=>{const u=db.users.find(x=>x.email===lower(req.params.email)&&x.role==='staff');if(!u)return res.status(404).json({error:'Not found'});
 res.json({loginEmail:u.email,loginName:u.name,...(db.profiles[u.email]||{docs:{}})});});
app.put('/api/admin/settings',A,(req,res)=>{if('satOff' in req.body)db.settings.satOff=!!req.body.satOff;if('autoClose' in req.body)db.settings.autoClose=req.body.autoClose||'';
 for(const k of['yearlyLeaves','monthlyLeaves','monthlyPerm'])if(k in req.body)db.settings[k]=Math.max(0,parseInt(req.body[k])||0);save();res.json({ok:1});});

app.use((err,req,res,next)=>res.status(400).json({error:err.code==='LIMIT_FILE_SIZE'?'File too large (max 10 MB)':'Request error'}));
const PORT=process.env.PORT||5577;
app.listen(PORT,()=>console.log('VEEVUX portal on http://localhost:'+PORT));
