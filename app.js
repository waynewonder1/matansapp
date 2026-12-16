/* Matan Kindergarten learner dashboard.
   Signs in with Supabase, then reads and saves real data. Settings are in config.js. */
const CFG=window.MATAN_CONFIG;
// The school's details for printed report cards. config.js can override any of them with SCHOOL: {...}.
const SCH=Object.assign({name:"Matan Premier Kindergarten",motto:"Where Mastery Begins",address:"Kiamumbi, Quito Street · QS 54, off Kamiti Road, Nairobi",
  phone:"0712 000 805 · 0721 605 578",email:"matanpremierschools@gmail.com",web:"matanpremierschools.co.ke",logo:"logo.jpg"},CFG.SCHOOL||{});
// Demo mode (address ends in ?demo): demo.js supplies made-up children and a stand-in database, so nothing real is read or saved.
const DEMO=window.MATAN_DEMO||null;
const sb=DEMO?DEMO.client:supabase.createClient(CFG.SUPABASE_URL,CFG.SUPABASE_KEY);

const AREAS=[
 {k:0,n:"Language",full:"Language Activities",c:"--c1"},
 {k:1,n:"Maths",full:"Mathematical Activities",c:"--c2"},
 {k:2,n:"Environment",full:"Environmental Activities",c:"--c3"},
 {k:3,n:"Creative",full:"Creative Activities",c:"--c4"},
 {k:4,n:"Christian RE",full:"Christian Religious Education",c:"--c5"}];
const AREAS_PG=[
 {k:0,n:"Language",full:"Language and Early Literacy",c:"--c1"},
 {k:1,n:"Maths",full:"Early Mathematical Activities",c:"--c2"},
 {k:2,n:"Environment",full:"Environmental Exploration",c:"--c3"},
 {k:3,n:"Creative and physical",full:"Creative and Physical Activities",c:"--c4"},
 {k:4,n:"Personal and social",full:"Personal, Social and Values Education",c:"--c5"}];
const CLASSES=["PG","PP1","PP2"];
const AR=c=>c==="PG"?AREAS_PG:AREAS;
const emptyQ=()=>Object.fromEntries(CLASSES.map(c=>[c,[[],[],[],[],[]]]));
// KICD levels, from a 0 to 5 score (a single score or an average).
const kicd=v=>(v===null||v===undefined||isNaN(v))?null:v>=4.5?{c:"EE",t:"Exceeds Expectations"}:v>=2.5?{c:"ME",t:"Meets Expectations"}:v>=1.5?{c:"AE",t:"Approaches Expectations"}:{c:"BE",t:"Below Expectations"};
const ROLEN={head:"Director",senior:"Senior teacher",teacher:"Teacher"};
const REC=[
 "Add a daily picture-book read-aloud and five minutes of one-to-one talk about the pictures.",
 "Use hands-on counting with real objects (bottle tops, stones) and simple sorting games.",
 "Take short nature walks with a naming game for plants, animals and weather.",
 "Plan daily fine-motor play: threading, clay, pattern drawing, plus a movement break.",
 "Add short story and song time, and let the child share and take part."];
const G=["No attempt","Needs full help","Needs a lot of help","Needs some help","Mostly on their own","Confident and on their own"];
const GL={NA:"Not assessed: no task was given",DA:"Did not attend"};
const GR=[0,1,2,3,4,5,"NA","DA"];
const SUP={R0:"No extra support needed now",R1:"Repeat through guided practice",R2:"Individual demonstration and feedback",R3:"Small-group activity or peer modelling",R4:"Use pictures, objects, songs or movement",R5:"Re-teach, then reassess on an agreed date"};
const COL=["#e4572e","#2e86ab","#3f9d5a","#c98a00","#8a5cc2","#d1477a"];
/* support plans and goals */
const PATH={regular:"Regular curriculum",regular_adapted:"Regular curriculum, with adaptations",specialised_foundation:"Specialised curriculum: Foundation level",specialised_intermediate:"Specialised curriculum: Intermediate level"};
const NEEDT={visual:"Visual impairment",hearing:"Hearing impairment",physical:"Physical impairment",intellectual:"Intellectual disability",speech_language:"Speech and language",other:"Other"};
const ACCS=["Large print","Pre-Braille or Braille materials","Kenyan Sign Language","Seat near the front","Extra time","Picture or object cues","Short, one-step instructions","Movement breaks","Assistive device in use"];
const DOMAINS=["Language","Maths","Environment","Creative","Christian RE","Communication and social skills","Daily living skills","Sensory-motor skills","Orientation and mobility","Pre-numeracy and pre-literacy"];
const GSTAT={active:"Active",achieved:"Achieved",paused:"Paused",dropped:"Dropped"};
const STALE_DAYS=14;
let FEE_OK=false,SUP_OK=true,PAR_OK=false,AI_OK=false,TIER_OK=false,MONTH_OK=false,TEACHID={};
let PRIV_OK=false,RET=null,BKLAST=null,CLOCK_OK=false,LATE="07:30",EXAM_OK=false,ADAPT_OK=false;  // EXAM_OK: migration 15 (exam bank)  // CLOCK_OK: migration 13 (QR sign-in); LATE: staff are late after this time  // migration 12 (data protection); RET: years records are kept after a child leaves

/* ---------- display settings, saved on this device ---------- */
const PREF={size:0,hc:false};
try{Object.assign(PREF,JSON.parse(localStorage.getItem("matan_pref")||"{}"))}catch(e){}
PREF.size=Math.min(3,Math.max(0,+PREF.size||0));
function applyPrefs(){
  const d=document.documentElement,up=document.getElementById("pf-up"),dn=document.getElementById("pf-down"),hc=document.getElementById("pf-hc");
  d.style.fontSize=[100,115,130,150][PREF.size]+"%";
  if(PREF.hc)d.setAttribute("data-contrast","high");else d.removeAttribute("data-contrast");
  if(up)up.disabled=PREF.size>=3;if(dn)dn.disabled=PREF.size<=0;if(hc)hc.setAttribute("aria-pressed",String(!!PREF.hc));
}
function setPref(k,v){PREF[k]=v;try{localStorage.setItem("matan_pref",JSON.stringify(PREF))}catch(e){}applyPrefs()}

/* ---------- state ---------- */
let ME=null,L=[],Q={},TERMS=[],TERMID={},CUR="",CURID=0,NOQ={},TD=null;
let CLASSID={},CLASSIDS={},TEACH={},AREAID=[],AREAIDC={PG:[],PP1:[],PP2:[]},STAFFROWS=[],ATX_OK=false,AREAIDX={},COMP={},STAFF={},AGR=[];
let GAVE={};  // pages whose first load failed: not retried until a tab change or the internet is back
const S={view:"loading",sel:null,cls:"All",q:"",sess:null,rev:null,rg:undefined,rr:"",err:"",ba:0,saving:false,wq:null,eq:null,af:null,tdLoading:false,leave:null,atLoading:false,lcls:"All",lsp:false,ltier:"",batch:null,xq:{},aiBusy:null,spedit:null,gadd:false,gci:null,gcl:undefined,gcn:"",focusTab:undefined};

/* ---------- small helpers ---------- */
const num=v=>typeof v==="number";
const avg=a=>a.reduce((x,y)=>x+y,0)/a.length;
const f1=n=>n.toFixed(1);
const $=id=>document.getElementById(id);
const esc=t=>String(t).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const gv=v=>(v==="NA"||v==="DA")?v:+v;
const sv=v=>/^[0-5]$/.test(v)?+v:v;
const initials=n=>n.split(" ").map(w=>w[0]).join("").slice(0,2);
const fmtDate=t=>new Date(t).toLocaleDateString("en-GB",{day:"numeric",month:"short",year:"numeric"});
const addDays=n=>{const d=new Date();d.setDate(d.getDate()+n);return d.toLocaleDateString("en-CA")};
const todayStr=()=>new Date().toLocaleDateString("en-CA");
const rr=()=>{const y=scrollY;render();scrollTo(0,y)};
const byId=id=>L.find(l=>l.id===id);
const myRole=()=>ME.role==="head"?"director":"teacher";
const isHead=()=>!!ME&&ME.role==="head",isSenior=()=>!!ME&&ME.role==="senior",isAdmin=()=>isHead()||isSenior();
const AID=(c,i)=>AREAIDC[c]?AREAIDC[c][i]:undefined;
const classList=()=>CLASSES.filter(c=>CLASSIDS[c]);
// A teacher sees only their own class. The director and the senior teacher see every class.
const visCls=()=>isAdmin()?classList():classList().filter(c=>TEACHID[c]===ME.id);
const pickCls=c=>{const v=visCls();return v.includes(c)?c:(v[0]||"PP1")};
const has=l=>l.scores.length>0;
const last=l=>l.scores[l.scores.length-1], first=l=>l.scores[0];
const done=l=>l.cur.every(v=>v!==null);
const prog=l=>l.cur.filter(v=>v!==null).length;
const QA=(c,a)=>Q[c][a].filter(q=>q.ok!==false);
const qtext=(q,v)=>v==="B"&&q.b?q.b:q.a;
const live=(l,r)=>!l.log.some(y=>y.rev===r.id);
// End-of-term scores: records without an exam (the question bank) or from an End-of-term exam.
const mineSaved=(l,a)=>l.log.some(r=>r.t===CUR&&r.a===a&&r.role===myRole()&&live(l,r)&&(!r.ex||exKind(r.ex)==="end"));
const fail=e=>{console.error(e);const m=(e&&e.message)||String(e);S.err=!navigator.onLine&&/fetch|network|offline/i.test(m)?"You are offline. Seeing records works, but saving needs internet for now: try again when you are connected.":m;render()};

async function run(p){const {data,error}=await p;if(error)throw error;return data}
async function fetchAll(table,cols,order){
  let out=[],i=0;
  for(;;){const d=await run(sb.from(table).select(cols).order(order).range(i,i+999));out=out.concat(d);if(d.length<1000)return out;i+=1000}
}

/* ---------- loading data ---------- */
// TOUCH_OK: migration 9 adds a touch or spoken version of each question for blind learners.
let TOUCH_OK=false;
async function loadQuestions(){
  const vcols="id,competency_id,variant,shown,prompt,source,status,created_by";
  const [co,va]=await Promise.all([
    fetchAll("competencies","id,code,class_id,area_id,strand,sub_strand,description,curriculum_ref,source,created_by","id"),
    fetchAll("question_variants",vcols+",touch,touch_status","created_at").then(r=>{TOUCH_OK=true;return r},()=>{TOUCH_OK=false;return fetchAll("question_variants",vcols,"created_at")})]);
  Q=emptyQ();NOQ=emptyQ();
  co.forEach(c=>{
    const cls=CLASSID[c.class_id],ai=AREAIDX[c.area_id];
    COMP[c.id]={code:c.code,a:ai,st:c.strand||""};
    if(!Q[cls]||ai===undefined)return;
    const mine=va.filter(v=>v.competency_id===c.id&&v.status!=="rejected"),A=mine.find(v=>v.variant==="A"),B=mine.find(v=>v.variant==="B");
    if(!A){if(c.source==="curriculum")NOQ[cls][ai].push({id:c.id,c:c.code,st:c.strand||"",sub:c.sub_strand||"",l:c.description,ref:c.curriculum_ref||""});return}
    const ref=c.curriculum_ref||"";
    Q[cls][ai].push({id:c.id,c:c.code,st:c.strand||"",sub:c.sub_strand||"",s:A.shown||"💬",a:A.prompt,b:B?B.prompt:undefined,l:c.description,ref,
      src:A.source==="teacher"?"Teacher":(/^Sample/.test(ref)?"Curriculum (sample)":/^KICD 2024/.test(ref)?"Curriculum (KICD 2024)":"Curriculum (adapted)"),
      ok:A.status==="approved",va:A.id,vb:B?B.id:null,by:A.created_by,
      t:A.touch&&A.touch_status==="approved"?A.touch:"",tp:A.touch&&A.touch_status!=="approved"?A.touch:""});
  });
}
async function loadScores(only){
  const cols="learner_id,term_id,area_id,score";
  const rows=only?await run(sb.from("area_scores").select(cols).eq("learner_id",only)):await fetchAll("area_scores",cols,"learner_id");
  (only?[byId(only)]:L).forEach(l=>{l.scores=[];l.labels=[];l.cur=[null,null,null,null,null]});
  const by={};
  rows.forEach(r=>{const ai=AREAIDX[r.area_id];if(ai===undefined)return;const k=r.learner_id+"|"+r.term_id;
    (by[k]=by[k]||{l:r.learner_id,t:r.term_id,v:[null,null,null,null,null]}).v[ai]=r.score});
  Object.values(by).sort((a,b)=>a.t-b.t).forEach(x=>{
    const l=byId(x.l);if(!l)return;
    if(TERMID[x.t]===CUR)l.cur=x.v;
    if(x.v.every(v=>v!==null)){l.scores.push(x.v);l.labels.push(TERMID[x.t])}});
  (only?[byId(only)]:L).forEach(l=>{if(l)obOverlayScores(l)});
}
async function loadRecords(l){
  const [rows,notes,msgs,acts]=await Promise.all([
    run(sb.from("assessment_records").select("id,public_id,term_id,competency_id,variant_id,rater_id,rater_role,score,support_code,comment,revision_of,entered_at"+(SUP_OK?",adapted":"")+(EXAM_OK?",exam_id,exam_item_id":"")).eq("learner_id",l.id).order("entered_at").range(0,999)),
    run(sb.from("teacher_notes").select("body,created_at,staff(name)").eq("learner_id",l.id).order("created_at")),
    run(sb.from("parent_messages").select("id,channel,language,sent_at,staff(name)").eq("learner_id",l.id).order("sent_at",{ascending:false}).limit(10)),
    run(sb.from("follow_up_actions").select("id,action,owner_id,due_date,status,area_id,completed_at"+(SUP_OK?",goal_id":"")).eq("learner_id",l.id).order("due_date"))]);
  l.log=rows.map(r=>{const c=COMP[r.competency_id]||{};
    return {id:r.id,pid:r.public_id,tid:r.term_id,t:TERMID[r.term_id],cid:r.competency_id,vid:r.variant_id,a:c.a,c:c.code||"—",st:c.st||"",
      role:r.rater_role,rater:r.rater_id,score:sv(r.score),sc:r.support_code,cm:r.comment||"",adapted:!!r.adapted,rev:r.revision_of,by:STAFF[r.rater_id]||"",ts:fmtDate(r.entered_at),
      ex:r.exam_id||null,xi:r.exam_item_id||null}});
  obOverlayScores(l);
  l.notes=notes.map(n=>({d:fmtDate(n.created_at),x:n.body,by:n.staff?n.staff.name:""}));
  l.msgs=msgs.map(m=>({id:m.id,ch:m.channel,lang:m.language,at:fmtDate(m.sent_at),by:m.staff?m.staff.name:""}));
  l.actions=acts.map(a=>({id:a.id,action:a.action,owner_id:a.owner_id,owner:STAFF[a.owner_id]||"",due:a.due_date,dueFmt:fmtDate(a.due_date+"T00:00:00"),
    status:a.status,goal:a.goal_id||null,area:a.area_id!==null&&AREAIDX[a.area_id]!==undefined?AREAIDX[a.area_id]:null,doneFmt:a.completed_at?fmtDate(a.completed_at):""}));
  await loadInsight(l);
  await loadSupport(l);
  l.loaded=true;
}
async function loadInsight(l){
  const rows=await run(sb.from("ai_insights").select("id,content,model,generated_at,reviewed_by").eq("learner_id",l.id).order("generated_at",{ascending:false}).limit(1));
  l.ai=rows.length?{id:rows[0].id,content:rows[0].content,model:rows[0].model,at:fmtDate(rows[0].generated_at),by:rows[0].reviewed_by?STAFF[rows[0].reviewed_by]||"a staff member":""}:null;
}
// Support features need migration-4. Check for it first, so the app still loads if it has not been run.
// Every check is one tiny read; they all go at the same time (one wait instead of about 25 in a row, which made
// the app slow to open on phones). A check passes only if all its reads work; a missing migration makes it fail.
async function probeSupport(){
  const ok=(...qs)=>Promise.all(qs.map(q=>run(q))).then(()=>true,()=>false),one=t=>sb.from(t);
  const [sup,atx,priv,clock,exam,adapt,ai,month,chk,cov,par,fee]=await Promise.all([
    ok(one("learner_goals").select("id").limit(1),one("assessment_records").select("adapted").limit(1)),
    ok(one("attendance").select("late,reason").limit(1),one("staff_attendance").select("id").limit(1)),
    Promise.all([run(one("learners").select("left_on").limit(1)),run(one("matan_settings").select("key,value"))]).then(r=>r[1],()=>null),
    ok(one("staff_attendance").select("time_out").limit(1)),
    ok(one("exams").select("id").limit(1),one("exam_items").select("id").limit(1)),
    ok(one("exam_items").select("adapted,adapted_look_for").limit(1)),
    ok(one("learner_questions").select("id").limit(1),one("learner_goals").select("source").limit(1)),
    ok(one("learner_tiers").select("learner_id").limit(1),one("learner_reports").select("learner_id").limit(1),one("learner_questions").select("month,sub_strand").limit(1),one("learner_goals").select("month").limit(1)),
    ok(one("check_records").select("id").limit(1),one("assessment_notes").select("id").limit(1),one("report_comments").select("term_id").limit(1)),
    ok(one("curriculum_items").select("id").limit(1),one("curriculum_coverage").select("id").limit(1)),
    ok(one("parent_snapshots").select("learner_id").limit(1),one("parent_links").select("learner_id").limit(1)),
    ok(one("fee_payment_info").select("id").limit(1))]);   // migration 19 (school fees)
  PAR_OK=par;FEE_OK=par&&fee;SUP_OK=sup;ATX_OK=atx;CLOCK_OK=clock;EXAM_OK=exam;ADAPT_OK=exam&&adapt;AI_OK=sup&&ai;TIER_OK=MONTH_OK=AI_OK&&month;CHK_OK=chk;COV_OK=cov;
  PRIV_OK=!!priv;RET=null;BKLAST=null;
  if(priv){const r=priv.find(x=>x.key==="retention_years");RET=r&&typeof r.value==="number"?r.value:null;
    const la=priv.find(x=>x.key==="staff_late_after");LATE=la&&typeof la.value==="string"?la.value:"07:30";
    const lb=priv.find(x=>x.key==="last_backup");BKLAST=lb&&lb.value&&typeof lb.value.at==="string"?lb.value:null}
}
async function loadAll(){
  await probeSupport();   // also checks for the stage-3 tables (checks, curriculum)
  const [cl,tm,ar,st,lr,gu]=await Promise.all([
    run(sb.from("classes").select("id,name,teacher_id")),
    run(sb.from("terms").select("id,label").order("id")),
    run(sb.from("learning_areas").select("id,name").order("id")),
    run(sb.from("staff").select("id,name,role"+(ATX_OK?",phone":""))),
    run(sb.from("learners").select("id,full_name,class_id,birth_year,joined_on").eq("active",true).order("full_name")),
    run(sb.from("guardians").select("id,learner_id,name,phone"))]);
  CLASSID={};CLASSIDS={};TEACH={};TEACHID={};
  cl.forEach(c=>{CLASSID[c.id]=c.name;CLASSIDS[c.name]=c.id});
  STAFF=Object.fromEntries(st.map(s=>[s.id,s.name]));STAFFROWS=st;
  cl.forEach(c=>{TEACH[c.name]=(c.teacher_id&&STAFF[c.teacher_id])||"Not assigned";TEACHID[c.name]=c.teacher_id});
  TERMS=tm.map(t=>t.label);TERMID=Object.fromEntries(tm.map(t=>[t.id,t.label]));
  CUR=TERMS[TERMS.length-1]||"";CURID=tm.length?tm[tm.length-1].id:0;
  AREAIDX={};AREAID=[];AREAIDC={PG:[],PP1:[],PP2:[]};
  ar.forEach(a=>{let i=AREAS.findIndex(x=>x.full===a.name),pg=false;if(i<0){i=AREAS_PG.findIndex(x=>x.full===a.name);pg=i>=0}
    if(i>=0){AREAIDX[a.id]=i;if(pg)AREAIDC.PG[i]=a.id;else{AREAID[i]=a.id;AREAIDC.PP1[i]=a.id;AREAIDC.PP2[i]=a.id}}});
  if(Object.keys(AREAIDX).length<5)S.err="The learning area names in the database are out of date, so some scores and questions will not show. Run migration-3.sql in Supabase, then refresh this page.";
  L=lr.map((r,i)=>({id:r.id,n:i,name:r.full_name,cls:CLASSID[r.class_id],age:r.birth_year?new Date().getFullYear()-r.birth_year:null,
    joined:r.joined_on?new Date(r.joined_on).toLocaleDateString("en-GB",{month:"short",year:"numeric"}):"",att:null,guardian:"",phone:"",
    scores:[],labels:[],cur:[null,null,null,null,null],log:[],notes:[],loaded:false}));
  if(!isAdmin())L=L.filter(l=>TEACHID[l.cls]===ME.id);
  gu.forEach(g=>{const l=byId(g.learner_id);if(l&&!l.gid){l.gid=g.id;l.guardian=g.name;l.phone=g.phone||""}});
  // these do not depend on each other, so they load at the same time
  await Promise.all([
    loadQuestions(),
    EXAM_OK?loadExams().catch(e=>console.warn("Exams:",e&&e.message)):null,
    fetchAll("rater_agreement","learner_id,term_id,competency_id,gap","learner_id").then(r=>{AGR=r}),
    loadAttendance(),
    loadSupportAll()]);
  await loadScores();   // needs the questions and the exam list (for scores still waiting to upload)
  parentSyncSoon();
}
async function loadAttendance(){
  const att=await fetchAll("attendance","learner_id,present"+(PAR_OK?",day"+(ATX_OK?",late":""):""),"learner_id"),cnt={},days={};
  att.forEach(a=>{const c=cnt[a.learner_id]=cnt[a.learner_id]||{p:0,n:0};c.n++;if(a.present)c.p++;
    if(a.day)(days[a.learner_id]=days[a.learner_id]||[]).push({d:a.day,p:!!a.present,lt:!!a.late})});
  L.forEach(l=>{l.days=(days[l.id]||[]).sort((a,b)=>a.d<b.d?1:-1).slice(0,10)});
  parentSyncSoon();
  obRows("attendance").forEach(r=>{const c=cnt[r.learner_id]=cnt[r.learner_id]||{p:0,n:0};c.n++;if(r.present)c.p++});  // close enough while waiting to upload
  L.forEach(l=>{const c=cnt[l.id];l.att=c?Math.round(100*c.p/c.n):null});
}

/* ---------- offline use ---------- */
// sw.js keeps the app and the last data each page loaded on this device, so the app opens without internet.
// The copy belongs to one person: it is deleted when they sign out or someone else signs in here.
function offlineUser(){
  if(navigator.onLine||DEMO)return null;
  try{const k=Object.keys(localStorage).find(k=>/^sb-.*-auth-token$/.test(k));const v=k&&JSON.parse(localStorage.getItem(k));return v&&v.user&&v.user.id?v.user:null}catch(e){return null}
}
function offlineForget(){
  try{localStorage.removeItem("matan_cache_owner");localStorage.removeItem("matan_synced_at");localStorage.removeItem("matan_marks_draft")}catch(e){}
  if(window.caches)caches.delete("matan-data").catch(()=>{});
}
function offlineOwner(id){
  try{const was=localStorage.getItem("matan_cache_owner");if(was&&was!==id)offlineForget();localStorage.setItem("matan_cache_owner",id)}catch(e){}
}
// Saves made without internet wait here (on this phone, in localStorage) and upload by themselves later.
// Only attendance, the teacher register and end-of-term scores; they hold ids and scores, never names.
// Scores get their id on the phone, so an upload that is retried can never save them twice.
const OB_KEY="matan_outbox";let OB_BUSY=false,OB_DONE=0;
function obAll(){try{return JSON.parse(localStorage.getItem(OB_KEY)||"[]")}catch(e){return []}}
function obSave(a){try{localStorage.setItem(OB_KEY,JSON.stringify(a))}catch(e){}}
const obMine=()=>ME?obAll().filter(x=>x.owner===ME.id):[];
const obRows=t=>obMine().filter(x=>x.table===t).flatMap(x=>x.rows);
const netErr=e=>!navigator.onLine||/fetch|network|load failed|offline/i.test((e&&e.message)||String(e));
function uuid(){if(crypto.randomUUID)return crypto.randomUUID();const b=crypto.getRandomValues(new Uint8Array(16));b[6]=b[6]&15|64;b[8]=b[8]&63|128;
  const h=[...b].map(x=>x.toString(16).padStart(2,"0")).join("");return `${h.slice(0,8)}-${h.slice(8,12)}-${h.slice(12,16)}-${h.slice(16,20)}-${h.slice(20)}`}
function obSend(it){const q=sb.from(it.table);return it.op==="upsert"?q.upsert(it.rows,{onConflict:it.conflict}):q.insert(it.rows)}
// Saves now if it can; without internet, keeps the save on this phone. Returns true when it was kept for later.
async function saveOrQueue(it){
  if(DEMO){await run(obSend(it));return false}
  if(navigator.onLine){try{await run(obSend(it));return false}catch(e){if(!netErr(e))throw e}}
  const a=obAll();a.push({...it,id:uuid(),owner:ME.id,at:new Date().toISOString(),err:""});obSave(a);offbar();return true;
}
async function obSync(){
  if(OB_BUSY||DEMO||!ME||!navigator.onLine)return;
  const mine=obMine();if(!mine.length)return;
  OB_BUSY=true;offbar();let sent=0;const kinds=new Set();
  for(const it of mine){
    try{
      const {error}=await obSend(it);
      if(error&&error.code!=="23505")throw error;  // 23505: already saved by an earlier try
      obSave(obAll().filter(x=>x.id!==it.id));sent++;kinds.add(it.table);
    }catch(e){if(netErr(e))break;obSave(obAll().map(x=>x.id===it.id?{...x,err:(e&&e.message)||String(e)}:x))}
  }
  OB_BUSY=false;
  if(sent){
    OB_DONE=Date.now();
    try{
      if(kinds.has("attendance"))await loadAttendance();
      if(kinds.has("assessment_records")){const ids=new Set(mine.filter(x=>x.table==="assessment_records").flatMap(x=>x.rows.map(r=>r.learner_id)));
        for(const id of ids){const l=byId(id);if(l){await loadScores(id);if(l.loaded)await loadRecords(l)}}}
      if(S.view==="att"){if(kinds.has("attendance"))await loadDay();if(kinds.has("staff_attendance"))await loadStaffDay()}
    }catch(e){console.warn("Reload after upload:",e&&e.message)}
    const typing=document.activeElement&&/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);
    if(!typing&&S.view!=="assess")rr();
  }
  offbar();
}
// Keeps what is waiting visible after a page reloads its data from the offline copy.
function obOverlayAtt(){
  obRows("attendance").forEach(r=>{
    AT.hist=AT.hist.filter(h=>!(h.learner_id===r.learner_id&&h.day===r.day)).concat([r]);
    if(r.day===AT.date&&L.some(l=>l.id===r.learner_id&&l.cls===AT.cls)){AT.marks[r.learner_id]=r.present;AT.late[r.learner_id]=!!r.late;AT.reason[r.learner_id]=r.reason||""}});
}
function obOverlayStaff(){
  obRows("staff_attendance").forEach(r=>{TA.hist=TA.hist.filter(h=>!(h.staff_id===r.staff_id&&h.day===r.day)).concat([r]);
    if(r.day===TA.date)TA.rows[r.staff_id]={status:r.status,time_in:r.time_in||"",time_out:r.time_out||"",note:r.note||""}});
}
function obOverlayScores(l){
  const rows=obRows("assessment_records").filter(r=>r.learner_id===l.id);if(!rows.length)return;
  if(l.log){const have=new Set(l.log.map(x=>x.id));
    rows.filter(r=>!have.has(r.id)).forEach(r=>{const c=COMP[r.competency_id]||{};
      l.log.push({id:r.id,pid:"waiting",tid:r.term_id,t:TERMID[r.term_id],cid:r.competency_id,vid:r.variant_id,a:c.a,c:c.code||"—",st:c.st||"",role:r.rater_role,rater:r.rater_id,
        score:sv(r.score),sc:r.support_code,cm:r.comment||"",adapted:!!r.adapted,rev:null,by:ME.name,ts:fmtDate(r.entered_at)+" (waiting to upload)",wait:true,ex:r.exam_id||null,xi:r.exam_item_id||null})})}
  // the same sum as the area_scores view: teacher scores 0 to 5, averaged and rounded
  const by={};rows.filter(r=>r.term_id===CURID&&r.rater_role==="teacher"&&/^[0-5]$/.test(r.score)&&(!r.exam_id||exKind(r.exam_id)==="end")).forEach(r=>{const a=(COMP[r.competency_id]||{}).a;if(a!==undefined)(by[a]=by[a]||[]).push(+r.score)});
  Object.entries(by).forEach(([a,v])=>{if(l.cur[+a]===null)l.cur[+a]=Math.round(avg(v))});
}
// Once a day, with internet, loads every child in the teacher's own class onto this phone,
// so they can be assessed later without internet even if their page was never opened.
async function warmOffline(){
  if(DEMO||!ME||!navigator.onLine)return;
  const tag=ME.id+"|"+todayStr();try{if(localStorage.getItem("matan_warm")===tag)return}catch(e){}
  for(const l of L.filter(x=>TEACHID[x.cls]===ME.id)){
    if(!ME||!navigator.onLine)return;
    if(S.sess&&S.sess.id===l.id)continue;
    try{await loadRecords(l);if(SUP_OK)await loadSupport(l)}catch(e){console.warn("Offline copy:",e&&e.message);return}
    await new Promise(r=>setTimeout(r,250));
  }
  if(EXAM_OK)for(const e of EX.list.filter(x=>x.status==="approved"&&x.term_id===CURID&&TEACHID[x.cls]===ME.id)){
    if(!ME||!navigator.onLine)return;
    try{await loadExamItems(e.id);await loadExamResults(e.id)}catch(er){console.warn("Offline copy of exams:",er&&er.message);return}
  }
  try{localStorage.setItem("matan_warm",tag)}catch(e){}
}
function offbar(){
  const b=$("offbar");if(!b)return;
  const wait=obMine(),bad=wait.filter(x=>x.err),n=wait.length;
  b.classList.toggle("ok",false);
  if(navigator.onLine&&ME&&n){
    b.innerHTML=OB_BUSY?`<b>Uploading ${n} save${n===1?"":"s"} made without internet…</b>`
      :`<b>${n} save${n===1?" is":"s are"} waiting on this phone.</b> ${bad.length?"":`<button class="ghost" id="obgo" style="margin-left:6px">Upload now</button>`}`
       +bad.map(x=>`<div style="margin-top:6px">${esc(x.label)}: could not upload (${esc(x.err)}). <button class="ghost" data-obgo="1">Try again</button> <button class="ghost" data-obdrop="${x.id}">Discard</button></div>`).join("");
    b.hidden=false;
    const go=()=>{obSave(obAll().map(x=>x.owner===ME.id?{...x,err:""}:x));obSync()};
    const g=$("obgo");if(g)g.onclick=go;b.querySelectorAll("[data-obgo]").forEach(x=>x.onclick=go);
    b.querySelectorAll("[data-obdrop]").forEach(x=>x.onclick=()=>{if(confirm("Discard this save? It was never uploaded, so it will be lost.")){obSave(obAll().filter(y=>y.id!==x.dataset.obdrop));offbar()}});
    return;
  }
  if(navigator.onLine&&ME&&OB_DONE&&Date.now()-OB_DONE<8000){b.classList.add("ok");b.innerHTML="<b>&#10003; Everything saved without internet has been uploaded.</b>";b.hidden=false;setTimeout(offbar,8200);return}
  if(navigator.onLine||!ME){b.hidden=true;return}
  let at="";try{const t=localStorage.getItem("matan_synced_at");if(t)at=new Date(t).toLocaleString("en-GB",{weekday:"short",day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"})}catch(e){}
  b.innerHTML=`<b>You are offline.</b> You are seeing what this device loaded${at?" on "+esc(at):" last time"}. Pages you have not opened with internet will be empty.${n?` <b>${n} save${n===1?" is":"s are"} waiting</b> and will upload by ${n===1?"itself":"themselves"} when the internet is back.`:" Attendance, the teacher register and end-of-term scores can still be saved: they wait on this phone and upload later. Other changes need internet."}`;
  b.hidden=false;
}
addEventListener("offline",offbar);
addEventListener("online",()=>{const gave=Object.keys(GAVE).length;GAVE={};if(gave&&ME){S.err="";rr()}offbar();if(ME&&!DEMO)sb.auth.getSession().catch(()=>{}).then(()=>obSync())});
setInterval(()=>{if(navigator.onLine&&obMine().length)obSync()},60000);  // renews the sign-in once the internet is back
if("serviceWorker" in navigator&&(location.protocol==="https:"||/^(localhost|127\.0\.0\.1)$/.test(location.hostname)))
  navigator.serviceWorker.register("sw.js").catch(e=>console.warn("Offline helper not started:",e&&e.message));

/* ---------- install the app on a phone ---------- */
// Android (Chrome, Edge, Samsung) offers its own install box: the button opens it. iPhones have none, so the button
// shows the steps (Share > Add to Home Screen). Hidden once the app is installed and opened from its icon.
const INST={ev:null,help:false,done:false};
const instAlone=()=>{try{return matchMedia("(display-mode: standalone)").matches||navigator.standalone===true}catch(e){return false}};
const instIOS=()=>/iphone|ipad|ipod/i.test(navigator.userAgent)||(navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1);
const instPhone=()=>/android|iphone|ipad|ipod|mobile/i.test(navigator.userAgent)||instIOS();
function instShow(){
  const box=$("inst");if(!box)return;
  if(INST.done||instAlone()||(!INST.ev&&!instPhone()&&!INST.help)){box.hidden=true;box.innerHTML="";return}
  const steps=instIOS()?`On this iPhone: open this page in <b>Safari</b>, tap the <b>Share</b> button (the square with an arrow up), then <b>Add to Home Screen</b>, then <b>Add</b>.`
    :`Open the browser menu (<b>⋮</b> at the top right), then <b>Install app</b> or <b>Add to Home screen</b>.`;
  box.hidden=false;
  box.innerHTML=`<button class="ghost" id="inst_go" style="margin:0">📲 Install the app</button>${INST.help?`<p class="inst-help" role="status">${steps} The Matan EDU icon then appears with your other apps.</p>`:""}`;
  $("inst_go").onclick=async()=>{
    if(INST.ev){const e=INST.ev;INST.ev=null;   // the browser's box can be opened only once
      try{await e.prompt();const c=await e.userChoice;if(c&&c.outcome==="accepted")INST.done=true}catch(x){INST.help=true}instShow();return}
    INST.help=!INST.help;instShow()};
}
addEventListener("beforeinstallprompt",e=>{e.preventDefault();INST.ev=e;instShow()});
addEventListener("appinstalled",()=>{INST.done=true;INST.ev=null;instShow()});

/* ---------- sign in ---------- */
async function boot(){
  try{
    const {data}=await sb.auth.getSession();
    const off=!data||!data.session?offlineUser():null;  // no internet: whoever was signed in on this device last
    if(data&&data.session)await enter(data.session.user);else if(off)await enter(off);else{S.view="login";render()}
  }catch(e){S.view="login";S.err=e.message;render()}
}
async function enter(user){
  S.view="loading";render();
  const st=await run(sb.from("staff").select("id,name,role").eq("id",user.id).maybeSingle());
  if(!st){
    const pl=await sb.from("parent_links").select("learner_id").eq("user_id",user.id).limit(1).then(r=>r.data,()=>null);
    if(pl&&pl.length){location.replace("parent.html");return}
    await sb.auth.signOut({scope:"local"}).catch(()=>{});ME=null;S.view="login";S.err="This login is not set up as Matan staff yet.";render();return}
  ME=st;S.err="";
  if(!DEMO)offlineOwner(user.id);
  await loadAll();
  if(navigator.onLine&&!DEMO)try{localStorage.setItem("matan_synced_at",new Date().toISOString())}catch(e){}
  offbar();setTimeout(obSync,1500);setTimeout(warmOffline,8000);
  S.view=isAdmin()?"home":"list";OV.loaded=false;if(pendingClock())await doClock();render();
  setTimeout(autoMonthly,4000);  // monthly plans start by themselves (see autoMonthly)
}
async function doLogin(){
  const {data,error}=await sb.auth.signInWithPassword({email:$("em").value.trim(),password:$("pw").value});
  if(error){S.err=error.message;render();return}
  try{await enter(data.user)}catch(e){S.view="login";fail(e)}
}
function loginView(){
  // A poster-style front page: the school's navy, red and gold, a paint splash and a big vertical name.
  const splash=`<svg class="ps-splash" viewBox="0 0 220 220" aria-hidden="true"><g fill="#d7262e">
    <path d="M110 34c22 4 30 26 52 24 18-2 30 14 22 30-8 15 6 26 2 44-5 20-28 20-38 36-12 18-36 24-52 10-14-12-34-6-44-22-10-18 4-32-2-50-6-17 6-34 24-36 14-2 20-18 36-36z"/>
    <circle cx="196" cy="40" r="9"/><circle cx="30" cy="186" r="12"/><circle cx="182" cy="182" r="6"/><circle cx="20" cy="60" r="5"/><circle cx="150" cy="16" r="4"/>
    <path d="M168 150c10 10 26 12 34 26-12 2-26-6-34-26z"/></g>
    <path d="M60 120c30-40 70-46 100-20" fill="none" stroke="#b68a4e" stroke-width="7" stroke-linecap="round"/></svg>`;
  const arrow=`<svg class="ps-arrow" viewBox="0 0 120 70" aria-hidden="true"><path d="M6 10c30 6 58 20 74 46" fill="none" stroke="#d7262e" stroke-width="5" stroke-linecap="round"/><path d="M66 50l15 9 2-17" fill="none" stroke="#d7262e" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  return `<section class="poster" aria-labelledby="ps-title">
  <h2 class="ps-name" id="ps-title" aria-label="Matan Premier Kindergarten">MATAN</h2>
  <div class="ps-mid">
    <p class="ps-kick">Premier Kindergarten · ${esc(SCH.motto)}</p>
    <p class="ps-big">Every child seen.<br>Every step counted.</p>
    <ul class="ps-list"><li>CBC assessment for Playgroup, PP1 and PP2</li><li>Support plans for children with special needs</li><li>Report cards and parent messages in minutes</li><li>AI drafts, the teacher decides</li></ul>
    ${splash}
  </div>
  <div class="ps-form">
    <h3>Staff sign in</h3>
    ${pendingClock()?`<div class="note tip">Sign in to finish signing in or out for today. If this takes more than 3 minutes, scan the office screen again.</div>`:""}
    ${S.err?`<div class="note watch">${esc(S.err)}</div>`:""}
    <p><label>Email<br><input type="email" id="em" autocomplete="username" style="width:100%"></label></p>
    <p><label>Password<br><input type="password" id="pw" autocomplete="current-password" style="width:100%"></label></p>
    <button class="primary" id="signin" style="margin-top:0;width:100%">Sign in</button>
    <div class="ps-demo">${arrow}<a class="ps-demobtn" href="?demo">Open the demo</a><p>Showing the app to someone? The demo uses made-up children only.</p></div>
  </div>
</section>`;
}

/* ---------- display helpers ---------- */
function av(l,size){return `<div class="av" aria-hidden="true" style="width:${size}px;height:${size}px;background:${COL[l.n%COL.length]};font-size:${size/2.8}px">${initials(l.name)}</div>`}
function cell(v){return `<span class="cell s${Math.round(v)}">${Number.isInteger(v)?v:f1(v)}</span>`}
function support(l){if(SUP_OK&&specialised(l))return (l.goals||[]).some(g=>g.st&&(g.st.overdue||g.st.fell));return has(l)&&(avg(last(l))<2.5||avg(last(l))-avg(first(l))<=-0.4||(l.att!==null&&l.att<80))}
function arrow(l){if(!has(l))return "";const d=avg(last(l))-avg(first(l));return d>=0.4?"↑":d<=-0.4?"↓":"→"}

function insights(l){
  if(!has(l))return [{t:"tip",x:"No full term has been assessed yet. Suggestions appear once all five areas are scored for a term."}];
  const out=[],s=l.scores,c=s[s.length-1],p=s[s.length-2];
  if(p)AR(l.cls).forEach(a=>{if(c[a.k]-p[a.k]<=-1)out.push({t:"watch",x:`${a.full} dropped from ${p[a.k]} to ${c[a.k]} since the last assessment. ${REC[a.k]}`})});
  const tr=avg(c)-avg(first(l));
  if(tr>=0.6)out.push({t:"good",x:`Overall average is up ${f1(tr)} since ${l.labels[0]}. Keep the current approach going.`});
  if(tr<=-0.4)out.push({t:"watch",x:`Overall average is down ${f1(-tr)} since ${l.labels[0]}. Talk with the guardian and review recent changes.`});
  AR(l.cls).filter(a=>c[a.k]<=2&&!out.some(o=>o.x.startsWith(a.full))).slice(0,2).forEach(a=>out.push({t:"tip",x:`${a.full} is at ${c[a.k]}. ${REC[a.k]}`}));
  const sup={};
  l.log.filter(r=>r.t===CUR&&r.sc!=="R0"&&live(l,r)).forEach(r=>{const k=AR(l.cls)[r.a].full;(sup[k]=sup[k]||new Set()).add(SUP[r.sc])});
  Object.entries(sup).forEach(([k,v])=>out.push({t:"tip",x:`Support noted in ${k}: ${[...v].join("; ")}.`}));
  const best=AR(l.cls).reduce((m,a)=>c[a.k]>c[m.k]?a:m,AR(l.cls)[0]);
  out.push({t:"good",x:`Strongest area: ${best.full} (${c[best.k]}). Use it to build confidence in other areas.`});
  if(l.att!==null&&l.att<85)out.push({t:"watch",x:`Attendance is ${l.att}%. Missed days may be affecting progress.`});
  return out;
}
function chart(l){
  const W=560,H=220,pl=34,pr=34,pt=14,pb=30,n=l.scores.length;
  const x=i=>pl+(n===1?(W-pl-pr)/2:i*(W-pl-pr)/(n-1)),y=v=>pt+(5-v)*(H-pt-pb)/5;
  let g="";
  for(let v=0;v<=5;v++)g+=`<line x1="${pl}" x2="${W-pr}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)"/><text x="${pl-8}" y="${y(v)+4}" text-anchor="end" font-size="11" fill="var(--muted)">${v}</text>`;
  l.labels.forEach((t,i)=>g+=`<text x="${x(i)}" y="${H-8}" text-anchor="middle" font-size="11" fill="var(--muted)">${t}</text>`);
  AR(l.cls).forEach(a=>g+=`<polyline points="${l.scores.map((s,i)=>`${x(i)},${y(s[a.k])}`).join(" ")}" fill="none" stroke="var(${a.c})" stroke-width="2" opacity=".75"/>`);
  g+=`<polyline points="${l.scores.map((s,i)=>`${x(i)},${y(avg(s))}`).join(" ")}" fill="none" stroke="var(--ink)" stroke-width="4" stroke-dasharray="1 7" stroke-linecap="round"/>`;
  l.scores.forEach((s,i)=>g+=`<circle cx="${x(i)}" cy="${y(avg(s))}" r="4" fill="var(--ink)"/>`);
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Scores over time for ${esc(l.name)}">${g}</svg>
  <div class="legend">${AR(l.cls).map(a=>`<span><i style="background:var(${a.c})"></i>${a.n}</span>`).join("")}<span><i style="background:var(--ink);border-radius:50%"></i>Average</span></div>`;
}

/* ---------- support plans and goals ---------- */
// The director and the learner's class teacher can change support plans and goals. Every other staff member can read them.
const canEdit=l=>isAdmin()||!!(TEACHID[l.cls]&&TEACHID[l.cls]===ME.id);
const specialised=l=>!!(l.pathway&&l.pathway.indexOf("specialised")===0);
const daysSince=t=>Math.floor((Date.now()-new Date(t).getTime())/864e5);
// A goal needs attention when it is past its target date, or has had no check-in for STALE_DAYS days.
function goalState(g){
  if(g.status!=="active")return {overdue:false,late:false,fell:false};
  const p=g.prog||[],lp=p[p.length-1],ref=lp?lp.entered_at:g.created_at;
  const late=!!(g.target_date&&g.target_date<todayStr());
  return {late,overdue:late||daysSince(ref)>=STALE_DAYS,fell:p.length>1&&p[p.length-1].level<p[p.length-2].level};
}
const goalTag=(l,id)=>{const g=(l.goals||[]).find(x=>x.id===id);return g?`<br><span class="muted">Goal: ${esc(g.goal)}</span>`:""};
const clearSupport=()=>L.forEach(l=>{l.pathway=null;l.hasPlan=false;l.goals=[];l.pend=0;l.tier=null;l.aic=false;l.mdone=false;l.report=""});
// Light load for the whole school (list flags and teaching insights). If the migration has not been run yet,
// the support features switch themselves off and the rest of the app works as before.
async function loadSupportAll(){
  try{
    const [pr,gl,pg]=await Promise.all([
      fetchAll("learner_support_profiles","learner_id,pathway","learner_id"),
      fetchAll("learner_goals","id,learner_id,domain,goal,baseline,target,target_date,status,achieved_on,created_at"+(AI_OK?",source,rationale":""),"created_at"),
      fetchAll("goal_progress","goal_id,level,note,entered_at","entered_at")]);
    const [pq,cs,tr]=await Promise.all([
      AI_OK?fetchAll("learner_questions","learner_id,status"+(MONTH_OK?",month":""),"created_at"):[],
      AI_OK?fetchAll("learner_consents","learner_id,kind,withdrawn_on","learner_id"):[],
      TIER_OK?fetchAll("learner_tiers","learner_id,declared,suggested_tier,suggestion_reason,confirmed_tier,confirmed_at","learner_id"):[]]);
    SUP_OK=true;clearSupport();
    const by={};pg.forEach(p=>(by[p.goal_id]=by[p.goal_id]||[]).push(p));
    pr.forEach(p=>{const l=byId(p.learner_id);if(l){l.hasPlan=true;l.pathway=p.pathway}});
    gl.forEach(g=>{const l=byId(g.learner_id);if(!l)return;g.prog=by[g.id]||[];g.st=goalState(g);l.goals.push(g);if(g.status==="proposed")l.pend++});
    pq.forEach(q=>{const l=byId(q.learner_id);if(!l)return;if(q.status==="proposed")l.pend++;if(MONTH_OK&&q.month===monthFirst()&&(q.status==="proposed"||q.status==="approved"))l.mdone=true});
    cs.forEach(c=>{const l=byId(c.learner_id);if(l&&c.kind==="gemini"&&!c.withdrawn_on)l.aic=true});
    tr.forEach(t=>{const l=byId(t.learner_id);if(l)l.tier={declared:t.declared,suggested:t.suggested_tier,reason:t.suggestion_reason||"",confirmed:t.confirmed_tier,at:t.confirmed_at}});
  }catch(e){SUP_OK=false;console.warn("Support tables are not available yet:",e&&e.message);clearSupport()}
}
// Full load for one learner's profile.
async function loadSupport(l){
  if(!SUP_OK)return;
  try{
    const [pf,nd,ac,ht,cs,gl]=await Promise.all([
      run(sb.from("learner_support_profiles").select("pathway,communication_notes,what_works,what_to_avoid,next_review").eq("learner_id",l.id).maybeSingle()),
      run(sb.from("learner_needs").select("id,need_type,detail,source,recorded_on").eq("learner_id",l.id).eq("active",true).order("recorded_on")),
      run(sb.from("learner_accommodations").select("id,accommodation,applies_to").eq("learner_id",l.id).eq("active",true).order("accommodation")),
      run(sb.from("learner_health_notes").select("note").eq("learner_id",l.id).maybeSingle()),
      run(sb.from("learner_consents").select("id,kind,granted_by,granted_on,withdrawn_on").eq("learner_id",l.id).order("granted_on")),
      run(sb.from("learner_goals").select("id,learner_id,domain,goal,baseline,target,target_date,status,achieved_on,created_at"+(AI_OK?",source,rationale":"")).eq("learner_id",l.id).order("created_at"))]);
    const pg=gl.length?await run(sb.from("goal_progress").select("id,goal_id,level,note,rater_id,entered_at").in("goal_id",gl.map(g=>g.id)).order("entered_at")):[];
    gl.forEach(g=>{g.prog=pg.filter(p=>p.goal_id===g.id);g.st=goalState(g)});
    let qs=[],qr=[];
    if(AI_OK){
      qs=await run(sb.from("learner_questions").select("id,term_id,area_index,shown,prompt,look_for,reason,adapted_for,status,created_at"+(MONTH_OK?",month,sub_strand":"")).eq("learner_id",l.id).in("status",["proposed","approved"]).order("created_at"));
      qr=qs.length?await run(sb.from("learner_question_records").select("id,question_id,term_id,score,comment,entered_at").in("question_id",qs.map(q=>q.id)).order("entered_at")):[];
    }
    l.aiq=qs;l.aiqr=qr;l.pend=gl.filter(g=>g.status==="proposed").length+qs.filter(q=>q.status==="proposed").length;
    l.goals=gl;l.hasPlan=!!pf;l.pathway=pf?pf.pathway:null;
    l.sup={profile:pf,needs:nd,acc:ac,health:ht?ht.note:"",consents:cs};
    if(TIER_OK){
      const [tr,rp]=await Promise.all([run(sb.from("learner_tiers").select("declared,suggested_tier,suggestion_reason,confirmed_tier,confirmed_at").eq("learner_id",l.id).maybeSingle()),canEdit(l)?run(sb.from("learner_reports").select("report").eq("learner_id",l.id).maybeSingle()):Promise.resolve(null)]);
      l.tier=tr?{declared:tr.declared,suggested:tr.suggested_tier,reason:tr.suggestion_reason||"",confirmed:tr.confirmed_tier,at:tr.confirmed_at}:null;l.report=rp?(rp.report||""):"";
    }
  }catch(e){console.error(e);l.sup=null}
}

function supportForm(l){
  const fn=esc(l.name.split(" ")[0]),sp=l.sup,p=sp.profile||{pathway:"regular_adapted"};
  const cons=sp.consents.find(c=>c.kind==="support_needs"&&!c.withdrawn_on);
  return `<div class="panel" id="sppanel"><h2>${sp.profile?"Edit":"Add"} support plan for ${fn}</h2>
  ${!sp.profile&&!cons?`<div class="note tip"><label class="acc"><input type="checkbox" id="sp_consent"> The guardian has signed the consent form for recording ${fn}’s support needs.</label>
   <p style="margin:8px 0 0"><label class="muted">Guardian name on the form<br><input type="text" id="sp_gname" value="${esc(l.guardian||"")}"></label></p></div>`:""}
  <p><label class="muted">Pathway<br><select id="sp_path">${Object.entries(PATH).map(([k,v])=>`<option value="${k}" ${p.pathway===k?"selected":""}>${v}</option>`).join("")}</select></label></p>
  <p><label class="muted">How ${fn} communicates<br><textarea id="sp_comm" rows="2" style="width:100%">${esc(p.communication_notes||"")}</textarea></label></p>
  <p><label class="muted">What works<br><textarea id="sp_works" rows="2" style="width:100%">${esc(p.what_works||"")}</textarea></label></p>
  <p><label class="muted">What to avoid<br><textarea id="sp_avoid" rows="2" style="width:100%">${esc(p.what_to_avoid||"")}</textarea></label></p>
  <p><label class="muted">Next review date<br><input type="date" id="sp_review" value="${esc(p.next_review||"")}"></label></p>
  <p><label class="muted">Health and safety note (only the director and class teacher can see this)<br><textarea id="sp_health" rows="2" style="width:100%">${esc(sp.health||"")}</textarea></label></p>
  <p class="muted" style="margin:0 0 6px">Needs and accommodations are added after the plan is saved.</p>
  <button class="primary" id="sp_save" style="margin-top:0">Save plan</button> <button class="ghost" id="sp_cancel">Cancel</button></div>`;
}
function supportPanel(l){
  if(!SUP_OK)return `<div class="panel"><h2>Support plan</h2><div class="note watch">Support plans are not set up in the database yet. Run <code>sql/migration-4-support-plans.sql</code> in Supabase, then refresh this page.</div></div>`;
  const fn=esc(l.name.split(" ")[0]),sp=l.sup,can=canEdit(l);
  if(!sp)return `<div class="panel"><h2>Support plan</h2><p class="muted">Support details could not be loaded. Refresh the page to try again.</p></div>`;
  const p=sp.profile;
  if(S.spedit===l.id&&can)return supportForm(l);
  if(!p)return `<div class="panel"><h2>Support plan</h2><p class="muted">${fn} has no support plan yet. Add one if ${fn} has a disability or needs adapted support.</p>${can?`<button class="primary" id="spstart" style="margin-top:0">Add support plan</button>`:'<p class="muted">The director or class teacher can add one.</p>'}</div>`;
  const cons=sp.consents.find(c=>c.kind==="support_needs"&&!c.withdrawn_on);
  const accOn=sp.acc.map(a=>a.accommodation),accAll=ACCS.concat(accOn.filter(a=>!ACCS.includes(a)));
  const txt=(t,v)=>v?`<p style="margin:6px 0"><b>${t}</b><br>${esc(v)}</p>`:"";
  const h3=t=>`<h3 style="font-size:1.05rem;margin:14px 0 4px">${t}</h3>`;
  return `<div class="panel" id="sppanel"><div class="who"><h2>Support plan</h2>${can?`<button class="ghost" id="spedit">Edit plan</button>`:""}</div>
  <dl class="facts"><div><dt>Pathway</dt><dd>${esc(PATH[p.pathway]||p.pathway)}</dd></div>
   <div><dt>Next review</dt><dd>${p.next_review?esc(fmtDate(p.next_review+"T00:00:00"))+(p.next_review<todayStr()?' <span class="tag warn">Overdue</span>':""):"Not set"}</dd></div>
   <div><dt>Guardian consent</dt><dd>${cons?"Signed "+esc(fmtDate(cons.granted_on+"T00:00:00")):'<span class="tag warn">Not recorded</span>'}</dd></div></dl>
  ${h3("Needs")}
  ${sp.needs.length?`<ul style="margin:0;padding-left:20px">${sp.needs.map(n=>`<li><b>${esc(NEEDT[n.need_type]||n.need_type)}</b>${n.detail?": "+esc(n.detail):""}${n.source?` <span class="muted">(${esc(n.source)})</span>`:""}${can?` <button class="ghost" data-ndrm="${n.id}" style="padding:0 8px;font-size:.78rem" aria-label="Remove ${esc(NEEDT[n.need_type]||n.need_type)}">Remove</button>`:""}</li>`).join("")}</ul>`:'<p class="muted" style="margin:0">No needs recorded yet.</p>'}
  ${can?`<div class="row2" style="margin-top:8px"><label class="muted">Type<br><select id="nd_type">${Object.entries(NEEDT).map(([k,v])=>`<option value="${k}">${v}</option>`).join("")}</select></label>
   <label class="muted" style="flex:1;min-width:160px">Detail<br><input type="text" id="nd_detail" style="width:100%"></label>
   <label class="muted" style="flex:1;min-width:160px">Source (for example assessment centre report)<br><input type="text" id="nd_src" style="width:100%"></label></div>
   <button class="ghost" id="nd_add" style="margin-top:6px">Add need</button>`:""}
  ${h3("Accommodations")}
  ${can?`<div class="accs">${accAll.map(a=>`<label class="acc"><input type="checkbox" data-acc="${esc(a)}" ${accOn.includes(a)?"checked":""}> ${esc(a)}</label>`).join("")}</div>
   <div class="row2" style="margin-top:6px"><label class="muted">Other<br><input type="text" id="ac_other"></label><button class="ghost" id="ac_add" style="align-self:flex-end">Add</button></div>`
   :(accOn.length?`<p style="margin:0">${accOn.map(a=>`<span class="tag">${esc(a)}</span>`).join(" ")}</p>`:'<p class="muted" style="margin:0">None recorded.</p>')}
  ${h3("Day to day")}
  ${txt("How "+fn+" communicates",p.communication_notes)}${txt("What works",p.what_works)}${txt("What to avoid",p.what_to_avoid)}
  ${!p.communication_notes&&!p.what_works&&!p.what_to_avoid?'<p class="muted" style="margin:0">Nothing written yet. Use Edit plan to add it.</p>':""}
  ${can&&sp.health?`<div class="note watch"><b>Health and safety note</b> (director and class teacher only)<br>${esc(sp.health)}</div>`:""}</div>`;
}
const checkinForm=g=>`<div class="note tip" style="margin-top:8px"><b>Check-in</b> <span class="muted">How independent is the child on this goal today?</span>
 <div class="pick" id="glv" role="group" aria-label="Level from 0 to 5" style="margin:8px 0">${[0,1,2,3,4,5].map(x=>`<button data-gl="${x}" aria-pressed="${S.gcl===x}">${x}</button>`).join("")}</div>
 <p class="rub muted">${S.gcl===undefined?"Choose a level from 0 to 5.":S.gcl+": "+G[S.gcl]}</p>
 <label class="muted">Note (optional)<br><input type="text" id="gcn" style="width:100%" value="${esc(S.gcn)}"></label>
 <div style="margin-top:8px"><button class="primary" id="gcsave" style="margin:0 6px 0 0">Save check-in</button><button class="ghost" id="gccancel">Cancel</button></div></div>`;
const goalForm=l=>`<div class="note tip" style="margin-top:8px"><b>New goal</b>
 <div class="row2" style="margin-top:6px"><label class="muted">Area<br><select id="g_dom">${DOMAINS.map(d=>`<option>${esc(d)}</option>`).join("")}</select></label>
 <label class="muted" style="flex:2;min-width:220px">Goal<br><input type="text" id="g_goal" style="width:100%" placeholder="For example: points to and names 3 colours"></label></div>
 <div class="row2" style="margin-top:6px"><label class="muted" style="flex:1;min-width:160px">Starting point<br><input type="text" id="g_base" style="width:100%"></label>
 <label class="muted" style="flex:1;min-width:160px">Aim<br><input type="text" id="g_target" style="width:100%"></label>
 <label class="muted">Target date<br><input type="date" id="g_date" value="${addDays(90)}"></label></div>
 <div style="margin-top:8px"><button class="primary" id="g_save" style="margin:0 6px 0 0">Save goal</button><button class="ghost" id="g_cancel">Cancel</button></div></div>`;
function goalsPanel(l){
  if(!SUP_OK||!l.sup)return "";
  const fn=esc(l.name.split(" ")[0]),can=canEdit(l)&&!!l.sup.profile,gs=l.goals||[],act=gs.filter(g=>g.status==="active"),oth=gs.filter(g=>["achieved","paused","dropped"].includes(g.status));
  const card=g=>{
    const p=g.prog||[],lp=p[p.length-1],st=g.st||{};
    return `<div class="goal"><div class="who" style="margin-bottom:4px"><div><span class="tag">${esc(g.domain)}</span> <b>${esc(g.goal)}</b></div>
     <span>${g.status!=="active"?`<span class="tag ${g.status==="achieved"?"ok":""}">${GSTAT[g.status]}</span>`:""}${st.overdue?` <span class="tag warn">${st.late?"Past target date":"Check-in due"}</span>`:""}${st.fell?' <span class="tag warn">Level fell</span>':""}</span></div>
     ${g.baseline||g.target||g.target_date?`<p class="muted" style="margin:0 0 4px">${g.baseline?"Starting point: "+esc(g.baseline)+". ":""}${g.target?"Aim: "+esc(g.target)+". ":""}${g.target_date?"Target date: "+esc(fmtDate(g.target_date+"T00:00:00"))+".":""}</p>`:""}
     <div class="bar" role="img" aria-label="${lp?"Latest level "+lp.level+" out of 5":"No check-in yet"}"><i style="width:${lp?lp.level*20:0}%"></i></div>
     <p class="muted" style="margin:4px 0 0">${lp?`Level ${lp.level}: ${esc(G[lp.level])} · ${esc(fmtDate(lp.entered_at))}${lp.note?" · "+esc(lp.note):""}`:"No check-in yet."}</p>
     ${p.length>1?`<details style="margin-top:4px"><summary class="muted">Earlier check-ins (${p.length-1})</summary>${p.slice(0,-1).reverse().map(x=>`<div class="nt"><span class="muted">${esc(fmtDate(x.entered_at))} · level ${x.level}${x.note?" · "+esc(x.note):""}${x.rater_id&&STAFF[x.rater_id]?" · "+esc(STAFF[x.rater_id]):""}</span></div>`).join("")}</details>`:""}
     ${can?(S.gci===g.id?checkinForm(g):`<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px">${g.status==="active"?`<button class="ghost" data-gci="${g.id}">Add check-in</button><button class="ghost" data-gs="achieved" data-g="${g.id}">Mark achieved</button><button class="ghost" data-gs="paused" data-g="${g.id}">Pause</button><button class="ghost" data-gs="dropped" data-g="${g.id}">Drop</button>`:`<button class="ghost" data-gs="active" data-g="${g.id}">Make active again</button>`}</div>`):""}</div>`;
  };
  return `<div class="panel" id="goalspanel"><h2>Goals</h2><p class="muted">What we are working towards with ${fn}. Check in at least every ${STALE_DAYS} days. Levels use the same 0 to 5 words as assessments.</p>
  ${act.length?act.map(card).join(""):'<p class="muted">No active goals yet.</p>'}
  ${oth.length?`<details><summary class="muted">Other goals (${oth.length})</summary>${oth.map(card).join("")}</details>`:""}
  ${!l.sup.profile?`<p class="muted">${canEdit(l)?"Add a support plan first. It records the guardian’s consent, and then goals can be added.":"Goals can be added once there is a support plan."}</p>`:can?(S.gadd?goalForm(l):'<button class="ghost" id="gadd" style="margin-top:8px">Add a goal</button>'):""}</div>`;
}
// Shown at the top of the assessment screen so the teacher sees how this child is supported.
const needsOf=l=>((l.sup&&l.sup.needs)||[]).map(n=>n.need_type);
const SIGHTQ=/\bread\b|\bsee\b|\bthis\b|\bthese\b|\bwhich\b|animal|look at|looks like|point to|show me|colou?r|shape|picture|draw|write|trace|match|copy|spell|letter|word\b|count the|how many|pattern|sort|arrange/i;
const sightWarn=(l,t)=>isBlind(l)&&(SIGHTQ.test(t||"")||/\bthis\b|\bthese\b/.test(t||""))?`<div class="note watch" role="note" style="margin:10px 0 0"><b>This question depends on sight.</b> ${esc(l.name.split(" ")[0])} cannot read print or look at pictures. Say it aloud, use Braille or raised letters, or real objects to touch. If that is not possible, score it NA.</div>`:"";
const isBlind=l=>needsOf(l).includes("visual")||!!(l.report&&NEEDRX.visual.test(l.report));
// Stricter than SIGHTQ: questions a blind child cannot do as written (print, pictures, colour, "this" on the screen).
const NEEDSIGHT=/\bread\b|\bsee\b|look at|looks like|point to|show me|picture|colou?r|\bdraw|\bwrite|trace|\bcopy|\bthis\b|\bthese\b|on the screen/i;
const needsSight=q=>NEEDSIGHT.test(q.a||"");
// What to ask: the approved touch version for a blind learner, otherwise question A or B.
const askText=(l,q,v)=>isBlind(l)&&q.t?q.t:qtext(q,v);
// A blind learner gets NA ahead of time on a sight question with no touch version. The teacher can still change it.
const preNA=(l,qs,g,au)=>{if(isBlind(l))qs.forEach((q,i)=>{if(!q.t&&needsSight(q)&&g[i]===undefined){g[i]="NA";au[i]=1}})};
const blindNote=(l,q,g,au,i)=>{if(!isBlind(l))return "";const fn=esc(l.name.split(" ")[0]);
  if(q.t)return `<div class="note good" role="note" style="margin:10px 0 0"><b>Touch version for ${fn}.</b> This is the approved version for blind learners. Use real objects ${fn} can hold, and accept spoken or touch answers.</div>`;
  if(au[i]&&g[i]==="NA")return `<div class="note watch" role="note" style="margin:10px 0 0"><b>Scored NA automatically.</b> This question needs sight and has no touch version yet, so it does not count against ${fn}. If you adapted it, for example with real objects, choose a score instead.${isAdmin()&&TOUCH_OK?" You can add a touch version in the Question bank.":""}</div>`;
  return sightWarn(l,q.a)};
const isSpecial=l=>{const t=l.tier&&l.tier.confirmed;return !!(l.hasPlan||(t&&t!=="A"))};
// Tells the assessor how this child's disability changes the session, and whether individual questions exist yet.
function indivBanner(l,A){
  if(!SUP_OK||!l.sup||!isSpecial(l))return "";
  const fn=esc(l.name.split(" ")[0]),t=l.tier&&l.tier.confirmed,needs=needsOf(l);
  const n=(l.aiq||[]).filter(q=>q.status==="approved"&&q.area_index===A&&(!MONTH_OK||!q.month||q.month===monthFirst())).length;
  let h="";
  if(isBlind(l))h+=`<div class="note watch" role="note"><b>${fn} has a visual need.</b> Do not show the pictures. Read each question aloud, use real objects ${fn} can touch, and accept spoken or touch answers. Tick “Task was adapted for this child” and choose a support level.</div>`;
  if(!needs.length&&suggestedNeeds(l).length)h+=`<div class="note watch" role="note"><b>${fn}’s doctor’s report mentions ${suggestedNeeds(l).map(k=>NEEDLBL[k]).join(", ")}, but no support need is recorded yet.</b> Open ${fn}’s profile and press “Record … need” so the questions and pictures adapt.</div>`;
  else if(!needs.length&&t&&t!=="A")h+=`<div class="note tip" role="note">No support need is recorded for ${fn} yet (for example Visual or Hearing). The AI adapts questions from the recorded needs, not from the doctor’s report, so add the need in the Support plan first.</div>`;
  if(!n)h+=`<div class="note tip" role="note">There are no approved individual questions for ${fn} in this area yet, so only the common questions show. <button class="ghost" id="goplan" style="margin-left:6px">Open ${fn}’s profile to make them</button></div>`;
  return h;
}
function accBanner(l){
  if(!SUP_OK||!l.sup||!l.sup.profile)return "";
  const fn=esc(l.name.split(" ")[0]),p=l.sup.profile,acc=l.sup.acc.map(a=>esc(a.accommodation));
  if(!acc.length&&!p.what_works&&!p.what_to_avoid&&!p.communication_notes)return "";
  return `<div class="note tip" role="note"><b>Support plan for ${fn}</b>${acc.length?`<br>Uses: ${acc.join(", ")}.`:""}${p.communication_notes?`<br>Communicates: ${esc(p.communication_notes)}`:""}${p.what_works?`<br>What works: ${esc(p.what_works)}`:""}${p.what_to_avoid?`<br>Avoid: ${esc(p.what_to_avoid)}`:""}</div>`;
}
function bindSupport(l){
  const on=(id,f)=>{const e=$(id);if(e)e.onclick=f};
  const guard=async f=>{if(S.saving)return;S.saving=true;try{await f()}catch(e){fail(e)}finally{S.saving=false}};
  const stamp=()=>new Date().toISOString();
  on("spstart",()=>{S.spedit=l.id;rr()});on("spedit",()=>{S.spedit=l.id;rr()});on("sp_cancel",()=>{S.spedit=null;rr()});
  on("sp_save",()=>guard(async()=>{
    const sp=l.sup,v=id=>$(id).value.trim()||null;
    const prof={pathway:$("sp_path").value,communication_notes:v("sp_comm"),what_works:v("sp_works"),what_to_avoid:v("sp_avoid"),next_review:$("sp_review").value||null};
    if(!sp.profile){
      if(!sp.consents.some(c=>c.kind==="support_needs"&&!c.withdrawn_on)){
        const c=$("sp_consent");
        if(!c||!c.checked){S.err="Tick the box to confirm the guardian has signed the consent form.";render();return}
        await run(sb.from("learner_consents").insert({learner_id:l.id,kind:"support_needs",granted_by:v("sp_gname")||l.guardian||null,recorded_by:ME.id}));
      }
      await run(sb.from("learner_support_profiles").insert({learner_id:l.id,...prof,created_by:ME.id,updated_by:ME.id}));
      if(S.pendNeeds&&S.pendNeeds.id===l.id){await addNeeds(l,S.pendNeeds.keys);S.pendNeeds=null}
    }else await run(sb.from("learner_support_profiles").update({...prof,updated_by:ME.id,updated_at:stamp()}).eq("learner_id",l.id));
    const h=$("sp_health").value.trim();
    if(h||sp.health)await run(sb.from("learner_health_notes").upsert({learner_id:l.id,note:h||null,updated_by:ME.id,updated_at:stamp()},{onConflict:"learner_id"}));
    S.spedit=null;S.err="";await loadSupport(l);rr();
  }));
  on("nd_add",()=>guard(async()=>{
    await run(sb.from("learner_needs").insert({learner_id:l.id,need_type:$("nd_type").value,detail:$("nd_detail").value.trim()||null,source:$("nd_src").value.trim()||null,created_by:ME.id}));
    await loadSupport(l);rr()}));
  document.querySelectorAll("[data-ndrm]").forEach(b=>b.onclick=()=>guard(async()=>{
    await run(sb.from("learner_needs").update({active:false}).eq("id",b.dataset.ndrm));await loadSupport(l);rr()}));
  const setAcc=async(name,on)=>{
    if(on)await run(sb.from("learner_accommodations").upsert({learner_id:l.id,accommodation:name,applies_to:"both",active:true,created_by:ME.id},{onConflict:"learner_id,accommodation"}));
    else await run(sb.from("learner_accommodations").update({active:false}).eq("learner_id",l.id).eq("accommodation",name));
    await loadSupport(l);rr()};
  document.querySelectorAll("[data-acc]").forEach(cb=>cb.onchange=()=>guard(()=>setAcc(cb.dataset.acc,cb.checked)));
  on("ac_add",()=>guard(async()=>{const n=$("ac_other").value.trim();if(n)await setAcc(n,true)}));
  on("gadd",()=>{S.gadd=true;rr()});on("g_cancel",()=>{S.gadd=false;rr()});
  on("g_save",()=>guard(async()=>{
    const goal=$("g_goal").value.trim();
    if(!goal){S.err="Write the goal first.";render();return}
    await run(sb.from("learner_goals").insert({learner_id:l.id,domain:$("g_dom").value,goal,baseline:$("g_base").value.trim()||null,target:$("g_target").value.trim()||null,target_date:$("g_date").value||null,term_id:CURID||null,created_by:ME.id}));
    S.gadd=false;S.err="";await loadSupport(l);rr()}));
  document.querySelectorAll("[data-gci]").forEach(b=>b.onclick=()=>{S.gci=b.dataset.gci;S.gcl=undefined;S.gcn="";rr()});
  document.querySelectorAll("#glv button").forEach(b=>b.onclick=()=>{S.gcl=+b.dataset.gl;rr()});
  const gn=$("gcn");if(gn)gn.oninput=()=>{S.gcn=gn.value};
  on("gccancel",()=>{S.gci=null;rr()});
  on("gcsave",()=>guard(async()=>{
    if(S.gcl===undefined){S.err="Choose a level from 0 to 5.";render();return}
    await run(sb.from("goal_progress").insert({goal_id:S.gci,level:S.gcl,note:(S.gcn||"").trim()||null,rater_id:ME.id}));
    S.gci=null;S.gcl=undefined;S.gcn="";S.err="";await loadSupport(l);rr()}));
  document.querySelectorAll("[data-gs]").forEach(b=>b.onclick=()=>guard(async()=>{
    const s=b.dataset.gs;
    await run(sb.from("learner_goals").update({status:s,achieved_on:s==="achieved"?todayStr():null}).eq("id",b.dataset.g));
    await loadSupport(l);rr()}));
}
// Arrow keys move between tabs, and focus stays on the tab after the page redraws.
function bindTabs(){
  document.querySelectorAll('[role="tablist"]').forEach(tl=>tl.onkeydown=e=>{
    if(e.key!=="ArrowRight"&&e.key!=="ArrowLeft")return;
    const tabs=[...tl.querySelectorAll('[role="tab"]')],i=tabs.indexOf(document.activeElement);if(i<0)return;
    e.preventDefault();const n=tabs[(i+(e.key==="ArrowRight"?1:tabs.length-1))%tabs.length];S.focusTab=n.dataset.a;n.click();
  });
  if(S.focusTab!==undefined){const t=document.querySelector('.tab[data-a="'+S.focusTab+'"]');if(t)t.focus();S.focusTab=undefined}
}
function supStats(){
  const all=L.flatMap(l=>(l.goals||[]).map(g=>({l,g}))),due=all.filter(x=>x.g.st&&x.g.st.overdue);
  const won=all.filter(x=>x.g.status==="achieved"&&x.g.achieved_on&&daysSince(x.g.achieved_on+"T00:00:00")<=90);
  return `<div class="stat"><b>${L.filter(l=>l.hasPlan).length}</b><span>Learners with a support plan</span></div><div class="stat"><b>${due.length}</b><span>Goals needing a check-in</span></div><div class="stat"><b>${won.length}</b><span>Goals achieved in the last 90 days</span></div>${AI_OK?`<div class="stat"><b>${L.reduce((n,l)=>n+(l.pend||0),0)}</b><span>AI suggestions waiting for approval</span></div>`:""}`;
}
function goalDuePanel(){
  const due=L.flatMap(l=>(l.goals||[]).filter(g=>g.st&&g.st.overdue).map(g=>({l,g})));
  return `<div class="panel"><h2>Goals needing a check-in</h2><p class="muted">Active goals with no check-in for ${STALE_DAYS} days, or past their target date.</p>${due.length?`<div class="scroll"><table><thead><tr><th>Learner</th><th>Goal</th><th>Why</th><th></th></tr></thead><tbody>${due.map(x=>`<tr><td>${esc(x.l.name)}</td><td>${esc(x.g.domain)}: ${esc(x.g.goal)}</td><td>${x.g.st.late?"Past target date":"No check-in for "+STALE_DAYS+" days"}</td><td><button class="ghost" data-open="${x.l.id}" style="padding:2px 10px;font-size:.8rem">Open</button></td></tr>`).join("")}</tbody></table></div>`:'<p class="muted">None. Every active goal has a recent check-in.</p>'}</div>`;
}


/* ---------- support tiers (A, B, C) and the doctor's report ---------- */
// A: no disability. B: some disability, usual curriculum with adaptations. C: severe disability, specialised curriculum.
// The AI suggests a tier from the report. The director or a senior teacher confirms it.
const TIERN={A:"Tier A · No disability",B:"Tier B · Some disability, usual curriculum with adaptations",C:"Tier C · Severe disability, specialised curriculum"};
const TIERMARK={A:"●",B:"▲",C:"■"};
const TIERPATH={A:"regular",B:"regular_adapted",C:"specialised_foundation"};
const DECL={none:"No disability",some:"Some disability",severe:"Severe disability"};
const monthStr=()=>todayStr().slice(0,7),monthFirst=()=>monthStr()+"-01";
const monthName=()=>new Date(monthFirst()+"T00:00:00").toLocaleDateString("en-GB",{month:"long",year:"numeric"});
const tierSet=l=>!!(l.tier&&l.tier.confirmed);
const tierTag=l=>!TIER_OK?"":tierSet(l)?`<span class="tag ${l.tier.confirmed==="A"?"":"ok"}">${TIERMARK[l.tier.confirmed]} Tier ${l.tier.confirmed}</span> `:`<span class="tag warn">Tier ${l.tier&&l.tier.suggested?l.tier.suggested+" suggested":"not set"}</span> `;
// For planning, a suggested tier is used until someone confirms it. A teacher still approves every question and goal.
const tierForPlan=l=>l.tier?(l.tier.confirmed||l.tier.suggested||null):null;
// Remove the child's and guardian's names and any phone numbers from the report before it leaves the app.
function redact(text,l){
  let t=String(text||"");
  const words=[...(l.name||"").split(/\s+/),...(l.guardian||"").split(/\s+/)].filter(w=>w.length>=3);
  words.forEach(w=>{t=t.replace(new RegExp("\\b"+w.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")+"\\b","gi"),"[name]")});
  return t.replace(/(\+?\d[\d\s().-]{7,}\d)/g,"[number]");
}
async function requestTier(l,report){
  const {data}=await sb.auth.getSession();
  const decl=(l.tier&&l.tier.declared)||"none";
  const r=await fetch((CFG.API_URL||"")+"/api/ai-tier",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+data.session.access_token},body:JSON.stringify({learner_id:l.id,class:l.cls,age:l.age,declared:decl,report:redact(report,l)})});
  let j={};try{j=await r.json()}catch(e){}
  if(!r.ok)throw new Error(j.error||("The AI service did not answer ("+r.status+"). Check that api/ai-tier.js is deployed on Vercel."));
  const why=[j.reason,j.need_types&&j.need_types.length?"Possible needs: "+j.need_types.map(n=>NEEDLBL[n]||n).join(", ")+".":"",j.unclear?"Unclear: "+j.unclear:""].filter(Boolean).join(" ");
  await run(sb.from("learner_tiers").upsert({learner_id:l.id,declared:decl,suggested_tier:j.tier,suggestion_reason:why,suggested_at:new Date().toISOString()},{onConflict:"learner_id"}));
  return j;
}
async function confirmTier(l,tier){
  await run(sb.from("learner_tiers").upsert({learner_id:l.id,declared:(l.tier&&l.tier.declared)||"none",confirmed_tier:tier,confirmed_by:ME.id,confirmed_at:new Date().toISOString()},{onConflict:"learner_id"}));
  // Keep the support plan's pathway in step with the tier. A plan already on the intermediate level stays there for tier C.
  if(l.hasPlan){const cur=l.pathway;const want=TIERPATH[tier];if(!(tier==="C"&&cur==="specialised_intermediate")&&cur!==want)await run(sb.from("learner_support_profiles").update({pathway:want,updated_by:ME.id}).eq("learner_id",l.id))}
}
function tierPanel(l){
  if(!TIER_OK||!l.sup)return "";
  const fn=esc(l.name.split(" ")[0]),can=canEdit(l),adm=isAdmin(),t=l.tier||{},ok=hasAIConsent(l),busy=S.aiBusy==="t"+l.id;
  const cur=t.confirmed,rep=l.report||"";
  return `<div class="panel" id="tierpanel"><h2>Support tier</h2>
  <p style="margin:0 0 8px">${cur?`<b>${TIERMARK[cur]} ${esc(TIERN[cur])}</b> <span class="muted">${t.at?"Confirmed "+esc(fmtDate(t.at)):""}</span>`:`<span class="tag warn">Not confirmed yet</span> <span class="muted">Until a tier is confirmed, ${fn} is planned for with the suggested tier if there is one.</span>`}</p>
  <div class="row2"><label class="muted">On the admission form<br><select id="t_decl" ${can?"":"disabled"}>${Object.entries(DECL).map(([k,v])=>`<option value="${k}" ${(t.declared||"none")===k?"selected":""}>${v}</option>`).join("")}</select></label>
   ${can?`<button class="ghost" id="t_decl_save" style="align-self:flex-end">Save</button>`:""}</div>
  ${t.suggested?`<div class="note tip" style="margin-top:12px"><b>${TIERMARK[t.suggested]} Suggested by the AI: Tier ${t.suggested}</b><br>${esc(t.reason||"")}<br><span class="muted">The AI only suggests. A person decides.</span></div>`:""}
  ${adm?`<div class="row2" style="margin-top:10px"><label class="muted">Confirm tier<br><select id="t_pick">${["A","B","C"].map(x=>`<option value="${x}" ${(cur||t.suggested||"A")===x?"selected":""}>${esc(TIERN[x])}</option>`).join("")}</select></label>
   <button class="primary" id="t_confirm" style="margin-top:0;align-self:flex-end">${cur?"Change tier":"Confirm tier"}</button></div>`:`<p class="muted" style="margin:10px 0 0">The director or a senior teacher confirms the tier.</p>`}
  ${can?`<h3 style="margin:16px 0 4px;font-size:1.05rem">Doctor’s report</h3>
   <p class="muted" style="margin:0 0 6px">Type or paste the main findings. Only the director, senior teacher and class teacher can read it. Do not paste scans or photos.</p>
   <textarea id="t_report" rows="6" style="width:100%" aria-label="Doctor’s report">${esc(rep)}</textarea>
   <p style="margin:6px 0 0"><button class="ghost" id="t_report_save">Save report</button>
   ${!ok?`</p><div class="note tip"><label><input type="checkbox" id="ai_consent2"> The guardian has signed the consent form for AI planning</label><br><button class="ghost" id="ai_consent2_save" style="margin-top:6px">Record consent</button></div>`
    :` <button class="primary" id="t_ai" style="margin-top:0" ${busy?"disabled":""}>${busy?"Reading the report…":"Suggest a tier with AI"}</button> <span class="muted" role="status">${busy?"This can take up to half a minute.":""}</span></p>
    <p class="muted" style="margin:6px 0 0">When you press the button, the report text goes to Gemini with the class and age. ${fn}’s name, the guardian’s name and any phone numbers are removed first.</p>`}`:""}</div>`;
}
function bindTier(l){
  if(!TIER_OK||!l.sup)return;
  const on=(id,f)=>{const e=$(id);if(e)e.onclick=f};
  const guard=async f=>{if(S.saving)return;S.saving=true;try{await f()}catch(e){S.aiBusy=null;fail(e)}finally{S.saving=false}};
  const reload=async()=>{await loadSupportAll();await loadSupport(l);rr()};
  document.querySelectorAll("[data-addneed]").forEach(b=>b.onclick=()=>guard(async()=>{await addNeeds(l,[b.dataset.addneed]);S.err="";await reload()}));
  on("mn_go",()=>{const k=$("mn_sel").value;if(!l.sup||!l.sup.profile){S.pendNeeds={id:l.id,keys:[k]};S.spedit=l.id;rr();return}guard(async()=>{await addNeeds(l,[k]);S.err="";await reload()})});
  on("needs_plan",()=>{S.pendNeeds={id:l.id,keys:suggestedNeeds(l)};S.spedit=l.id;rr()});
  on("t_decl_save",()=>guard(async()=>{const d=$("t_decl").value;await run(sb.from("learner_tiers").upsert({learner_id:l.id,declared:d},{onConflict:"learner_id"}));await reload()}));
  on("t_report_save",()=>guard(async()=>{const r=$("t_report").value.trim();await run(sb.from("learner_reports").upsert({learner_id:l.id,report:r,updated_by:ME.id,updated_at:new Date().toISOString()},{onConflict:"learner_id"}));S.err="";await reload()}));
  on("t_confirm",()=>guard(async()=>{await confirmTier(l,$("t_pick").value);S.err="";await reload()}));
  on("ai_consent2_save",()=>guard(async()=>{
    const c=$("ai_consent2");if(!c||!c.checked){S.err="Tick the box to confirm the guardian has signed the consent form.";render();return}
    await run(sb.from("learner_consents").insert({learner_id:l.id,kind:"gemini",granted_by:l.guardian||null,recorded_by:ME.id}));S.err="";await reload()}));
  on("t_ai",()=>guard(async()=>{
    const rep=$("t_report").value.trim();
    if(rep.length<20){S.err="Type or paste the doctor's report first.";render();return}
    await run(sb.from("learner_reports").upsert({learner_id:l.id,report:rep,updated_by:ME.id,updated_at:new Date().toISOString()},{onConflict:"learner_id"}));
    S.aiBusy="t"+l.id;S.err="";rr();
    try{await requestTier(l,rep)}finally{S.aiBusy=null}
    await reload()}));
}

/* ---------- monthly plans ---------- */
// Once a month the AI makes each child's goals and individual test again. Nothing is used until it is approved.
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const monthTodo=()=>L.filter(l=>visCls().includes(l.cls)&&l.aic&&!l.mdone);
function monthlyPanel(){
  if(!SUP_OK||!AI_OK||!MONTH_OK)return "";
  const mine=L.filter(l=>visCls().includes(l.cls)),withC=mine.filter(l=>l.aic),done=withC.filter(l=>l.mdone),todo=monthTodo(),b=S.batch;
  if(!mine.length)return "";
  return `<div class="panel" id="monthly"><h2>${esc(monthName())} · monthly goals and tests</h2>
  <p class="muted" style="margin-top:0">Every month the AI makes each child's goals and individual test again. This starts by itself a few seconds after a teacher or the director signs in, and you can also start it here. It uses their latest scores and, for children with a support plan, their needs. A teacher approves before anything is used. Only children whose guardian signed the AI consent are included.</p>
  <p style="margin:0 0 8px"><b>${done.length} of ${withC.length}</b> children with AI consent have this month's plan${mine.length>withC.length?` <span class="muted">· ${mine.length-withC.length} without consent</span>`:""}.</p>
  ${b&&b.running?`<div class="bar" aria-hidden="true"><i style="width:${Math.round(100*b.n/Math.max(1,b.t))}%"></i></div><p class="muted" role="status">Making plans… ${b.n} of ${b.t}</p>`
   :`${todo.length?`<button class="primary" id="m_run" style="margin-top:0">Make plans for ${todo.length} child${todo.length===1?"":"ren"}</button> <span class="muted">Takes about ${Math.max(1,Math.ceil(todo.length*6/60))} minute${todo.length>6?"s":""}. You can keep working while it runs.</span>`:`<span class="tag ok">All plans for ${esc(monthName())} are made</span>`}`}
  ${b&&b.msg?`<p class="muted" role="status" style="margin:8px 0 0">${esc(b.msg)}</p>`:""}</div>`;
}
// Automatic: a few seconds after a staff member signs in, any of this month's missing plans for their classes are made
// in the background (the director's and senior teacher's run covers every class). A small box in the corner shows progress.
// The button on the Learners page does the same thing by hand.
async function hasMonthPlan(l){
  const r=await run(sb.from("learner_questions").select("id").eq("learner_id",l.id).eq("month",monthFirst()).in("status",["proposed","approved"]).limit(1));
  return r.length>0;
}
function autoMonthly(){
  if(!ME||S.autoOff||!navigator.onLine||!SUP_OK||!AI_OK||!MONTH_OK||(S.batch&&S.batch.running))return;
  if(monthTodo().length)runMonthly(true);
}
// Show progress without redrawing the page under someone who is working.
function monthShow(){
  const b=S.batch;
  if(!b||!b.auto){render();return}
  const mp=$("monthly");if(mp){mp.outerHTML=monthlyPanel();const mr=$("m_run");if(mr)mr.onclick=()=>runMonthly(false)}
  let p=$("autoplan");
  if(!p){p=document.createElement("div");p.id="autoplan";p.className="autoplan noprint";p.setAttribute("role","status");document.body.appendChild(p)}
  p.innerHTML=b.running?`<b>${esc(monthName())} plans</b><br>Making plans… ${b.n} of ${b.t}<div class="bar" aria-hidden="true"><i style="width:${Math.round(100*b.n/Math.max(1,b.t))}%"></i></div><button class="ghost" id="ap_stop">Stop</button>`
    :`<b>${esc(monthName())} plans</b><br>${esc(b.msg)}<br><button class="ghost" id="ap_ok">OK</button>`;
  const st=$("ap_stop");if(st)st.onclick=()=>{b.stop=true;S.autoOff=true;st.disabled=true;st.textContent="Stopping…"};
  const ok=$("ap_ok");if(ok)ok.onclick=()=>{p.remove();S.batch=null;if(S.view==="list"||S.view==="home")rr()};
}
async function runMonthly(auto){
  if(S.batch&&S.batch.running)return;
  const todo=monthTodo();if(!todo.length)return;
  const b=S.batch={running:true,auto:!!auto,n:0,t:todo.length,fail:0,made:0,msg:"",stop:false};monthShow();
  try{
    for(const l of todo){
      if(b.stop||!ME)break;
      try{
        if(await hasMonthPlan(l))l.mdone=true;   // someone else already made it, for example on another computer
        else{await loadSupport(l);await requestAI(l);l.mdone=true;b.made++}
      }catch(e){b.fail++;b.last=e&&e.message}
      b.n++;monthShow();
      if(b.fail>=3&&b.fail===b.n)break;   // the first three all failed: something is wrong, stop
      await sleep(700);
    }
    if(ME)await loadSupportAll();
  }catch(e){b.fail++;b.last=e&&e.message}
  finally{
    b.running=false;
    const left=monthTodo().length;
    b.msg=(b.made?`${b.made} plan${b.made===1?"":"s"} made. Open each child on the Learners page to review and approve. `:"")
      +(b.fail?`${b.fail} failed. ${b.last||""} `:"")
      +(left?`${left} still to do: ${b.stop?"stopped. They start again next time you sign in, or":"they are tried again next time you sign in, or"} use the button on the Learners page.`:b.made?"":"All plans for this month are made.");
    if(!ME){S.batch=null;const p=$("autoplan");if(p)p.remove();return}
    if(b.auto){monthShow();const typing=document.activeElement&&/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);if((S.view==="list"||S.view==="home")&&!typing)rr()}
    else render();
  }
}
// Small AI batches, so Gemini answers inside Vercel's time limit.
const AIBATCH=5;
// Drafts questions for curriculum outcomes that have none. They wait for approval in the question bank.
async function draftBank(c,ba){
  const items=NOQ[c][ba].slice(0,AIBATCH).map(o=>({id:o.id,strand:o.st,sub_strand:o.sub||o.c,outcome:o.l}));
  if(!items.length)return 0;
  const {data}=await sb.auth.getSession();
  const r=await fetch((CFG.API_URL||"")+"/api/ai-bank",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+data.session.access_token},body:JSON.stringify({class:c,area:AR(c)[ba].full,items})});
  let j={};try{j=await r.json()}catch(e){}
  if(!r.ok)throw new Error(j.error||("The AI service did not answer ("+r.status+"). Check that api/ai-bank.js is deployed on Vercel."));
  await run(sb.from("question_variants").insert(j.questions.map(q=>({competency_id:q.id,variant:"A",shown:q.shown,prompt:q.prompt,source:"curriculum",status:"pending",created_by:ME.id,
    ...(TOUCH_OK?{touch:q.touch||null,touch_status:"pending"}:{})}))));
  return j.questions.length;
}
// Sight questions that still need a touch version. Only the question text goes to the AI, never a child's details.
const noTouch=(c,ba)=>Q[c][ba].filter(q=>needsSight(q)&&!q.t&&!q.tp);
async function draftTouch(c,ba){
  const items=noTouch(c,ba).slice(0,AIBATCH).map(q=>({id:q.id,prompt:q.a,look_for:q.l}));
  if(!items.length)return 0;
  const {data}=await sb.auth.getSession();
  const r=await fetch((CFG.API_URL||"")+"/api/ai-bank",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+data.session.access_token},body:JSON.stringify({mode:"touch",class:c,area:AR(c)[ba].full,items})});
  let j={};try{j=await r.json()}catch(e){}
  if(!r.ok)throw new Error(j.error||("The AI service did not answer ("+r.status+"). Check that api/ai-bank.js is deployed on Vercel."));
  const va={};Q[c][ba].forEach(q=>va[q.id]=q.va);
  await Promise.all((j.touch||[]).filter(x=>va[x.id]).map(x=>run(sb.from("question_variants").update({touch:x.touch,touch_status:"pending"}).eq("id",va[x.id]))));
  return (j.touch||[]).length;
}


/* ---------- AI plan: suggested goals and individual questions ---------- */
const hasAIConsent=l=>!!(l.sup&&l.sup.consents.some(c=>c.kind==="gemini"&&!c.withdrawn_on));
const NEEDLBL={visual:"Visual",hearing:"Hearing",physical:"Physical",intellectual:"Intellectual",speech_language:"Speech and language",other:"Other"};
const lastRec=(l,q)=>(l.aiqr||[]).filter(r=>r.question_id===q.id).pop();
// Only these fields leave the app: no name, no notes, no health note, no guardian details.
function aiPayload(l){
  const sp=l.sup||{},p=sp.profile,cur=l.cur||[];
  return {class:l.cls,age:l.age,new_learner:!l.scores.length,pathway:p?p.pathway:(l.pathway||null),
    need_types:uniq((sp.needs||[]).map(n=>n.need_type).concat(suggestedNeeds(l))),accommodations:uniq((sp.acc||[]).map(a=>a.accommodation).concat(suggestedNeeds(l).flatMap(k=>NEEDACC[k]||[]))),
    terms:l.scores.map((v,i)=>({term:l.labels[i],scores:Object.fromEntries(AREAS.map(a=>[a.full,v[a.k]]))})),
    this_term:cur.some(v=>v!==null)?Object.fromEntries(AREAS.map(a=>[a.full,cur[a.k]])):null,
    current_goals:(l.goals||[]).filter(g=>g.status==="active").map(g=>({domain:g.domain,goal:g.goal,latest_level:g.prog&&g.prog.length?g.prog[g.prog.length-1].level:null})),
    question_results:(l.aiq||[]).filter(q=>q.status==="approved").map(q=>{const r=lastRec(l,q);return r?{area_index:q.area_index,prompt:q.prompt,latest_score:r.score}:null}).filter(Boolean),
    existing_questions:(l.aiq||[]).filter(q=>q.status!=="rejected").map(q=>q.prompt),
    tier:tierForPlan(l),month:monthStr(),curriculum:curriculumFor(l)};
}
// The curriculum sub-strands for this class (this term for Playgroup), so questions follow what is being taught.
// The sub-strands the AI should work from. When the curriculum table is loaded (migration-8) it comes from the KICD designs:
// up to 3 recently taught sub-strands (to assess) plus the next 3 not yet taught (to set goals for), per learning area.
// Otherwise it falls back to the sub-strands found in the question bank.
function curriculumFor(l){
  const tn=(/Term\s*(\d)/.exec(CUR)||[])[1],out=[];
  if(COV_OK&&CIDONE&&CI.some(i=>i.cls===l.cls)){
    for(let a=0;a<5;a++){
      const it=ciFor(l.cls,a),taught=it.filter(i=>COVR[i.id]),
        recent=taught.slice().sort((x,y)=>(COVR[y.id].term_id===CURID)-(COVR[x.id].term_id===CURID)||String(COVR[y.id].taught_on).localeCompare(String(COVR[x.id].taught_on))).slice(0,3),
        left=it.filter(i=>!COVR[i.id]),next=(l.cls==="PG"&&tn?left.filter(i=>String(i.term)===tn).concat(left.filter(i=>String(i.term)!==tn)):left).slice(0,3);
      recent.forEach(i=>out.push({area:a,code:i.code,strand:i.strand||"",sub_strand:i.name,taught:true,this_term:COVR[i.id].term_id===CURID}));
      next.forEach(i=>out.push({area:a,code:i.code,strand:i.strand||"",sub_strand:i.name,taught:false,this_term:false}));
    }
    return out.slice(0,30);
  }
  const seen=new Set();
  for(let a=0;a<5;a++){
    const items=[...((Q[l.cls]||[])[a]||[]),...((NOQ[l.cls]||[])[a]||[])];let n=0;
    for(const q of items){
      if(l.cls==="PG"&&tn&&!String(q.l||"").startsWith("Term "+tn))continue;
      const sub=q.sub||q.st;if(!sub||seen.has(a+"|"+sub))continue;seen.add(a+"|"+sub);
      out.push({area:a,strand:q.st||"",sub_strand:sub});if(++n>=5)break}}
  return out.slice(0,30);
}
async function ensureCurr(){if(COV_OK&&!CIDONE){try{await loadCurr()}catch(e){console.warn("Curriculum not loaded:",e&&e.message)}}}
// Asks the AI service for suggestions and saves them as drafts for the teacher to approve.
async function requestAI(l){
  await ensureCurr();
  try{await loadSupport(l)}catch(e){}  // so the doctor’s report and recorded needs are up to date, even for a child just added
  const {data}=await sb.auth.getSession();
  const r=await fetch((CFG.API_URL||"")+"/api/ai-plan",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+data.session.access_token},body:JSON.stringify({learner_id:l.id,payload:aiPayload(l)})});
  let j={};try{j=await r.json()}catch(e){}
  if(!r.ok)throw new Error(j.error||("The AI service did not answer ("+r.status+"). Check that api/ai-plan.js is deployed on Vercel."));
  await run(sb.from("learner_goals").update({status:"rejected"}).eq("learner_id",l.id).eq("status","proposed").eq("source","ai"));
  await run(sb.from("learner_questions").update({status:"rejected"}).eq("learner_id",l.id).eq("status","proposed"));
  if(j.goals&&j.goals.length)await run(sb.from("learner_goals").insert(j.goals.map(g=>({learner_id:l.id,domain:g.domain,goal:g.goal,baseline:g.baseline||null,target:g.target||null,target_date:addDays(7*g.weeks),
    status:"proposed",source:"ai",rationale:g.reason||null,term_id:CURID||null,created_by:ME.id,...(MONTH_OK?{month:monthFirst()}:{})}))));
  if(j.questions&&j.questions.length)await run(sb.from("learner_questions").insert(j.questions.map(q=>({learner_id:l.id,term_id:CURID||null,area_index:q.area,shown:q.shown,prompt:q.prompt,
    look_for:q.look_for||null,reason:q.reason||null,adapted_for:q.adapted_for||null,status:"proposed",source:"ai",created_by:ME.id,...(MONTH_OK?{month:monthFirst(),sub_strand:q.sub_strand||null}:{})}))));
  return {goals:(j.goals||[]).length,questions:(j.questions||[]).length};
}
function planPanel(l){
  if(!SUP_OK||!AI_OK||!l.sup)return "";
  const fn=esc(l.name.split(" ")[0]),can=canEdit(l),ok=hasAIConsent(l),busy=S.aiBusy===l.id;
  const pg=(l.goals||[]).filter(g=>g.status==="proposed"),pq=(l.aiq||[]).filter(q=>q.status==="proposed"),aq=(l.aiq||[]).filter(q=>q.status==="approved"&&(!MONTH_OK||!q.month||q.month===monthFirst()));
  const areaTag=q=>`<span class="tag">${esc(AR(l.cls)[q.area_index].n)}</span>${q.sub_strand?` <span class="muted">${esc(q.sub_strand)}</span>`:""}`;
  return `<div class="panel" id="aipanel"><h2>Goals and questions for ${fn} (AI)${MONTH_OK?" · "+esc(monthName()):""}</h2>
  <p class="muted">The AI looks at ${fn}’s scores over time, support needs and earlier answers, then suggests goals and extra questions that suit ${fn}. Only the class, age, scores, types of need and accommodations are sent. The name, notes, health note and guardian details are never sent. Nothing is used until a teacher approves it.</p>
  ${suggestedNeeds(l).length?`<div class="note watch" role="note">The doctor’s report mentions <b>${suggestedNeeds(l).map(k=>esc(NEEDLBL[k])).join(", ")}</b>, which is not recorded in the Support plan yet. The AI is told about it anyway, so these questions are planned for it. Please record it above as well.</div>`:""}
  ${!ok?(can?`<div class="note tip"><label><input type="checkbox" id="ai_consent"> The guardian has signed the consent form for AI planning</label><br><button class="ghost" id="ai_consent_save" style="margin-top:6px">Record consent</button></div>`:`<p class="muted">The class teacher or director must record the guardian’s consent first.</p>`)
   :(can?`<button class="primary" id="ai_run" style="margin-top:0" ${busy?"disabled":""}>${busy?"Working on it…":(MONTH_OK?`Make ${monthName()} goals and questions`:(pg.length||pq.length||aq.length?"Suggest new goals and questions":"Suggest goals and questions"))}</button> <span class="muted" role="status">${busy?"This can take up to half a minute.":""}</span>`:"")}
  ${pg.length?`<h3 style="margin:14px 0 4px;font-size:1.05rem">Goals to review</h3>${pg.map(g=>`<div class="goal"><span class="tag">${esc(g.domain)}</span> <span class="tag warn">Waiting for approval</span>
    <label class="muted" style="display:block;margin-top:6px">Goal<textarea rows="2" data-pgt="${g.id}" style="width:100%" ${can?"":"readonly"}>${esc(g.goal)}</textarea></label>
    <p class="muted" style="margin:4px 0">${g.baseline?"Starting point: "+esc(g.baseline)+". ":""}${g.target?"Aim: "+esc(g.target)+". ":""}${g.target_date?"By "+esc(fmtDate(g.target_date+"T00:00:00"))+".":""}${g.rationale?"<br>Why: "+esc(g.rationale):""}</p>
    ${can?`<button class="ghost" data-pgok="${g.id}">Approve goal</button> <button class="ghost" data-pgno="${g.id}">Reject</button>`:""}</div>`).join("")}`:""}
  ${pq.length?`<h3 style="margin:14px 0 4px;font-size:1.05rem">Questions to review</h3>${pq.map(q=>`<div class="goal">${areaTag(q)} ${q.adapted_for?`<span class="tag">Adapted: ${esc(NEEDLBL[q.adapted_for]||q.adapted_for)}</span> `:""}<span class="tag warn">Waiting for approval</span>
    <label class="muted" style="display:block;margin-top:6px">What to ask or do ${esc(q.shown||"")}<textarea rows="2" data-pqt="${q.id}" style="width:100%" ${can?"":"readonly"}>${esc(q.prompt)}</textarea></label>
    <p class="muted" style="margin:4px 0">${q.look_for?"Look for: "+esc(q.look_for)+"<br>":""}${q.reason?"Why for "+fn+": "+esc(q.reason):""}</p>
    ${can?`<button class="ghost" data-pqok="${q.id}">Approve question</button> <button class="ghost" data-pqno="${q.id}">Reject</button>`:""}</div>`).join("")}`:""}
  ${aq.length?`<h3 style="margin:14px 0 4px;font-size:1.05rem">Questions chosen for ${fn}</h3><p class="muted" style="margin-top:0">These appear in the assessment, after the common questions. They are not part of the area scores.</p>
   ${aq.map(q=>{const r=lastRec(l,q);return `<div class="nt">${areaTag(q)} ${esc(q.shown||"")} ${esc(q.prompt)} <span class="muted">${r?"· last: "+esc(r.score)+" ("+esc(fmtDate(r.entered_at))+")":"· not asked yet"}</span> ${can?`<button class="ghost" data-pqre="${q.id}">Retire</button>`:""}</div>`}).join("")}`:""}
  ${ok&&!pg.length&&!pq.length&&!aq.length?`<p class="muted">No suggestions yet.</p>`:""}</div>`;
}
function bindPlan(l){
  if(!AI_OK||!l.sup)return;
  const on=(id,f)=>{const e=$(id);if(e)e.onclick=f};
  const guard=async f=>{if(S.saving)return;S.saving=true;try{await f()}catch(e){S.aiBusy=null;fail(e)}finally{S.saving=false}};
  const stamp=()=>new Date().toISOString();
  on("ai_consent_save",()=>guard(async()=>{
    const c=$("ai_consent");if(!c||!c.checked){S.err="Tick the box to confirm the guardian has signed the consent form.";render();return}
    await run(sb.from("learner_consents").insert({learner_id:l.id,kind:"gemini",granted_by:l.guardian||null,recorded_by:ME.id}));
    S.err="";await loadSupport(l);rr()}));
  on("ai_run",()=>guard(async()=>{
    S.aiBusy=l.id;S.err="";rr();
    try{await requestAI(l)}finally{S.aiBusy=null}
    await loadSupport(l);rr();const p=$("aipanel");if(p)p.scrollIntoView({block:"start"})}));
  document.querySelectorAll("[data-pgok]").forEach(b=>b.onclick=()=>guard(async()=>{
    const t=document.querySelector('[data-pgt="'+b.dataset.pgok+'"]').value.trim();if(!t){S.err="A goal cannot be empty.";render();return}
    await run(sb.from("learner_goals").update({goal:t,status:"active",approved_by:ME.id,approved_at:stamp()}).eq("id",b.dataset.pgok));await loadSupport(l);rr()}));
  document.querySelectorAll("[data-pgno]").forEach(b=>b.onclick=()=>guard(async()=>{
    await run(sb.from("learner_goals").update({status:"rejected"}).eq("id",b.dataset.pgno));await loadSupport(l);rr()}));
  document.querySelectorAll("[data-pqok]").forEach(b=>b.onclick=()=>guard(async()=>{
    const t=document.querySelector('[data-pqt="'+b.dataset.pqok+'"]').value.trim();if(!t){S.err="A question cannot be empty.";render();return}
    await run(sb.from("learner_questions").update({prompt:t,status:"approved",approved_by:ME.id,approved_at:stamp()}).eq("id",b.dataset.pqok));await loadSupport(l);rr()}));
  document.querySelectorAll("[data-pqno]").forEach(b=>b.onclick=()=>guard(async()=>{
    await run(sb.from("learner_questions").update({status:"rejected"}).eq("id",b.dataset.pqno));await loadSupport(l);rr()}));
  document.querySelectorAll("[data-pqre]").forEach(b=>b.onclick=()=>guard(async()=>{
    await run(sb.from("learner_questions").update({status:"retired"}).eq("id",b.dataset.pqre));await loadSupport(l);rr()}));
}
// Individual questions shown in the assessment, after the common core questions.
function xqPanel(l,A,s){
  if(!AI_OK||!l.sup)return "";
  const list=(l.aiq||[]).filter(q=>q.status==="approved"&&q.area_index===A&&(!MONTH_OK||!q.month||q.month===monthFirst()));
  if(!list.length)return "";
  const fn=esc(l.name.split(" ")[0]),can=canEdit(l),st=(s.xq=s.xq||{});
  const saved=q=>(l.aiqr||[]).filter(r=>r.question_id===q.id&&r.term_id===CURID).pop();
  const open=list.filter(q=>!saved(q));
  return `<div class="panel" id="xqpanel"><h2>Questions chosen for ${fn}</h2>
  <p class="muted" style="margin-top:0">Chosen for ${fn}’s strengths, gaps and support needs, and approved by a teacher. They add to the common questions above and are not part of the area score.</p>
  ${list.map(q=>{const sv=saved(q),cur=st[q.id]||{};return `<div class="goal"><p style="margin:0">${isBlind(l)?"":esc(q.shown||"")} <b>${esc(q.prompt)}</b></p>
   <p class="muted" style="margin:4px 0">${q.look_for?"Look for: "+esc(q.look_for):""}${q.adapted_for?` · Adapted: ${esc(NEEDLBL[q.adapted_for]||q.adapted_for)}`:""}</p>
   ${sv?`<p class="muted" style="margin:0">Saved: ${esc(sv.score)}${sv.comment?" · "+esc(sv.comment):""}</p>`
    :(can?`<div class="row2"><label class="muted">Score<br><select data-xq="${q.id}"><option value="">Choose a score</option>${GR.map(x=>`<option value="${x}" ${String(cur.v)===String(x)?"selected":""}>${num(x)?x+" · "+G[x]:x+" · "+GL[x]}</option>`).join("")}</select></label>
     <label class="muted" style="flex:1;min-width:200px">Comment (optional)<br><input type="text" data-xqc="${q.id}" style="width:100%" value="${esc(cur.c||"")}"></label></div>`:'<p class="muted" style="margin:0">Only the class teacher or director can score this.</p>')}</div>`}).join("")}
  ${can&&open.length?`<button class="primary" id="xqsave" style="margin-top:0">Save questions for ${fn}</button>`:""}</div>`;
}
function bindXq(l,A,s){
  const st=(s.xq=s.xq||{});
  document.querySelectorAll("[data-xq]").forEach(e=>e.onchange=()=>{(st[e.dataset.xq]=st[e.dataset.xq]||{}).v=e.value});
  document.querySelectorAll("[data-xqc]").forEach(e=>e.oninput=()=>{(st[e.dataset.xqc]=st[e.dataset.xqc]||{}).c=e.value});
  const b=$("xqsave");if(b)b.onclick=async()=>{
    const rows=Object.entries(st).filter(([id,x])=>x.v!==undefined&&x.v!==""&&(l.aiq||[]).some(q=>q.id===id&&q.area_index===A)).map(([id,x])=>({question_id:id,learner_id:l.id,term_id:CURID||null,score:String(gv(x.v)),support_code:"R0",comment:(x.c||"").trim()||null,rater_id:ME.id}));
    if(!rows.length){s.msg="Choose a score for at least one of the questions chosen for "+l.name.split(" ")[0]+".";rr();return}
    if(S.saving)return;S.saving=true;
    try{await run(sb.from("learner_question_records").insert(rows));rows.forEach(r=>delete st[r.question_id]);s.msg="";await loadSupport(l);rr()}catch(e){fail(e)}finally{S.saving=false}};
}
function aiWaitPanel(){
  const w=L.filter(l=>l.pend>0);
  return `<div class="panel"><h2>AI suggestions waiting for approval</h2><p class="muted">Goals and questions the AI suggested that a teacher has not yet approved or rejected.</p>${w.length?`<div class="scroll"><table><thead><tr><th>Learner</th><th>Class</th><th>Waiting</th><th></th></tr></thead><tbody>${w.map(l=>`<tr><td>${esc(l.name)}</td><td>${l.cls}</td><td>${l.pend}</td><td><button class="ghost" data-open="${l.id}">Review</button></td></tr>`).join("")}</tbody></table></div>`:'<p class="muted">Nothing is waiting.</p>'}</div>`;
}

/* ---------- learners list ---------- */
function listView(){
  return `<div class="tools"><input type="text" id="q" placeholder="Search learners" aria-label="Search learners" value="${esc(S.q)}">
  ${["All"].concat(visCls()).map(c=>`<button class="chip" data-c="${c}" aria-pressed="${S.lcls===c}">${c==="All"?"All classes":c}</button>`).join("")}
  ${SUP_OK?`<button class="chip" id="lsp" aria-pressed="${S.lsp}">With a support plan</button>`:""}
  ${TIER_OK?["A","B","C"].map(t=>`<button class="chip" data-tier="${t}" aria-pressed="${S.ltier===t}">${TIERMARK[t]} Tier ${t}</button>`).join(""):""}
  <span class="muted" id="count"></span></div>${monthlyPanel()}<div class="grid" id="grid"></div>`;
}
function fillGrid(){
  const q=S.q.toLowerCase(),rows=L.filter(l=>(S.lcls==="All"||l.cls===S.lcls)&&(!S.lsp||l.hasPlan)&&(!S.ltier||(l.tier&&l.tier.confirmed===S.ltier))&&l.name.toLowerCase().includes(q));
  $("count").textContent=`${rows.length} learner${rows.length===1?"":"s"}`;
  $("grid").innerHTML=rows.length?rows.map(l=>`<button class="card" data-i="${l.id}">${av(l,64)}<div><b>${esc(l.name)}</b><span>${l.cls}${l.age!==null?" · age "+l.age:""}</span><div style="margin-top:4px">${tierTag(l)}${l.hasPlan?'<span class="tag ok">&#9829; Support plan</span> ':""}${l.pend>0&&canEdit(l)?'<span class="tag warn">AI suggestions to review</span> ':""}${has(l)?`${cell(avg(last(l)))} ${arrow(l)} ${support(l)?'<span class="tag warn">Check in</span>':''}`:'<span class="tag">No scores yet</span>'}</div></div></button>`).join(""):`<p class="muted">${L.length?"No learners match. Clear the search or choose All classes.":"No learners have been added yet."}</p>`;
  $("grid").querySelectorAll(".card").forEach(b=>b.onclick=()=>{S.sel=b.dataset.i;S.view="profile";S.err="";render()});
}

/* ---------- learner profile ---------- */
// Kenyan numbers: 0712 345 678, +254 712 345 678 and 254712345678 all become 254712345678 for WhatsApp.
function waNumber(phone){
  let d=String(phone||"").replace(/[^\d+]/g,"").replace(/^\+/,"");
  if(/^0\d{9}$/.test(d))d="254"+d.slice(1);
  return /^\d{9,15}$/.test(d)?d:"";
}
// Turns the AI insights into a WhatsApp message for the guardian. WhatsApp opens with the message
// filled in, and the staff member checks it and presses send there.
function parentText(l,c){
  const p=c.parent||{},first=(l.guardian||"").split(" ")[0],fn=l.name.split(" ")[0];
  const bullets=a=>(a||[]).map(x=>"• "+x).join("\n");
  const part=(title,a)=>a&&a.length?`*${title}*\n${bullets(a)}\n\n`:"";
  return `Hello${first?" "+first:""},\n\nHere is a short update on how ${fn} is doing at ${SCH.name}.\n\n${p.summary||""}\n\n`
    +part("What is going well",p.strengths)
    +(p.support?`*How we are helping*\n${p.support}\n\n`:"")
    +part("Things you can try at home",p.ideas)
    +`Please talk to me if you have any questions.\n\nWarm regards,\n${ME.name}\n${SCH.name}`;
}
function aiList(a){return Array.isArray(a)&&a.length?`<ul style="margin:4px 0 10px">${a.map(x=>`<li>${esc(typeof x==="string"?x:(x.area?x.area+": ":"")+(x.activity||""))}</li>`).join("")}</ul>`:""}
function aiSugg(a){
  return Array.isArray(a)&&a.length?`<ul style="margin:4px 0 10px">${a.map((x,i)=>`<li>${esc(typeof x==="string"?x:(x.area?x.area+": ":"")+(x.activity||""))} <button class="ghost" data-sugact="${i}" style="padding:1px 8px;font-size:.75rem">Add as action</button></li>`).join("")}</ul>`:"";
}
function actPanel(l){
  const fn=l.name.split(" ")[0],today=todayStr(),open=(l.actions||[]).filter(a=>a.status==="open"),done=(l.actions||[]).filter(a=>a.status==="done").slice(-5).reverse();
  const af=S.af&&S.af.id===l.id?S.af:{text:"",area:""};
  return `<div class="panel" id="actpanel"><h2>Follow-up actions</h2>
  <p class="muted">What will be done for ${esc(fn)}, who will do it, and by when. Add one from an AI suggestion above, or write your own.</p>
  ${open.length?`<div class="scroll"><table><thead><tr><th>Action</th><th>Area</th><th>Owner</th><th>Due</th><th></th></tr></thead><tbody>${open.map(a=>`<tr><td>${esc(a.action)}${SUP_OK?goalTag(l,a.goal):""}</td><td>${a.area!==null?AREAS[a.area].n:"Any"}</td><td>${esc(a.owner)}</td><td>${a.due<today?'<span class="tag warn">Overdue</span> ':""}${esc(a.dueFmt)}</td><td>${a.owner_id===ME.id||ME.role==="head"?`<button class="ghost" data-done="${a.id}" style="padding:2px 10px;font-size:.8rem">Mark done</button>`:""}</td></tr>`).join("")}</tbody></table></div>`:'<p class="muted">No open actions.</p>'}
  <div class="row2" style="margin-top:10px">
   <label class="muted" style="flex:2;min-width:220px">New action<br><input type="text" id="actt" style="width:100%" value="${esc(af.text)}" placeholder="For example: count to 10 with bottle tops at home"></label>
   <label class="muted">Area<br><select id="acta"><option value="">Any area</option>${AR(l.cls).map(a=>`<option value="${a.k}" ${String(af.area)===String(a.k)?"selected":""}>${a.n}</option>`).join("")}</select></label>
   <label class="muted">Owner<br><select id="acto">${Object.entries(STAFF).map(([id,n])=>`<option value="${id}" ${id===ME.id?"selected":""}>${esc(n)}</option>`).join("")}</select></label>
   <label class="muted">Due<br><input type="date" id="actd" value="${addDays(7)}"></label>
   ${SUP_OK&&(l.goals||[]).some(g=>g.status==="active")?`<label class="muted">For goal<br><select id="actg"><option value="">No goal</option>${l.goals.filter(g=>g.status==="active").map(g=>`<option value="${g.id}">${esc(g.goal)}</option>`).join("")}</select></label>`:""}</div>
  <button class="primary" id="actadd" style="margin-top:8px">Add action</button>
  ${done.length?`<p class="muted" style="margin:12px 0 4px"><b>Recently done</b></p>${done.map(a=>`<div class="nt"><span class="muted">${esc(a.action)} · ${esc(a.owner)} · done ${esc(a.doneFmt)}</span></div>`).join("")}`:""}</div>`;
}
function aiPanel(l){
  const busy=S.aiBusy===l.id,a=l.ai,c=a&&a.content||{};
  const wan=waNumber(l.phone),sent=(l.msgs||[]).find(m=>m.ch==="whatsapp"),hasParent=!!(c.parent&&c.parent.summary);
  return `<div class="panel"><h2>AI insights</h2>
  <p class="muted">Press the button to ask Gemini for a short read on this child’s trends. It sends only the first name, class, age, attendance, scores and teacher comments. Please keep surnames and phone numbers out of comments. These are ideas for the teacher to check, not a diagnosis.</p>
  <button class="ghost" id="genai" ${busy||!has(l)?"disabled":""}>${busy?"Generating…":a?"Generate again":"Generate insights"}</button>${has(l)?"":' <span class="muted">Needs at least one completed term.</span>'}
  ${a?`<div style="margin-top:12px"><p class="muted" style="margin:0 0 6px">Generated ${esc(a.at)} · ${esc(a.model)}${a.by?` · read by ${esc(a.by)}`:""}</p>
   <p style="margin:0 0 8px">${esc(c.summary||"")}</p>
   ${c.strengths&&c.strengths.length?`<b>Strengths</b>${aiList(c.strengths)}`:""}
   ${c.watch&&c.watch.length?`<b>Things to watch</b>${aiList(c.watch)}`:""}
   ${c.suggestions&&c.suggestions.length?`<b>Suggestions</b>${aiSugg(c.suggestions)}`:""}
   <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:6px">
    ${a.by?"":`<button class="ghost" id="airead">Mark as read</button>`}
    <button class="primary" id="aiwa" style="margin-top:0" ${wan&&hasParent?"":"disabled"}>Send to parent via WhatsApp</button></div>
   <p class="muted" style="margin:6px 0 0">${!hasParent?"There is no parent version of this insight yet. Press Generate again to prepare one.":wan?`Opens WhatsApp with a gentler version for ${esc(l.guardian||"the guardian")} (${esc(l.phone)}). Check it, then press send in WhatsApp.`:"There is no usable phone number for this guardian, so it cannot be sent by WhatsApp."}</p>
   ${sent?`<p class="muted" style="margin:6px 0 0">Last sent to the parent via WhatsApp on ${esc(sent.at)}${sent.by?" by "+esc(sent.by):""}.</p>`:""}</div>`:""}</div>`;
}
function recPanel(l){
  if(!l.log.length)return "";
  const me=myRole(),groups={};
  l.log.forEach(r=>{const k=r.t+"|"+(r.ex||"")+"|"+(r.xi||r.cid);(groups[k]=groups[k]||{rows:[],t:r.t,cid:r.cid,a:r.a,ex:r.ex}).rows.push(r)});
  let h=`<div class="panel"><h2>Assessment records</h2><p class="muted">Every score is saved as its own record and records are never changed. A correction is added as a new record that points to the one it replaces. You can only correct your own scores, and only this term’s.</p>`;
  if(S.rev){const r=l.log.find(x=>x.id===S.rev);
    h+=`<div class="note tip"><b>Correct your score for ${esc(r.c)}</b> (currently ${r.score})<div class="pick" id="rg" style="margin:8px 0">${GR.map(x=>`<button class="${num(x)?"":"sm"}" data-v="${x}" aria-pressed="${S.rg===x}">${x}</button>`).join("")}</div>
    <input type="text" id="rrs" size="34" placeholder="Reason for the correction" aria-label="Reason for the correction" value="${esc(S.rr)}"> <button class="ghost" id="rsave">Save correction</button> <button class="ghost" id="rcancel">Cancel</button> <span class="muted" id="rmsg"></span></div>`}
  h+=`<div class="scroll"><table style="min-width:780px"><thead><tr><th>Record</th><th>Area</th><th>Competency</th><th>Teacher</th><th>Director</th><th>Gap</th><th>Support</th><th>Comment</th><th></th></tr></thead><tbody>`;
  Object.values(groups).reverse().slice(0,40).forEach(g=>{
    const t=g.rows.find(r=>r.role==="teacher"&&live(l,r)),d=g.rows.find(r=>r.role==="director"&&live(l,r)),mine=g.rows.find(r=>r.role===me&&live(l,r));
    const any=mine||t||d||g.rows[0],gap=t&&d&&num(t.score)&&num(d.score)?Math.abs(t.score-d.score):"";
    const old=g.rows.length-[t,d].filter(Boolean).length;
    h+=`<tr><td><b>${esc(any.pid)}</b><br><span class="muted">${esc(g.t)} · ${esc(any.ts)}</span>${g.ex?`<br><span class="tag${exKind(g.ex)==="end"?" ok":""}">${esc(exTitle(g.ex))}</span>`:""}</td><td>${AREAS[g.a]?AREAS[g.a].n:""}</td><td>${esc(any.c)}${any.st?`<br><span class="muted">${esc(any.st)}</span>`:""}</td>
      <td>${t?t.score:""}</td><td>${d?d.score:""}</td><td>${gap}</td><td title="${esc(SUP[any.sc]||"")}">${any.sc}</td>
      <td>${esc(any.cm)}${old?`<br><span class="muted">${old} earlier version${old===1?"":"s"} kept</span>`:""}</td>
      <td>${g.t===CUR&&mine?`<button class="ghost" data-rev="${mine.id}" style="padding:2px 10px;font-size:.8rem">Correct mine</button>`:""}</td></tr>`});
  return h+`</tbody></table></div><p class="muted">Showing the latest 40 questions.</p></div>`;
}
function termPanel(l){
  const saved=l.cur.filter(v=>v!==null).length;
  const dir=[0,1,2,3,4].map(a=>l.log.filter(r=>r.t===CUR&&r.a===a&&r.role==="director"&&live(l,r)).length);
  if(!saved&&!dir.some(Boolean))return "";
  return `<div class="panel"><h2>${esc(CUR)} so far</h2>
  <p class="muted" style="margin-top:0">${saved===5?"All five areas are scored by the teacher, so this term is now included in the scores, chart and trends below.":"The scores, chart and trends below only change once the teacher has scored all five areas for the term. The director’s scores are kept as a check and do not change them."}</p>
  <div class="scroll"><table><thead><tr><th></th>${AR(l.cls).map(a=>`<th>${a.n}</th>`).join("")}</tr></thead><tbody>
  <tr><td><b>Teacher</b></td>${l.cur.map(v=>`<td>${v!==null?cell(v):'<span class="muted">not yet</span>'}</td>`).join("")}</tr>
  <tr><td><b>Director</b></td>${dir.map(n=>`<td>${n?`<span class="muted">${n} scored</span>`:'<span class="muted">not yet</span>'}</td>`).join("")}</tr></tbody></table></div></div>`;
}
function profileView(){
  const l=byId(S.sel);
  if(!l)return `<p class="muted">Learner not found.</p>`;
  if(!l.loaded)return `<button class="ghost" id="back" style="margin-bottom:12px">Back to learners</button><p class="muted">Loading…</p>`;
  const c=has(l)?last(l):null;
  return `<button class="ghost" id="back" style="margin-bottom:12px">Back to learners</button>
  <div class="panel top">
   <div style="text-align:center">${av(l,120)}</div>
   <div style="flex:1;min-width:240px"><h2 style="font-size:1.7rem">${esc(l.name)}</h2>
   <dl class="facts"><div><dt>Class</dt><dd>${l.cls}</dd></div><div><dt>Class teacher</dt><dd>${esc(TEACH[l.cls]||"")}</dd></div><div><dt>Age</dt><dd>${l.age!==null?l.age+" years":"—"}</dd></div><div><dt>Joined</dt><dd>${l.joined||"—"}</dd></div>
   <div><dt>Attendance</dt><dd>${l.att!==null?l.att+"%":"Not recorded"}</dd></div><div><dt>Guardian</dt><dd>${esc(l.guardian||"—")}</dd></div><div><dt>Guardian phone</dt><dd>${esc(l.phone||"—")}</dd></div><div><dt>Average score</dt><dd>${c?f1(avg(c))+" out of 5":"—"}</dd></div></dl>
   ${isAdmin()?(S.gedit===l.id?`<div class="note" style="margin:8px 0;display:flex;gap:8px;flex-wrap:wrap;align-items:flex-end">
     <label class="muted">Guardian name<br><input id="g_name" maxlength="80" value="${esc(l.guardian)}" placeholder="For example: Mama Amani"></label>
     <label class="muted">Guardian phone<br><input id="g_phone" maxlength="20" inputmode="tel" value="${esc(l.phone)}" placeholder="0712 345 678"></label>
     <button class="primary" id="g_save">Save</button><button class="ghost" id="g_cancel">Cancel</button>
     ${PAR_OK?`<span class="muted" style="flex-basis:100%;font-size:.85rem">If you change the phone number, the old phone loses the parent app for ${esc(l.name.split(" ")[0])} at once. Then send a new invite link.</span>`:""}</div>`
    :`<button class="ghost" id="gedit" style="margin:8px 8px 0 0;padding:4px 12px;font-size:.85rem">${l.gid?"Edit guardian":"Add guardian"}</button>`):""}
   ${ME.role==="head"?(S.leave===l.id?`<p class="note watch" style="margin:8px 0">Mark ${esc(l.name)} as having left Matan? They disappear from the lists. Their records are kept. <button class="ghost" id="leaveyes" style="padding:2px 10px;font-size:.8rem">Yes, mark as left</button> <button class="ghost" id="leaveno" style="padding:2px 10px;font-size:.8rem">Cancel</button></p>`:`<button class="ghost" id="dpexp" style="margin:8px 8px 0 0;padding:4px 12px;font-size:.85rem" ${DP.busy===l.id?"disabled":""}>${DP.busy===l.id?"Preparing…":"Download everything about "+esc(l.name.split(" ")[0])}</button><button class="ghost" id="leavebtn" style="margin:8px 8px 0 0;padding:4px 12px;font-size:.85rem">Mark as left school</button>`):""}${S.pmsg&&S.pmsg.id===l.id?`<div class="note ${S.pmsg.bad?"watch":"good"}" role="status" style="margin:8px 0 0">${esc(S.pmsg.t)}</div>`:""}
   ${(()=>{const e=qExam(l.cls),st=profExamState(l,e),nm=e?esc(KIND[e.kind]+": "+e.title):CUR+" assessment (whole question bank)";
     if(st==="done")return `<span class="tag ok" style="margin-top:8px;display:inline-block;padding:8px 12px">✓ ${nm}: assessed</span> <span class="muted" style="font-size:.85rem">To change a mark, use “Correct mine” in the records below.</span>`;
     if(st==="loading")return `<span class="muted" style="margin-top:8px;display:inline-block">Checking ${nm}…</span>`;
     return `<button class="primary" id="go" style="margin-top:8px">${st==="some"?"Continue":"Start"} ${nm}</button>`})()}
   ${CHK_OK&&canEdit(l)?`<button class="ghost" id="gochk" style="margin-top:8px">Small check</button>`:""} ${has(l)?`<button class="ghost" id="gorep" style="margin-top:8px">Report card</button>`:""}</div></div>
  ${termPanel(l)}
  ${c?`<div class="panel"><h2>Latest scores</h2><p class="muted">${l.labels[l.labels.length-1]}</p>
  <div class="towers">${AR(l.cls).map(a=>`<div class="tower">${[1,2,3,4,5].map(i=>`<div class="blk" style="${i<=c[a.k]?`background:var(${a.c})`:''}"></div>`).join("")}<small>${a.n}</small><b>${c[a.k]}</b></div>`).join("")}</div>
  ${(()=>{const k=kicd(avg(c));return k?`<p style="margin:12px 0 0"><b>Overall: ${k.t} (${k.c})</b> <span class="muted">${AR(l.cls).map(a=>{const x=kicd(c[a.k]);return a.n+" "+x.c}).join(" · ")}</span></p>`:""})()}</div>
  <div class="panel"><h2>Progress over time</h2>${chart(l)}
  <div class="scroll" style="margin-top:12px"><table><thead><tr><th>Term</th>${AR(l.cls).map(a=>`<th>${a.n}</th>`).join("")}<th>Avg</th></tr></thead><tbody>${l.scores.map((s,i)=>`<tr><td>${l.labels[i]}</td>${s.map(v=>`<td>${cell(v)}</td>`).join("")}<td>${f1(avg(s))}</td></tr>`).join("")}${l.cur.some(v=>v!==null)&&!l.labels.includes(CUR)?`<tr style="opacity:.75"><td>${esc(CUR)} (in progress)</td>${l.cur.map(v=>`<td>${v!==null?cell(v):"—"}</td>`).join("")}<td>—</td></tr>`:""}</tbody></table></div></div>`:`<div class="panel"><p class="muted" style="margin:0">No completed term yet, so there are no scores or chart to show.</p></div>`}
  <div class="panel"><h2>Trends and suggestions</h2>${insights(l).map(o=>`<div class="note ${o.t}">${o.x}</div>`).join("")}
   <p class="muted">These suggestions come from simple rules for now. An AI model will write more personal ones once it is connected.</p></div>
  ${needsPrompt(l)}
  ${checksPanel(l)}
  ${aiPanel(l)}
  ${tierPanel(l)}
  ${supportPanel(l)}
  ${planPanel(l)}
  ${goalsPanel(l)}
  ${actPanel(l)}
  ${recPanel(l)}
  <div class="panel"><h2>Teacher notes</h2>${l.notes.length?l.notes.map(n=>`<div class="nt"><span class="muted">${n.d}${n.by?" · "+esc(n.by):""}</span><br>${esc(n.x)}</div>`).join(""):'<p class="muted">No notes yet. Add the first one below.</p>'}
  <p><textarea id="nt" rows="2" cols="44" placeholder="What did you notice today?" aria-label="New note"></textarea></p><button class="ghost" id="addnote">Add note</button></div>`;
}
function bindProfile(){
  const l=byId(S.sel);if(!l)return;
  $("back").onclick=()=>{S.view="list";S.rev=null;render()};
  bindSupport(l);bindPlan(l);bindTier(l);
  if(!l.loaded)return;
  const go=$("go");if(go)go.onclick=()=>{const e=qExam(l.cls);begin(l.id,e?e.id:null)};
  {const e=qExam(l.cls);if(e&&e.kind!=="end"&&!EX.items[e.id]&&!GAVE["exi"+e.id]&&!S["pxi"+e.id]){S["pxi"+e.id]=1;
    loadExamItems(e.id).then(()=>{if(S.view==="profile")rr()}).catch(()=>{GAVE["exi"+e.id]=1;if(S.view==="profile")rr()}).finally(()=>{delete S["pxi"+e.id]})}}
  [["gochk",()=>beginCheck(l.id)],["gochk2",()=>beginCheck(l.id)],["gorep",()=>{S.rcls=l.cls;S.rsel=l.id;S.rterm=null;S.view="rep";render()}]].forEach(([id,f])=>{const e=$(id);if(e)e.onclick=f});
  const lb=$("leavebtn");if(lb)lb.onclick=()=>{S.leave=l.id;rr()};
  const ge=$("gedit");if(ge)ge.onclick=()=>{S.gedit=l.id;S.pmsg=null;rr()};
  const gc=$("g_cancel");if(gc)gc.onclick=()=>{S.gedit=null;rr()};
  const gs=$("g_save");if(gs)gs.onclick=async()=>{
    const name=$("g_name").value.trim(),phone=$("g_phone").value.trim(),say=(t,bad)=>{S.pmsg={id:l.id,t,bad};rr()};
    if(!name)return say("Type the guardian's name.",true);
    if(phone&&!waNumber(phone))return say("That phone number does not look right. Type it like 0712 345 678.",true);
    gs.disabled=true;
    try{const moved=waNumber(phone)!==waNumber(l.phone);
      if(l.gid)await run(sb.from("guardians").update({name,phone:phone||null}).eq("id",l.gid));
      else{const r=await run(sb.from("guardians").insert({learner_id:l.id,name,phone:phone||null}).select("id"));l.gid=r&&r[0]&&r[0].id}
      let cut=0;
      if(moved&&PAR_OK&&l.gid){const r=await run(sb.from("parent_links").delete().eq("learner_id",l.id).eq("guardian_id",l.gid).select("user_id"));cut=(r||[]).length}
      l.guardian=name;l.phone=phone;S.gedit=null;
      say(`Saved.${cut?" The old phone no longer has the parent app for "+l.name.split(" ")[0]+": send a new invite link (Parents > Invite parents).":""}`,false)}
    catch(e){gs.disabled=false;fail(e)}};
  const dx=$("dpexp");if(dx)dx.onclick=()=>exportLearner(l.id).then(()=>{S.pmsg={id:l.id,t:DP.err||DP.msg,bad:!!DP.err};DP.err="";DP.msg="";rr()});
  const ln=$("leaveno");if(ln)ln.onclick=()=>{S.leave=null;rr()};
  const ly=$("leaveyes");if(ly)ly.onclick=async()=>{
    try{await run(sb.from("learners").update({active:false,...(PRIV_OK?{left_on:todayStr()}:{})}).eq("id",l.id));DP.loaded=false;S.leave=null;S.view="list";await loadAll();render()}catch(e){fail(e)}};
  const gi=$("genai");if(gi)gi.onclick=async()=>{
    if(S.saving)return;S.saving=true;S.aiBusy=l.id;S.err="";rr();
    try{
      const {data}=await sb.auth.getSession();
      const r=await fetch(CFG.API_URL+"/api/learners/"+l.id+"/insights",{method:"POST",headers:{Authorization:"Bearer "+data.session.access_token}});
      const j=await r.json().catch(()=>({}));
      if(!r.ok)throw new Error(j.error||"The insights service did not answer. Check that api/learners/[id]/insights.js is deployed on Vercel.");
      await loadInsight(l);
    }catch(e){S.err=e.name==="TypeError"?"Could not reach the insights service. Check your internet connection, and that API_URL in config.js is an empty string.":e.message}
    finally{S.saving=false;S.aiBusy=null;rr()}};
  const wa=$("aiwa");if(wa)wa.onclick=async()=>{
    const to=waNumber(l.phone);if(!to||!l.ai||!(l.ai.content&&l.ai.content.parent))return;
    const text=parentText(l,l.ai.content||{});
    window.open("https://wa.me/"+to+"?text="+encodeURIComponent(text),"_blank","noopener");
    try{
      const tid=Object.keys(TERMID).find(k=>TERMID[k]===l.labels[l.labels.length-1]);
      await run(sb.from("parent_messages").insert({learner_id:l.id,term_id:tid?+tid:null,staff_id:ME.id,channel:"whatsapp",language:"en",body:text}));
      await loadRecords(l);rr();
    }catch(e){fail(e)}};
  document.querySelectorAll("[data-sugact]").forEach(b=>b.onclick=()=>{
    const x=((l.ai&&l.ai.content&&l.ai.content.suggestions)||[])[+b.dataset.sugact];if(!x)return;
    const txt=typeof x==="string"?x:x.activity||"",ar0=typeof x==="string"?"":x.area||"";
    const ai=AR(l.cls).findIndex(a=>a.full===ar0||a.n===ar0||(ar0&&ar0.startsWith(a.n)));
    S.af={id:l.id,text:txt,area:ai>=0?String(ai):""};rr();
    const el=$("actpanel");if(el)el.scrollIntoView({block:"start"})});
  const aa=$("actadd");if(aa)aa.onclick=async()=>{
    const text=$("actt").value.trim(),due=$("actd").value,owner=$("acto").value,area=$("acta").value,gsel=$("actg"),gid=gsel?gsel.value:"";
    if(!text||!due){S.err="Write the action and choose a due date.";render();return}
    if(S.saving)return;S.saving=true;
    try{await run(sb.from("follow_up_actions").insert({learner_id:l.id,area_id:area===""?null:AID(l.cls,+area),action:text,owner_id:owner,due_date:due,created_by:ME.id,...(gid?{goal_id:gid}:{})}));
      S.af=null;S.err="";await loadRecords(l);rr()}catch(e){fail(e)}finally{S.saving=false}};
  document.querySelectorAll("[data-done]").forEach(b=>b.onclick=async()=>{
    try{await run(sb.from("follow_up_actions").update({status:"done",completed_at:new Date().toISOString(),completed_by:ME.id}).eq("id",b.dataset.done));await loadRecords(l);rr()}catch(e){fail(e)}});
  const ar=$("airead");if(ar)ar.onclick=async()=>{
    try{await run(sb.from("ai_insights").update({reviewed_by:ME.id}).eq("id",l.ai.id));await loadInsight(l);rr()}catch(e){fail(e)}};
  $("addnote").onclick=async()=>{const t=$("nt").value.trim();if(!t)return;
    try{await run(sb.from("teacher_notes").insert({learner_id:l.id,staff_id:ME.id,body:t}));l.notes.push({d:fmtDate(new Date()),x:t,by:ME.name});rr()}catch(e){fail(e)}};
  document.querySelectorAll("[data-rev]").forEach(b=>b.onclick=()=>{S.rev=b.dataset.rev;S.rg=undefined;S.rr="";rr()});
  document.querySelectorAll("#rg button").forEach(b=>b.onclick=()=>{S.rg=gv(b.dataset.v);rr()});
  const ri=$("rrs");if(ri)ri.oninput=()=>{S.rr=ri.value};
  const rc=$("rcancel");if(rc)rc.onclick=()=>{S.rev=null;rr()};
  const rs=$("rsave");if(rs)rs.onclick=async()=>{
    if(S.rg===undefined||!S.rr.trim()){$("rmsg").textContent="Choose the new score and give a reason.";return}
    if(S.saving)return;S.saving=true;
    try{
      const r=l.log.find(x=>x.id===S.rev);
      await run(sb.from("assessment_records").insert({learner_id:l.id,term_id:r.tid,competency_id:r.cid,variant_id:r.vid,rater_id:ME.id,rater_role:r.role,
        score:String(S.rg),support_code:r.sc,comment:S.rr.trim(),revision_of:r.id,...(r.ex?{exam_id:r.ex,exam_item_id:r.xi||null}:{})}));
      S.rev=null;S.rg=undefined;S.rr="";
      await loadScores(l.id);await loadRecords(l);rr();
    }catch(e){fail(e)}finally{S.saving=false}};
}

/* ---------- assessment queue ---------- */
function queueView(){
  const c=pickCls(S.cls),chk=S.qmode==="check"&&CHK_OK,xs=qExams(c),e=chk?null:qExam(c),cnt=e&&e.kind!=="end";
  const miss=cnt&&(!EX.items[e.id]||!EXR[e.id]),gave=miss&&GAVE["qx"+e.id],wait=miss&&!gave;
  const card=l=>{if(!cnt)return `<span>${done(l)?"Assessed":prog(l)?`${prog(l)} of 5 areas`:"Not started"}</span><div class="bar"><i style="width:${prog(l)*20}%"></i></div>`;
    const as=exAreas(e),n=wait?0:as.filter(a=>exAreaDone(l,e,a)).length;
    return `<span>${gave?"Needs internet once to load this exam":wait?"…":n===as.length?"Assessed":n?`${n} of ${as.length} areas`:"Not started"}</span><div class="bar"><i style="width:${as.length?Math.round(100*n/as.length):0}%"></i></div>`};
  return `<p class="muted" style="margin-top:0">${CUR}. ${chk?"Small check: pick a learner and an area, score a few questions and get a short insight. Small checks never change the graph or trend."
    :e?`${esc(KIND[e.kind])} exam <b>${esc(e.title)}</b>: call a learner, then assess them one area at a time. ${e.kind==="end"?"End-of-term scores feed the graph, trend and report card.":"This exam does not change the report card: its results are on the exam’s page."}`
    :"End-of-term exam from the question bank: call a learner, then assess them one area at a time. Only end-of-term scores feed the graph, trend and report card."}</p>
  ${CHK_OK?`<div class="tools"><button class="chip" data-qm="exam" aria-pressed="${!chk}">Exam</button><button class="chip" data-qm="check" aria-pressed="${chk}">Small check</button></div>`:""}
  <div class="tools">${visCls().map(x=>`<button class="chip" data-c="${x}" aria-pressed="${c===x}">${x} · ${esc(TEACH[x]||"")}</button>`).join("")}</div>
  ${!chk&&EXAM_OK?`<div class="tools"><span class="muted">Exam</span>${xs.map(x=>`<button class="chip" data-qex="${x.id}" aria-pressed="${!!e&&e.id===x.id}">${esc(KIND[x.kind])}: ${esc(x.title)}${xs.filter(y=>y.title===x.title).length>1?` <span class="muted">(made ${esc(new Date(x.created_at||Date.now()).toLocaleDateString("en-GB",{day:"numeric",month:"short"}))}${EX.items[x.id]?", "+exItems(x).length+" questions":""})</span>`:""}</button>`).join("")}
    ${endExam(c)?"":`<button class="chip" data-qex="bank" aria-pressed="${!e}">Question bank (no exam)</button>`}</div>
    ${e?`<p style="margin:0 0 8px"><button class="ghost" id="q_marks">Children did it on paper? Type the marks in the mark sheet</button> <button class="ghost" id="q_results">See results</button></p>`:""}
    ${xs.length?"":`<p class="muted" style="margin:0 0 8px">No approved exam for ${esc(c)} this term yet, so the whole question bank is used. Make one on the Exams page.</p>`}`:""}
  <div class="grid">${L.filter(l=>l.cls===c).map(l=>`<button class="card" data-i="${l.id}">${av(l,56)}<div style="flex:1"><b>${esc(l.name)}</b>${card(l)}</div></button>`).join("")||'<p class="muted">No learners in this class yet.</p>'}</div>`;
}
/* ---------- assessing from an exam ---------- */
// An approved exam (Exams page) gives the questions. Tier C children see each question's adapted version when one is written.
// Scores are saved with exam_id and exam_item_id. Only End-of-term exams (and scores from the question bank) count for the
// report card; the area_scores view in migration 15 leaves the others out.
let EXR={};  // the scores saved for each exam, for the class list and the results table
const exKind=id=>{const e=EX.list.find(x=>x.id===id);return e?e.kind:""};
const exTitle=id=>{const e=EX.list.find(x=>x.id===id);return e?e.title:"Exam"};
const endExam=c=>EXAM_OK&&CURID?EX.list.find(e=>e.cls===c&&e.term_id===CURID&&e.kind==="end"&&e.status==="approved")||null:null;
const qExams=c=>EXAM_OK?EX.list.filter(e=>e.cls===c&&e.term_id===CURID&&e.status==="approved").sort((a,b)=>(b.kind==="end")-(a.kind==="end")):[];
// the exam the class list uses: S.qex[class] is an exam id or "bank"
function qExam(c){
  const xs=qExams(c),q=S.qex=S.qex||{};let v=q[c];
  if(v&&v!=="bank"&&!xs.some(e=>e.id===v))v=null;if(v==="bank"&&endExam(c))v=null;
  if(!v)v=xs.length?xs[0].id:"bank";q[c]=v;return v==="bank"?null:xs.find(e=>e.id===v);
}
const exItems=e=>(EX.items[e.id]||[]).filter(i=>i.competency_id&&String(i.prompt||"").trim());
// End-of-term exams cover all five areas (an area with no exam questions uses the question bank); other exams only their own areas
const exAreas=(e,its)=>!e||e.kind==="end"?[0,1,2,3,4]:[...new Set((its||exItems(e)).map(i=>i.area))].sort((a,b)=>a-b);
const exLive=(rows,r)=>!rows.some(x=>x.revision_of===r.id);
const exAreaDone=(l,e,a)=>{const rows=EXR[e.id]||[],its=EX.items[e.id]||[];
  return rows.some(r=>r.learner_id===l.id&&r.rater_role===myRole()&&exLive(rows,r)&&(its.find(i=>i.id===r.exam_item_id)||{}).area===a)};
async function loadExamResults(id){
  EXR[id]=await run(sb.from("assessment_records").select("id,learner_id,exam_item_id,competency_id,score,rater_role,rater_id,revision_of").eq("exam_id",id).range(0,4999));
}
// one exam question in the shape the assessment screen uses
function exQ(l,e,i){
  const c=ciById(i.curriculum_item_id),cm=COMP[i.competency_id]||{},ad=ADAPT_OK&&l.tier&&l.tier.confirmed==="C"&&String(i.adapted||"").trim()?i.adapted:"";
  return {id:i.competency_id,va:i.variant_id||null,vb:null,xi:i.id,s:esc(i.shown||"💬"),a:ad||i.prompt,b:undefined,l:(ad&&i.adapted_look_for)||i.look_for||"Use your own judgement.",
    t:ad||i.touch||"",st:c?c.strand||"":cm.st||"",sub:c?c.code+" "+c.name:"",c:c?c.code:(cm.code||""),ref:"",adv:!!ad,
    src:(ad?"Adapted for Tier C · ":"")+esc(KIND[e.kind]+": "+e.title)};
}
function profExamState(l,e){
  if(!e||e.kind==="end"){const a=[0,1,2,3,4];return a.every(k=>mineSaved(l,k))?"done":a.some(k=>mineSaved(l,k))?"some":"none"}
  if(!EX.items[e.id])return GAVE["exi"+e.id]?"none":"loading";
  const s0={ex:{id:e.id,kind:e.kind,title:e.title,its:exItems(e)}},ar=sAreas(s0),d=ar.filter(a=>sDone(l,s0,a)).length;
  return ar.length&&d===ar.length?"done":d?"some":"none";
}
const sQs=(l,s,A)=>{if(!s.ex)return QA(l.cls,A);const g=s.ex.its.filter(i=>i.area===A);
  return g.length?g.map(i=>exQ(l,s.ex,i)):s.ex.kind==="end"?QA(l.cls,A).map(q=>({...q,fb:true})):[]};
const sAreas=s=>exAreas(s.ex,s.ex&&s.ex.its);
const sDone=(l,s,A)=>!s.ex||s.ex.kind==="end"?mineSaved(l,A)
  :l.log.some(r=>r.ex===s.ex.id&&r.role===myRole()&&live(l,r)&&(r.xi?(s.ex.its.find(i=>i.id===r.xi)||{}).area===A:r.a===A));
async function begin(id,exId){
  const l=byId(id);let ex=null;
  try{
    if(!l.loaded)await loadRecords(l);if(SUP_OK&&!l.sup)await loadSupport(l);
    const e=exId&&EX.list.find(x=>x.id===exId);
    if(e){
      if(!EX.items[e.id])await loadExamItems(e.id);if(!CIDONE)await ensureCurr().catch(()=>{});
      const its=exItems(e);
      if(!its.length)throw new Error(`“${e.title}” has no questions ready. Open it on the Exams page.`);
      if(its.some(i=>!COMP[i.competency_id])){await loadQuestions();await loadRecords(l)}  // outcomes made for this exam since the page opened
      ex={id:e.id,kind:e.kind,title:e.title,its};
    }
  }catch(e){return fail(e)}
  const s0={ex},a=sAreas(s0).find(i=>!sDone(l,s0,i)),m=()=>[[],[],[],[],[]];
  if(a===undefined){S.sel=id;S.view="profile";S.err="";render();return}
  S.sess={id,ex,area:a,qi:0,ad:m(),g:m(),n:m(),sc:m(),v:m(),present:false,finished:false,msg:""};S.view="assess";S.err="";render();
}

/* ---------- live assessment ---------- */
function assessView(){
  const s=S.sess,l=byId(s.id),A=s.area,qs=sQs(l,s,A),fn=l.name.split(" ")[0],who=ME.role==="head"?"Director":"Teacher",ex=s.ex,mid=ex&&ex.kind!=="end",areas=sAreas(s);
  const nextL=L.find(x=>x.cls===l.cls&&x.id!==l.id&&!(mid?exAreas(ex,ex.its).every(a=>exAreaDone(x,{id:ex.id},a)):done(x)));
  const tabs=`<div class="tabs" role="tablist" aria-label="Learning areas">${AR(l.cls).filter(a=>areas.includes(a.k)).map(a=>`<button class="tab" role="tab" data-a="${a.k}" aria-selected="${a.k===A}" tabindex="${a.k===A?0:-1}">${sDone(l,s,a.k)?"✓ ":""}${a.n} (${sQs(l,s,a.k).length})</button>`).join("")}</div>`;
  const head=`<div class="who"><div style="display:flex;gap:12px;align-items:center">${av(l,56)}<div><h2>Now assessing: ${esc(l.name)}</h2><span class="muted">${l.cls} · ${esc(TEACH[l.cls]||"")} · ${CUR} · scoring as ${who}</span>${ex?`<br><span class="tag${mid?"":" ok"}">${esc(KIND[ex.kind])}: ${esc(ex.title)}</span>${mid?' <span class="muted">Does not change the report card.</span>':""}`:""}</div></div><button class="ghost" id="toq">Back to class list</button></div>`;
  const bankNote=ex?"":(()=>{const xs=qExams(l.cls);
    return `<div class="note ${xs.length?"watch":"tip"}" role="note"><b>No exam chosen:</b> this asks every approved question in the question bank (${qs.length} for ${esc(AR(l.cls)[A].n)}).${xs.length?` For a short exam, use one of ${esc(l.cls)}'s approved exams:<br>${xs.map(e=>`<button class="primary sm" data-useex="${e.id}" style="margin:6px 6px 0 0">${esc(KIND[e.kind])}: ${esc(e.title)}</button>`).join("")}`:` To give a short exam instead, make one on the Exams page and have it approved.`}</div>`})();
  qs.forEach((q,i)=>{if(q.adv&&s.ad[A][i]===undefined)s.ad[A][i]=true});  // an adapted question counts as an adapted task
  const fbNote=ex&&qs.length&&qs[0].fb?`<div class="note tip" role="note">“${esc(ex.title)}” has no questions for ${esc(AR(l.cls)[A].full)}, so the approved questions from the question bank are used for this area.</div>`:"";
  const tcNote=ex&&ADAPT_OK&&l.tier&&l.tier.confirmed==="C"?(()=>{const g=ex.its.filter(i=>i.area===A),n=g.filter(i=>String(i.adapted||"").trim()).length;
    return g.length?`<div class="note ${n===g.length?"good":"tip"}" role="note"><b>${esc(fn)} is in Tier C.</b> ${n?`${n} of ${g.length} question${g.length===1?" has":"s have"} an adapted version, shown here instead of the normal question.`:"No question in this area has an adapted version yet, so the normal questions show."} Adapt further if needed and choose a support level.</div>`:""})():"";
  if(s.finished)return `<div class="panel"><div class="who"><div style="display:flex;gap:12px;align-items:center">${av(l,56)}<h2>${esc(l.name)} is done</h2></div></div>
   <p>${mid?`All ${areas.length} area${areas.length===1?"":"s"} of “${esc(ex.title)}” ${areas.length===1?"is":"are"} saved for ${esc(fn)}.`:`All five areas are saved for ${esc(fn)} for ${CUR}.`}</p>
   <button class="primary" id="toprof">Open profile</button> ${ex?`<button class="ghost" id="tores">See results for “${esc(ex.title)}”</button>`:""} ${nextL?`<button class="ghost" id="nextl">Call next: ${esc(nextL.name)}</button>`:""} <button class="ghost" id="toq">Back to class list</button></div>`;
  if(!qs.length)return head+tabs+accBanner(l)+fbNote+indivBanner(l,A)+(isSpecial(l)?xqPanel(l,A,s):"")+`<div class="panel"><p class="muted" style="margin:0">There are no approved questions for ${AR(l.cls)[A].full} in ${l.cls} yet${ex?`, and “${esc(ex.title)}” has none for this area`:""}. Add some in the Question bank${ex?" or the exam":""}, or pick another area.</p></div>`+(isSpecial(l)?"":xqPanel(l,A,s));
  const q=qs[s.qi],g=s.g[A],au=((s.au=s.au||{})[A]=s.au[A]||{}),v=s.v[A][s.qi]||"A",txt=askText(l,q,v),saved=sDone(l,s,A),n=qs.length;
  if(!saved)preNA(l,qs,g,au);
  if(s.present)return `<div class="stage present"><div class="big">${q.s}</div>${q.st?"":`<p class="ask">${esc(txt)}</p>${sightWarn(l,txt)}`}</div><button class="ghost" id="exitp">Back to grading</button>`;
  const idx=qs.map((_,i)=>i),graded=idx.filter(i=>g[i]!==undefined),missing=idx.filter(i=>g[i]===undefined),tn=graded.map(i=>g[i]).filter(num);
  const score=tn.length?Math.round(avg(tn)):null,sts={};
  qs.forEach((x,i)=>{if(x.st&&num(g[i]))(sts[x.st]=sts[x.st]||[]).push(g[i])});
  const tot=areas.reduce((t,k)=>t+sQs(l,s,k).length,0),left=missing.length;
  const plan=`<div class="qplan" role="status"><p style="margin:0"><b>${tot} question${tot===1?"":"s"} to assess</b> for ${esc(fn)}: ${AR(l.cls).filter(a=>areas.includes(a.k)).map(a=>`${sDone(l,s,a.k)?"✓ ":""}${esc(a.n)} ${sQs(l,s,a.k).length}`).join(" · ")}</p>
   <p class="qnow"><b>${esc(AR(l.cls)[A].n)}: question ${s.qi+1} of ${n}</b> <span class="muted">· ${graded.length} scored · ${left} left${left?"":" · press “Done assessing” below"}</span></p>
   <div class="qdots" aria-label="Questions in ${esc(AR(l.cls)[A].n)}">${idx.map(i=>`<button class="qdot${g[i]!==undefined?" on":""}" data-qdot="${i}" aria-current="${i===s.qi}" aria-label="Question ${i+1}${g[i]!==undefined?", scored "+g[i]:", not scored"}">${i+1}</button>`).join("")}</div></div>`;
  return head+tabs+bankNote+plan+accBanner(l)+fbNote+tcNote+indivBanner(l,A)+(isSpecial(l)?xqPanel(l,A,s):"")+`
  <div class="stage">${isSpecial(l)?`<p class="muted" style="margin:0 0 8px"><b>Common questions</b> (adapt them for ${esc(fn)} as needed)</p>`:""}<p class="muted" style="margin:0 0 8px">${AR(l.cls)[A].full} · Question ${s.qi+1} of ${n} · ${q.src}</p>
   ${q.st?`<p class="muted" style="margin:0 0 8px"><b>${esc(q.c)}</b> · ${esc(q.st)}${q.sub?" · "+esc(q.sub):""}${q.ref?" · "+esc(q.ref):""}</p>`:""}
   ${isBlind(l)&&!s.pic?`<p class="muted" style="margin:0 0 8px"><b>Picture hidden.</b> Read the question aloud and use real objects ${esc(fn)} can touch. <button class="ghost" id="showpic">Show picture</button></p>`:`<div class="big">${q.s}</div>`}<p class="ask">${esc(txt)}</p>${blindNote(l,q,g,au,s.qi)}
   ${q.b&&!(isBlind(l)&&q.t)?`<p style="margin:14px 0 0"><button class="chip" data-var="A" aria-pressed="${v==="A"}">Question A</button> <button class="chip" data-var="B" aria-pressed="${v==="B"}">Question B</button></p>`:""}
   ${isBlind(l)?"":`<p style="margin-top:14px"><button class="ghost" id="present">Show full screen to learner</button></p>`}</div>
  <div class="panel"><p style="margin-top:0"><b>Look for:</b> ${esc(q.l)}</p>
   <p class="muted" style="margin:0 0 6px"><b>${who} score</b>. Your score is saved under your own login. The ${ME.role==="head"?"teacher":"director"} scores separately.</p>
   <div class="pick" role="group" aria-label="${who} score">${GR.map(x=>`<button class="${num(x)?"":"sm"}" data-v="${x}" aria-pressed="${g[s.qi]===x}">${x}</button>`).join("")}</div>
   <p class="rub muted">${g[s.qi]===undefined?"Choose a score from 0 to 5, or NA or DA.":num(g[s.qi])?`${g[s.qi]}: ${G[g[s.qi]]}`:`${g[s.qi]}: ${GL[g[s.qi]]}`}</p>
   ${q.adv?`<p class="muted" style="margin:8px 0 0">Normal question for the class: ${esc((s.ex.its.find(i=>i.id===q.xi)||{}).prompt||"")}</p>`:""}
   ${SUP_OK&&(l.hasPlan||q.adv)?`<label class="muted" style="display:block;margin:8px 0"><input type="checkbox" id="adp" ${s.ad[A][s.qi]?"checked":""}> Task was adapted for this child</label>`:""}
   <div class="row2"><label class="muted">Support to give<br><select id="sc">${Object.keys(SUP).map(k=>`<option value="${k}" ${(s.sc[A][s.qi]||"R0")===k?"selected":""}>${k} · ${SUP[k]}</option>`).join("")}</select></label>
   <label class="muted" style="flex:1;min-width:220px">Comment (optional)<br><textarea id="qn" rows="2" style="width:100%" placeholder="What did you notice? For example, mixed up 5 and 6.">${esc(s.n[A][s.qi]||"")}</textarea></label></div>
   <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px"><button class="ghost" id="prevq" ${s.qi===0?"disabled":""}>Previous question</button><button class="ghost" id="nextq" ${s.qi===n-1?"disabled":""}>Next question</button></div></div>
  <div class="panel">${saved?`<p style="margin:0"><b>${AR(l.cls)[A].full}</b> is saved${ME.role==="head"||mid?"":(l.cur[A]!==null?" as "+cell(l.cur[A]):"")}. Pick another area above.</p>`
   :`<p style="margin-top:0"><b>${AR(l.cls)[A].full}</b>: you have scored ${graded.length} of ${n} questions.${score!==null&&ME.role!=="head"?` The area score so far is ${cell(score)} <span class="muted">(average of your numeric scores, leaving out NA and DA)</span>.`:""}</p>
     ${Object.keys(sts).length&&ME.role!=="head"?`<p class="muted" style="margin:0 0 6px">By strand: ${Object.entries(sts).map(([k,x])=>`${k} ${f1(avg(x))}`).join(" · ")}</p>`:""}
     ${s.msg?`<div class="note watch">${esc(s.msg)}</div>`:""}
     <p class="muted" style="margin:0 0 6px">Every question needs a score, or NA if you did not ask it. When you press the button, your scores for this area are saved and cannot be changed, only corrected later.</p>
     <button class="primary" id="done" style="margin-top:0">Done assessing ${AR(l.cls)[A].n}</button>`}</div>`+(isSpecial(l)?"":xqPanel(l,A,s));
}
async function finishArea(l,s,A){
  const qs=sQs(l,s,A);
  const at=new Date().toISOString();
  const rows=qs.map((q,i)=>({id:uuid(),entered_at:at,learner_id:l.id,term_id:CURID,competency_id:q.id,variant_id:(s.v[A][i]==="B"&&q.vb)?q.vb:q.va,rater_id:ME.id,rater_role:myRole(),
    score:String(s.g[A][i]),support_code:s.sc[A][i]||"R0",comment:(s.n[A][i]||"").trim()||null,...(SUP_OK?{adapted:!!(s.ad&&s.ad[A][i])}:{}),
    ...(s.ex?{exam_id:s.ex.id,exam_item_id:q.xi||null}:{})}));
  const kept=await saveOrQueue({table:"assessment_records",op:"insert",rows,label:`${l.name}: ${AR(l.cls)[A].full} scores`});
  if(kept){obOverlayScores(l)}else{await loadScores(l.id);await loadRecords(l)}
  if(s.ex)(EXR[s.ex.id]=EXR[s.ex.id]||[]).push(...rows.map(r=>({id:r.id,learner_id:r.learner_id,exam_item_id:r.exam_item_id,competency_id:r.competency_id,score:r.score,rater_role:r.rater_role,rater_id:r.rater_id,revision_of:null})));
  const next=sAreas(s).find(i=>!sDone(l,s,i));
  if(next===undefined)s.finished=true;else{s.area=next;s.qi=0;s.msg=""}
}
function bindAssess(){
  const s=S.sess,l=byId(s.id),A=s.area;
  bindXq(l,A,s);
  const on=(id,f)=>{const e=$(id);if(e)e.onclick=f};
  on("toq",()=>{S.view="queue";S.sess=null;render()});
  document.querySelectorAll("[data-qdot]").forEach(b=>b.onclick=()=>{s.qi=+b.dataset.qdot;rr()});
  document.querySelectorAll("[data-useex]").forEach(b=>b.onclick=()=>{
    const typed=s.g.some(a=>a.some(v=>v!==undefined&&v!==null&&v!==""));
    if(typed&&!confirm("The scores you have picked here are not saved yet and will be dropped. Switch to the exam?"))return;
    (S.qex=S.qex||{})[l.cls]=b.dataset.useex;begin(l.id,b.dataset.useex)});
  on("tores",()=>{const id=s.ex&&s.ex.id;S.sess=null;if(id)openExamResults(id)});
  on("toprof",()=>{S.sel=l.id;S.view="profile";S.sess=null;render()});
  on("goplan",()=>{S.sel=l.id;S.view="profile";S.sess=null;render()});
  on("nextl",()=>{const ex=s.ex,mid=ex&&ex.kind!=="end",n=L.find(x=>x.cls===l.cls&&x.id!==l.id&&!(mid?exAreas(ex,ex.its).every(a=>exAreaDone(x,{id:ex.id},a)):done(x)));if(n)begin(n.id,ex?ex.id:null)});
  on("showpic",()=>{s.pic=true;rr()});on("present",()=>{s.present=true;render()});on("exitp",()=>{s.present=false;render()});
  on("prevq",()=>{s.qi--;rr()});on("nextq",()=>{s.qi++;rr()});
  const qn=$("qn");if(qn)qn.oninput=()=>{s.n[A][s.qi]=qn.value};
  const adp=$("adp");if(adp)adp.onchange=()=>{s.ad[A][s.qi]=adp.checked};
  const sc=$("sc");if(sc)sc.onchange=()=>{s.sc[A][s.qi]=sc.value};
  document.querySelectorAll(".tab").forEach(b=>b.onclick=()=>{s.area=+b.dataset.a;s.qi=0;s.msg="";rr()});
  document.querySelectorAll("[data-var]").forEach(b=>b.onclick=()=>{s.v[A][s.qi]=b.dataset.var;rr()});
  document.querySelectorAll(".pick button").forEach(b=>b.onclick=()=>{s.g[A][s.qi]=gv(b.dataset.v);s.msg="";rr()});
  on("done",async()=>{
    const qs=sQs(l,s,A),missing=qs.map((_,i)=>i).filter(i=>s.g[A][i]===undefined);
    if(missing.length){s.qi=missing[0];s.msg=`Question ${missing[0]+1} still needs a score${missing.length>1?` (and ${missing.length-1} more)`:""}. Choose a score, or NA if you did not ask it.`;rr();return}
    if(ME.role!=="head"&&!qs.some((_,i)=>num(s.g[A][i]))){s.msg="Every question is NA or DA, so there is no score to save. Score at least one question from 0 to 5.";rr();return}
    if(S.saving)return;S.saving=true;
    try{await finishArea(l,s,A);rr()}catch(e){fail(e)}finally{S.saving=false}
  });
}

/* ---------- question bank ---------- */
const bbtn=(attr,label)=>`<button class="ghost" ${attr} style="padding:2px 10px;font-size:.8rem">${label}</button>`;
// The touch or spoken version for blind learners, under each question in the bank.
function touchLine(q,head){
  if(!TOUCH_OK)return needsSight(q)?`<br><span class="tag warn">Needs sight</span>`:"";
  if(head&&S.et===q.id)return `<br><label class="muted">Touch or spoken version for blind learners<br><textarea id="ett" rows="2" style="width:100%" placeholder="For example: Give the child 3 bottle tops. Ask: How many bottle tops are in your hand?">${esc(q.t||q.tp)}</textarea></label><div style="margin-top:4px"><button class="primary" id="etsave" style="margin:0 6px 0 0;padding:6px 14px">Save touch version</button>${bbtn('id="etcancel"',"Cancel")}</div>`;
  if(q.t)return `<br>✋ <b>Touch:</b> ${esc(q.t)}${head?" "+bbtn(`data-et="${q.id}"`,"Edit touch")+" "+bbtn(`data-trm="${q.id}"`,"Remove touch"):""}`;
  if(q.tp)return `<br>✋ <b>Touch:</b> ${esc(q.tp)} <span class="tag warn">AI draft, waiting for approval</span>${head?" "+bbtn(`data-tap="${q.id}"`,"Approve touch")+" "+bbtn(`data-et="${q.id}"`,"Edit touch")+" "+bbtn(`data-trm="${q.id}"`,"Remove touch"):""}`;
  return needsSight(q)?`<br><span class="tag warn">Needs sight: no touch version</span> <span class="muted">Blind learners get NA here.</span>${head?" "+bbtn(`data-et="${q.id}"`,"Add touch version"):""}`:"";
}
// The page in the curriculum design for a question's sub-strand, when the name matches one in the curriculum list.
const nm=t=>String(t||"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
function subPdf(c,a,sub){if(!PDF_OK||!sub)return "";const i=ciFor(c,a).find(x=>x.pdf_page&&nm(x.name)===nm(sub));return i?" "+pdfBtn(c,i.pdf_page,"p. "+i.pdf_page,"Open the curriculum design at page "+i.pdf_page):""}
function bankView(){
  const c=pickCls(S.cls),ba=S.ba||0,qs=Q[c][ba],noq=NOQ[c][ba],head=isAdmin(),nt=TOUCH_OK?noTouch(c,ba):[];
  const btn=bbtn;
  return `<p class="muted" style="margin-top:0">Questions come from the KICD 2024 curriculum and from teachers. Imported questions start as drafts: the director or senior teacher edits and approves them before they are used in assessments. Outcomes with no question yet are listed under the questions.</p>
  <div class="tools">${visCls().map(x=>`<button class="chip" data-c="${x}" aria-pressed="${c===x}">${x}</button>`).join("")}</div>
  <div class="tabs" role="tablist" aria-label="Learning areas">${AR(c).map(a=>`<button class="tab" role="tab" data-a="${a.k}" aria-selected="${a.k===ba}" tabindex="${a.k===ba?0:-1}">${a.n}</button>`).join("")}</div>
  <div class="panel"><h2>${AR(c)[ba].full} · ${c}</h2>${PDF_OK&&CIDONE?`<p style="margin:0 0 8px">${pdfBtn(c,pdfFirst(c,ba),"📄 Open the "+c+" curriculum design"+(pdfFirst(c,ba)?" at this area":""))}</p>`:""}${qs.length?qs.map(q=>`<div class="nt"><span class="tag ${q.src==="Teacher"?"ok":""}">${q.src}</span> <b>${esc(q.c)}</b>${q.st?" · "+esc(q.st):""}${q.sub?" · "+esc(q.sub):""}${subPdf(c,ba,q.sub)}<br>
   ${head&&S.eq===q.id?`<textarea id="eqt" rows="2" style="width:100%">${esc(q.a)}</textarea><div style="margin-top:4px"><button class="primary" id="eqsave" style="margin:0 6px 0 0;padding:6px 14px">Save question</button>${btn('id="eqcancel"',"Cancel")}</div>`:`<b>${esc(q.s)}</b> A: ${esc(q.a)}${q.b?`<br>B: ${esc(q.b)}`:""}`}<br><span class="muted">Look for: ${esc(q.l)}${q.ref?" · "+esc(q.ref):""}</span>
   ${touchLine(q,head)}
   ${q.ok===false?`<br><span class="tag warn">Question waiting for approval</span>`:""}${q.ok===false&&head?` ${btn(`data-ap="${q.id}"`,"Approve")} ${btn(`data-eq="${q.id}"`,"Edit")} ${btn(`data-rj="${q.id}"`,"Reject")}`:""}${q.src==="Teacher"&&q.ok===false&&q.by===ME.id?` ${btn(`data-del="${q.id}"`,"Remove")}`:""}</div>`).join(""):'<p class="muted">No questions here yet.</p>'}</div>
  ${head&&noq.length?`<p><button class="ghost" id="bk_ai" ${S.aiBusy==="bank"?"disabled":""}>${S.aiBusy==="bank"?"Drafting…":"Draft "+Math.min(AIBATCH,noq.length)+" questions with AI"}</button> <span class="muted">The AI writes from the curriculum text only. Drafts wait for approval below.</span></p>`:""}
  ${head&&nt.length?`<p><button class="ghost" id="bk_touch" ${S.aiBusy==="touch"?"disabled":""}>${S.aiBusy==="touch"?"Drafting…":"Draft "+Math.min(AIBATCH,nt.length)+" touch versions with AI"}</button> <span class="muted">${nt.length} question${nt.length===1?"":"s"} here need${nt.length===1?"s":""} sight. The AI sees the question text only. Drafts wait for approval.</span></p>`:""}
  <details class="panel" ${S.wq?"open":""}><summary><b>${noq.length} outcome${noq.length===1?"":"s"} without a question</b></summary>
   ${noq.length?noq.map(o=>`<div class="nt"><b>${esc(o.c)}</b>${o.st?" · "+esc(o.st):""}${o.sub?" · "+esc(o.sub):""}<br><span class="muted">${esc(o.l)}</span><br>
    ${S.wq===o.id?`<textarea id="wqt" rows="2" style="width:100%" placeholder="What you ask the child, or the task you give"></textarea><div style="margin-top:4px"><button class="primary" id="wqsave" style="margin:0 6px 0 0;padding:6px 14px">Save question</button>${btn('id="wqcancel"',"Cancel")}</div>`:btn(`data-wq="${o.id}"`,"Write a question")}</div>`).join(""):'<p class="muted">Every outcome in this area has a question.</p>'}</details>
  <div class="panel"><h2>Add a question</h2>
  <p><label class="muted">Shown on screen (word, number or emoji)<br><input type="text" id="bs" size="30"></label></p>
  <p><label class="muted">Question A: what you ask the child<br><input type="text" id="bq" size="44"></label></p>
  <p><label class="muted">Question B (optional alternative)<br><input type="text" id="bb" size="44"></label></p>
  <p><label class="muted">What a good answer looks like<br><input type="text" id="bl" size="44"></label></p>
  ${TOUCH_OK?`<p><label class="muted">Touch or spoken version for blind learners (optional)<br><input type="text" id="btv" size="44" placeholder="For example: Give the child 3 bottle tops to count"></label></p>`:""}
  <p><label class="muted">Strand (optional, for example Listening)<br><input type="text" id="bt" size="24"></label></p>
  <button class="primary" id="addq" style="margin-top:0">Add question</button> <span class="muted" id="bmsg" role="status"></span></div>`;
}
function bindBank(){
  const c=pickCls(S.cls),ba=S.ba||0,reload=async()=>{await loadQuestions();render()};
  document.querySelectorAll(".chip").forEach(b=>b.onclick=()=>{S.cls=b.dataset.c;S.eq=null;S.wq=null;S.et=null;render()});
  document.querySelectorAll(".tab").forEach(b=>b.onclick=()=>{S.ba=+b.dataset.a;S.eq=null;S.wq=null;S.et=null;render()});
  document.querySelectorAll("[data-del]").forEach(b=>b.onclick=async()=>{
    try{await run(sb.from("question_variants").delete().eq("competency_id",+b.dataset.del));await run(sb.from("competencies").delete().eq("id",+b.dataset.del));await reload()}catch(e){fail(e)}});
  document.querySelectorAll("[data-ap]").forEach(b=>b.onclick=async()=>{
    try{await run(sb.from("question_variants").update({status:"approved",approved_by:ME.id,...(TOUCH_OK?{touch_status:"approved"}:{})}).eq("competency_id",+b.dataset.ap).eq("status","pending"));await reload()}catch(e){fail(e)}});
  document.querySelectorAll("[data-rj]").forEach(b=>b.onclick=async()=>{
    try{await run(sb.from("question_variants").update({status:"rejected"}).eq("competency_id",+b.dataset.rj).eq("status","pending"));await reload()}catch(e){fail(e)}});
  document.querySelectorAll("[data-eq]").forEach(b=>b.onclick=()=>{S.eq=+b.dataset.eq;render()});
  const ec=$("eqcancel");if(ec)ec.onclick=()=>{S.eq=null;render()};
  const es=$("eqsave");if(es)es.onclick=async()=>{
    const q=Q[c][ba].find(x=>x.id===S.eq),t=$("eqt").value.trim();if(!q||!t)return;
    try{await run(sb.from("question_variants").update({prompt:t}).eq("id",q.va));S.eq=null;await reload()}catch(e){fail(e)}};
  const qva=id=>(Q[c][ba].find(x=>x.id===id)||{}).va;
  document.querySelectorAll("[data-et]").forEach(b=>b.onclick=()=>{S.et=+b.dataset.et;render()});
  const etc=$("etcancel");if(etc)etc.onclick=()=>{S.et=null;render()};
  const ets=$("etsave");if(ets)ets.onclick=async()=>{
    const t=$("ett").value.trim(),va=qva(S.et);if(!va||S.saving)return;S.saving=true;
    try{await run(sb.from("question_variants").update(t?{touch:t,touch_status:"approved"}:{touch:null,touch_status:"pending"}).eq("id",va));S.et=null;await reload()}catch(e){fail(e)}finally{S.saving=false}};
  document.querySelectorAll("[data-tap]").forEach(b=>b.onclick=async()=>{
    try{await run(sb.from("question_variants").update({touch_status:"approved"}).eq("id",qva(+b.dataset.tap)));await reload()}catch(e){fail(e)}});
  document.querySelectorAll("[data-trm]").forEach(b=>b.onclick=async()=>{
    try{await run(sb.from("question_variants").update({touch:null,touch_status:"pending"}).eq("id",qva(+b.dataset.trm)));await reload()}catch(e){fail(e)}});
  const bkt=$("bk_touch");if(bkt)bkt.onclick=async()=>{if(S.saving)return;S.saving=true;S.aiBusy="touch";S.err="";rr();try{await draftTouch(c,ba)}catch(e){S.err=e.message}finally{S.aiBusy=null;S.saving=false}try{await reload()}catch(e){fail(e)}};
  const bkai=$("bk_ai");if(bkai)bkai.onclick=async()=>{if(S.saving)return;S.saving=true;S.aiBusy="bank";S.err="";rr();try{await draftBank(c,ba)}catch(e){S.err=e.message}finally{S.aiBusy=null;S.saving=false}try{await reload()}catch(e){fail(e)}};
  document.querySelectorAll("[data-wq]").forEach(b=>b.onclick=()=>{S.wq=+b.dataset.wq;render()});
  const wc=$("wqcancel");if(wc)wc.onclick=()=>{S.wq=null;render()};
  const ws=$("wqsave");if(ws)ws.onclick=async()=>{
    const t=$("wqt").value.trim();if(!t||S.saving)return;S.saving=true;
    try{await run(sb.from("question_variants").insert({competency_id:S.wq,variant:"A",shown:"💬",prompt:t,source:"teacher",status:isAdmin()?"approved":"pending",created_by:ME.id}));S.wq=null;await reload()}
    catch(e){fail(e)}finally{S.saving=false}};
  $("addq").onclick=async()=>{
    const v=id=>$(id).value.trim(),a=v("bq");
    if(!a){$("bmsg").textContent="Enter what you ask the child.";return}
    if(S.saving)return;S.saving=true;
    try{
      const head=isAdmin(),code="TQ"+Date.now().toString(36).toUpperCase();
      const comp=await run(sb.from("competencies").insert({code,class_id:CLASSIDS[c],area_id:AID(c,ba),strand:v("bt")||null,description:v("bl")||"Use your own judgement.",source:"teacher",created_by:ME.id}).select("id").single());
      const base={competency_id:comp.id,shown:v("bs")||"💬",source:"teacher",status:head?"approved":"pending",created_by:ME.id,...(TOUCH_OK?{touch:null,touch_status:"pending"}:{})};
      const tv=TOUCH_OK?v("btv"):"";
      const vs=[{...base,variant:"A",prompt:a,...(tv?{touch:tv,touch_status:head?"approved":"pending"}:{})}];
      if(v("bb"))vs.push({...base,variant:"B",prompt:v("bb")});
      await run(sb.from("question_variants").insert(vs));
      await reload();
    }catch(e){fail(e)}finally{S.saving=false}};
}

/* ---------- attendance ---------- */
// Learners: present, late or absent (with a reason), plus a 30-day watch list. Teachers: present, late, absent or on leave.
const AT={cls:"",date:"",marks:{},late:{},reason:{},hist:[],loaded:false,msg:""};
const TA={date:"",rows:{},hist:[],loaded:false,msg:""};
const REASONS=["Sick","Family matter","Transport","Weather","Not known","Other"];
const SDAYS=30,STAT={present:"Present",late:"Late",absent:"Absent",leave:"On leave"};
async function loadDay(){
  AT.marks={};AT.late={};AT.reason={};AT.hist=[];AT.loaded=false;
  if(!visCls().includes(AT.cls))AT.cls=visCls()[0]||"PP1";
  const ids=L.filter(l=>l.cls===AT.cls).map(l=>l.id),cols="learner_id,day,present"+(ATX_OK?",late,reason":"");
  if(ids.length){
    const rows=await run(sb.from("attendance").select(cols).gte("day",addDays(-SDAYS)).in("learner_id",ids).order("day").range(0,4999));
    AT.hist=rows;
    rows.filter(r=>r.day===AT.date).forEach(r=>{AT.marks[r.learner_id]=r.present;AT.late[r.learner_id]=!!r.late;AT.reason[r.learner_id]=r.reason||""});
  }
  obOverlayAtt();
  AT.loaded=true;
}
// For each learner in the class, over the last 30 days: counts and the run of absences up to the latest marked day.
function attSummary(){
  return L.filter(l=>l.cls===AT.cls).map(l=>{
    const rows=AT.hist.filter(r=>r.learner_id===l.id).sort((a,b)=>b.day.localeCompare(a.day));
    const n=rows.length,p=rows.filter(r=>r.present).length,late=rows.filter(r=>r.present&&r.late).length;
    let streak=0;for(const r of rows){if(r.present)break;streak++}
    const pct=n?Math.round(100*p/n):null,flags=[];
    if(streak>=3)flags.push(`Absent ${streak} days in a row`);
    if(pct!==null&&n>=5&&pct<80)flags.push(`Present only ${pct}% of days`);
    if(late>=3)flags.push(`Late ${late} times`);
    return {l,n,p,late,streak,pct,flags}});
}
function attView(){
  if(!AT.date)AT.date=todayStr();
  if(!TA.date)TA.date=AT.date;
  const tab=S.attTab==="staff"?"staff":"learners";
  const tabs=`<div class="tabs" role="tablist" aria-label="Registers"><button class="tab" role="tab" data-atab="learners" aria-selected="${tab==="learners"}" tabindex="${tab==="learners"?0:-1}">Learners</button><button class="tab" role="tab" data-atab="staff" aria-selected="${tab==="staff"}" tabindex="${tab==="staff"?0:-1}">Teachers</button></div>`;
  return tabs+(tab==="staff"?staffAttView():learnerAttView());
}
function learnerAttView(){
  if(!visCls().includes(AT.cls))AT.cls=visCls()[0]||"PP1";
  const rows=L.filter(l=>l.cls===AT.cls),marked=rows.filter(l=>AT.marks[l.id]!==undefined).length;
  const pres=rows.filter(l=>AT.marks[l.id]===true).length,abs=rows.filter(l=>AT.marks[l.id]===false).length,lt=rows.filter(l=>AT.marks[l.id]===true&&AT.late[l.id]).length;
  const sm=AT.loaded?attSummary():[],flagged=sm.filter(x=>x.flags.length);
  const state=id=>AT.marks[id]===undefined?"":AT.marks[id]===false?"a":AT.late[id]?"l":"p";
  const b=(l,v,label)=>`<button class="sm" style="min-width:84px" data-at="${l.id}" data-v="${v}" aria-pressed="${state(l.id)===v}">${label}</button>`;
  return `<p class="muted" style="margin-top:0">Mark who is at school each day. Add a reason when a child is absent. The attendance percentages on the learner pages come from these marks.</p>
  <div class="tools">${visCls().map(c=>`<button class="chip" data-c="${c}" aria-pressed="${AT.cls===c}">${c} · ${esc(TEACH[c]||"")}</button>`).join("")}
   <label class="muted">Date <input type="date" id="atd" value="${AT.date}" max="${todayStr()}"></label>
   <label class="muted">Month <input type="month" id="atm" value="${AT.pm||todayStr().slice(0,7)}" max="${todayStr().slice(0,7)}"></label> <button class="ghost" id="atprint">Print month</button></div>
  ${!AT.loaded?'<p class="muted">Loading…</p>':`<div class="panel"><h2>${AT.cls} · ${esc(fmtDate(AT.date+"T00:00:00"))}</h2>
   <p class="muted">${pres} present${lt?` (${lt} late)`:""} · ${abs} absent · ${rows.length-marked} not marked</p>
   <p><button class="ghost" id="atall">Mark everyone present</button></p>
   ${rows.length?rows.map(l=>`<div class="areaRow"><span style="display:flex;gap:10px;align-items:center;min-width:200px">${av(l,36)}<b>${esc(l.name)}</b>${l.att!==null?`<span class="muted">${l.att}% overall</span>`:""}</span>
    <div class="pick">${b(l,"p","Present")}${b(l,"l","Late")}${b(l,"a","Absent")}</div>
    ${state(l.id)==="a"?(ATX_OK?`<label class="muted">Reason <select data-rs="${l.id}"><option value="">Choose</option>${REASONS.map(x=>`<option ${AT.reason[l.id]===x?"selected":""}>${x}</option>`).join("")}</select></label>`:""):""}</div>`).join(""):'<p class="muted">No learners in this class yet.</p>'}
   <button class="primary" id="atsave">Save attendance</button> <span class="toast" role="status">${esc(AT.msg)}</span></div>
  <div class="panel"><h2>Watch list · last ${SDAYS} days</h2>
   ${flagged.length?flagged.map(x=>`<div class="nt"><b>${esc(x.l.name)}</b> <span class="muted">${x.pct!==null?x.pct+"% present":""}</span><br>${x.flags.map(f=>`<span class="tag warn">${esc(f)}</span>`).join(" ")}</div>`).join(""):'<p class="muted" style="margin:0">No learner needs a follow-up call right now.</p>'}
   ${sm.some(x=>x.n)?`<div class="scroll" style="margin-top:10px"><table><thead><tr><th>Learner</th><th>Days marked</th><th>Present</th><th>Late</th><th>Absent</th><th>Rate</th></tr></thead><tbody>${sm.map(x=>`<tr><td>${esc(x.l.name)}</td><td>${x.n}</td><td>${x.p}</td><td>${x.late}</td><td>${x.n-x.p}</td><td>${x.pct!==null?x.pct+"%":"—"}</td></tr>`).join("")}</tbody></table></div>`:""}</div>`}`;
}

/* teachers */
const staffList=()=>STAFFROWS.slice().sort((a,b)=>a.name.localeCompare(b.name));
async function loadStaffDay(){
  TA.rows={};TA.loaded=false;
  const rows=await run(sb.from("staff_attendance").select("staff_id,day,status,time_in,note"+(CLOCK_OK?",time_out":"")).gte("day",addDays(-SDAYS)).order("day").range(0,4999));
  TA.hist=rows;rows.filter(r=>r.day===TA.date).forEach(r=>{TA.rows[r.staff_id]={status:r.status,time_in:r.time_in||"",time_out:r.time_out||"",note:r.note||""}});
  obOverlayStaff();
  TA.loaded=true;
}
function staffAttView(){
  if(!ATX_OK)return `<div class="note watch">Teacher attendance needs migration-6.sql. Run it in Supabase, then refresh this page.</div>`;
  const adm=isAdmin(),list=adm?staffList():staffList().filter(s=>s.id===ME.id);
  const cnt=(id,st)=>TA.hist.filter(r=>r.staff_id===id&&r.status===st).length;
  const cls=id=>CLASSES.filter(c=>TEACHID[c]===id).join(", ");
  const b=(s,v)=>`<button class="sm" style="min-width:84px" data-sa="${s.id}" data-v="${v}" aria-pressed="${(TA.rows[s.id]||{}).status===v}" ${adm?"":"disabled"}>${STAT[v]}</button>`;
  return `<p class="muted" style="margin-top:0">${adm?"Record each teacher's day. A teacher sees only their own record.":"Your own attendance record."}</p>
  <div class="tools"><label class="muted">Date <input type="date" id="sad" value="${TA.date}" max="${todayStr()}"></label>
   ${adm&&CLOCK_OK?`<button class="ghost" id="kq_open">Open the sign-in QR screen</button>`:""}
   ${isHead()?`<label class="muted">Month <input type="month" id="sam" value="${TA.pm||todayStr().slice(0,7)}" max="${todayStr().slice(0,7)}"></label> <button class="ghost" id="saprint">Print month</button>`:""}
   ${CLOCK_OK?`<button class="primary" id="scan2" style="margin:0">Scan QR to sign in / out</button>`:""}</div>
  ${CLOCK_OK?`<p class="muted" style="margin:-6px 0 12px">${adm?`Staff sign in and out by scanning the QR code on the office screen with their phone. Late after ${esc(LATE)}${isHead()?" (change it on the Staff page)":""}. You can still mark or correct anyone here.`:`Sign in when you arrive and sign out when you leave: scan the QR code on the office screen with your phone camera.`}</p>`:""}
  ${!TA.loaded?'<p class="muted">Loading…</p>':`<div class="panel"><h2>Teachers · ${esc(fmtDate(TA.date+"T00:00:00"))}</h2>
   ${adm?'<p><button class="ghost" id="saall">Mark everyone present</button></p>':""}
   ${list.length?list.map(s=>{const r=TA.rows[s.id]||{};return `<div class="areaRow"><span style="min-width:200px"><b>${esc(s.name)}</b><br><span class="muted">${esc(ROLEN[s.role]||"")}${cls(s.id)?" · "+cls(s.id):""}</span></span>
    <div class="pick">${["present","late","absent","leave"].map(v=>b(s,v)).join("")}</div>
    ${adm&&(r.status==="present"||r.status==="late")?`<label class="muted">Arrived <input type="text" size="6" placeholder="07:45" data-st="${s.id}" value="${esc(r.time_in||"")}"></label>`:""}
    ${adm&&CLOCK_OK&&(r.status==="present"||r.status==="late")?`<label class="muted">Left <input type="text" size="6" placeholder="16:30" data-so="${s.id}" value="${esc(r.time_out||"")}"></label>`:""}
    ${adm&&r.status&&r.status!=="present"?`<label class="muted">Note <input type="text" size="18" data-sn="${s.id}" value="${esc(r.note||"")}"></label>`:""}
    ${!adm&&r.status?`<span class="muted">${esc(STAT[r.status])}${r.time_in?" · in "+esc(r.time_in):""}${r.time_out?" · out "+esc(r.time_out):""}${r.note?" · "+esc(r.note):""}</span>`:""}</div>`}).join(""):'<p class="muted">No staff found.</p>'}
   ${adm?`<button class="primary" id="sasave">Save teacher attendance</button> `:""}<span class="toast" role="status">${esc(TA.msg)}</span></div>
  <div class="panel"><h2>Last ${SDAYS} days</h2><div class="scroll"><table><thead><tr><th>Teacher</th><th>Present</th><th>Late</th><th>Absent</th><th>On leave</th><th>Punctuality</th></tr></thead><tbody>
   ${list.map(s=>{const p=cnt(s.id,"present"),l=cnt(s.id,"late"),a=cnt(s.id,"absent"),v=cnt(s.id,"leave"),worry=l>=3||a>=3;
    return `<tr><td>${esc(s.name)}${worry?' <span class="tag warn">Check in</span>':""}</td><td>${p}</td><td>${l}</td><td>${a}</td><td>${v}</td><td>${p+l?Math.round(100*p/(p+l))+"%":"—"}</td></tr>`}).join("")}</tbody></table></div>
   <p class="muted" style="margin:8px 0 0">Punctuality is the share of days at school that were on time. "Check in" appears after three late days or three absent days in the period.</p></div>`}`;
}
function bindAtt(){
  const tab=S.attTab==="staff"?"staff":"learners";
  bindTabs();
  document.querySelectorAll("[data-atab]").forEach(b=>b.onclick=async()=>{S.attTab=b.dataset.atab;S.focusTab=b.dataset.atab;AT.msg="";TA.msg="";render()});
  if(tab==="staff"){
    const d=$("sad");if(d)d.onchange=async e=>{TA.date=e.target.value||todayStr();TA.msg="";try{await loadStaffDay()}catch(er){return fail(er)}render()};
    document.querySelectorAll("[data-sa]").forEach(b=>b.onclick=()=>{const id=b.dataset.sa,r=TA.rows[id]=TA.rows[id]||{time_in:"",note:""};r.status=b.dataset.v;TA.msg="";rr()});
    document.querySelectorAll("[data-st]").forEach(i=>i.onchange=()=>{(TA.rows[i.dataset.st]=TA.rows[i.dataset.st]||{}).time_in=i.value.trim()});
    document.querySelectorAll("[data-sn]").forEach(i=>i.onchange=()=>{(TA.rows[i.dataset.sn]=TA.rows[i.dataset.sn]||{}).note=i.value.trim()});
    document.querySelectorAll("[data-so]").forEach(i=>i.onchange=()=>{(TA.rows[i.dataset.so]=TA.rows[i.dataset.so]||{}).time_out=i.value.trim()});
    const ko=$("kq_open");if(ko)ko.onclick=()=>{S.view="kiosk";S.err="";render()};
    const sm=$("sam");if(sm)sm.onchange=()=>{TA.pm=sm.value};
    const sp=$("saprint");if(sp)sp.onclick=()=>printStaffMonth(($("sam")||{}).value||todayStr().slice(0,7));
    const s2=$("scan2");if(s2)s2.onclick=()=>{S.view="scan";S.err="";render()};
    const all=$("saall");if(all)all.onclick=()=>{staffList().forEach(s=>{if(!TA.rows[s.id])TA.rows[s.id]={status:"present",time_in:"",note:""}});TA.msg="";rr()};
    const sv=$("sasave");if(sv)sv.onclick=async()=>{
      const rows=Object.entries(TA.rows).filter(([,r])=>r.status).map(([id,r])=>({staff_id:id,day:TA.date,status:r.status,time_in:r.time_in||null,...(CLOCK_OK?{time_out:r.time_out||null}:{}),note:r.note||null,marked_by:ME.id}));
      if(!rows.length){S.err="Mark at least one teacher first.";render();return}
      if(S.saving)return;S.saving=true;
      try{const kept=await saveOrQueue({table:"staff_attendance",op:"upsert",conflict:"staff_id,day",rows,label:`Teacher register, ${fmtDate(TA.date+"T00:00:00")}`});
        if(kept)obOverlayStaff();else await loadStaffDay();
        TA.msg=kept?`Kept on this phone for ${rows.length} teacher${rows.length===1?"":"s"}. It uploads by itself when the internet is back.`:`Saved for ${rows.length} teacher${rows.length===1?"":"s"}.`;S.err="";rr()}
      catch(e){fail(e)}finally{S.saving=false}};
    return;
  }
  document.querySelectorAll(".chip").forEach(b=>b.onclick=async()=>{AT.cls=b.dataset.c;AT.msg="";try{await loadDay()}catch(e){return fail(e)}render()});
  $("atd").onchange=async e=>{AT.date=e.target.value||todayStr();AT.msg="";try{await loadDay()}catch(er){return fail(er)}render()};
  const am=$("atm");if(am)am.onchange=()=>{AT.pm=am.value};
  const ap=$("atprint");if(ap)ap.onclick=()=>printClassMonth(AT.cls,($("atm")||{}).value||todayStr().slice(0,7));
  const all=$("atall");if(all)all.onclick=()=>{L.filter(l=>l.cls===AT.cls).forEach(l=>{AT.marks[l.id]=true;AT.late[l.id]=false});AT.msg="";rr()};
  document.querySelectorAll("[data-at]").forEach(b=>b.onclick=()=>{const id=b.dataset.at,v=b.dataset.v;AT.marks[id]=v!=="a";AT.late[id]=v==="l";if(v!=="a")AT.reason[id]="";AT.msg="";rr()});
  document.querySelectorAll("[data-rs]").forEach(x=>x.onchange=()=>{AT.reason[x.dataset.rs]=x.value});
  const sv=$("atsave");if(sv)sv.onclick=async()=>{
    const rows=L.filter(l=>l.cls===AT.cls&&AT.marks[l.id]!==undefined).map(l=>({learner_id:l.id,day:AT.date,present:AT.marks[l.id],...(ATX_OK?{late:!!AT.late[l.id],reason:AT.marks[l.id]?null:(AT.reason[l.id]||null)}:{})}));
    if(!rows.length){S.err="Mark at least one learner first.";render();return}
    if(S.saving)return;S.saving=true;
    try{const kept=await saveOrQueue({table:"attendance",op:"upsert",conflict:"learner_id,day",rows,label:`${AT.cls} attendance, ${fmtDate(AT.date+"T00:00:00")}`});
      if(kept)obOverlayAtt();else{await loadAttendance();await loadDay()}
      AT.msg=kept?`Kept on this phone for ${rows.length} learner${rows.length===1?"":"s"}. It uploads by itself when the internet is back.`:`Saved for ${rows.length} learner${rows.length===1?"":"s"}.`;S.err="";rr()}
    catch(e){fail(e)}finally{S.saving=false}};
}

/* ---------- add learners (director) ---------- */
const AD={ai:false,single:{name:"",cls:"",year:"",joined:"",gname:"",gphone:""},bulk:"",preview:null,msg:""};
function parseBulk(text){
  const have=new Set(L.map(l=>l.name.toLowerCase()+"|"+l.cls)),seen=new Set(),thisYear=new Date().getFullYear(),rows=[];
  text.split(/\r?\n/).map(x=>x.trim()).filter(Boolean).forEach((line,i)=>{
    const [name="",c="",y="",gname="",gphone=""]=line.split(",").map(x=>x.trim()),cls=c.toUpperCase(),r={n:i+1,name,cls,year:y,gname,gphone,status:"ok",msg:"Ready"};
    if(!name){r.status="error";r.msg="Name is missing"}
    else if(!classList().includes(cls)){r.status="error";r.msg="Class must be "+classList().join(", ")}
    else if(y&&!(/^\d{4}$/.test(y)&&+y>=2010&&+y<=thisYear)){r.status="error";r.msg="Birth year should be four digits, like 2021"}
    else if(gphone&&!gname){r.status="error";r.msg="A phone number needs a guardian name"}
    else if(have.has(name.toLowerCase()+"|"+cls)){r.status="dup";r.msg="Already in the system, will be skipped"}
    else if(seen.has(name.toLowerCase()+"|"+cls)){r.status="dup";r.msg="Listed twice, will be skipped"}
    else seen.add(name.toLowerCase()+"|"+cls);
    rows.push(r)});
  return rows;
}
async function addOne(r,joined,ai,tier){
  const lr=await run(sb.from("learners").insert({full_name:r.name,class_id:CLASSIDS[r.cls],birth_year:r.year?+r.year:null,joined_on:joined||todayStr()}).select("id").single());
  if(r.gname)await run(sb.from("guardians").insert({learner_id:lr.id,name:r.gname,phone:r.gphone||null}));
  if(ai)await run(sb.from("learner_consents").insert({learner_id:lr.id,kind:"gemini",granted_by:r.gname||null,recorded_by:ME.id}));
  if(TIER_OK&&tier){
    await run(sb.from("learner_tiers").insert({learner_id:lr.id,declared:tier.declared,...(tier.declared==="none"?{confirmed_tier:"A",confirmed_by:ME.id,confirmed_at:new Date().toISOString()}:{})}));
    if(tier.report&&tier.report.trim())await run(sb.from("learner_reports").insert({learner_id:lr.id,report:tier.report.trim(),updated_by:ME.id}));
  }
  return lr.id;
}
// Starter goals and questions for children who were just added. If it fails, the teacher can press the button on the profile.
async function makeStarter(ids){
  let ok=0;
  for(const id of ids){const l=byId(id);if(!l)continue;try{await requestAI(l);ok++}catch(e){console.warn("Starter plan failed:",e&&e.message)}}
  return ok;
}
function addView(){
  const s=AD.single,pv=AD.preview,okRows=pv?pv.filter(r=>r.status==="ok"):[];
  return `<p class="muted" style="margin-top:0">The director and the senior teacher can add learners. Add one child with the form, or paste a list to add many at once.</p>
  ${AD.msg?`<div class="note good">${esc(AD.msg)}</div>`:""}
  ${SUP_OK&&AI_OK?`<div class="panel"><label><input type="checkbox" id="a_ai" ${AD.ai?"checked":""}> <b>Make starter goals and questions with AI.</b> The guardian has signed the AI consent form.</label>
   <p class="muted" style="margin:4px 0 0">When ticked, the consent is recorded and the AI suggests starter goals and questions for each child added below, using only class and age. A teacher approves them before they are used.</p></div>`:""}
  <div class="panel"><h2>Add one learner</h2>
   <div class="row2">
    <label class="muted" style="flex:2;min-width:200px">Full name<br><input type="text" id="a_name" style="width:100%" value="${esc(s.name)}"></label>
    <label class="muted">Class<br><select id="a_cls">${classList().map(c=>`<option ${(s.cls||"PP1")===c?"selected":""}>${c}</option>`).join("")}</select></label>
    <label class="muted">Birth year<br><input type="text" id="a_year" size="6" placeholder="2021" value="${esc(s.year)}"></label>
    <label class="muted">Joined<br><input type="date" id="a_joined" value="${esc(s.joined||todayStr())}"></label></div>
   <div class="row2" style="margin-top:8px">
    <label class="muted" style="flex:2;min-width:200px">Guardian name<br><input type="text" id="a_gname" style="width:100%" value="${esc(s.gname)}"></label>
    <label class="muted" style="flex:1;min-width:160px">Guardian phone<br><input type="text" id="a_gphone" style="width:100%" placeholder="0712 345 678" value="${esc(s.gphone)}"></label></div>
   ${TIER_OK?`<fieldset style="border:2px solid var(--line);border-radius:10px;margin:12px 0 0;padding:10px 12px"><legend class="muted">Disability and support tier</legend>
    <div class="pick" role="radiogroup" aria-label="Does the child have a disability?">${Object.entries(DECL).map(([k,v])=>`<label style="display:flex;gap:6px;align-items:center;border:2px solid var(--line);border-radius:10px;padding:8px 12px"><input type="radio" name="a_decl" value="${k}" ${(s.decl||"none")===k?"checked":""}> ${v}</label>`).join("")}</div>
    <label class="muted" style="display:block;margin-top:8px">Doctor’s report (type or paste the main findings, needed for some or severe disability)<br><textarea id="a_report" rows="5" style="width:100%">${esc(s.report||"")}</textarea></label>
    <p class="muted" style="margin:6px 0 0">No disability: the child is Tier A straight away. Some or severe: if the AI consent box above is ticked, the AI suggests Tier A, B or C from the report, with the child’s and guardian’s names removed. The director or a senior teacher then confirms the tier. Without the consent, set the tier by hand on the child’s page.</p></fieldset>`:""}
   <button class="primary" id="a_save">Add learner</button></div>
  <div class="panel"><h2>Add many learners</h2>
   <p class="muted">Paste one learner per line, with commas between: full name, class, birth year, guardian name, guardian phone. The class must be PG, PP1 or PP2. The last three can be left empty. Children added this way have no tier yet: open each child to set it. For example:</p>
   <p><code>Amina Wanjiku, PP1, 2021, Grace Wanjiku, 0712 345 678</code></p>
   <textarea id="a_bulk" rows="7" style="width:100%" aria-label="List of learners">${esc(AD.bulk)}</textarea>
   <p><button class="ghost" id="a_prev">Check the list</button></p>
   ${pv?(pv.length?`<div class="scroll"><table style="min-width:620px"><thead><tr><th>#</th><th>Name</th><th>Class</th><th>Birth year</th><th>Guardian</th><th>Phone</th><th>Check</th></tr></thead><tbody>${pv.map(r=>`<tr><td>${r.n}</td><td>${esc(r.name)}</td><td>${esc(r.cls)}</td><td>${esc(r.year)}</td><td>${esc(r.gname)}</td><td>${esc(r.gphone)}</td><td><span class="tag ${r.status==="ok"?"ok":"warn"}">${esc(r.msg)}</span></td></tr>`).join("")}</tbody></table></div>
    <p class="muted">${okRows.length} ready to add · ${pv.length-okRows.length} will be skipped.</p>
    <button class="primary" id="a_imp" ${okRows.length?"":"disabled"} style="margin-top:0">Add ${okRows.length} learner${okRows.length===1?"":"s"}</button>`:'<p class="muted">The list is empty.</p>'):""}</div>`;
}
function bindAdd(){
  const v=id=>$(id).value.trim();
  $("a_save").onclick=async()=>{
    const r={name:v("a_name"),cls:v("a_cls"),year:v("a_year"),gname:v("a_gname"),gphone:v("a_gphone")};
    const decl=(document.querySelector('input[name="a_decl"]:checked')||{}).value||"none",report=$("a_report")?$("a_report").value:"";
    AD.single={...r,joined:$("a_joined").value,decl,report};
    const bad=parseBulk([r.name,r.cls,r.year,r.gname,r.gphone].join(","))[0];
    if(bad.status!=="ok"){S.err=bad.status==="dup"?`${r.name} is already in ${r.cls}.`:bad.msg+".";render();return}
    if(S.saving)return;S.saving=true;
    const ai=!!($("a_ai")&&$("a_ai").checked);AD.ai=ai;
    try{let tierNote="";const id=await addOne(r,AD.single.joined,ai,{declared:decl,report});AD.single={name:"",cls:r.cls,year:"",joined:"",gname:"",gphone:"",decl:"none",report:""};AD.msg=`${r.name} was added to ${r.cls}.`;S.err="";await loadAll();
      if(ai){AD.msg+=" Making starter goals and questions…";render();if(TIER_OK&&decl!=="none"&&report.trim().length>=20){try{await requestTier(byId(id),report);tierNote="A tier was suggested for confirmation. "}catch(e){tierNote="The AI could not suggest a tier ("+e.message+"). Set it by hand on their page. "}}const n=await makeStarter([id]);AD.msg=`${r.name} was added to ${r.cls}. ${tierNote}`+(n?"Starter goals and questions are waiting for approval on their profile.":"The AI could not make starter suggestions. Open their profile and press the suggest button.")}
      render()}
    catch(e){fail(e)}finally{S.saving=false}};
  $("a_prev").onclick=()=>{AD.bulk=$("a_bulk").value;AD.preview=parseBulk(AD.bulk);AD.msg="";render()};
  const imp=$("a_imp");if(imp)imp.onclick=async()=>{
    const rows=(AD.preview||[]).filter(r=>r.status==="ok");if(!rows.length||S.saving)return;S.saving=true;
    let added=0;const ids=[],ai=!!($("a_ai")&&$("a_ai").checked);AD.ai=ai;
    try{for(const r of rows){ids.push(await addOne(r,undefined,ai));added++}AD.msg=`${added} learner${added===1?"":"s"} added.`;AD.bulk="";AD.preview=null;S.err=""}
    catch(e){S.err=`Stopped after adding ${added} of ${rows.length}. ${e.message} Check the list again before adding the rest: names already added are skipped.`;AD.preview=null}
    finally{S.saving=false}
    try{await loadAll()}catch(e){}
    if(ai&&ids.length){AD.msg+=" Making starter goals and questions…";render();const n=await makeStarter(ids);AD.msg=AD.msg.replace(" Making starter goals and questions…",` Starter goals and questions were made for ${n} of ${ids.length}. They wait for approval on each profile.`)}
    render()};
}

/* ---------- teaching insights ---------- */
const keyOf=r=>r.learner_id+"|"+r.term_id+"|"+r.competency_id;
async function loadTeachData(){
  const [agr,rev,acts]=await Promise.all([
    fetchAll("rater_agreement","learner_id,term_id,competency_id,teacher_score,director_score,gap","learner_id"),
    fetchAll("score_reviews","learner_id,term_id,competency_id,reason,reviewed_at","learner_id"),
    fetchAll("follow_up_actions","id,learner_id,action,owner_id,due_date,status","due_date")]);
  AGR=agr;TD={agr,rev,acts};
}
function teachView(){
  if(!TD)return `<p class="muted">Loading…</p>`;
  const reviewed=new Set(TD.rev.map(keyOf)),cur=TD.agr.filter(r=>r.term_id===CURID);
  const todo=cur.filter(r=>r.gap>=2&&!reviewed.has(keyOf(r))),overdue=TD.acts.filter(a=>a.status==="open"&&a.due_date<todayStr());
  TD.todo=todo;
  const who=id=>{const l=byId(id);return l?l.name:"—"};
  let h=`<div class="stats">
   <div class="stat"><b>${L.length}</b><span>Active learners</span></div>
   <div class="stat"><b>${L.filter(done).length} of ${L.length}</b><span>Assessed by the teacher in ${esc(CUR)}</span></div>
   <div class="stat"><b>${cur.length}</b><span>Questions scored by teacher and director in ${esc(CUR)}</span></div>
   <div class="stat"><b>${todo.length}</b><span>Scores to discuss</span></div>
   <div class="stat"><b>${overdue.length}</b><span>Overdue follow-up actions</span></div>${SUP_OK?supStats():""}</div>
  <div class="panel"><h2>Scores to discuss</h2><p class="muted">The teacher and director scored the same question 2 or more points apart in ${esc(CUR)}. Talk it over and record what was agreed. If a score needs correcting, do that on the child’s profile.</p>
  ${todo.length?`<div class="scroll"><table style="min-width:780px"><thead><tr><th>Learner</th><th>Question</th><th>Teacher</th><th>Director</th><th>Gap</th><th>What was agreed</th><th></th></tr></thead><tbody>${todo.map((r,i)=>{const c=COMP[r.competency_id]||{};
    return `<tr><td><b>${esc(who(r.learner_id))}</b></td><td>${esc(c.code||"")}<br><span class="muted">${c.a!==undefined?AREAS[c.a].n:""}</span></td><td>${r.teacher_score}</td><td>${r.director_score}</td><td>${r.gap}</td>
    <td>${ME.role==="head"?`<input type="text" id="rvr${i}" placeholder="Reason or agreement" style="width:100%;min-width:180px">`:'<span class="muted">The director records this</span>'}</td>
    <td>${ME.role==="head"?`<button class="ghost" data-rv="${i}" style="padding:2px 10px;font-size:.8rem">Record</button>`:""}</td></tr>`}).join("")}</tbody></table></div>`:'<p class="muted">Nothing to discuss right now.</p>'}</div>`;
  h+=`<div class="panel"><h2>Overdue follow-up actions</h2>${overdue.length?`<div class="scroll"><table><thead><tr><th>Learner</th><th>Action</th><th>Owner</th><th>Was due</th><th></th></tr></thead><tbody>${overdue.map(a=>`<tr><td>${esc(who(a.learner_id))}</td><td>${esc(a.action)}</td><td>${esc(STAFF[a.owner_id]||"")}</td><td>${esc(fmtDate(a.due_date+"T00:00:00"))}</td><td><button class="ghost" data-open="${a.learner_id}" style="padding:2px 10px;font-size:.8rem">Open</button></td></tr>`).join("")}</tbody></table></div>`:'<p class="muted">None. Every open action is on time.</p>'}</div>`;
  if(TD.rev.length)h+=`<div class="panel"><h2>Recently discussed</h2>${[...TD.rev].sort((a,b)=>b.reviewed_at.localeCompare(a.reviewed_at)).slice(0,5).map(r=>`<div class="nt"><span class="muted">${esc(fmtDate(r.reviewed_at))} · ${esc(who(r.learner_id))} · ${esc((COMP[r.competency_id]||{}).code||"")}</span><br>${esc(r.reason)}</div>`).join("")}</div>`;
  if(SUP_OK)h+=goalDuePanel();
  if(AI_OK)h+=aiWaitPanel();
  h+=`<div class="panel"><h2>Teaching insights</h2><p class="muted">Average score change per learning area, from each learner’s first completed term to their latest. Use this to coach and share what works, not to rank teachers.</p>
  <div class="scroll"><table><thead><tr><th>Class</th><th>Teacher</th>${AREAS.map(a=>`<th>${a.n}</th>`).join("")}</tr></thead><tbody>`;
  classList().forEach(c=>{const g=L.filter(l=>l.cls===c&&l.scores.length>1);
    h+=`<tr><td><b>${c}</b> (${L.filter(l=>l.cls===c).length})</td><td>${esc(TEACH[c]||"")}</td>${AREAS.map(a=>{
      if(!g.length)return "<td>—</td>";
      const d=avg(g.map(l=>last(l)[a.k]))-avg(g.map(l=>first(l)[a.k]));
      return `<td><b style="color:var(${d>0.05?'--good':d<-0.05?'--warn':'--muted'})">${d>0?'+':''}${f1(d)}</b></td>`}).join("")}</tr>`});
  h+=`</tbody></table></div><div class="note tip">Each class is small, so one child can swing these numbers. Compare several terms before drawing conclusions about teaching.</div></div>
  <div class="panel"><h2>Teacher and director agreement</h2><p class="muted">How closely the teacher and the director score the same child on the same question. This shows how consistently the two judge, not how well a class is doing.</p>
  <div class="scroll"><table><thead><tr><th>Class</th><th>Teacher</th><th>Questions scored by both</th><th>Average gap</th><th>Within 1 point</th></tr></thead><tbody>`;
  classList().forEach(c=>{const ids=new Set(L.filter(l=>l.cls===c).map(l=>l.id)),gaps=AGR.filter(r=>ids.has(r.learner_id)).map(r=>r.gap);
    h+=`<tr><td><b>${c}</b></td><td>${esc(TEACH[c]||"")}</td><td>${gaps.length}</td><td>${gaps.length?f1(avg(gaps)):"—"}</td><td>${gaps.length?Math.round(100*gaps.filter(x=>x<=1).length/gaps.length)+"%":"—"}</td></tr>`});
  return h+`</tbody></table></div><div class="note tip">A big or steady gap is a prompt to meet and agree what each score means, for example by scoring a few children together.</div></div>`;
}
function bindTeach(){
  document.querySelectorAll("[data-rv]").forEach(b=>b.onclick=async()=>{
    const r=TD.todo[+b.dataset.rv],reason=($("rvr"+b.dataset.rv).value||"").trim();
    if(!reason){S.err="Write what was agreed before recording the review.";render();return}
    if(S.saving)return;S.saving=true;
    try{await run(sb.from("score_reviews").insert({learner_id:r.learner_id,term_id:r.term_id,competency_id:r.competency_id,reason,reviewed_by:ME.id}));S.err="";await loadTeachData();render()}
    catch(e){fail(e)}finally{S.saving=false}});
  document.querySelectorAll("[data-open]").forEach(b=>b.onclick=()=>{S.sel=b.dataset.open;S.view="profile";S.err="";render()});
}

/* ---------- data backup (director) ---------- */
// Supabase's free plan keeps no backups, so the director downloads one here, every week. The date of the last one is
// kept in matan_settings (key last_backup), so the reminder is the same on every computer; this computer's own date
// is the fallback when migration 12 is missing.
// The file holds every record, including health information, so it is locked with a password (AES-256-GCM, key from
// PBKDF2-SHA256). SQL/backup/make-restore.py opens it and turns it into a restore file for a new database.
// Every table, with a sort order that is unique, so reading in pages of 1,000 never skips or repeats a row.
const BK_TABLES=[["staff",["id"]],["classes",["id"]],["learners",["id"]],["guardians",["id"]],["learning_areas",["id"]],["terms",["id"]],["competencies",["id"]],
 ["question_variants",["id"]],["assessment_records",["id"]],["teacher_notes",["id"]],["attendance",["learner_id","day"]],["ai_insights",["id"]],["audit_log",["id"]],
 ["parent_messages",["id"]],["follow_up_actions",["id"]],["score_reviews",["id"]],["learner_consents",["id"]],["learner_support_profiles",["learner_id"]],
 ["learner_health_notes",["learner_id"]],["learner_needs",["id"]],["learner_accommodations",["id"]],["learner_goals",["id"]],["goal_progress",["id"]],
 ["learner_questions",["id"]],["learner_question_records",["id"]],["staff_attendance",["id"]],["learner_tiers",["learner_id"]],["learner_reports",["learner_id"]],
 ["curriculum_items",["id"]],["curriculum_coverage",["id"]],["check_records",["id"]],["assessment_notes",["id"]],["report_comments",["learner_id","term_id"]]];
const BK={busy:false,msg:"",err:"",done:""};
const BK_DAYS=7;
const lastBackup=()=>{let here="";try{here=localStorage.getItem("matan_last_backup")||""}catch(e){}
  const all=BKLAST&&BKLAST.at||"";return all&&(!here||all>here)?all:here};
const lastBackupBy=()=>BKLAST&&BKLAST.at===lastBackup()&&BKLAST.by?BKLAST.by:"";
const backupDue=()=>{const d=lastBackup();return !d||daysSince(d)>=BK_DAYS};
async function bkRead(t,ord){
  let out=[],i=0;
  for(;;){let q=sb.from(t).select("*");ord.forEach(o=>{q=q.order(o)});const d=await run(q.range(i,i+999));out=out.concat(d);if(d.length<1000)return out;i+=1000}
}
function backupPanel(){
  if(!isHead())return "";
  const d=lastBackup();
  return `<div class="panel" id="backup"><h2>Data backup</h2>
  <p class="muted" style="margin-top:0">Supabase’s free plan keeps <b>no backups</b>. If the database is lost or damaged, this file is the only copy of the children’s records. Download one <b>every week</b> (Friday afternoon is a good time), and before any big change.</p>
  <ul class="muted" style="margin:0 0 10px 18px;padding:0">
   <li>The file holds every child’s records, including health information, so it is locked with a password you choose here.</li>
   <li>Keep the password somewhere safe and separate from the file. <b>Without it the backup cannot be opened, by anyone.</b></li>
   <li>Keep the file on the school computer or a USB stick that is locked away. Never send it by WhatsApp or email. Delete old copies you no longer need.</li></ul>
  <p style="margin:0 0 8px">${d?`Last backup: <b>${esc(fmtDate(d))}</b>${lastBackupBy()?" by "+esc(lastBackupBy()):""}${backupDue()?' <span class="tag warn">due</span>':""}`:'<span class="tag warn">No backup downloaded yet</span>'}</p>
  <div class="facts" style="max-width:560px;margin:0 0 10px">
   <label class="muted">Backup password (at least 10 characters)<br><input type="password" id="bk_pw" autocomplete="new-password" style="width:100%"></label>
   <label class="muted">Type it again<br><input type="password" id="bk_pw2" autocomplete="new-password" style="width:100%"></label></div>
  <button class="primary" id="bk_go" ${BK.busy?"disabled":""}>${BK.busy?"Making the backup…":"Download a locked backup"}</button>
  ${BK.msg?`<p class="muted" role="status">${esc(BK.msg)}</p>`:""}${BK.err?`<div class="note watch" role="alert">${esc(BK.err)}</div>`:""}${BK.done?`<div class="note good" role="status">${esc(BK.done)}</div>`:""}</div>`;
}
function bkShow(){const p=$("backup");if(p){p.outerHTML=backupPanel();bindBackup()}}
function bindBackup(){
  const b=$("bk_go");if(!b)return;
  b.onclick=async()=>{
    const pw=$("bk_pw").value,pw2=$("bk_pw2").value;
    BK.err="";BK.done="";
    if(pw.length<10){BK.err="Choose a password of at least 10 characters.";bkShow();return}
    if(pw!==pw2){BK.err="The two passwords are not the same. Type them again.";bkShow();return}
    if(BK.busy)return;BK.busy=true;BK.msg="Reading the records…";bkShow();
    try{
      const tables={},counts={};
      for(const [t,ord] of BK_TABLES.concat(PRIV_OK?[["matan_settings",["key"]],["erasure_log",["id"]]]:[],EXAM_OK?[["exams",["id"]],["exam_items",["id"]]]:[])){BK.msg=`Reading ${t.replace(/_/g," ")}…`;bkShow();tables[t]=await bkRead(t,ord);counts[t]=tables[t].length}
      BK.msg="Locking the file…";bkShow();
      const made=new Date().toISOString(),enc=new TextEncoder();
      const plain=enc.encode(JSON.stringify({format:"matan-backup",version:1,made_at:made,made_by:ME.name,tables}));
      const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12)),iterations=310000;
      const base=await crypto.subtle.importKey("raw",enc.encode(pw),"PBKDF2",false,["deriveKey"]);
      const key=await crypto.subtle.deriveKey({name:"PBKDF2",salt,iterations,hash:"SHA-256"},base,{name:"AES-GCM",length:256},false,["encrypt"]);
      const ct=new Uint8Array(await crypto.subtle.encrypt({name:"AES-GCM",iv},key,plain));
      const b64=u=>{let s="";for(let i=0;i<u.length;i+=32768)s+=String.fromCharCode.apply(null,u.subarray(i,i+32768));return btoa(s)};
      // Only the table sizes are readable without the password, so the file can be checked without opening it.
      const file={format:"matan-backup-locked",version:1,made_at:made,cipher:"AES-256-GCM",kdf:"PBKDF2-SHA256",iterations,salt:b64(salt),iv:b64(iv),counts,data:b64(ct)};
      const name=`matan-backup-${todayStr()}${DEMO?"-DEMO":""}.json`,url=URL.createObjectURL(new Blob([JSON.stringify(file)],{type:"application/json"}));
      const a=document.createElement("a");a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
      if(!DEMO){try{localStorage.setItem("matan_last_backup",made)}catch(e){}
        // remember it for every computer (a failure here does not matter: the file is already saved)
        if(PRIV_OK)try{const v={at:made,by:ME.name};await run(sb.from("matan_settings").upsert({key:"last_backup",value:v,updated_by:ME.id,updated_at:made},{onConflict:"key"}));BKLAST=v}catch(e){}}
      BK.done=`Saved ${name}: ${counts.learners} learners, ${counts.assessment_records} assessment records, ${counts.attendance} attendance marks. Move it from Downloads to a safe place now.`;
    }catch(e){BK.err="The backup could not be made: "+((e&&e.message)||e)+". Nothing was saved. Please try again."}
    finally{BK.busy=false;BK.msg="";bkShow();const p1=$("bk_pw");if(p1)p1.value=""}
  };
}

/* ---------- exam bank (migration 15) ---------- */
// An exam is made for one class and term from the sub-strands ticked as taught, filled with questions from the
// question bank, written by the teacher (or drafted by the AI, step C), and approved by the director or senior
// teacher. Only End-of-term exams count for the report card. Nothing about a child is in an exam.
const KIND={opener:"Opener",mid:"Mid-term",end:"End-of-term"},EXST={draft:"Draft",submitted:"Waiting for approval",approved:"Approved",archived:"Archived"};
const EX={loaded:false,list:[],items:{},mode:"list",open:null,cls:"",allTerms:false,msg:"",err:"",
  form:{cls:"",kind:"mid",title:"",per:1,old:false,bank:true,instr:"",pick:{}}};
const tierC=c=>L.filter(l=>l.cls===c&&l.tier&&l.tier.confirmed==="C");
// once children have been assessed on an exam it is locked, so every child answered the same questions
const exUsed=e=>!!(EXR[e.id]&&EXR[e.id].length);
const canEditExam=e=>!!e&&!exUsed(e)&&(isAdmin()||(e.created_by===ME.id&&(e.status==="draft"||e.status==="submitted")));
// results: each child's average per area (0 to 5, leaving out NA and DA), teacher scores; the director's are shown when there are no teacher scores
// open an exam's page with its Results unfolded, and scroll to them
function openExamResults(id){
  EX.open=id;EX.mode="edit";delete EX.items[id];delete EXR[id];EX.resOpen=id;EX.resScroll=true;EX.msg="";EX.err="";S.view="exams";S.err="";render();
}
function exResults(e){
  const rows=EXR[e.id];if(!rows)return `<p class="muted">Loading the results…</p>`;
  const its=EX.items[e.id]||[],as=exAreas(e,its),A=AR(e.cls),kids=L.filter(l=>l.cls===e.cls);
  if(!rows.length)return `<p class="muted" style="margin:0">No child has been assessed on this exam yet.</p>`;
  const areaOf=r=>{const i=its.find(x=>x.id===r.exam_item_id);return i?i.area:(COMP[r.competency_id]||{}).a};
  const cellOf=(l,a)=>{const mine=rows.filter(r=>r.learner_id===l.id&&exLive(rows,r)&&areaOf(r)===a);
    const pick=mine.some(r=>r.rater_role==="teacher")?mine.filter(r=>r.rater_role==="teacher"):mine,v=pick.map(r=>r.score).filter(x=>/^[0-5]$/.test(x)).map(Number);
    return v.length?Math.round(avg(v)):pick.length?"NA":null};
  const tab=kids.map(l=>({l,v:as.map(a=>cellOf(l,a))}));
  const doneN=tab.filter(t=>t.v.every(x=>x!==null)).length,colAvg=k=>{const v=tab.map(t=>t.v[k]).filter(num);return v.length?f1(avg(v)):"—"};
  return `<p class="muted" style="margin:0 0 6px">${doneN} of ${kids.length} children fully assessed. Each cell is the child’s average for that area, from 0 to 5.</p>
   <div class="scroll"><table><thead><tr><th>Learner</th>${as.map(a=>`<th>${esc(A[a].n)}</th>`).join("")}</tr></thead><tbody>
   ${tab.map(t=>`<tr><td>${esc(t.l.name)}${t.l.tier&&t.l.tier.confirmed==="C"?' <span class="tag">Tier C</span>':""}</td>${t.v.map(x=>`<td>${x===null?'<span class="muted">—</span>':num(x)?cell(x):x}</td>`).join("")}</tr>`).join("")}
   <tr class="tot"><td><b>Class average</b></td>${as.map((_,k)=>`<td><b>${colAvg(k)}</b></td>`).join("")}</tr></tbody></table></div>`;
}
async function loadExamList(){
  return await run(sb.from("exams").select("id,cls,term_id,kind,title,instructions,status,created_by,approved_by,approved_at,created_at,updated_at").order("created_at",{ascending:false}).range(0,999));
}
async function loadExams(){EX.list=await loadExamList();EX.loaded=true}
async function loadExamItems(id){
  EX.items[id]=await run(sb.from("exam_items").select("id,exam_id,sort,area,curriculum_item_id,competency_id,variant_id,shown,prompt,look_for,touch,source"+(ADAPT_OK?",adapted,adapted_look_for":"")).eq("exam_id",id).order("sort"));
}
// sub-strands ticked as taught for a class (this term, or every term)
const ciById=id=>CI.find(i=>i.id===id);
const allItems=c=>CIDONE?CI.filter(i=>i.cls===c):[];
const taughtWhen=i=>!COVR[i.id]?"":COVR[i.id].term_id===CURID?"now":"earlier";
// the approved bank question that best fits a sub-strand (shared words), not already used in this exam
function bankMatch(c,item,used){
  const words=t=>new Set(String(t||"").toLowerCase().match(/[a-z]{4,}/g)||[]),want=words(item.name+" "+(item.strand||""));
  let best=null,score=0;
  QA(c,item.area).forEach(q=>{if(used.has(q.va))return;const have=words(q.sub+" "+q.st+" "+q.l+" "+q.a);let n=0;want.forEach(w=>{if(have.has(w))n++});
    if(String(q.sub||"").startsWith(item.code.split(".").slice(0,2).join(".")+" "))n+=1;if(n>score){score=n;best=q}});
  return score>=1?best:null;
}
function examsView(){
  if(!EXAM_OK)return `<div class="panel"><h2>Exams</h2><div class="note watch">Run <b>SQL/Migration 15 exam bank</b> in Supabase to turn on the exam bank.</div></div>`;
  if(!EX.loaded)return `<p class="muted">Loading exams…</p>`;
  if(EX.mode==="new")return examNewView();
  if(EX.mode==="edit"&&EX.open)return examEditView();
  if(EX.mode==="marks"&&EX.open)return markView();
  const vis=visCls(),c=EX.cls=vis.includes(EX.cls)?EX.cls:(vis[0]||"");
  const mine=EX.list.filter(e=>e.cls===c&&(EX.allTerms||e.term_id===CURID||e.status==="approved"));
  const card=e=>`<div class="areaRow"><span style="flex:1;min-width:220px"><b>${esc(e.title)}</b><br><span class="muted">${esc(KIND[e.kind])} · ${esc(TERMID[e.term_id]||"")} · by ${esc(STAFF[e.created_by]||"a staff member")}</span></span>
    <span class="tag ${e.status==="approved"?"ok":e.status==="submitted"?"warn":""}">${esc(EXST[e.status])}</span> <button class="ghost" data-exopen="${e.id}">Open</button></div>`;
  const group=(st,title)=>{const g=mine.filter(e=>e.status===st);return g.length?`<h3 style="margin:16px 0 4px">${title} (${g.length})</h3>${g.map(card).join("")}`:""};
  return `<div class="panel"><h2>Exams</h2>
   <p class="muted" style="margin-top:0">Make one exam for the whole class from the sub-strands ticked as taught. Teachers make drafts; the director or senior teacher approves them, and approved exams stay here for reuse. Only <b>End-of-term</b> exams count for the report card.</p>
   <div class="tools">${vis.map(x=>`<button class="chip" data-exc="${x}" aria-pressed="${c===x}">${x} · ${esc(TEACH[x]||"")}</button>`).join("")}
    <label class="muted"><input type="checkbox" id="ex_all" ${EX.allTerms?"checked":""}> Show drafts from earlier terms</label></div>
   ${c?`<button class="primary" id="ex_new" style="margin-top:0">New exam for ${esc(c)}</button>`:""}
   ${EX.msg?`<div class="note good" role="status">${esc(EX.msg)}</div>`:""}${EX.err?`<div class="note watch" role="alert">${esc(EX.err)}</div>`:""}
   ${group("submitted","Waiting for approval")}${group("draft","Drafts")}${group("approved","Approved (the exam bank)")}${group("archived","Archived")}
   ${mine.length?"":`<p class="muted">No exams for ${esc(c)} yet.</p>`}</div>`;
}
function examNewView(){
  const f=EX.form,vis=visCls();if(!vis.includes(f.cls))f.cls=EX.cls||vis[0];
  if(!CIDONE)return `<p class="muted">Loading the curriculum…</p>`;
  if(f.fresh){f.fresh=false;allItems(f.cls).filter(i=>taughtWhen(i)).forEach(i=>{f.pick[i.id]=true})}
  const A=AR(f.cls);
  const def=`${f.cls} ${KIND[f.kind]} ${CUR}`;
  return `<div class="panel"><h2>New exam</h2>
   <div class="tools"><span class="muted">Class</span>${vis.map(x=>`<button class="chip" data-exfc="${x}" aria-pressed="${f.cls===x}">${x}</button>`).join("")}</div>
   <div class="tools"><span class="muted">Type</span>${Object.keys(KIND).map(k=>`<button class="chip" data-exfk="${k}" aria-pressed="${f.kind===k}">${KIND[k]}</button>`).join("")}</div>
   <p><label class="muted">Title<br><input type="text" id="exf_title" value="${esc(f.title||def)}" style="width:100%;max-width:420px"></label></p>
   <h3 style="margin:14px 0 4px">What the exam covers</h3>
   <p class="muted" style="margin:0 0 6px">Tick any sub-strands. Those ticked as taught on the Curriculum page are marked, so it is easy to test what was taught.</p>
   <div class="tools" style="margin-bottom:8px"><span class="muted">Every subject:</span> <button class="ghost" id="exf_taught">Tick all taught</button> <button class="ghost" id="exf_alltick">Tick all</button> <button class="ghost" id="exf_none">Clear</button>
    <label class="muted"><input type="checkbox" id="exf_only" ${f.only?"checked":""}> Show only taught</label></div>
   ${(()=>{const fa=A.some(a=>a.k===f.atab)?f.atab:A[0].k,tk=a=>allItems(f.cls).filter(i=>i.area===a.k&&f.pick[i.id]).length;
     const a=A.find(x=>x.k===fa),all=allItems(f.cls).filter(i=>i.area===a.k),taught=all.filter(i=>taughtWhen(i)),show=f.only&&taught.length?taught:all;
     return `<div class="tabs" aria-label="Subjects">${A.map(x=>`<button class="tab" data-exft="${x.k}" aria-selected="${x.k===fa}">${esc(x.n)} · ${tk(x)}</button>`).join("")}</div>
     <div class="exarea"><h4 style="margin:0 0 4px">${esc(a.full)} <span class="muted">· ${taught.length} of ${all.length} taught · ${tk(a)} ticked</span></h4>
      <p class="tools" style="margin:0 0 6px"><button class="ghost sm" data-exfa="taught">Tick taught in ${esc(a.n)}</button> <button class="ghost sm" data-exfa="all">Tick all in ${esc(a.n)}</button> <button class="ghost sm" data-exfa="none">Clear ${esc(a.n)}</button></p>
      ${f.only&&!taught.length?`<p class="muted" style="margin:0 0 4px">Nothing in ${esc(a.n)} is ticked as taught on the Curriculum page yet, so all ${all.length} are shown.</p>`:""}
      ${show.length?show.map(i=>{const tw=taughtWhen(i);return `<label class="acc" style="display:flex;gap:8px;padding:3px 0"><input type="checkbox" data-expick="${i.id}" ${f.pick[i.id]?"checked":""}><span><b>${esc(i.code)}</b> ${esc(i.name)} ${tw==="now"?'<span class="tag ok">Taught this term</span>':tw==="earlier"?'<span class="tag">Taught earlier</span>':""}</span></label>`}).join("")
      :`<p class="muted" style="margin:0">Nothing ticked as taught here yet. Untick “Show only taught” to choose from all ${all.length}.</p>`}</div>
     ${(()=>{const none=A.filter(x=>!tk(x));return `<p style="margin:8px 0 0"><b>This exam will cover:</b> ${A.map(x=>`${esc(x.n)} ${tk(x)}`).join(" · ")}</p>`+(none.length&&none.length<A.length?`<div class="note tip">${none.map(x=>esc(x.n)).join(", ")} ${none.length===1?"has":"have"} nothing ticked, so the exam will have no questions there. Open ${none.length===1?"its tab":"their tabs"} to tick sub-strands (you can also add them later in the exam).</div>`:"")})()}`})()}
   ${(()=>{const n=allItems(f.cls).filter(i=>f.pick[i.id]&&!taughtWhen(i)).length;return n?`<div class="note tip">${n} ticked sub-strand${n===1?" has":"s have"} not been marked as taught yet. That is allowed: check the children have learned ${n===1?"it":"them"}.</div>`:""})()}
   <p style="margin:12px 0 0"><label class="muted">Questions per sub-strand <select id="exf_per">${[1,2,3].map(n=>`<option ${f.per===n?"selected":""}>${n}</option>`).join("")}</select></label>
    <label class="muted" style="margin-left:12px"><input type="checkbox" id="exf_bank" ${f.bank?"checked":""}> Use matching approved questions from the question bank</label></p>
   <p style="margin:10px 0 0"><label class="muted">Instructions for the AI (optional)<br><textarea id="exf_instr" rows="2" style="width:100%;max-width:640px" placeholder="For example: simple words, use real objects, include 2 counting questions">${esc(f.instr||"")}</textarea></label></p>
   <p style="margin:6px 0 0"><label class="muted"><input type="checkbox" id="exf_ai" ${f.ai!==false?"checked":""}> Fill the questions with no bank match using AI straight away${ADAPT_OK&&tierC(f.cls).length?", with adapted versions for Tier C":""}</label></p>
   <p class="muted" style="margin:4px 0 0">You can also write or change any question yourself afterwards. The AI never sees anything about a child.</p>
   <p><button class="primary" id="exf_go" ${Object.values(f.pick).some(Boolean)?"":"disabled"}>Create the exam</button> <button class="ghost" id="exf_cancel">Cancel</button></p>
   ${EX.err?`<div class="note watch" role="alert">${esc(EX.err)}</div>`:""}</div>`;
}
function examEditView(){
  const e=EX.list.find(x=>x.id===EX.open);if(!e)return `<p class="muted">This exam was not found.</p>`;
  const its=EX.items[e.id];if(!its)return `<p class="muted">Loading the questions…</p>`;
  const ed=canEditExam(e),A=AR(e.cls),empty=its.filter(i=>!String(i.prompt||"").trim()).length;
  const sub=i=>{const c=ciById(i.curriculum_item_id);return c?`${c.code} ${c.name}`:""};
  const q=(i,n)=>`<div class="exq" data-exi="${i.id}"><div class="exq-h"><b>Question ${n}</b> <span class="muted">${esc(sub(i))}</span> <span class="tag">${i.source==="bank"?"Question bank":i.source==="ai"?"AI draft":"Written by staff"}</span>
     ${ed?`<span style="margin-left:auto;white-space:nowrap"><button class="ghost sm" data-exup="${i.id}" aria-label="Move up">↑</button> <button class="ghost sm" data-exdn="${i.id}" aria-label="Move down">↓</button> <button class="ghost sm" data-exrm="${i.id}">Remove</button></span>`:""}</div>
    ${ed?`<div class="exq-f"><label class="muted">Picture<br><input type="text" data-exs="${i.id}" value="${esc(i.shown||"")}" maxlength="40" style="width:6em" placeholder="e.g. 🍎"></label>
     <label class="muted" style="flex:1;min-width:220px">Question (what the teacher says)<br><textarea data-exp="${i.id}" rows="2" style="width:100%">${esc(i.prompt||"")}</textarea></label>
     <label class="muted" style="flex:1;min-width:200px">Look for<br><textarea data-exl="${i.id}" rows="2" style="width:100%">${esc(i.look_for||"")}</textarea></label></div>
     ${ADAPT_OK?`<details class="exadp" ${i.adapted?"open":""}><summary>Adapted version for Tier C children${i.adapted?" ✓":""}</summary><div class="exq-f">
       <label class="muted" style="flex:1;min-width:220px">Adapted question (simpler words, real objects or touch)<br><textarea data-exa="${i.id}" rows="2" style="width:100%" placeholder="For example: Give the child 3 real bottle tops. Ask: How many are there?">${esc(i.adapted||"")}</textarea></label>
       <label class="muted" style="flex:1;min-width:200px">Look for<br><textarea data-exal="${i.id}" rows="2" style="width:100%">${esc(i.adapted_look_for||"")}</textarea></label></div></details>`:""}
     ${QA(e.cls,i.area).length?`<label class="muted">Swap for a bank question <select data-exswap="${i.id}"><option value="">Choose…</option>${QA(e.cls,i.area).map(b=>`<option value="${b.va}">${esc((b.sub?b.sub+": ":"")+b.a).slice(0,110)}</option>`).join("")}</select></label>`:""}`
     :`<p style="margin:4px 0"><span class="big-sm">${esc(i.shown||"")}</span> ${esc(i.prompt||"")}</p>${i.look_for?`<p class="muted" style="margin:0">Look for: ${esc(i.look_for)}</p>`:""}${i.adapted?`<p style="margin:4px 0 0"><span class="tag">Tier C</span> ${esc(i.adapted)}${i.adapted_look_for?` <span class="muted">· Look for: ${esc(i.adapted_look_for)}</span>`:""}</p>`:""}`}</div>`;
  const num={};A.forEach(a=>its.filter(i=>i.area===a.k).forEach(i=>{num[i.id]=Object.keys(num).length+1}));
  const cnt=k=>its.filter(i=>i.area===k).length,at=EX.atab&&EX.atab[e.id]!=null?EX.atab[e.id]:(A.find(a=>cnt(a.k))||A[0]).k;
  const etabs=`<div class="tabs" aria-label="Subjects">${A.map(a=>`<button class="tab" data-exat="${a.k}" aria-selected="${at===a.k}">${esc(a.n)} (${cnt(a.k)})</button>`).join("")}<button class="tab" data-exat="all" aria-selected="${at==="all"}">All subjects (${its.length})</button></div>`;
  const body=etabs+A.filter(a=>at==="all"||a.k===at).map(a=>{const g=its.filter(i=>i.area===a.k),inEx=new Set(g.map(i=>i.curriculum_item_id).filter(Boolean)),rk=i=>inEx.has(i.id)?0:taughtWhen(i)?1:2;
    const subs=[...new Set([...inEx,...allItems(e.cls).filter(i=>i.area===a.k).sort((x,y)=>rk(x)-rk(y)).map(i=>i.id)])];
    const missT=allItems(e.cls).filter(i=>i.area===a.k&&taughtWhen(i)&&!inEx.has(i.id)).length;
    return g.length||ed||at!=="all"?`<h3 style="margin:18px 0 6px">${esc(a.full)} <span class="muted">(${g.length})</span></h3>${g.map(i=>q(i,num[i.id])).join("")}
     ${!g.length?`<p class="muted" style="margin:0 0 6px">No questions for ${esc(a.n)} yet.${ed?" Add some below, then press “Fill … with AI” above, or write them yourself.":""}</p>`:""}
     ${ed&&missT?`<p style="margin:6px 0 0"><button class="primary" data-exaddall="${a.k}">Add a question for each taught ${esc(a.n)} sub-strand (${missT})</button></p>`:""}
     ${ed&&subs.length?`<p style="margin:4px 0 0"><select data-exaddsub="${a.k}">${subs.map(id=>{const c=ciById(id),tw=c&&taughtWhen(c);return `<option value="${id}">${esc(sub({curriculum_item_id:id}))}${inEx.has(id)?"":tw==="now"?" (taught this term)":tw==="earlier"?" (taught earlier)":""}</option>`}).join("")}</select> <button class="ghost" data-exadd="${a.k}">Add a question</button></p>`:""}`:""}).join("");
  const admin=isAdmin(),mineE=e.created_by===ME.id;
  return `<div class="panel"><p style="margin:0"><button class="ghost" id="ex_back">Back to exams</button></p>
   <h2 style="margin:10px 0 2px">${esc(e.title)}</h2>
   <p class="muted" style="margin:0">${esc(e.cls)} · ${esc(KIND[e.kind])} · ${esc(TERMID[e.term_id]||"")} · ${its.length} question${its.length===1?"":"s"} · made by ${esc(STAFF[e.created_by]||"a staff member")}
    · <span class="tag ${e.status==="approved"?"ok":e.status==="submitted"?"warn":""}">${esc(EXST[e.status])}</span>${e.approved_by?` by ${esc(STAFF[e.approved_by]||"")}`:""}</p>
   ${e.kind==="end"?`<p class="muted" style="margin:6px 0 0">End-of-term: the scores from this exam go on the report card.</p>`:`<p class="muted" style="margin:6px 0 0">${esc(KIND[e.kind])}: the scores show in the results below, not on the report card.</p>`}
   ${e.status==="approved"&&e.term_id===CURID?`<p style="margin:8px 0 0"><button class="primary" id="ex_assess">Assess ${esc(e.cls)} with this exam</button> <button class="primary" id="ex_marks">Mark sheet (type marks from paper)</button></p>`:""}
   ${exUsed(e)?`<div class="note tip">Children have been assessed on this exam, so its questions are locked: every child answers the same exam. To change it, make a copy.</div>`:""}
   ${e.status==="approved"||e.status==="archived"?`<details class="panel" id="ex_results" style="margin:12px 0 0" ${exUsed(e)||EX.resOpen===e.id?"open":""}><summary><b>Results</b></summary>${exResults(e)}</details>`:""}
   ${(()=>{const tc=tierC(e.cls),ad=its.filter(i=>String(i.adapted||"").trim()).length;
     if(!ADAPT_OK)return tc.length?`<div class="note watch">${tc.length} child${tc.length===1?"":"ren"} in ${esc(e.cls)} ${tc.length===1?"is":"are"} in Tier C. To give them an adapted version of each question, run <b>SQL/Migration 15 exam bank</b> again in Supabase.</div>`:"";
     return tc.length?`<div class="note ${ad<its.length?"tip":"good"}"><b>${tc.length} child${tc.length===1?"":"ren"} in Tier C</b> (${tc.map(l=>esc(l.name.split(" ")[0])).join(", ")}). Adapted versions written: <b>${ad} of ${its.length}</b>. Open “Adapted version for Tier C children” under a question to write one. When a Tier C child is assessed, the adapted version is shown; where there is none, the normal question is shown.</div>`:""})()}
   ${ed?(()=>{const tc=ADAPT_OK?tierC(e.cls).length:0,noAd=its.filter(i=>!String(i.adapted||"").trim()).length;
     return `<div class="exai"><h3 style="margin:0 0 6px">Exam helper (AI)</h3>
      <label class="muted">Instructions for the AI (kept with the exam)<br><textarea id="exi_instr" rows="2" style="width:100%" placeholder="For example: simple words, use real objects, include 2 counting questions">${esc(e.instructions||"")}</textarea></label>
      <p style="margin:6px 0">${empty?`<button class="primary" id="exi_fill" ${EX.ai?"disabled":""}>Fill the ${empty} empty question${empty===1?"":"s"} with AI</button>`:""}
       ${tc&&noAd?`${empty?`<label class="muted"><input type="checkbox" id="exi_ad" ${EX.adOn!==false?"checked":""}> Also write adapted versions for Tier C</label>`:`<button class="ghost" id="exi_adonly" ${EX.ai?"disabled":""}>Write the ${noAd} missing Tier C adapted version${noAd===1?"":"s"} with AI</button>`}`:""}</p>
      <p style="margin:6px 0;display:flex;gap:8px;flex-wrap:wrap"><input type="text" id="exi_ask" placeholder="Ask for a change, e.g. Make question 3 easier" style="flex:1;min-width:220px"> <button class="ghost" id="exi_rev" ${EX.ai||!its.length?"disabled":""}>Ask the AI</button></p>
      ${EX.ai?`<p class="toast" role="status">${esc(EX.ai)}</p>`:""}
      <p class="muted" style="margin:4px 0 0">The AI only sees the curriculum sub-strands, the questions and your instructions, never anything about a child. Read every question before sending the exam for approval.</p></div>`})():""}
   ${empty?`<div class="note tip">${empty} question${empty===1?" is":"s are"} still empty. Write ${empty===1?"it":"them"} (or remove ${empty===1?"it":"them"}) before sending for approval.</div>`:""}
   ${EX.msg?`<div class="note good" role="status">${esc(EX.msg)}</div>`:""}${EX.err?`<div class="note watch" role="alert">${esc(EX.err)}</div>`:""}
   ${body}
   <div class="exbar">${ed?`<button class="primary" id="ex_save">Save changes</button>`:""}
    ${mineE&&e.status==="draft"?`<button class="primary" id="ex_submit">Send for approval</button>`:""}
    ${admin&&(e.status==="draft"||e.status==="submitted")?`<button class="primary" id="ex_approve">Approve</button>`:""}
    ${admin&&(e.status==="submitted"||(e.status==="approved"&&!exUsed(e)))?`<button class="ghost" id="ex_return">Send back to draft</button>`:""}
    ${admin&&e.status==="approved"?`<button class="ghost" id="ex_archive">Archive</button>`:""}
    ${admin&&e.status==="archived"?`<button class="ghost" id="ex_unarchive">Bring back to the bank</button>`:""}
    ${e.status==="approved"||e.status==="archived"?`<button class="ghost" id="ex_copy">Make a copy for ${esc(CUR)}</button>`:""}
    <button class="ghost" id="ex_print">Print the full exam (all subjects)</button>
    ${(admin||mineE)&&e.status==="draft"&&!exUsed(e)?`<button class="ghost" id="ex_delete">Delete draft</button>`:""}</div></div>`;
}
// keep what was typed before the page is redrawn
// The exam helper (api/ai-exam.js). It gets the class, the learning areas, the sub-strands, the questions' own text
// and the teacher's instructions: never anything about a child.
async function aiExamCall(body){
  const {data}=await sb.auth.getSession();
  const r=await fetch((CFG.API_URL||"")+"/api/ai-exam",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+(data&&data.session?data.session.access_token:"")},body:JSON.stringify(body)});
  let j={};try{j=await r.json()}catch(x){}
  if(!r.ok)throw new Error(j.error||"The exam helper did not answer ("+r.status+"). Check that api/ai-exam.js is deployed on Vercel.");
  return j;
}
const exToAI=(e,i,n,need)=>{const c=ciById(i.curriculum_item_id);return {id:n,area:AR(e.cls)[i.area].full,sub_strand:c?c.code+" "+c.name:"",strand:c?c.strand||"":"",
  shown:i.shown||"",prompt:i.prompt||"",look_for:i.look_for||"",adapted:i.adapted||"",adapted_look_for:i.adapted_look_for||"",need_adapted:!!need}};
function exInstr(e){const t=$("exi_instr");if(t)e.instructions=t.value.trim();return e.instructions||""}
async function exAiFill(e,withAdapted){
  exGrab();const its=EX.items[e.id],ins=exInstr(e);
  const todo=its.map((i,k)=>({i,n:k+1})).filter(x=>!String(x.i.prompt||"").trim()||(withAdapted&&!String(x.i.adapted||"").trim()));
  if(!todo.length){EX.msg="Nothing to fill: every question is written.";return}
  let done=0,made=0,ad=0;
  for(let k=0;k<todo.length;k+=10){
    const part=todo.slice(k,k+10);EX.ai=`Writing questions with AI… ${done} of ${todo.length}`;rr();
    const j=await aiExamCall({mode:"draft",class:e.cls,kind:e.kind,instructions:ins,items:part.map(x=>exToAI(e,x.i,x.n,withAdapted&&!String(x.i.adapted||"").trim()))});
    exGrab();
    (j.items||[]).forEach(q=>{const x=part.find(y=>y.n===q.id);if(!x)return;const i=x.i;
      if(!String(i.prompt||"").trim()&&q.prompt){i.prompt=q.prompt;i.look_for=q.look_for||i.look_for||"";i.shown=i.shown||q.shown||"";i.source="ai";made++}
      if(withAdapted&&!String(i.adapted||"").trim()&&q.adapted){i.adapted=q.adapted;i.adapted_look_for=q.adapted_look_for||"";ad++}});
    done+=part.length;
  }
  EX.ai="";rr();await exSaveItems(e);  // redraw first: saving reads the boxes on screen
  EX.msg=`The AI wrote ${made} question${made===1?"":"s"}${withAdapted?` and ${ad} adapted version${ad===1?"":"s"} for Tier C`:""}. Read each one and change anything that does not fit, then save.`;
}
async function exAiRevise(e,ask){
  exGrab();const its=EX.items[e.id],ins=exInstr(e);
  if(!ask){EX.err="Type what the AI should change.";return}
  EX.ai="The AI is changing the exam…";rr();
  const tc=ADAPT_OK&&tierC(e.cls).length>0,all=its.map((i,k)=>exToAI(e,i,k+1,tc));let changed=0,note="";
  for(let k=0;k<all.length;k+=60){
    const j=await aiExamCall({mode:"revise",class:e.cls,kind:e.kind,instructions:(ins?ins+"\n":"")+"Change now: "+ask,items:all.slice(k,k+60)});
    exGrab();
    (j.items||[]).forEach(q=>{const i=its[q.id-1];if(!i)return;
      Object.assign(i,{shown:q.shown||i.shown,prompt:q.prompt,look_for:q.look_for||i.look_for});
      if(tc&&q.adapted){i.adapted=q.adapted;i.adapted_look_for=q.adapted_look_for||i.adapted_look_for}
      if(i.source==="bank"){i.source="ai";i.variant_id=null}else if(i.source!=="ai")i.source="ai";changed++});
    if(j.note)note=j.note;
  }
  EX.ai="";rr();await exSaveItems(e);
  EX.msg=changed?`${note?note+" ":""}${changed} question${changed===1?" was":"s were"} changed. Check ${changed===1?"it":"them"}, then save.`:(note||"The AI did not change anything. Try saying it another way.");
}
function exGrab(){
  const its=EX.open&&EX.items[EX.open];if(!its)return;
  its.forEach(i=>{const g=(a)=>document.querySelector(`[${a}="${i.id}"]`);const s1=g("data-exs"),p1=g("data-exp"),l1=g("data-exl");
    if(s1)i.shown=s1.value.trim();if(p1)i.prompt=p1.value.trim();if(l1)i.look_for=l1.value.trim();
    const a1=g("data-exa"),b1=g("data-exal");if(a1)i.adapted=a1.value.trim();if(b1)i.adapted_look_for=b1.value.trim()});
}
async function exSaveItems(e){
  exGrab();const its=EX.items[e.id];
  // every question needs a learning outcome so its scores can be stored: one per sub-strand for written questions
  for(const i of its)if(!i.competency_id&&i.curriculum_item_id){
    const {data,error}=await sb.rpc("matan_exam_competency",{p_item:i.curriculum_item_id,p_area_id:AID(e.cls,i.area)});if(error)throw error;
    i.competency_id=data;const c=ciById(i.curriculum_item_id);if(!COMP[data])COMP[data]={code:"EX-"+(c?c.code:""),a:i.area,st:c?c.strand||"":""};
  }
  const rows=its.map((i,k)=>({id:i.id,exam_id:e.id,sort:k,area:i.area,curriculum_item_id:i.curriculum_item_id||null,competency_id:i.competency_id||null,
    variant_id:i.variant_id||null,shown:i.shown||null,prompt:i.prompt||"",look_for:i.look_for||null,touch:i.touch||null,source:i.source||"teacher",
    ...(ADAPT_OK?{adapted:i.adapted||null,adapted_look_for:i.adapted_look_for||null}:{})}));
  const had=await run(sb.from("exam_items").select("id").eq("exam_id",e.id));
  const gone=had.map(r=>r.id).filter(id=>!its.some(i=>i.id===id));
  if(gone.length){const {error}=await sb.from("exam_items").delete().in("id",gone);
    if(error)throw error.code==="23503"?new Error("Children have already been assessed on a question you removed, so it cannot be removed. Make a copy of the exam to change it."):error}
  if(rows.length)await run(sb.from("exam_items").upsert(rows,{onConflict:"id"}));
  exInstr(e);await run(sb.from("exams").update({updated_at:new Date().toISOString(),instructions:e.instructions||null}).eq("id",e.id));
}
async function exSetStatus(e,st){
  const ch={status:st,updated_at:new Date().toISOString()};
  if(st==="approved"){ch.approved_by=ME.id;ch.approved_at=new Date().toISOString()}
  if(st==="draft"){ch.approved_by=null;ch.approved_at=null}
  await run(sb.from("exams").update(ch).eq("id",e.id));Object.assign(e,ch);
}
/* ---------- mark sheet: type in the marks from a paper exam ---------- */
// One row per child, one box per question. A child's area is saved when every box in it is filled (0 to 5, NA or DA),
// as the same records the Assessment tab makes. Saved areas show their marks and are locked; corrections are made on the
// child's profile. What is typed but not saved is kept on this device (MK_KEY) until it is saved or cleared.
const MK_KEY="matan_marks_draft";
function mkLoad(id){try{const all=JSON.parse(localStorage.getItem(MK_KEY)||"{}");return (all[ME.id+"|"+id])||{}}catch(e){return {}}}
function mkStore(id,d){try{const all=JSON.parse(localStorage.getItem(MK_KEY)||"{}"),k=ME.id+"|"+id;if(Object.keys(d).length)all[k]=d;else delete all[k];localStorage.setItem(MK_KEY,JSON.stringify(all))}catch(e){}}
const mkVal=t=>{const v=String(t||"").trim().toUpperCase();return v===""?"":/^[0-5]$/.test(v)||v==="NA"||v==="DA"?v:null};
const mkTierC=l=>ADAPT_OK&&l.tier&&l.tier.confirmed==="C";
// Photo mark sheets: one page per learning area, row numbers instead of names, only children with the guardian's AI consent.
const mkPhotoOK=()=>AI_OK;
const mkPhotoKids=e=>L.filter(l=>l.cls===e.cls&&l.aic);
function mkCode(s){let h=2166136261;for(let k=0;k<s.length;k++){h^=s.charCodeAt(k);h=Math.imul(h,16777619)>>>0}
  const A="ACDEFHJKMNPRTUVWXY3479";let o="";for(let k=0;k<4;k++){o+=A[h%A.length];h=Math.floor(h/A.length)}return o}
// as many whole subjects per page as fit (up to 12 question columns), so a normal exam is one page
const MK_COLS=12;
function mkSheets(e){const its=exItems(e),kids=mkPhotoKids(e),qn=i=>its.indexOf(i)+1,pages=[];let cur=null;
  [...new Set(its.map(i=>i.area))].sort((a,b)=>a-b).forEach(a=>{const g=its.filter(i=>i.area===a);
    if(!cur||(cur.items.length&&cur.items.length+g.length>MK_COLS)){cur={areas:[],items:[]};pages.push(cur)}
    cur.areas.push(a);cur.items.push(...g)});
  return pages.map(p=>({...p,area:p.areas[0],columns:p.items.map(i=>"Q"+qn(i)),
    code:mkCode(e.id+"|"+p.areas.join(",")+"|"+kids.map(l=>l.id).join(",")+"|"+p.items.map(i=>i.id).join(","))}))}
const mkSubj=(e,x)=>x.areas.map(a=>AR(e.cls)[a].n).join(", ");
async function mkShrink(file){
  let src;try{src=await createImageBitmap(file,{imageOrientation:"from-image"})}catch(x){
    src=await new Promise((ok,no)=>{const im=new Image();im.onload=()=>ok(im);im.onerror=()=>no(new Error("This file is not a photo the app can open."));im.src=URL.createObjectURL(file)})}
  const w=src.width,h=src.height,k=Math.min(1,2000/Math.max(w,h)),cv=document.createElement("canvas");cv.width=Math.round(w*k);cv.height=Math.round(h*k);
  cv.getContext("2d").drawImage(src,0,0,cv.width,cv.height);   // redrawing also drops the photo's hidden details (place, phone)
  return cv.toDataURL("image/jpeg",0.85).split(",")[1];
}
async function mkPhoto(e,file){
  const kids=mkPhotoKids(e),sheets=mkSheets(e);
  if(!kids.length)throw new Error(`No child in ${e.cls} has the guardian's AI consent recorded, so photos cannot be read. Type the marks instead.`);
  EX.mkBusy="Getting the photo ready…";rr();
  const image=await mkShrink(file);EX.mkPhoto=URL.createObjectURL(file);
  EX.mkBusy="The AI is reading the marks… (about 10 to 30 seconds)";rr();
  const {data}=await sb.auth.getSession();
  const r=await fetch((CFG.API_URL||"")+"/api/ai-marks",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+(data&&data.session?data.session.access_token:"")},
    body:JSON.stringify({image,learner_ids:kids.map(l=>l.id),sheets:sheets.map(x=>({code:x.code,area:mkSubj(e,x),columns:x.columns}))})});
  let j={};try{j=await r.json()}catch(x){}
  if(!r.ok)throw new Error(j.error||"The photo reader did not answer ("+r.status+"). Check that api/ai-marks.js is deployed on Vercel.");
  const sh=sheets.find(x=>x.code===j.sheet_code);
  if(!sh)throw new Error(j.sheet_code?`This photo’s sheet code (${j.sheet_code}) does not match this exam’s photo mark sheet. The class or the exam may have changed since it was printed: print the photo mark sheet again.`:"The AI could not find the sheet code on the photo. Take the photo again, flat and in good light, with the whole sheet showing.");
  const its=exItems(e),d=EX.mk,u=EX.mkU;let filled=0,unsure=0,kept=0,skipped=0;
  (j.rows||[]).forEach(row=>{const l=kids[row.row-1];if(!l)return;const sv=mkSaved(e,its,l);
    sh.items.forEach((i,c)=>{if(sv.done.has(i.area)){skipped++;return}
      const k=l.id+"|"+i.id,v=row.marks[c]||"",was=mkVal(d.v[k]);
      if(was&&was!==v){u[k]="u";kept++;return}            // typed by the teacher already and different: keep theirs, ask to check
      if(!v){if(row.unsure.includes(c)){u[k]="u";unsure++}return}
      d.v[k]=v;filled++;if(row.unsure.includes(c)){u[k]="u";unsure++}else u[k]="ai"})});
  mkStore(e.id,d.v);mkStore(e.id+":u",u);
  EX.msg=`${mkSubj(e,sh)}, sheet ${sh.code}: the AI filled ${filled} box${filled===1?"":"es"} from the photo.`+
    (unsure+kept?` ${unsure+kept} yellow box${unsure+kept===1?" needs":"es need"} checking against the paper: click it and press Enter if it is right, or type the right mark.`:" Check them against the paper, then press Save marks.")+
    (skipped?" Areas already saved were left as they are.":"")+(j.note?" Note from the AI: "+j.note:"");
}

// my saved mark for each question, and which areas are already done (also by the question bank, for End-of-term)
function mkSaved(e,its,l){
  const rows=(EXR[e.id]||[]).filter(r=>r.learner_id===l.id&&r.rater_role===myRole()&&exLive(EXR[e.id],r)),by={},done=new Set();
  rows.forEach(r=>{by[r.exam_item_id]=r.score;const i=its.find(x=>x.id===r.exam_item_id);if(i)done.add(i.area)});
  if(e.kind==="end"&&myRole()==="teacher")l.cur.forEach((v,a)=>{if(v!==null)done.add(a)});
  return {by,done};
}
function markView(){
  const e=EX.list.find(x=>x.id===EX.open);if(!e)return `<p class="muted">This exam was not found.</p>`;
  const its=exItems(e);if(!EX.items[e.id]||!EXR[e.id])return `<p class="muted">Loading the mark sheet…</p>`;
  const A=AR(e.cls),kids=L.filter(l=>l.cls===e.cls),d=EX.mk=EX.mk&&EX.mk.id===e.id?EX.mk:{id:e.id,v:mkLoad(e.id)};
  if(!EX.mkU||EX.mkUid!==e.id){EX.mkU=mkLoad(e.id+":u");EX.mkUid=e.id}const U=EX.mkU;
  const areas=[...new Set(its.map(i=>i.area))].sort((a,b)=>a-b),cols=areas.flatMap(a=>its.filter(i=>i.area===a));
  const qn=i=>its.indexOf(i)+1,who=ME.role==="head"?"the director":"the teacher";
  const head1=areas.map(a=>`<th colspan="${its.filter(i=>i.area===a).length}" class="mk-a">${esc(A[a].n)}</th>`).join("");
  const head2=cols.map(i=>{const c=ciById(i.curriculum_item_id);return `<th class="mk-q" title="${esc((c?c.code+" ":"")+(i.prompt||""))}">Q${qn(i)}</th>`}).join("");
  const body=kids.map((l,r)=>{const sv=mkSaved(e,its,l);
    return `<tr><th scope="row" class="mk-n">${esc(l.name)}${mkTierC(l)?' <span class="tag">Tier C</span>':""}</th>${cols.map((i,c)=>{
      if(sv.done.has(i.area)){const v=sv.by[i.id];return `<td class="mk-done" title="Saved">${v!==undefined?esc(v):"✓"}</td>`}
      const k=l.id+"|"+i.id,v=d.v[k]||"",bad=mkVal(v)===null;
      return `<td><input type="text" class="mk-in${bad?" bad":""}${U[k]==="u"?" mk-u":U[k]==="ai"?" mk-ai":""}" data-mk="${k}" data-r="${r}" data-c="${c}" value="${esc(v)}" maxlength="2" autocomplete="off" aria-label="${esc(l.name)}, question ${qn(i)}"></td>`}).join("")}</tr>`}).join("");
  const typed=Object.values(d.v).filter(x=>String(x).trim()).length;
  const leftOut=e.kind==="end"?[0,1,2,3,4].filter(a=>!areas.includes(a)):[];
  return `<div class="panel"><p style="margin:0"><button class="ghost" id="mk_back">Back to the exam</button></p>
   <h2 style="margin:10px 0 2px">Mark sheet: ${esc(e.title)}</h2>
   <p class="muted" style="margin:0 0 8px">${esc(e.cls)} · ${esc(KIND[e.kind])} · ${its.length} question${its.length===1?"":"s"}. Type each child’s mark from the paper: <b>0 to 5</b>, or <b>N</b> for NA (not asked) or <b>D</b> for DA. The box moves on by itself to the next question; Enter goes down to the next child. The marks are saved as ${who}’s.</p>
   <div class="note tip" style="margin:0 0 8px">An area is saved for a child when all its boxes are filled. Grey boxes are already saved and cannot be changed here: to correct one, use “Correct mine” on the child’s profile.${kids.some(mkTierC)?" Children marked Tier C did the adapted version of each question.":""}</div>
   ${leftOut.length?`<div class="note watch" style="margin:0 0 8px">This exam has no questions for ${leftOut.map(a=>esc(A[a].full)).join(", ")}. Assess ${leftOut.length===1?"that area":"those areas"} on the Assessment tab (the question bank is used), so the report card is complete.</div>`:""}
   ${mkPhotoOK()?(()=>{const pk=mkPhotoKids(e),no=kids.filter(l=>!l.aic);
     return `<div class="note tip mk-photo" style="margin:0 0 8px"><b>Fill from a photo (AI).</b> 1. Print the <b>photo mark sheet</b>: the marks page has numbers instead of names, and a separate class list. 2. Write the marks on it. 3. Take a photo of the marks page here (a long exam has two). The AI fills the boxes; you check them, then save.
      <p class="tools" style="margin:8px 0 0"><label class="primary btnlike${pk.length&&!EX.mkBusy?"":" disabled"}" for="mk_cam">📷 Take or choose a photo</label><input type="file" id="mk_cam" accept="image/*" capture="environment" hidden ${pk.length&&!EX.mkBusy?"":"disabled"}>
       <button class="ghost" id="mk_pprint" ${pk.length?"":"disabled"}>Print the photo mark sheet</button></p>
      ${EX.mkBusy?`<p class="toast" role="status">${esc(EX.mkBusy)}</p>`:""}
      ${EX.mkPhoto?`<p style="margin:8px 0 0"><a href="${EX.mkPhoto}" target="_blank" rel="noopener"><img src="${EX.mkPhoto}" alt="The last photo" class="mk-thumb"></a> <span class="muted">Tap the photo to open it large and compare.</span></p>`:""}
      ${no.length?`<p class="muted" style="margin:6px 0 0">${no.length} child${no.length===1?" has":"ren have"} no AI consent recorded, so ${no.length===1?"is":"are"} not on the photo sheet (${no.map(l=>esc(l.name.split(" ")[0])).join(", ")}): type ${no.length===1?"their":"their"} marks below.</p>`:""}</div>`})():""}
   <div class="tools"><button class="primary" id="mk_save" ${typed?"":"disabled"}>Save marks</button> <button class="ghost" id="mk_print">Print a blank mark sheet (with names)</button> ${typed?`<button class="ghost" id="mk_clear">Clear what is not saved (${typed})</button>`:""}</div>
   ${Object.values(U).some(x=>x==="u")?`<p class="muted" style="margin:0 0 6px"><span class="mk-key mk-u">yellow</span> = check against the paper (click it, press Enter if right) · <span class="mk-key mk-ai">blue</span> = filled from the photo</p>`:Object.keys(U).length?`<p class="muted" style="margin:0 0 6px"><span class="mk-key mk-ai">blue</span> = filled from the photo: check against the paper before saving</p>`:""}
   ${EX.msg?`<div class="note good" role="status">${esc(EX.msg)}</div>`:""}${EX.err?`<div class="note watch" role="alert">${esc(EX.err)}</div>`:""}
   <div class="scroll mk-wrap"><table class="mk"><thead><tr><th rowspan="2" class="mk-n">Learner</th>${head1}</tr><tr>${head2}</tr></thead><tbody>${body||`<tr><td>No learners in ${esc(e.cls)}.</td></tr>`}</tbody></table></div>
   <details style="margin-top:10px"><summary><b>The questions</b></summary>${cols.map(i=>{const c=ciById(i.curriculum_item_id);return `<p style="margin:6px 0"><b>Q${qn(i)}</b> <span class="muted">${esc(A[i.area].n)}${c?" · "+esc(c.code+" "+c.name):""}</span><br>${esc(i.prompt||"")}${i.look_for?` <span class="muted">· Look for: ${esc(i.look_for)}</span>`:""}${i.adapted?`<br><span class="tag">Tier C</span> ${esc(i.adapted)}`:""}</p>`}).join("")}</details></div>`;
}
async function mkSave(e){
  const its=exItems(e),d=EX.mk,kids=L.filter(l=>l.cls===e.cls),at=new Date().toISOString(),areas=[...new Set(its.map(i=>i.area))];
  const problems=[];let nKids=0,nAreas=0,waiting=0;
  const U=EX.mkU||{},open=Object.keys(U).filter(k=>U[k]==="u");
  if(open.length){EX.err=`${open.length} yellow box${open.length===1?" still needs":"es still need"} checking against the paper first: click each one and press Enter if it is right, or type the right mark.`;return}
  for(const l of kids){
    const sv=mkSaved(e,its,l),rows=[];
    for(const a of areas){
      if(sv.done.has(a))continue;
      const g=its.filter(i=>i.area===a),vals=g.map(i=>mkVal(d.v[l.id+"|"+i.id]));
      if(vals.every(v=>v===""))continue;
      const nm=`${l.name.split(" ")[0]}, ${AR(e.cls)[a].n}`;
      if(vals.some(v=>v===null)){problems.push(`${nm}: a mark is not 0 to 5, NA or DA`);continue}
      const empty=vals.filter(v=>v==="").length;if(empty){problems.push(`${nm}: ${empty} box${empty===1?"":"es"} still empty`);continue}
      if(myRole()==="teacher"&&!vals.some(v=>/^[0-5]$/.test(v))){problems.push(`${nm}: every mark is NA or DA, so there is no score`);continue}
      g.forEach((i,k)=>rows.push({id:uuid(),entered_at:at,learner_id:l.id,term_id:CURID,competency_id:i.competency_id,variant_id:i.variant_id||null,rater_id:ME.id,rater_role:myRole(),
        score:vals[k],support_code:"R0",comment:null,...(SUP_OK?{adapted:!!(mkTierC(l)&&String(i.adapted||"").trim())}:{}),exam_id:e.id,exam_item_id:i.id}));
      nAreas++;
    }
    if(!rows.length)continue;
    const kept=await saveOrQueue({table:"assessment_records",op:"insert",rows,label:`${l.name}: ${e.title} marks`});
    if(kept){waiting++;obOverlayScores(l)}else await loadScores(l.id);
    l.loaded=false;nKids++;
    (EXR[e.id]=EXR[e.id]||[]).push(...rows.map(r=>({id:r.id,learner_id:r.learner_id,exam_item_id:r.exam_item_id,competency_id:r.competency_id,score:r.score,rater_role:r.rater_role,rater_id:r.rater_id,revision_of:null})));
    rows.forEach(r=>{const k=r.learner_id+"|"+r.exam_item_id;delete d.v[k];delete U[k]});mkStore(e.id,d.v);mkStore(e.id+":u",U);
  }
  EX.msg=nKids?`Saved ${nAreas} area${nAreas===1?"":"s"} for ${nKids} child${nKids===1?"":"ren"}.${waiting?" No internet: they are kept on this phone and upload by themselves later.":""}`:"";
  EX.err=problems.length?`Not saved yet: ${problems.join("; ")}.`:nKids?"":"Nothing to save: fill every box of an area for a child first.";
}
function printMarkSheet(e){
  const its=exItems(e),A=AR(e.cls),areas=[...new Set(its.map(i=>i.area))].sort((a,b)=>a-b),cols=areas.flatMap(a=>its.filter(i=>i.area===a)),qn=i=>its.indexOf(i)+1;
  const body=`<p style="margin:0 0 6px">${esc(e.cls)} · ${esc(KIND[e.kind])} · ${esc(TERMID[e.term_id]||"")} · write 0 to 5, NA or DA in each box</p>
   <table><thead><tr><th>Learner</th>${areas.map(a=>`<th colspan="${its.filter(i=>i.area===a).length}">${esc(A[a].n)}</th>`).join("")}</tr>
   <tr><th></th>${cols.map(i=>`<th>Q${qn(i)}</th>`).join("")}</tr></thead>
   <tbody>${L.filter(l=>l.cls===e.cls).map(l=>`<tr><td>${esc(l.name)}${mkTierC(l)?" (Tier C)":""}</td>${cols.map(()=>"<td>&nbsp;</td>").join("")}</tr>`).join("")}</tbody></table>
   <p class="sheet-foot">Type the marks into Matan EDU: Exams, open the exam, Mark sheet.</p>`;
  printSheet("Mark sheet: "+e.title,body,true);
}
function printPhotoSheet(e){
  const kids=mkPhotoKids(e),no=L.filter(l=>l.cls===e.cls&&!l.aic),A=AR(e.cls),sheets=mkSheets(e);
  const page=x=>`<div class="ph-page"><div class="ph-top"><div><b>${esc(e.cls)} · ${esc(KIND[e.kind])} · ${esc(mkSubj(e,x))}</b><br><span>Write 0 to 5, NA or DA in each box. Do not write names on this sheet.</span></div><div class="ph-code">Sheet code<br><b>${x.code}</b></div></div>
    <table class="ph"><thead><tr><th>No.</th>${x.items.map((i,c)=>`<th>${x.columns[c]}<br><small>${esc(A[i.area].n)}</small></th>`).join("")}</tr></thead><tbody>${kids.map((l,r)=>`<tr><th>${r+1}</th>${x.columns.map(()=>"<td></td>").join("")}</tr>`).join("")}</tbody></table>
    <p class="sheet-foot">Take a photo of this page in Matan EDU: Exams, open the exam, Mark sheet, Take or choose a photo. Flat, in good light, the whole page showing.</p></div>`;
  const list=`<div class="ph-page"><h2 style="margin:0 0 6px">Class list for the photo mark sheets: ${esc(e.title)}</h2>
    <p style="margin:0 0 8px"><b>Keep this page with the sheets. Do not photograph it.</b> The numbers on the sheets mean:</p>
    <table><tbody>${kids.map((l,r)=>`<tr><td style="width:3em"><b>${r+1}</b></td><td>${esc(l.name)}${mkTierC(l)?" (Tier C: adapted questions)":""}</td></tr>`).join("")}</tbody></table>
    ${no.length?`<p style="margin:10px 0 4px"><b>Not on the photo sheets</b> (no AI consent recorded): mark these children on the blank mark sheet with names and type their marks in.</p><p style="margin:0">${no.map(l=>esc(l.name)).join(", ")}</p>`:""}</div>`;
  printSheet("Photo mark sheet: "+e.title,list+sheets.map(page).join(""),false);
}
function bindMarks(){
  const e=EX.list.find(x=>x.id===EX.open);if(!e)return;
  const on=(id,f)=>{const el=$(id);if(el)el.onclick=f};
  on("mk_back",()=>{EX.mode="edit";EX.msg="";EX.err="";render()});
  on("mk_print",()=>printMarkSheet(e));
  on("mk_pprint",()=>printPhotoSheet(e));
  const cam=$("mk_cam");if(cam)cam.onchange=async()=>{const f=cam.files&&cam.files[0];cam.value="";if(!f||EX.mkBusy)return;EX.msg="";EX.err="";
    try{await mkPhoto(e,f)}catch(er){EX.err=(er&&er.message)||String(er)}finally{EX.mkBusy="";rr()}};
  on("mk_clear",()=>{if(!confirm("Clear every mark typed here that is not saved yet?"))return;EX.mk.v={};EX.mkU={};mkStore(e.id,{});mkStore(e.id+":u",{});EX.msg="";EX.err="";rr()});
  on("mk_save",async()=>{if(S.saving)return;S.saving=true;EX.msg="";EX.err="";
    try{await mkSave(e)}catch(er){EX.err="The marks were not saved: "+((er&&er.message)||er)}finally{S.saving=false;rr()}});
  const ins=[...document.querySelectorAll("[data-mk]")];
  ins.forEach(x=>{
    const ok=()=>{if(EX.mkU[x.dataset.mk]){EX.mkU[x.dataset.mk]="ai";mkStore(e.id+":u",EX.mkU);x.classList.remove("mk-u");x.classList.add("mk-ai")}};
    const next=()=>{const i=ins.indexOf(x),nx=ins[i+1];EX.mkJump=Date.now();if(nx){nx.focus();nx.select()}};
    x.oninput=()=>{let v=x.value.trim().toUpperCase();
      if(v==="A"&&Date.now()-(EX.mkJump||0)<800){x.value="";return}   // the "A" of "NA"/"DA" typed in full after the jump
      if(v==="N")v="NA";else if(v==="D")v="DA";else if(v.length===2&&/^[0-5]$/.test(v[1])&&v[0]!==v[1]&&/^[0-5]$/.test(v[0]))v=v[1];   // typed over a mark
      if(x.value!==v&&(v==="NA"||v==="DA"||v.length===1))x.value=v;
      if(v)EX.mk.v[x.dataset.mk]=v;else delete EX.mk.v[x.dataset.mk];mkStore(e.id,EX.mk.v);ok();
      x.classList.toggle("bad",mkVal(v)===null);const sb2=$("mk_save");if(sb2)sb2.disabled=!Object.keys(EX.mk.v).length;
      if(/^[0-5]$/.test(v)||v==="NA"||v==="DA")next()};   // type & jump
    x.onfocus=()=>x.select();
    x.onkeydown=ev=>{if(ev.key==="Enter"||ev.key==="Tab")ok();
      if(ev.key!=="Enter"&&ev.key!=="ArrowDown"&&ev.key!=="ArrowUp")return;ev.preventDefault();
      const r=+x.dataset.r,c=x.dataset.c,up=ev.key==="ArrowUp",col=ins.filter(y=>y.dataset.c===c&&(up?+y.dataset.r<r:+y.dataset.r>r));
      const nx=(up?col[col.length-1]:col[0])||(ev.key==="Enter"?ins.find(y=>+y.dataset.c===+c+1):null);
      if(nx){nx.focus();nx.select()}};
  });
}
function printExam(e){
  const its=EX.items[e.id]||[],A=AR(e.cls);let n=0;
  const body=`<p style="margin:0 0 6px">${esc(e.cls)} · ${esc(KIND[e.kind])} · ${esc(TERMID[e.term_id]||"")} · ${its.length} questions · ${esc(EXST[e.status])}${e.approved_by?" by "+esc(STAFF[e.approved_by]||""):""}</p>
   <table><thead><tr><th>#</th><th>Sub-strand</th><th>Picture</th><th>Question</th><th>Look for</th></tr></thead><tbody>
   ${A.map(a=>{const g=its.filter(i=>i.area===a.k);return g.length?`<tr class="tot"><td colspan="5">${esc(a.full)}</td></tr>${g.map(i=>{const c=ciById(i.curriculum_item_id);return `<tr><td>${++n}</td><td>${esc(c?c.code+" "+c.name:"")}</td><td>${esc(i.shown||"")}</td><td>${esc(i.prompt||"")}${i.adapted?`<br><i>Tier C: ${esc(i.adapted)}</i>`:""}</td><td>${esc(i.look_for||"")}${i.adapted_look_for?`<br><i>Tier C: ${esc(i.adapted_look_for)}</i>`:""}</td></tr>`}).join("")}`:""}).join("")}
   </tbody></table><p class="sheet-foot">Score each question 0 to 5 (or NA / DA) in Matan EDU, Assessment.</p>`;
  printSheet(e.title,body,false);
}
function bindExams(){
  if(!EXAM_OK)return;
  if(!EX.loaded&&!S.exLoading&&!GAVE.ex){S.exLoading=true;loadExams().then(()=>{S.exLoading=false;render()}).catch(er=>{S.exLoading=false;GAVE.ex=1;EX.loaded=true;fail(er)});return}
  if(EX.mode==="new"&&!CIDONE&&!S.ciTried2){S.ciTried2=true;ensureCurr().then(()=>{if(S.view==="exams")rr()})}
  if(EX.mode==="edit"&&EX.open&&!EX.items[EX.open]&&!S.exiLoading&&!GAVE["exi"+EX.open]){S.exiLoading=true;
    Promise.all([loadExamItems(EX.open),CIDONE?0:ensureCurr(),loadExamResults(EX.open)]).then(()=>{S.exiLoading=false;render()}).catch(er=>{S.exiLoading=false;GAVE["exi"+EX.open]=1;fail(er)});return}
  if(EX.mode==="edit"&&EX.resScroll&&EX.items[EX.open]){const r=$("ex_results");if(r){EX.resScroll=false;r.scrollIntoView({block:"start"})}}
  if(EX.mode==="marks"&&EX.open){
    if((!EX.items[EX.open]||!EXR[EX.open])&&!S.exiLoading&&!GAVE["mk"+EX.open]){S.exiLoading=true;const id=EX.open;
      Promise.all([EX.items[id]?0:loadExamItems(id),EXR[id]?0:loadExamResults(id),CIDONE?0:ensureCurr()]).then(()=>{S.exiLoading=false;render()}).catch(er=>{S.exiLoading=false;GAVE["mk"+id]=1;fail(er)});return}
    return bindMarks();
  }
  const on=(id,f)=>{const el=$(id);if(el)el.onclick=f};
  const say=(m,bad)=>{EX.msg=bad?"":m;EX.err=bad?m:""};
  // list
  document.querySelectorAll("[data-exc]").forEach(b=>b.onclick=()=>{EX.cls=b.dataset.exc;say("");render()});
  const al=$("ex_all");if(al)al.onchange=()=>{EX.allTerms=al.checked;render()};
  document.querySelectorAll("[data-exopen]").forEach(b=>b.onclick=()=>{EX.open=b.dataset.exopen;delete EX.items[EX.open];delete EXR[EX.open];EX.mode="edit";say("");render()});
  on("ex_new",()=>{EX.form={cls:EX.cls,kind:"mid",title:"",per:1,only:false,bank:true,instr:"",pick:{},fresh:true};EX.mode="new";say("");render()});
  // new exam form
  const f=EX.form,keepTitle=()=>{const t=$("exf_title");if(t)f.title=t.value};
  document.querySelectorAll("[data-exfc]").forEach(b=>b.onclick=()=>{keepTitle();if(f.title===`${f.cls} ${KIND[f.kind]} ${CUR}`)f.title="";f.cls=b.dataset.exfc;f.pick={};f.fresh=true;render()});
  document.querySelectorAll("[data-exfk]").forEach(b=>b.onclick=()=>{keepTitle();if(f.title===`${f.cls} ${KIND[f.kind]} ${CUR}`)f.title="";f.kind=b.dataset.exfk;render()});
  document.querySelectorAll("[data-expick]").forEach(x=>x.onchange=()=>{keepTitle();f.pick[x.dataset.expick]=x.checked;rr()});
  const fp=$("exf_per");if(fp)fp.onchange=()=>{f.per=+fp.value};
  const fb=$("exf_bank");if(fb)fb.onchange=()=>{f.bank=fb.checked};
  const fa=$("exf_ai");if(fa)fa.onchange=()=>{f.ai=fa.checked};
  const fi=$("exf_instr");if(fi)fi.oninput=()=>{f.instr=fi.value};
  on("exf_alltick",()=>{keepTitle();allItems(f.cls).forEach(i=>{f.pick[i.id]=true});rr()});
  on("exf_taught",()=>{keepTitle();f.pick={};allItems(f.cls).filter(i=>taughtWhen(i)).forEach(i=>{f.pick[i.id]=true});rr()});
  const fo2=$("exf_only");if(fo2)fo2.onchange=()=>{keepTitle();f.only=fo2.checked;rr()};
  on("exf_none",()=>{keepTitle();f.pick={};rr()});
  document.querySelectorAll("[data-exft]").forEach(b=>b.onclick=()=>{keepTitle();f.atab=+b.dataset.exft;rr()});
  document.querySelectorAll("[data-exfa]").forEach(b=>b.onclick=()=>{keepTitle();const A=AR(f.cls),fa=A.some(a=>a.k===f.atab)?f.atab:A[0].k,w=b.dataset.exfa;
    allItems(f.cls).filter(i=>i.area===fa).forEach(i=>{f.pick[i.id]=w==="all"||(w==="taught"&&!!taughtWhen(i))});rr()});
  on("exf_cancel",()=>{EX.mode="list";say("");render()});
  on("exf_go",async()=>{
    keepTitle();if(S.saving)return;
    const chosen=allItems(f.cls).filter(i=>f.pick[i.id]);if(!chosen.length)return;
    S.saving=true;say("");
    try{
      const [row]=await run(sb.from("exams").insert({cls:f.cls,term_id:CURID||null,kind:f.kind,title:(f.title||`${f.cls} ${KIND[f.kind]} ${CUR}`).trim(),instructions:(f.instr||"").trim()||null,status:"draft",created_by:ME.id}).select("*"));
      const used=new Set(),items=[];
      chosen.forEach(ci=>{for(let k=0;k<f.per;k++){
        const b=f.bank?bankMatch(f.cls,ci,used):null;if(b)used.add(b.va);
        items.push(b?{id:uuid(),area:ci.area,curriculum_item_id:ci.id,competency_id:b.id,variant_id:b.va,shown:b.s,prompt:b.a,look_for:b.l,touch:b.t||null,source:"bank"}
          :{id:uuid(),area:ci.area,curriculum_item_id:ci.id,competency_id:null,variant_id:null,shown:"",prompt:"",look_for:"",touch:null,source:"teacher"})}});
      items.sort((a,b)=>a.area-b.area);
      EX.list.unshift(row);EX.items[row.id]=items;EX.open=row.id;EX.mode="edit";
      await exSaveItems(row);
      const nb=items.filter(i=>i.source==="bank").length;
      say(`Made a draft with ${items.length} question${items.length===1?"":"s"}: ${nb} from the question bank, ${items.length-nb} to write.`);
      if(f.ai!==false&&items.length>nb){
        S.saving=false;const tc=ADAPT_OK&&tierC(row.cls).length>0;
        try{await exAiFill(row,tc)}catch(er){EX.ai="";say(`Made a draft with ${items.length} questions (${nb} from the bank). The AI could not fill the rest: ${(er&&er.message)||er} Use “Fill with AI” again, or write them yourself.`,true)}
      }
    }catch(er){say("The exam was not made: "+((er&&er.message)||er),true)}
    finally{S.saving=false;render()}});
  // editor
  const e=EX.list.find(x=>x.id===EX.open),its=e&&EX.items[e.id];
  on("ex_back",()=>{exGrab();EX.mode="list";EX.open=null;say("");render()});
  if(!e||!its)return;
  const mv=(id,d)=>{exGrab();const k=its.findIndex(i=>i.id===id),j=k+d;if(j<0||j>=its.length||its[j].area!==its[k].area)return;[its[k],its[j]]=[its[j],its[k]];rr()};
  document.querySelectorAll("[data-exup]").forEach(b=>b.onclick=()=>mv(b.dataset.exup,-1));
  document.querySelectorAll("[data-exdn]").forEach(b=>b.onclick=()=>mv(b.dataset.exdn,1));
  document.querySelectorAll("[data-exrm]").forEach(b=>b.onclick=()=>{exGrab();const k=its.findIndex(i=>i.id===b.dataset.exrm);if(k>=0)its.splice(k,1);rr()});
  document.querySelectorAll("[data-exswap]").forEach(x=>x.onchange=()=>{exGrab();const i=its.find(y=>y.id===x.dataset.exswap),q=QA(e.cls,i.area).find(b=>b.va===x.value);if(!q)return;
    Object.assign(i,{competency_id:q.id,variant_id:q.va,shown:q.s,prompt:q.a,look_for:q.l,touch:q.t||null,source:"bank"});rr()});
  document.querySelectorAll("[data-exat]").forEach(b=>b.onclick=()=>{exGrab();EX.atab=EX.atab||{};EX.atab[e.id]=b.dataset.exat==="all"?"all":+b.dataset.exat;rr()});
  document.querySelectorAll("[data-exaddall]").forEach(b=>b.onclick=()=>{exGrab();const a=+b.dataset.exaddall,have=new Set(its.filter(i=>i.area===a).map(i=>i.curriculum_item_id));
    const add=allItems(e.cls).filter(i=>i.area===a&&taughtWhen(i)&&!have.has(i.id)).map(c=>({id:uuid(),area:a,curriculum_item_id:c.id,competency_id:null,variant_id:null,shown:"",prompt:"",look_for:"",touch:null,source:"teacher"}));
    let at=its.map(i=>i.area).lastIndexOf(a);if(at<0)at=its.map(i=>i.area<a).lastIndexOf(true);its.splice(at+1,0,...add);
    EX.msg=`Added ${add.length} empty question${add.length===1?"":"s"}. Press “Fill … with AI” at the top, or write them yourself, then Save changes.`;EX.err="";rr()});
  document.querySelectorAll("[data-exadd]").forEach(b=>b.onclick=()=>{exGrab();const a=+b.dataset.exadd,sel=document.querySelector(`[data-exaddsub="${a}"]`);
    let at=its.map(i=>i.area).lastIndexOf(a);if(at<0)at=its.map(i=>i.area<a).lastIndexOf(true);its.splice(at+1,0,{id:uuid(),area:a,curriculum_item_id:sel?sel.value:null,competency_id:null,variant_id:null,shown:"",prompt:"",look_for:"",touch:null,source:"teacher"});rr()});
  const act=async(fn,ok)=>{if(S.saving)return;S.saving=true;say("");try{await fn();say(ok)}catch(er){say((er&&er.message)||String(er),true)}finally{S.saving=false;render()}};
  const aiAct=async fn=>{if(S.saving||EX.ai)return;S.saving=true;say("");try{await fn()}catch(er){EX.ai="";say("The AI could not finish: "+((er&&er.message)||String(er))+" What it wrote so far is kept: press Save changes.",true)}finally{S.saving=false;EX.ai="";render()}};
  const ad=$("exi_ad");if(ad)ad.onchange=()=>{EX.adOn=ad.checked};
  on("exi_fill",()=>aiAct(()=>exAiFill(e,!!($("exi_ad")&&$("exi_ad").checked))));
  on("exi_adonly",()=>aiAct(()=>exAiFill(e,true)));
  on("exi_rev",()=>{const a=(($("exi_ask")||{}).value||"").trim();aiAct(()=>exAiRevise(e,a))});
  const ask=$("exi_ask");if(ask)ask.onkeydown=ev=>{if(ev.key==="Enter")$("exi_rev").click()};
  const full=()=>{exGrab();const n=its.filter(i=>!String(i.prompt||"").trim()).length;if(n)throw new Error(`${n} question${n===1?" is":"s are"} still empty. Write or remove ${n===1?"it":"them"} first.`);if(!its.length)throw new Error("The exam has no questions.")};
  on("ex_save",()=>act(()=>exSaveItems(e),"Saved."));
  on("ex_submit",()=>act(async()=>{full();await exSaveItems(e);await exSetStatus(e,"submitted")},"Sent to the director and senior teacher for approval."));
  on("ex_approve",()=>act(async()=>{full();
    if(e.kind==="end"&&EX.list.some(x=>x.id!==e.id&&x.cls===e.cls&&x.term_id===e.term_id&&x.kind==="end"&&x.status==="approved"))throw new Error(`${e.cls} already has an approved End-of-term exam for ${TERMID[e.term_id]||"this term"}. Archive that one first, so only one counts for the report card.`);
    await exSaveItems(e);await exSetStatus(e,"approved")},"Approved. It is now in the exam bank."));
  on("ex_return",()=>act(()=>exSetStatus(e,"draft"),"Sent back to draft."));
  on("ex_archive",()=>act(()=>exSetStatus(e,"archived"),"Archived."));
  on("ex_unarchive",()=>act(()=>exSetStatus(e,"approved"),"Back in the exam bank."));
  on("ex_delete",()=>{if(!confirm("Delete this draft exam and its questions?"))return;act(async()=>{await run(sb.from("exams").delete().eq("id",e.id));EX.list=EX.list.filter(x=>x.id!==e.id);EX.mode="list";EX.open=null},"Draft deleted.")});
  on("ex_copy",()=>act(async()=>{
    const [row]=await run(sb.from("exams").insert({cls:e.cls,term_id:CURID||null,kind:e.kind,title:`${e.cls} ${KIND[e.kind]} ${CUR}`,instructions:e.instructions||null,status:"draft",created_by:ME.id}).select("*"));
    EX.list.unshift(row);EX.items[row.id]=its.map(i=>({...i,id:uuid()}));EX.open=row.id;await exSaveItems(row)},"Copied as a new draft for this term. Edit it, then send it for approval."));
  on("ex_print",()=>{exGrab();printExam(e)});
  on("ex_marks",()=>{EX.mode="marks";EX.msg="";EX.err="";EX.mk=null;render()});
  on("ex_assess",()=>{S.qex=S.qex||{};S.qex[e.cls]=e.id;S.cls=e.cls;S.qmode="exam";S.view="queue";S.err="";render()});
}

/* ---------- staff sign-in with a QR code ---------- */
// The office screen (signed in as the director or senior teacher) shows a QR code that changes every minute.
// It is worked out from a secret only they can read (migration 13), so an old photo of it is useless.
// A staff member scans it with their phone; the app opens with ?clock=code and matan_clock() signs them in or out.
const KQ={timer:null,win:0,secret:"",list:[],listAt:0,err:""};
const QR_LIB="https://cdnjs.cloudflare.com/ajax/libs/qrcode-generator/1.4.4/qrcode.min.js";
function loadScript(src){return new Promise((ok,no)=>{if(document.querySelector(`script[src="${src}"]`)&&window.qrcode)return ok();const x=document.createElement("script");x.src=src;x.onload=ok;x.onerror=()=>no(new Error("The QR code maker could not be loaded. Check the internet connection."));document.head.appendChild(x)})}
async function clockCode(secret,win){
  const k=await crypto.subtle.importKey("raw",new TextEncoder().encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
  const sig=new Uint8Array(await crypto.subtle.sign("HMAC",k,new TextEncoder().encode(String(win))));
  return [...sig].map(b=>b.toString(16).padStart(2,"0")).join("").slice(0,10);
}
function kioskView(){
  return `<div class="kiosk"><div class="kq-main"><h1>Staff sign-in</h1><p class="kq-clock" id="kq_time"></p>
   <div class="kq-qr" id="kq_qr"><p class="muted">Preparing the code…</p></div>
   <p class="kq-help">Scan with your phone camera to <b>sign in</b> when you arrive and <b>sign out</b> when you leave.<br>The code changes every minute. Late after ${esc(LATE)}.</p>
   <p id="kq_err" class="note watch" hidden></p><button class="ghost" id="kq_close">Close the sign-in screen</button></div>
   <div class="kq-side"><h2>Today</h2><div id="kq_list"><p class="muted">Loading…</p></div></div></div>`;
}
async function kqList(){
  const rows=await run(sb.from("staff_attendance").select("staff_id,status,time_in,time_out").eq("day",todayStr()));
  KQ.list=rows;KQ.listAt=Date.now();
  const el=$("kq_list");if(!el)return;
  const by=Object.fromEntries(rows.map(r=>[r.staff_id,r]));
  el.innerHTML=staffList().map(s=>{const r=by[s.id];return `<div class="kq-row"><b>${esc(s.name)}</b><span>${!r?'<span class="muted">Not in yet</span>':r.status==="absent"||r.status==="leave"?esc(STAT[r.status]):`${r.status==="late"?'<span class="tag warn">Late</span> ':""}in ${esc(r.time_in||"—")}${r.time_out?" · out "+esc(r.time_out):""}`}</span></div>`}).join("");
}
async function kqTick(){
  if(S.view!=="kiosk"){clearInterval(KQ.timer);KQ.timer=null;return}
  const t=$("kq_time");if(t)t.textContent=new Date().toLocaleTimeString("en-GB",{hour:"2-digit",minute:"2-digit"});
  try{
    const win=Math.floor(Date.now()/60000);
    if(win!==KQ.win||!$("kq_qr").querySelector("svg")){
      const code=await clockCode(KQ.secret,win),u=new URL(location.href);
      u.search=DEMO?"?demo&clock="+code:"?clock="+code;u.hash="";
      const q=qrcode(0,"M");q.addData(u.href);q.make();
      $("kq_qr").innerHTML=q.createSvgTag({cellSize:8,margin:2,scalable:true});KQ.win=win;
    }
    if(Date.now()-KQ.listAt>20000)await kqList();
    const e=$("kq_err");if(e)e.hidden=true;
  }catch(err){const e=$("kq_err");if(e){e.textContent=(err&&err.message)||String(err);e.hidden=false}}
}
async function bindKiosk(){
  $("kq_close").onclick=()=>{clearInterval(KQ.timer);KQ.timer=null;S.view="att";S.attTab="staff";TA.loaded=false;render()};
  if(!isAdmin()){S.view="att";return render()}
  try{
    await loadScript(QR_LIB);
    if(!KQ.secret){const r=await run(sb.from("matan_secrets").select("value").eq("key","clock_secret").maybeSingle());if(!r||!r.value)throw new Error("The sign-in secret is missing: run SQL/Migration 13 in Supabase.");KQ.secret=r.value}
    KQ.win=0;KQ.listAt=0;await kqTick();
    if(!KQ.timer)KQ.timer=setInterval(kqTick,5000);
  }catch(err){const e=$("kq_err");if(e){e.textContent=(err&&err.message)||String(err);e.hidden=false}}
}
// On the staff member's phone: the code from the address, kept for 3 minutes in case they have to sign in first.
(()=>{try{const u=new URL(location.href),c=u.searchParams.get("clock");if(!c)return;
  sessionStorage.setItem("matan_clock",JSON.stringify({c,at:Date.now()}));u.searchParams.delete("clock");
  history.replaceState(null,"",u.pathname+(u.searchParams.toString()?"?"+u.searchParams.toString().replace(/=(&|$)/g,"$1"):"")+u.hash)}catch(e){}})();
function pendingClock(){try{const v=JSON.parse(sessionStorage.getItem("matan_clock")||"null");if(!v)return null;if(Date.now()-v.at>180000){sessionStorage.removeItem("matan_clock");return null}return v}catch(e){return null}}
async function doClock(){
  const p=pendingClock();if(!p)return;
  try{sessionStorage.removeItem("matan_clock")}catch(e){}
  try{const {data,error}=await sb.rpc("matan_clock",{p_code:p.c});if(error)throw error;S.clk=data}
  catch(e){S.clk={err:netErr(e)?"There is no internet, so you were not signed in or out. Connect, then scan the office screen again.":/matan_clock|function/i.test((e&&e.message)||"")&&!/expired|Sign in/i.test(e.message)?"QR sign-in is not set up yet: the director needs to run migration 13.":(e&&e.message)||String(e)}}
  S.view="clock";
}
function clockView(){
  const c=S.clk||{},first=(ME&&ME.name||"").replace(/^(Mr|Mrs|Ms|Miss|Dr|Mwalimu)\.?\s+/i,"").split(" ")[0];
  const big=(icon,title,sub,cls)=>`<div class="panel clk ${cls}"><div class="clk-i" aria-hidden="true">${icon}</div><h2>${title}</h2><p>${sub}</p><button class="primary" id="clk_go">Continue to Matan EDU</button></div>`;
  if(c.err)return big("!","Not recorded",esc(c.err),"bad");
  if(c.action==="in")return big("&#10003;",`${new Date().getHours()<12?"Good morning":new Date().getHours()<17?"Good afternoon":"Good evening"}${first?", "+esc(first):""}`,`Signed in at <b>${esc(c.time)}</b>${c.status==="late"?` · <span class="tag warn">Late</span> (after ${esc(c.late_after||LATE)})`:" · on time"}.`,c.status==="late"?"late":"ok");
  if(c.action==="out")return big("&#10003;",`Goodbye${first?", "+esc(first):""}`,`Signed out at <b>${esc(c.time)}</b>${c.time_in?` (in at ${esc(c.time_in)})`:""}. Have a good evening.`,"ok");
  if(c.action==="already_in")return big("&#10003;","Already signed in",`You signed in at <b>${esc(c.time)}</b>. Scan again when you leave to sign out.`,"ok");
  return big("?","Nothing to record","Scan the QR code on the office screen.","bad");
}
// Scanning inside the app: the phone's back camera reads the QR on the office screen.
// Chrome on Android reads QR codes itself; other phones (iPhone) use the small jsQR library.
const SCAN={stream:null,timer:null,busy:false};
const JSQR_LIB="https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.js";
function stopScan(){clearInterval(SCAN.timer);SCAN.timer=null;if(SCAN.stream){SCAN.stream.getTracks().forEach(t=>t.stop());SCAN.stream=null}}
function scanView(){
  return `<div class="panel scan"><h2>Scan to sign in or out</h2>
  <p style="margin-top:0">Point your camera at the QR code on the office screen. Hold it steady for a moment.</p>
  <div class="scan-box"><video id="scv" playsinline muted autoplay></video><div class="scan-frame" aria-hidden="true"></div></div>
  <p id="scmsg" class="muted" role="status">Starting the camera…</p>
  <button class="ghost" id="sc_cancel">Cancel</button>
  <p class="muted" style="margin:10px 0 0">You can also scan with your phone’s own camera app: it does the same.</p></div>`;
}
async function scanFound(text){
  const m=/[?&]clock=([0-9a-f]{6,})/i.exec(text)||/^([0-9a-f]{10})$/i.exec(String(text).trim());
  if(!m){const e=$("scmsg");if(e)e.textContent="That is not the Matan sign-in code. Point the camera at the QR on the office screen.";return false}
  stopScan();
  try{sessionStorage.setItem("matan_clock",JSON.stringify({c:m[1],at:Date.now()}))}catch(e){}
  await doClock();render();return true;
}
async function bindScan(){
  $("sc_cancel").onclick=()=>{stopScan();S.view=isAdmin()?"home":"list";render()};
  const msg=t=>{const e=$("scmsg");if(e)e.textContent=t};
  if(SCAN.stream)return;
  try{
    if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia)throw new Error("nocam");
    SCAN.stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:"environment"},audio:false});
    if(S.view!=="scan"){stopScan();return}
    const v=$("scv");v.srcObject=SCAN.stream;await v.play().catch(()=>{});
    let det=null;
    if("BarcodeDetector" in window){try{det=new BarcodeDetector({formats:["qr_code"]})}catch(e){det=null}}
    if(!det)await loadScript(JSQR_LIB).catch(()=>{});
    if(!det&&!window.jsQR)throw new Error("noreader");
    msg("Looking for the QR code…");
    const cv=document.createElement("canvas"),cx=cv.getContext("2d",{willReadFrequently:true});
    SCAN.timer=setInterval(async()=>{
      if(SCAN.busy||!v.videoWidth)return;SCAN.busy=true;
      try{
        let text="";
        if(det){const r=await det.detect(v);if(r&&r.length)text=r[0].rawValue}
        else{const w=Math.min(640,v.videoWidth),h=Math.round(v.videoHeight*w/v.videoWidth);cv.width=w;cv.height=h;cx.drawImage(v,0,0,w,h);
          const r=jsQR(cx.getImageData(0,0,w,h).data,w,h,{inversionAttempts:"dontInvert"});if(r)text=r.data}
        if(text)await scanFound(text);
      }catch(e){}finally{SCAN.busy=false}
    },300);
  }catch(e){
    stopScan();
    msg(e&&e.message==="noreader"?"This phone cannot read QR codes in the app. Use the phone’s own camera app to scan the office screen instead."
      :e&&e.message==="nocam"?"This browser cannot use the camera. Use the phone’s own camera app to scan the office screen instead."
      :"The camera could not start. Allow the camera for this site (tap the lock or camera sign next to the address), or use the phone’s own camera app to scan.");
  }
}
function bindClock(){const g=$("clk_go");if(g)g.onclick=()=>{S.clk=null;S.view=isAdmin()?"home":"list";render()}}
// Staff page: when staff count as late, and the button for the office screen.
function signinPanel(){
  if(!isHead())return "";
  if(!CLOCK_OK)return `<div class="panel"><h2>Staff sign-in (QR)</h2><div class="note watch">Run <b>SQL/Migration 13 strict curriculum and staff QR</b> in Supabase (after migration 12) to turn on QR sign-in and sign-out.</div></div>`;
  return `<div class="panel" id="sgn"><h2>Staff sign-in (QR)</h2>
  <p class="muted" style="margin-top:0">Open the sign-in screen on the office computer or a tablet and leave it on. Staff scan its QR code with their phone camera when they arrive and when they leave; each person must be signed in to Matan EDU on their own phone. The code changes every minute, so a photo of it does not work later. You can still mark or correct anyone in Attendance, Teachers.</p>
  <p style="margin:0">Staff are late after <input type="time" id="sg_late" value="${esc(LATE)}"> ${PRIV_OK?`<button class="ghost" id="sg_save">Save</button>`:`<span class="muted">(needs migration 12 to change)</span>`} <span class="toast" role="status" id="sg_msg"></span></p>
  <p><button class="primary" id="sg_open">Open the sign-in screen</button></p></div>`;
}
function bindSignin(){
  const o=$("sg_open");if(o)o.onclick=()=>{S.view="kiosk";S.err="";render()};
  const v=$("sg_save");if(v)v.onclick=async()=>{
    const t=($("sg_late")||{}).value||"";if(!/^\d\d:\d\d$/.test(t)){$("sg_msg").textContent="Choose a time.";return}
    try{await run(sb.from("matan_settings").upsert({key:"staff_late_after",value:t,updated_by:ME.id,updated_at:new Date().toISOString()},{onConflict:"key"}));LATE=t;$("sg_msg").textContent=`Saved: late after ${t}.`}
    catch(e){$("sg_msg").textContent=(e&&e.message)||String(e)}};
}

/* ---------- printing registers, exam sheets and report cards ---------- */
// Prints one sheet on its own (the rest of the app is hidden while printing), on A4 portrait or landscape.
function printSheet(title,body,land,raw){
  let el=$("printsheet");if(!el){el=document.createElement("div");el.id="printsheet";document.body.appendChild(el)}
  const head=`<div class="sheet-h">${SCH.logo?`<img src="${esc(SCH.logo)}" alt="">`:""}<div><b>${esc(SCH.name)}</b><h1>${esc(title)}</h1><span>Printed ${esc(fmtDate(Date.now()))} by ${esc(ME.name)}${DEMO?" · DEMO: made-up children":""}</span></div></div>`;
  el.innerHTML=raw?body:`<div class="sheet">${head}${body}</div>`;
  let pg=$("pagesize");if(!pg){pg=document.createElement("style");pg.id="pagesize";document.head.appendChild(pg)}
  pg.textContent=`@page{size:A4 ${land?"landscape":"portrait"};margin:10mm}`;
  const old=document.title;document.title=title;document.body.classList.add("printing-sheet");
  let done=false;const end=()=>{if(done)return;done=true;document.body.classList.remove("printing-sheet");el.innerHTML="";pg.textContent="";document.title=old};
  addEventListener("afterprint",end,{once:true});setTimeout(end,120000);
  setTimeout(()=>window.print(),50);
}
const monthDays=ym=>{const [y,m]=ym.split("-").map(Number),n=new Date(y,m,0).getDate();
  return Array.from({length:n},(_,i)=>{const d=new Date(y,m-1,i+1);return {iso:`${ym}-${String(i+1).padStart(2,"0")}`,d:i+1,wd:d.getDay()}})};
const ymName=ym=>new Date(ym+"-01T00:00:00").toLocaleDateString("en-GB",{month:"long",year:"numeric"});
async function printClassMonth(c,ym){
  try{
    const ls=L.filter(l=>l.cls===c),days=monthDays(ym),from=days[0].iso,to=days[days.length-1].iso;
    const rows=ls.length?await run(sb.from("attendance").select("learner_id,day,present"+(ATX_OK?",late":"")).in("learner_id",ls.map(l=>l.id)).gte("day",from).lte("day",to).range(0,9999)):[];
    obRows("attendance").filter(r=>r.day>=from&&r.day<=to).forEach(r=>{const i=rows.findIndex(x=>x.learner_id===r.learner_id&&x.day===r.day);if(i>=0)rows[i]=r;else rows.push(r)});
    const mark={};rows.forEach(r=>{mark[r.learner_id+"|"+r.day]=r.present?(r.late?"L":"✓"):"A"});
    const show=days.filter(d=>(d.wd!==0&&d.wd!==6)||rows.some(r=>r.day===d.iso));
    const body=`<table><thead><tr><th>Learner</th>${show.map(d=>`<th>${d.d}<br><small>${"SMTWTFS"[d.wd]}</small></th>`).join("")}<th>Present</th><th>Late</th><th>Absent</th><th>%</th></tr></thead><tbody>
      ${ls.map(l=>{const v=show.map(d=>mark[l.id+"|"+d.iso]||""),p=v.filter(x=>x==="✓"||x==="L").length,lt=v.filter(x=>x==="L").length,a=v.filter(x=>x==="A").length;
        return `<tr><td>${esc(l.name)}</td>${v.map(x=>`<td class="${x==="A"?"abs":""}">${x}</td>`).join("")}<td>${p}</td><td>${lt}</td><td>${a}</td><td>${p+a?Math.round(100*p/(p+a))+"%":"—"}</td></tr>`}).join("")}</tbody></table>
      <p class="sheet-foot">✓ present · L late · A absent · blank: not marked. Class teacher: ${esc(TEACH[c]||"")}. Signed: ______________________ Date: ____________</p>`;
    printSheet(`${c} attendance · ${ymName(ym)}`,body,true);
  }catch(e){fail(e)}
}
async function printStaffMonth(ym){
  if(!isHead())return;
  try{
    const days=monthDays(ym),from=days[0].iso,to=days[days.length-1].iso;
    const rows=await run(sb.from("staff_attendance").select("staff_id,day,status,time_in,note"+(CLOCK_OK?",time_out":"")).gte("day",from).lte("day",to).order("day").range(0,9999));
    const people=isAdmin()?staffList():staffList().filter(s=>s.id===ME.id),by={};rows.forEach(r=>{by[r.staff_id+"|"+r.day]=r});
    const show=days.filter(d=>(d.wd!==0&&d.wd!==6)||rows.some(r=>r.day===d.iso));
    const cellOf=r=>!r?"":r.status==="absent"?"Absent":r.status==="leave"?"Leave":`${r.status==="late"?"Late ":""}${r.time_in||"✓"}${r.time_out?"–"+r.time_out:""}`;
    const tot=(id,st)=>rows.filter(r=>r.staff_id===id&&r.status===st).length;
    const body=`<table><thead><tr><th>Day</th>${people.map(s=>`<th>${esc(s.name)}</th>`).join("")}</tr></thead><tbody>
      ${show.map(d=>`<tr><td>${new Date(d.iso+"T00:00:00").toLocaleDateString("en-GB",{weekday:"short",day:"numeric"})}</td>${people.map(s=>{const r=by[s.id+"|"+d.iso];return `<td class="${r&&r.status==="absent"?"abs":r&&r.status==="late"?"late":""}">${esc(cellOf(r))}</td>`}).join("")}</tr>`).join("")}
      <tr class="tot"><td>Present / late / absent / leave</td>${people.map(s=>`<td>${tot(s.id,"present")} / ${tot(s.id,"late")} / ${tot(s.id,"absent")} / ${tot(s.id,"leave")}</td>`).join("")}</tr></tbody></table>
      <p class="sheet-foot">Times are sign-in–sign-out. ${CLOCK_OK?`Late after ${esc(LATE)}. `:""}Checked by: ______________________ Date: ____________</p>`;
    printSheet(`Teacher register · ${ymName(ym)}`,body,people.length>5);
  }catch(e){fail(e)}
}
function printExamSheet(c,label){
  if(!label)return;
  const ls=L.filter(l=>l.cls===c),A=AR(c);
  const sc=l=>{const i=l.labels.indexOf(label);return i>=0?l.scores[i]:label===CUR?l.cur:null};
  const rows=ls.map(l=>{const v=sc(l)||[null,null,null,null,null],nums=v.filter(x=>x!==null);return {l,v,avg:nums.length===5?avg(nums):null,part:nums.length&&nums.length<5}});
  const colAvg=k=>{const x=rows.map(r=>r.v[k]).filter(v=>v!==null);return x.length?avg(x):null};
  const lv=v=>v===null?"—":`${Number.isInteger(v)?v:f1(v)} <small>${kicd(v).c}</small>`;
  const body=`<table><thead><tr><th>#</th><th>Learner</th>${A.map(a=>`<th>${esc(a.full)}</th>`).join("")}<th>Average</th><th>Level</th></tr></thead><tbody>
    ${rows.map((r,i)=>`<tr><td>${i+1}</td><td>${esc(r.l.name)}${r.part?" <small>(not finished)</small>":""}</td>${r.v.map(v=>`<td>${lv(v)}</td>`).join("")}<td><b>${r.avg!==null?f1(r.avg):"—"}</b></td><td>${r.avg!==null?kicd(r.avg).c:"—"}</td></tr>`).join("")}
    <tr class="tot"><td></td><td>Class average</td>${A.map(a=>`<td>${colAvg(a.k)!==null?f1(colAvg(a.k)):"—"}</td>`).join("")}<td>${(()=>{const x=rows.map(r=>r.avg).filter(v=>v!==null);return x.length?f1(avg(x)):"—"})()}</td><td></td></tr></tbody></table>
    <p class="sheet-foot">End-of-term exam, scores 0 to 5 with KICD levels: EE Exceeds (4.5+), ME Meets (2.5–4.4), AE Approaches (1.5–2.4), BE Below (under 1.5).${label===CUR?" This term is still in progress.":""}</p>
    <div class="sheet-sign"><span>Class teacher: ${esc(TEACH[c]||"")} ____________________</span><span>Director: ____________________</span><span>Date: ____________</span></div>`;
  printSheet(`${c} exam results · ${label}`,body,true);
}
async function printAllCards(c,label){
  if(!label||S.rpBusy)return;
  const ls=L.filter(l=>l.cls===c&&l.labels.includes(label));if(!ls.length)return;
  S.rpBusy=true;rr();
  try{
    const tid=termIdOf(label),need=[];
    if(COV_OK&&!CIDONE)need.push(loadCurr());
    ls.forEach(l=>{if(!RCN[l.id+"|"+tid])need.push(loadRC(l,tid));if(CHK_OK&&!l.chkLoaded)need.push(loadChecks(l))});
    await Promise.all(need);
    printSheet(`${c} report cards · ${label}`,ls.map(l=>rcCard(l,label,false)).join(""),false,true);
  }catch(e){fail(e)}finally{S.rpBusy=false;rr()}
}

/* ---------- data protection (director) ---------- */
// Kenya Data Protection Act 2019: a guardian may ask for everything held about their child (s.26), and records are kept
// no longer than needed (s.39, s.40). Needs migration 12. Deleting is one locked step in the database
// (matan_erase_learner), for children already marked as left, and leaves a note without the child's name.
const DP={loaded:false,left:[],log:[],busy:"",msg:"",err:"",del:null};
const leftDue=l=>{if(!RET||!l.left_on)return null;const d=new Date(l.left_on+"T00:00:00");d.setFullYear(d.getFullYear()+RET);return d};
const isDue=l=>{const d=leftDue(l);return !!d&&d<=new Date()};
async function loadDP(){
  DP.left=await run(sb.from("learners").select("id,full_name,class_id,joined_on,left_on").eq("active",false).order("full_name"));
  DP.log=await run(sb.from("erasure_log").select("erased_at,erased_by,class_name,reason,records_deleted").order("erased_at",{ascending:false}).limit(10));
  DP.loaded=true;
}
// Everything held about one child, as one readable file to print or give to the guardian.
const XT=[["learners","The child"],["guardians","Guardians"],["learner_consents","Consents"],["attendance","Attendance"],["assessment_records","Assessment scores"],
  ["check_records","Small checks"],["assessment_notes","Assessment notes"],["score_reviews","Score reviews"],["report_comments","Report card comments"],
  ["teacher_notes","Teacher notes"],["follow_up_actions","Follow-up actions"],["learner_support_profiles","Support plan"],["learner_needs","Support needs"],
  ["learner_accommodations","Accommodations"],["learner_goals","Support goals"],["goal_progress","Progress on goals"],["learner_tiers","Support tier"],
  ["learner_reports","Doctor's report"],["learner_health_notes","Health note"],["learner_questions","Individual questions"],
  ["learner_question_records","Answers to individual questions"],["ai_insights","AI summaries"],["parent_messages","Messages to parents"],["audit_log","Record of staff actions"]];
function xVal(k,v,cls){
  if(v===null||v===undefined||v==="")return "—";
  if(typeof v==="boolean")return v?"Yes":"No";
  if(/(_by|^staff_id|^rater_id|^owner_id)$/.test(k))return STAFF[v]||"A staff member";
  if(k==="term_id")return TERMID[v]||String(v);
  if(k==="competency_id")return (COMP[v]||{}).code||String(v);
  if(k==="class_id")return CLASSID[v]||String(v);
  if(k==="area_id"||k==="area_index"){const i=k==="area_id"?AREAIDX[v]:v;return ((AR(cls)||[])[i]||{}).full||String(v)}
  if(typeof v==="object")return JSON.stringify(v,null,1);
  if(/^\d{4}-\d\d-\d\dT/.test(v))return new Date(v).toLocaleString("en-GB",{day:"numeric",month:"short",year:"numeric",hour:"2-digit",minute:"2-digit"});
  return String(v);
}
const xHide=k=>k==="id"||k==="learner_id"||k==="revision_of"||k==="photo_url"||(/_id$/.test(k)&&!/^(staff_id|rater_id|owner_id|term_id|competency_id|class_id|area_id)$/.test(k));
async function exportLearner(id){
  if(DP.busy)return;DP.busy=id;DP.err="";DP.msg="";rr();
  try{
    const [me]=await run(sb.from("learners").select("*").eq("id",id));if(!me)throw new Error("This child was not found.");
    const cls=CLASSID[me.class_id],secs=[];let total=0;
    for(const [t,title] of XT){
      let rows;
      try{
        if(t==="learners")rows=[me];
        else if(t==="goal_progress"){const g=secs.find(x=>x.t==="learner_goals");const ids=g?g.rows.map(r=>r.id):[];rows=ids.length?await run(sb.from(t).select("*").in("goal_id",ids).range(0,4999)):[]}
        else rows=await run(sb.from(t).select("*").eq("learner_id",id).range(0,4999));
      }catch(e){continue}  // a table from a migration that has not been run
      secs.push({t,title,rows});total+=t==="learners"?0:rows.length;
    }
    const name=me.full_name,made=new Date();
    const table=x=>{const cols=[...new Set(x.rows.flatMap(r=>Object.keys(r)))].filter(k=>!xHide(k));
      return `<table><thead><tr>${cols.map(c=>`<th>${esc(c.replace(/_/g," ").replace(/^./,m=>m.toUpperCase()))}</th>`).join("")}</tr></thead><tbody>${x.rows.map(r=>`<tr>${cols.map(c=>`<td>${esc(xVal(c,r[c],cls))}</td>`).join("")}</tr>`).join("")}</tbody></table>`};
    const html=`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Records held about ${esc(name)}</title>
<style>body{font:14px/1.45 system-ui,sans-serif;color:#1a203a;max-width:1000px;margin:24px auto;padding:0 16px}h1{font-size:24px;margin:0 0 4px}h2{font-size:17px;margin:26px 0 6px;color:#6a171a}
.meta{color:#555;margin:0 0 14px}.box{border:1px solid #ccc;border-radius:8px;padding:10px 14px;background:#faf7f0}.scroll{overflow-x:auto}table{border-collapse:collapse;width:100%;font-size:12.5px}
th,td{border:1px solid #ddd;padding:4px 6px;text-align:left;vertical-align:top;white-space:pre-wrap}th{background:#f1ede4}.none{color:#777}@media print{h2{break-after:avoid}tr{break-inside:avoid}}</style></head><body>
<p class="meta">${esc(SCH.name)} · ${esc(SCH.address)} · ${esc(SCH.phone)}</p>
<h1>Records held about ${esc(name)}</h1>
<p class="meta">Class ${esc(cls||"—")} · prepared ${esc(made.toLocaleString("en-GB",{day:"numeric",month:"long",year:"numeric",hour:"2-digit",minute:"2-digit"}))} by ${esc(ME.name)}${DEMO?" · <b>DEMO: made-up child</b>":""}</p>
<div class="box"><p style="margin:0 0 6px">This is every record the school’s learner system (Matan EDU) holds about ${esc(name)}: ${total} record${total===1?"":"s"} in ${secs.length-1} kinds. It was prepared for the child’s guardian, who has the right to see it under the Kenya Data Protection Act 2019 (section 26).</p>
<p style="margin:0 0 6px">The records are stored by Supabase (in the European Union) and the website runs on Vercel. When AI drafts were made, Google Gemini received the child’s scores and need types <b>without</b> names, phone numbers or ID numbers, and only with the guardian’s consent. A teacher checks every AI draft.</p>
<p style="margin:0">To correct anything or ask for records to be deleted, speak to the director.</p></div>
${secs.map(x=>`<h2>${esc(x.title)} <span class="none">(${x.rows.length})</span></h2>${x.rows.length?`<div class="scroll">${table(x)}</div>`:`<p class="none">None held.</p>`}`).join("")}
<p class="meta" style="margin-top:30px">This document contains personal and health information about a child. Keep it private, give it only to the child’s guardian, and do not send it by WhatsApp or email.</p>
</body></html>`;
    const fname=`matan-records-${name.toLowerCase().replace(/[^a-z0-9]+/g,"-")}-${todayStr()}.html`,url=URL.createObjectURL(new Blob([html],{type:"text/html"}));
    const a=document.createElement("a");a.href=url;a.download=fname;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
    try{await run(sb.from("audit_log").insert({staff_id:ME.id,action:"export_all_records",learner_id:id}))}catch(e){}
    DP.msg=`Saved ${fname} (${total} records). Open it to read or print it, give it only to the guardian, then delete it from this device.`;
  }catch(e){DP.err="The records could not be downloaded: "+((e&&e.message)||e)}
  finally{DP.busy=""}
}
function privacyPanel(){
  if(!isHead())return "";
  if(!PRIV_OK)return `<div class="panel" id="dp"><h2>Data protection</h2><div class="note watch">Run <b>SQL/Migration 12 data protection</b> in Supabase to turn on: downloading everything about a child, deleting a child's records, and a rule for how long records are kept.</div></div>`;
  if(!DP.loaded)return `<div class="panel" id="dp"><h2>Data protection</h2><p class="muted">Loading…</p></div>`;
  const today=new Date(),opt=v=>`<option value="${v}" ${RET===v?"selected":""}>${v} year${v===1?"":"s"}</option>`;
  const rows=DP.left.map(l=>{const due=leftDue(l),first=l.full_name.split(" ")[0];
    const st=!l.left_on?'<span class="muted">Date left not recorded</span>':!RET?'<span class="muted">No rule yet</span>':isDue(l)?'<span class="tag warn">Due for deletion</span>':`<span class="muted">Keep until ${esc(fmtDate(due))}</span>`;
    const conf=DP.del===l.id?`<tr><td colspan="5"><div class="note watch" style="margin:0">
      <p style="margin:0 0 6px"><b>Delete every record about ${esc(l.full_name)} for good?</b> Scores, attendance, notes, support plan, health notes, doctor's report, consents and messages are all deleted. This cannot be undone, and later backups will not have them. If the guardian may want a copy, download it first.</p>
      <p style="margin:0 0 6px"><label class="muted">Reason<br><select id="dp_reason"><option>The time for keeping records has ended</option><option>The guardian asked for deletion</option><option>Added by mistake</option><option>Other</option></select></label></p>
      <p style="margin:0 0 6px"><label class="muted">Type <b>${esc(first)}</b> to confirm<br><input type="text" id="dp_conf" autocomplete="off" style="max-width:220px"></label></p>
      <button class="primary" id="dp_go" data-first="${esc(first)}" style="margin-top:0;background:#b3261e" disabled>Delete for good</button> <button class="ghost" id="dp_cancel">Cancel</button></div></td></tr>`:"";
    return `<tr><td><b>${esc(l.full_name)}</b></td><td>${esc(CLASSID[l.class_id]||"")}</td><td>${l.left_on?esc(fmtDate(l.left_on+"T00:00:00")):"—"}</td><td>${st}</td>
      <td style="white-space:nowrap"><button class="ghost" data-dpx="${l.id}" ${DP.busy?"disabled":""}>${DP.busy===l.id?"Preparing…":"Download records"}</button> <button class="ghost" data-dpback="${l.id}">Bring back</button> <button class="ghost" data-dpdel="${l.id}">Delete records…</button></td></tr>${conf}`}).join("");
  return `<div class="panel" id="dp"><h2>Data protection</h2>
  <p class="muted" style="margin-top:0">Under the Kenya Data Protection Act 2019, a guardian may ask to see everything the school holds about their child, and records should not be kept longer than needed. To download the records of a child who is still at Matan, open their page and use “Download everything”.</p>
  <h3 style="margin:14px 0 6px">How long records are kept</h3>
  <p style="margin:0">Keep a child’s records for <select id="dp_ret"><option value="" ${RET===null?"selected":""}>not decided yet</option>${[1,2,3,5,7].map(opt).join("")}</select> after they leave. <button class="ghost" id="dp_retsave">Save</button></p>
  <p class="muted" style="margin:6px 0 0">Decide this with your advisor. Nothing is ever deleted by itself: the Overview tells you when a child’s time is up, and you decide.</p>
  <h3 style="margin:18px 0 6px">Children who have left (${DP.left.length})</h3>
  ${DP.left.length?`<div class="scroll"><table><thead><tr><th>Child</th><th>Class</th><th>Left</th><th>Records</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>`:`<p class="muted">No child has been marked as left. Use “Mark as left school” on a child’s page.</p>`}
  ${DP.msg?`<div class="note good" role="status">${esc(DP.msg)}</div>`:""}${DP.err?`<div class="note watch" role="alert">${esc(DP.err)}</div>`:""}
  <h3 style="margin:18px 0 6px">Records deleted</h3>
  ${DP.log.length?`<ul style="margin:0;padding-left:18px">${DP.log.map(x=>{const n=Object.values(x.records_deleted||{}).reduce((a,b)=>a+(+b||0),0);
    return `<li>${esc(fmtDate(x.erased_at))}: a ${esc(x.class_name||"")} child, ${n} record${n===1?"":"s"}. ${esc(x.reason)}${x.erased_by?" · "+esc(STAFF[x.erased_by]||""):""}</li>`}).join("")}</ul>
    <p class="muted" style="margin:6px 0 0">This list keeps no names, so it can show that records were deleted without keeping them.</p>`:`<p class="muted" style="margin:0">None yet.</p>`}</div>`;
}
function dpShow(){const p=$("dp");if(p){p.outerHTML=privacyPanel();bindPrivacy()}}
function bindPrivacy(){
  if(!isHead()||!PRIV_OK)return;
  if(!DP.loaded&&!S.dpLoading&&!GAVE.dp){S.dpLoading=true;loadDP().then(()=>{S.dpLoading=false;dpShow()}).catch(e=>{S.dpLoading=false;GAVE.dp=1;DP.err=(e&&e.message)||String(e);DP.loaded=true;dpShow()});return}
  const rs=$("dp_retsave");if(rs)rs.onclick=async()=>{
    const v=$("dp_ret").value,val=v===""?null:+v;DP.err="";DP.msg="";
    try{if(val===null)await run(sb.from("matan_settings").delete().eq("key","retention_years"));
      else await run(sb.from("matan_settings").upsert({key:"retention_years",value:val,updated_by:ME.id,updated_at:new Date().toISOString()},{onConflict:"key"}));
      RET=val;OV.loaded=false;DP.msg=val===null?"The rule was removed.":`Saved: records are kept for ${val} year${val===1?"":"s"} after a child leaves.`}catch(e){DP.err=(e&&e.message)||String(e)}
    dpShow()};
  document.querySelectorAll("[data-dpx]").forEach(b=>b.onclick=()=>exportLearner(b.dataset.dpx).then(dpShow));
  document.querySelectorAll("[data-dpback]").forEach(b=>b.onclick=async()=>{
    const l=DP.left.find(x=>x.id===b.dataset.dpback);if(!l||!confirm(`Bring ${l.full_name} back to the class lists?`))return;
    try{await run(sb.from("learners").update({active:true,left_on:null}).eq("id",l.id));DP.loaded=false;OV.loaded=false;await loadAll();render()}catch(e){fail(e)}});
  document.querySelectorAll("[data-dpdel]").forEach(b=>b.onclick=()=>{DP.del=DP.del===b.dataset.dpdel?null:b.dataset.dpdel;DP.msg="";DP.err="";dpShow()});
  const cc=$("dp_cancel");if(cc)cc.onclick=()=>{DP.del=null;dpShow()};
  const ci=$("dp_conf"),go=$("dp_go");
  if(ci&&go)ci.oninput=()=>{go.disabled=ci.value.trim().toLowerCase()!==go.dataset.first.toLowerCase()};
  if(go)go.onclick=async()=>{
    const l=DP.left.find(x=>x.id===DP.del);if(!l||go.disabled)return;
    go.disabled=true;go.textContent="Deleting…";
    try{
      if(PAR_OK)await sb.storage.from(PHOTO_BUCKET).remove([`kids/${l.id}.jpg`]).catch(()=>{});   // the photo file is not in a table
      const {data,error}=await sb.rpc("matan_erase_learner",{p_learner:l.id,p_reason:$("dp_reason").value});if(error)throw error;
      const n=Object.values(data||{}).reduce((a,b)=>a+(+b||0),0);
      DP.del=null;DP.loaded=false;OV.loaded=false;DP.msg=`Deleted ${n} record${n===1?"":"s"} about ${l.full_name}. Only a note without the name is kept.`;
      await loadDP();
    }catch(e){DP.err="Nothing was deleted: "+((e&&e.message)||e)}
    dpShow()};
}

/* ---------- staff (director) ---------- */
// The director adds teachers and sets roles. Creating a login needs the api/staff.js function on Vercel.
const SD={rows:[],loaded:false,msg:"",cred:null,row:null,add:{name:"",email:"",phone:"",role:"teacher",cls:"",pw:""}};
async function loadStaff(){SD.rows=await run(sb.from("staff").select("id,name,role,phone").order("name"));SD.loaded=true}
async function staffApi(body){
  const {data}=await sb.auth.getSession();
  const r=await fetch((CFG.API_URL||"")+"/api/staff",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+data.session.access_token},body:JSON.stringify(body)});
  let j={};try{j=await r.json()}catch(e){}
  if(!r.ok)throw new Error(j.error||("The staff service did not answer ("+r.status+"). Check that api/staff.js is deployed on Vercel."));
  return j;
}
const clsOf=id=>CLASSES.find(c=>TEACHID[c]===id)||"";
// The result of Save or New password, shown next to the buttons that were pressed.
function staffRowNote(r){
  const x=SD.row;if(!x||x.id!==r.id||x.busy)return "";
  if(x.form)return `<div class="note tip" style="margin:8px 0 0"><label><b>New password for ${esc(r.name)}</b><br>
    <input type="text" id="spw_val" autocomplete="off" spellcheck="false" placeholder="At least 8 characters" style="max-width:260px"></label>
    <button class="primary" id="spw_go" style="margin:6px 0 0">Set password</button> <button class="ghost" data-rowdone="1">Cancel</button>
    <br><span class="muted">Type the password you want, or leave it empty and the app makes one. Their old password stops working straight away.</span>${x.bad?`<div class="note watch" role="alert" style="margin:6px 0 0">${esc(x.bad)}</div>`:""}</div>`;
  if(x.err)return `<div class="note watch" role="alert" style="margin:8px 0 0">${esc(x.err)}</div>`;
  if(x.pw)return `<div class="note tip" role="status" style="margin:8px 0 0"><b>New password for ${esc(r.name)}:</b> <code>${esc(x.pw)}</code><br><span class="muted">Their old password no longer works. Write this down and give it to them now. It is not shown again, and they can change it after they sign in.</span> <button class="ghost" data-rowdone>Done</button></div>`;
  return `<div class="note good" role="status" style="margin:8px 0 0">${esc(x.msg)}</div>`;
}
function staffView(){
  const a=SD.add,opt=(v,t,cur)=>`<option value="${v}" ${cur===v?"selected":""}>${t}</option>`;
  const roleSel=(id,cur,dis)=>`<select id="sr_${id}" ${dis?"disabled":""}>${["teacher","senior","head"].map(r=>opt(r,ROLEN[r],cur)).join("")}</select>`;
  const clsSel=(id,cur)=>`<select id="sc_${id}"><option value="">No class</option>${classList().map(c=>opt(c,c,cur)).join("")}</select>`;
  return `<p class="muted" style="margin-top:0">Add teachers and choose what each person can do. <b>Teacher</b>: only their own class. <b>Senior teacher</b>: every class, and can approve questions, but cannot open Teaching insights or Staff. <b>Director</b>: everything.</p>
  ${SD.msg?`<div class="note good" role="status">${esc(SD.msg)}</div>`:""}
  ${SD.cred?`<div class="note tip" role="status"><b>Login for ${esc(SD.cred.name)}</b><br>Email: <code>${esc(SD.cred.email)}</code><br>Password: <code>${esc(SD.cred.password)}</code><br><span class="muted">Write this down and give it to them now. It is not shown again, and they can change it after they sign in.</span> <button class="ghost" id="creddone">Done</button></div>`:""}
  <div class="panel"><h2>Add a staff member</h2><div class="row2">
   <label class="muted" style="flex:2;min-width:200px">Full name<br><input type="text" id="s_name" style="width:100%" value="${esc(a.name)}"></label>
   <label class="muted" style="flex:2;min-width:200px">Email (their login)<br><input type="email" id="s_email" style="width:100%" value="${esc(a.email)}"></label></div>
   <div class="row2" style="margin-top:8px">
   <label class="muted">Phone (optional)<br><input type="text" id="s_phone" value="${esc(a.phone)}"></label>
   <label class="muted">Role<br><select id="s_role">${["teacher","senior","head"].map(r=>opt(r,ROLEN[r],a.role)).join("")}</select></label>
   <label class="muted">Class<br><select id="s_cls"><option value="">No class</option>${classList().map(c=>opt(c,c,a.cls)).join("")}</select></label>
   <label class="muted">Password (optional)<br><input type="text" id="s_pw" placeholder="Leave empty to make one" value="${esc(a.pw)}"></label></div>
   <button class="primary" id="s_add">Add staff member</button> <span class="muted">Class: the class this person teaches, if any. The director and senior teacher see every class either way.</span></div>
  <div class="panel"><h2>Staff</h2>${!SD.loaded?'<p class="muted">Loading…</p>':`<div class="scroll"><table><thead><tr><th>Name</th><th>Role</th><th>Class</th><th></th></tr></thead><tbody>
   ${SD.rows.map(r=>`<tr><td><b>${esc(r.name)}</b>${r.id===ME.id?' <span class="muted">(you)</span>':""}${r.phone?`<br><span class="muted">${esc(r.phone)}</span>`:""}</td><td>${roleSel(r.id,r.role,r.id===ME.id)}</td><td>${clsSel(r.id,clsOf(r.id))}</td>
    <td><button class="ghost" data-ssave="${r.id}" ${S.saving?"disabled":""}>${SD.row&&SD.row.id===r.id&&SD.row.busy==="save"?"Saving…":"Save"}</button> <button class="ghost" data-spw="${r.id}" ${S.saving?"disabled":""}>${SD.row&&SD.row.id===r.id&&SD.row.busy==="pw"?"Making…":"New password"}</button>${staffRowNote(r)}</td></tr>`).join("")}</tbody></table></div>`}</div>`+signinPanel()+privacyPanel()+backupPanel();
}
function bindStaff(){
  bindBackup();bindPrivacy();bindSignin();
  const keep=()=>{const g=id=>($(id)||{}).value||"";SD.add={name:g("s_name"),email:g("s_email"),phone:g("s_phone"),role:g("s_role")||"teacher",cls:g("s_cls"),pw:g("s_pw")}};
  ["s_name","s_email","s_phone","s_role","s_cls","s_pw"].forEach(id=>{const e=$(id);if(e)e.onchange=keep});
  const cd=$("creddone");if(cd)cd.onclick=()=>{SD.cred=null;render()};
  const ad=$("s_add");if(ad)ad.onclick=async()=>{
    keep();const a=SD.add;if(S.saving)return;
    if(!a.name.trim()||!a.email.trim()){S.err="Enter the name and the email address.";render();return}
    S.saving=true;
    try{const j=await staffApi({action:"create",email:a.email,name:a.name,phone:a.phone,role:a.role,class_name:a.cls,password:a.pw});
      SD.cred={name:a.name.trim(),email:j.email,password:j.password};SD.msg=`${a.name.trim()} was added.`;SD.add={name:"",email:"",phone:"",role:"teacher",cls:"",pw:""};S.err="";
      await loadAll();await loadStaff();render()}
    catch(e){fail(e)}finally{S.saving=false}};
  document.querySelectorAll("[data-ssave]").forEach(b=>b.onclick=async()=>{
    const id=b.dataset.ssave,role=$("sr_"+id).value,row=SD.rows.find(r=>r.id===id),cls=$("sc_"+id).value;if(!row||S.saving)return;
    const had=TEACHID[cls],hadName=had&&had!==id?(SD.rows.find(r=>r.id===had)||{}).name:"";
    S.saving=true;SD.row={id,busy:"save"};SD.msg="";render();
    try{
      if(role!==row.role)await run(sb.from("staff").update({role}).eq("id",id));
      for(const c of CLASSES){if(CLASSIDS[c]&&TEACHID[c]===id&&c!==cls)await run(sb.from("classes").update({teacher_id:null}).eq("id",CLASSIDS[c]))}
      if(cls&&TEACHID[cls]!==id)await run(sb.from("classes").update({teacher_id:id}).eq("id",CLASSIDS[cls]));
      await loadAll();await loadStaff();
      SD.row={id,msg:`Saved. ${row.name} is ${ROLEN[role]}${cls?`, class teacher of ${cls}`:", with no class"}.${hadName?` ${hadName} is no longer ${cls}’s class teacher.`:""}`};S.err=""}
    catch(e){SD.row={id,err:"Not saved: "+(e.message||e)}}
    finally{S.saving=false;render()}});
  document.querySelectorAll("[data-spw]").forEach(b=>b.onclick=async()=>{
    const id=b.dataset.spw,row=SD.rows.find(r=>r.id===id);if(!row||S.saving)return;
    SD.row={id,form:true};SD.msg="";render();const f=$("spw_val");if(f)f.focus()});
  const pg=$("spw_go");if(pg)pg.onclick=async()=>{
    const id=SD.row&&SD.row.id,pw=(($("spw_val")||{}).value||"").trim();if(!id||S.saving)return;
    if(pw&&pw.length<8){SD.row={id,form:true,bad:"The password must be at least 8 characters."};render();return}
    S.saving=true;SD.row={id,busy:"pw"};render();
    try{const j=await staffApi({action:"reset_password",staff_id:id,...(pw?{password:pw}:{})});SD.row={id,pw:j.password};S.err=""}
    catch(e){SD.row={id,err:"The password was not changed: "+(e.message||e)}}
    finally{S.saving=false;render()}};
  const pv=$("spw_val");if(pv)pv.onkeydown=e=>{if(e.key==="Enter"&&pg)pg.click()};
  document.querySelectorAll("[data-rowdone]").forEach(b=>b.onclick=()=>{SD.row=null;render()});
}

/* ---------- needs found in the doctor's report ---------- */
// The AI adapts questions from the RECORDED needs. This turns what the doctor's report says into recorded needs with one click.
// The keyword search below runs only in the browser, on text the viewer can already read. Nothing is sent anywhere.
const NEEDRX={visual:/\b(blind\w*|visual(?:ly)? impair\w*|low vision|partial(?:ly)? sighted|vision (?:loss|impair\w*)|sight loss)\b/i,
 hearing:/\b(deaf\w*|hearing (?:loss|impair\w*)|hard of hearing)\b/i,
 physical:/\b(cerebral palsy|wheelchair|physical(?:ly)? (?:disab\w*|impair\w*)|mobility|paraly\w*)\b/i,
 speech_language:/\b(speech|stammer\w*|stutter\w*|non-?verbal|language delay)\b/i,
 intellectual:/\b(intellectual|down(?:'s)? syndrome|developmental delay|learning disab\w*)\b/i};
const NEEDACC={visual:["Pre-Braille or Braille materials","Short, one-step instructions"],hearing:["Kenyan Sign Language","Seat near the front"],physical:["Extra time","Assistive device in use"],speech_language:["Picture or object cues","Short, one-step instructions"],intellectual:["Short, one-step instructions","Extra time"]};
function suggestedNeeds(l){
  const have=needsOf(l),out=new Set(),rep=l.report||"";
  Object.entries(NEEDRX).forEach(([k,rx])=>{if(rx.test(rep))out.add(k)});
  const m=((l.tier&&l.tier.reason)||"").match(/Possible needs: ([^.]*)\./);
  if(m)m[1].split(",").map(x=>x.trim()).forEach(lb=>{const k=Object.keys(NEEDLBL).find(k=>NEEDLBL[k]===lb);if(k&&k!=="other")out.add(k)});
  return [...out].filter(k=>!have.includes(k));
}
async function addNeeds(l,keys){
  for(const k of keys){
    await run(sb.from("learner_needs").insert({learner_id:l.id,need_type:k,detail:null,source:"Doctor’s report, recorded by "+(STAFF[ME.id]||"staff"),created_by:ME.id}));
    for(const a of NEEDACC[k]||[])await run(sb.from("learner_accommodations").upsert({learner_id:l.id,accommodation:a,applies_to:"both",active:true,created_by:ME.id},{onConflict:"learner_id,accommodation"}));
  }
}
function needsPrompt(l){
  if(!SUP_OK||!l.sup||!canEdit(l))return "";
  const ks=suggestedNeeds(l);
  if(!ks.length){
    const have=needsOf(l),left=Object.keys(NEEDLBL).filter(k=>!have.includes(k));if(!left.length)return "";
    return `<details class="panel" id="mneed" open><summary><b>Record a need</b> <span class="muted">(blind, deaf, and so on)</span></summary>
     <p class="muted" style="margin:6px 0">Use this when ${esc(l.name.split(" ")[0])} has a need that is not written in a doctor’s report yet. The AI then adapts the questions.</p>
     <select id="mn_sel">${left.map(k=>`<option value="${k}">${esc(NEEDLBL[k])}</option>`).join("")}</select>
     <button class="primary" id="mn_go">Record need</button></details>`;
  }
  const fn=esc(l.name.split(" ")[0]),acc=uniq(ks.flatMap(k=>NEEDACC[k]||[]));
  return `<div class="note watch" role="note" id="needsprompt"><b>${fn}’s doctor’s report mentions: ${ks.map(k=>esc(NEEDLBL[k])).join(", ")}.</b>
   That is not recorded in the Support plan yet. Until it is, the AI cannot adapt ${fn}’s questions.<br>
   ${l.sup.profile?ks.map(k=>`<button class="primary" data-addneed="${k}" style="margin:8px 8px 0 0">Record ${esc(NEEDLBL[k])} need</button>`).join(""):`<button class="primary" id="needs_plan" style="margin:8px 0 0">Add the support plan first</button> <span class="muted">It needs the guardian’s signed consent. The needs are recorded when you save it.</span>`}
   <br><span class="muted">Recording a need also turns on these accommodations, which you can change in the Support plan: ${acc.map(esc).join(", ")}.</span></div>`;
}

/* ---------- Stage 3: curriculum tick-off, small checks, report cards ---------- */
// End-of-term exams (assessment_records) are the ONLY thing that feeds the graph, the trend and the report card.
// Small checks are stored in check_records, so they can never move the graph.
let CHK_OK=false,COV_OK=false,CI=[],COVR={},CIDONE=false;
/* ----- curriculum design PDFs (migration 11) ----- */
// The PDFs are in a private Supabase storage bucket. A link that works for one hour is made when a staff member taps the button.
let PDF_OK=false;
const pdfFirst=(c,a)=>{const p=ciFor(c,a).map(i=>i.pdf_page).filter(Boolean);return p.length?Math.min(...p):null};
const pdfBtn=(c,page,label,title)=>PDF_OK?`<button class="ghost pdfb" data-pdf="${c}" data-pg="${page||""}" title="${esc(title||"Open the "+c+" curriculum design")}">${label}</button>`:"";
async function openPdf(c,page){
  const w=window.open("","_blank");  // opened straight away, so the browser does not block it
  try{
    const {data,error}=await sb.storage.from("curriculum").createSignedUrl(c+".pdf",3600);
    if(error||!data)throw new Error(/not.?found/i.test((error&&error.message)||"")?`The ${c} curriculum design could not be found. Either it has not been uploaded yet (in Supabase, open Storage > curriculum and upload it as ${c}.pdf), or this login is not set up as Matan staff.`:((error&&error.message)||"The curriculum design could not be opened."));
    const url=data.signedUrl+(page?"#page="+page:"");
    if(w)w.location.href=url;else location.href=url;
  }catch(e){if(w)w.close();fail(e)}
}
function bindPdf(){document.querySelectorAll("[data-pdf]").forEach(b=>b.onclick=e=>{e.preventDefault();e.stopPropagation();openPdf(b.dataset.pdf,+b.dataset.pg||0)})}
const CHKMAX=5;
const uniq=a=>[...new Set(a.filter(Boolean))];
// The director's name for the report card signature line (left blank if the account is just called "Director").
const STAFFHEAD=()=>{const h=STAFFROWS.find(x=>x.role==="head");return h&&!/^director$/i.test(h.name.trim())?h.name:""};
const termIdOf=label=>{const k=Object.keys(TERMID).find(k=>TERMID[k]===label);return k===undefined?null:Number(k)};

/* ----- curriculum tick-off ----- */
async function loadCurr(){
  const cols="id,cls,area,code,strand,name,lessons,term,sort";
  let it;try{it=await fetchAll("curriculum_items",cols+",pdf_page","sort");PDF_OK=!DEMO}catch(e){it=await fetchAll("curriculum_items",cols,"sort");PDF_OK=false}
  const cv=await fetchAll("curriculum_coverage","id,item_id,term_id,taught_on,taught_by","created_at");
  CI=it;COVR={};cv.forEach(c=>{COVR[c.item_id]=c});CIDONE=true;
}
const ciFor=(c,a)=>CI.filter(i=>i.cls===c&&i.area===a);
const covPct=items=>{const w=items.reduce((s,i)=>s+(i.lessons||1),0),d=items.filter(i=>COVR[i.id]).reduce((s,i)=>s+(i.lessons||1),0);return w?Math.round(100*d/w):0};
function covView(){
  if(!COV_OK)return `<div class="note watch">Curriculum tick-off needs migration-8. Run sql/migration-8-checks-curriculum-reports.sql in Supabase, then refresh this page.</div>`;
  if(!CIDONE)return `<p class="muted">Loading the curriculum…</p>`;
  const vis=visCls();if(!vis.length)return `<p class="muted">You are not set as the teacher of a class yet. Ask the director to assign you.</p>`;
  const c=vis.includes(S.ccls)?S.ccls:vis[0],a=S.carea||0,items=ciFor(c,a),can=isAdmin()||TEACHID[c]===ME.id,tid=CURID;
  const termN=items.filter(i=>COVR[i.id]&&COVR[i.id].term_id===tid).length;
  const groups=[];items.forEach(i=>{const k=i.strand||"";let g=groups.find(x=>x.k===k);if(!g){g={k,items:[]};groups.push(g)}g.items.push(i)});
  const overview=isAdmin()?`<details class="panel"><summary><b>Coverage across all classes</b></summary>
   <div class="scroll"><table><thead><tr><th>Class</th>${AREAS_PG.map((_,i)=>`<th>Area ${i+1}</th>`).join("")}<th>Whole class</th></tr></thead><tbody>
   ${classList().map(x=>`<tr><td>${x}</td>${[0,1,2,3,4].map(i=>`<td>${covPct(ciFor(x,i))}%</td>`).join("")}<td><b>${covPct(CI.filter(y=>y.cls===x))}%</b></td></tr>`).join("")}</tbody></table></div>
   <p class="muted" style="margin:6px 0 0">Area 1 to 5 follow each class’s own order of learning areas. Percentages count taught lessons, not just sub-strands.</p></details>`:"";
  return `<p class="muted" style="margin-top:0">Tick each sub-strand once you have finished teaching it. Ticks stay for the whole year and show on the termly report card for the term they were taught in. ${esc(CUR)} so far: <b>${termN}</b> sub-strand${termN===1?"":"s"} in this learning area.</p>
  <div class="tools">${vis.map(x=>`<button class="chip" data-cc="${x}" aria-pressed="${c===x}">${x} · ${esc(TEACH[x]||"")} · ${covPct(CI.filter(y=>y.cls===x))}%</button>`).join("")}</div>
  <div class="tabs" role="tablist" aria-label="Learning areas">${AR(c).map(x=>`<button class="tab" role="tab" data-a="${x.k}" aria-selected="${x.k===a}" tabindex="${x.k===a?0:-1}">${x.n} · ${covPct(ciFor(c,x.k))}%</button>`).join("")}</div>
  <div class="panel"><h2>${esc(AR(c)[a].full)} · ${c}</h2>
   ${PDF_OK?`<p style="margin:0 0 8px">${pdfBtn(c,pdfFirst(c,a),"📄 Open the "+c+" curriculum design"+(pdfFirst(c,a)?" at this area":""))}</p>`:""}
   <div class="bar" aria-hidden="true" style="margin:0 0 8px"><i style="width:${covPct(items)}%"></i></div>
   <p style="margin:0 0 10px"><b>${covPct(items)}%</b> taught <span class="muted">(${items.filter(i=>COVR[i.id]).length} of ${items.length} sub-strands)</span>
   ${can&&items.some(i=>!COVR[i.id])?` <button class="ghost" id="cov_all" style="margin-left:8px">Mark the whole area taught</button>`:""}</p>
   ${can&&!isAdmin()?`<p class="muted" style="margin:-4px 0 10px">Ticks are final. If one was ticked by mistake, ask the director or the senior teacher to untick it.</p>`:""}
   ${!items.length?`<p class="muted">No sub-strands loaded for this area.</p>`:groups.map(g=>`${g.k?`<h3 style="margin:14px 0 4px;font-size:1rem">${esc(g.k)}</h3>`:""}
    ${g.items.map(i=>{const v=COVR[i.id];return `<label class="acc" style="display:flex;gap:8px;align-items:flex-start;padding:6px 0;border-bottom:1px solid var(--line)"><input type="checkbox" data-ci="${i.id}" ${v?"checked":""} ${can&&(!v||isAdmin())?"":"disabled"} aria-label="Taught: ${esc(i.name)}">
     <span style="flex:1"><b>${esc(i.code)}</b> ${esc(i.name)} <span class="muted">${i.lessons?i.lessons+" lessons":""}${i.term?" · planned Term "+i.term:""}</span>${i.pdf_page?" "+pdfBtn(c,i.pdf_page,"p. "+i.pdf_page,"Open the curriculum design at page "+i.pdf_page):""}
     ${v?`<br><span class="tag ok">Taught ${esc(fmtDate(v.taught_on+"T00:00:00"))}${v.term_id&&TERMID[v.term_id]?" · "+esc(TERMID[v.term_id]):""}${v.taught_by&&STAFF[v.taught_by]?" · "+esc(STAFF[v.taught_by]):""}</span>`:""}</span></label>`}).join("")}`).join("")}</div>${overview}`;
}
function bindCov(){
  const m=$("main");bindPdf();
  m.querySelectorAll("[data-cc]").forEach(b=>b.onclick=()=>{S.ccls=b.dataset.cc;S.carea=0;render()});
  m.querySelectorAll(".tab[data-a]").forEach(b=>b.onclick=()=>{S.carea=+b.dataset.a;rr()});
  m.querySelectorAll("[data-ci]").forEach(b=>b.onchange=async()=>{
    if(!b.checked&&!isAdmin()){b.checked=true;return}  // only the director or senior teacher may untick (the database checks too)
    if(S.saving){b.checked=!b.checked;return}S.saving=true;const id=b.dataset.ci;
    try{
      if(b.checked)await run(sb.from("curriculum_coverage").insert({item_id:id,term_id:CURID||null,taught_by:ME.id,taught_on:todayStr()}));
      else{
        // the director or senior teacher unticks through matan_untick (migration 14), which checks the role itself
        const {error}=await sb.rpc("matan_untick",{p_item:id});
        if(error){
          if(!/matan_untick|PGRST202|function/i.test((error.message||"")+(error.code||"")))throw error;
          const gone=await run(sb.from("curriculum_coverage").delete().eq("item_id",id).select("id"));  // before migration 14
          if(!gone.length)throw new Error("The database did not allow the untick, so the tick stays. Run SQL/Migration 14 untick curriculum in Supabase, then try again.");
        }
      }
      await loadCurr();S.err="";rr();
    }catch(e){fail(e)}finally{S.saving=false}});
  const all=$("cov_all");if(all)all.onclick=async()=>{
    if(S.saving)return;const c=S.ccls||visCls()[0],a=S.carea||0,rows=ciFor(c,a).filter(i=>!COVR[i.id]).map(i=>({item_id:i.id,term_id:CURID||null,taught_by:ME.id,taught_on:todayStr()}));
    if(!rows.length)return;S.saving=true;
    try{await run(sb.from("curriculum_coverage").insert(rows));await loadCurr();S.err="";rr()}catch(e){fail(e)}finally{S.saving=false}};
}

/* ----- small checks ----- */
async function loadChecks(l){
  if(!CHK_OK){l.chk=[];l.cnotes=[];l.chkLoaded=true;return}
  const [rows,notes]=await Promise.all([
    run(sb.from("check_records").select("batch_id,area,score,term_id,entered_at").eq("learner_id",l.id).order("entered_at").range(0,999)),
    run(sb.from("assessment_notes").select("id,batch_id,area,avg_score,body,source,created_at,term_id").eq("learner_id",l.id).order("created_at"))]);
  const by={};
  rows.forEach(r=>{const b=by[r.batch_id]=by[r.batch_id]||{id:r.batch_id,a:r.area,t:r.term_id,at:r.entered_at,sc:[]};const v=sv(r.score);if(num(v))b.sc.push(v)});
  l.chk=Object.values(by).map(b=>({...b,avg:b.sc.length?avg(b.sc):null})).sort((x,y)=>new Date(x.at)-new Date(y.at));
  l.cnotes=notes;l.chkLoaded=true;
}
function checksPanel(l){
  if(!CHK_OK)return "";
  const fn=esc(l.name.split(" ")[0]),ch=(l.chk||[]).slice().reverse().slice(0,6);
  return `<div class="panel"><h2>Small checks</h2>
  <p class="muted" style="margin-top:0">Quick checks between terms. They give the teacher a short note but never change the graph, the trend or the report card. Only the end-of-term exam does that.</p>
  ${ch.length?ch.map(b=>{const n=(l.cnotes||[]).find(x=>x.batch_id===b.id);return `<div class="nt"><span class="muted">${esc(fmtDate(b.at))} · ${esc(AR(l.cls)[b.a].full)}${b.avg!==null?" · average "+f1(b.avg):""}</span>${n?`<br>${esc(n.body)} <span class="tag ${n.source==="ai"?"warn":""}">${n.source==="ai"?"AI draft, approved by a teacher":n.source==="teacher"?"Teacher’s note":"Auto note"}</span>`:""}</div>`}).join(""):`<p class="muted">No small checks for ${fn} yet.</p>`}
  ${canEdit(l)?`<button class="ghost" id="gochk2">Start a small check</button>`:""}</div>`;
}
const checkQs=(l,A)=>{
  const s=S.chk;if(s.qs[A])return s.qs[A];
  const taught=CI.filter(i=>i.cls===l.cls&&i.area===A&&COVR[i.id]).map(i=>i.name.toLowerCase());
  const hit=q=>!!q.sub&&taught.some(t=>t.includes(q.sub.toLowerCase())||q.sub.toLowerCase().includes(t));
  const all=QA(l.cls,A);
  return s.qs[A]=all.filter(hit).concat(all.filter(q=>!hit(q))).slice(0,CHKMAX).map(q=>({...q,hit:hit(q)}));
};
async function beginCheck(id){
  const l=byId(id);
  try{if(COV_OK&&!CIDONE)await loadCurr();if(CHK_OK&&!l.chkLoaded)await loadChecks(l)}catch(e){return fail(e)}
  const first=AR(l.cls).find(a=>QA(l.cls,a.k).length);
  S.chk={id,area:first?first.k:0,qs:{},g:{0:[],1:[],2:[],3:[],4:[]},sc:{0:[],1:[],2:[],3:[],4:[]},n:{0:[],1:[],2:[],3:[],4:[]},qi:0,msg:"",done:null,busy:false};
  S.view="check";S.err="";render();
}
function checkRuleNote(l,A,items,av,prev){
  const nums=items.filter(i=>num(i.score)),strong=uniq(nums.filter(i=>i.score>=4).map(i=>i.sub||i.code)),weak=uniq(nums.filter(i=>i.score<=2).map(i=>i.sub||i.code));
  const k=kicd(av);
  let t=`${AR(l.cls)[A].full}: average ${f1(av)} out of 5${k?" ("+k.c+")":""}.`;
  if(strong.length)t+=` Secure in ${strong.slice(0,3).join(", ")}.`;
  if(weak.length)t+=` Practise ${weak.slice(0,3).join(", ")} again, with real objects and short, repeated turns.`;else t+=" Keep building on this with the next sub-strand.";
  if(prev!==null&&prev!==undefined)t+=` The last small check in this area averaged ${f1(prev)}.`;
  return t;
}
async function requestNote(mode,l,payload){
  const {data}=await sb.auth.getSession();
  const r=await fetch((CFG.API_URL||"")+"/api/ai-note",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+data.session.access_token},body:JSON.stringify({mode,learner_id:l.id,class:l.cls,...payload})});
  let j={};try{j=await r.json()}catch(e){}
  if(!r.ok)throw new Error(j.error||("The AI service did not answer ("+r.status+"). Check that api/ai-note.js is deployed on Vercel."));
  return j.note;
}
async function finishCheck(l,s,A){
  const qs=checkQs(l,A),batch=(crypto&&crypto.randomUUID)?crypto.randomUUID():"xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g,c=>{const r=Math.random()*16|0;return (c==="x"?r:(r&3|8)).toString(16)});
  const rows=qs.map((q,i)=>({batch_id:batch,learner_id:l.id,term_id:CURID||null,area:A,competency_id:String(q.id),variant_id:q.va?String(q.va):null,rater_id:ME.id,rater_role:myRole(),score:String(s.g[A][i]),support_code:s.sc[A][i]||"R0",comment:(s.n[A][i]||"").trim()||null}));
  await run(sb.from("check_records").insert(rows));
  const items=qs.map((q,i)=>({code:q.c,strand:q.st,sub:q.sub,score:s.g[A][i]})),nums=items.map(i=>i.score).filter(num),av=nums.length?avg(nums):null;
  const prevB=(l.chk||[]).filter(b=>b.a===A&&b.avg!==null).pop(),prev=prevB?prevB.avg:null;
  const taught=CI.filter(i=>i.cls===l.cls&&i.area===A&&COVR[i.id]&&COVR[i.id].term_id===CURID).map(i=>i.name).slice(0,12);
  let note=checkRuleNote(l,A,items,av===null?0:av,prev),src="rules",aiErr="";
  if(av!==null&&(l.aic||hasAIConsent(l))){
    try{note=await requestNote("check",l,{area:AR(l.cls)[A].full,term:CUR,average:av,previous:prev,items,taught});src="ai"}
    catch(e){aiErr=e.message}
  }
  s.done={batch,area:A,avg:av,note,src,aiErr,saved:false};
  await loadChecks(l);
}
function checkView(){
  const s=S.chk,l=byId(s.id),A=s.area,fn=esc(l.name.split(" ")[0]);
  const head=`<div class="who"><div style="display:flex;gap:12px;align-items:center">${av(l,56)}<div><h2>Small check: ${esc(l.name)}</h2><span class="muted">${l.cls} · ${esc(TEACH[l.cls]||"")} · does not change the term results</span></div></div><button class="ghost" id="toq">Back</button></div>`;
  if(s.done){const d=s.done,k=kicd(d.avg);
    return head+`<div class="panel"><h2>${esc(AR(l.cls)[d.area].full)} check saved</h2>
    <p>${d.avg!==null?`${fn} averaged <b>${f1(d.avg)}</b> out of 5${k?` (${k.c})`:""}. `:""}<span class="muted">This is not part of the term results.</span></p>
    ${d.saved?`<div class="note good">Insight saved to ${fn}’s profile.</div>`:`<p class="muted" style="margin:0 0 4px"><b>Short insight</b> ${d.src==="ai"?`<span class="tag warn">Written by AI. Read it, change anything you like, then save it.</span>`:`<span class="tag">Written from the scores. Edit it if you wish.</span>`}</p>
     ${d.aiErr?`<div class="note tip">${esc(d.aiErr)} A simple note was written from the scores instead.</div>`:""}
     <textarea id="ck_note" rows="4" style="width:100%" aria-label="Insight">${esc(d.note)}</textarea>
     <p><button class="primary" id="ck_save" style="margin:0">Save insight</button> <button class="ghost" id="ck_skip">Do not save an insight</button></p>`}
    <p><button class="ghost" id="ck_more">Check another area</button> <button class="ghost" id="toprof">Open profile</button></p></div>`}
  const tabs=`<div class="tabs" role="tablist" aria-label="Learning areas">${AR(l.cls).map(a=>`<button class="tab" role="tab" data-a="${a.k}" aria-selected="${a.k===A}" tabindex="${a.k===A?0:-1}">${a.n}</button>`).join("")}</div>`;
  const qs=checkQs(l,A);
  if(!qs.length)return head+tabs+`<div class="panel"><p class="muted" style="margin:0">There are no approved questions for ${esc(AR(l.cls)[A].full)} in ${l.cls} yet. Pick another area or add questions in the Question bank.</p></div>`;
  const g=s.g[A],au=((s.au=s.au||{})[A]=s.au[A]||{});preNA(l,qs,g,au);
  const q=qs[s.qi],n=qs.length,scored=g.filter(x=>x!==undefined).length;
  return head+tabs+`<div class="stage"><p class="muted" style="margin:0 0 8px">${esc(AR(l.cls)[A].full)} · Question ${s.qi+1} of ${n}${q.hit?" · <span class=\"tag ok\">taught this year</span>":""}</p>
   ${q.st?`<p class="muted" style="margin:0 0 8px"><b>${esc(q.c)}</b> · ${esc(q.st)}${q.sub?" · "+esc(q.sub):""}</p>`:""}
   ${isBlind(l)&&!s.pic?`<p class="muted" style="margin:0 0 8px"><b>Picture hidden.</b> Read the question aloud and use real objects ${fn} can touch. <button class="ghost" id="showpic">Show picture</button></p>`:`<div class="big">${q.s}</div>`}<p class="ask">${esc(askText(l,q))}</p>${blindNote(l,q,g,au,s.qi)}</div>
  <div class="panel"><p style="margin-top:0"><b>Look for:</b> ${esc(q.l)}</p>
   <div class="pick" role="group" aria-label="Score">${GR.map(x=>`<button class="${num(x)?"":"sm"}" data-v="${x}" aria-pressed="${g[s.qi]===x}">${x}</button>`).join("")}</div>
   <p class="rub muted">${g[s.qi]===undefined?"Choose a score from 0 to 5, or NA or DA.":num(g[s.qi])?`${g[s.qi]}: ${G[g[s.qi]]}`:`${g[s.qi]}: ${GL[g[s.qi]]}`}</p>
   <div class="row2"><label class="muted">Support to give<br><select id="sc">${Object.keys(SUP).map(k=>`<option value="${k}" ${(s.sc[A][s.qi]||"R0")===k?"selected":""}>${k} · ${SUP[k]}</option>`).join("")}</select></label>
   <label class="muted" style="flex:1;min-width:220px">Comment (optional)<br><textarea id="qn" rows="2" style="width:100%">${esc(s.n[A][s.qi]||"")}</textarea></label></div>
   <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px"><button class="ghost" id="prevq" ${s.qi===0?"disabled":""}>Previous question</button><button class="ghost" id="nextq" ${s.qi===n-1?"disabled":""}>Next question</button></div></div>
  <div class="panel"><p style="margin-top:0">You have scored ${scored} of ${n} questions.</p>${s.msg?`<div class="note watch">${esc(s.msg)}</div>`:""}
   <button class="primary" id="ck_done" style="margin-top:0" ${s.busy?"disabled":""}>${s.busy?"Saving…":"Finish small check"}</button></div>`;
}
function bindCheck(){
  const s=S.chk,l=byId(s.id),A=s.area,on=(id,f)=>{const e=$(id);if(e)e.onclick=f};
  on("toq",()=>{S.view="queue";S.chk=null;render()});
  on("toprof",()=>{S.sel=l.id;S.view="profile";S.chk=null;render()});
  on("ck_more",()=>{s.done=null;s.qi=0;rr()});
  on("ck_skip",()=>{s.done.saved=true;s.done.skipped=true;rr()});
  on("ck_save",async()=>{
    const body=($("ck_note").value||"").trim();if(!body||S.saving)return;S.saving=true;
    try{
      const d=s.done,edited=body!==d.note;
      await run(sb.from("assessment_notes").insert({learner_id:l.id,kind:"check",batch_id:d.batch,term_id:CURID||null,area:d.area,avg_score:d.avg,body,source:edited?"teacher":d.src,created_by:ME.id}));
      await loadChecks(l);d.saved=true;S.err="";rr();
    }catch(e){fail(e)}finally{S.saving=false}});
  if(s.done)return;
  on("showpic",()=>{s.pic=true;rr()});
  on("prevq",()=>{s.qi--;rr()});on("nextq",()=>{s.qi++;rr()});
  const qn=$("qn");if(qn)qn.oninput=()=>{s.n[A][s.qi]=qn.value};
  const sc=$("sc");if(sc)sc.onchange=()=>{s.sc[A][s.qi]=sc.value};
  document.querySelectorAll(".tab").forEach(b=>b.onclick=()=>{s.area=+b.dataset.a;s.qi=0;s.msg="";rr()});
  document.querySelectorAll(".pick button").forEach(b=>b.onclick=()=>{s.g[A][s.qi]=gv(b.dataset.v);s.msg="";rr()});
  on("ck_done",async()=>{
    const qs=checkQs(l,A),missing=qs.map((_,i)=>i).filter(i=>s.g[A][i]===undefined);
    if(missing.length){s.qi=missing[0];s.msg=`Question ${missing[0]+1} still needs a score${missing.length>1?` (and ${missing.length-1} more)`:""}. Choose a score, or NA if you did not ask it.`;rr();return}
    if(S.saving)return;S.saving=true;s.busy=true;rr();
    try{await finishCheck(l,s,A);S.err=""}catch(e){S.err=e.message||String(e)}finally{S.saving=false;s.busy=false;rr()}
  });
}

/* ----- termly report card ----- */
const RCN={};  // report comment cache: learnerId|termId -> {t,h,loaded}
async function loadRC(l,tid){
  const k=l.id+"|"+tid;
  if(!CHK_OK||!tid){RCN[k]={t:"",h:"",loaded:true};return}
  const r=await run(sb.from("report_comments").select("teacher_comment,head_comment").eq("learner_id",l.id).eq("term_id",tid).maybeSingle());
  RCN[k]={t:(r&&r.teacher_comment)||"",h:(r&&r.head_comment)||"",loaded:true};
}
// One report card. "one" is the card shown on screen (its comments update while they are typed);
// class printing makes one card per child.
function rcCard(l,label,one){
  const labels=l.labels,ix=labels.indexOf(label),sc=l.scores[ix],pv=ix>0?l.scores[ix-1]:null,tid=termIdOf(label);
  const rc=RCN[l.id+"|"+tid];
  const ov=avg(sc),ok=kicd(ov),pov=pv?avg(pv):null;
  const taught=COV_OK&&CIDONE?CI.filter(i=>i.cls===l.cls&&COVR[i.id]&&COVR[i.id].term_id===tid):[];
  const total=COV_OK&&CIDONE?CI.filter(i=>i.cls===l.cls).length:0;
  const nChecks=(l.chk||[]).filter(b=>b.t===tid).length;
  const nextT=TERMS[TERMS.indexOf(label)+1]||"";
  return `<div class="rcard" ${one?'id="rcard"':""}><div class="rc-h">${SCH.logo?`<img class="rc-logo" src="${esc(SCH.logo)}" alt="${esc(SCH.name)} logo">`:""}
    <div class="rc-school"><h2>${esc(SCH.name)}</h2>${SCH.motto?`<p class="rc-motto">${esc(SCH.motto)}</p>`:""}
    <p class="rc-contact">${[SCH.address,SCH.phone,[SCH.email,SCH.web].filter(Boolean).join(" · ")].filter(Boolean).map(esc).join("<br>")}</p></div></div>
   <p class="rc-title">Termly Report Card · ${esc(label)}</p>${DEMO?`<p class="rc-demo">Sample report card · made-up child · not a real record</p>`:""}
   <dl class="facts"><div><dt>Learner</dt><dd>${esc(l.name)}</dd></div><div><dt>Class</dt><dd>${l.cls}</dd></div><div><dt>Class teacher</dt><dd>${esc(TEACH[l.cls]||"")}</dd></div><div><dt>Age</dt><dd>${l.age!==null?l.age+" years":"—"}</dd></div><div><dt>Attendance</dt><dd>${l.att!==null?l.att+"%":"Not recorded"}</dd></div></dl>
   <table><thead><tr><th>Learning area</th><th>Score (0 to 5)</th><th>KICD level</th>${pv?"<th>Last term</th>":""}</tr></thead><tbody>
   ${AR(l.cls).map(a=>{const x=kicd(sc[a.k]);return `<tr><td>${esc(a.full)}</td><td>${cell(sc[a.k])}</td><td>${x.c} <span class="muted">${x.t}</span></td>${pv?`<td>${cell(pv[a.k])}</td>`:""}</tr>`}).join("")}
   <tr><td><b>Overall</b></td><td><b>${f1(ov)}</b></td><td><b>${ok.c}</b> <span class="muted">${ok.t}</span></td>${pv?`<td>${f1(pov)}</td>`:""}</tr></tbody></table>
   <p class="muted" style="font-size:.85rem">Scores come from the end-of-term exam. EE = Exceeds Expectations (4.5 and above), ME = Meets Expectations (2.5 to 4.4), AE = Approaches Expectations (1.5 to 2.4), BE = Below Expectations (under 1.5).</p>
   ${COV_OK&&CIDONE?`<h3>What we learned this term</h3>${taught.length?`<p>${taught.length} of ${total} sub-strands in the ${l.cls} curriculum were taught in ${esc(label)}.</p>${AR(l.cls).map(a=>{const t=taught.filter(i=>i.area===a.k);return t.length?`<p style="margin:2px 0"><b>${esc(a.n)}:</b> ${t.map(i=>esc(i.name)).join(", ")}</p>`:""}).join("")}`:`<p class="muted">No curriculum sub-strands were ticked as taught for this term.</p>`}`:""}
   ${nChecks?`<p class="muted" style="font-size:.85rem">${nChecks} small check${nChecks===1?"":"s"} were done this term. They help the teacher plan and are not part of the scores above.</p>`:""}
   <h3>Class teacher’s comment</h3><p ${one?'id="rc_t_out"':""} class="rc-c">${rc&&rc.t?esc(rc.t):'<span class="muted">—</span>'}</p>
   <h3>Director’s comment</h3><p ${one?'id="rc_h_out"':""} class="rc-c">${rc&&rc.h?esc(rc.h):'<span class="muted">—</span>'}</p>
   <div class="sign">
    <div><div class="sl"></div><b>Class teacher</b><span class="muted who">${esc(TEACH[l.cls]&&TEACH[l.cls]!=="Not assigned"?TEACH[l.cls]:"")}</span><div class="sd">Date: ______________</div></div>
    <div><div class="sl"></div><b>Director</b><span class="muted who">${esc(STAFFHEAD()||"")}</span><div class="sd">Date: ______________</div></div>
    <div><div class="sl"></div><b>Parent or guardian</b><span class="muted who"></span><div class="sd">Date: ______________</div></div></div>
   <div class="rc-foot"><span>School stamp</span><span>${nextT?`Next term (${esc(nextT)}) begins: ______________`:"Next term begins: ______________"}</span><span>Printed ${fmtDate(Date.now())}</span></div></div>`;
}
function repView(){
  const vis=visCls();if(!vis.length)return `<p class="muted">You are not set as the teacher of a class yet.</p>`;
  const c=vis.includes(S.rcls)?S.rcls:vis[0],ls=L.filter(l=>l.cls===c),l=ls.find(x=>x.id===S.rsel)||null;
  const picker=`<div class="noprint"><p class="muted" style="margin-top:0">The termly report card is built from the end-of-term exam only. It shows scores, KICD levels, attendance and what was taught. It never shows support tiers, needs or health notes, so it is safe to print for parents.</p>
  <div class="tools">${vis.map(x=>`<button class="chip" data-rc="${x}" aria-pressed="${c===x}">${x} · ${esc(TEACH[x]||"")}</button>`).join("")}</div>
  <p><label class="muted">Learner<br><select id="rp_l"><option value="">Choose a learner</option>${ls.map(x=>`<option value="${x.id}" ${S.rsel===x.id?"selected":""}>${esc(x.name)}${has(x)?"":" (no term exam yet)"}</option>`).join("")}</select></label></p>
  ${(()=>{const ts=TERMS.filter(t=>ls.some(x=>x.labels.includes(t))),ct=ts.includes(S.rct)?S.rct:ts[ts.length-1];
    return ts.length?`<div class="panel" style="margin:0 0 16px"><h2 style="margin-bottom:6px">Whole class</h2><p style="margin:0">
     <label class="muted">Term <select id="rp_ct">${ts.slice().reverse().map(t=>`<option ${t===ct?"selected":""}>${esc(t)}</option>`).join("")}</select></label>
     <button class="ghost" id="rp_sheet">Print exam results sheet</button> <button class="ghost" id="rp_all" ${S.rpBusy?"disabled":""}>${S.rpBusy?"Preparing…":`Print all report cards (${ls.filter(x=>x.labels.includes(ct)).length})`}</button></p>
     <p class="muted" style="margin:6px 0 0">Each report card prints on its own A4 page. Save the comments first: what is saved is what prints.</p></div>`:""})()}</div>`;
  if(!l)return picker;
  if(!has(l))return picker+`<div class="note tip">${esc(l.name)} has no end-of-term exam with all five areas scored yet, so there is no report card to show. Finish the ${esc(CUR)} end-of-term exam first.</div>`;
  const labels=l.labels,label=labels.includes(S.rterm)?S.rterm:labels[labels.length-1],ix=labels.indexOf(label),sc=l.scores[ix],pv=ix>0?l.scores[ix-1]:null,tid=termIdOf(label);
  const k=l.id+"|"+tid,rc=RCN[k];
  const ov=avg(sc),ok=kicd(ov),pov=pv?avg(pv):null;
  const taught=COV_OK&&CIDONE?CI.filter(i=>i.cls===l.cls&&COVR[i.id]&&COVR[i.id].term_id===tid):[];
  const total=COV_OK&&CIDONE?CI.filter(i=>i.cls===l.cls).length:0;
  const edT=canEdit(l)&&CHK_OK,edH=isHead()&&CHK_OK,aiOk=edT&&(l.aic||hasAIConsent(l));
  const nChecks=(l.chk||[]).filter(b=>b.t===tid).length;
  const nextT=TERMS[TERMS.indexOf(label)+1]||"";
  const card=rcCard(l,label,true);
  const edit=`<div class="panel noprint"><h2>Term and comments</h2>
   <p><label class="muted">Term<br><select id="rp_t">${labels.slice().reverse().map(x=>`<option ${x===label?"selected":""}>${esc(x)}</option>`).join("")}</select></label>
   <button class="primary" id="rp_print" style="margin:0 0 0 12px">Print or save as PDF</button></p>
   ${!CHK_OK?`<p class="muted">Comments need migration-8. The card can still be printed without them.</p>`:!rc?`<p class="muted">Loading comments…</p>`:`
   ${edT?`<label class="muted">Class teacher’s comment<br><textarea id="rc_t" rows="4" style="width:100%">${esc(rc.t)}</textarea></label>
    ${aiOk?`<p style="margin:4px 0"><button class="ghost" id="rc_ai" ${S.aiBusy==="rc"?"disabled":""}>${S.aiBusy==="rc"?"Drafting…":"Draft a comment with AI"}</button> <span class="muted">The AI sees only the scores. Read it and edit it before you save.</span></p>`:`<p class="muted" style="margin:4px 0">${l.aic||hasAIConsent(l)?"":"AI drafting needs the guardian’s AI consent on the learner’s page."}</p>`}`:`<p class="muted">Only this class’s teacher or the director can write the teacher’s comment.</p>`}
   ${edH?`<label class="muted">Director’s comment<br><textarea id="rc_h" rows="3" style="width:100%">${esc(rc.h)}</textarea></label>`:""}
   ${edT||edH?`<p><button class="primary" id="rc_save" style="margin:0">Save comments</button> <span class="toast" role="status">${esc(S.rmsg||"")}</span></p>`:""}`}</div>`;
  return picker+edit+card;
}
async function ensureRep(){
  const l=byId(S.rsel);if(!l||!has(l))return;
  const label=l.labels.includes(S.rterm)?S.rterm:l.labels[l.labels.length-1],tid=termIdOf(label),k=l.id+"|"+tid;
  if(S.repBusy||GAVE["r"+k])return;
  const need=[];
  if(COV_OK&&!CIDONE)need.push(loadCurr());
  if(CHK_OK&&!l.chkLoaded)need.push(loadChecks(l));
  if(!RCN[k])need.push(loadRC(l,tid));
  if(!need.length)return;
  S.repBusy=true;
  try{await Promise.all(need)}catch(e){S.repBusy=false;GAVE["r"+k]=1;return fail(e)}
  S.repBusy=false;rr();
}
function bindRep(){
  const m=$("main");
  const ct=$("rp_ct");if(ct)ct.onchange=()=>{S.rct=ct.value;rr()};
  const c0=()=>{const v=visCls();return v.includes(S.rcls)?S.rcls:v[0]};
  const sh=$("rp_sheet");if(sh)sh.onclick=()=>printExamSheet(c0(),($("rp_ct")||{}).value);
  const al=$("rp_all");if(al)al.onclick=()=>printAllCards(c0(),($("rp_ct")||{}).value);
  m.querySelectorAll("[data-rc]").forEach(b=>b.onclick=()=>{S.rcls=b.dataset.rc;S.rsel=null;S.rterm=null;render()});
  const pl=$("rp_l");if(pl)pl.onchange=()=>{S.rsel=pl.value||null;S.rterm=null;S.rmsg="";render()};
  const pt=$("rp_t");if(pt)pt.onchange=()=>{S.rterm=pt.value;S.rmsg="";render()};
  const pr=$("rp_print");if(pr)pr.onclick=()=>{
    const l=byId(S.rsel),old=document.title,lab=l&&(l.labels.includes(S.rterm)?S.rterm:l.labels[l.labels.length-1]);
    if(l)document.title=`Report card - ${l.name} - ${lab}`;  // becomes the PDF file name
    window.print();setTimeout(()=>{document.title=old},500)};
  const t=$("rc_t"),h=$("rc_h");
  const live=(el,out)=>{if(el)el.oninput=()=>{const o=$(out);if(o)o.textContent=el.value||"—"}};live(t,"rc_t_out");live(h,"rc_h_out");
  const l=byId(S.rsel);if(!l||!has(l))return;
  const label=l.labels.includes(S.rterm)?S.rterm:l.labels[l.labels.length-1],tid=termIdOf(label),rc=RCN[l.id+"|"+tid];
  const ai=$("rc_ai");if(ai)ai.onclick=async()=>{
    if(S.saving)return;S.saving=true;S.aiBusy="rc";if(t)rc.t=t.value;if(h)rc.h=h.value;rr();
    try{
      const ix=l.labels.indexOf(label),sc=l.scores[ix],pv=ix>0?l.scores[ix-1]:null;
      const note=await requestNote("report",l,{term:label,average:avg(sc),previous:pv?avg(pv):null,areas:AR(l.cls).map(a=>({area:a.full,score:sc[a.k],level:(kicd(sc[a.k])||{}).c})),attendance:l.att});
      rc.t=note;S.rmsg="AI draft added. Read it and press Save comments.";S.err=""
    }catch(e){S.err=e.message}finally{S.saving=false;S.aiBusy=null;rr()}};
  const sv2=$("rc_save");if(sv2)sv2.onclick=async()=>{
    if(S.saving||!tid)return;S.saving=true;
    try{
      const row={learner_id:l.id,term_id:tid};
      if(t){row.teacher_comment=t.value.trim()||null;row.teacher_by=ME.id}
      if(h&&isHead()){row.head_comment=h.value.trim()||null;row.head_by=ME.id}
      await run(sb.from("report_comments").upsert(row,{onConflict:"learner_id,term_id"}));
      if(t)rc.t=t.value.trim();if(h)rc.h=h.value.trim();S.rmsg="Saved.";S.err="";rr()
    }catch(e){fail(e)}finally{S.saving=false}};
}

/* ---------- the parent page (parent.html, migration 18) ---------- */
// Parents read one small summary per child (parent_snapshots), never the staff tables. The staff app writes it by
// itself after loading, from the same figures as the term update and the report card: first name, class, attendance,
// the level in each learning area, what the child does best, one tip for home, and the teacher-checked AI summary
// for parents. Never support tiers, needs, health, teacher notes or other children. Only changed summaries are sent.
let PSYNC_T=0,PSYNC_BUSY=false,PSYNC_AGAIN=false,PSYNC_ERR="";
// Runs in the background. A failure is shown on Parents > Invite parents (not only in the console), and a request
// that comes while a sync is running is done right after it (so a newly added child is never missed).
function parentSyncSoon(){if(!PAR_OK)return;clearTimeout(PSYNC_T);PSYNC_T=setTimeout(()=>parentSync().then(()=>{PSYNC_ERR=""}).catch(e=>{PSYNC_ERR=(e&&e.message)||"unknown error";console.warn("Parent page:",PSYNC_ERR)}),2500)}
const strHash=t=>{let h=5381;for(let i=0;i<t.length;i++)h=(h*33^t.charCodeAt(i))>>>0;return h.toString(36)};
function parentData(l,ins){
  const s=pmScores(l),ks=s?s.sc.map((v,k)=>[v,k]).filter(x=>x[0]!==null):[];
  const hi=ks.length?ks.reduce((a,b)=>b[0]>a[0]?b:a):null,low=ks.length?ks.reduce((a,b)=>b[0]<a[0]?b:a):null;
  const best=hi&&low&&hi[0]>low[0]?hi:null,p=ins&&ins.parent;
  const list=a=>(Array.isArray(a)?a:[]).map(x=>String(x).slice(0,300)).slice(0,4);
  return {v:1,first:l.name.split(" ")[0],cls:l.cls,school:SCH.name,teacher:TEACH[l.cls]&&TEACH[l.cls]!=="Not assigned"?TEACH[l.cls]:"",
    term:s?s.term:CUR||"",sofar:!!(s&&s.sofar),att:l.att,days:(l.days||[]).slice(0,10),
    areas:ks.map(([v,k])=>{const c=kicd(v).c;return {area:areaName(l.cls,k),level:c,text:LEVEL_TXT[c]}}),
    best:best?areaName(l.cls,best[1]):"",tip:homeTip(l.cls,low?low[1]:0),
    note:p&&p.summary?{summary:String(p.summary).slice(0,800),strengths:list(p.strengths),ideas:list(p.ideas)}:null};
}
// force: ids of children whose summary is written now even if it looks unchanged (used before an invite link is made).
async function parentSync(force){
  if(!PAR_OK||!ME||!L.length)return;
  if(force){if(!navigator.onLine)throw new Error("No internet connection.");for(let i=0;i<100&&PSYNC_BUSY;i++)await new Promise(r=>setTimeout(r,300))}
  else if(!navigator.onLine)return;
  if(PSYNC_BUSY){PSYNC_AGAIN=true;return}
  PSYNC_BUSY=true;PSYNC_AGAIN=false;
  try{
    const key="matan_par_sync_"+ME.id;let seen={};try{seen=JSON.parse(localStorage.getItem(key)||"{}")}catch(e){}
    const ids=L.map(l=>l.id),ins={};
    if(AI_OK)for(let i=0;i<ids.length;i+=100){   // the newest teacher-checked AI summary for each child
      const r=await run(sb.from("ai_insights").select("learner_id,content,reviewed_by,generated_at").in("learner_id",ids.slice(i,i+100)).order("generated_at",{ascending:false}));
      r.forEach(x=>{if(x.reviewed_by&&!ins[x.learner_id])ins[x.learner_id]=x.content})}
    // each child's photo, only while the photo consent is active
    const pics={};
    try{for(let i=0;i<ids.length;i+=100){const part=ids.slice(i,i+100);
      const [cs,ph]=await Promise.all([run(sb.from("learner_consents").select("learner_id,withdrawn_on").eq("kind","media").in("learner_id",part)),
        run(sb.from("child_photos").select("learner_id,path").in("learner_id",part))]);
      const okc=new Set(cs.filter(c=>!c.withdrawn_on).map(c=>c.learner_id));ph.forEach(p=>{if(okc.has(p.learner_id))pics[p.learner_id]=p.path})}}
    catch(e){console.warn("Children's photos:",e&&e.message)}   // without photos, the pages are still written
    const rows=[],at=new Date().toISOString();
    L.forEach(l=>{const d={...parentData(l,ins[l.id]),photo:pics[l.id]||""},h=strHash(JSON.stringify(d));if(seen[l.id]===h&&!(force&&force.includes(l.id)))return;rows.push({r:{learner_id:l.id,data:{...d,at},updated_by:ME.id,updated_at:at},id:l.id,h})});
    // Children whose learning levels changed since the last summary: their parents get "New learning results".
    // (Not the first summary, and not attendance: only new or changed levels.)
    const changed=[];
    for(let i=0;i<rows.length;i+=100){const part=rows.slice(i,i+100);
      const old=await run(sb.from("parent_snapshots").select("learner_id,data").in("learner_id",part.map(x=>x.id)));
      old.forEach(o=>{const n=part.find(x=>x.id===o.learner_id);const lv=a=>JSON.stringify((a||[]).map(x=>x.area+":"+x.level));
        if(n&&o.data&&n.r.data.areas.length&&lv(o.data.areas)!==lv(n.r.data.areas))changed.push(o.learner_id)})}
    for(let i=0;i<rows.length;i+=50){const part=rows.slice(i,i+50);
      await run(sb.from("parent_snapshots").upsert(part.map(x=>x.r),{onConflict:"learner_id"}));part.forEach(x=>{seen[x.id]=x.h})}
    if(rows.length)try{localStorage.setItem(key,JSON.stringify(seen))}catch(e){}
    if(changed.length)parentApi({action:"notify_learning",learner_ids:changed}).catch(e=>console.warn("Learning notifications:",e&&e.message));
  }finally{PSYNC_BUSY=false;if(PSYNC_AGAIN){PSYNC_AGAIN=false;parentSyncSoon()}}
}
async function parentApi(body){
  const {data}=await sb.auth.getSession();
  if(!data||!data.session)throw new Error("Please sign in again.");
  const r=await fetch((CFG.API_URL||"")+"/api/parent",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+data.session.access_token},body:JSON.stringify(body)});
  let j={};try{j=await r.json()}catch(e){}
  if(!r.ok)throw new Error(j.error||("The parent page service did not answer ("+r.status+"). Check that api/parent.js is deployed on Vercel."));
  return j;
}
function inviteText(l,link){
  const first=greetName(l.guardian),fn=l.name.split(" ")[0];
  return `Hello${first?" "+first:""},\n\n${SCH.name} now has the *Matan Parents* app: school news, things to bring, and ${fn}'s attendance and learning.\n\nOpen this link on your phone:\n${link}\n\nType the last 4 digits of your phone number, then choose a 4-number PIN (please do not use your M-Pesa PIN). Next time, sign in with your phone number and PIN. The link works once, for 14 days.\n\nWarm regards,\n${ME.name}\n${SCH.name}`;
}

/* ---------- messages to parents ---------- */
// A whole class at once, by WhatsApp or SMS. Everything opens on the staff member's own phone
// and they press send there, so the school pays nothing and the app sends nothing by itself. Each tap is noted in
// parent_messages. Messages never mention support tiers, needs or health: only attendance and learning levels,
// the same as the report card.
const PM={postMsg:"",cls:"",kind:"update",kindSet:false,text:"",msgs:{},loadedFor:"",sent:{},links:{},linkUsers:{},invs:{},inv:{},busy:"",
  posts:[],reads:{},post:{to:"",title:"",body:"",action:false,due:"",files:[],okPics:false},posting:false,
  media:{},cphoto:{},purl:{},picBusy:"",ask:null,picMsg:null,fees:{},feeInfo:null,feeErr:"",feeMsg:null,feeBusy:"",feeDraft:{},feeAsk:""};
// Ready-made posts for the parent app: [button, title, message, parents need to do something]
const POST_T=[["Things to bring","Painting project this week","Please send your child with an old shirt or apron and a box of crayons by Wednesday.",true],
  ["Swimming tomorrow","Swimming tomorrow","Please pack a towel, a swimming costume and a snack.",true],
  ["Check results","We did a small check today","We did a short check in class today. You can see your child's learning levels in the app, under Learning.",false],
  ["School closing","School closes early on Friday","School closes on Friday at 12 noon. Please pick up your child on time.",false],
  ["Parents' meeting","Parents' meeting on Saturday","There is a parents' meeting at the school on Saturday at 10 am. Please come.",false]];
const tomorrowStr=()=>{const d=new Date(Date.now()+864e5);return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0")};
const LEVEL_TXT={EE:"doing very well",ME:"doing well",AE:"getting there",BE:"needs more practice"};
const HOME_TIP=["read a picture book together and ask your child to tell you about the pictures.","count everyday things together, like cups, spoons or steps.",
  "talk about plants, animals and the weather when you walk outside.","let your child draw, colour, sing or dance, then tell you about it.",
  "share a short Bible story or prayer and talk about being kind."];
const HOME_TIP_PG="let your child help with small jobs at home, and praise them for sharing and taking turns.";
const NOTICE_T=[
  ["School closing","School closes on Friday at 12 noon. Please pick up your child on time."],
  ["Parents' meeting","There is a parents' meeting at the school on Saturday at 10 am. Please come."],
  ["Things to bring","Please send your child with a raincoat and a water bottle tomorrow."]];
// "Jane Wanjiru" is greeted as Jane; "Mrs. Kamau" and "Baba Bahati" keep both words.
const greetName=g=>{const w=String(g||"").trim().split(/\s+/).filter(Boolean);return !w.length?"":/^(mr|mrs|ms|miss|dr|mama|baba|mzee|pastor|rev)\.?$/i.test(w[0])&&w[1]?w[0]+" "+w[1]:w[0]};
const areaName=(c,k)=>AR(c)[k].full;
const homeTip=(c,k)=>c==="PG"&&k===4?HOME_TIP_PG:HOME_TIP[k];
// The scores a term update is built from: the latest end-of-term exam, or this term's scores so far.
function pmScores(l){
  if(has(l))return {term:l.labels[l.labels.length-1],sc:last(l),sofar:false};
  return l.cur.some(v=>v!==null)?{term:CUR,sc:l.cur,sofar:true}:null;
}
function pmUpdate(l,short){
  const first=greetName(l.guardian),fn=l.name.split(" ")[0],s=pmScores(l);
  const ks=s?s.sc.map((v,k)=>[v,k]).filter(x=>x[0]!==null):[];
  const hi=ks.length?ks.reduce((a,b)=>b[0]>a[0]?b:a):null,low=ks.length?ks.reduce((a,b)=>b[0]<a[0]?b:a):null;
  const best=hi&&low&&hi[0]>low[0]?hi:null,tip=homeTip(l.cls,low?low[1]:0);  // "doing best in" only when one area is really ahead
  const att=l.att!==null?l.att+"%":"";
  if(short)return `${SCH.name}: ${fn}'s update${s?" for "+s.term:""}.${att?" Attendance "+att+".":""}${best?" Doing best in "+areaName(l.cls,best[1])+".":""} At home: ${tip} - ${ME.name}`;
  const lines=ks.map(([v,k])=>`• ${areaName(l.cls,k)}: ${LEVEL_TXT[kicd(v).c]}`).join("\n");
  return `Hello${first?" "+first:""},\n\nHere is a short update on ${fn}${s?" ("+s.term+(s.sofar?", so far":"")+")":""} at ${SCH.name}.\n\n`
    +(att?`*Attendance:* ${att}\n\n`:"")+(lines?`*Learning*\n${lines}\n\n`:"")
    +(best?`${fn} is doing best in ${areaName(l.cls,best[1])}.\n\n`:"")
    +`*Something to try at home:* ${tip.charAt(0).toUpperCase()+tip.slice(1)}\n\nPlease talk to me if you have any questions.\n\nWarm regards,\n${ME.name}\n${SCH.name}`;
}
function pmNotice(l,short){
  const t=PM.text.trim(),first=l?greetName(l.guardian):"";
  if(short)return `${SCH.name}: ${t} - ${ME.name}`;
  return `Hello${first?" "+first:""},\n\n${t}\n\nThank you,\n${ME.name}\n${SCH.name}`;
}
const pmText=(l,short)=>PM.kind==="notice"?pmNotice(l,short):pmUpdate(l,short);
// SMS: 160 letters per message. Anything outside the basic SMS letters (for example an emoji) cuts it to 70.
const smsParts=t=>{const gsm=/^[\x20-\x7E\n\r£¥èéùìòÇØøÅå_ÆæßÉ¡ÄÖÑÜ§¿äöñüà€]*$/.test(t),one=gsm?160:70,many=gsm?153:67;return t.length<=one?1:Math.ceil(t.length/many)};
const smsNum=p=>{const d=waNumber(p);return d?"+"+d:""};
// sms: links open the phone's messages app; WhatsApp opens in a new tab (the WhatsApp app on a phone).
const openOut=u=>{if(DEMO||/^https:/.test(u))window.open(u,"_blank","noopener");else location.href=u};
async function loadPm(c){
  const ids=L.filter(l=>l.cls===c).map(l=>l.id);PM.msgs={};
  if(ids.length){
    const since=new Date(Date.now()-120*864e5).toISOString();
    const rows=await run(sb.from("parent_messages").select("learner_id,channel,language,sent_at").in("learner_id",ids).gte("sent_at",since).order("sent_at",{ascending:false}));
    rows.forEach(m=>{if(!PM.msgs[m.learner_id])PM.msgs[m.learner_id]=m});
    if(PAR_OK)await loadParentLinks(ids);
  }
  if(FEE_OK&&isAdmin())await loadFees(ids);
  if(PAR_OK){await loadPosts(c);try{await loadPhotos(ids)}catch(e){PM.photoErr=(e&&e.message)||String(e);console.warn("Photos:",PM.photoErr)}}
  PM.loadedFor=c;
}
async function loadParentLinks(ids){
  const [lk,iv]=await Promise.all([run(sb.from("parent_links").select("learner_id,user_id").in("learner_id",ids)),
    run(sb.from("parent_invites").select("learner_id,created_at,used_at,expires_at").in("learner_id",ids).order("created_at",{ascending:false}))]);
  ids.forEach(id=>{delete PM.links[id];delete PM.invs[id];delete PM.linkUsers[id]});
  lk.forEach(x=>{PM.links[x.learner_id]=(PM.links[x.learner_id]||0)+1;(PM.linkUsers[x.learner_id]=PM.linkUsers[x.learner_id]||[]).push(x.user_id)});
  iv.forEach(x=>{if(!PM.invs[x.learner_id])PM.invs[x.learner_id]=x});
}
/* ---------- photos for the parent app (migration 18) ---------- */
// Only children whose guardian gave photo consent (learner_consents kind "media") may have a photo or appear in
// activity photos. Photos are kept in a PRIVATE bucket and opened with links that expire after an hour.
// Each picture is redrawn smaller on the phone before upload: quicker on mobile data, and the redrawing drops the
// photo's hidden details (where and when it was taken, which phone).
const PHOTO_BUCKET="parent-photos",MAX_POST_PICS=6;
async function picShrink(file,max){
  let src;try{src=await createImageBitmap(file,{imageOrientation:"from-image"})}catch(x){
    src=await new Promise((ok,no)=>{const im=new Image();im.onload=()=>ok(im);im.onerror=()=>no(new Error("This file is not a photo the app can open."));im.src=URL.createObjectURL(file)})}
  const k=Math.min(1,max/Math.max(src.width,src.height)),cv=document.createElement("canvas");cv.width=Math.round(src.width*k);cv.height=Math.round(src.height*k);
  cv.getContext("2d").drawImage(src,0,0,cv.width,cv.height);
  return await new Promise((ok,no)=>cv.toBlob(b=>b?ok(b):no(new Error("Could not prepare the photo.")),"image/jpeg",0.8));
}
const picPath=p=>String(p||"").split("?")[0];
async function picUrls(paths){
  const want=[...new Set(paths.map(picPath).filter(p=>p&&!PM.purl[p]))];
  for(let i=0;i<want.length;i+=100){
    const {data,error}=await sb.storage.from(PHOTO_BUCKET).createSignedUrls(want.slice(i,i+100),3600);
    if(error)throw error;(data||[]).forEach(x=>{if(x.signedUrl)PM.purl[x.path]=x.signedUrl});
  }
}
const picImg=(p,cls)=>PM.purl[picPath(p)]?`<img class="${cls}" src="${esc(PM.purl[picPath(p)])}" alt="">`:"";
async function loadPhotos(ids){
  if(!ids.length)return;
  // consents and photos load separately: a problem with the photos table must not hide who has consent
  const [cr,pr]=await Promise.all([sb.from("learner_consents").select("id,learner_id,withdrawn_on").eq("kind","media").in("learner_id",ids),
    sb.from("child_photos").select("learner_id,path").in("learner_id",ids)]);
  if(cr.error)throw cr.error;
  ids.forEach(id=>{delete PM.media[id];delete PM.cphoto[id]});
  (cr.data||[]).forEach(c=>{if(!c.withdrawn_on)PM.media[c.learner_id]=c.id});
  PM.photoErr=pr.error?pr.error.message:"";
  (pr.data||[]).forEach(p=>{PM.cphoto[p.learner_id]=p.path});
  try{await picUrls(Object.values(PM.cphoto))}catch(e){console.warn("Photos:",e&&e.message)}
}
function photosView(c,ls){
  const ok=ls.filter(l=>PM.media[l.id]),head=ME.role==="head";
  let h=`<p class="muted" style="margin:10px 0 0">Each child can have a photo on their parent's app, and appear in activity photos, <b>only</b> if their guardian signed the photo consent. ${ok.length} of ${ls.length} children in ${esc(c)} have it.</p></div>
   <div class="panel"><h3 style="margin-top:0">${esc(c)}: photo consent and children's photos</h3>`;
  if(PM.loadedFor!==c)h+=`<p class="muted">Loading…</p>`;
  if(PM.photoErr)h+=`<p class="note watch">The photo list could not be loaded: ${esc(PM.photoErr)}. ${/schema cache|does not exist|Could not find/i.test(PM.photoErr)?"The database's web service does not know the new photo table yet: in Supabase SQL Editor run <b>notify pgrst, 'reload schema';</b> then refresh this page.":"Check the internet and refresh this page."}</p>`;
  if(PM.picMsg)h+=`<p class="note ${PM.picMsg.bad?"watch":"good"}" role="status">${esc(PM.picMsg.t)}</p>`;
  const row=l=>{
    const has=!!PM.media[l.id],ph=PM.cphoto[l.id],busy=PM.picBusy===l.id,fn=esc(l.name.split(" ")[0]),ask=PM.ask&&PM.ask.id===l.id?PM.ask.k:"";
    const q=ask==="ok"?`Has ${esc(l.guardian||"the guardian")} signed the school's photo consent for ${fn}? Only say yes if the signed form is at the school.`
      :ask==="del"?`Remove ${fn}'s photo?`:ask==="wd"?`Withdraw photo consent for ${fn}? Their photo is deleted at once. Also remove any older post where ${fn} can be seen.`:"";
    if(q)return `<div class="areaRow pm-row"><span style="display:flex;gap:12px;align-items:center;flex:1;min-width:220px">${av(l,56)}<span class="note watch" style="margin:0">${q}</span></span>
      <span class="pm-btns"><button class="primary" data-kyes="${l.id}">${ask==="ok"?"Yes, it is signed":ask==="del"?"Yes, remove":"Yes, withdraw"}</button><button class="ghost" data-kno="1">Cancel</button></span></div>`;
    const pic=ph&&PM.purl[picPath(ph)]?picImg(ph,"pm-face"):av(l,56);
    return `<div class="areaRow pm-row"><span style="display:flex;gap:12px;align-items:center;min-width:220px;flex:1">${pic}<span><b>${esc(l.name)}</b><br>
      ${has?`<span class="tag ok">&#10003; Photo consent</span>`:`<span class="tag warn">No photo consent: not in photos</span>`}</span></span>
      <span class="pm-btns">${has?`<label class="ghost pm-file${busy?" busy":""}">${busy?"Uploading…":ph?"&#128247; Change photo":"&#128247; Add photo"}<input type="file" accept="image/*" data-kpic="${l.id}" hidden ${busy?"disabled":""}></label>
        ${ph?`<button class="ghost" data-kdel="${l.id}">Remove photo</button>`:""}${head?`<button class="ghost" data-kwd="${l.id}">Withdraw consent</button>`:""}`
       :`<button class="primary" data-kok="${l.id}">Guardian agreed to photos</button>`}</span></div>`};
  // two lists: children still waiting for consent, and children who have it (they move there once consent is recorded)
  const wait=ls.filter(l=>!PM.media[l.id]);
  if(PM.loadedFor===c){
    h+=`<h4 style="margin:14px 0 4px">Waiting for photo consent (${wait.length})</h4>`+(wait.length?wait.map(row).join(""):`<p class="muted" style="margin:4px 0">Every child in ${esc(c)} has photo consent.</p>`);
    h+=`<h4 style="margin:18px 0 4px">&#10003; Photo consent given (${ok.length})</h4>`+(ok.length?ok.map(row).join(""):`<p class="muted" style="margin:4px 0">No child in ${esc(c)} has photo consent yet. When a guardian signs the form, press <b>Guardian agreed to photos</b> above.</p>`);
  }
  return h+`<p class="muted" style="margin-bottom:0">Record consent only when the guardian has signed the school's photo consent. Only the director can withdraw it (the child's photo is then deleted at once).</p></div>`;
}

/* ---------- school fees for the parent app (migration 19) ---------- */
// The office types each child's fee for the term and what has been paid; parents see the balance and how to pay
// (Paybill, account number, payment link such as TendePay). No money goes through this app.
// Only the director and the senior teacher see this page; teachers do not see fees.
const ksh=n=>"KSh "+Number(n||0).toLocaleString("en-GB",{maximumFractionDigits:2});
const feeNum=v=>{const t=String(v==null?"":v).replace(/[,\s]/g,"").replace(/^ksh/i,"");if(t==="")return 0;const n=Number(t);return isFinite(n)&&n>=0&&n<1e9?Math.round(n*100)/100:NaN};
const okLink=v=>!v||/^https:\/\/[^\s]+$/.test(v);
async function loadFees(ids){
  PM.fees={};PM.feeErr="";
  try{
    const [info,rows]=await Promise.all([run(sb.from("fee_payment_info").select("paybill,account_hint,pay_link,note,updated_at").eq("id",1)),
      ids.length&&CURID?run(sb.from("fee_balances").select("learner_id,amount_due,amount_paid,pay_ref,pay_link,note,updated_at").eq("term_id",CURID).in("learner_id",ids)):[]]);
    PM.feeInfo=info[0]||{};
    rows.forEach(r=>{PM.fees[r.learner_id]=r});
  }catch(e){PM.feeErr=(e&&e.message)||String(e)}
}
function feesView(c,ls){
  const I=PM.feeDraft.info||PM.feeInfo||{},F=PM.fees,D=PM.feeDraft;
  const due=ls.reduce((a,l)=>a+Number((F[l.id]||{}).amount_due||0),0),paid=ls.reduce((a,l)=>a+Number((F[l.id]||{}).amount_paid||0),0);
  const owing=ls.filter(l=>F[l.id]&&Number(F[l.id].amount_due)>Number(F[l.id].amount_paid)).length;
  let h=`<p class="muted" style="margin:10px 0 0">Parents see their own child's fee for <b>${esc(CUR||"this term")}</b>, what is paid, the balance, and how to pay. Parents still pay the school as before (M-Pesa, bank or TendePay): this app never handles money. When a payment arrives, type the new total paid here.</p>
   ${PM.feeErr?`<p class="note watch">Fees could not be loaded: ${esc(PM.feeErr)}. ${/schema cache|does not exist|Could not find/i.test(PM.feeErr)?"Run <b>Migration 19 school fees</b> in the Supabase SQL Editor (or <b>notify pgrst, 'reload schema';</b>), then refresh this page.":"Check the internet and refresh this page."}</p>`:""}
   ${PM.feeMsg?`<p class="note ${PM.feeMsg.bad?"watch":"good"}" role="status">${esc(PM.feeMsg.t)}</p>`:""}</div>
   <div class="panel"><h3 style="margin-top:0">How parents pay (whole school)</h3>
   <p class="muted" style="margin-top:0">Shown to every parent under School fees. Fill in what the office uses today. Leave a box empty if the school does not use it.</p>
   <div class="fee-form">
    <label>M-Pesa Paybill number<input id="fi_paybill" maxlength="20" inputmode="numeric" value="${esc(I.paybill||"")}" placeholder="For example 123456"></label>
    <label>What parents type as the account number<input id="fi_acc" maxlength="120" value="${esc(I.account_hint||"")}" placeholder="For example: the child's admission number"></label>
    <label>Payment link (optional, for example a TendePay link)<input id="fi_link" maxlength="500" value="${esc(I.pay_link||"")}" placeholder="https://..."></label>
    <label>Note for parents (optional)<input id="fi_note" maxlength="300" value="${esc(I.note||"")}" placeholder="For example: Fees are due by the first week of term."></label>
   </div>
   <button class="primary" id="fi_save" ${PM.feeBusy==="info"?"disabled":""}>${PM.feeBusy==="info"?"Saving…":"Save payment details"}</button></div>
   <div class="panel"><h3 style="margin-top:0">${esc(c)}: fees for ${esc(CUR||"this term")}</h3>`;
  if(PM.loadedFor!==c){return h+`<p class="muted">Loading…</p></div>`}
  h+=`<p style="margin-top:0"><b>${ksh(paid)}</b> paid of <b>${ksh(due)}</b> · balance <b>${ksh(Math.max(0,due-paid))}</b> · ${owing} ${owing===1?"child":"children"} with a balance</p>
   <p class="fee-all"><label>Same fee for every child in ${esc(c)} <input id="fa_amt" inputmode="decimal" placeholder="KSh" style="width:120px"></label>
   <button class="ghost" id="fa_go" ${PM.feeBusy?"disabled":""}>Set for children with no fee yet</button></p>`;
  h+=ls.map(l=>{
    const f=F[l.id]||{},d=Number(f.amount_due||0),p=Number(f.amount_paid||0),bal=d-p,busy=PM.feeBusy===l.id,t=D[l.id]||null;
    const tag=!F[l.id]?`<span class="tag">No fee set</span>`:bal<=0?`<span class="tag ok">&#10003; Paid${bal<0?" ("+ksh(-bal)+" extra)":""}</span>`:`<span class="tag warn">Balance ${ksh(bal)}</span>`;
    return `<div class="areaRow pm-row fee-row"><span style="display:flex;gap:10px;align-items:center;min-width:200px;flex:1">${av(l,36)}<span><b>${esc(l.name)}</b><br>${tag}</span></span>
     <span class="fee-in"><label>Fee (KSh)<input data-fdue="${l.id}" inputmode="decimal" value="${t?esc(t.due):F[l.id]?esc(d):""}"></label>
     <label>Paid so far (KSh)<input data-fpaid="${l.id}" inputmode="decimal" value="${t?esc(t.paid):F[l.id]?esc(p):""}"></label>
     <label>Account number <span class="muted">(optional)</span><input data-fref="${l.id}" maxlength="40" value="${esc(t?t.ref:f.pay_ref||"")}"></label>
     <label>Payment link <span class="muted">(optional)</span><input data-flink="${l.id}" maxlength="500" value="${esc(t?t.link:f.pay_link||"")}" placeholder="https://..."></label></span>
     <span class="pm-btns"><button class="primary" data-fsave="${l.id}" ${busy?"disabled":""}>${busy?"Saving…":"Save"}</button>${F[l.id]&&PM.feeAsk!==l.id?`<button class="ghost" data-fdel="${l.id}" ${busy?"disabled":""}>Remove fee</button>`:""}</span>
     ${PM.feeAsk===l.id?`<span class="note watch" style="flex-basis:100%;margin:6px 0 0">Remove ${esc(l.name.split(" ")[0])}'s fee for ${esc(CUR||"this term")}? The School fees card disappears from their parent's app. <button class="primary" data-fdyes="${l.id}">Yes, remove</button> <button class="ghost" data-fdno="1">Cancel</button></span>`:""}
     ${f.updated_at?`<span class="muted" style="flex-basis:100%">Last changed ${esc(fmtDate(f.updated_at))}.</span>`:""}</div>`}).join("");
  return h+`<p class="muted" style="margin-bottom:0">The account number and payment link of a child are only needed if they differ from the school's ones above (for example a TendePay invoice link for that child). Parents never see other children's fees.</p></div>`;
}
function bindFees(c){
  const msg=(t,bad)=>{PM.feeMsg={t,bad:!!bad}};
  const fi=$("fi_save");if(fi)fi.onclick=async()=>{
    const row={id:1,paybill:$("fi_paybill").value.trim()||null,account_hint:$("fi_acc").value.trim()||null,pay_link:$("fi_link").value.trim()||null,note:$("fi_note").value.trim()||null,updated_by:ME.id,updated_at:new Date().toISOString()};
    PM.feeDraft.info=row;
    if(!okLink(row.pay_link)){msg("The payment link must start with https:// (copy it from TendePay or the bank).",true);return rr()}
    PM.feeBusy="info";rr();
    try{await run(sb.from("fee_payment_info").upsert(row,{onConflict:"id"}));PM.feeInfo=row;delete PM.feeDraft.info;msg("Payment details saved. Parents see them under School fees.")}
    catch(e){msg("Could not save: "+((e&&e.message)||e),true)}
    PM.feeBusy="";rr()};
  // Read the typed values BEFORE the page is drawn again (drawing it again would put the old values back).
  const rowOf=(id,over)=>{
    const l=byId(id),v=k=>{const el=document.querySelector(`[data-${k}="${id}"]`);return el?el.value.trim():""};
    if(!over)PM.feeDraft[id]={due:v("fdue"),paid:v("fpaid"),ref:v("fref"),link:v("flink")};
    const d=over?over.due:feeNum(v("fdue")),p=over?over.paid:feeNum(v("fpaid")),link=(over?over.link:v("flink"))||null;
    if(isNaN(d)||isNaN(p))throw new Error(`${l.name}: type the fee and the amount paid as numbers only, for example 15000.`);
    if(!okLink(link))throw new Error(`${l.name}: the payment link must start with https://`);
    return {learner_id:id,term_id:CURID,term_label:CUR,amount_due:d,amount_paid:p,pay_ref:(over?over.ref:v("fref"))||null,pay_link:link,note:null,updated_by:ME.id,updated_at:new Date().toISOString()}};
  const save=async(rows,busy,ok)=>{
    PM.feeBusy=busy;PM.feeMsg=null;rr();
    try{await run(sb.from("fee_balances").upsert(rows,{onConflict:"learner_id,term_id"}));rows.forEach(r=>{PM.fees[r.learner_id]=r;delete PM.feeDraft[r.learner_id]});msg(ok)}
    catch(e){msg("Could not save: "+((e&&e.message)||e),true)}
    PM.feeBusy="";rr()};
  const noTerm=()=>{if(CURID)return false;msg("There is no term in the database yet, so fees cannot be saved.",true);rr();return true};
  document.querySelectorAll("[data-fdel]").forEach(b=>b.onclick=()=>{PM.feeAsk=b.dataset.fdel;PM.feeMsg=null;rr()});
  document.querySelectorAll("[data-fdno]").forEach(b=>b.onclick=()=>{PM.feeAsk="";rr()});
  document.querySelectorAll("[data-fdyes]").forEach(b=>b.onclick=async()=>{const id=b.dataset.fdyes,l=byId(id);PM.feeAsk="";PM.feeBusy=id;rr();
    try{await run(sb.from("fee_balances").delete().eq("learner_id",id).eq("term_id",CURID));delete PM.fees[id];delete PM.feeDraft[id];msg(`${l.name}'s fee was removed.`)}
    catch(e){msg("Could not remove: "+((e&&e.message)||e),true)}
    PM.feeBusy="";rr()});
  document.querySelectorAll("[data-fsave]").forEach(b=>b.onclick=()=>{const id=b.dataset.fsave;if(noTerm())return;
    let row;try{row=rowOf(id)}catch(e){msg(e.message,true);return rr()}
    save([row],id,`Saved for ${byId(id).name}. Their parent sees it the next time they open the app.`)});
  const fa=$("fa_go");if(fa)fa.onclick=()=>{
    const amt=feeNum($("fa_amt").value);if(noTerm())return;
    if(isNaN(amt)||!amt){msg("Type the fee as a number first, for example 15000.",true);return rr()}
    const todo=L.filter(l=>l.cls===c&&!PM.fees[l.id]);
    if(!todo.length){msg(`Every child in ${c} already has a fee. Change a child's fee in their row.`);return rr()}
    save(todo.map(l=>rowOf(l.id,{due:amt,paid:0,ref:"",link:""})),"all",`Fee of ${ksh(amt)} set for ${todo.length} ${todo.length===1?"child":"children"} in ${c}.`)};
}

// News for the parent app: this class's posts and whole-school posts, newest first, with who saw them.
let POST_COLS="id,class_id,audience,title,body,needs_action,due_on,author,created_by,created_at,photos";
async function loadPosts(c){
  const cid=CLASSIDS[c],q=()=>sb.from("school_posts").select(POST_COLS).is("removed_at",null).order("created_at",{ascending:false}).limit(30);
  let a,b;
  try{[a,b]=await Promise.all([cid?run(q().eq("class_id",cid)):[],run(q().is("class_id",null))])}
  catch(e){if(!/photos/.test(e&&e.message||"")||!POST_COLS.endsWith(",photos"))throw e;   // migration 18 photos part missing: posts without photos
    POST_COLS=POST_COLS.replace(",photos","");[a,b]=await Promise.all([cid?run(q().eq("class_id",cid)):[],run(q().is("class_id",null))])}
  PM.posts=a.concat(b).sort((x,y)=>x.created_at<y.created_at?1:-1).slice(0,30);PM.reads={};
  if(PM.posts.length){const r=await run(sb.from("post_reads").select("post_id,user_id,seen_at,done_at").in("post_id",PM.posts.map(p=>p.id)));
    r.forEach(x=>{(PM.reads[x.post_id]=PM.reads[x.post_id]||{})[x.user_id]=x});
    try{await picUrls(PM.posts.flatMap(p=>p.photos||[]))}catch(e){console.warn("Photos:",e&&e.message)}}
}
// For one post and one child: "done", "seen", "unseen" (a parent has the app but has not opened it) or "none" (no parent on the app).
function postState(p,l){
  const us=PM.linkUsers[l.id]||[];if(!us.length)return "none";
  const rs=us.map(u=>(PM.reads[p.id]||{})[u]).filter(Boolean);
  return rs.some(r=>r.done_at)?"done":rs.length?"seen":"unseen";
}
function postsView(c,ls){
  const P=PM.post,to=P.to==="all"&&isAdmin()?"all":c,adm=isAdmin();
  const chip=(v,label)=>`<button class="chip" data-pto="${v}" aria-pressed="${to===v}">${label}</button>`;
  let h=`<p style="margin:10px 0 4px"><b>New post</b> <span class="muted">for</span> ${chip(c,esc(c)+" parents")}${adm?chip("all","Whole school"):""}</p>
   <div class="tools"><span class="muted">Start from</span>${POST_T.map((t,i)=>`<button class="ghost" data-ptpl="${i}">${t[0]}</button>`).join("")}</div>
   <p style="margin:6px 0 2px"><label for="po_title"><b>Title</b></label></p>
   <input id="po_title" maxlength="120" style="width:100%" value="${esc(P.title)}" placeholder="For example: Swimming tomorrow">
   <p style="margin:8px 0 2px"><label for="po_body"><b>Message</b></label></p>
   <textarea id="po_body" rows="3" maxlength="2000" style="width:100%" placeholder="What parents need to know">${esc(P.body)}</textarea>
   <p style="margin:8px 0"><label><input type="checkbox" id="po_act" ${P.action?"checked":""}> Parents need to do something (they press <b>Done</b> in the app)</label>
   ${P.action?` <label style="margin-left:10px">by <input type="date" id="po_due" value="${esc(P.due||tomorrowStr())}"></label>`:""}</p>
   <div class="po-pics">${P.files.map((f,i)=>`<span class="po-pic"><img src="${esc(f.url)}" alt=""><button class="ghost" data-pfdel="${i}" aria-label="Remove this photo">&times;</button></span>`).join("")}
   ${P.files.length<MAX_POST_PICS?`<label class="ghost pm-file">&#128247; Add photos<input type="file" accept="image/*" multiple id="po_files" hidden></label>`:""}</div>
   ${P.files.length?(()=>{const no=ls.filter(l=>!PM.media[l.id]);return `${to!=="all"&&no.length?`<p class="note watch" style="margin:6px 0">Not allowed in photos (no photo consent): <b>${no.map(l=>esc(l.name.split(" ")[0])).join(", ")}</b>.</p>`:""}
     <p style="margin:6px 0"><label><input type="checkbox" id="po_picok" ${P.okPics?"checked":""}> Only children with photo consent can be seen in these photos</label></p>`})():""}
   ${PM.postMsg?`<p class="note good" role="status">${esc(PM.postMsg)}</p>`:""}
   <button class="primary" id="po_send" ${P.title.trim()&&!PM.posting&&(!P.files.length||P.okPics)?"":"disabled"}>${PM.posting?"Posting…":"Post to "+(to==="all"?"the whole school":esc(c)+" parents")}</button>
   <p class="muted" style="margin:8px 0 0">The post appears at once in the <b>Matan Parents</b> app of every parent who has it. Never write about a child's health, needs or behaviour here: posts are for everyone in the class.</p></div>`;
  const onApp=ls.filter(l=>(PM.linkUsers[l.id]||[]).length);
  h+=`<div class="panel"><h3 style="margin-top:0">News for ${esc(c)} parents</h3>
   <p class="muted" style="margin-top:0">${onApp.length} of ${ls.length} ${ls.length===1?"family is":"families are"} on the parent app.${onApp.length<ls.length?" Invite the others under <b>Invite parents</b>.":""}</p>`;
  if(PM.loadedFor!==c)h+=`<p class="muted">Loading…</p>`;
  else if(!PM.posts.length)h+=`<p class="muted">No posts yet. Your first post appears here.</p>`;
  h+=PM.posts.map(p=>{
    const st=ls.map(l=>[l,postState(p,l)]),seen=st.filter(x=>x[1]==="seen"||x[1]==="done").length,done=st.filter(x=>x[1]==="done").length;
    const can=adm||p.created_by===ME.id;
    const word={done:"&#10003; Done",seen:"Seen",unseen:"Not opened yet",none:"Not on the app"};
    return `<div class="post"><p style="margin:0"><b>${esc(p.title)}</b> <span class="tag">${esc(p.audience||(p.class_id?c:"Whole school"))}</span>${p.needs_action?` <span class="tag warn">Needs action${p.due_on?" by "+esc(fmtDate(p.due_on)):""}</span>`:""}</p>
     <p class="muted" style="margin:2px 0">${esc(fmtDate(p.created_at))} · ${esc(p.author||STAFF[p.created_by]||"")}</p>
     ${p.body?`<p class="post-body">${esc(p.body)}</p>`:""}
     ${(p.photos||[]).length?`<div class="po-pics">${p.photos.map(x=>picImg(x,"po-thumb")).join("")}</div>`:""}
     <p class="muted" style="margin:4px 0">Seen by ${seen} of ${onApp.length} ${esc(c)} famil${onApp.length===1?"y":"ies"} on the app${p.needs_action?` · Done: ${done} of ${onApp.length}`:""}</p>
     <details><summary class="muted">Who has seen it</summary><ul class="post-who">${st.map(([l,x])=>`<li><span>${esc(l.name)}</span><span class="tag ${x==="done"?"ok":x==="unseen"?"warn":""}">${word[x]}</span></li>`).join("")}</ul></details>
     ${can?`<button class="ghost" data-prm="${p.id}" style="margin-top:6px">Remove post</button>`:""}</div>`}).join("");
  return h+`</div>`;
}
async function pmLog(rows){
  await run(sb.from("parent_messages").insert(rows.map(r=>({learner_id:r.l.id,term_id:CURID||null,staff_id:ME.id,channel:r.ch,language:"en",body:r.body}))));
  const at=new Date().toISOString();
  rows.forEach(r=>{PM.sent[PM.kind+"|"+r.l.id+"|"+r.ch]=true;PM.msgs[r.l.id]={channel:r.ch,language:"en",sent_at:at}});
}
function pmView(){
  const vis=visCls();if(!vis.length)return `<p class="muted">You are not set as the teacher of a class yet.</p>`;
  if(!PM.kindSet){PM.kindSet=true;if(PAR_OK)PM.kind="posts"}
  if((PM.kind==="app"||PM.kind==="posts"||PM.kind==="photos")&&!PAR_OK)PM.kind="update";
  if(PM.kind==="fees"&&!(FEE_OK&&isAdmin()))PM.kind=PAR_OK?"posts":"update";
  const c=PM.cls=vis.includes(PM.cls)?PM.cls:vis[0],ls=L.filter(l=>l.cls===c),notice=PM.kind==="notice",app=PM.kind==="app",posts=PM.kind==="posts";
  const withNum=ls.filter(l=>waNumber(l.phone)),noText=notice&&!PM.text.trim();
  const chips=(k,v,label)=>`<button class="chip" data-${k}="${v}" aria-pressed="${PM[k]===v}">${label}</button>`;
  let h=`<div class="panel"><h2 style="margin-bottom:4px">Messages to parents</h2>
   ${PM.kind==="fees"?`<p class="muted" style="margin-top:0">School fees in the <b>Matan Parents</b> app: each parent sees their own child's fee, balance and how to pay.</p>`:PM.kind==="photos"?`<p class="muted" style="margin-top:0">Children's photos for the <b>Matan Parents</b> app, and the photo consent they need.</p>`:posts?`<p class="muted" style="margin-top:0">Post news to the <b>Matan Parents</b> app: things to bring, trips, check results, closing days. You see who has read it and, for things to do, who pressed Done.</p>`:`<p class="muted" style="margin-top:0">Send every parent in a class a personal term update or a notice. Each button opens WhatsApp or SMS on <b>your</b> phone with the message ready: check it and press send there. The school pays nothing extra, and messages never mention support tiers, needs or health.</p>`}
   <div class="tools">${vis.map(x=>`<button class="chip" data-pmc="${x}" aria-pressed="${c===x}">${x} · ${esc(TEACH[x]||"")}</button>`).join("")}</div>
   <div class="tools"><span class="muted">Message</span>${PAR_OK?chips("kind","posts","News (parent app)")+chips("kind","photos","Photos")+chips("kind","app","Invite parents")+(FEE_OK&&isAdmin()?chips("kind","fees","School fees"):""):""}${chips("kind","update","Term update"+(PAR_OK?" (WhatsApp)":" (personal)"))}${chips("kind","notice","Notice"+(PAR_OK?" (WhatsApp)":" (same for all)"))}</div>`;
  if(posts)return h+postsView(c,ls);
  if(PM.kind==="photos")return h+photosView(c,ls);
  if(PM.kind==="fees")return h+feesView(c,ls);
  if(notice){
    h+=`<p style="margin-bottom:4px"><label for="pm_text"><b>Notice</b></label></p>
     <textarea id="pm_text" rows="3" style="width:100%" maxlength="600" placeholder="For example: School closes on Friday at 12 noon.">${esc(PM.text)}</textarea>
     <div class="tools" style="margin-top:6px"><span class="muted">Start from</span>${NOTICE_T.map((t,i)=>`<button class="ghost" data-pmt="${i}">${t[0]}</button>`).join("")}</div>
     <p class="muted" style="margin:6px 0 4px">WhatsApp version (each parent gets their own name):</p>
     <pre class="pm-prev" id="pm_prev">${esc(pmNotice(withNum[0]||ls[0]||null,false))}</pre>
     <p class="muted" id="pm_smsn" style="margin:4px 0 10px">SMS version: "${esc(pmNotice(null,true))}" · ${smsParts(pmNotice(null,true))} SMS each</p>
     <button class="primary" id="pm_all" ${withNum.length&&!noText?"":"disabled"}>SMS to all ${withNum.length} parent${withNum.length===1?"":"s"}</button>
     <span class="muted" style="margin-left:8px">One message with every number filled in. Some phones only take the first number: then use the SMS buttons below one by one.</span>`;
  }else if(app){
    h+=`<p class="muted" style="margin:0">Parents get the <b>Matan Parents</b> app: school news and their own child's attendance and learning. Press <b>Make invite link</b>, then <b>Send by WhatsApp</b>: WhatsApp opens on your phone with the link ready. The parent types the last 4 digits of their phone number and chooses a 4-number PIN; after that they sign in with phone number and PIN. Each link works once, for 14 days. Parents never see support tiers, needs, health or notes.</p>
     ${PSYNC_ERR?`<p class="note watch" style="margin:8px 0 0">The children's pages for the parent app could not be updated: ${esc(PSYNC_ERR)}. Parents may see old information or "Nothing to show yet". Check the internet and refresh this page.</p>`:""}`;
  }else{
    h+=`<p class="muted" style="margin:0">Built from each child's latest end-of-term exam (or this term's scores so far) and attendance: the level in each learning area, what they do best, and one thing to try at home. Open a child below to read their message first.</p>`;
  }
  h+=`</div><div class="panel"><h3 style="margin-top:0">${esc(c)} parents (${ls.length})</h3>`;
  if(!ls.length)h+=`<p class="muted">There are no learners in ${esc(c)}.</p>`;
  if(PM.loadedFor!==c)h+=`<p class="muted">Loading the message history…</p>`;
  h+=ls.map(l=>{
    const num=waNumber(l.phone),m=PM.msgs[l.id],fn=l.name.split(" ")[0];
    if(app){
      const lk=PM.links[l.id]||0,iv=PM.invs[l.id],mine=PM.inv[l.id],open=iv&&!iv.used_at&&new Date(iv.expires_at)>new Date();
      const st=lk?`<span class="tag ok">&#10003; Using the parent page${lk>1?" ("+lk+" logins)":""}</span>`:open?`<span class="tag">Invited ${esc(fmtDate(iv.created_at))}, not opened yet</span>`:`<span class="tag">Not invited yet</span>`;
      const btns=mine?`<button class="${PM.sent["app|"+l.id]?"ghost":"primary"}" data-pawa="${l.id}">${PM.sent["app|"+l.id]?"&#10003; WhatsApp opened":"Send by WhatsApp"}</button><button class="ghost" data-pacp="${l.id}">Copy message</button>`
        :`<button class="${lk?"ghost":"primary"}" data-pamk="${l.id}" ${!num||PM.busy?"disabled":""}>${PM.busy===l.id?"Making the link…":lk?"New invite link":"Make invite link"}</button>`;
      const rm=lk&&(isAdmin()||TEACHID[l.cls]===ME.id)?`<button class="ghost" data-parm="${l.id}">Remove access</button>`:"";
      return `<div class="areaRow pm-row"><span style="display:flex;gap:10px;align-items:center;min-width:220px;flex:1">${av(l,36)}<span><b>${esc(l.name)}</b><br><span class="muted">${esc(l.guardian||"No guardian recorded")}${l.phone?" · "+esc(l.phone):""}</span></span></span>
       <span>${st}</span><span class="pm-btns">${btns}${rm}</span>
       ${!num?`<span class="muted" style="flex-basis:100%">No usable phone number for this guardian. Add it on the learner's page (Edit guardian).</span>`:""}
       ${mine?`<span class="muted" style="flex-basis:100%">Link ready for ${esc(mine.guardian||"the guardian")}, works until ${esc(fmtDate(mine.expires_at))}. Send it only to this parent.</span>`:""}</div>`;
    }
    const done=ch=>PM.sent[PM.kind+"|"+l.id+"|"+ch];
    const off=!num||noText;
    const last=m?`<span class="tag ok">&#10003; Last message ${esc(fmtDate(m.sent_at))} by ${m.channel==="sms"?"SMS":m.channel==="whatsapp"?"WhatsApp":"copy"}</span>`:`<span class="tag">No message in the last 4 months</span>`;
    const full=pmText(l,false),short=pmText(l,true);
    return `<div class="areaRow pm-row"><span style="display:flex;gap:10px;align-items:center;min-width:220px;flex:1">${av(l,36)}<span><b>${esc(l.name)}</b><br><span class="muted">${esc(l.guardian||"No guardian recorded")}${l.phone?" · "+esc(l.phone):""}</span></span></span>
     <span>${last}</span>
     <span class="pm-btns"><button class="${done("whatsapp")?"ghost":"primary"}" data-pmwa="${l.id}" ${off?"disabled":""}>${done("whatsapp")?"&#10003; WhatsApp opened":"WhatsApp"}</button>
     <button class="ghost" data-pmsms="${l.id}" ${off?"disabled":""}>${done("sms")?"&#10003; SMS opened":`SMS (${smsParts(short)})`}</button></span>
     ${!num?`<span class="muted" style="flex-basis:100%">No usable phone number for this guardian. Add it on the learner's page (Edit guardian).</span>`:""}
     ${notice?"":`<details style="flex-basis:100%"><summary class="muted">Read ${esc(fn)}'s message</summary><pre class="pm-prev">${esc(full)}</pre><p class="muted" style="margin:4px 0">SMS version: "${esc(short)}"</p></details>`}</div>`}).join("");
  h+=app?`<p class="muted" style="margin-bottom:0">A new link stops the old one. <b>Remove access</b> signs the parent out of this child's page at once (for example if a phone is lost); send a new link afterwards.</p></div>`:`<p class="muted" style="margin-bottom:0">A tick is saved when you open WhatsApp or SMS, so the director can see which families were reached. If you did not press send on the phone, open it again.</p></div>`;
  return h;
}
function bindPm(){
  const c=PM.cls;
  if(PM.loadedFor!==c&&!S.pmLoading){S.pmLoading=true;loadPm(c).then(()=>{S.pmLoading=false;if(S.view==="par")rr()}).catch(e=>{S.pmLoading=false;PM.loadedFor=c;fail(e)})}
  document.querySelectorAll("[data-pmc]").forEach(b=>b.onclick=()=>{PM.cls=b.dataset.pmc;S.err="";PM.ask=null;PM.picMsg=null;PM.feeMsg=null;PM.feeDraft={};PM.feeAsk="";render()});
  document.querySelectorAll("[data-kind]").forEach(b=>b.onclick=()=>{PM.kind=b.dataset.kind;PM.ask=null;PM.picMsg=null;PM.feeMsg=null;rr()});
  if(PM.kind==="fees")bindFees(c);
  document.querySelectorAll("[data-pmt]").forEach(b=>b.onclick=()=>{PM.text=NOTICE_T[+b.dataset.pmt][1];rr()});
  const ta=$("pm_text");
  if(ta){
    const refresh=()=>{const p=$("pm_prev"),n=$("pm_smsn"),ls=L.filter(l=>l.cls===c),one=ls.find(l=>waNumber(l.phone))||ls[0]||null,s=pmNotice(null,true);
      if(p)p.textContent=pmNotice(one,false);if(n)n.textContent=`SMS version: "${s}" · ${smsParts(s)} SMS each`};
    ta.oninput=()=>{const was=!!PM.text.trim();PM.text=ta.value;refresh();if(was!==!!PM.text.trim()){const pos=ta.selectionStart;rr();const t2=$("pm_text");if(t2){t2.focus();t2.setSelectionRange(pos,pos)}}};
  }
  const send=async(l,ch)=>{
    const num=waNumber(l.phone);if(!num||(PM.kind==="notice"&&!PM.text.trim()))return;
    const body=pmText(l,ch==="sms");
    openOut(ch==="sms"?`sms:${smsNum(l.phone)}?&body=${encodeURIComponent(body)}`:`https://wa.me/${num}?text=${encodeURIComponent(body)}`);
    try{await pmLog([{l,ch,body}]);rr()}catch(e){fail(e)}};
  document.querySelectorAll("[data-pmwa]").forEach(b=>b.onclick=()=>{const l=byId(b.dataset.pmwa);if(l)send(l,"whatsapp")});
  document.querySelectorAll("[data-pmsms]").forEach(b=>b.onclick=()=>{const l=byId(b.dataset.pmsms);if(l)send(l,"sms")});
  document.querySelectorAll("[data-pto]").forEach(b=>b.onclick=()=>{PM.post.to=b.dataset.pto==="all"?"all":"";rr()});
  document.querySelectorAll("[data-ptpl]").forEach(b=>b.onclick=()=>{const t=POST_T[+b.dataset.ptpl];Object.assign(PM.post,{title:t[1],body:t[2],action:t[3],due:t[3]?tomorrowStr():""});rr()});
  const pt=$("po_title"),pb=$("po_body"),pa=$("po_act"),pd=$("po_due"),ps=$("po_send");
  if(pt)pt.oninput=()=>{PM.post.title=pt.value;if(ps)ps.disabled=!pt.value.trim()||PM.posting};
  if(pb)pb.oninput=()=>{PM.post.body=pb.value};
  if(pa)pa.onchange=()=>{PM.post.action=pa.checked;if(pa.checked&&!PM.post.due)PM.post.due=tomorrowStr();rr()};
  if(pd)pd.onchange=()=>{PM.post.due=pd.value};
  if(ps)ps.onclick=async()=>{const P=PM.post;if(!P.title.trim()||PM.posting)return;
    const all=P.to==="all"&&isAdmin(),cid=all?null:CLASSIDS[c];
    PM.posting=true;rr();
    PM.postMsg="";
    try{const made=await run(sb.from("school_posts").insert({class_id:cid,audience:all?"Whole school":c,title:P.title.trim().slice(0,120),body:P.body.trim().slice(0,2000),
        needs_action:!!P.action,due_on:P.action&&P.due?P.due:null,author:ME.name,created_by:ME.id}).select("id"));
      const id=made&&made[0]&&made[0].id,files=P.files;let lost=0;
      if(id&&files.length){const paths=[];
        for(let i=0;i<files.length;i++){const path=`posts/${id}/${i+1}.jpg`;
          const {error}=await sb.storage.from(PHOTO_BUCKET).upload(path,files[i].blob,{contentType:"image/jpeg",upsert:true});if(error)lost++;else paths.push(path)}
        if(paths.length)await run(sb.from("school_posts").update({photos:paths}).eq("id",id))}
      files.forEach(f=>URL.revokeObjectURL(f.url));
      PM.post={to:"",title:"",body:"",action:false,due:"",files:[],okPics:false};await loadPosts(c);
      // notifications to the parents' phones (the post is saved even if this fails)
      if(id)try{const n=await parentApi({action:"notify_post",post_id:id});
        PM.postMsg=`Posted. A notification went to ${n.phones} phone${n.phones===1?"":"s"}`+(n.families>n.phones?` (${n.families} ${n.families===1?"family has":"families have"} the app; some have not turned notifications on, and will see it when they open the app).`:".")}
      catch(e){PM.postMsg="Posted. Parents see it when they open the app (notifications could not be sent: "+e.message+")."}
      if(lost)PM.postMsg+=` ${lost} photo${lost===1?"":"s"} could not be uploaded; check the internet and add ${lost===1?"it":"them"} in a new post.`;
    }catch(e){fail(e)}
    PM.posting=false;rr()};
  const pf=$("po_files");
  if(pf)pf.onchange=async()=>{const fs=[...pf.files].slice(0,MAX_POST_PICS-PM.post.files.length);
    for(const f of fs){try{const blob=await picShrink(f,1600);PM.post.files.push({blob,url:URL.createObjectURL(blob)})}catch(e){fail(e)}}
    PM.post.okPics=false;rr()};
  document.querySelectorAll("[data-pfdel]").forEach(b=>b.onclick=()=>{const f=PM.post.files.splice(+b.dataset.pfdel,1)[0];if(f)URL.revokeObjectURL(f.url);rr()});
  const pok=$("po_picok");if(pok)pok.onchange=()=>{PM.post.okPics=pok.checked;rr()};
  // photo consent and children's photos
  const kids=()=>L.filter(l=>l.cls===c).map(l=>l.id);
  // questions are asked inside the row (some browsers and app windows block pop-up questions)
  const ask=(k,id)=>{PM.ask={k,id};PM.picMsg=null;rr()},said=(t,bad)=>{PM.picMsg={t,bad};PM.ask=null;rr()};
  const why=e=>{const m=(e&&e.message)||String(e);return /row-level security|permission/i.test(m)?"The database did not allow this for your login: "+m:m};
  document.querySelectorAll("[data-kok]").forEach(b=>b.onclick=()=>ask("ok",b.dataset.kok));
  document.querySelectorAll("[data-kdel]").forEach(b=>b.onclick=()=>ask("del",b.dataset.kdel));
  document.querySelectorAll("[data-kwd]").forEach(b=>b.onclick=()=>ask("wd",b.dataset.kwd));
  document.querySelectorAll("[data-kno]").forEach(b=>b.onclick=()=>{PM.ask=null;rr()});
  document.querySelectorAll("[data-kyes]").forEach(b=>b.onclick=async()=>{const l=byId(b.dataset.kyes),k=PM.ask&&PM.ask.k;if(!l||!k)return;
    b.disabled=true;const fn=l.name.split(" ")[0];
    try{
      if(k==="ok"){if(!PM.media[l.id])await run(sb.from("learner_consents").insert({learner_id:l.id,kind:"media",granted_by:l.guardian||null,recorded_by:ME.id}));await loadPhotos(kids());parentSyncSoon();said(`Photo consent recorded for ${fn}. You can add ${fn}'s photo now.`,false)}
      else if(k==="del"){await dropPic(l);await loadPhotos(kids());parentSyncSoon();said(`${fn}'s photo was removed.`,false)}
      else if(k==="wd"&&PM.media[l.id]){await run(sb.from("learner_consents").update({withdrawn_on:todayStr()}).eq("learner_id",l.id).eq("kind","media").is("withdrawn_on",null));if(PM.cphoto[l.id])await dropPic(l);await loadPhotos(kids());parentSyncSoon();said(`Photo consent withdrawn for ${fn}; the photo was deleted.`,false)}
    }catch(e){console.error(e);said("Not saved: "+why(e),true)}});
  document.querySelectorAll("[data-kpic]").forEach(inp=>inp.onchange=async()=>{const l=byId(inp.dataset.kpic),f=inp.files[0];if(!l||!f||!PM.media[l.id])return;
    PM.picBusy=l.id;rr();
    try{const blob=await picShrink(f,640),path=`kids/${l.id}.jpg`;
      const {error}=await sb.storage.from(PHOTO_BUCKET).upload(path,blob,{contentType:"image/jpeg",upsert:true});if(error)throw error;
      await run(sb.from("child_photos").upsert({learner_id:l.id,path:path+"?v="+Date.now(),updated_by:ME.id,updated_at:new Date().toISOString()},{onConflict:"learner_id"}));
      delete PM.purl[path];await loadPhotos(kids());parentSyncSoon();PM.picMsg={t:`${l.name.split(" ")[0]}'s photo was saved.`,bad:false}}
    catch(e){console.error(e);PM.picMsg={t:"Photo not saved: "+why(e),bad:true}}
    PM.picBusy="";rr()});
  const dropPic=async l=>{await sb.storage.from(PHOTO_BUCKET).remove([`kids/${l.id}.jpg`]);await run(sb.from("child_photos").delete().eq("learner_id",l.id));delete PM.purl[`kids/${l.id}.jpg`]};
  document.querySelectorAll("[data-prm]").forEach(b=>b.onclick=async()=>{const p=PM.posts.find(x=>x.id===b.dataset.prm);if(!p)return;
    if(!confirm(`Remove the post "${p.title}"? Parents will no longer see it.`))return;
    try{await run(sb.from("school_posts").update({removed_at:new Date().toISOString()}).eq("id",p.id));await loadPosts(c);rr()}catch(e){fail(e)}});
  document.querySelectorAll("[data-pamk]").forEach(b=>b.onclick=async()=>{const l=byId(b.dataset.pamk);if(!l||PM.busy)return;
    PM.busy=l.id;rr();
    try{await parentSync([l.id]);PSYNC_ERR="";PM.inv[l.id]=await parentApi({action:"invite",learner_id:l.id});PM.sent["app|"+l.id]=false;PM.invs[l.id]={created_at:new Date().toISOString(),used_at:null,expires_at:PM.inv[l.id].expires_at}}catch(e){fail(e)}
    PM.busy="";rr()});
  document.querySelectorAll("[data-pawa]").forEach(b=>b.onclick=async()=>{const l=byId(b.dataset.pawa),iv=l&&PM.inv[l.id];if(!iv)return;
    openOut(`https://wa.me/${iv.phone||waNumber(l.phone)}?text=${encodeURIComponent(inviteText(l,iv.link))}`);
    PM.sent["app|"+l.id]=true;
    // the log keeps the message without the link itself: the link is a key and is not stored anywhere
    try{await run(sb.from("parent_messages").insert({learner_id:l.id,term_id:CURID||null,staff_id:ME.id,channel:"whatsapp",language:"en",body:inviteText(l,"[parent page invite link]")}))}catch(e){console.warn(e)}
    rr()});
  document.querySelectorAll("[data-pacp]").forEach(b=>b.onclick=async()=>{const l=byId(b.dataset.pacp),iv=l&&PM.inv[l.id];if(!iv)return;
    try{await navigator.clipboard.writeText(inviteText(l,iv.link));b.textContent="Copied"}catch(e){prompt("Copy this message:",inviteText(l,iv.link))}});
  document.querySelectorAll("[data-parm]").forEach(b=>b.onclick=async()=>{const l=byId(b.dataset.parm);if(!l)return;
    if(!confirm(`Remove parent page access for ${l.name}? The parent is signed out of this child's page at once. You can send a new invite link later.`))return;
    try{await run(sb.from("parent_links").delete().eq("learner_id",l.id));delete PM.inv[l.id];await loadParentLinks([l.id]);rr()}catch(e){fail(e)}});
  const all=$("pm_all");if(all)all.onclick=async()=>{
    const ls=L.filter(l=>l.cls===c&&waNumber(l.phone));if(!ls.length||!PM.text.trim())return;
    const body=pmNotice(null,true);
    openOut(`sms:${ls.map(l=>smsNum(l.phone)).join(",")}?&body=${encodeURIComponent(body)}`);
    try{await pmLog(ls.map(l=>({l,ch:"sms",body})));rr()}catch(e){fail(e)}};
}

/* ---------- director overview ---------- */
// The director's and senior teacher's first page: how each class is doing today and this term, and what needs attention.
// It reads only what the app already has, plus today's registers and this term's report comments.
const OV={loaded:false,day:"",att:[],staff:[],rc:[],at:0};
async function loadOverview(){
  const d=todayStr(),opt=p=>p.catch(e=>{console.warn("Overview:",e&&e.message);return []});
  const [att,st,rc]=await Promise.all([
    opt(run(sb.from("attendance").select("learner_id,present").eq("day",d).range(0,4999))),
    ATX_OK?opt(run(sb.from("staff_attendance").select("staff_id,status,time_in"+(CLOCK_OK?",time_out":"")).eq("day",d))):Promise.resolve([]),
    CHK_OK&&CURID?opt(fetchAll("report_comments","learner_id,teacher_comment,head_comment,term_id","learner_id")):Promise.resolve([])]);
  const left=PRIV_OK&&isHead()?await opt(run(sb.from("learners").select("id,left_on").eq("active",false))):[];
  if(EXAM_OK&&isAdmin())EX.list=await opt(loadExamList());
  await ensureCurr();
  Object.assign(OV,{loaded:true,day:d,att,staff:st,rc:rc.filter(r=>r.term_id===CURID),left,at:Date.now()});
}
// Why a child is on the "keep an eye on" list, in plain words.
function watchWhy(l){
  const w=[];
  if(has(l)&&avg(last(l))<2.5)w.push(`average ${f1(avg(last(l)))} of 5`);
  if(has(l)&&l.scores.length>1&&avg(last(l))-avg(first(l))<=-0.4)w.push("scores going down");
  if(l.att!==null&&l.att<80)w.push(`attendance ${l.att}%`);
  const g=(l.goals||[]).filter(x=>x.st&&x.st.overdue).length;if(g)w.push(g===1?"a goal needs a check-in":`${g} goals need a check-in`);
  return w;
}
function homeView(){
  if(!OV.loaded)return `<p class="muted">Loading the overview…</p>`;
  const cls=classList(),weekend=[0,6].includes(new Date().getDay());
  const here={},rcBy={};OV.att.forEach(a=>{here[a.learner_id]=a.present});OV.rc.forEach(r=>{rcBy[r.learner_id]=r});
  const qPend=Object.values(Q).flat(2).filter(q=>q.ok===false).length,aiPend=L.reduce((n,l)=>n+(l.pend||0),0);
  const marked=L.filter(l=>l.id in here),present=marked.filter(l=>here[l.id]).length;
  const watch=L.map(l=>({l,w:watchWhy(l)})).filter(x=>x.w.length).sort((a,b)=>b.w.length-a.w.length||a.l.name.localeCompare(b.l.name));
  const go=(v,t)=>`<button class="ghost" data-go="${v}" style="padding:2px 10px;font-size:.8rem">${t}</button>`;
  const when=new Date().toLocaleDateString("en-GB",{weekday:"long",day:"numeric",month:"long",year:"numeric"});

  // Things to do, most urgent first. Each one links to the page where it is fixed.
  const todo=[];
  cls.filter(c=>!TEACHID[c]).forEach(c=>todo.push([`${c} has no class teacher, so no teacher can see its children.`,isHead()?go("staff","Staff page"):""]));
  if(!weekend)cls.filter(c=>L.some(l=>l.cls===c)&&!L.some(l=>l.cls===c&&l.id in here)).forEach(c=>todo.push([`${c} attendance has not been marked today.`,go("att","Attendance")]));
  if(ATX_OK&&!weekend&&STAFFROWS.length&&OV.staff.length<STAFFROWS.length)todo.push([`Teacher register: ${STAFFROWS.length-OV.staff.length} of ${STAFFROWS.length} staff not marked today.`,go("att","Attendance")]);
  if(qPend)todo.push([`${qPend} question${qPend===1?"":"s"} waiting for approval in the Question bank.`,go("bank","Question bank")]);
  if(AI_OK&&aiPend)todo.push([`${aiPend} AI suggestion${aiPend===1?"":"s"} (goals or questions) waiting for a teacher to approve.`,go(isHead()?"teach":"list","See which")]);
  if(TIER_OK){const nt=L.filter(l=>!tierSet(l)).length;if(nt)todo.push([`${nt} learner${nt===1?" has":"s have"} no confirmed support tier.`,go("list","Learners")])}
  if(SUP_OK&&AI_OK&&MONTH_OK){const mt=monthTodo().length;if(mt)todo.push([`${mt} child${mt===1?" has":"ren have"} no plan for ${esc(monthName())} yet. They are made automatically after sign-in.`,go("list","Learners")])}
  if(EXAM_OK&&isAdmin()){const n=EX.list.filter(e=>e.status==="submitted").length;if(n)todo.push([`${n} exam${n===1?" is":"s are"} waiting for approval.`,go("exams","Exams")])}
  if(PRIV_OK&&isHead()){
    if(RET===null)todo.push(["Decide how long a child’s records are kept after they leave (Kenya Data Protection Act). Nothing is deleted by itself.",go("staff","Set it")]);
    else{const due=(OV.left||[]).filter(isDue).length;if(due)todo.push([`${due} child${due===1?"":"ren"} who left Matan more than ${RET} year${RET===1?"":"s"} ago: their records are due for deletion.`,go("staff","Review")])}}
  if(isHead()&&!DEMO&&backupDue())todo.push([lastBackup()?`The last data backup was ${esc(fmtDate(lastBackup()))}, ${daysSince(lastBackup())} days ago. Download a new one (every week).`:"No data backup has been downloaded yet. Supabase’s free plan keeps none.",go("staff","Staff page")]);
  const notDone=L.filter(l=>!done(l)).length;if(CUR&&notDone)todo.push([`${notDone} of ${L.length} learners are not fully assessed for ${esc(CUR)} yet.`,go("queue","Assessment")]);

  let h=`<div class="panel"><h2 style="margin-bottom:2px">Overview</h2><p class="muted" style="margin:0">${esc(when)} · ${esc(CUR||"No term set")}</p></div>
  <div class="stats">
   <div class="stat"><b>${L.length}</b><span>Active learners</span></div>
   <div class="stat"><b>${weekend?"—":marked.length?`${present} of ${marked.length}`:"—"}</b><span>${weekend?"Weekend, no register":marked.length?"Present today (marked so far)":"Attendance not marked yet today"}</span></div>
   <div class="stat"><b>${L.filter(done).length} of ${L.length}</b><span>Fully assessed in ${esc(CUR)}</span></div>
   <div class="stat"><b>${watch.length}</b><span>Children to keep an eye on</span></div>
   <div class="stat"><b>${qPend+(AI_OK?aiPend:0)}</b><span>Waiting for approval</span></div></div>`;

  h+=todayBox(weekend);
  h+=`<div class="panel"><h2>Needs attention</h2>${todo.length?`<ul class="ov-todo">${todo.map(t=>`<li><span>${t[0]}</span>${t[1]}</li>`).join("")}</ul>`:'<p class="muted" style="margin:0">Nothing needs attention right now.</p>'}</div>`;

  h+=`<div class="panel"><h2>Classes</h2><p class="muted">Averages are for ${esc(CUR)}, from 0 to 5, for children assessed in all areas. Classes are small, so one child can move an average a lot.</p>
  <div class="scroll"><table style="min-width:760px"><thead><tr><th>Class</th><th>Teacher</th><th>Learners</th><th>Here today</th><th>Fully assessed</th><th>Average</th><th>Curriculum taught</th>${CHK_OK?"<th>Report comments</th>":""}<th>Keep an eye on</th></tr></thead><tbody>`;
  cls.forEach(c=>{
    const ls=L.filter(l=>l.cls===c),n=ls.length,m=ls.filter(l=>l.id in here),full=ls.filter(done),items=COV_OK&&CIDONE?CI.filter(i=>i.cls===c):[];
    const pct=items.length?covPct(items):null,rcT=ls.filter(l=>rcBy[l.id]&&rcBy[l.id].teacher_comment).length,rcH=ls.filter(l=>rcBy[l.id]&&rcBy[l.id].head_comment).length;
    h+=`<tr><td><b>${c}</b></td><td>${TEACHID[c]?esc(TEACH[c]):'<span class="tag warn">Not assigned</span>'}</td><td>${n}</td>
    <td>${!n?"—":weekend?'<span class="muted">Weekend</span>':m.length?`${m.filter(l=>here[l.id]).length} of ${m.length}${m.length<n?` <span class="muted">(${n-m.length} not marked)</span>`:""}`:'<span class="tag warn">Not marked</span>'}</td>
    <td>${n?`${full.length} of ${n}<div class="bar" aria-hidden="true"><i style="width:${Math.round(100*full.length/n)}%"></i></div>`:"—"}</td>
    <td>${full.length?cell(avg(full.map(l=>avg(l.cur)))):"—"}</td>
    <td>${pct===null?'<span class="muted">—</span>':`${pct}%<div class="bar" aria-hidden="true"><i style="width:${pct}%"></i></div>`}</td>
    ${CHK_OK?`<td>${n?`Teacher ${rcT} of ${n}<br>Director ${rcH} of ${n}`:"—"}</td>`:""}
    <td>${watch.filter(x=>x.l.cls===c).length}</td></tr>`});
  h+=`</tbody></table></div></div>`;

  h+=`<div class="panel"><h2>Children to keep an eye on</h2><p class="muted">Low or falling scores, attendance under 80%, or a support goal without a recent check-in. This is a prompt to talk with the teacher, not a judgement on the child.</p>
  ${watch.length?`<div class="scroll"><table><thead><tr><th>Learner</th><th>Class</th><th>Why</th><th></th></tr></thead><tbody>${watch.slice(0,15).map(x=>`<tr><td><b>${esc(x.l.name)}</b></td><td>${x.l.cls}</td><td>${esc(x.w.join(", "))}</td><td><button class="ghost" data-open="${x.l.id}" style="padding:2px 10px;font-size:.8rem">Open</button></td></tr>`).join("")}</tbody></table></div>${watch.length>15?`<p class="muted">And ${watch.length-15} more. See the Learners page.</p>`:""}`:'<p class="muted" style="margin:0">No one right now.</p>'}</div>`;

  return h;
}
// Today's staff sign-ins at a glance: who is in (and when), who was late, who is not in yet, who signed out.
// Times come from the QR sign-in or from the director's register. The Refresh button reads them again.
function todayBox(weekend){
  if(!ATX_OK||!STAFFROWS.length)return "";
  const by={};OV.staff.forEach(r=>{by[r.staff_id]=r});
  const t=x=>x?esc(String(x).slice(0,5)):"";
  const rank=r=>!r?2:r.status==="late"?1:r.status==="present"?0:3;   // in, late, not in yet, absent or leave
  const people=staffList().sort((a,b)=>rank(by[a.id])-rank(by[b.id])||String((by[a.id]||{}).time_in||"99").localeCompare(String((by[b.id]||{}).time_in||"99"))||a.name.localeCompare(b.name));
  const isIn=r=>r&&(r.status==="present"||r.status==="late");
  const inN=people.filter(s=>isIn(by[s.id])).length,late=people.filter(s=>by[s.id]&&by[s.id].status==="late").length,
        outN=people.filter(s=>by[s.id]&&by[s.id].time_out).length,notIn=people.filter(s=>!by[s.id]).length,
        away=people.filter(s=>by[s.id]&&!isIn(by[s.id])).length;
  const row=s=>{const r=by[s.id];let what;
    if(!r)what=weekend?'<span class="muted">—</span>':'<span class="tag">Not in yet</span>';
    else if(!isIn(r))what=`<span class="tag">${esc(STAT[r.status]||r.status)}</span>`;
    else what=`${r.status==="late"?'<span class="tag warn">Late</span>':'<span class="tag ok">In</span>'}${r.time_in?" at "+t(r.time_in):""}${r.time_out?` · <span class="muted">left at ${t(r.time_out)}</span>`:""}`;
    return `<li><span><b>${esc(s.name)}</b> <span class="muted">${esc(ROLEN[s.role]||"")}</span></span><span>${what}</span></li>`};
  const upd=OV.at?new Date(OV.at).toLocaleTimeString("en-GB",{hour:"2-digit",minute:"2-digit"}):"";
  const sum=weekend&&!inN?"Weekend: nobody is expected.":`<b>${inN} of ${people.length}</b> signed in${late?` · <b>${late}</b> late`:""}${notIn&&!weekend?` · <b>${notIn}</b> not in yet`:""}${away?` · ${away} absent or on leave`:""}${outN?` · ${outN} signed out`:""}${CLOCK_OK?` · late after ${esc(LATE)}`:""}`;
  return `<div class="panel" id="ov_today"><h2 style="margin-bottom:2px">Today: staff sign-in</h2>
   <p class="muted" style="margin:0 0 8px">${sum}</p>
   <ul class="ov-todo">${people.map(row).join("")}</ul>
   <p style="margin:8px 0 0"><button class="ghost" id="ov_refresh" style="padding:2px 10px;font-size:.8rem">Refresh</button> <span class="muted">Updated ${upd}.</span> <button class="ghost" data-go="att" style="padding:2px 10px;font-size:.8rem">Teacher register</button></p></div>`;
}
function bindHome(){
  const rf=$("ov_refresh");if(rf)rf.onclick=()=>{OV.loaded=false;render()};
  document.querySelectorAll("[data-go]").forEach(b=>b.onclick=()=>{const v=b.dataset.go;S.view=v;S.err="";if(v==="att"){AT.loaded=false;TA.loaded=false}if(v==="teach")TD=null;if(v==="staff")SD.loaded=false;render()});
  document.querySelectorAll("[data-open]").forEach(b=>b.onclick=()=>{S.sel=b.dataset.open;S.view="profile";S.err="";render()});
}

/* ---------- demo bar ---------- */
// Only in demo mode: says the children are made up, and lets the presenter see the app as each role.
function demoBar(){
  const bar=$("demobar");if(!bar)return;
  if(!DEMO||!ME){bar.hidden=true;return}
  const who=[["head","Director"],["pp2","Senior teacher"],["pp1","PP1 teacher"],["pg","Playgroup teacher"]];
  bar.hidden=false;
  bar.innerHTML=`<span><b>Demo</b> · made-up children only. Nothing is saved: refresh to start again.</span>
   <span class="demo-who" role="group" aria-label="View the demo as">View as: ${who.map(([k,n])=>`<button class="ghost" data-demo="${k}" aria-pressed="${DEMO.user===DEMO.staff[k].id}">${n}</button>`).join("")}</span>
   <a href="${location.pathname}">Leave the demo</a>`;
  bar.querySelectorAll("[data-demo]").forEach(b=>b.onclick=async()=>{
    if(S.batch){S.batch.stop=true;S.batch=null}const ap=$("autoplan");if(ap)ap.remove();
    DEMO.user=DEMO.staff[b.dataset.demo].id;S.err="";
    try{await enter({id:DEMO.user})}catch(e){fail(e)}});
}

/* ---------- page ---------- */
function render(){
  demoBar();instShow();
  const m=$("main");
  $("me").innerHTML=ME&&S.view!=="login"?`<span class="muted">Signed in as ${esc(ME.name)} · ${ROLEN[ME.role]||"Teacher"}</span> ${CLOCK_OK&&S.view!=="kiosk"?`<button class="primary" id="scanbtn" style="margin:0">Scan QR to sign in / out</button> `:""}<button class="ghost" id="signout">Sign out</button>`:"";
  const scb=$("scanbtn");if(scb)scb.onclick=()=>{S.view="scan";S.err="";render()};
  if(S.view!=="scan")stopScan();
  const so=$("signout");if(so)so.onclick=async()=>{if(DEMO){location.href=location.pathname;return}
    const w=obMine().length;if(w&&!confirm(`${w} save${w===1?" has":"s have"} not uploaded yet. If you sign out now, ${w===1?"it waits":"they wait"} on this phone until you sign in here again with internet. Sign out anyway?`))return;if(S.batch){S.batch.stop=true;S.batch=null}const ap=$("autoplan");if(ap)ap.remove();await sb.auth.signOut({scope:"local"}).catch(()=>{});offlineForget();location.replace(location.pathname);return;ME=null;L=[];S.view="login";S.err="";S.sess=null;render()};
  if(S.view==="loading"){$("nav").innerHTML="";m.innerHTML=`<p class="muted">Loading…</p>`;return}
  if(S.view==="login"||!ME){
    $("nav").innerHTML="";m.innerHTML=loginView();
    $("signin").onclick=doLogin;$("pw").onkeydown=e=>{if(e.key==="Enter")doLogin()};return}
  const pend=isAdmin()?Object.values(Q).flat(2).filter(q=>q.ok===false).length:0;
  const tabs=(isAdmin()?[["home","Overview"]]:[]).concat([["list","Learners"],["queue","Assessment"],["att","Attendance"],["cov","Curriculum"],["rep","Report cards"],["par","Parents"],["exams","Exams"+(EXAM_OK&&isAdmin()&&EX.list.some(e=>e.status==="submitted")?` (${EX.list.filter(e=>e.status==="submitted").length} to approve)`:"")],["bank","Question bank"+(pend?` (${pend} to approve)`:"")]]).concat(isAdmin()?[["add","Add learners"]]:[]).concat(isHead()?[["teach","Teaching insights"],["staff","Staff"]]:[]);
  const cur=S.view==="profile"?"list":S.view==="assess"||S.view==="check"?"queue":S.view;
  $("nav").innerHTML=tabs.map(t=>`<button data-t="${t[0]}" ${cur===t[0]?'aria-current="page"':''}>${t[1]}</button>`).join("");
  $("nav").querySelectorAll("button").forEach(b=>b.onclick=()=>{S.view=b.dataset.t;S.err="";GAVE={};S.pmsg=null;DP.msg="";DP.err="";DP.del=null;if(b.dataset.t==="staff")DP.loaded=false;if(b.dataset.t==="exams"){EX.loaded=false;EX.mode="list";EX.open=null;EX.msg="";EX.err=""}S.sess=null;S.eq=null;S.wq=null;if(b.dataset.t==="teach")TD=null;if(b.dataset.t==="home")OV.loaded=false;if(b.dataset.t==="att"){AT.loaded=false;TA.loaded=false}if(b.dataset.t==="staff")SD.loaded=false;if(b.dataset.t==="cov")CIDONE=false;if(b.dataset.t==="rep"){S.rmsg=""}S.chk=null;AD.msg="";render()});
  applyPrefs();
  const err=S.err?`<div class="note watch" role="alert">${esc(S.err)} <button class="ghost" id="dismiss" style="padding:2px 10px;font-size:.8rem">Dismiss</button></div>`:"";
  document.body.classList.toggle("kiosk-on",S.view==="kiosk");document.body.classList.toggle("exams-on",S.view==="exams");document.body.classList.toggle("clock-on",S.view==="clock");
  m.innerHTML=err+(S.view==="kiosk"?kioskView():S.view==="clock"?clockView():S.view==="scan"?scanView():S.view==="home"?homeView():S.view==="list"?listView():S.view==="profile"?profileView():S.view==="queue"?queueView():S.view==="assess"?assessView():S.view==="bank"?bankView():S.view==="att"?attView():S.view==="add"?addView():S.view==="staff"?staffView():S.view==="cov"?covView():S.view==="rep"?repView():S.view==="par"?pmView():S.view==="exams"?examsView():S.view==="check"?checkView():teachView());
  const dm=$("dismiss");if(dm)dm.onclick=()=>{S.err="";render()};
  if(S.view==="list"){fillGrid();$("q").oninput=e=>{S.q=e.target.value;fillGrid()};m.querySelectorAll(".chip[data-c]").forEach(b=>b.onclick=()=>{S.lcls=b.dataset.c;render()});const lp=$("lsp");if(lp)lp.onclick=()=>{S.lsp=!S.lsp;render()};m.querySelectorAll(".chip[data-tier]").forEach(b=>b.onclick=()=>{S.ltier=S.ltier===b.dataset.tier?"":b.dataset.tier;render()});const mr=$("m_run");if(mr)mr.onclick=()=>runMonthly(false)}
  if(S.view==="queue"){m.querySelectorAll(".chip[data-c]").forEach(b=>b.onclick=()=>{S.cls=b.dataset.c;render()});m.querySelectorAll(".chip[data-qm]").forEach(b=>b.onclick=()=>{S.qmode=b.dataset.qm;render()});m.querySelectorAll(".chip[data-qex]").forEach(b=>b.onclick=()=>{S.qex=S.qex||{};S.qex[pickCls(S.cls)]=b.dataset.qex;render()});
    const qe=S.qmode==="check"&&CHK_OK?null:qExam(pickCls(S.cls));
    const qr=$("q_results");if(qr&&qe)qr.onclick=()=>openExamResults(qe.id);
    const qm=$("q_marks");if(qm&&qe)qm.onclick=()=>{EX.open=qe.id;EX.mode="marks";EX.msg="";EX.err="";EX.mk=null;S.view="exams";S.err="";render()};
    m.querySelectorAll(".card").forEach(b=>b.onclick=()=>S.qmode==="check"&&CHK_OK?beginCheck(b.dataset.i):begin(b.dataset.i,qe?qe.id:null));
    if(qe&&qe.kind!=="end"&&(!EX.items[qe.id]||!EXR[qe.id])&&!S.qxLoading&&!GAVE["qx"+qe.id]){S.qxLoading=true;
      Promise.all([EX.items[qe.id]?0:loadExamItems(qe.id),EXR[qe.id]?0:loadExamResults(qe.id)]).then(()=>{S.qxLoading=false;if(S.view==="queue")rr()}).catch(e=>{S.qxLoading=false;GAVE["qx"+qe.id]=1;fail(e)})}}
  if(S.view==="check"){bindCheck();bindTabs()}
  if(S.view==="cov"){bindCov();bindTabs();if(COV_OK&&!CIDONE&&!S.covLoading&&!GAVE.cov){S.covLoading=true;loadCurr().then(()=>{S.covLoading=false;render()}).catch(e=>{S.covLoading=false;GAVE.cov=1;fail(e)})}}
  if(S.view==="rep"){bindRep();ensureRep()}
  if(S.view==="par")bindPm();
  if(S.view==="exams")bindExams();
  if(S.view==="kiosk")bindKiosk();
  if(S.view==="clock")bindClock();
  if(S.view==="scan")bindScan();
  if(S.view==="assess"){bindAssess();bindTabs()}
  if(S.view==="bank"){bindBank();bindTabs();bindPdf();if(COV_OK&&!CIDONE&&!S.ciTried){S.ciTried=true;ensureCurr().then(()=>{if(S.view==="bank")rr()})}}
  if(S.view==="att"){bindAtt();
    if(S.attTab==="staff"){if(ATX_OK&&!TA.loaded&&!S.atLoading&&!GAVE.sat){S.atLoading=true;if(!TA.date)TA.date=todayStr();loadStaffDay().then(()=>{S.atLoading=false;render()}).catch(e=>{S.atLoading=false;GAVE.sat=1;fail(e)})}}
    else if(!AT.loaded&&!S.atLoading&&!GAVE.att){S.atLoading=true;if(!AT.date)AT.date=todayStr();loadDay().then(()=>{S.atLoading=false;render()}).catch(e=>{S.atLoading=false;GAVE.att=1;fail(e)})}}
  if(S.view==="home"){bindHome();if(!OV.loaded&&!S.ovLoading){S.ovLoading=true;loadOverview().then(()=>{S.ovLoading=false;render()}).catch(e=>{S.ovLoading=false;OV.loaded=true;fail(e)})}}
  if(S.view==="add")bindAdd();
  if(S.view==="staff"){bindStaff();if(!SD.loaded&&!S.sdLoading&&!GAVE.staff){S.sdLoading=true;loadStaff().then(()=>{S.sdLoading=false;render()}).catch(e=>{S.sdLoading=false;GAVE.staff=1;fail(e)})}}
  if(S.view==="teach"){bindTeach();if(!TD&&!S.tdLoading&&!GAVE.teach){S.tdLoading=true;loadTeachData().then(()=>{S.tdLoading=false;render()}).catch(e=>{S.tdLoading=false;GAVE.teach=1;fail(e)})}}
  if(S.view==="profile"){
    const l=byId(S.sel);
    if(l&&!l.loaded&&!S.loadingProfile&&!GAVE["p"+l.id]){S.loadingProfile=true;loadRecords(l).then(()=>{S.loadingProfile=false;render()}).catch(e=>{S.loadingProfile=false;GAVE["p"+l.id]=1;fail(e)})}
    if(CHK_OK&&l&&l.loaded&&!l.chkLoaded&&!S.loadingChk){S.loadingChk=true;loadChecks(l).then(()=>{S.loadingChk=false;render()}).catch(e=>{S.loadingChk=false;l.chkLoaded=true;fail(e)})}
    bindProfile();
  }
}
(()=>{const b=id=>document.getElementById(id);
  if(b("pf-up"))b("pf-up").onclick=()=>setPref("size",Math.min(3,PREF.size+1));
  if(b("pf-down"))b("pf-down").onclick=()=>setPref("size",Math.max(0,PREF.size-1));
  if(b("pf-hc"))b("pf-hc").onclick=()=>setPref("hc",!PREF.hc);
  applyPrefs()})();
boot();