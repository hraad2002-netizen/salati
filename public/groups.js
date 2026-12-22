/* مجموعات الصلاة (Firebase Auth + Firestore) */
'use strict';
const gToday=()=>dayKey(0);
const gMe=()=>(store.get('gname','')||(G.user?G.user.name:'')||'مستخدم');
const G={user:null,groups:[],cur:null,status:[],nudges:[],sent:{},err:'',busy:false,ui:'list',subs:{}};
const gesc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

/* ---------- الخلفية الحقيقية ---------- */
function realBackend(){
  const cfg=window.FIREBASE_CONFIG;
  if(!window.firebase||!cfg||!cfg.apiKey||/PASTE|ضع/.test(cfg.apiKey))return null;
  firebase.initializeApp(cfg);
  const auth=firebase.auth(),db=firebase.firestore(),F=firebase.firestore.FieldValue;
  const uid=()=>auth.currentUser.uid;
  const mk=()=>{const A='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';let c='';for(let i=0;i<6;i++)c+=A[Math.floor(Math.random()*A.length)];return c};
  return{
    onAuth:cb=>auth.onAuthStateChanged(u=>cb(u?{uid:u.uid,name:u.displayName||'مستخدم',photo:u.photoURL||''}:null)),
    signIn:async()=>{
      const C=window.Capacitor;
      if(C&&C.isNativePlatform&&C.isNativePlatform()){
        const r=await C.Plugins.FirebaseAuthentication.signInWithGoogle();
        const idToken=r&&r.credential&&r.credential.idToken;if(!idToken)throw new Error('no-token');
        return auth.signInWithCredential(firebase.auth.GoogleAuthProvider.credential(idToken));
      }
      return auth.signInWithPopup(new firebase.auth.GoogleAuthProvider());
    },
    signOut:async()=>{try{await db.collection('tokens').doc(uid()).delete()}catch(e){}return auth.signOut()},
    saveToken:t=>db.collection('tokens').doc(uid()).set({token:t,updated:F.serverTimestamp()}),
    async push(gid,to,name){
      const u=window.PUSH_URL;if(!u)return;
      const idt=await auth.currentUser.getIdToken();
      await fetch(u,{method:'POST',headers:{'Authorization':'Bearer '+idt,'Content-Type':'application/json'},body:JSON.stringify({gid,to,name})});
    },
    async createGroup(name,me){
      let code;for(let i=0;i<6;i++){code=mk();if(!(await db.collection('codes').doc(code).get()).exists)break}
      const ref=db.collection('groups').doc();
      await ref.set({name,code,owner:uid(),members:[uid()],createdAt:F.serverTimestamp()});
      await db.collection('codes').doc(code).set({gid:ref.id});
      return ref.id;
    },
    async joinGroup(code){
      const c=await db.collection('codes').doc(code.trim().toUpperCase()).get();
      if(!c.exists)throw new Error('notfound');
      const gid=c.data().gid;await db.collection('groups').doc(gid).update({members:F.arrayUnion(uid())});return gid;
    },
    listenGroups:cb=>db.collection('groups').where('members','array-contains',uid()).onSnapshot(s=>cb(s.docs.map(d=>({id:d.id,...d.data()}))),()=>cb(null)),
    listenStatus:(gid,cb)=>db.collection('groups').doc(gid).collection('status').onSnapshot(s=>cb(s.docs.map(d=>({uid:d.id,...d.data()}))),()=>cb(null)),
    pushStatus:(gid,st)=>db.collection('groups').doc(gid).collection('status').doc(uid()).set({...st,updated:F.serverTimestamp()}),
    nudge:(gid,to,date,fromName)=>db.collection('groups').doc(gid).collection('nudges').doc(date+'_'+uid()+'_'+to).set({from:uid(),fromName,to,date}),
    listenNudges:(gid,date,cb)=>db.collection('groups').doc(gid).collection('nudges').where('to','==',uid()).where('date','==',date).onSnapshot(s=>cb(s.docs.map(d=>d.data())),()=>{}),
    async leave(gid){await db.collection('groups').doc(gid).collection('status').doc(uid()).delete();await db.collection('groups').doc(gid).update({members:F.arrayRemove(uid())})}
  };
}
const BK=window.GROUPS_BACKEND||realBackend();

/* ---------- الحالة المحلية للنشر ---------- */
function myStatus(){
  const P=prayedAll(),week=[6,5,4,3,2,1,0].map(o=>cntDay(dayKey(-o),P)),si=streakInfo();
  return{phone:store.get('gphone',''),name:G.user?gMe():'',photo:G.user?G.user.photo:'',date:gToday(),week,streak:si.s,best:si.best};
}
function gPush(){if(!BK||!G.user)return;G.groups.forEach(g=>{BK.pushStatus(g.id,myStatus()).catch(()=>{})})}
let gPT;function gPushSoon(){clearTimeout(gPT);gPT=setTimeout(gPush,800)}
const _sg=store.set;store.set=function(k,v){_sg.call(store,k,v);if(k==='prayed')gPushSoon()};

/* ---------- العرض ---------- */
const gBody=()=>$('#groupsBody');
function gDots(n){return`<span class="gd" aria-label="${n} من 5">${[0,1,2,3,4].map(i=>`<i class="${i<n?'on':''}"></i>`).join('')}</span>`}
function gCount(s){return s.date===gToday()?s.week[6]:0}
function renderGroups(){
  const b=gBody();if(!b)return;
  if(!BK){b.innerHTML=`<div class="streak"><b style="font-size:17px">المجموعات تحتاج إعداد Firebase</b><small>افتح ملف <b>firebase-config.js</b> وضع إعدادات مشروعك فيه كما في README، ثم أعد نشر الموقع.</small></div>`;return}
  if(!G.user){b.innerHTML=`<div class="streak" style="align-items:center;text-align:center"><b style="font-size:18px">صلّوا معاً</b><small>أنشئ مجموعة لعائلتك أو أصدقائك، وشاهدوا من أتمّ صلاته اليوم، وذكّروا بعضكم بلطف.</small><button class="gbtn" style="padding:12px 22px" data-g="signin">الدخول بحساب Google</button>${G.err?`<small style="color:#C0392B">${gesc(G.err)}</small>`:''}</div>`;return}
  const me=`<div class="gme"><span class="gav">${G.user.photo?`<img src="${gesc(G.user.photo)}" alt="">`:gesc(G.user.name[0]||'؟')}</span><span style="flex:1;min-width:0"><b>${gesc(gMe())}</b></span><button class="sbtn" data-g="name">اسمي</button><button class="sbtn" data-g="phone">رقمي</button><button class="sbtn" data-g="signout">خروج</button></div>`;
  if(G.ui==='group'&&G.cur){renderGroupView(me);return}
  b.innerHTML=`${me}
  <div class="sec">مجموعاتي</div>
  ${G.groups.length?G.groups.map(g=>`<button class="mcard" data-g="open" data-a="${g.id}"><span class="g">${ic('mosque','width:24px;height:24px')}</span><span class="t"><b>${gesc(g.name)}</b><small>${AR(g.members.length)} ${g.members.length===1?'عضو':'أعضاء'}</small></span>${ic('prev')}</button>`).join(''):'<div class="empty">لا توجد مجموعات بعد. أنشئ مجموعة أو انضم برمز.</div>'}
  <div class="sec">إنشاء مجموعة</div>
  <div class="stepper"><input class="gin" id="gName" maxlength="30" placeholder="اسم المجموعة، مثلاً: عائلتنا"><button class="sbtn" data-g="create"${G.busy?' disabled':''}>إنشاء</button></div>
  <div class="sec">الانضمام برمز</div>
  <div class="stepper"><input class="gin" id="gCode" maxlength="6" placeholder="الرمز (٦ أحرف)" style="direction:ltr;text-transform:uppercase"><button class="sbtn" data-g="join"${G.busy?' disabled':''}>انضمام</button></div>
  ${G.err?`<p class="srcnote" style="color:#C0392B">${gesc(G.err)}</p>`:''}`;
}
function renderGroupView(me){
  const g=G.cur,st=[...G.status].sort((a,c)=>gCount(c)-gCount(a)||c.week.reduce((x,y)=>x+y,0)-a.week.reduce((x,y)=>x+y,0));
  const tot=st.reduce((a,s)=>a+gCount(s),0),all=g.members.length*5,full=st.filter(s=>gCount(s)===5).length;
  const lead=[...G.status].sort((a,c)=>c.week.reduce((x,y)=>x+y,0)-a.week.reduce((x,y)=>x+y,0)).slice(0,3);
  const nd=G.nudges.length?`<div class="occ" style="cursor:default">${ic('bell','width:22px;height:22px')}<span class="t"><b>تذكير لك</b><small>${G.nudges.map(n=>gesc(n.fromName)).join('، ')} يذكّرك بالصلاة، تقبّل الله</small></span></div>`:'';
  gBody().innerHTML=`${me}
  <button class="sbtn" data-g="back" style="align-self:flex-start">${ic('next','width:16px;height:16px;vertical-align:middle')} المجموعات</button>
  <div class="cont" style="grid-template-columns:1fr auto"><div><b style="font-size:19px">${gesc(g.name)}</b><br><span class="where2">رمز الانضمام: <span style="direction:ltr;display:inline-block;letter-spacing:2px;font-weight:800">${gesc(g.code)}</span></span></div><span style="display:flex;flex-direction:column;gap:6px"><button class="gbtn" data-g="copycode" data-a="${gesc(g.code)}">نسخ الرمز</button><button class="gbtn" data-g="invite" style="background:#25D366;color:#06260f">دعوة واتساب</button></span>
  <div class="bar"><i style="width:${all?(tot/all*100).toFixed(0):0}%"></i></div><small style="grid-column:1/-1;opacity:.9">اليوم: ${AR(tot)} من ${AR(all)} صلاة • أتمّ الخمس ${AR(full)} من ${AR(g.members.length)}</small></div>
  ${nd}
  <div class="sec">اليوم</div>
  ${st.map(s=>{const mine=G.user&&s.uid===G.user.uid,c=gCount(s),sent=G.sent[g.id+s.uid];return`<div class="grow"><span class="gav">${s.photo?`<img src="${gesc(s.photo)}" alt="">`:gesc((s.name||'؟')[0])}</span><span class="gn"><b>${gesc(s.name||'عضو')}${mine?' (أنت)':''}</b><small>الاستمرار ${AR(s.streak||0)} ${dayWord(s.streak||0)}</small></span>${gDots(c)}${!mine&&c<5?`<button class="sbtn" data-g="nudge" data-a="${gesc(s.uid)}"${sent?' disabled':''}>${sent?'تم التذكير':'ذكّره'}</button><button class="sbtn" data-g="wa" data-a="${gesc(s.uid)}" style="border-color:#25D366">واتساب</button>`:''}</div>`}).join('')||'<div class="empty">لا توجد بيانات بعد. افتح الرئيسية وحدّد صلواتك لتظهر هنا.</div>'}
  <div class="sec">أنشط هذا الأسبوع</div>
  ${lead.map((s,i)=>`<div class="orow"><span class="od">${AR(i+1)}</span><span class="ot">${gesc(s.name||'عضو')}<small>${AR(s.week.reduce((x,y)=>x+y,0))} صلاة من ${AR(35)}</small></span></div>`).join('')||'<div class="empty">—</div>'}
  <button class="more" data-g="leave" data-a="${g.id}">${G.confirmLeave===g.id?'اضغط مرة أخرى لتأكيد المغادرة':'مغادرة المجموعة'}</button>
  <p class="srcnote">يرى أعضاء المجموعة اسمك وصورتك وعدد صلواتك اليوم واستمرارك فقط. لا يرون أي بيانات أخرى.</p>`;
}

/* ---------- الاشتراكات ---------- */
function gUnsub(k){if(G.subs[k]){try{G.subs[k]()}catch(e){}G.subs[k]=null}}
function gOpen(id){
  G.cur=G.groups.find(x=>x.id===id);if(!G.cur)return;G.ui='group';G.status=[];G.nudges=[];G.confirmLeave=null;
  gUnsub('st');gUnsub('nd');
  G.subs.st=BK.listenStatus(id,s=>{if(s){G.status=s;if(G.ui==='group'&&cur==='groups')renderGroups()}});
  G.subs.nd=BK.listenNudges(id,gToday(),n=>{const had=G.nudges.length;G.nudges=n;if(n.length>had)toast('وصلك تذكير بالصلاة من '+n[n.length-1].fromName);if(G.ui==='group'&&cur==='groups')renderGroups()});
  BK.pushStatus(id,myStatus()).catch(()=>{});renderGroups();
}
/* إشعارات الدفع (تعمل داخل تطبيق أندرويد): نحفظ رمز هذا الهاتف ليصله التذكير حتى والتطبيق مغلق */
async function gToken(){
  const C=window.Capacitor,FM=C&&C.isNativePlatform&&C.isNativePlatform()&&C.Plugins&&C.Plugins.FirebaseMessaging;
  if(!FM||!BK||!BK.saveToken||!G.user)return;
  try{
    let p=await FM.checkPermissions();
    if(p.receive!=='granted')p=await FM.requestPermissions();
    if(p.receive!=='granted')return;
    try{await FM.createChannel({id:'nudge',name:'تذكيرات الأصدقاء',description:'تذكير من أعضاء مجموعتك بالصلاة',importance:5,visibility:1,vibration:true})}catch(e){}
    const r=await FM.getToken();if(r&&r.token)await BK.saveToken(r.token);
    if(!G.tokL){G.tokL=1;
      FM.addListener('tokenReceived',e=>{if(e&&e.token&&G.user)BK.saveToken(e.token).catch(()=>{})});
      FM.addListener('notificationReceived',()=>toast('وصلك تذكير بالصلاة'));
    }
  }catch(e){}
}
function gStart(){
  if(!BK)return;
  BK.onAuth(u=>{
    G.user=u;gUnsub('gr');gUnsub('st');gUnsub('nd');G.groups=[];G.cur=null;G.ui='list';
    if(u){gToken();G.subs.gr=BK.listenGroups(gs=>{if(!gs)return;G.groups=gs;if(G.cur){const n=gs.find(x=>x.id===G.cur.id);if(n)G.cur=n;else{G.cur=null;G.ui='list'}}gPush();if(cur==='groups')renderGroups()})}
    if(cur==='groups')renderGroups();
  });
}
const gErr=e=>({notfound:'لم يُعثر على مجموعة بهذا الرمز.','permission-denied':'ليست لديك صلاحية لهذه العملية.'}[(e&&(e.message==='notfound'?'notfound':e.code))]||'تعذّر تنفيذ العملية، تحقق من الاتصال وأعد المحاولة.');

document.addEventListener('click',async e=>{
  const t=e.target.closest('[data-g]');if(!t)return;const a=t.dataset.a;
  try{
    switch(t.dataset.g){
      case'signin':G.err='';try{await BK.signIn()}catch(x){G.err=(x&&x.code==='auth/popup-closed-by-user')?'':'تعذّر الدخول: '+gesc((x&&(x.message||x.code))||'خطأ غير معروف');renderGroups()}return;
      case'signout':await BK.signOut();return;
      case'open':return gOpen(a);
      case'back':G.ui='list';gUnsub('st');gUnsub('nd');G.cur=null;return renderGroups();
      case'create':{const n=($('#gName')||{}).value.trim();if(!n){toast('اكتب اسم المجموعة');return}G.busy=true;G.err='';const id=await BK.createGroup(n,G.user);G.busy=false;toast('تم إنشاء المجموعة');await new Promise(r=>setTimeout(r,500));const g=G.groups.find(x=>x.id===id);if(g)gOpen(id);else renderGroups();return}
      case'join':{const c=($('#gCode')||{}).value.trim();if(c.length<4){toast('اكتب رمز المجموعة');return}G.busy=true;G.err='';const id=await BK.joinGroup(c);G.busy=false;toast('تم الانضمام');await new Promise(r=>setTimeout(r,600));if(G.groups.find(x=>x.id===id))gOpen(id);else renderGroups();return}
      case'invite':return gWA('',`السلام عليكم، أدعوك للانضمام إلى مجموعة «${G.cur.name}» في تطبيق صلاتي لنتشجع على الصلاة معاً.\nالرابط: ${location.origin+location.pathname}\nرمز الانضمام: ${G.cur.code}`);
      case'wa':{const s=G.status.find(x=>x.uid===a)||{},c=gCount(s);return gWA(s.phone||'',`السلام عليكم ${s.name||''}، تذكير لطيف بالصلاة. أتممت اليوم ${AR(c)} من ${AR(5)} صلوات. تقبّل الله منك. (من تطبيق صلاتي)`)}
      case'name':return openSheet(`<h3>اسمك في المجموعات</h3><p style="color:var(--muted);font-size:13px;margin:0 0 10px">هذا الاسم يراه أعضاء مجموعاتك بدل اسم حساب Google، ويظهر في التذكير الذي يصلهم منك.</p><div class="stepper"><input class="gin" id="gNm" maxlength="24" value="${gesc(gMe())}" placeholder="اسمك"><button class="sbtn" data-g="namesave">حفظ</button></div>`);
      case'namesave':{const v=(($('#gNm')||{}).value||'').replace(/\s+/g,' ').trim().slice(0,24);if(!v){toast('اكتب اسماً');return}store.set('gname',v);closeSheet();gPush();toast('تم حفظ الاسم');return renderGroups()}
      case'phone':return openSheet(`<h3>رقم واتساب</h3><p style="color:var(--muted);font-size:13px;margin:0 0 10px">اختياري. إن كتبته يراه أعضاء مجموعاتك فقط، ليرسلوا لك تذكيراً على واتساب. اكتبه مع رمز الدولة، مثل 9647701234567.</p><div class="stepper"><input class="gin" id="gPhone" inputmode="tel" style="direction:ltr" value="${gesc(store.get('gphone',''))}" placeholder="9647XXXXXXXXX"><button class="sbtn" data-g="phonesave">حفظ</button></div>`);
      case'phonesave':{store.set('gphone',(($('#gPhone')||{}).value||'').replace(/\D/g,''));closeSheet();gPush();toast('تم الحفظ');return}
      case'copycode':return copy(a);
      case'nudge':await BK.nudge(G.cur.id,a,gToday(),gMe());G.sent[G.cur.id+a]=1;if(BK.push)BK.push(G.cur.id,a,gMe()).catch(()=>{});toast('أُرسل التذكير');return renderGroups();
      case'leave':if(G.confirmLeave!==a){G.confirmLeave=a;renderGroups();setTimeout(()=>{G.confirmLeave=null},4000);return}
        G.confirmLeave=null;await BK.leave(a);G.cur=null;G.ui='list';gUnsub('st');gUnsub('nd');toast('غادرت المجموعة');return renderGroups();
    }
  }catch(x){G.busy=false;G.err=gErr(x);renderGroups()}
});
function gWA(phone,text){
  let n=String(phone||'').replace(/\D/g,'');if(n.startsWith('00'))n=n.slice(2);else if(n.startsWith('0'))n='964'+n.slice(1);
  const a=document.createElement('a');a.href='https://wa.me/'+n+'?text='+encodeURIComponent(text);a.target='_blank';a.rel='noopener';document.body.appendChild(a);a.click();a.remove();
  if(!n)toast('اختر الشخص أو المجموعة في واتساب ثم اضغط إرسال');
}
gStart();
