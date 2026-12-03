/* ============================================================
   정산관리 — 단순 업체들 (settle_engines.js 와 같은 형식) · 2026-10-03 대표님 설명
     엠에스컴퍼니   사입업체 — 발주가 있을 때만. 이벗 판매처 「제주맥주_박스앤캔」 중 수령자·주문자가 엠에스컴퍼니인 주문
                    제주누보 캔 × 1,500 + 택배 송장 × 2,727.3 (VAT 별도 = 3,000 VAT 포함) — 5~8월 정산서와 같은 단가
     다슈코리아     이벗 사용료 300,000 (VAT 별도) + 보관비 = 입출고관리 「4355_B동_다슈」 기록 (2026-12-03, storage_fee.js) — 작업 줄은 비움
   모든 업체 공통 화물 흔적 찾기는 settle_build.js traceCargo
============================================================ */
(function(){
  'use strict';
  var E = window.SETTLE_ENGINES = window.SETTLE_ENGINES || {};
  var R = function(t){ return { d: '2026-10-03', t: t }; };
  function nsp(v){ return String(v == null ? '' : (v.richText ? v.richText.map(function(t){ return t.text; }).join('') : v)).replace(/\s+/g, ''); }

  /* 이벗 주문목록들에서 조건에 맞는 줄 (같은 줄 중복 제거) */
  function ebut(ctx, keep){
    var box = ctx.BOX || {}, ids = Object.keys(box).filter(function(id){ return box[id].type === 'ebut_orders'; });
    if (!ids.length) return Promise.resolve(null);
    var out = [], seen = {};
    return ids.reduce(function(p, id){ return p.then(function(){ ctx.msg && ctx.msg(box[id].name + ' 읽는 중…'); return ctx.readBox(box[id]).then(function(xwb){
      var a = XLSX.utils.sheet_to_json(xwb.Sheets[xwb.SheetNames[0]], { header: 1, defval: '' }); if (!a.length) return;
      var H = a[0].map(nsp), col = function(n){ return H.indexOf(n); };
      var c = { s: col('판매처'), to: col('수령자'), by: col('주문자'), n: col('송장번호'), m: col('매칭수량'), q: col('수량'), p: col('상품명'), d: col('등록일') };
      a.slice(1).forEach(function(r){ var o = { seller: String(r[c.s]).trim(), to: String(r[c.to] || ''), by: String(r[c.by] || ''), inv: String(r[c.n] || '').trim(), m: +r[c.m] || 0, q: +r[c.q] || 0, p: String(r[c.p] || ''), d: String(r[c.d] || '').slice(0, 10) };
        if (!keep(o)) return; var k = window.orderKey(H, r); if (seen[k]) return; seen[k] = 1; out.push(o); });
    }); }); }, Promise.resolve()).then(function(){ return out; });
  }
  var cansOf = function(o){ if (o.m > 0) return o.m; if (/---\s*\d+\s*개\s*\$/.test(o.p)) return o.q; var x = o.p.match(/(\d+)\s*(캔|개)/); return x ? +x[1] * (o.q || 1) : o.q; };

  E['엠에스컴퍼니_계산서미발행'] = { needs: ['ebut_orders'],
    items: { 16: 'auto', 17: 'auto' }, sheets: {}, verified: { 16: true, 17: true }, opt: {},
    ruleList: [R('사입업체 — 발주가 있을 때만 청구: 이벗 판매처 「제주맥주_박스앤캔」 중 수령자·주문자가 엠에스컴퍼니인 주문 (8월 10건 240캔 = 정산서와 일치)'),
      R('제주누보 355ml = 캔 수 × 1,500 · 택배비 = 송장 수 × 2,727.3 (둘 다 VAT 별도, 택배는 3,000 VAT 포함)'), R('발주가 없는 달은 0원 — 특이사항으로 알림')],
    afterBuild: function(wb, ctx){
      var st = ctx.st, log = ctx.log, won = ctx.won;
      return ebut(ctx, function(o){ return /박스앤캔/.test(o.seller) && /엠에스/.test(o.to + o.by); }).then(function(L){
        if (!L){ log.push(['확인 필요', '파일함에 이벗 전체주문목록이 없어 엠에스컴퍼니 발주를 찾지 못했습니다']); return; }
        var cans = L.reduce(function(s, o){ return s + cansOf(o); }, 0), inv = {}; L.forEach(function(o){ if (o.inv) inv[o.inv] = 1; });
        var n = Object.keys(inv).length;
        st.getCell('M16').value = cans; st.getCell('M17').value = n;
        /* 날짜 칸(V6 년 · Y6 월 · AB6 일) = 발주 날짜(여럿이면 마지막), 발주가 없으면 정산월 말일 — 8월은 발주일 8/6 */
        var YM = ctx.YM, last = L.map(function(o){ return o.d; }).filter(Boolean).sort().pop() || (YM + '-' + String(new Date(Date.UTC(+YM.slice(0, 4), +YM.slice(5, 7), 0)).getUTCDate()).padStart(2, '0'));
        if (nsp(st.getCell('X6').value) === '년'){ st.getCell('V6').value = +last.slice(0, 4); st.getCell('Y6').value = +last.slice(5, 7); st.getCell('AB6').value = +last.slice(8, 10); }
        if (!L.length) log.push(['특이사항', '이번 달 엠에스컴퍼니 발주가 없습니다 — 0원 (보내지 않아도 되는지 확인)']);
        log.push(['자동 적용', '엠에스컴퍼니 발주 ' + L.length + '줄 · 송장 ' + n + '건 · ' + cans + '캔 → 제주누보 ' + won(cans * 1500) + ' + 택배 ' + won(n * 2727.3) + ' = 공급가 ' + won(cans * 1500 + n * 2727.3) + ' · 포함가 ' + won((cans * 1500 + n * 2727.3) * 1.1)]);
      });
    }
  };

  /* 다슈코리아 보관비 — 2026-12-03 대표님: 입출고관리 「4355_B동_다슈」 창고 기록으로, 입출고관리 「💰 보관료 엑셀」과 같은 양식 (storage_fee.js)
     보관비 시트를 통째로 새로 짜고, 거래명세표 「보관비」 줄 = 수량 1 × 단가 보관비!D37(공급가액, VAT 별도 — 세액 칸이 10%를 따로 붙임) */
  var DASHU_WH = '4355_B동_다슈';
  E['다슈코리아'] = { needs: ['ebut_orders'],
    items: { 10: 'auto', 12: 'auto', 13: 'auto', 14: 'auto', 17: 'fixed' }, sheets: { '작업포장비': 'skip', '보관비': 'skip' }, ownSheets: /^보관비$/, verified: { 17: true }, opt: {},
    ruleList: [R('이벗 사용료 300,000 (VAT 별도)만 매달 청구'),
      { d: '2026-12-03', t: '보관비 = 입출고관리 「' + DASHU_WH + '」 기록 · 보관료 엑셀 양식 그대로 (파렛트당 1일 500원 · 입출고 파렛트당 3,000원, 전달마감수량 = 그 달 1일 전 입고 − 출고) · 거래명세표 보관비 단가 = 보관비!D37 공급가액(VAT 별도)' },
      R('다슈벤딩번들·묶음수축필름·해외배송 작업은 비워 둠 (있으면 직접 입력)')],
    afterBuild: function(wb, ctx){
      var st = ctx.st, log = ctx.log, won = ctx.won, SF = window.STORAGE_FEE;
      [12, 13, 14].forEach(function(r){ st.getCell('G' + r).value = null; });
      log.push(['자동 적용', '이벗 사용료 300,000 (VAT 별도) → 포함가 330,000 · 작업 줄은 비움']);
      /* 거래명세표 「보관비」 줄 (지난달 표본에서 줄이 옮겨져도 이름으로 찾음, 못 찾으면 10행) */
      var row = 0; for (var r = 8; r <= 30 && !row; r++) if (nsp(st.getCell('B' + r).value) === '보관비') row = r;
      if (!row){ row = 10; log.push(['확인 필요', '거래명세표에서 「보관비」 줄을 못 찾아 10행에 넣음']); }
      if (!SF){ log.push(['확인 필요', 'storage_fee.js 가 안 불러와져 보관비는 지난달 그대로']); return; }
      var db = firebase.database(), Y = +ctx.YM.slice(0, 4), M = +ctx.YM.slice(5, 7);
      ctx.msg && ctx.msg('입출고관리 「' + DASHU_WH + '」 기록 읽는 중…');
      return SF.findWarehouse(db, DASHU_WH).then(function(w){
        if (!w){ log.push(['확인 필요', '입출고관리에서 「' + DASHU_WH + '」 창고를 못 찾아 보관비는 지난달 그대로']); return; }
        return SF.loadRecs(db, w.id).then(function(recs){
          var c = SF.calc(recs, Y, M);
          var old = wb.getWorksheet('보관비'), ord = old ? old.orderNo : undefined;
          if (old) wb.removeWorksheet(old.id);
          var ws = wb.addWorksheet('보관비'); if (ord != null) ws.orderNo = ord;
          SF.fillSheet(ws, c, w.name);
          st.getCell('G' + row).value = 1;
          st.getCell('H' + row).value = { formula: '보관비!D37', result: c.sup };
          if (!(st.getCell('K' + row).formula)) st.getCell('K' + row).value = { formula: 'H' + row + '*G' + row, result: c.sup };
          if (!(st.getCell('O' + row).formula)) st.getCell('O' + row).value = { formula: 'K' + row + '*0.1', result: c.vat };
          log.push(['자동 적용', '보관비 ← 입출고관리 「' + w.name + '」 ' + M + '월: 전달마감 ' + c.open + '팔 + 입고 ' + c.inP + ' − 출고 ' + c.outP + ' = 마감 ' + c.close + '팔 · 보관비 ' + won(c.totE) + ' + 입출고비 ' + won(c.totF) + ' = 공급가 ' + won(c.sup) + ' (거래명세표 ' + row + '행 단가 = 보관비!D37)']);
          if (!c.inP && !c.outP) log.push(['특이사항', M + '월 「' + w.name + '」 입출고 기록이 없습니다 — 보관파렛 ' + c.open + '팔 그대로 보관비만']);
          if (c.planN) log.push(['특이사항', '아직 [등록] 안 한 예정 줄 ' + c.planN + '개가 보관비에 들어가 있어요 (비고 「예정·미등록」) — 입출고관리에서 등록·확인']);
          if (c.open < 0) log.push(['특이사항', '보관비 전달마감수량이 마이너스(' + c.open + '팔) — 이전 입고 기록이 빠졌는지 확인, 보관비 시트 D2만 고치면 됨']);
          if (c.close < 0) log.push(['특이사항', '보관비 마감이 음수 ' + c.close + '팔 — 입출고 기록 확인']);
        });
      }).catch(function(e){ log.push(['확인 필요', '입출고관리 「' + DASHU_WH + '」 기록을 못 읽어 보관비는 지난달 그대로: ' + ((e && e.message) || e)]); });
    }
  };
})();
