/* ميزات التطبيق الأصلي: تنبيهات الصلاة وزر الرجوع (تعمل داخل تطبيق أندرويد فقط) */
(()=>{
  const C=window.Capacitor;
  if(!C||!C.isNativePlatform||!C.isNativePlatform())return;
  const LN=C.Plugins&&C.Plugins.LocalNotifications,AP=C.Plugins&&C.Plugins.App;
  if(store.get('bells',null)===null)store.set('bells',{fajr:1,dhuhr:1,asr:1,maghrib:1,isha:1});
  const GROUP={dhuhr:'الظهر والعصر',maghrib:'المغرب والعشاء'};
  function wanted(k,b){
    if(P3()){if(!['fajr','dhuhr','maghrib'].includes(k))return false}
    return !!b[k];
  }
  let busy=false,again=false;
  async function schedule(){
    if(!LN)return;if(busy){again=true;return}busy=true;
    try{
      let p=await LN.checkPermissions();
      if(p.display!=='granted'){p=await LN.requestPermissions();if(p.display!=='granted'){busy=false;return}}
      try{await LN.createChannel({id:'prayer',name:'أوقات الصلاة',description:'تنبيه عند دخول وقت الصلاة',importance:5,visibility:1,vibration:true})}catch(e){}
      const pend=await LN.getPending();
      if(pend.notifications.length)await LN.cancel({notifications:pend.notifications.map(n=>({id:n.id}))});
      const [y,m,d]=ymdNow(),c=city(),M=meth(),b=store.get('bells',{}),now=Date.now(),list=[];
      for(let i=0;i<7;i++){
        const T=compute(y,m,d+i,c,M);
        PR.forEach(([k,n],j)=>{
          if(!wanted(k,b))return;const at=T[k];if(!(at>now))return;
          list.push({id:i*10+j+1,title:'حان وقت الصلاة',body:'حان الآن وقت صلاة '+(P3()&&GROUP[k]?GROUP[k]:n),schedule:{at:new Date(at),allowWhileIdle:true},channelId:'prayer'});
        });
      }
      if(list.length)await LN.schedule({notifications:list});
    }catch(e){}
    busy=false;if(again){again=false;schedule()}
  }
  let st;const soon=()=>{clearTimeout(st);st=setTimeout(schedule,1200)};
  const _s=store.set;store.set=function(k,v){_s.call(store,k,v);if(['bells','city','method','p3'].includes(k))soon()};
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
