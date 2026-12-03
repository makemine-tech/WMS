/* ============================================================
   보관료 계산 — 입출고관리(wms_inout.html 「💰 보관료 엑셀」)와 정산관리(다슈코리아 보관비 시트)가 같이 쓴다 · 2026-12-03 대표님
     다슈 보관비 양식: 보관일·입고파렛·출고파렛·보관파렛·금액·입출고비·비고 + 아래 합계표(보관비·입출고비·공급가액·부가세·합계)
     보관파렛 = 전날 + 입고 − 출고 (수식) · 금액 = 보관파렛 × 1일 단가 · 입출고비 = (입고+출고) × 파렛트당
     전달마감수량 = 그 달 1일 전까지 기록된 입고 − 출고 파렛트 (엑셀에서 D2를 고치면 아래가 다 따라 바뀜)
     아직 [등록] 안 한 예정 줄도 넣되 비고에 「예정·미등록」 표시 + 맨 아래 특이사항
   합계표 위치는 고정: E34·F34 = 달 합계, B37 보관비 · C37 입출고비 · D37 공급가액 · E37 부가세 · F37 합계
============================================================ */
(function(){
  'use strict';
  var FEE_DAY = 500, FEE_IO = 3000;
  function pad(n){ return (n < 10 ? '0' : '') + n; }
  function num(v){ var n = +String(v == null ? '' : v).replace(/[^\d.]/g, ''); return isFinite(n) ? n : 0; }

  /* recs = inoutRecs 줄 배열 {type in|out, date, pallets, qty, product, ptype, status, createdAt, seq} · Y·M = 계산할 달 */
  function calc(recs, Y, M){
    var days = new Date(Y, M, 0).getDate(), mFrom = Y + '-' + pad(M) + '-01', mTo = Y + '-' + pad(M) + '-' + pad(days);
    var open = 0, byDay = {}, planN = 0, inP = 0, outP = 0;
    (recs || []).forEach(function(r){
      if (!r || !r.date || !(num(r.pallets) > 0)) return;
      var p = num(r.pallets), d = r.date;
      if (d < mFrom){ open += (r.type === 'out' ? -p : p); return; }
      if (d > mTo) return;
      var x = byDay[d] = byDay[d] || { i: 0, o: 0, notes: [] };
      if (r.type === 'out'){ x.o += p; outP += p; } else { x.i += p; inP += p; }
      if (r.status !== 'reg') planN++;
      x.notes.push({ t: r.type === 'out' ? 1 : 0, c: r.createdAt || 0, s: r.seq || 0,
        txt: (r.type === 'out' ? '출고' : '입고') + ' ' + (r.product || '(상품명 없음)') + ' ' + p + '파렛' + (num(r.qty) ? ' ' + num(r.qty).toLocaleString() + '개' : '') + (r.ptype ? ' ' + r.ptype : '') + (r.status !== 'reg' ? ' (예정·미등록)' : '') });
    });
    var totE = 0, totF = 0, stor = open;
    for (var j = 0; j < days; j++){ var x2 = byDay[Y + '-' + pad(M) + '-' + pad(j + 1)] || { i: 0, o: 0 }; stor += x2.i - x2.o; totE += stor * FEE_DAY; totF += (x2.i + x2.o) * FEE_IO; }
    var sup = totE + totF, vat = Math.round(sup * 10 / 100);
    return { Y: Y, M: M, days: days, open: open, close: stor, byDay: byDay, planN: planN, inP: inP, outP: outP, totE: totE, totF: totF, sup: sup, vat: vat, total: sup + vat };
  }

  /* 빈 ExcelJS 시트(ws)에 양식대로 채움 · label = 창고 이름(맨 아래 안내 줄) */
  function fillSheet(ws, c, label){
    var Y = c.Y, M = c.M, days = c.days, byDay = c.byDay;
    ws.pageSetup = { paperSize: 9, orientation: 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0 };
    ws.columns = [{ width: 11 }, { width: 12.4 }, { width: 10.9 }, { width: 12.4 }, { width: 13 }, { width: 14.4 }, { width: 60 }];
    var thin = { style: 'thin', color: { argb: 'FF000000' } }, BD = { top: thin, left: thin, bottom: thin, right: thin };
    var AR = { name: 'Arial', size: 10 }, YEL = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFFF00' } }, BLU = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDDEBF7' } };
    var WON = '_-"₩"* #,##0_-;\\-"₩"* #,##0_-;_-"₩"* "-"_-;_-@_-';
    function put(addr, v, o){ var cl = ws.getCell(addr); cl.value = v; cl.border = BD; cl.font = (o && o.font) || AR; cl.alignment = (o && o.al) || { horizontal: 'center', vertical: 'middle' }; if (o && o.fill) cl.fill = o.fill; if (o && o.fmt) cl.numFmt = o.fmt; return cl; }
    ['', '입고파렛', '출고파렛', '보관파렛', '금액', '입출고비', '비고'].forEach(function(h, i){ put(String.fromCharCode(65 + i) + '1', h || null, { fill: YEL, font: i >= 4 ? { name: '돋움', size: 10 } : AR }); });
    put('A2', '전달마감수량', { fill: YEL }); put('B2', null); put('C2', null); put('D2', c.open); put('E2', null); put('F2', null); put('G2', null);
    var stor = c.open;
    for (var i = 0; i < 31; i++){
      var r = 3 + i;
      if (i >= days){ ['A', 'B', 'C', 'D', 'E', 'F', 'G'].forEach(function(cc){ put(cc + r, null); }); continue; }
      var d = Y + '-' + pad(M) + '-' + pad(i + 1), x = byDay[d] || { i: 0, o: 0, notes: [] };
      stor += x.i - x.o;
      put('A' + r, new Date(Date.UTC(Y, M - 1, i + 1)), { fmt: 'yyyy-mm-dd' });
      put('B' + r, x.i || null); put('C' + r, x.o || null);
      put('D' + r, { formula: 'D' + (r - 1) + '+B' + r + '-C' + r, result: stor });
      put('E' + r, { formula: 'D' + r + '*' + FEE_DAY, result: stor * FEE_DAY }, { fmt: WON });
      put('F' + r, { formula: '(B' + r + '+C' + r + ')*' + FEE_IO, result: (x.i + x.o) * FEE_IO }, { fmt: WON });
      var nt = x.notes.slice().sort(function(a, b){ return a.t - b.t || a.c - b.c || a.s - b.s; }).map(function(n){ return n.txt; });
      put('G' + r, nt.length ? nt.join('\n') : null, { al: { horizontal: 'left', vertical: 'middle', wrapText: true } });
      if (nt.length > 1) ws.getRow(r).height = Math.min(15 * nt.length, 160);
    }
    put('E34', { formula: 'SUM(E3:E33)', result: c.totE }, { fmt: WON }); put('F34', { formula: 'SUM(F3:F33)', result: c.totF }, { fmt: WON });
    var BOLD = { name: '맑은 고딕', size: 11, bold: true }, MG = { name: '맑은 고딕', size: 11 };
    ['보관비', '입출고비', '공급가액', '부가세', '합계'].forEach(function(h, i){ put(String.fromCharCode(66 + i) + '36', h, { fill: BLU, font: MG }); });
    put('A37', '금액', { font: MG });
    put('B37', { formula: 'E34', result: c.totE }, { fmt: WON, font: MG, al: { vertical: 'middle' } });
    put('C37', { formula: 'F34', result: c.totF }, { fmt: WON, font: MG, al: { vertical: 'middle' } });
    put('D37', { formula: 'SUM(B37:C37)', result: c.sup }, { fmt: WON, font: MG, al: { vertical: 'middle' } });
    put('E37', { formula: 'D37*10/100', result: c.vat }, { fmt: WON, font: MG, al: { vertical: 'middle' } });
    put('F37', { formula: 'SUM(D37:E37)', result: c.total }, { fmt: WON, font: BOLD, al: { vertical: 'middle' } });
    var info = ['※ ' + (label || '전체 창고') + ' · ' + Y + '년 ' + M + '월 · 보관료 파렛트당 1일 ' + FEE_DAY + '원 · 입출고비 파렛트당 ' + FEE_IO.toLocaleString() + '원',
      '※ 전달마감수량 = ' + M + '월 1일 전까지 입출고관리에 기록된 입고 − 출고 파렛트 (' + c.open + ') — 실제와 다르면 D2만 고치면 아래가 다 바뀜'];
    if (c.planN) info.push('⚠ 특이사항: 아직 [등록] 안 한 예정 줄 ' + c.planN + '개가 들어가 있어요 (비고에 「예정·미등록」 표시)');
    if (c.open < 0) info.push('⚠ 특이사항: 전달마감수량이 마이너스예요 — 이전 입고 기록이 빠졌는지 확인하세요');
    info.forEach(function(t, k){ var cl = ws.getCell('A' + (39 + k)); cl.value = t; cl.font = { name: '맑은 고딕', size: 9, color: { argb: /⚠/.test(t) ? 'FFC00000' : 'FF666666' }, bold: /⚠/.test(t) }; });
    ws.views = [{ state: 'frozen', ySplit: 1 }];
    return ws;
  }

  /* 이름으로 창고 찾기 (정산관리 = 최고관리자: groups 전체를 읽을 수 있음) — 띄어쓰기·밑줄 무시 · {id, name} 또는 null */
  function nameKey(s){ return String(s == null ? '' : s).replace(/[\s_\-·.]/g, ''); }
  function findWarehouse(db, name){
    var want = nameKey(name);
    return db.ref('groups').get().then(function(s){
      var g = s.val() || {}, ids = {};
      Object.keys(g).forEach(function(gid){ Object.keys(g[gid] || {}).forEach(function(w){ if (w !== '_init') ids[w] = 1; }); });
      return Promise.all(Object.keys(ids).map(function(w){ return db.ref('warehouses/' + w + '/name').get().then(function(n){ return n.exists() ? { id: w, name: String(n.val() || w) } : null; }).catch(function(){ return null; }); }));
    }).then(function(list){
      list = list.filter(Boolean);
      return list.filter(function(w){ return nameKey(w.name) === want; })[0] || list.filter(function(w){ return nameKey(w.name).indexOf(want) >= 0; })[0] || null;
    });
  }
  function loadRecs(db, wid){
    return db.ref('inoutRecs/' + wid).get().then(function(s){ var v = s.val() || {}; return Object.keys(v).filter(function(k){ return v[k]; }).map(function(k){ return v[k]; }); });
  }

  window.STORAGE_FEE = { FEE_DAY: FEE_DAY, FEE_IO: FEE_IO, calc: calc, fillSheet: fillSheet, findWarehouse: findWarehouse, loadRecs: loadRecs };
})();
