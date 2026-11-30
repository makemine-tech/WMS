/* 📋 입출고관리 동기화 — 입출고관리(wms_inout.html)를 거치지 않은 입출고(창고 유닛 즉시입고·즉시출고·출고대기 확정, 음성명령)도
   입출고 일지(txLogs)에 쓰일 때 입출고관리 기록(inoutRecs)에 같이 쌓는다.
   → 유닛 「입출고 현황」(투데이·어제·그제, txLogs 합) 과 입출고관리 기록의 파렛트 수가 같아야 한다.

   기록 모양: inoutRecs/{창고}/u_{첫 txKey} = {type, date, product, exp, lot, pallets, per, qty, note(어디서 했는지),
     status:'reg', src:'unit'|'voice', auto:true, txKeys:[이 기록이 대신하는 txLogs 키], txKey, inIds[](입고면 입고대기 파렛트 id)}
   한 번에 여러 팔을 처리하면 상품·유통기한·로트가 같은 것끼리 한 줄로 묶는다.
   입출고관리에서 이 기록을 고치면 txLogs 도 같이 고쳐지고, 지우면 txLogs 도 같이 지워진다(재고는 그대로).

   출고대기(voiceOut, 입출고관리·음성명령 예정 출고)에 걸린 상품을 유닛에서 내보내면 새 기록을 만들지 않고
   그 출고대기의 남은 팔을 줄인다(이미 예정 출고 기록이 있으므로 두 번 세지 않게) — matchVoiceOut 참고. */
(function(){
  function pad(n){return (n<10?'0':'')+n;}
  function today(){var d=new Date();return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());}
  function n0(v){var n=+v;return isFinite(n)?n:0;}

  /* items: [{txKey, entry(txLogs 에 쓴 값), inIds?}] · how: 비고 (예: '유닛에서 즉시출고') · src: 'unit'|'voice' */
  function mirror(db,wid,items,how,src,by){
    if(!db||!wid||!items||!items.length)return Promise.resolve();
    var groups={}, order=[];
    items.forEach(function(it){
      var e=it.entry||{};if(!it.txKey||!e.type)return;
      var k=[e.type,e.date||'',String(e.name||'').trim(),e.exp||'',e.lot||''].join('|');
      if(!groups[k]){groups[k]={e:e,keys:[],pallets:0,qty:0,ids:[],perSet:{}};order.push(k);}
      var g=groups[k], p=n0(e.pallets)||1;
      g.keys.push(it.txKey);g.pallets+=p;g.qty+=n0(e.qty);
      if(p)g.perSet[Math.round(n0(e.qty)/p)]=1;
      (it.inIds||[]).forEach(function(id){g.ids.push(id);});
    });
    var now=Date.now(), u={};
    order.forEach(function(k,i){
      var g=groups[k], e=g.e, pers=Object.keys(g.perSet), per=pers.length===1?n0(pers[0]):0;
      var id='u_'+g.keys[0];
      var r={bid:id,type:e.type==='out'?'out':'in',date:e.date||today(),vehicle:'',product:String(e.name||'').trim(),exp:String(e.exp||''),
        pallets:String(g.pallets),per:per?String(per):'',qty:g.qty?String(g.qty):'',qtyManual:!per||per*g.pallets!==g.qty,
        ptype:'',slipReq:false,note:how||'',status:'reg',src:src||'unit',auto:true,
        createdAt:now,seq:now+i,by:by||'',regAt:now,regBy:by||'',txKey:g.keys[0],txKeys:g.keys};
      if(e.lot)r.lot=String(e.lot);
      if(g.ids.length)r.inIds=g.ids;
      u[id]=r;
    });
    if(!Object.keys(u).length)return Promise.resolve();
    return db.ref('inoutRecs/'+wid).update(u).catch(function(err){console.warn('inoutRecs 동기화',err);});
  }

  /* 출고대기(voiceOut) 중 이 출고에 맞는 것 — 같은 상품, 유통기한이 같거나 출고대기에 유통기한이 없고, 남은 팔이 있는 것(먼저 만든 것부터) */
  function matchVoiceOut(vo,name,exp){
    vo=vo||{};name=String(name||'').trim();exp=String(exp||'');
    var c=Object.keys(vo).filter(function(k){var o=vo[k];return o&&String(o.product||'').trim()===name&&n0(o.left)>0&&(!o.exp||String(o.exp)===exp);});
    c.sort(function(a,b){var ea=String(vo[a].exp||'')===exp?0:1, eb=String(vo[b].exp||'')===exp?0:1;return ea-eb||(n0(vo[a].createdAt)-n0(vo[b].createdAt));});
    return c[0]||null;
  }

  window.WMSInoutSync={mirror:mirror,matchVoiceOut:matchVoiceOut};
})();
