/* ════════════════════════════════════════════════════════════════
   검토 엔진 — 20개 검토 항목 · 갑지 총괄 · 증감(전후) 대비
   ════════════════════════════════════════════════════════════════ */

const RULES = [
  {id:"R01", name:"수량 × 단가 검산",        desc:"행별 금액이 수량×단가와 일치하는지"},
  {id:"R02", name:"비목별 합계 검산",        desc:"재료비+노무비+경비 = 합계"},
  {id:"R03", name:"총계 검산",               desc:"기재된 합계가 행 금액의 총합과 일치하는지"},
  {id:"R04", name:"일위대가 내부 검산",      desc:"호표 구성비 합계 = 호표 계"},
  {id:"R05", name:"내역서 ↔ 일위대가 단가",  desc:"내역서 적용단가가 호표 산출단가와 같은지"},
  {id:"R06", name:"품셈 대비 투입량",        desc:"노무품·재료 소요량이 표준품셈 범위인지"},
  {id:"R07", name:"노임단가 적정성",         desc:"직종별 단가가 시중노임단가 이내인지"},
  {id:"R08", name:"자재 근거단가 대비",      desc:"적용단가가 최저 견적·물가자료 대비 적정한지"},
  {id:"R09", name:"재료 할증률",             desc:"적용 할증이 표준 할증률 이내인지"},
  {id:"R10", name:"낙찰률·계약단가 적용",    desc:"신규비목에 계약 단가조건이 반영됐는지"},
  {id:"R11", name:"중복·이중 계상",          desc:"같은 품목이 중복 계상되지 않았는지"},
  {id:"R12", name:"단위·규격 기재",          desc:"단위·규격 누락과 불일치"},
  {id:"R13", name:"수량 이상치",             desc:"음수·0·비정상 자릿수"},
  {id:"R14", name:"제출서류 구비",           desc:"검토에 필요한 서류가 모두 있는지"},
  {id:"R15", name:"제비율 상한",             desc:"간접비·일반관리비·이윤 요율이 상한 이내인지"},
  {id:"R16", name:"설계변경 증감 검산",      desc:"증감 수량·금액이 변경−기존과 일치하는지"},
  {id:"R17", name:"신규비목 산출근거",       desc:"신규 항목에 일위대가·단가산출 근거가 있는지"},
  {id:"R18", name:"기존비목 계약단가 유지",  desc:"기존 항목의 단가를 임의로 변경했는지"},
  {id:"R19", name:"갑지 검산 및 대사",       desc:"공사원가계산서 내부 산식과 내역서 합계 대사"},
  {id:"R20", name:"변경 전후 구분",          desc:"기존 금액과 변경 금액이 구분되어 제출됐는지"}
];

const SEV_LABEL = { crit:"중대", warn:"보완", minor:"경미" };
const KIND_LABEL = {
  new:"신규", inc:"증가", dec:"감소", del:"삭제",
  upx:"단가변경", qtyx:"수량변경", amtx:"금액변경", same:"변동없음", listed:"근거미상"
};
const KIND_PILL = {
  new:"new", inc:"up", dec:"dn", del:"dn",
  upx:"warn", qtyx:"warn", amtx:"warn", same:"flat", listed:"warn"
};
const JUDGE = {
  "": {t:"미검토", c:"none"}, fix:{t:"지적 확정", c:"reject"}, part:{t:"일부 확정", c:"part"},
  drop:{t:"지적 철회", c:"accept"}, hold:{t:"보류", c:"hold"}
};
const COVER_LABEL = {
  matD:"직접재료비", matI:"간접재료비", mat:"재료비 계",
  labD:"직접노무비", labI:"간접노무비", lab:"노무비 계",
  expD:"직접경비", exp:"경비 계",
  net:"순공사원가", admin:"일반관리비", profit:"이윤",
  supply:"공급가액", vat:"부가가치세", total:"도급금액 (총공사비)"
};

function roundAmt(v, mode){
  if(v == null || !isFinite(v)) return v;
  if(mode === "round") return Math.round(v);
  if(mode === "floor") return Math.floor(v + 1e-6);
  return v;
}
function isRateItem(name){
  const n = norm(name);
  return STD.rates.some(r => n && (norm(r.name) === n || n.includes(norm(r.name))));
}
function rateItemOf(name){
  const n = norm(name);
  return STD.rates.find(r => n && (norm(r.name) === n || n.includes(norm(r.name)))) || null;
}
function isJob(name){
  const n = norm(name);
  return STD.wage.some(w => norm(w.job) === n);
}

/* ───────── 갑지 총괄 ───────── */
function analyzeCover(model){
  const cv = model.cover;
  if(!cv) return { has:false };
  const d = {};
  Object.keys(cv.c).forEach(k => {
    const ov = cv.o[k], nv = cv.c[k];
    d[k] = (ov == null && nv == null) ? null : (nv||0) - (ov||0);
  });
  Object.keys(cv.d).forEach(k => { if(cv.d[k] != null) d[k] = cv.d[k]; });
  const oT = cv.o.total, cT = cv.c.total;
  return {
    has:true, src:cv.src, rows:cv.rows, o:cv.o, c:cv.c, d, hasO:cv.hasO,
    oTotal:oT, cTotal:cT, diff:(cT||0)-(oT||0),
    rate: oT ? ((cT||0)-oT)/oT*100 : null
  };
}
/* 제비율 산정 기초 금액을 갑지 값으로 환산 */
function coverBase(baseStr, v, rows, side){
  let t = 0;
  String(baseStr||"").split("+").forEach(p => {
    const q = norm(p);
    if(/직접노무비/.test(q)) t += v.labD || 0;
    else if(/노무비/.test(q)) t += v.lab != null ? v.lab : (v.labD||0);
    else if(/재료비/.test(q)) t += v.mat || 0;
    else if(/일반관리비/.test(q)) t += v.admin || 0;
    else if(/순공사원가/.test(q)) t += v.net || 0;
    else if(/경비/.test(q)) t += v.exp != null ? v.exp : (v.expD||0);
    else if(/건강보험료/.test(q)){
      const h = rows.find(r => r.key === "rate:health");
      t += h ? (h[side]||0) : 0;
    }
  });
  return t;
}

/* ───────── 설계변경 증감(전후) ─────────
   원칙 : 변경내역서에 적힌 항목은 근거가 부족하더라도 하나도 빼지 않는다.
   증액은 증액대로 감액은 감액대로 모두 반영하고, 근거 부족·검산 불일치는
   항목을 제외하는 사유가 아니라 별도 지적사항으로 남긴다. */
function analyzeChange(model){
  const effOf = r => (r.dAEff || 0);
  const amtOf = r => (r.totA != null ? r.totA : (((r.matA||0)+(r.labA||0)+(r.expA||0)) || 0));
  /* 모드와 무관하게 쓰이는 집계 — 증액·감액을 부호별로 전부 담는다 */
  const pack = (mode, rows, extra) => {
    const counts = {};
    Object.keys(KIND_LABEL).forEach(k => counts[k] = rows.filter(r => r.kind === k).length);
    const incAmt = rows.reduce((a,r)=> a + Math.max(0, effOf(r)), 0);
    const decAmt = rows.reduce((a,r)=> a + Math.min(0, effOf(r)), 0);
    const newAmt = rows.filter(r => r.kind === "new")
                       .reduce((a,r)=> a + (r.cA != null ? r.cA : effOf(r)), 0);
    return Object.assign({
      has:true, mode, rows, counts, incAmt, decAmt, newAmt,
      effSum: incAmt + decAmt,
      incCount: rows.filter(r => effOf(r) > 0).length,
      decCount: rows.filter(r => effOf(r) < 0).length,
      unresolved: rows.filter(r => r.dAFrom === "none"),
      declaredOnly: rows.filter(r => r.dAFrom === "declared")
    }, extra);
  };

  /* ① 당초 / 변경 / 증감 대비표가 있을 때 (가로형·세로형 모두 여기로 온다) */
  if(model.compare.length){
    const rows = model.compare.slice();
    rows.forEach(r => {
      const oq = r.oQty, cq = r.cQty, oa = r.oA, ca = r.cA;
      r.dQtyCalc = (oq != null || cq != null) ? (cq || 0) - (oq || 0)
                 : (r.dQty != null ? r.dQty : null);
      r.dACalc   = (oa != null || ca != null) ? (ca || 0) - (oa || 0) : null;
      /* 증감액 확정 순서 : 당초·변경 대비 계산값 → 기재된 증감액 → 증감수량만 있는
         양식의 금액란. 어느 쪽도 못 구하면 0으로 두되 행 자체는 반드시 남긴다. */
      if(r.dACalc != null){ r.dAEff = r.dACalc; r.dAFrom = "calc"; }
      else if(r.dA != null){ r.dAEff = r.dA; r.dAFrom = "declared"; }
      else if(r.dQty != null && r.totA != null){ r.dAEff = r.totA; r.dAFrom = "amount"; }
      else { r.dAEff = 0; r.dAFrom = "none"; }
      const hasO = (oq != null && oq !== 0) || (oa != null && oa !== 0);
      const hasC = (cq != null && cq !== 0) || (ca != null && ca !== 0);
      let k = "same";
      if(!hasO && hasC) k = "new";
      else if(hasO && !hasC) k = "del";
      else if(oq != null && cq != null && cq !== oq) k = cq > oq ? "inc" : "dec";
      else if(r.oP != null && r.cP != null && r.oP !== r.cP) k = "upx";
      else if(r.dAEff) k = r.dAEff > 0 ? "inc" : "dec";
      /* 당초·변경 대비 없이 증감만 적힌 행은 비고의 '신규' 표기로 신규 여부를 가린다 */
      if(!hasO && !hasC && r.dAEff && /신규|추가/.test(String(r.note||"") + String(r.basis||"")))
        k = "new";
      r.kind = k;
    });
    const sum = f => rows.reduce((a,r)=> a + (r[f] || 0), 0);
    const cs = model.compareSum;
    /* 당초·변경 금액란이 아예 없는 양식에서는 총액을 0 으로 깔지 않고 '미상'으로 둔다.
       (0 으로 깔면 증감 총액이 0 이 되어 증감액 전체가 보고서에서 사라진다) */
    const hasOA = (cs && cs.oA != null) || rows.some(r => r.oA != null);
    const hasCA = (cs && cs.cA != null) || rows.some(r => r.cA != null);
    const oT = hasOA ? (cs && cs.oA != null ? cs.oA : sum("oA")) : null;
    const cT = hasCA ? (cs && cs.cA != null ? cs.cA : sum("cA")) : null;
    const effSum = rows.reduce((a,r)=> a + effOf(r), 0);
    const dT = (oT != null && cT != null) ? cT - oT : effSum;
    const declSum = rows.some(r => r.dA != null) ? sum("dA") : null;
    return pack("compare", rows, {
      oTotal:oT, cTotal:cT, diff:dT,
      rate: (oT ? dT / oT * 100 : null),
      declSum,
      /* 항목별 증감 합계와 당초·변경 총액 차이가 어긋나면 누락·중복이 있다는 뜻 */
      recoGap: (oT != null && cT != null) ? (cT - oT) - effSum : null,
      declGap: declSum == null ? null : declSum - effSum,
      vertical: rows.some(r => r.vertical)
    });
  }

  /* ② 붉은색 표기만 있을 때 — 변경된 항목은 알 수 있으나 당초 금액이 없다 */
  const marked = model.boq.filter(r => r.redAny);
  if(marked.length){
    const rows = marked.map(r => {
      const red = r.red || {};
      let k = "amtx";
      if(red.name || red.spec) k = "new";
      else if(red.qty) k = "qtyx";
      else if(red.totP || red.matP || red.labP || red.expP) k = "upx";
      const amt = amtOf(r);
      return Object.assign({}, r, {
        kind:k, oQty:null, oP:null, oA:null,
        cQty:r.qty, cP:r.totP, cA:amt, dQty:null, dA:null,
        dQtyCalc:null, dACalc:null,
        /* 신규 표기 항목은 전액이 증액이므로 그대로 반영하고, 나머지는 산출 불가로 남긴다 */
        dAEff: k === "new" ? amt : 0,
        dAFrom: k === "new" ? "amount" : "none",
        redKind:true
      });
    });
    const cT = rows.reduce((a,r)=> a + (r.cA||0), 0);
    return pack("red", rows, { oTotal:null, cTotal:cT, diff:null, rate:null,
                               declSum:null, recoGap:null, declGap:null, vertical:false });
  }

  /* ③ 대비자료도 붉은색 표기도 없을 때 — 그래도 변경내역서에 적힌 항목은 전부 싣는다.
     근거가 없다는 사실은 R20 지적으로 남기고 금액 자체를 누락시키지는 않는다. */
  if(model.boq.length){
    const rows = model.boq.filter(r => !r.isSum).map(r => Object.assign({}, r, {
      kind:"listed", oQty:null, oP:null, oA:null,
      cQty:r.qty, cP:r.totP, cA:amtOf(r), dQty:null, dA:null,
      dQtyCalc:null, dACalc:null, dAEff:0, dAFrom:"none", basisWeak:true
    }));
    const cT = rows.reduce((a,r)=> a + (r.cA||0), 0);
    return pack("boqonly", rows, { oTotal:null, cTotal:cT, diff:null, rate:null,
                                   declSum:null, recoGap:null, declGap:null, vertical:false });
  }

  return { has:false, mode:"none", rows:[], counts:{}, oTotal:null, cTotal:null,
           diff:null, rate:null, newAmt:0, incAmt:0, decAmt:0, effSum:0,
           incCount:0, decCount:0, unresolved:[], declaredOnly:[],
           declSum:null, recoGap:null, declGap:null, vertical:false };
}

function runReview(files, cfg){
  const model = buildModel(files);
  const chg = analyzeChange(model);
  const cov = analyzeCover(model);
  const F = [];
  const hit = {};
  const add = (f) => { F.push(f); hit[f.rule] = (hit[f.rule]||0) + 1; };
  const tol = cfg.tol, R = cfg.round;

  const kinds = new Set(files.map(f => f.kind));
  const boqRows = model.boq.filter(r => !r.isSum);
  const costRows = boqRows.filter(r => !isRateItem(r.name));
  const redCount = files.reduce((a,f)=> a + (f.redCount||0), 0);

  const agg = {
    mat: costRows.reduce((a,r)=> a + (r.matA||0), 0),
    lab: costRows.reduce((a,r)=> a + (r.labA||0), 0),
    exp: costRows.reduce((a,r)=> a + (r.expA||0), 0)
  };
  agg.direct = boqRows.reduce((a,r)=> a + (r.totA != null ? r.totA : ((r.matA||0)+(r.labA||0)+(r.expA||0))), 0);

  /* ── 호표 연결 ── */
  const linkHo = (nm, un) => {
    const rn = norm(nm);
    if(!rn) return null;
    return model.hopyo.find(h => {
      const hn = norm(h.title);
      if(!hn) return false;
      const nameOk = hn === rn || hn.includes(rn) || rn.includes(hn);
      const unitOk = !h.unit || !un || norm(h.unit) === norm(un);
      return nameOk && unitOk;
    }) || null;
  };
  boqRows.forEach(r => {
    const h = linkHo(r.name, r.unit) || (r.note ? model.hopyo.find(x => x.hoKey && norm(r.note).includes(norm(x.hoKey))) : null);
    if(h){ r._ho = h; if(!h._boq) h._boq = r; }
  });
  chg.rows.forEach(r => {
    r._ho = linkHo(r.name, r.unit) || (r.note ? model.hopyo.find(x => x.hoKey && norm(r.note).includes(norm(x.hoKey))) : null);
    r._boq = boqRows.find(b => norm(b.name) === norm(r.name) && norm(b.unit) === norm(r.unit)) || null;
  });
  const hoQty = (h) => (h && h._boq && h._boq.qty != null) ? h._boq.qty : null;

  /* ── R01 수량 × 단가 ── */
  boqRows.concat(model.hopyo.flatMap(h => h.rows.map(x => Object.assign({ src:h.src, _in:h.hoKey }, x))))
    .forEach(r => {
      if(r.qty == null) return;
      [["matP","matA","재료비"],["labP","labA","노무비"],["expP","expA","경비"],["totP","totA","합계"]].forEach(([p,a,lb]) => {
        if(r[p] == null || r[a] == null) return;
        const want = roundAmt(r[p] * r.qty, R);
        const diff = r[a] - want;
        if(Math.abs(diff) > tol){
          add({
            rule:"R01", sev: Math.abs(diff) >= 1000 ? "crit" : "minor", cat:"계산",
            title:`${lb} 금액이 수량×단가와 다릅니다`,
            loc:`${r.src}${r._in?" · "+r._in:""} · ${r.row}행 · ${r.name}`,
            detail:`${fmt3(r.qty)} × ${fmt(r[p])}원 = ${fmt(want)}원 이어야 하나 ${fmt(r[a])}원으로 기재`,
            basis:`끝수 처리: ${R==="floor"?"원 단위 절사":R==="round"?"원 단위 반올림":"처리 없음"} · 허용오차 ${fmt(tol)}원`,
            action:"산출근거를 다시 계산해 금액을 정정하도록 요구",
            impact: diff
          });
        }
      });
    });
  if(chg.mode === "compare") chg.rows.forEach(r => {
    [["oQty","oP","oA","기존"],["cQty","cP","cA","변경"]].forEach(([q,p,a,lb]) => {
      if(r[q] == null || r[p] == null || r[a] == null) return;
      if(lb === "변경" && r._boq) return;
      const want = roundAmt(r[p] * r[q], R);
      const diff = r[a] - want;
      if(Math.abs(diff) > tol){
        add({
          rule:"R01", sev: Math.abs(diff) >= 1000 ? "crit" : "minor", cat:"계산",
          title:`${lb} 금액이 수량×단가와 다릅니다`,
          loc:`${r.src} · ${r.row}행 · ${r.name}`,
          detail:`${fmt3(r[q])} × ${fmt(r[p])}원 = ${fmt(want)}원 이어야 하나 ${fmt(r[a])}원으로 기재`,
          basis:"대비표 검산", action:"금액을 정정", impact: lb === "변경" ? diff : 0
        });
      }
    });
  });

  /* ── R02 비목별 합계 ── */
  boqRows.forEach(r => {
    const parts = ["matA","labA","expA"].filter(k => r[k] != null);
    if(r.totA == null || parts.length === 0) return;
    const s = parts.reduce((a,k)=> a + r[k], 0);
    const diff = r.totA - s;
    if(Math.abs(diff) > tol){
      add({
        rule:"R02", sev:"crit", cat:"계산",
        title:"재료비+노무비+경비가 합계와 맞지 않습니다",
        loc:`${r.src} · ${r.row}행 · ${r.name}`,
        detail:`재료 ${fmt(r.matA||0)} + 노무 ${fmt(r.labA||0)} + 경비 ${fmt(r.expA||0)} = ${fmt(s)}원, 기재된 합계 ${fmt(r.totA)}원 (차액 ${fmt(diff)}원)`,
        basis:"비목 합산 검산", action:"비목별 금액 또는 합계를 정정", impact: diff
      });
    }
  });

  /* ── R03 총계 ── */
  files.filter(f => f.kind === "boq" || f.kind === "cover").forEach(f => {
    f.sheets.forEach(sh => {
      const sums = sh.records.filter(r => r.isSum && r.totA != null);
      if(!sums.length) return;
      const body = sh.records.filter(r => !r.isSum && r.totA != null).reduce((a,r)=> a + r.totA, 0);
      const last = sums[sums.length - 1];
      const diff = last.totA - body;
      if(Math.abs(diff) > Math.max(tol, 1)){
        add({
          rule:"R03", sev:"crit", cat:"계산",
          title:"기재된 총계가 항목 금액의 합과 다릅니다",
          loc:`${f.fname} / ${sh.name} · ${last.row}행 · ${last.name}`,
          detail:`항목 합계 ${fmt(body)}원, 기재 총계 ${fmt(last.totA)}원 (차액 ${fmt(diff)}원)`,
          basis:"내역서 총계 검산", action:"총계를 정정하거나 누락 항목을 확인", impact: diff
        });
      }
    });
  });
  if(chg.mode === "compare" && model.compareSum){
    [["oA","기존"],["cA","변경"],["dA","증감"]].forEach(([k,lb]) => {
      const dec = model.compareSum[k];
      if(dec == null) return;
      const body = chg.rows.reduce((a,r)=> a + (k === "dA" ? (r.dA != null ? r.dA : (r.dACalc||0)) : (r[k]||0)), 0);
      const diff = dec - body;
      if(Math.abs(diff) > Math.max(tol, 1)){
        add({
          rule:"R03", sev:"crit", cat:"계산",
          title:`대비표 ${lb} 합계가 항목 합과 다릅니다`,
          loc:`${model.compareSum.src} · ${model.compareSum.row}행`,
          detail:`항목 합 ${fmt(body)}원, 기재 합계 ${fmt(dec)}원 (차액 ${fmt(diff)}원)`,
          basis:"설계변경 대비표 합계 검산", action:"합계 또는 항목 금액을 정정", impact: 0
        });
      }
    });
  }

  /* ── R04 일위대가 내부 검산 ── */
  model.hopyo.forEach(h => {
    if(h.declared == null || !h.rows.length) return;
    const diff = h.declared - h.calcTot;
    if(Math.abs(diff) > tol){
      add({
        rule:"R04", sev:"crit", cat:"계산",
        title:"일위대가 호표의 계가 구성비 합계와 다릅니다",
        loc:`${h.src} · ${h.hoKey} ${h.title}`,
        detail:`구성비 합계 ${fmt(h.calcTot)}원, 호표에 기재된 계 ${fmt(h.declared)}원 (차액 ${fmt(diff)}원)`,
        basis:"일위대가 구성비 합산 검산",
        action:"호표 계를 정정하고 내역서 단가와 다시 대조", impact: 0
      });
    }
  });

  /* ── R05 내역서 ↔ 일위대가 단가 ──
     계약은 낙찰률이 이미 반영된 상태이므로 내역서 적용단가는 일위대가 산출단가
     그대로일 수도 있고, 산출단가 × 낙찰률(= 계약단가)일 수도 있다.
     둘 중 어느 쪽과도 맞지 않을 때만 지적한다. */
  const awardFactor = (cfg.award > 0 && cfg.award < 1 && cfg.newrule !== "design")
    ? (cfg.newrule === "nego" ? (1 + cfg.award) / 2 : cfg.award) : null;
  boqRows.forEach(r => {
    if(!r._ho || r.totP == null) return;
    const base = r._ho.calcTot;
    if(!base) return;
    const diff = r.totP - base;
    const baseAw = awardFactor != null ? base * awardFactor : null;
    const diffAw = baseAw != null ? r.totP - baseAw : null;
    /* 계약단가(산출단가 × 적용계수)와 일치하면 적정 — 낙찰률 반영분은 지적 대상이 아니다 */
    if(diffAw != null && Math.abs(diffAw) <= Math.max(tol, Math.abs(baseAw) * 0.005)) return;
    if(Math.abs(diff) > tol){
      add({
        rule:"R05", sev:"crit", cat:"단가",
        title:"내역서 적용단가가 일위대가 산출단가와 다릅니다",
        loc:`${r.src} · ${r.row}행 · ${r.name} ${r.spec?"("+r.spec+")":""}`,
        detail:`내역서 ${fmt(r.totP)}원/${r.unit||"단위"}, ${r._ho.hoKey} 산출 ${fmt(base)}원 (차액 ${fmt(diff)}원)`
          + (baseAw != null ? ` · 계약단가 기준(산출단가 × ${pct(awardFactor*100,2)}) ${fmt(Math.round(baseAw))}원과도 불일치 (차액 ${fmt(Math.round(diffAw))}원)` : ""),
        basis:`${r._ho.src} · ${r._ho.hoKey}`,
        action:"일위대가 산출단가 또는 계약단가(산출단가 × 낙찰률)로 내역서를 수정하거나 차액의 근거 제시",
        impact: r.qty != null ? diff * r.qty : diff
      });
    }
  });

  /* ── R06 품셈 / R07 노임 / R09 할증 ── */
  let matchedHo = 0;
  model.hopyo.forEach(h => {
    const m = matchPumsem(h.title, h.spec, h.unit);
    h._ps = m;
    const q = hoQty(h);
    if(m) matchedHo++;
    h.rows.forEach(r => {
      if(!r.name) return;
      if(isJob(r.name)){
        const std = wageOf(r.name);
        const up = r.labP != null ? r.labP : r.totP;
        if(std && up != null && up > std * 1.02){
          const over = up - std;
          add({
            rule:"R07", sev: up > std*1.15 ? "crit" : "warn", cat:"노임",
            title:`${r.name} 적용 노임이 시중노임단가를 넘습니다`,
            loc:`${h.src} · ${h.hoKey} ${h.title} · ${r.row}행`,
            detail:`적용 ${fmt(up)}원/인, 기준 ${fmt(std)}원/인 (${pct((up/std-1)*100)} 초과)`,
            basis:`${STD_META.wage} (${STD_META.wageSrc})`,
            action:"공표 노임단가로 조정하거나 초과 적용 사유 제시",
            impact: (r.qty != null && q != null) ? over * r.qty * q : over
          });
        }
      }
      if(m && m.item.labor && m.item.labor[r.name] != null && r.qty != null){
        const sq = m.item.labor[r.name];
        if(r.qty > sq * (1 + cfg.qtol)){
          const over = r.qty - sq;
          const w = (r.labP != null ? r.labP : wageOf(r.name)) || wageOf(r.name);
          add({
            rule:"R06", sev: r.qty > sq*1.3 ? "crit" : "warn", cat:"품셈",
            title:`${r.name} 투입품이 표준품셈을 넘습니다`,
            loc:`${h.src} · ${h.hoKey} ${h.title} (${h.unit||"단위"}당)`,
            detail:`적용 ${fmt3(r.qty)}인, 품셈 ${fmt3(sq)}인 (${pct((r.qty/sq-1)*100)} 초과) · 초과 ${fmt3(over)}인`,
            basis:`${STD_META.pumsem} ${m.item.code} ${m.item.name} ${m.item.spec||""} (${m.item.unit})`,
            action:"품셈 기준품으로 조정하거나 할증 적용 근거(작업조건·주야간 등) 제시",
            impact: q != null ? over * w * q : over * w
          });
        }
      }
      if(m && m.item.material && m.item.material.length && r.qty != null){
        const mi = m.item.material.find(x => norm(r.name).includes(norm(x.name)) || norm(x.name).includes(norm(r.name)));
        if(mi && r.qty > mi.qty * (1 + cfg.qtol)){
          const over = r.qty - mi.qty;
          const up = r.matP != null ? r.matP : r.totP;
          add({
            rule:"R06", sev:"warn", cat:"품셈",
            title:`${r.name} 재료 소요량이 표준품셈을 넘습니다`,
            loc:`${h.src} · ${h.hoKey} ${h.title} (${h.unit||"단위"}당)`,
            detail:`적용 ${fmt3(r.qty)}${r.unit||""}, 품셈 ${fmt3(mi.qty)}${mi.unit||""} (${pct((r.qty/mi.qty-1)*100)} 초과)`,
            basis:`${STD_META.pumsem} ${m.item.code} 재료 소요량`,
            action:"소요량 산출근거 제출 요구",
            impact: (up != null && q != null) ? over * up * q : 0
          });
        }
      }
      const lm = String(r.note || r.spec || "").match(/할\s*증\s*([0-9.]+)\s*%/);
      if(lm){
        const applied = Number(lm[1]);
        const li = STD.loss.find(x => norm(r.name).includes(norm(x.item)) || norm(x.item).includes(norm(r.name)));
        if(li && applied > li.rate + 0.01){
          add({
            rule:"R09", sev:"warn", cat:"할증",
            title:`${r.name} 할증률이 표준 할증률을 넘습니다`,
            loc:`${h.src} · ${h.hoKey} ${h.title} · ${r.row}행`,
            detail:`적용 ${applied}%, 기준 ${li.rate}% (${li.item})`,
            basis:`${STD_META.pumsem} 재료 할증률`, action:"표준 할증률로 조정",
            impact: (r.matP != null && r.qty != null && q != null)
              ? r.matP * r.qty * ((applied - li.rate)/100) / (1 + applied/100) * q : 0
          });
        }
      }
    });
  });

  /* ── R08 자재 근거단가 ── */
  const usage = (nm) => {
    let t = 0;
    model.hopyo.forEach(h => {
      const q = hoQty(h);
      h.rows.forEach(r => {
        if(r.qty == null) return;
        if(norm(r.name) && (norm(r.name).includes(norm(nm)) || norm(nm).includes(norm(r.name)))) t += r.qty * (q != null ? q : 1);
      });
    });
    return t;
  };
  model.mats.forEach(r => {
    const applied = r.applied != null ? r.applied : (r.matP != null ? r.matP : r.totP);
    if(applied == null) return;
    const qs = r.quotes.filter(q => q.value > 0);
    if(!qs.length){
      add({
        rule:"R08", sev:"warn", cat:"자재",
        title:`${r.name} 비교 견적·물가자료가 없습니다`,
        loc:`${r.src} · ${r.row}행`,
        detail:`적용단가 ${fmt(applied)}원${r.unit?"/"+r.unit:""}에 대한 비교 자료가 제출되지 않았습니다`,
        basis:"자재비 근거자료 제출 원칙 (견적 3부 또는 공인 물가자료)",
        action:"비교 견적 또는 물가자료 제출 요구", impact: 0
      });
      return;
    }
    const low = qs.reduce((a,b)=> b.value < a.value ? b : a);
    if(applied > low.value * (1 + cfg.mtol)){
      const u = usage(r.name);
      add({
        rule:"R08", sev: applied > low.value*1.2 ? "crit" : "warn", cat:"자재",
        title:`${r.name} 적용단가가 최저 근거단가보다 높습니다`,
        loc:`${r.src} · ${r.row}행`,
        detail:`적용 ${fmt(applied)}원, 최저 ${fmt(low.value)}원 (${low.label}) · ${pct((applied/low.value-1)*100)} 초과` +
               (u ? ` · 사용량 ${fmt3(u)}${r.unit||""}` : ""),
        basis:"비교 견적 중 최저가 적용 원칙",
        action:"최저가로 조정하거나 해당 단가를 적용해야 하는 사유 제시",
        impact: (applied - low.value) * (u || 0)
      });
    }
    if(qs.length < 3){
      add({
        rule:"R08", sev:"minor", cat:"자재",
        title:`${r.name} 비교 견적이 ${qs.length}건뿐입니다`,
        loc:`${r.src} · ${r.row}행`,
        detail:`제출 자료: ${qs.map(q=>q.label).join(", ")}`,
        basis:"신규 자재 단가는 3자 비교견적 또는 공인 물가자료 병행",
        action:"추가 견적 또는 물가자료 보완 요구", impact: 0
      });
    }
  });
  if(model.mats.length){
    const seen = new Set();
    model.hopyo.forEach(h => {
      h.rows.forEach(r => {
        if(!r.name || isJob(r.name)) return;
        const up = r.matP;
        if(up == null || up <= 0) return;
        const k = norm(r.name);
        if(seen.has(k)) return;
        const found = model.mats.some(m => norm(m.name) && (norm(m.name).includes(k) || k.includes(norm(m.name))));
        if(!found){
          seen.add(k);
          add({
            rule:"R08", sev:"minor", cat:"자재",
            title:`${r.name} 단가 근거가 제출되지 않았습니다`,
            loc:`${h.src} · ${h.hoKey} ${h.title} · ${r.row}행`,
            detail:`일위대가에 ${fmt(up)}원${r.unit?"/"+r.unit:""}으로 계상됐으나 자재비 근거자료에 해당 품목이 없습니다`,
            basis:"자재비 근거자료 대사", action:"견적서 또는 물가자료 보완 제출", impact: 0
          });
        }
      });
    });
  }

  /* ── R10 낙찰률 (신규비목) ── */
  const linked = boqRows.filter(r => r._ho && r.totP != null && r._ho.calcTot);
  let target = linked;
  if(chg.mode === "compare" || chg.mode === "red"){
    const newKeys = new Set(chg.rows.filter(r => r.kind === "new").map(r => norm(r.name) + "|" + norm(r.unit)));
    target = linked.filter(r => newKeys.has(norm(r.name) + "|" + norm(r.unit)));
  }
  if(target.length && cfg.newrule !== "design" && cfg.award > 0 && cfg.award < 1){
    const factor = cfg.newrule === "nego" ? (1 + cfg.award) / 2 : cfg.award;
    const bad = target.filter(r => r.totP / r._ho.calcTot > factor + 0.005);
    if(bad.length){
      const imp = bad.reduce((a,r)=> a + (r.qty != null ? (r.totP - r._ho.calcTot * factor) * r.qty : 0), 0);
      add({
        rule:"R10", sev: cfg.ctype === "public" ? "crit" : "warn", cat:"계약",
        title: cfg.newrule === "nego"
          ? "신규비목에 협의단가(50:50)가 반영되지 않았습니다"
          : "신규비목에 낙찰률이 반영되지 않았습니다",
        loc:`신규 ${bad.length}개 항목 (${bad.slice(0,3).map(r=>r.name).join(", ")}${bad.length>3?" 외":""})`,
        detail:`산출단가에 적용계수 ${pct(factor*100,2)}를 곱한 금액으로 계상해야 하나 산출단가가 그대로 적용됐습니다`,
        basis: cfg.ctype === "public"
          ? `국가·지방계약법상 신규비목은 설계변경 당시 기준 단가 × 낙찰률(${pct(cfg.award*100,2)}) 적용, 기존 비목 증가물량은 계약단가 적용`
          : `도급계약 조건상 계약단가율 ${pct(cfg.award*100,2)} 적용 대상인지 확인 필요`,
        action: cfg.ctype === "public" ? "낙찰률을 반영해 신규비목 단가 재산출 요구" : "계약서 단가 적용조항 확인 후 조정",
        impact: imp
      });
    }
  }

  /* ── R11 중복 계상 ── */
  const bykey = {};
  costRows.forEach(r => {
    if(!norm(r.name)) return;
    const k = norm(r.name) + "|" + norm(r.unit);
    (bykey[k] = bykey[k] || []).push(r);
  });
  Object.values(bykey).forEach(g => {
    if(g.length < 2) return;
    add({
      rule:"R11", sev:"warn", cat:"중복",
      title:`'${g[0].name}' 이(가) ${g.length}회 계상됐습니다`,
      loc: g.map(r=>`${r.row}행`).join(", ") + " · " + g[0].src,
      detail: g.map(r=>`${r.row}행 ${r.spec||"규격 없음"} ${fmt3(r.qty)}${r.unit||""} = ${fmt(r.totA)}원`).join(" / "),
      basis:"동일 품명·단위 항목 대사",
      action:"작업 범위가 겹치지 않는지 확인하고 중복이면 삭제",
      impact: g.slice(1).reduce((a,r)=> a + (r.totA||0), 0)
    });
  });
  costRows.forEach(r => {
    if(r._ho) return;
    const k = norm(r.name);
    if(!k) return;
    const inside = model.hopyo.find(h => h._boq && h.rows.some(x => norm(x.name) && norm(x.name) === k));
    if(inside){
      add({
        rule:"R11", sev:"warn", cat:"중복",
        title:`'${r.name}' 이(가) 일위대가에 이미 포함돼 있습니다`,
        loc:`${r.src} · ${r.row}행`,
        detail:`${inside.hoKey} ${inside.title}의 구성비에 같은 품목이 있어 이중 계상 소지가 있습니다`,
        basis:"일위대가 구성비 대사",
        action:"포함 범위를 확인하고 중복이면 한쪽을 삭제", impact: r.totA || 0
      });
    }
  });

  /* ── R12 단위·규격 ── */
  boqRows.concat(model.hopyo.flatMap(h => h.rows.map(x => Object.assign({ src:h.src, _in:h.hoKey }, x))))
    .forEach(r => {
      if(!r.name) return;
      const hasMoney = (r.totA != null || r.matA != null || r.labA != null || r.expA != null);
      if(!r.unit && hasMoney && r.qty != null){
        add({
          rule:"R12", sev:"minor", cat:"기재", title:"단위가 비어 있습니다",
          loc:`${r.src}${r._in?" · "+r._in:""} · ${r.row}행 · ${r.name}`,
          detail:`수량 ${fmt3(r.qty)}에 대한 단위가 기재되지 않았습니다`,
          basis:"내역 작성 기준", action:"단위 보완", impact: 0
        });
      }
    });
  boqRows.forEach(r => {
    if(!r._ho || !r._ho._ps) return;
    const pu = r._ho._ps.item.unit;
    if(r.unit && pu && norm(r.unit) !== norm(pu)){
      add({
        rule:"R12", sev:"minor", cat:"기재", title:"단위가 품셈 단위와 다릅니다",
        loc:`${r.src} · ${r.row}행 · ${r.name}`,
        detail:`내역서 ${r.unit}, 품셈 ${pu}`,
        basis:`${STD_META.pumsem} ${r._ho._ps.item.code}`, action:"환산근거 확인", impact: 0
      });
    }
  });

  /* ── R13 수량 이상치 ── */
  boqRows.forEach(r => {
    const money = r.totA != null ? r.totA : ((r.matA||0)+(r.labA||0)+(r.expA||0));
    if(r.qty != null && r.qty <= 0 && money){
      add({ rule:"R13", sev:"warn", cat:"수량", title:"수량이 0 이하인데 금액이 있습니다",
        loc:`${r.src} · ${r.row}행 · ${r.name}`, detail:`수량 ${fmt3(r.qty)}, 금액 ${fmt(money)}원`,
        basis:"수량 이상치 점검", action:"수량 산출서 확인", impact: money });
    }
    if(money < 0){
      add({ rule:"R13", sev:"warn", cat:"수량", title:"금액이 음수입니다",
        loc:`${r.src} · ${r.row}행 · ${r.name}`, detail:`금액 ${fmt(money)}원 — 감액 항목이면 구분 표기 필요`,
        basis:"금액 부호 점검", action:"증감 구분 명확히 표기", impact: 0 });
    }
    if(r.qty != null && String(r.qty).includes(".") && String(r.qty).split(".")[1].length > 4){
      add({ rule:"R13", sev:"minor", cat:"수량", title:"수량 소수 자릿수가 과다합니다",
        loc:`${r.src} · ${r.row}행 · ${r.name}`, detail:`수량 ${r.qty} — 통상 소수 2~3자리로 정리`,
        basis:"수량 기재 관행", action:"수량 자릿수 정리", impact: 0 });
    }
  });

  /* ── R14 제출서류 ── */
  [{k:"cover",need:true},{k:"boq",need:true},{k:"uprice",need:true},{k:"mat",need:true},{k:"unit",need:false}].forEach(q => {
    if(q.k === "cover" ? cov.has : kinds.has(q.k)) return;
    add({
      rule:"R14", sev: q.need ? "warn" : "minor", cat:"서류",
      title:`${FILE_KINDS[q.k]}가 제출되지 않았습니다`,
      loc:"접수자료",
      detail: q.k === "cover"
        ? "공사원가계산서(갑지)가 없어 총공사금액(도급금액)을 확인할 수 없습니다. 직접공사비 기준으로만 검토했습니다."
        : (q.need ? "검토에 반드시 필요한 서류입니다. 해당 항목은 검산에서 제외됐습니다."
                  : "제출 권장 서류입니다. 단가 산출과정 확인이 제한됩니다."),
      basis:"실정보고 접수 요건", action:`${FILE_KINDS[q.k]} 제출 요구`, impact: 0
    });
  });

  /* ── R15 제비율 (갑지 우선) ── */
  if(cov.has){
    cov.rows.filter(r => String(r.key||"").startsWith("rate:")).forEach(r => {
      const ri = STD.rates.find(x => "rate:" + x.key === r.key);
      if(!ri) return;
      const side = r.c != null ? "c" : "o";
      const amt = r[side];
      if(amt == null || !amt) return;
      const base = coverBase(ri.base, side === "c" ? cov.c : cov.o, cov.rows, side);
      if(!base) return;
      const implied = amt / base * 100;
      if(implied > ri.cap + 0.001){
        add({
          rule:"R15", sev:"warn", cat:"제비율",
          title:`${ri.name} 요율이 상한을 넘습니다`,
          loc:`${cov.src} · ${r.row}행 · ${r.name || ri.name}`,
          detail:`${side==="c"?"변경":"기존"} 계상액 ${fmt(amt)}원 ÷ ${ri.base} ${fmt(base)}원 = ${pct(implied,3)} (상한 ${pct(ri.cap,3)})`,
          basis:"공사원가계산 제비율 적용기준",
          action:`상한 요율로 조정 (상한 적용시 ${won(base * ri.cap / 100)})`,
          impact: amt - base * ri.cap / 100
        });
      }
    });
  }else{
    boqRows.filter(r => isRateItem(r.name)).forEach(r => {
      const ri = rateItemOf(r.name);
      if(!ri) return;
      const amt = r.totA != null ? r.totA : ((r.matA||0)+(r.labA||0)+(r.expA||0));
      if(!amt) return;
      let base = 0;
      const b = ri.base;
      if(b.includes("재료비")) base += agg.mat;
      if(b.includes("직접노무비") || b === "노무비") base += agg.lab;
      if(b.includes("경비")) base += agg.exp;
      if(b === "순공사원가") base = agg.mat + agg.lab + agg.exp;
      if(!base) return;
      const implied = amt / base * 100;
      if(implied > ri.cap + 0.001){
        add({
          rule:"R15", sev:"warn", cat:"제비율",
          title:`${ri.name} 요율이 상한을 넘습니다`,
          loc:`${r.src} · ${r.row}행 · ${r.name}`,
          detail:`계상액 ${fmt(amt)}원 ÷ ${ri.base} ${fmt(base)}원 = ${pct(implied,3)} (상한 ${pct(ri.cap,3)})`,
          basis:"공사원가계산 제비율 적용기준",
          action:`상한 요율로 조정 (상한 적용시 ${won(base * ri.cap / 100)})`,
          impact: amt - base * ri.cap / 100
        });
      }
    });
  }

  /* ── R16 증감 검산 ── */
  if(chg.mode === "compare") chg.rows.forEach(r => {
    if(r.dA != null && r.dACalc != null){
      const diff = r.dA - r.dACalc;
      if(Math.abs(diff) > tol){
        add({
          rule:"R16", sev:"crit", cat:"증감",
          title:"증감 금액이 변경−기존과 다릅니다",
          loc:`${r.src} · ${r.row}행 · ${r.name}`,
          detail:`변경 ${fmt(r.cA||0)} − 기존 ${fmt(r.oA||0)} = ${fmt(r.dACalc)}원 이어야 하나 ${fmt(r.dA)}원으로 기재 (차액 ${fmt(diff)}원)`,
          basis:"설계변경 증감 검산", action:"증감 금액을 정정", impact: diff
        });
      }
    }
    if(r.dQty != null && r.dQtyCalc != null && Math.abs(r.dQty - r.dQtyCalc) > 0.0001){
      add({
        rule:"R16", sev:"warn", cat:"증감",
        title:"증감 수량이 변경−기존과 다릅니다",
        loc:`${r.src} · ${r.row}행 · ${r.name}`,
        detail:`변경 ${fmt3(r.cQty||0)} − 기존 ${fmt3(r.oQty||0)} = ${fmt3(r.dQtyCalc)} 이어야 하나 ${fmt3(r.dQty)}로 기재`,
        basis:"설계변경 증감 검산", action:"증감 수량을 정정하고 수량산출서와 대조", impact: 0
      });
    }
  });

  /* ── R16 전량 반영 대사 — 항목별 증감 합계가 총액 차이와 맞는지 ──
     어긋나면 항목이 빠졌거나 중복 계상됐다는 뜻이므로 금액을 빼지 말고 지적으로 남긴다. */
  if(chg.has){
    if(chg.recoGap != null && Math.abs(chg.recoGap) > tol){
      add({
        rule:"R16", sev:"crit", cat:"증감",
        title:"항목별 증감 합계가 총액 증감과 일치하지 않습니다",
        loc:`대비표 ${chg.rows.length}개 항목`,
        detail:`총액 기준 증감 ${fmt(Math.round((chg.cTotal||0)-(chg.oTotal||0)))}원, 항목별 증감 합계 ${fmt(Math.round(chg.effSum))}원 (차액 ${fmt(Math.round(chg.recoGap))}원) — 항목 누락 또는 중복 계상 여부 확인 필요`,
        basis:"설계변경 증감 검산 (항목 합계 = 총액 증감)",
        action:"누락·중복 항목을 찾아 대비표를 보완", impact: chg.recoGap
      });
    }
    if(chg.unresolved && chg.unresolved.length){
      add({
        rule:"R16", sev:"warn", cat:"증감",
        title:`증감액을 산출할 수 없는 항목이 ${chg.unresolved.length}건 있습니다`,
        loc: chg.unresolved.slice(0,3).map(r => `${r.row}행 ${r.name}`).join(", ") + (chg.unresolved.length>3?" 외":""),
        detail:"당초 금액·변경 금액·증감액이 모두 확인되지 않아 증감액을 0으로 두었습니다. 항목과 기재 금액은 보고서에 그대로 반영했습니다.",
        basis:"설계변경은 당초 / 변경 / 증감을 대비하여 제출",
        action:"해당 항목의 당초 금액 또는 증감액 근거 제출 요구", impact: 0
      });
    }
    if(chg.declaredOnly && chg.declaredOnly.length){
      add({
        rule:"R16", sev:"minor", cat:"증감",
        title:`당초·변경 대비 없이 증감액만 기재된 항목이 ${chg.declaredOnly.length}건 있습니다`,
        loc: chg.declaredOnly.slice(0,3).map(r => `${r.row}행 ${r.name}`).join(", ") + (chg.declaredOnly.length>3?" 외":""),
        detail:"기재된 증감액을 그대로 반영했으나 변경−기존으로 검산하지 못했습니다.",
        basis:"설계변경 증감 검산",
        action:"당초 계약내역 대비표를 함께 제출하도록 요구", impact: 0
      });
    }
  }

  /* ── R17 신규비목 산출근거 ── */
  chg.rows.filter(r => r.kind === "new" && !isRateItem(r.name)).forEach(r => {
    if(r._ho) return;
    add({
      rule:"R17", sev:"warn", cat:"신규",
      title:`신규비목 '${r.name}' 의 단가 산출근거가 없습니다`,
      loc:`${r.src} · ${r.row}행`,
      detail:`신규 계상 ${fmt3(r.cQty)}${r.unit||""} × ${fmt(r.cP)}원 = ${fmt(r.cA)}원 이나, 일위대가 호표·단가산출서에서 해당 항목을 찾을 수 없습니다`,
      basis:"신규비목은 일위대가 또는 단가산출서로 단가를 입증",
      action:"신규비목 일위대가(호표) 및 자재비 근거 제출 요구", impact: 0
    });
  });

  /* ── R18 기존비목 계약단가 유지 ── */
  if(chg.mode === "compare") chg.rows.filter(r => r.kind !== "new" && !isRateItem(r.name)).forEach(r => {
    if(r.oP == null || r.cP == null) return;
    const diff = r.cP - r.oP;
    if(Math.abs(diff) <= tol) return;
    add({
      rule:"R18", sev: cfg.ctype === "public" ? "crit" : "warn", cat:"계약",
      title:`기존비목 '${r.name}' 의 단가가 변경됐습니다`,
      loc:`${r.src} · ${r.row}행`,
      detail:`기존 ${fmt(r.oP)}원 → 변경 ${fmt(r.cP)}원 (${diff>0?"+":""}${fmt(diff)}원, ${pct((r.cP/r.oP-1)*100)}) · 변경수량 ${fmt3(r.cQty)}${r.unit||""}`,
      basis: cfg.ctype === "public"
        ? "국가·지방계약법상 증가된 물량은 계약단가 적용 (계약단가가 예정가격 단가보다 높으면 예정가격 단가)"
        : "도급계약상 기존 비목은 계약단가 유지가 원칙",
      action:"계약단가로 환원하거나 단가 변경에 대한 계약상 근거 제시",
      impact: diff * (r.cQty || 0)
    });
  });

  /* ── R19 갑지 검산 및 대사 ── */
  if(cov.has){
    const sideName = { o:"기존", c:"변경" };
    ["o","c"].forEach(side => {
      const v = cov[side];
      if(!v || (v.total == null && v.net == null)) return;
      const nm = sideName[side];
      const chk = (label, got, want, extra) => {
        if(got == null || want == null) return;
        const diff = got - want;
        if(Math.abs(diff) <= Math.max(tol, 1)) return;
        add({
          rule:"R19", sev:"crit", cat:"갑지",
          title:`갑지 ${label}가 산식과 맞지 않습니다 (${nm})`,
          loc:`${cov.src} · ${nm}`,
          detail:`${extra} = ${fmt(want)}원 이어야 하나 ${fmt(got)}원으로 기재 (차액 ${fmt(diff)}원)`,
          basis:"공사원가계산서 산식 검산", action:"갑지 금액을 정정",
          impact: side === "c" ? diff : 0
        });
      };
      if(v.matD != null) chk("재료비 계", v.mat, (v.matD||0)+(v.matI||0), "직접재료비+간접재료비");
      if(v.labD != null) chk("노무비 계", v.lab, (v.labD||0)+(v.labI||0), "직접노무비+간접노무비");
      if(v.expD != null){
        const levy = cov.rows.filter(r => String(r.key||"").startsWith("rate:") && /경비/.test(r.group||""))
          .reduce((a,r)=> a + (r[side]||0), 0);
        chk("경비 계", v.exp, (v.expD||0) + levy, "직접경비+제경비");
      }
      chk("순공사원가", v.net, (v.mat||0)+(v.lab||0)+(v.exp||0), "재료비+노무비+경비");
      chk("공급가액", v.supply, (v.net||0)+(v.admin||0)+(v.profit||0), "순공사원가+일반관리비+이윤");
      if(v.supply != null && v.vat != null) chk("부가가치세", v.vat, roundAmt(v.supply * 0.1, R), "공급가액 × 10%");
      chk("도급금액", v.total, (v.supply||0)+(v.vat||0), "공급가액+부가가치세");
    });
    /* 갑지 직접공사비 ↔ 내역서 합계 */
    const boqDirect = chg.mode === "compare" && chg.cTotal ? chg.cTotal : agg.direct;
    if(cov.c.direct && boqDirect){
      const diff = cov.c.direct - boqDirect;
      if(Math.abs(diff) > Math.max(tol, 1)){
        add({
          rule:"R19", sev:"crit", cat:"갑지",
          title:"갑지 직접공사비가 내역서 합계와 다릅니다",
          loc:`${cov.src} ↔ 내역서`,
          detail:`갑지 직접공사비(재료비+직접노무비+직접경비) ${fmt(cov.c.direct)}원, 내역서 합계 ${fmt(boqDirect)}원 (차액 ${fmt(diff)}원)`,
          basis:"갑지 ↔ 내역서 대사",
          action:"내역서 정정분을 갑지에 반영해 재작성 요구", impact: 0
        });
      }
    }
    if(cov.c.mat != null && agg.mat && Math.abs(cov.c.mat - agg.mat) > Math.max(tol,1)){
      add({
        rule:"R19", sev:"warn", cat:"갑지",
        title:"갑지 재료비가 내역서 재료비 합과 다릅니다",
        loc:`${cov.src} ↔ 내역서`,
        detail:`갑지 ${fmt(cov.c.mat)}원, 내역서 ${fmt(agg.mat)}원 (차액 ${fmt(cov.c.mat - agg.mat)}원)`,
        basis:"갑지 ↔ 내역서 비목 대사", action:"재료비 집계 확인", impact: 0
      });
    }
    if(cov.c.labD != null && agg.lab && cov.c.labD < agg.lab - Math.max(tol,1)){
      add({
        rule:"R19", sev:"warn", cat:"갑지",
        title:"갑지 직접노무비가 내역서 노무비보다 적습니다",
        loc:`${cov.src} ↔ 내역서`,
        detail:`갑지 ${fmt(cov.c.labD)}원 < 내역서 ${fmt(agg.lab)}원`,
        basis:"갑지 ↔ 내역서 비목 대사", action:"노무비 집계 확인", impact: 0
      });
    }
    if(!cov.hasO){
      add({
        rule:"R19", sev:"warn", cat:"갑지",
        title:"갑지에 기존(당초) 금액이 없습니다",
        loc:cov.src,
        detail:"변경 금액만 기재되어 총공사비의 증감을 확인할 수 없습니다.",
        basis:"설계변경 정산 자료 요건",
        action:"당초 계약 기준 갑지를 함께 제출하도록 요구", impact: 0
      });
    }
  }

  /* ── R20 변경 전후 구분 ── */
  if(chg.mode === "red"){
    add({
      rule:"R20", sev:"warn", cat:"증감",
      title:"변경 표기(붉은색)만 있고 기존 금액이 제출되지 않았습니다",
      loc:`붉은색 표기 ${redCount}개 셀 · 변경 항목 ${chg.rows.length}건`,
      detail:"붉은색으로 표기된 셀을 변경분으로 식별했으나, 당초 수량·금액이 없어 증감액을 산출할 수 없습니다.",
      basis:"설계변경은 당초 / 변경 / 증감을 대비하여 제출",
      action:"당초 계약내역과 변경내역을 대비한 3단 내역서(또는 당초 내역서) 제출 요구", impact: 0
    });
  }else if(chg.mode === "none" || chg.mode === "boqonly"){
    add({
      rule:"R20", sev:"warn", cat:"증감",
      title:"기존 금액과 변경 금액의 구분이 없습니다",
      loc:"접수자료",
      detail: chg.mode === "boqonly"
        ? `당초·변경·증감 대비자료가 없어 변경내역서에 기재된 ${chg.rows.length}개 항목을 금액 그대로 반영했습니다. 증감액은 산출하지 못했습니다.`
        : "당초·변경·증감 대비자료가 없고 변경분 표기(붉은색)도 확인되지 않아 증감 분석을 생략했습니다.",
      basis:"설계변경 정산 자료 요건",
      action:"당초 / 변경 / 증감 3단 구성의 대비표 제출 요구", impact: 0
    });
  }

  /* ── 중복 지적 정리 ── */
  const seenF = new Map();
  const uniq = [];
  F.forEach(f => {
    const k = f.rule + "|" + f.title + "|" + f.detail;
    if(seenF.has(k)){
      const keep = seenF.get(k);
      keep.dupLoc = (keep.dupLoc || []).concat(f.loc);
      hit[f.rule]--;
      return;
    }
    seenF.set(k, f);
    uniq.push(f);
  });
  uniq.forEach(f => { if(f.dupLoc) f.loc += ` (동일 내용 ${f.dupLoc.length}건: ${f.dupLoc.join(", ")})`; });

  const sev = { crit:0, warn:0, minor:0 };
  uniq.forEach(f => { sev[f.sev] = (sev[f.sev]||0) + 1; });

  /* ── 금액 총괄 : 기존 · 변경 · 증감 ── */
  const amount = (() => {
    if(cov.has && cov.cTotal != null){
      return { basis:"갑지 도급금액 (총공사비)", o:cov.oTotal, c:cov.cTotal,
               diff:cov.hasO ? cov.diff : null, rate:cov.hasO ? cov.rate : null, from:"cover" };
    }
    if(chg.mode === "compare"){
      return { basis:"직접공사비 합계 (갑지 미제출)", o:chg.oTotal, c:chg.cTotal,
               diff:chg.diff, rate:chg.rate, from:"compare" };
    }
    return { basis:"직접공사비 합계 (기존 금액 없음)", o:null, c:chg.cTotal != null ? chg.cTotal : agg.direct,
             diff:null, rate:null, from:"boq" };
  })();
  const direct = {
    o: chg.mode === "compare" ? chg.oTotal : (cov.has ? cov.o.direct : null),
    c: chg.mode === "compare" ? chg.cTotal : (agg.direct || (cov.has ? cov.c.direct : null))
  };
  direct.diff = (direct.o != null && direct.c != null) ? direct.c - direct.o : null;
  direct.rate = direct.o ? (direct.c - direct.o) / direct.o * 100 : null;

  const rules = RULES.map(r => {
    const n = hit[r.id] || 0;
    let status = n ? "hit" : "pass";
    if((r.id === "R04" || r.id === "R05") && !model.hopyo.length) status = "skip";
    if(r.id === "R06" && !matchedHo) status = "skip";
    if(r.id === "R08" && !model.mats.length) status = "skip";
    if(r.id === "R10" && !target.length) status = "skip";
    if((r.id === "R16" || r.id === "R18") && chg.mode !== "compare") status = "skip";
    if(r.id === "R17" && !chg.has) status = "skip";
    if(r.id === "R19" && !cov.has) status = "skip";
    return Object.assign({}, r, { count:n, status });
  });

  let verdict, vclass, vnote;
  if(sev.crit >= 3){
    verdict = "부 적 정"; vclass = "crit";
    vnote = "계산 오류·단가 불일치 등 중대 지적사항이 다수 확인되어 그대로 승인할 수 없습니다. 보완 후 재제출이 필요합니다.";
  }else if(sev.crit > 0){
    verdict = "조건부 승인"; vclass = "warn";
    vnote = "중대 지적사항을 정정하는 것을 조건으로 승인 가능합니다. 정정분에 대한 재검토가 필요합니다.";
  }else if(sev.warn > 0){
    verdict = "조건부 승인"; vclass = "warn";
    vnote = "보완 지적사항에 대한 근거 보완 또는 금액 조정을 전제로 승인 가능합니다.";
  }else{
    verdict = "적 정"; vclass = "ok";
    vnote = "검산 결과 지적할 사항이 없어 제출 내용대로 승인 가능합니다.";
  }

  uniq.sort((a,b) => {
    const o = { crit:0, warn:1, minor:2 };
    if(o[a.sev] !== o[b.sev]) return o[a.sev] - o[b.sev];
    return Math.abs(b.impact||0) - Math.abs(a.impact||0);
  });
  uniq.forEach((f,i) => { f.no = i + 1; f.key = f.rule + "·" + f.title + "·" + f.loc; });

  return {
    findings: uniq, rules, sev, model, cfg, agg, chg, cov, amount, direct, redCount,
    verdict, vclass, vnote,
    counts: { boq: boqRows.length, hopyo: model.hopyo.length, mats: model.mats.length, matchedHo, compare: chg.rows.length }
  };
}

/* ════════════════════════════════════════════════════════════════
   예시 실정보고 — 지하주차장 램프부 옹벽 추가공사
   접수자료에서 흔히 나오는 오류를 일부러 넣어 둔 예시입니다.
   ════════════════════════════════════════════════════════════════ */
function demoFiles(){
  /* 시트 1 — 갑지 (공사원가계산서) */
  const cover = [
    ["공 사 원 가 계 산 서   (설계변경)"],
    ["비  목","산 출 기 초","당초","변경","증감"],
    ["재료비","직접재료비", 17926722, 23573074, 5646352],
    ["","[소계]", 17926722, 23573074, 5646352],
    ["노무비","직접노무비", 45860990, 67834212, 21973222],
    ["","간접노무비 (직접노무비 × 12.0%)", 5503318, 8140105, 2636787],
    ["","[소계]", 51364308, 75974317, 24610009],
    ["경비","직접경비", 1021680, 3644652, 2622972],
    ["","산재보험료 (노무비 × 3.65%)", 1874797, 2773062, 898265],
    ["","고용보험료 (노무비 × 0.87%)", 446869, 660976, 214107],
    ["","국민건강보험료 (직접노무비 × 3.545%)", 1625772, 2404722, 778950],
    ["","국민연금보험료 (직접노무비 × 4.5%)", 2063744, 3052539, 988795],
    ["","노인장기요양보험료 (건강보험료 × 12.95%)", 210537, 311411, 100874],
    ["","퇴직공제부금비 (직접노무비 × 2.3%)", 1054802, 1560186, 505384],
    ["","산업안전보건관리비 (재료비+직접노무비)", 1868979, 3839106, 1970127],
    ["","기타경비 (재료비+노무비 × 5.5%)", 3811006, 5475106, 1664100],
    ["","[소계]", 13978186, 23721760, 9743574],
    ["순공사원가","", 83269216, 123269151, 39999935],
    ["일반관리비","순공사원가 × 5.5%", 4579806, 6779803, 2199997],
    ["이윤","(노무비+경비+일반관리비) × 10%", 6992230, 10647588, 3655358],
    ["공급가액","", 94841252, 140696542, 45855290],
    ["부가가치세","공급가액 × 10%", 9484125, 14069654, 4585529],
    ["도급금액","", 104325377, 154766196, 50440819]
  ];

  /* 시트 2 — 설계변경 대비표 (당초 · 변경 · 증감) */
  const cmp = [
    ["지하주차장 램프부 옹벽 설계변경 대비표"],
    ["번호","품  명","규  격","단위","당초","","","변경","","","증감","","비고"],
    ["","","","","수량","단가","금액","수량","단가","금액","수량","금액",""],
    [1,"콘크리트 타설","레미콘 25-24-150, 펌프카","m3", 68.5,183887,12596259, 86.4,183887,15897836, 17.9,3301577,"제1호표"],
    [2,"거푸집 설치·해체","합판거푸집, 벽체","m2", 330,83900,27687000, 412,88100,36297200, 82,8610200,"제2호표"],
    [3,"철근 가공조립","SD400 D16","ton", 7.82,2761480,21594773, 9.86,2761480,27228192, 2.04,5633419,"제3호표"],
    [4,"되메우기 및 다짐","인력다짐 포함","m3", 120,24428,2931360, 143.5,24428,3505418, 23.5,584058,"제4호표"],
    [5,"강관비계 설치·해체","쌍줄 H≤31m","m2", null,null,null, 266,36862,9805292, 266,9805292,"신규 · 제5호표"],
    [6,"폐기물 처리","건설폐재 상차·운반·처리","m3", null,null,null, 24,48500,1164000, 24,1164000,"신규"],
    [7,"폐기물 처리","잔재 반출","m3", null,null,null, 24,48500,1164000, 24,1164000,"신규"],
    ["","합  계","","", null,null,64809392, null,null,95061938, null,30252546,""]
  ];

  /* 시트 3 — 변경내역서 (비목별) */
  const H1 = ["번호","품  명","규  격","단위","수량","재료비","","노무비","","경  비","","합  계","","비고"];
  const H2 = ["","","","","","단가","금액","단가","금액","단가","금액","단가","금액",""];
  const boq = [
    ["지하주차장 램프부 옹벽 추가공사 — 변경내역서 (실정보고분)"],
    ["협력사: 대한종합건설(주)    제출일: 2026-11-28"],
    H1, H2,
    [1,"콘크리트 타설","레미콘 25-24-150, 펌프카","m3",86.4, 92920,8028288, 86767,7496668, 4200,362880, 183887,15897836,"제1호표"],
    [2,"거푸집 설치·해체","합판거푸집, 벽체","m2",412, 10720,4416640, 75274,31012888, 2106,867672, 88100,36297200,"제2호표"],
    [3,"철근 가공조립","SD400 D16","ton",9.86, 1026100,10117346, 1735380,17110846, null,null, 2761480,27228192,"제3호표"],
    [4,"되메우기 및 다짐","인력다짐 포함","m3",143.5, null,null, 23828,3419318, 600,86100, 24428,3505418,"제4호표"],
    [5,"강관비계 설치·해체","쌍줄 H≤31m","m2",266, 3800,1010800, 33062,8794492, null,null, 36862,9805292,"제5호표"],
    [6,"폐기물 처리","건설폐재 상차·운반·처리","m3",24, null,null, null,null, 48500,1164000, 48500,1164000,""],
    [7,"폐기물 처리","잔재 반출","m3",24, null,null, null,null, 48500,1164000, 48500,1164000,""],
    ["","합  계","","","", null,23573074, null,67834212, null,3644652, null,95061938,""]
  ];

  const U1 = ["호표","품  명","규  격","단위","수량","재료비","","노무비","","경  비","","합  계","","비고"];
  const U2 = ["","","","","","단가","금액","단가","금액","단가","금액","단가","금액",""];
  const up = [
    ["일 위 대 가 표"],
    U1, U2,
    ["","제1호표  콘크리트 타설","레미콘 25-24-150, 펌프카","m3",null,null,null,null,null,null,null,null,null,""],
    ["","레미콘","25-24-150","m3",1.01, 92000,92920, null,null, null,null, null,92920,"할증 1% 포함"],
    ["","콘크리트공","","인",0.17, null,null, 260100,44217, null,null, null,44217,""],
    ["","보통인부","","인",0.25, null,null, 170200,42550, null,null, null,42550,""],
    ["","펌프카 사용료","32m급","m3",1.0, null,null, null,null, 4200,4200, null,4200,""],
    ["","합  계","","",null, null,92920, null,86767, null,4200, null,183887,""],
    ["","제2호표  거푸집 설치·해체","합판거푸집, 벽체","m2",null,null,null,null,null,null,null,null,null,""],
    ["","합판","12mm 코팅합판","m2",0.38, 11500,4370, null,null, null,null, null,4370,"할증 5% 포함"],
    ["","각재","육송 90×90","m3",0.006, 950000,5700, null,null, null,null, null,5700,""],
    ["","박리제 및 소모자재","","",1, 650,650, null,null, null,null, null,650,""],
    ["","형틀목공","","인",0.22, null,null, 288000,63360, null,null, null,63360,""],
    ["","보통인부","","인",0.07, null,null, 170200,11914, null,null, null,11914,""],
    ["","합  계","","",null, null,10720, null,75274, null,null, null,85994,""],
    ["","제3호표  철근 가공조립","SD400 D16","ton",null,null,null,null,null,null,null,null,null,""],
    ["","이형철근","SD400 D16","ton",1.03, 985000,1014550, null,null, null,null, null,1014550,"할증 3% 포함"],
    ["","결속선","#18","kg",5.5, 2100,11550, null,null, null,null, null,11550,""],
    ["","철근공","","인",5.60, null,null, 264300,1480080, null,null, null,1480080,""],
    ["","보통인부","","인",1.50, null,null, 170200,255300, null,null, null,255300,""],
    ["","합  계","","",null, null,1026100, null,1735380, null,null, null,2751480,""],
    ["","제4호표  되메우기 및 다짐","인력다짐 포함","m3",null,null,null,null,null,null,null,null,null,""],
    ["","보통인부","","인",0.14, null,null, 170200,23828, null,null, null,23828,""],
    ["","다짐기(래머)","","hr",0.05, null,null, null,null, 12000,600, null,600,""],
    ["","합  계","","",null, null,null, null,23828, null,600, null,24428,""],
    ["","제5호표  강관비계 설치·해체","쌍줄 H≤31m","m2",null,null,null,null,null,null,null,null,null,""],
    ["","강관비계 자재손료","","m2",1.0, 3800,3800, null,null, null,null, null,3800,""],
    ["","비계공","","인",0.088, null,null, 290600,25573, null,null, null,25573,""],
    ["","보통인부","","인",0.044, null,null, 170200,7489, null,null, null,7489,""],
    ["","합  계","","",null, null,3800, null,33062, null,null, null,36862,""]
  ];

  const mat = [
    ["자재비 단가 근거자료 (견적 및 물가자료 대비표)"],
    ["자재명","규  격","단위","A사 견적","B사 견적","C사 견적","물가자료","적용단가","비고"],
    ["레미콘","25-24-150","m3",92000,94500,93000,95300,92000,"최저가 적용"],
    ["이형철근","SD400 D16","ton",985000,920000,978000,1002000,985000,"A사 적용"],
    ["합판","12mm 코팅합판","m2",11500,11800,null,12200,11500,"최저가 적용"],
    ["각재","육송 90×90","m3",950000,null,null,null,950000,"단일 견적"],
    ["결속선","#18","kg",2100,2050,null,null,2100,""],
    ["강관비계 자재손료","쌍줄","m2",null,null,null,null,3800,"사내 기준단가"]
  ];

  const mk = (fname, kind, sheets) => ({
    id: uid(), fname, size: 0, kind, redCount: 0,
    sheets: sheets.map(([nm, aoa]) => makeSheet(nm, aoa, kind, null))
  });
  return [
    mk("01_설계변경내역서_램프부옹벽.xlsx", "boq",
       [["갑지(원가계산서)", cover], ["설계변경 대비표", cmp], ["변경내역서", boq]]),
    mk("02_일위대가표.xlsx", "uprice", [["일위대가", up]]),
    mk("03_자재비근거자료_견적대비표.xlsx", "mat", [["자재대비표", mat]])
  ];
}
const DEMO_META = {
  project: "○○ 물류센터 신축공사",
  vendor: "대한종합건설(주)",
  docno: "실정-2026-047",
  recv: "2026-11-28",
  trade: "철근콘크리트 / 가설",
  reviewer: "공무팀 / 검토자",
  reason: "지하주차장 램프부 토압 재검토 결과 옹벽 두께 400mm → 500mm 변경 및 연장 12m 추가. 구조검토서(2026-11-20) 반영에 따른 수량 증가분 정산 요청.",
  ctype: "public",
  award: 87.75,
  gov: {
    org: "○○지방국토관리청",
    to: "대한종합건설(주) 대표이사",
    via: "",
    subject: "○○ 물류센터 신축공사 설계변경 실정보고 검토결과 통보",
    signer: "○ ○ 건 설 사 업 소 장",
    drafter: "주임 ○○○",
    checker: "공사과장 ○○○",
    approver: "건설사업소장",
    coop: "회계과장",
    sno: "공사과-2026-1184",
    open: "부분공개(제5호·제7호)",
    addr: "○○시 ○○구 ○○대로 123",
    tel: "000-0000-0000 / 000-0000-0001",
    mail: "review@example.go.kr"
  }
};
