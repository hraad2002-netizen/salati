/* ميزات التطبيق الأصلي: تنبيهات الصلاة وزر الرجوع (تعمل داخل تطبيق أندرويد فقط) */
(()=>{
  const C=window.Capacitor;
  if(!C||!C.isNativePlatform||!C.isNativePlatform())return;
  const LN=C.Plugins&&C.Plugins.LocalNotifications,AP=C.Plugins&&C.Plugins.App;
  if(store.get('bells',null)===null)store.set('bells',{fajr:1,dhuhr:1,asr:1,maghrib:1,isha:1});
  /* ---------- نصوص التشجيع (آيات، ومن نهج البلاغة بنصّه في الكتاب) ---------- */
  const MOTIV=[
    '«والله الله في الصلاة فإنها عمود دينكم» الإمام علي (ع)',
    '«الصلاة قربان كل تقي» الإمام علي (ع)',
    '«واعلم أن كل شيء من عملك تبع لصلاتك» الإمام علي (ع)',
    '«تعاهدوا أمر الصلاة وحافظوا عليها» الإمام علي (ع)',
    '«إن الصلاة كانت على المؤمنين كتاباً موقوتاً»',
    '«حافظوا على الصلوات والصلاة الوسطى»',
    '«وأقم الصلاة إن الصلاة تنهى عن الفحشاء والمنكر»',
    '«واستعينوا بالصبر والصلاة»'
  ];
  const FAJR_M='«وقرآن الفجر إن قرآن الفجر كان مشهوداً»';
  const NUDGE=['قم الآن وصلِّ، فأول الوقت أفضل','دقائق تصلّيها الآن تريح قلبك طوال يومك','لا تؤجّلها، ضع ما بيدك وصلِّ','ركعات قليلة بينك وبين الله، قم إليها'];
  const GR=()=>P3()
    ?[['fajr',['fajr'],'الفجر'],['dhuhr',['dhuhr','asr'],'الظهر والعصر'],['maghrib',['maghrib','isha'],'المغرب والعشاء']]
    :PR.map(([k,n])=>[k,[k],n]);
  /* ---------- تشخيص التنبيهات ---------- */
  window.notifDiag=async function(adhan){
    const r=[];
    try{
      const p=await LN.checkPermissions();r.push('إذن الإشعارات: '+(p.display==='granted'?'مفعّل ✓':'غير مفعّل ✗ ('+p.display+')'));
      if(p.display!=='granted'){const q=await LN.requestPermissions();r.push('بعد الطلب: '+q.display)}
    }catch(e){r.push('تعذّر فحص الإذن: '+e)}
    try{const e=await LN.checkExactNotificationSetting();r.push('التنبيه الدقيق (المنبهات والتذكيرات): '+(e.exact_alarm==='granted'?'مفعّل ✓':'غير مفعّل ✗ ('+e.exact_alarm+')'))}catch(e){r.push('التنبيه الدقيق: غير مطلوب على هذا الإصدار')}
    try{const ch=await LN.listChannels();r.push('القنوات: '+ch.channels.map(c=>c.id+(c.importance<3?'(صامتة!)':'')).join('، '))}catch(e){r.push('القنوات: '+e)}
    try{
      await LN.createChannel({id:'adhan',name:'الأذان',description:'أذان عند دخول وقت الصلاة',importance:5,visibility:1,vibration:true,sound:'adhan.mp3'});
      await LN.schedule({notifications:[{id:999001,title:adhan?'اختبار الأذان':'اختبار التنبيه',body:'إن رأيت هذا الإشعار فالتنبيهات تعمل',schedule:{at:new Date(Date.now()+10000),allowWhileIdle:true},channelId:adhan?'adhan':'prayer'}]});
      r.push('جدولت إشعار اختبار بعد 10 ثوانٍ. أغلق الشاشة وانتظر.');
    }catch(e){r.push('فشل الجدولة: '+e)}
    try{const pe=await LN.getPending();r.push('عدد التنبيهات المجدولة: '+pe.notifications.length)}catch(e){}
    return r.join('\n');
  };
  let busy=false,again=false;
  async function schedule(){
    if(!LN)return;if(busy){again=true;return}busy=true;
    try{
      let p=await LN.checkPermissions();
      if(p.display!=='granted'){p=await LN.requestPermissions();if(p.display!=='granted'){busy=false;return}}
      try{await LN.createChannel({id:'prayer',name:'أوقات الصلاة',description:'تنبيه عند دخول وقت الصلاة',importance:5,visibility:1,vibration:true})}catch(e){}
      try{await LN.createChannel({id:'adhan',name:'الأذان',description:'أذان عند دخول وقت الصلاة',importance:5,visibility:1,vibration:true,sound:'adhan.mp3'})}catch(e){}
      try{await LN.createChannel({id:'qada',name:'تذكير الصلاة والقضاء',description:'تذكير بالصلاة التي لم تُؤدَّ وبالقضاء',importance:4,visibility:1,vibration:true})}catch(e){}
      const pend=await LN.getPending();
      if(pend.notifications.length)await LN.cancel({notifications:pend.notifications.map(n=>({id:n.id}))});
      const [y,m,d]=ymdNow(),c=city(),M=meth(),b=store.get('bells',{}),P=prayedAll(),tf=store.get('trackfrom',null),now=Date.now(),list=[],G=GR();
      const add=(id,at,title,body,ch)=>{if(at>now+5000)list.push({id,title,body,schedule:{at:new Date(at),allowWhileIdle:true},channelId:ch||'prayer'})};
      for(let i=-1;i<7;i++){
        const T=compute(y,m,d+i,c,M),Tn=compute(y,m,d+i+1,c,M),dk=dayKey(i),done=P[dk]||[],dn=Math.floor(Date.UTC(y,m,d+i)/864e5)%20000;
        const mid=(T.sunset+Tn.fajr)/2;
        const END=P3()?{fajr:T.sunrise,dhuhr:T.sunset,maghrib:mid}:{fajr:T.sunrise,dhuhr:T.asr,asr:T.sunset,maghrib:T.isha,isha:mid};
        G.forEach(([k,ms,name],gi)=>{
          if(!b[k])return;
          const id=dn*100+gi*10,full=ms.every(x=>done.includes(x)),at=T[k],end=END[k];
          if(i>=0){
            const q=k==='fajr'&&dn%2?FAJR_M:MOTIV[(dn+gi)%MOTIV.length];
            add(id+1,at,'حان وقت صلاة '+name,q,store.get('adhan',false)?'adhan':'prayer');
            if(!full){
              if(end-at>60*6e4)add(id+2,at+25*6e4,'هل صلّيت '+name+'؟',NUDGE[(dn+gi)%NUDGE.length],'qada');
              if(end-20*6e4>at+40*6e4)add(id+3,end-20*6e4,'اقترب انتهاء وقت '+name,'بقي نحو عشرين دقيقة، صلِّها الآن قبل أن تفوتك','qada');
            }
          }
          if(!full&&(!tf||dk>=tf))add(id+4,Date.UTC(y,m,d+i+1)+(9-TZ)*36e5+gi*18e4,'عليك قضاء صلاة '+name,'فاتتك صلاة '+name+' من '+(i===-1?'أمس':'يوم سابق')+'، أدِّها قضاءً الآن ثم حدّدها في التطبيق','qada');
        });
      }
      if(list.length)await LN.schedule({notifications:list});
    }catch(e){}
    busy=false;if(again){again=false;schedule()}
  }
  let st;const soon=()=>{clearTimeout(st);st=setTimeout(schedule,1200)};
  const _s=store.set;store.set=function(k,v){_s.call(store,k,v);if(['bells','city','method','p3','prayed','trackfrom','adj','adhan'].includes(k))soon()};
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)soon()});
  if(AP){
    AP.addListener('resume',soon);
    AP.addListener('backButton',()=>{
      if(!$('#sheetWrap').hidden){closeSheet();return}
      if(!$('#reader').hidden){$('#reader').hidden=true;return}
      if(!$('#nreader').hidden){$('#nreader').hidden=true;return}
      if(!OVL().hidden){mxBack();return}
      if(cur!=='home'){go('home');return}
      AP.exitApp();
    });
  }
  soon();
})();
