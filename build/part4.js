/* ════════════════════════════════════════════════════════════════
   화면 · 검토자 기입 · 보고서 · 이벤트
   ════════════════════════════════════════════════════════════════ */

const el = id => document.getElementById(id);
const state = {
  files: [], result: null, sheetSel: 0, filter: "all", stdTab: "pumsem", demo: false, chgOpen: false,
  doc: { opinion:"", actions:"", notes:{}, biz:{}, cost:{}, auto:{} }
};
const FRESH_DOC = () => ({ opinion:"", actions:"", notes:{}, biz:{}, cost:{}, auto:{} });
/* 검토결과에서 자동으로 만들어 넣는 칸 */
const AUTO_FIELDS = ["b_subject","b_abs","b_rel","b_owner","b_date","b_items","b_plan","b_attach"];

function toast(msg){
  const t = el("toast");
  t.textContent = msg;
  t.classList.add("on");
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.remove("on"), 2800);
}
function cfgNow(){
  return {
    tol: num(el("f_tol").value) || 0,
    qtol: (num(el("f_qtol").value) || 0) / 100,
    mtol: (num(el("f_mtol").value) || 0) / 100,
    award: (num(el("f_award").value) || 100) / 100,
    ctype: el("f_ctype").value,
    newrule: el("f_newrule").value,
    round: el("f_round").value
  };
}
const dd = v => v == null ? "-" : (v > 0 ? "+" : "△") + fmt(Math.abs(Math.round(v)));
const ddCls = v => v == null ? "n" : v > 0 ? "up" : v < 0 ? "dn" : "n";

/* ───────── 검토자 기입 저장 ───────── */
function docKey(){ return "sjb-doc-" + ((el("f_docno").value || "default").trim()); }
function saveDoc(){ try{ localStorage.setItem(docKey(), JSON.stringify(state.doc)); }catch(e){} }
function loadDoc(){
  try{
    const raw = localStorage.getItem(docKey());
    state.doc = raw ? JSON.parse(raw) : FRESH_DOC();
  }catch(e){ state.doc = FRESH_DOC(); }
  if(!state.doc.notes) state.doc.notes = {};
  if(!state.doc.auto){
    /* 자동기입 표시가 없던 예전 저장본 — 자동 문안은 새 검토결과로 다시 쓰게 한다 */
    state.doc.auto = {};
    const b = state.doc.biz || {}, c = state.doc.cost || {};
    AUTO_FIELDS.forEach(k => { if(b[k] != null) state.doc.auto[k] = b[k]; });
    if(c.dogup) ["o","c"].forEach(sd => { if(c.dogup[sd] != null) state.doc.auto["cost.dogup." + sd] = c.dogup[sd]; });
  }
  if(typeof state.doc.opinion !== "string") state.doc.opinion = "";
  if(typeof state.doc.actions !== "string") state.doc.actions = "";
}
function noteOf(f){
  const n = state.doc.notes;
  if(!n[f.key]) n[f.key] = { judge:"", opinion:"", action:"", due:"", owner:"" };
  if(n[f.key].adj !== undefined) delete n[f.key].adj;
  return n[f.key];
}
function judgeCounts(R){
  const c = { "":0, fix:0, part:0, drop:0, hold:0 };
  R.findings.forEach(f => { const j = noteOf(f).judge || ""; c[j] = (c[j]||0) + 1; });
  return c;
}

/* ───────── 탭 ───────── */
function showView(v){
  document.querySelectorAll(".tab").forEach(t => t.setAttribute("aria-selected", String(t.dataset.view === v)));
  document.querySelectorAll(".view").forEach(s => s.classList.toggle("on", s.id === "view-" + v));
  if(v === "data") renderData();
  if(v === "std") renderStd();
  if(v === "report") renderReport();
  window.scrollTo({ top: 0, behavior: "instant" });
}
document.querySelectorAll(".tab").forEach(t => t.addEventListener("click", () => showView(t.dataset.view)));

/* ───────── 1. 접수 화면 ───────── */
function renderFiles(){
  const box = el("fileList");
  box.innerHTML = "";
  if(!state.files.length){
    el("loadState").textContent = "접수된 파일 없음";
  }else{
    const rows = state.files.reduce((a,f)=> a + f.sheets.reduce((b,s)=> b + s.records.length, 0), 0);
    const red = state.files.reduce((a,f)=> a + (f.redCount||0), 0);
    el("loadState").textContent = `${state.files.length}개 파일 · ${rows}행 인식` +
      (red ? ` · 붉은색 표기 ${red}셀` : "") + (state.demo ? " · 예시 데이터" : "");
  }
  state.files.forEach(f => {
    const d = document.createElement("div");
    d.className = "fileitem";
    const rows = f.sheets.reduce((b,s)=> b + s.records.length, 0);
    d.innerHTML =
      `<div class="ico">XLS</div>
       <div class="meta">
         <div class="nm">${esc(f.fname)}</div>
         <div class="dt">${f.sheets.map(s=>esc(s.name)).join(", ")} · ${rows}행${f.redCount?` · <span style="color:var(--up);font-weight:700">붉은색 ${f.redCount}셀</span>`:""}</div>
       </div>
       <select data-fid="${f.id}" aria-label="자료 종류"></select>
       <button class="btn sm ghost" data-del="${f.id}" type="button">삭제</button>`;
    const sel = d.querySelector("select");
    Object.entries(FILE_KINDS).forEach(([k,v]) => {
      const o = document.createElement("option");
      o.value = k; o.textContent = v; if(k === f.kind) o.selected = true;
      sel.appendChild(o);
    });
    sel.addEventListener("change", () => {
      f.kind = sel.value;
      f.sheets.forEach(s => s.kind = sel.value);
      renderDocCheck();
      if(state.result){ rerun(); toast("자료 종류를 바꿔 다시 검토했습니다."); }
    });
    d.querySelector("[data-del]").addEventListener("click", () => {
      const had = !!state.result;
      state.files = state.files.filter(x => x.id !== f.id);
      renderFiles(); renderDocCheck();
      if(had){ rerun(); toast("파일을 지우고 다시 검토했습니다."); }
    });
    box.appendChild(d);
  });
  renderDocCheck();
}
function renderDocCheck(){
  const need = [
    {k:"cover", t:"갑지 — 공사원가계산서 (총공사금액)", req:true},
    {k:"boq", t:"내역서 · 설계변경 대비표 (당초·변경·증감)", req:true},
    {k:"unit", t:"단가산출서", req:false},
    {k:"uprice", t:"일위대가표", req:true},
    {k:"mat", t:"자재비 근거자료 (견적서·물가자료)", req:true},
    {k:"equip", t:"중기사용료 산출서", req:false}
  ];
  const have = new Set(state.files.map(f => f.kind));
  const coverIn = state.files.some(f =>
    f.kind === "cover" || ((f.kind === "boq" || f.kind === "cover") && f.sheets.some(s => isCoverSheet(s))));
  el("docCheck").innerHTML = need.map(n => {
    const ok = n.k === "cover" ? coverIn : have.has(n.k);
    const cls = ok ? "on" : (n.req ? "off" : "");
    return `<li><span class="mk ${cls}">${ok ? "✓" : (n.req ? "!" : "·")}</span>
      <span>${esc(n.t)}</span>
      <span class="spacer"></span>
      <span class="pill ${ok?"ok":(n.req?"crit":"flat")}">${ok ? "접수" : (n.req ? "미제출" : "선택")}</span></li>`;
  }).join("");
}

/* ───────── 2. 데이터 화면 ───────── */
const ROLE_LABEL = {
  name:"품명 · 비목", spec:"규격", unit:"단위", qty:"수량", ho:"호표", basis:"산출기초", note:"비고",
  oQty:"기존 수량", oP:"기존 단가", oA:"기존 금액",
  cQty:"변경 수량", cP:"변경 단가", cA:"변경 금액",
  dQty:"증감 수량", dA:"증감 금액",
  matP:"재료비 단가", matA:"재료비 금액", labP:"노무비 단가", labA:"노무비 금액",
  expP:"경비 단가", expA:"경비 금액", totP:"합계 단가", totA:"합계 금액", applied:"적용단가"
};
function allSheets(){
  const out = [];
  state.files.forEach(f => f.sheets.forEach(s => out.push({ f, s })));
  return out;
}
function renderData(){
  const list = allSheets();
  if(!list.length){
    el("sheetTabs").innerHTML = "";
    el("mapBox").innerHTML = "";
    el("dataBox").innerHTML = `<div class="empty">읽어들인 파일이 없습니다.</div>`;
    return;
  }
  if(state.sheetSel >= list.length) state.sheetSel = 0;
  el("sheetTabs").innerHTML = list.map((x,i) =>
    `<button class="sheet-tab" type="button" aria-pressed="${i===state.sheetSel}" data-i="${i}">${esc(x.f.fname)} · ${esc(x.s.name)}${x.s.redCount?` <span style="color:var(--up)">●</span>`:""}</button>`
  ).join("");
  el("sheetTabs").querySelectorAll("button").forEach(b =>
    b.addEventListener("click", () => { state.sheetSel = Number(b.dataset.i); renderData(); }));

  const { s } = list[state.sheetSel];
  const opts = (sel) => `<option value="">— 없음 —</option>` + s.labels.map((lb,j) =>
    `<option value="${j}" ${sel===j?"selected":""}>${j+1}. ${esc(lb || "(빈 머리글)")}</option>`).join("");

  const isCov = isCoverSheet(s);
  const isCmp = s.records.some(r => r.isCompare);
  el("mapBox").innerHTML =
    `<div class="note" style="margin-bottom:12px">머리글 ${s.headerAt >= 0 ? (s.headerAt+1) + "행" : "자동 인식 실패"} · 데이터 ${s.dataStart+1}행부터 · ${s.records.length}행 인식
      ${isCov ? " · <b>갑지(공사원가계산서)</b>로 인식" : isCmp ? " · <b>당초/변경/증감</b> 구조로 인식" : ""}
      ${s.redCount ? ` · <b style="color:var(--up)">붉은색 표기 ${s.redCount}셀</b>을 변경분으로 봅니다` : " · 붉은색 표기 없음"}</div>
     <div class="mapgrid">` +
      Object.keys(ROLE_LABEL).map(r =>
        `<div class="field"><label>${ROLE_LABEL[r]}</label><select data-role="${r}">${opts(s.map[r] == null ? "" : s.map[r])}</select></div>`
      ).join("") +
     `</div>`;
  el("mapBox").querySelectorAll("select").forEach(sel => sel.addEventListener("change", () => {
    const r = sel.dataset.role;
    if(sel.value === "") delete s.map[r]; else s.map[r] = Number(sel.value);
    rebuildRecords(s);
    renderData();
  }));

  const cols = isCov
    ? ["row","name","basis","oA","cA","dA"]
    : isCmp
      ? ["row","name","spec","unit","oQty","oP","oA","cQty","cP","cA","dQty","dA","note"]
      : ["row","name","spec","unit","qty","matP","matA","labP","labA","expP","expA","totP","totA","note"];
  const head = isCov
    ? ["행","비목","산출기초","기존","변경","증감"]
    : isCmp
      ? ["행","품명","규격","단위","기존수량","기존단가","기존금액","변경수량","변경단가","변경금액","증감수량","증감금액","비고"]
      : ["행","품명","규격","단위","수량","재료단가","재료금액","노무단가","노무금액","경비단가","경비금액","합계단가","합계금액","비고"];
  const qcols = new Set(["oQty","cQty","dQty","qty"]);
  const txt = new Set(["row","name","spec","unit","basis","note"]);
  const recs = s.records.slice(0, 160);
  el("dataBox").innerHTML =
    `<div class="tblwrap" style="margin-top:14px;max-height:520px;overflow-y:auto"><table class="data"><thead><tr>` +
    head.map((h,i) => `<th class="${txt.has(cols[i])?"":"n"}">${h}</th>`).join("") +
    `</tr></thead><tbody>` +
    recs.map(r => `<tr class="${r.isSum?"sum":""}">` + cols.map(c => {
      let v = r[c];
      const isn = !txt.has(c);
      if(qcols.has(c)) v = v == null ? "" : fmt3(v);
      else if(isn) v = v == null ? "" : fmt(v);
      const red = r.red && r.red[c] ? " redcell" : "";
      return `<td class="${isn?"n":""}${red}">${esc(v == null ? "" : v)}</td>`;
    }).join("") + `</tr>`).join("") +
    `</tbody></table></div>` +
    (s.records.length > 160 ? `<p class="small muted" style="margin-top:8px">앞 160행만 표시합니다. 검토는 전체 ${s.records.length}행을 대상으로 합니다.</p>` : "");
}

/* ───────── 3. 검토 결과 ───────── */
/* 자료가 바뀌면 검토결과와 보고서를 함께 다시 만든다 (화면 전환 없음) */
function rerun(){
  if(!state.files.length){
    state.result = null;
    el("tabCount").hidden = true;
    el("reviewBox").innerHTML = `<div class="card"><div class="empty">아직 검토를 실행하지 않았습니다.</div></div>`;
    renderData(); renderReport();
    return null;
  }
  loadDoc();
  loadBiz();
  state.result = runReview(state.files, cfgNow());
  bizAutoFill(state.result);
  loadBiz();
  renderReview();
  renderReport();
  const n = state.result.findings.length;
  el("tabCount").hidden = n === 0;
  el("tabCount").textContent = n;
  return state.result;
}
function doReview(){
  if(!state.files.length){ toast("먼저 파일을 올리거나 예시 데이터를 불러오세요."); return; }
  const R = rerun();
  showView("review");
  toast(`검토 완료 · 지적사항 ${R.findings.length}건`);
}
function autoOpinion(R){
  const a = R.amount, chg = R.chg, sv = R.sev, out = [];
  if(a.o != null && a.diff != null){
    out.push(`${a.basis} 기준 기존 ${won(a.o)}에서 변경 ${won(a.c)}으로 ${a.diff >= 0 ? "증액" : "감액"} ${won(Math.abs(a.diff))}(${pct(Math.abs(a.rate||0),2)}) 신청되었습니다.`);
  }else{
    out.push(`${a.basis} 기준 변경 금액은 ${won(a.c)}이며, 기존 금액이 제출되지 않아 증감액은 확인하지 못했습니다.`);
  }
  if(R.direct.o != null && R.direct.diff != null){
    out.push(`직접공사비는 기존 ${won(R.direct.o)} → 변경 ${won(R.direct.c)} (${R.direct.diff>=0?"증":"감"} ${won(Math.abs(R.direct.diff))}, ${pct(Math.abs(R.direct.rate||0),2)})입니다.`);
  }
  if(chg.has){
    out.push(`항목 구성은 신규 ${chg.counts.new||0}건, 증가 ${chg.counts.inc||0}건, 감소 ${chg.counts.dec||0}건, 삭제 ${chg.counts.del||0}건, 단가변경 ${chg.counts.upx||0}건입니다.`);
  }
  if(sv.crit) out.push(`중대 지적사항 ${sv.crit}건이 확인되었습니다. 금액 산정의 근거가 성립하지 않는 항목이 포함되어 있어 해당 부분의 정정이 필요합니다.`);
  if(sv.warn) out.push(`보완 지적사항 ${sv.warn}건은 근거자료 보완 또는 기준 단가·품 적용으로 해소 가능한 사항입니다.`);
  if(sv.minor) out.push(`경미 지적사항 ${sv.minor}건은 서류 기재 정리 수준의 사항입니다.`);
  if(!R.findings.length) out.push("검산 범위에서 지적할 사항이 확인되지 않았습니다.");
  out.push("지적사항 정정 후 갑지를 재작성하여 제출하면 변경 금액을 확정합니다.");
  return out.join("\n");
}
function autoActions(R){
  const byRule = {};
  R.findings.forEach(f => (byRule[f.rule] = byRule[f.rule] || []).push(f));
  const rec = [];
  if(R.sev.crit) rec.push("중대 지적사항 전 항목을 정정한 수정 내역서·일위대가표·갑지를 재제출할 것");
  if(byRule.R19) rec.push("갑지(공사원가계산서)의 산식과 내역서 합계를 일치시켜 재작성할 것");
  if(byRule.R20) rec.push("기존(당초) 금액과 변경 금액을 구분한 대비표를 제출할 것");
  if(byRule.R16) rec.push("설계변경 대비표의 증감 수량·금액을 수량산출서와 대조하여 정정할 것");
  if(byRule.R17) rec.push("신규비목의 일위대가(호표)와 자재비 근거를 제출할 것");
  if(byRule.R18) rec.push("기존 비목의 단가를 계약단가로 환원하거나 변경 근거를 제시할 것");
  if(byRule.R08) rec.push("자재비는 비교견적 3부 또는 공인 물가자료를 첨부하고 최저가 기준으로 적용할 것");
  if(byRule.R06) rec.push("표준품셈 초과 투입품은 작업조건 할증 근거를 서면으로 제시할 것");
  if(byRule.R10) rec.push("신규비목 단가에 계약 단가조건(낙찰률·협의단가)을 반영할 것");
  if(byRule.R11) rec.push("중복 계상 의심 항목의 작업범위를 도면·시방으로 특정하여 소명할 것");
  if(byRule.R14) rec.push("미제출 서류를 보완하여 접수할 것");
  rec.push("수정 제출본 접수 후 본 검토 지적사항의 해소 여부를 재확인한 뒤 설계변경 승인 절차를 진행할 것");
  return rec.join("\n");
}

/* 갑지 총괄표 */
function coverTableHTML(R){
  const cov = R.cov;
  if(!cov.has) return `<div class="empty">갑지(공사원가계산서)가 제출되지 않아 총공사금액을 확인할 수 없습니다.</div>`;
  const rows = cov.rows.map(r => {
    const d = r.d != null ? r.d : ((r.c||0) - (r.o||0));
    /* 재료비·노무비·경비는 큰주제, 순공사원가·공급가액·도급금액은 계 */
    const grp = ["mat","lab","exp"].includes(r.key);
    const sum = ["net","supply","total"].includes(r.key);
    const strong = grp || sum;
    return `<tr class="${sum?"sum":(grp?"grp":"")}">
      <td>${strong?"<b>":""}${esc(COVER_LABEL[r.key] || r.name)}${strong?"</b>":""}</td>
      <td class="muted">${esc(r.basis)}</td>
      <td class="base">${r.o==null?"-":fmt(r.o)}</td>
      <td class="chg">${strong?"<b>":""}${r.c==null?"-":fmt(r.c)}${strong?"</b>":""}</td>
      <td class="${ddCls(d)}">${dd(d)}</td>
    </tr>`;
  }).join("");
  return `<table class="data">
    <thead><tr><th>비목</th><th>산출기초</th><th class="base">기준금액 (당초)</th><th class="chg">변경금액</th><th class="n">증감</th></tr></thead>
    <tbody>${rows}</tbody></table>`;
}
/* 신규 비목인지 기존(계약) 비목인지 — 당초 물량·금액이 있으면 기존 */
const ORIG_PILL = { "신규":"new", "기존":"flat", "미상":"warn" };
function origOf(r){
  if(r.kind === "new") return "신규";
  if(r.kind === "listed") return "미상";
  if((r.oQty != null && r.oQty !== 0) || (r.oA != null && r.oA !== 0)) return "기존";
  if(r.redKind) return "기존";   /* 붉은색 표기분은 기존 내역의 변경분 */
  return "미상";
}
/* 항목별 증감 대비표 */

function chgTableHTML(R, cls){
  const chg = R.chg;
  if(!chg.has) return `<div class="empty">기존·변경 대비자료가 없어 증감 분석을 생략했습니다.</div>`;
  const red = chg.mode === "red";
  const rows = chg.rows.map(r => {
    const d = (r.dAFrom && r.dAFrom !== "none") ? r.dAEff
            : (r.dA != null ? r.dA : r.dACalc);
    return `<tr>
      <td class="c">${r.row}</td>
      <td>${esc(r.name)}${r.spec?`<br><span class="muted tiny">${esc(r.spec)}</span>`:""}</td>
      <td class="c">${esc(r.unit||"")}</td>
      <td class="c"><span class="pill ${ORIG_PILL[origOf(r)]}">${origOf(r)}</span></td>
      <td class="c"><span class="pill ${KIND_PILL[r.kind]}">${KIND_LABEL[r.kind]}</span></td>
      <td class="base">${r.oQty==null?"-":fmt3(r.oQty)}</td>
      <td class="base">${r.oA==null?"-":fmt(r.oA)}</td>
      <td class="chg">${r.cQty==null?"-":fmt3(r.cQty)}</td>
      <td class="chg">${r.cA==null?"-":fmt(r.cA)}</td>
      <td class="n">${r.dQtyCalc==null?"-":(r.dQtyCalc>0?"+":"")+fmt3(r.dQtyCalc)}</td>
      <td class="${ddCls(d)}">${dd(d)}</td>
    </tr>`;
  }).join("");
  return `<table class="${cls==null?"data":cls}">
    <thead><tr>
      <th>행</th><th>품명 · 규격</th><th>단위</th><th>품목</th><th>증감 구분</th>
      <th class="base">기준수량</th><th class="base">기준금액 (당초)</th>
      <th class="chg">변경수량</th><th class="chg">변경금액</th>
      <th class="n">증감수량</th><th class="n">증감금액</th>
    </tr></thead>
    <tbody>${rows}
    <tr class="sum"><td colspan="5" class="c"><b>합  계</b></td>
      <td class="base">-</td><td class="base"><b>${fmt(R.chg.oTotal)}</b></td>
      <td class="chg">-</td><td class="chg"><b>${fmt(R.chg.cTotal)}</b></td>
      <td class="n">-</td><td class="${ddCls(R.chg.diff)}"><b>${dd(R.chg.diff)}</b></td></tr>
    <tr class="sub"><td colspan="5" class="c">증액 계 (${R.chg.incCount||0}항목)</td>
      <td class="n" colspan="5">-</td><td class="up">${R.chg.incAmt?dd(R.chg.incAmt):"-"}</td></tr>
    <tr class="sub"><td colspan="5" class="c">감액 계 (${R.chg.decCount||0}항목)</td>
      <td class="n" colspan="5">-</td><td class="dn">${R.chg.decAmt?dd(R.chg.decAmt):"-"}</td></tr>
    </tbody></table>`;
}
function newItemTable(R){
  const rows = R.chg.rows.filter(r => r.kind === "new");
  if(!rows.length) return `<div class="lead">신규 계상 항목 없음</div>`;
  return `<table>
    <tr><th style="width:30px">연번</th><th>품명 · 규격</th><th style="width:40px">단위</th>
      <th style="width:66px">수량</th><th style="width:84px">단가</th><th style="width:94px">변경 금액</th>
      <th style="width:80px">산출근거</th></tr>
    ${rows.map((r,i) => `<tr><td class="c">${i+1}</td>
      <td>${esc(r.name)}${r.spec?` (${esc(r.spec)})`:""}</td>
      <td class="c">${esc(r.unit||"")}</td>
      <td class="n">${fmt3(r.cQty)}</td><td class="n">${fmt(r.cP)}</td><td class="n">${fmt(r.cA)}</td>
      <td class="c">${r._ho ? esc(r._ho.hoKey) : "없음"}</td></tr>`).join("")}
    <tr><td colspan="5" class="c"><b>계</b></td><td class="n"><b>${fmt(Math.round(R.chg.newAmt))}</b></td><td></td></tr>
  </table>`;
}

function renderReview(){
  const R = state.result;
  if(!R) return;
  const sv = R.sev, chg = R.chg, a = R.amount, dr = R.direct;
  const tot = Math.max(1, sv.crit + sv.warn + sv.minor);

  el("reviewBox").innerHTML = `
    <div class="verdict v-${R.vclass}" style="margin-bottom:16px">
      <div class="stamp">${esc(R.verdict)}</div>
      <div class="vtext">
        <h2>검토 결과</h2>
        <p>${esc(R.vnote)}</p>
      </div>
      <div style="min-width:190px">
        <div class="small muted">지적사항 ${R.findings.length}건</div>
        <div class="row" style="gap:6px;margin-top:5px">
          <span class="pill crit">중대 ${sv.crit}</span>
          <span class="pill warn">보완 ${sv.warn}</span>
          <span class="pill minor">경미 ${sv.minor}</span>
        </div>
        <div class="sevbar">
          <i style="width:${sv.crit/tot*100}%;background:var(--crit)"></i>
          <i style="width:${sv.warn/tot*100}%;background:var(--warn)"></i>
          <i style="width:${sv.minor/tot*100}%;background:var(--info)"></i>
        </div>
      </div>
    </div>

    <div class="tiles" style="margin-bottom:10px">
      <div class="tile"><div class="lb">기준금액 (당초 계약)</div><div class="vl">${a.o==null?"미제출":fmt(a.o)}</div><div class="sb">${esc(a.basis)}</div></div>
      <div class="tile chgtile"><div class="lb">변경금액 (설계변경 후)</div><div class="vl">${fmt(a.c)}</div><div class="sb">${esc(a.basis)}</div></div>
      <div class="tile"><div class="lb">증감액</div><div class="vl" style="color:var(--${a.diff==null?"muted":a.diff>=0?"up":"dn"})">${a.diff==null?"-":dd(a.diff)}</div><div class="sb">${a.rate==null?"기존 금액 없음":pct(a.rate,2)}</div></div>
      <div class="tile"><div class="lb">직접공사비</div><div class="vl">${dr.c==null?"-":fmt(dr.c)}</div><div class="sb">기존 ${dr.o==null?"-":fmt(dr.o)} · ${dr.diff==null?"-":dd(dr.diff)}</div></div>
      <div class="tile"><div class="lb">항목 구성</div><div class="vl">${chg.counts.new||0}<span style="font-size:13px"> 신규</span></div><div class="sb">증 ${chg.counts.inc||0} · 감 ${chg.counts.dec||0} · 삭제 ${chg.counts.del||0} · 단가 ${chg.counts.upx||0}</div></div>
    </div>
    <div class="note" style="margin-bottom:16px">
      금액은 <b>기존 · 변경 · 증감</b>만 표기합니다. 지적사항의 차액은 해당 항목에서 확인된 계산·기준 차이이며, 최종 금액은 정정 후 갑지 재작성으로 확정합니다.
      ${chg.mode === "red" ? `<br>이 자료는 <b style="color:var(--up)">붉은색 표기 ${R.redCount}셀</b>을 변경분으로 식별했습니다. 기존 금액이 없어 증감액은 산출하지 못했습니다.` : ""}
    </div>

    <div class="card" style="margin-bottom:16px">
      <div class="card-h"><h2>공사비 총괄 (갑지)</h2><span class="sub">${R.cov.has ? esc(R.cov.src) : "미제출"}</span></div>
      <div class="card-b"><div class="tblwrap">${coverTableHTML(R)}</div></div>
    </div>

    <div class="card" style="margin-bottom:16px">
      <div class="card-h"><h2>항목별 증감 대비</h2>
        <span class="sub">${chg.has ? (chg.mode==="red" ? "붉은색 표기 기준 · 변경 항목만" : chg.mode==="boqonly" ? "대비자료 없음 · 변경내역서 기재분 전량 반영" : (chg.vertical ? "당초 계약내역 대비 (세로형 양식)" : "당초 계약내역 대비")) : "대비자료 없음"}</span>
        ${chg.has ? `<span class="sub">· 신규 ${chg.counts.new||0} / 기존 ${chg.rows.length - (chg.counts.new||0)} · 증액 ${esc(dd(chg.incAmt||0))} · 감액 ${esc(dd(chg.decAmt||0))}</span>` : ""}
        <span class="spacer"></span>
        ${chg.has ? `<button class="btn sm ghost" id="btnChgToggle" type="button" aria-expanded="${state.chgOpen}">${state.chgOpen ? "숨기기" : "펼치기 (" + chg.rows.length + "행)"}</button>` : ""}
      </div>
      <div class="card-b" id="chgBody"${state.chgOpen ? "" : " hidden"}><div class="tblwrap">${state.chgOpen ? chgTableHTML(R) : ""}</div></div>
    </div>

    <div class="card" style="margin-bottom:16px">
      <div class="card-h"><h2>검토 항목별 결과</h2>
        <span class="sub">전체 ${R.rules.length}개 · 지적 ${R.rules.filter(r=>r.status==="hit").length} · 이상없음 ${R.rules.filter(r=>r.status==="pass").length} · 해당없음 ${R.rules.filter(r=>r.status==="skip").length}</span></div>
      <div class="card-b"><div class="rulegrid">` +
        R.rules.map(r => `<div class="ruleitem ${r.status}" title="${esc(r.id + " " + r.name + " — " + r.desc)}">
            <span class="dot"></span>
            <span class="rbody"><span class="rn">${r.id} ${esc(r.name)}</span>
            <span class="rd">${r.status==="hit" ? `지적 ${r.count}건` : r.status==="skip" ? "해당 자료 없음" : "이상 없음"}</span></span>
          </div>`).join("") +
      `</div></div>
    </div>

    <div class="card" style="margin-bottom:16px">
      <div class="card-h">
        <h2>지적사항</h2>
        <span class="sub" id="jdSum"></span>
        <span class="spacer"></span>
        <div class="filters" id="sevFilter">
          <button class="fbtn" data-f="all" aria-pressed="${state.filter==="all"}">전체 ${R.findings.length}</button>
          <button class="fbtn" data-f="crit" aria-pressed="${state.filter==="crit"}">중대 ${sv.crit}</button>
          <button class="fbtn" data-f="warn" aria-pressed="${state.filter==="warn"}">보완 ${sv.warn}</button>
          <button class="fbtn" data-f="minor" aria-pressed="${state.filter==="minor"}">경미 ${sv.minor}</button>
          <button class="fbtn" data-f="todo" aria-pressed="${state.filter==="todo"}">미검토</button>
        </div>
      </div>
      <div class="card-b"><div class="grid" id="findList" style="gap:10px"></div></div>
    </div>

    <div class="card">
      <div class="card-h"><h2>종합 검토의견 · 조치요구</h2><span class="sub">보고서 본문에 그대로 들어갑니다</span>
        <span class="spacer"></span>
        <button class="btn sm" id="btnAutoText" type="button">자동 문안으로 채우기</button>
      </div>
      <div class="card-b">
        <div class="grid" style="gap:12px">
          <div class="field"><label for="t_opinion">종합 검토의견 (줄바꿈 = 항목 구분)</label>
            <textarea id="t_opinion" style="min-height:120px"></textarea></div>
          <div class="field"><label for="t_actions">조치 요구사항 (한 줄에 한 건)</label>
            <textarea id="t_actions" style="min-height:120px"></textarea></div>
        </div>
      </div>
    </div>`;

  const chgBtn = el("btnChgToggle");
  if(chgBtn) chgBtn.addEventListener("click", () => { state.chgOpen = !state.chgOpen; renderReview(); });
  el("sevFilter").querySelectorAll(".fbtn").forEach(b => b.addEventListener("click", () => {
    state.filter = b.dataset.f;
    renderReview();
  }));
  el("t_opinion").value = state.doc.opinion || autoOpinion(R);
  el("t_actions").value = state.doc.actions || autoActions(R);
  el("t_opinion").addEventListener("input", e => { state.doc.opinion = e.target.value; saveDoc(); });
  el("t_actions").addEventListener("input", e => { state.doc.actions = e.target.value; saveDoc(); });
  el("btnAutoText").addEventListener("click", () => {
    state.doc.opinion = autoOpinion(R); state.doc.actions = autoActions(R);
    el("t_opinion").value = state.doc.opinion; el("t_actions").value = state.doc.actions;
    saveDoc(); renderReport(); toast("자동 문안으로 채웠습니다.");
  });
  renderFindings();
  updateJudgeSum();
}
function updateJudgeSum(){
  const R = state.result;
  if(!R || !el("jdSum")) return;
  const jc = judgeCounts(R);
  el("jdSum").textContent = `확정 ${jc.fix} · 일부 ${jc.part} · 철회 ${jc.drop} · 보류 ${jc.hold} · 미검토 ${jc[""]}`;
}
function renderFindings(){
  const R = state.result;
  const list = R.findings.filter(f =>
    state.filter === "all" ? true :
    state.filter === "todo" ? !noteOf(f).judge : f.sev === state.filter);
  const box = el("findList");
  if(!list.length){ box.innerHTML = `<div class="empty">해당 조건의 지적사항이 없습니다.</div>`; return; }

  box.innerHTML = list.map(f => {
    const n = noteOf(f);
    const j = JUDGE[n.judge || ""];
    return `
    <div class="finding s-${f.sev}" data-key="${esc(f.key)}">
      <div class="stripe"></div>
      <div class="fb">
        <div class="fh">
          <span class="pill ${f.sev}">${SEV_LABEL[f.sev]}</span>
          <span class="code">${f.no}. ${f.rule} · ${esc(f.cat)}</span>
          <h4>${esc(f.title)}</h4>
          <span class="jd ${j.c}" data-jd>${j.t}</span>
          ${f.impact ? `<span class="amt">차액 ${fmt(Math.abs(Math.round(f.impact)))}원</span>` : ""}
        </div>
        <div class="loc">${esc(f.loc)}</div>
        <dl>
          <dt>확인내용</dt><dd>${esc(f.detail)}</dd>
          <dt>적용기준</dt><dd>${esc(f.basis)}</dd>
          <dt>조치요구</dt><dd>${esc(f.action)}</dd>
        </dl>
        <div class="entry">
          <h5>검토자 기입</h5>
          <div class="eg">
            <div><label>처리 결정</label>
              <select data-e="judge">
                <option value="" ${!n.judge?"selected":""}>미검토</option>
                <option value="fix" ${n.judge==="fix"?"selected":""}>지적 확정</option>
                <option value="part" ${n.judge==="part"?"selected":""}>일부 확정</option>
                <option value="drop" ${n.judge==="drop"?"selected":""}>지적 철회</option>
                <option value="hold" ${n.judge==="hold"?"selected":""}>보류 (자료 요구)</option>
              </select></div>
            <div><label>처리 기한</label><input type="date" data-e="due" value="${esc(n.due)}"></div>
            <div><label>담당</label><input type="text" data-e="owner" value="${esc(n.owner)}" placeholder="담당자 / 부서"></div>
            <div class="wide"><label>검토자 의견 (보고서에 지적별로 표기)</label>
              <textarea data-e="opinion" placeholder="예) 구조검토서상 작업조건 할증 사유 인정되지 않음. 품셈 기준품 적용 요구.">${esc(n.opinion)}</textarea></div>
            <div class="wide"><label>조치요구 수정</label>
              <textarea data-e="action" placeholder="${esc(f.action)}">${esc(n.action)}</textarea></div>
          </div>
        </div>
      </div>
    </div>`;
  }).join("");

  box.querySelectorAll(".finding").forEach(card => {
    const f = R.findings.find(x => x.key === card.dataset.key);
    if(!f) return;
    const n = noteOf(f);
    card.querySelectorAll("[data-e]").forEach(inp => {
      const fld = inp.dataset.e;
      const ev = (inp.tagName === "TEXTAREA" || inp.type === "text") ? "input" : "change";
      inp.addEventListener(ev, () => {
        n[fld] = inp.value;
        if(fld === "judge"){
          const j = JUDGE[n.judge || ""];
          const pill = card.querySelector("[data-jd]");
          pill.className = "jd " + j.c;
          pill.textContent = j.t;
          updateJudgeSum();
        }
        saveDoc();
        renderReport();
      });
    });
  });
}

/* ───────── 4. 보고서 ───────── */
function meta(){
  return {
    project: el("f_project").value || "(공사명 미입력)",
    vendor: el("f_vendor").value || "(협력사 미입력)",
    docno: el("f_docno").value || "-",
    recv: el("f_recv").value,
    rev: el("f_rev").value || todayISO(),
    trade: el("f_trade").value || "-",
    reviewer: el("f_reviewer").value || "-",
    reason: el("f_reason").value || "-",
    ctype: el("f_ctype").value === "public" ? "공공 (국가·지방계약법)" : "민간 도급 (계약서 조건)",
    award: el("f_award").value,
    newrule: el("f_newrule").options[el("f_newrule").selectedIndex].text,
    g: {
      org: el("g_org").value || "○○건설사업소",
      to: el("g_to").value || "(수신 미입력)",
      via: el("g_via").value,
      subject: el("g_subject").value || ((el("f_project").value || "본 공사") + " 설계변경 실정보고 검토결과 통보"),
      signer: el("g_signer").value || "○ ○ 건 설 사 업 소 장",
      drafter: el("g_drafter").value, checker: el("g_checker").value, approver: el("g_approver").value,
      coop: el("g_coop").value, sno: el("g_sno").value || "-",
      sdate: el("g_sdate").value || el("f_rev").value || todayISO(),
      open: el("g_open").value || "부분공개", addr: el("g_addr").value,
      tel: el("g_tel").value, mail: el("g_mail").value
    }
  };
}
function govDate(iso){
  if(!iso) return "";
  const p = String(iso).split("-");
  return p.length === 3 ? `${p[0]}. ${Number(p[1])}. ${Number(p[2])}.` : iso;
}
function findingsDetailTable(R){
  if(!R.findings.length) return `<div class="lead">지적사항 없음</div>`;
  return `<table>
    <tr><th style="width:30px">연번</th><th style="width:46px">등급</th><th style="width:46px">항목</th>
      <th>위치 및 내용</th><th style="width:60px">처리</th><th style="width:86px">차액(원)</th></tr>
    ${R.findings.map(f => {
      const n = noteOf(f);
      return `<tr>
        <td class="c">${f.no}</td><td class="c">${SEV_LABEL[f.sev]}</td><td class="c">${f.rule}</td>
        <td><b>${esc(f.title)}</b><br><span style="color:#555">${esc(f.loc)}</span><br>
          · 확인내용 : ${esc(f.detail)}<br>
          · 적용기준 : ${esc(f.basis)}<br>
          · 조치요구 : ${esc(n.action || f.action)}${n.opinion ? `<br>· 검토의견 : ${esc(n.opinion)}` : ""}${n.due ? `<br>· 처리기한 : ${esc(korDate(n.due))}${n.owner?` (담당 ${esc(n.owner)})`:""}` : ""}</td>
        <td class="c">${JUDGE[n.judge||""].t}</td>
        <td class="n">${f.impact ? fmt(Math.abs(Math.round(f.impact))) : "-"}</td>
      </tr>`;
    }).join("")}
  </table>`;
}
/* ───────── 업무보고(지자체 검토보고) ───────── */
const COST_ROWS = [
  {k:"dogup",  n:"도 급 공 사 비"},
  {k:"gwan",   n:"관 급 자 재 비"},
  {k:"pgm",    n:"폐기물처리용역비"},
  {k:"tech",   n:"재해예방기술지도비"}
];
function costState(){
  if(!state.doc.cost) state.doc.cost = {};
  COST_ROWS.forEach(r => { if(!state.doc.cost[r.k]) state.doc.cost[r.k] = { o:"", c:"" }; });
  return state.doc.cost;
}
function costTotals(){
  const c = costState();
  let o = 0, cc = 0, anyO = false, anyC = false;
  COST_ROWS.forEach(r => {
    const vo = num(c[r.k].o), vc = num(c[r.k].c);
    if(String(c[r.k].o).trim() !== ""){ o += vo; anyO = true; }
    if(String(c[r.k].c).trim() !== ""){ cc += vc; anyC = true; }
    else if(String(c[r.k].o).trim() !== ""){ cc += vo; }
  });
  return { o: anyO ? o : null, c: (anyO || anyC) ? cc : null, anyC };
}
function renderCostTable(){
  const tb = el("bizCostTable") && el("bizCostTable").querySelector("tbody");
  if(!tb) return;
  const c = costState(), t = costTotals();
  tb.innerHTML = COST_ROWS.map(r => {
    const vo = String(c[r.k].o).trim(), vc = String(c[r.k].c).trim();
    const d = (vo !== "" && vc !== "") ? num(vc) - num(vo) : null;
    return `<tr><td>${r.n}</td>
      <td class="n"><input class="editcell" style="width:132px" type="number" step="1" data-cost="${r.k}" data-f="o" value="${esc(vo)}"></td>
      <td class="n"><input class="editcell" style="width:132px" type="number" step="1" data-cost="${r.k}" data-f="c" value="${esc(vc)}"></td>
      <td class="${ddCls(d)}">${d == null ? "-" : dd(d)}</td></tr>`;
  }).join("") +
  `<tr class="sum"><td><b>총 공 사 비</b></td><td class="n"><b>${t.o == null ? "-" : fmt(t.o)}</b></td>
    <td class="n"><b>${t.c == null ? "-" : fmt(t.c)}</b></td>
    <td class="${ddCls(t.o == null || t.c == null ? null : t.c - t.o)}"><b>${t.o == null || t.c == null ? "-" : dd(t.c - t.o)}</b></td></tr>`;
  tb.querySelectorAll("[data-cost]").forEach(inp => inp.addEventListener("change", () => {
    costState()[inp.dataset.cost][inp.dataset.f] = inp.value;
    saveDoc(); renderCostTable(); renderReport();
  }));
}
/* 본문 줄의 증·감 · 변경값 색 입히기 */
function bizMark(line){
  let h = esc(line);
  h = h.replace(/(→\s*)([^()\[\]]*?)(?=\s*[(\[]|$)/g, (m, a, b) => b.trim() ? a + '<span class="nv">' + b + '</span>' : m);
  h = h.replace(/([(（\[【])\s*(증|신규|신설|추가)([^)）\]】]*)([)）\]】])/g, '<span class="amt">$1$2$3$4</span>');
  h = h.replace(/([(（\[【])\s*(감|삭제)([^)）\]】]*)([)）\]】])/g, '<span class="mn">$1$2$3$4</span>');
  h = h.replace(/^(\([^)]*\))/, '<b>$1</b>');
  return h;
}
function bizItemsHTML(txt){
  const blocks = String(txt || "").split(/\n\s*\n/).map(b => b.split("\n").filter(x => x.trim())).filter(b => b.length);
  if(!blocks.length) return `<p class="l1">❍ 기재된 검토의견이 없습니다.</p>`;
  return blocks.map(b => b.map((ln, i) => {
    const t = ln.trim();
    if(i === 0) return `<p class="l1">❍ ${bizMark(t)}</p>`;
    const m = t.match(/^[-▸▷►‣*·•]\s*(.*)$/);
    if(m) return `<p class="l2">▸ ${bizMark(m[1])}</p>`;
    if(/^[※*]/.test(t)) return `<p class="l2">${bizMark(t)}</p>`;
    return `<p class="l2">${bizMark(t)}</p>`;
  }).join("")).join("");
}
function bizLines(txt, mark){
  const ls = String(txt || "").split("\n").filter(x => x.trim());
  return ls.map(x => `<p class="l1">${mark} ${esc(x.trim())}</p>`).join("");
}
function pairs(txt){
  return String(txt || "").split("\n").map(l => l.trim()).filter(Boolean)
    .map(l => { const p = l.split("|"); return { a:(p[0]||"").trim(), b:(p[1]||"").trim() }; });
}
/* 주요 공종 증·감 표 */
function bizWorkTable(R){
  if(!R.chg.has || !R.chg.rows.length) return `<p class="l1">❍ 증·감 대비자료가 없습니다.</p>`;
  const rows = R.chg.rows.filter(r => r.kind !== "same");
  const sum = rows.reduce((a, r) => ({
    o: a.o + (r.oA || 0), c: a.c + (r.cA || 0), d: a.d + (r.dAEff || 0)
  }), { o:0, c:0, d:0 });
  const dcell = (v, f) => `<td class="${ddCls(v)}">${v == null ? "-" : (v > 0 ? "증) " : v < 0 ? "감) " : "") + f(Math.abs(v))}</td>`;
  return `<table class="wk">
    <tr><th rowspan="2">공            종</th><th rowspan="2" style="width:84px">규  격</th><th rowspan="2" style="width:30px">단위</th>
      <th colspan="3">수  량</th><th colspan="3">금  액 (원)</th><th rowspan="2" style="width:38px">비고</th></tr>
    <tr><th style="width:48px">당 초</th><th style="width:48px">변 경</th><th style="width:56px">증 · 감</th>
      <th style="width:70px">당 초</th><th style="width:70px">변 경</th><th style="width:76px">증 · 감</th></tr>
    ${rows.map(r => `<tr><td>${esc(r.name)}</td><td>${esc(r.spec||"")}</td><td class="c">${esc(r.unit||"")}</td>
        <td class="n">${r.oQty == null ? "-" : fmt3(r.oQty)}</td>
        <td class="n nv">${r.cQty == null ? "-" : fmt3(r.cQty)}</td>
        ${dcell(r.dQtyCalc, fmt3)}
        <td class="n">${r.oA == null ? "-" : fmt(Math.round(r.oA))}</td>
        <td class="n nv">${r.cA == null ? "-" : fmt(Math.round(r.cA))}</td>
        ${dcell(r.dAEff == null ? null : Math.round(r.dAEff), fmt)}
        <td class="c">${r.kind === "new" ? "신규" : r.kind === "del" ? "삭제" : r.kind === "upx" ? "단가" : ""}</td></tr>`).join("")}
    <tr class="tot"><th colspan="6">계</th>
      <td class="n">${fmt(Math.round(sum.o))}</td>
      <td class="n nv">${fmt(Math.round(sum.c))}</td>
      ${dcell(Math.round(sum.d), fmt)}
      <td></td></tr>
  </table>`;
}
function bizGwanTable(txt){
  const rows = String(txt || "").split("\n").map(l => l.trim()).filter(Boolean).map(l => l.split("|").map(x => x.trim()));
  if(!rows.length) return "";
  return `<h3 class="bz-sec"><span class="no">※</span>주요 관급자재 증·감 내역</h3>
  <table>
    <tr><th>품  명</th><th style="width:130px">규  격</th><th style="width:38px">단위</th>
      <th style="width:62px">당 초</th><th style="width:62px">변 경</th><th style="width:78px">증 · 감</th><th style="width:52px">비고</th></tr>
    ${rows.map(c => {
      const o = c[3] === "" || c[3] == null ? null : num(c[3]);
      const v = c[4] === "" || c[4] == null ? null : num(c[4]);
      const d = (o == null || v == null) ? null : v - o;
      return `<tr><td>${esc(c[0]||"")}</td><td>${esc(c[1]||"")}</td><td class="c">${esc(c[2]||"")}</td>
        <td class="n">${o == null ? "-" : fmt3(o)}</td><td class="n nv">${v == null ? "-" : fmt3(v)}</td>
        <td class="${ddCls(d)}">${d == null ? "-" : (d > 0 ? "증) " : d < 0 ? "감) " : "") + fmt3(Math.abs(d))}</td>
        <td class="c">${esc(c[5]||"")}</td></tr>`;
    }).join("")}
  </table>`;
}
function bizCostTableHTML(){
  const c = costState(), t = costTotals();
  const row = (nm, vo, vc) => {
    const o = String(vo).trim() === "" ? null : num(vo);
    const v = String(vc).trim() === "" ? null : num(vc);
    const d = (o == null || v == null) ? null : v - o;
    return `<tr><td class="c">${nm}</td><td class="n">${o == null ? "-" : fmt(o)}</td>
      <td class="n nv">${v == null ? (o == null ? "-" : fmt(o)) : fmt(v)}</td>
      <td class="${ddCls(d)}">${d == null || d === 0 ? "－" : (d > 0 ? "증) " : "감) ") + fmt(Math.abs(d))}</td><td></td></tr>`;
  };
  return `<table>
    <tr><th style="width:150px">구  분</th><th>당  초</th><th>변  경</th><th>증 · 감</th><th style="width:60px">비 고</th></tr>
    <tr class="sum"><td class="c"><b>총 공 사 비</b></td><td class="n"><b>${t.o == null ? "-" : fmt(t.o)}</b></td>
      <td class="n nv"><b>${t.c == null ? "-" : fmt(t.c)}</b></td>
      <td class="${ddCls(t.o == null || t.c == null ? null : t.c - t.o)}"><b>${t.o == null || t.c == null ? "-" : (t.c - t.o >= 0 ? "증) " : "감) ") + fmt(Math.abs(t.c - t.o))}</b></td><td></td></tr>
    ${COST_ROWS.map(r => row(r.n, c[r.k].o, c[r.k].c)).join("")}
  </table>
  <p style="font-size:10px;color:#555;margin-top:3px">(단위: 원)</p>`;
}
/* 검토결과로 채운 값은 기억해 두었다가, 검토자가 손대지 않았으면 새 결과로 갱신한다.
   손으로 고친 칸은 그대로 둔다. */
function autoSet(id, val){
  const n = el(id);
  if(!n) return;
  if(!state.doc.auto) state.doc.auto = {};
  const a = state.doc.auto, nv = val == null ? "" : String(val);
  const cur = String(n.value || "");
  if(cur.trim() === "" || cur === a[id]){ n.value = nv; a[id] = nv; }
}
function autoCost(k, side, val){
  const c = costState(), key = "cost." + k + "." + side;
  if(!state.doc.auto) state.doc.auto = {};
  const a = state.doc.auto, nv = val == null ? "" : String(Math.round(val));
  const cur = String(c[k][side] == null ? "" : c[k][side]);
  if(cur.trim() === "" || cur === a[key]){ c[k][side] = nv; a[key] = nv; }
}
/* 올린 자료(갑지·내역서)의 머리글에서 공사명을 찾는다 */
function guessProject(){
  for(const f of state.files){
    for(const sh of f.sheets){
      const lim = Math.min(16, sh.raw.length);
      for(let i = 0; i < lim; i++){
        const row = sh.raw[i] || [];
        for(let j = 0; j < row.length; j++){
          const t = String(row[j] == null ? "" : row[j]).replace(/\s+/g, " ").trim();
          if(!t || t.length > 60) continue;
          const mm = t.match(/^(?:공\s*사\s*명|사\s*업\s*명)\s*[:：]?\s*(.*)$/);
          if(!mm) continue;
          if(mm[1] && mm[1].trim()) return mm[1].trim();
          for(let k = j + 1; k < Math.min(row.length, j + 6); k++){
            const v = String(row[k] == null ? "" : row[k]).trim();
            if(v) return v.replace(/\s+/g, " ");
          }
        }
      }
    }
  }
  return "";
}
function bizAutoFill(R){
  if(!state.demo) autoSet("f_project", guessProject());
  const pj = (el("f_project").value || "").trim();
  const vd = (el("f_vendor").value || "").trim();
  const dn = (el("f_docno").value || "").trim();
  const m = meta();
  autoSet("b_subject", pj ? `실정보고 검토보고[${pj}]` : "");
  autoSet("b_abs", pj ? `우리 군에서 시행 중인 「${pj}」 관련 도급사 실정보고에 따른 검토보고임.` : "");
  autoSet("b_rel", (vd && dn) ? `※ ${vd} ${dn}(${govDate(m.recv)})호 관련` : "");
  autoSet("b_owner", vd);
  autoSet("b_date", m.rev);
  if(R && R.amount){
    autoCost("dogup", "o", R.amount.o);
    autoCost("dogup", "c", R.amount.c);
  }
  autoSet("b_items", R ? bizItemsDraft(R) : "");
  autoSet("b_plan",
    "상기 검토의견과 같이 도급자에게 실정보고 승인사항을 통보하고, 추후 실제 시공한대로 일괄 설계변경 하고자 함.");
  autoSet("b_attach", "도급사 실정보고 1부.\n변경설계도서 1식.");
  saveBiz(); saveDoc(); renderCostTable();
}
/* 예시 데이터로 채워둔 보고서 기재사항을 모두 비운다 */
function clearDemoDoc(){
  try{ localStorage.removeItem(docKey()); }catch(e){}
  ["f_project","f_vendor","f_docno","f_recv","f_trade","f_reason","f_reviewer"]
    .forEach(id => { if(el(id)) el(id).value = ""; });
  ["g_org","g_to","g_via","g_subject","g_signer","g_drafter","g_checker","g_approver",
   "g_coop","g_sno","g_addr","g_tel","g_mail"].forEach(id => { if(el(id)) el(id).value = ""; });
  BIZ_FIELDS.forEach(id => { if(el(id)) el(id).value = ""; });
  state.doc = FRESH_DOC();
  if(el("f_rev")) el("f_rev").value = todayISO();
  if(el("g_sdate")) el("g_sdate").value = todayISO();
  saveDoc();
  renderCostTable();
}
function bizItemsDraft(R){
  if(!R || !R.chg.has) return "";
  const u = r => r.unit || "";
  const grp = { new:[], inc:[], dec:[], del:[], upx:[] };
  R.chg.rows.forEach(r => { if(grp[r.kind]) grp[r.kind].push(r); });
  const line = r => `- ${r.name}${r.spec ? "(" + r.spec + ")" : ""} : 당초 ${r.oQty == null ? "-" : fmt3(r.oQty) + u(r)} → 변경 ${r.cQty == null ? "-" : fmt3(r.cQty) + u(r)}` +
    (r.kind === "new" ? " (신규)" : r.dQtyCalc == null ? "" : ` (${r.dQtyCalc > 0 ? "증" : "감"} ${fmt3(Math.abs(r.dQtyCalc))}${u(r)})`);
  const amt = rows => {
    const v = rows.reduce((a, r) => a + (r.dA != null ? r.dA : (r.dACalc || r.cA || 0)), 0);
    return v ? ` [${v > 0 ? "증" : "감"} ${fmt(Math.round(Math.abs(v) / 1000))}천원]` : "";
  };
  const out = [];
  if(grp.new.length) out.push(`(신규 반영) 현장 실정에 따라 설계에 없던 ${grp.new.length}개 항목의 신규 계상이 필요한 실정임.${amt(grp.new)}\n` + grp.new.map(line).join("\n"));
  if(grp.inc.length) out.push(`(물량 증가) 실 시공물량 확인 결과 ${grp.inc.length}개 항목의 수량 증가 반영이 필요함.${amt(grp.inc)}\n` + grp.inc.map(line).join("\n"));
  if(grp.dec.length) out.push(`(물량 감소) 현장 여건에 따라 ${grp.dec.length}개 항목의 수량 감소 반영이 필요함.${amt(grp.dec)}\n` + grp.dec.map(line).join("\n"));
  if(grp.del.length) out.push(`(설계 삭제) ${grp.del.length}개 항목은 시공이 무의미하여 삭제 반영이 필요함.${amt(grp.del)}\n` + grp.del.map(line).join("\n"));
  if(grp.upx.length) out.push(`(단가 변경) ${grp.upx.length}개 항목의 적용단가 변경분 검토가 필요함.\n` + grp.upx.map(line).join("\n"));
  if(R.findings.length) out.push(`(검토 지적사항) 제출 내역 검산 결과 총 ${R.findings.length}건(중대 ${R.sev.crit} · 보완 ${R.sev.warn} · 경미 ${R.sev.minor})의 정정·보완 사항이 확인되어 수정 제출이 필요함.\n` +
    R.findings.slice(0, 5).map(f => `- [${SEV_LABEL[f.sev]}] ${f.title} : ${f.loc}`).join("\n"));
  return out.join("\n\n");
}
const BIZ_FIELDS = ["b_regno","b_regdate","b_appdate","b_open","b_jg","b_signs","b_coop","b_subject","b_abs","b_rel",
  "b_pos","b_scale","b_period","b_rate","b_owner","b_items","b_gwan","b_plan","b_attach","b_date","b_dept","b_grade","b_writer"];
function saveBiz(){
  if(!state.doc.biz) state.doc.biz = {};
  BIZ_FIELDS.forEach(id => { if(el(id)) state.doc.biz[id] = el(id).value; });
  saveDoc();
}
function loadBiz(){
  const b = state.doc.biz || {};
  BIZ_FIELDS.forEach(id => { if(el(id) && b[id] != null) el(id).value = b[id]; });
  renderCostTable();
}
function reportBiz(R){
  const m = meta(), v = id => (el(id) ? el(id).value.trim() : "");
  const signs = pairs(v("b_signs"));
  const coop = pairs(v("b_coop"));
  const jg = v("b_jg") === "1";
  const cols = signs.length ? signs : [{a:"주무관",b:""},{a:"팀장",b:""},{a:"과장",b:""}];
  const RN = ["Ⅰ","Ⅱ","Ⅲ","Ⅳ","Ⅴ","Ⅵ","Ⅶ"];
  const ov = (k, val) => `<p class="l1">❍ <span class="k">${esc(k)}</span> : ${val}</p>`;
  let sn = 0;
  const sec = t => `<h3 class="bz-sec"><span class="no">${RN[sn++]}</span>${esc(t)}</h3>`;
  const attach = String(v("b_attach")).split("\n").map(x => x.trim()).filter(Boolean);
  const cost = costState(), ct = costTotals();

  return `
<div class="paper biz" id="paperDoc">
  <div class="bz-head">
    <table class="bz-reg">
      <tr><th>등록번호</th><td>${esc(v("b_regno") || "-")}</td></tr>
      <tr><th>등록일자</th><td>${esc(govDate(v("b_regdate")))}</td></tr>
      <tr><th>결재일자</th><td>${esc(govDate(v("b_appdate")))}</td></tr>
      <tr><th>공개여부</th><td>${esc(v("b_open") || "-")}</td></tr>
    </table>
    <div class="bz-name">업 무 보 고</div>
    <table class="bz-sign">
      <tr>${cols.map(c => `<th>${esc(c.a)}</th>`).join("")}</tr>
      ${jg ? `<tr>${cols.map((c, i) => `<td class="jg">${i === cols.length - 1 ? "전결 " + esc(govDate(v("b_appdate"))) : ""}</td>`).join("")}</tr>` : ""}
      <tr>${cols.map(c => `<td class="nm">${esc(c.b)}</td>`).join("")}</tr>
      ${coop.length ? `<tr class="cpr"><th>협조자</th><td class="cp" colspan="${Math.max(1, cols.length - 1)}">${coop.map(c => `${esc(c.a)} ${esc(c.b)}`).join("&nbsp;&nbsp;·&nbsp;&nbsp;")}</td></tr>` : ""}
    </table>
  </div>

  <div class="bz-subj"><span class="lb">제목</span><span class="cl">:</span><span>${esc(v("b_subject") || ("실정보고 검토보고[" + m.project + "]"))}</span></div>

  <div class="bz-abs">${esc(v("b_abs") || ("「" + m.project + "」 관련 도급사 실정보고에 따른 검토보고임."))}
    ${v("b_rel") ? `<span class="rel">${esc(v("b_rel"))}</span>` : ""}</div>

  ${sec("공사개요")}
  ${ov("공사명", esc(m.project))}
  ${v("b_pos") ? ov("위치", esc(v("b_pos"))) : ""}
  ${v("b_scale") ? ov("공사규모", esc(v("b_scale"))) : ""}
  ${ov("공사비", (ct.o == null ? "-" : "금" + fmt(ct.o) + "원") +
      (ct.o == null ? "" : `<span class="sub1">－ ` +
      COST_ROWS.filter(r => String(cost[r.k].o).trim() !== "")
        .map(r => `${r.n.replace(/\s/g, "")} ${fmt(num(cost[r.k].o))}`).join(", ") + `</span>`))}
  ${v("b_period") ? ov("공사기간", esc(v("b_period"))) : ""}
  ${ov("도급자", esc(v("b_owner") || m.vendor))}

  ${sec("현황 및 검토의견")}
  <p class="l1">❍ 본 공사는 ${esc(m.project)}로 ${v("b_rate") ? `현 공정률 ${esc(v("b_rate"))}임.` : "시행 중임."}</p>
  ${bizItemsHTML(v("b_items"))}

  ${sec("주요 공종 증·감 내역")}
  ${bizWorkTable(R)}
  ${bizGwanTable(v("b_gwan"))}

  ${sec("개략공사비 증·감 내역")}
  ${bizCostTableHTML()}

  ${sec("조치계획")}
  ${bizLines(v("b_plan"), "❍") || `<p class="l1">❍ 상기 검토의견과 같이 조치하고자 함.</p>`}

  ${attach.length ? `<div class="atc"><span class="lb">붙임</span><span>${
    attach.map((x, i) => `${attach.length > 1 ? (i + 1) + ". " : ""}${esc(x)}${i === attach.length - 1 ? "&nbsp;&nbsp;끝." : ""}`).join("<br>")
  }</span></div>` : ""}

  <div class="sgn">${esc(govDate(v("b_date") || m.rev))}&nbsp;&nbsp;&nbsp;${esc(v("b_dept") || "")}&nbsp;&nbsp;&nbsp;${esc(v("b_grade") || "")}&nbsp;&nbsp;&nbsp;${esc(v("b_writer") || m.reviewer)}</div>

  <div class="att-page">
    <h3>붙임. 공사비 총괄 대비표 (갑지)</h3>
    ${R.cov.has ? coverTableHTML(R).replace(' class="data"', '') : `<p class="l1">❍ 갑지(공사원가계산서)가 제출되지 않았습니다.</p>`}
  </div>
</div>`;
}

function reportPaper(){
  const R = state.result;
  if(!R) return `<div class="card"><div class="empty">검토를 먼저 실행하면 보고서가 만들어집니다.</div></div>`;
  const f = el("f_form").value;
  return f === "biz" ? reportBiz(R) : f === "gov" ? reportGov(R) : reportReview(R);
}
function reportGov(R){
  const m = meta(), g = m.g, chg = R.chg, sv = R.sev, a = R.amount, dr = R.direct;
  const opinion = (state.doc.opinion || autoOpinion(R)).split("\n").filter(x=>x.trim());
  const actions = (state.doc.actions || autoActions(R)).split("\n").filter(x=>x.trim());
  const top = R.findings.filter(f => f.sev !== "minor").slice(0, 6);
  const KO = ["가","나","다","라","마","바","사","아","자","차","카","타","파","하"];
  let i2 = 0;
  const it = () => KO[i2++] || "·";

  return `
<div class="paper gov" id="paperDoc">
  <div class="gv-org">${esc(g.org)}</div>
  <div class="gv-rule"></div>
  <div class="gv-line"><span class="lb">수신</span><span>${esc(g.to)}</span></div>
  <div class="gv-line"><span class="lb">(경유)</span><span>${esc(g.via)}</span></div>
  <div class="gv-ttl"><span class="lb">제목</span><span>${esc(g.subject)}</span></div>

  <div class="gv-body">
    <p class="d1">1. 관련 : ${esc(m.vendor)} ${esc(m.docno)}(${esc(govDate(m.recv))})</p>
    <p class="d1">2. 위 호로 제출된 설계변경 실정보고에 대하여 원가 검토를 실시한 결과를 다음과 같이 통보합니다.</p>
    <p class="d2">${it()}. 공 사 명 : ${esc(m.project)}</p>
    <p class="d2">${it()}. 공    종 : ${esc(m.trade)}</p>
    <p class="d2">${it()}. 변경사유 : ${esc(m.reason)}</p>
    <p class="d2">${it()}. 검토의견 : <b>${esc(R.verdict)}</b></p>
    <p class="d2">${it()}. 공 사 비 (${esc(a.basis)})</p>
    <p class="d3">1) 기존 금액 : ${a.o==null?"미제출":esc(fmt(a.o))+"원"}</p>
    <p class="d3">2) 변경 금액 : ${esc(fmt(a.c))}원</p>
    <p class="d3">3) 증 감 액 : ${a.diff==null?"기존 금액 미제출로 산출 불가":esc(dd(a.diff))+"원 ("+esc(pct(a.rate||0,2))+")"}</p>
    ${dr.c!=null?`<p class="d2">${it()}. 직접공사비 : 기존 ${dr.o==null?"-":esc(fmt(dr.o))}원 → 변경 ${esc(fmt(dr.c))}원${dr.diff!=null?` (${esc(dd(dr.diff))}원)`:""}</p>`:""}
    ${chg.has?`<p class="d2">${it()}. 항목 구성 : 신규 ${chg.counts.new||0}항목 ${esc(fmt(Math.round(chg.newAmt)))}원 / 증가 ${chg.counts.inc||0}항목 / 감소 ${chg.counts.dec||0}항목 / 삭제 ${chg.counts.del||0}항목 / 단가변경 ${chg.counts.upx||0}항목</p>`:""}
    <p class="d2">${it()}. 지적사항 : 총 ${R.findings.length}건 (중대 ${sv.crit} · 보완 ${sv.warn} · 경미 ${sv.minor})</p>
    ${top.map((f,i) => `<p class="d3">${i+1}) [${SEV_LABEL[f.sev]}] ${esc(f.title)} — ${esc(String(f.loc).split(" · ")[0])}${f.impact?` (차액 ${fmt(Math.abs(Math.round(f.impact)))}원)`:""}</p>`).join("")}
    ${R.findings.length > top.length ? `<p class="d3">${top.length+1}) 이하 ${R.findings.length - top.length}건은 붙임 제3호 참조</p>` : ""}
    <p class="d1">3. 종합 검토의견</p>
    ${opinion.map((o,i) => `<p class="d2">${KO[i]||"·"}. ${esc(o)}</p>`).join("")}
    <p class="d1">4. 조치 요구사항</p>
    ${actions.map((x,i) => `<p class="d2">${KO[i]||"·"}. ${esc(x)}</p>`).join("")}
    <p class="d1">5. 본 검토는 제출 전자문서의 검산 결과이며 현장 여건·도면·시방 확인을 대체하지 않습니다.
      적용 기준은 ${esc(STD_META.pumsem)} 및 ${esc(STD_META.wage)}입니다.</p>
  </div>

  <div class="gv-att"><span class="lb">붙임</span><span>
    1. 공사비 총괄 대비표(갑지) 1부.<br>
    2. 설계변경 증감 대비표 1부.<br>
    3. 지적사항 상세 내역 1부.<br>
    4. 신규비목 내역 및 적용 검토기준 1부.&nbsp;&nbsp;끝.
  </span></div>

  <div class="gv-signer">${esc(g.signer)}<span class="gv-seal">직인</span></div>

  <div class="gv-foot">
    <div class="r"><span><b>기안자</b> ${esc(g.drafter||"-")}</span><span><b>검토자</b> ${esc(g.checker||"-")}</span><span><b>결재권자</b> ${esc(g.approver||"-")}</span></div>
    <div class="r"><span><b>협조자</b> ${esc(g.coop||"-")}</span></div>
    <div class="r"><span><b>시행</b> ${esc(g.sno)} (${esc(govDate(g.sdate))})</span><span><b>접수</b></span></div>
    <div class="r"><span>${esc(g.addr||"")}</span><span>전화 ${esc(g.tel||"-")}</span><span>전자우편 ${esc(g.mail||"-")}</span><span>/ ${esc(g.open)}</span></div>
  </div>

  <div class="att-page">
    <h3>붙임 1. 공사비 총괄 대비표 (갑지)</h3>
    ${R.cov.has ? coverTableHTML(R).replace(' class="data"','') : `<div class="lead">갑지(공사원가계산서)가 제출되지 않았습니다.</div>`}
  </div>

  <div class="att-page">
    <h3>붙임 2. 설계변경 증감 대비표</h3>
    ${chgTableHTML(R, "")}
    <p style="font-size:10.5px;color:#555;margin-top:5px">※ 구분 : 신규(기존 없음) / 증가·감소(수량 변동) / 삭제(변경 없음) / 단가변경(수량 동일·단가 변동) / 수량·금액변경(붉은색 표기 기준) / 근거미상(대비자료 없이 변경내역서에만 기재)<br>※ 변경내역서에 기재된 항목은 증감 근거가 부족하더라도 제외하지 않고 증액·감액을 그대로 반영했으며, 근거 부족분은 지적사항에 별도 표기했습니다.</p>
  </div>

  <div class="att-page">
    <h3>붙임 3. 지적사항 상세 내역</h3>
    ${findingsDetailTable(R)}
  </div>

  <div class="att-page">
    <h3>붙임 4-1. 신규비목 내역</h3>
    ${chg.has ? newItemTable(R) : `<div class="lead">대비자료 없음</div>`}
    <h3 style="margin-top:16px">붙임 4-2. 적용 검토기준</h3>
    <table>
      <tr><th style="width:120px">품 셈</th><td>${esc(STD_META.pumsem)} — ${esc(STD_META.pumsemSrc)}</td></tr>
      <tr><th>노 임</th><td>${esc(STD_META.wage)} — ${esc(STD_META.wageSrc)}</td></tr>
      <tr><th>자재단가</th><td>${esc(STD_META.price)} — 비교견적 최저가 적용 원칙, 허용초과 ${esc(el("f_mtol").value)}%</td></tr>
      <tr><th>계약 조건</th><td>${esc(m.ctype)} · 낙찰률 ${esc(m.award)}% · 신규비목 ${esc(m.newrule)}</td></tr>
      <tr><th>검산 조건</th><td>허용오차 ${esc(el("f_tol").value)}원 · 품셈 허용편차 ${esc(el("f_qtol").value)}% · 끝수 ${el("f_round").options[el("f_round").selectedIndex].text}</td></tr>
      <tr><th>유의사항</th><td>${esc(STD_META.caution)}</td></tr>
    </table>
  </div>
</div>`;
}
function reportReview(R){
  const m = meta(), chg = R.chg, sv = R.sev, a = R.amount, dr = R.direct;
  const vcls = R.vclass === "crit" ? "c" : R.vclass === "warn" ? "w" : "o";
  const opinion = (state.doc.opinion || autoOpinion(R)).split("\n").filter(x=>x.trim());
  const actions = (state.doc.actions || autoActions(R)).split("\n").filter(x=>x.trim());
  const sevRow = (k) => `<tr><td class="c">${SEV_LABEL[k]}</td><td class="c">${sv[k]}건</td>
    <td class="n">${fmt(Math.round(R.findings.filter(f=>f.sev===k).reduce((x,f)=>x+Math.abs(f.impact||0),0)))}</td>
    <td>${esc(k==="crit"?"정정 전 승인 불가":k==="warn"?"근거 보완 또는 금액 조정":"서류 기재 정리")}</td></tr>`;

  return `
<div class="paper" id="paperDoc">
  <div class="doc-head">
    <div class="org">설 계 변 경 실 정 보 고</div>
    <h1>검 토 서</h1>
    <div class="sub">Design Change Request — Cost Review Report</div>
  </div>
  <div class="docno"><span>문서번호 : ${esc(m.docno)}</span><span>검토일 : ${esc(korDate(m.rev))}</span></div>
  <div class="stampbox">
    <div class="r"><div>작성</div><div>&nbsp;</div></div>
    <div class="r"><div>검토</div><div>&nbsp;</div></div>
    <div class="r"><div>승인</div><div>&nbsp;</div></div>
  </div>

  <h2 class="sec">1. 실정보고 개요</h2>
  <table>
    <tr><th style="width:110px">공 사 명</th><td colspan="3">${esc(m.project)}</td></tr>
    <tr><th>협 력 사</th><td>${esc(m.vendor)}</td><th style="width:110px">공 종</th><td>${esc(m.trade)}</td></tr>
    <tr><th>접 수 일</th><td>${esc(korDate(m.recv) || "-")}</td><th>검 토 자</th><td>${esc(m.reviewer)}</td></tr>
    <tr><th>계약 방식</th><td>${esc(m.ctype)}</td><th>낙찰률</th><td>${esc(m.award)}% · ${esc(m.newrule)}</td></tr>
    <tr><th>변경 사유</th><td colspan="3">${esc(m.reason)}</td></tr>
    <tr><th>접수 자료</th><td colspan="3">${state.files.map(f => esc(f.fname) + " (" + FILE_KINDS[f.kind] + ")").join(" · ") || "-"}</td></tr>
  </table>

  <h2 class="sec">2. 검토 결과</h2>
  <p style="text-align:center;margin:12px 0 14px"><span class="verd ${vcls}">${esc(R.verdict)}</span></p>
  <table>
    <tr><th style="width:130px">구 분</th><th class="base">기준금액 (원)</th><th class="chg">변경금액 (원)</th><th class="n">증감 (원)</th><th class="n">증감률</th></tr>
    <tr class="sum"><td class="c"><b>${esc(a.basis)}</b></td><td class="base">${a.o==null?"미제출":fmt(a.o)}</td>
      <td class="chg"><b>${fmt(a.c)}</b></td><td class="${ddCls(a.diff)}">${dd(a.diff)}</td>
      <td class="c">${a.rate==null?"-":pct(a.rate,2)}</td></tr>
    <tr class="grp"><td class="c">직접공사비</td><td class="base">${dr.o==null?"-":fmt(dr.o)}</td><td class="chg">${dr.c==null?"-":fmt(dr.c)}</td>
      <td class="${ddCls(dr.diff)}">${dd(dr.diff)}</td><td class="c">${dr.rate==null?"-":pct(dr.rate,2)}</td></tr>
  </table>
  <table style="margin-top:7px">
    <tr><th style="width:130px">지적사항</th><td>총 ${R.findings.length}건 — 중대 ${sv.crit} / 보완 ${sv.warn} / 경미 ${sv.minor}</td>
      <th style="width:100px">검토 항목</th><td>20개 중 ${R.rules.filter(r=>r.status==="hit").length}개 항목 지적</td></tr>
    <tr><th>항목 구성</th><td>신규 ${chg.counts.new||0} / 증가 ${chg.counts.inc||0} / 감소 ${chg.counts.dec||0} / 삭제 ${chg.counts.del||0} / 단가변경 ${chg.counts.upx||0}</td>
      <th>대사 현황</th><td>내역 ${R.counts.boq}행 · 호표 ${R.counts.hopyo}건 · 품셈 대사 ${R.counts.matchedHo}건</td></tr>
  </table>

  <h2 class="sec">3. 공사비 총괄 (갑지)</h2>
  ${R.cov.has ? coverTableHTML(R).replace(' class="data"','') : `<div class="lead">갑지(공사원가계산서)가 제출되지 않아 총공사금액을 확인할 수 없습니다. 직접공사비 기준으로만 검토했습니다.</div>`}

  <h2 class="sec">4. 항목별 증감 대비</h2>
  ${chgTableHTML(R, "")}

  <h2 class="sec">5. 적용 검토기준</h2>
  <table>
    <tr><th style="width:130px">품 셈</th><td>${esc(STD_META.pumsem)} — ${esc(STD_META.pumsemSrc)}</td></tr>
    <tr><th>노 임</th><td>${esc(STD_META.wage)} — ${esc(STD_META.wageSrc)}</td></tr>
    <tr><th>자재단가</th><td>${esc(STD_META.price)} — 비교견적 최저가 적용 원칙, 허용초과 ${esc(el("f_mtol").value)}%</td></tr>
    <tr><th>검산 조건</th><td>허용오차 ${esc(el("f_tol").value)}원 · 품셈 허용편차 ${esc(el("f_qtol").value)}% · 끝수 ${el("f_round").options[el("f_round").selectedIndex].text}</td></tr>
    <tr><th>유의사항</th><td>${esc(STD_META.caution)}</td></tr>
  </table>

  <h2 class="sec">6. 종합 검토의견</h2>
  <div class="lead">${opinion.map(o => `<p>${esc(o)}</p>`).join("")}</div>

  <h2 class="sec">7. 지적사항 총괄</h2>
  <table>
    <tr><th style="width:70px">등급</th><th style="width:70px">건수</th><th style="width:130px">차액 합계 (원)</th><th>처리 방향</th></tr>
    ${["crit","warn","minor"].map(sevRow).join("")}
  </table>
  <table style="margin-top:8px">
    <tr><th style="width:52px">항목</th><th>검토 내용</th><th style="width:60px">결과</th><th style="width:60px">건수</th></tr>
    ${R.rules.map(r => `<tr><td class="c">${r.id}</td><td>${esc(r.name)} — ${esc(r.desc)}</td>
      <td class="c">${r.status==="hit"?"지적":r.status==="skip"?"해당없음":"적정"}</td>
      <td class="c">${r.count||"-"}</td></tr>`).join("")}
  </table>

  <h2 class="sec">8. 지적사항 상세 및 검토자 의견</h2>
  ${findingsDetailTable(R)}

  <h2 class="sec">9. 신규비목 내역</h2>
  ${chg.has ? newItemTable(R) : `<div class="lead">대비자료 없음</div>`}

  <h2 class="sec">10. 결론 및 조치요구</h2>
  <div class="lead">
    <p>위 검토 결과 본 실정보고는 <b>${esc(R.verdict)}</b>으로 판단하며, 다음 사항의 조치를 요구합니다.</p>
    <ul class="rec">${actions.map(x => `<li>${esc(x)}</li>`).join("")}</ul>
  </div>

  <div class="sign">
    <div class="date">${esc(korDate(m.rev))}</div>
    <div class="who">
      <span>검토자 : ${esc(m.reviewer)} (인)</span>
      <span>공무팀장 : (인)</span>
      <span>현장소장 : (인)</span>
    </div>
  </div>
  <div class="fin">본 검토서는 제출된 전자문서를 기계 검산한 결과로, 현장 여건·도면·시방 확인을 대체하지 않습니다. 적용 품셈 및 노임 기준값은 공고 원문과 대조해 확정하시기 바랍니다.</div>
</div>`;
}
function renderReport(){
  const f = el("f_form").value;
  el("reportBox").innerHTML = reportPaper();
  el("govCard").style.display = f === "gov" ? "" : "none";
  el("bizCard").style.display = f === "biz" ? "" : "none";
}

/* ───────── 저장 ───────── */
const PRINT_CSS = `
body{margin:0;background:#f2f3f5;font-family:"함초롬바탕","맑은 고딕","Malgun Gothic",serif;color:#111}
.paper{background:#fff;max-width:19cm;margin:0 auto;padding:1.2cm 1.4cm 1.6cm;font-size:11pt;line-height:1.7}
.paper.gov{font-size:11pt;line-height:1.85}
.gv-org{text-align:center;font-size:19pt;font-weight:700;letter-spacing:.28em;margin:0 0 4px}
.gv-rule{border-bottom:1.6pt solid #111;margin:8px 0 14px}
.gv-line{display:flex;gap:12px;margin-bottom:3px}
.gv-line .lb,.gv-ttl .lb,.gv-att .lb{width:60px;flex:none;font-weight:700;letter-spacing:.3em}
.gv-ttl{font-weight:700;margin:4px 0 14px;display:flex;gap:12px}
.gv-body p{margin:0 0 4px}
.gv-body .d2{margin-left:17px}
.gv-body .d3{margin-left:34px}
.gv-att{margin:14px 0 0;display:flex;gap:12px}
.gv-signer{text-align:center;font-size:16pt;font-weight:700;letter-spacing:.22em;margin:26px 0 8px}
.gv-seal{display:inline-block;width:42px;height:42px;border:1pt solid #a52019;border-radius:50%;color:#a52019;font-size:8pt;line-height:42px;letter-spacing:0;font-weight:400}
.gv-foot{border-top:1.6pt solid #111;margin-top:18px;padding-top:6px;font-size:8.5pt;line-height:1.7;color:#333}
.gv-foot .r{display:flex;gap:14px;flex-wrap:wrap}
.doc-head{text-align:center;border-bottom:2.5pt solid #111;padding-bottom:12px;margin-bottom:6px}
.doc-head .org{font-size:9pt;letter-spacing:.3em;color:#555}
.doc-head h1{font-size:21pt;letter-spacing:.12em;margin:6px 0}
.doc-head .sub{font-size:8.5pt;color:#555}
.docno{display:flex;justify-content:space-between;font-size:8.5pt;color:#555;margin:6px 0 18px}
h2.sec{font-size:12pt;margin:20px 0 8px;padding-left:8px;border-left:3pt solid #1f4e79;color:#1f4e79}
h3{font-size:11.5pt;margin:0 0 8px}
table{border-collapse:collapse;width:100%;font-size:9pt;margin:0 0 6px}
th,td{border:0.5pt solid #9aa3ad;padding:3px 5px;vertical-align:middle}
th{background:#eef2f6;font-weight:700;text-align:center;color:#1f3a52}
td.n,th.n{text-align:right}
td.c{text-align:center}
td.up{color:#a52019;text-align:right}
td.dn{color:#1b5fa8;text-align:right}
td.muted{color:#555}
tr.sum td{background:#f4f6f8;font-weight:700}
.lead{border:0.5pt solid #9aa3ad;background:#f6f8fa;padding:10px 12px;margin-bottom:6px;font-size:10pt;line-height:1.7}
.stampbox{float:right;width:200px;border:0.5pt solid #9aa3ad;margin:0 0 10px 14px;font-size:8.5pt;text-align:center}
.stampbox .r{display:grid;grid-template-columns:48px 1fr}
.stampbox .r > div{border-bottom:0.5pt solid #9aa3ad;padding:3px}
.stampbox .r > div:first-child{border-right:0.5pt solid #9aa3ad;background:#eef2f6;font-weight:700}
.sign{margin-top:28px;text-align:center;font-size:10.5pt;line-height:2}
.sign .date{letter-spacing:.1em;margin-bottom:12px}
.sign .who{display:flex;justify-content:center;gap:30px;flex-wrap:wrap}
.sign .who span{border-bottom:0.5pt solid #111;min-width:140px;display:inline-block;padding:0 6px 2px}
.fin{border-top:0.5pt solid #c4ccd4;margin-top:10px;padding-top:6px;font-size:8pt;color:#666}
.verd{display:inline-block;border:2pt solid currentColor;padding:4px 14px;font-size:14pt;font-weight:700;letter-spacing:.1em}
.verd.c{color:#a52019}.verd.w{color:#9a6208}.verd.o{color:#136f4f}
.att-page{border-top:0.5pt dashed #9aa3ad;margin-top:24px;padding-top:16px;page-break-before:always}
.paper.biz{font-size:11pt;line-height:1.75}
.paper.biz .bz-head{display:grid;grid-template-columns:minmax(3.6cm,1.15fr) minmax(3cm,1.1fr) minmax(5cm,1.75fr);align-items:stretch;gap:0.25cm;margin-bottom:0.45cm}
.paper.biz .bz-reg{width:100%;border-collapse:collapse;table-layout:fixed;font-size:7.5pt}
.paper.biz .bz-reg th,.paper.biz .bz-reg td{border:0.5pt solid #111;padding:0 2pt;text-align:center;vertical-align:middle;overflow:hidden}
.paper.biz .bz-reg th{background:#eef2f6;width:40%;font-weight:400;letter-spacing:0}
.paper.biz .bz-name{min-width:0;display:flex;align-items:center;justify-content:center;white-space:nowrap;font-size:20pt;font-weight:700;letter-spacing:.09em;line-height:1}
.paper.biz .bz-sign{width:100%;border-collapse:collapse;table-layout:fixed;font-size:7.5pt}
.paper.biz .bz-sign th,.paper.biz .bz-sign td{border:0.5pt solid #111;padding:0 1pt;text-align:center;vertical-align:middle;overflow:hidden;white-space:nowrap}
.paper.biz .bz-sign th{background:#fff;font-weight:400;letter-spacing:0;white-space:normal;word-break:keep-all;font-size:8pt;line-height:1.1}
.paper.biz .bz-sign td.nm{font-weight:700;font-size:9pt;vertical-align:bottom;padding-bottom:2pt}
.paper.biz .bz-sign td.jg{font-size:6.5pt;text-align:right;border-bottom:0;padding:0 2pt;letter-spacing:-0.01em}
.paper.biz .bz-sign td.cp{text-align:left;font-weight:700;font-size:6.5pt;white-space:normal}
.paper.biz .bz-subj{border-top:1.5pt solid #111;border-bottom:1.5pt solid #111;padding:5px 2px;margin:0 0 12px;font-size:14pt;font-weight:700}
.paper.biz .bz-subj .lb{letter-spacing:.5em;margin-right:8px}
.paper.biz .bz-abs{background:#eef3fb;border:0.5pt solid #c9d6ea;padding:7px 10px;margin:0 0 15px;font-size:10.5pt;line-height:1.7}
.paper.biz .bz-abs .rel{display:block;text-align:right;font-size:9pt;margin-top:2px}
.paper.biz h3.bz-sec{display:flex;align-items:center;gap:7px;font-size:12.5pt;margin:17px 0 7px}
.paper.biz h3.bz-sec .no{display:inline-block;width:17px;height:17px;line-height:17px;text-align:center;background:#1f4e79;color:#fff;font-size:8.5pt;flex:none}
.paper.biz p.l1{margin:0 0 3px;text-indent:-15px;padding-left:15px}
.paper.biz p.l2{margin:0 0 3px 16px;text-indent:-14px;padding-left:14px}
.paper.biz p.l3{margin:0 0 3px 32px;text-indent:-12px;padding-left:12px}
.paper.biz .nv{color:#a52019;font-weight:700}
.paper.biz .mn{color:#1b5fa8;font-weight:700}
.paper.biz .amt{color:#a52019;font-weight:700}
.paper.biz table{font-size:8.5pt}
.paper.biz td.nv{color:#a52019;text-align:right}
.paper.biz table.wk{font-size:7.5pt;table-layout:fixed}
.paper.biz table.wk th,.paper.biz table.wk td{padding:1.5pt 2pt;word-break:keep-all}
.paper.biz table.wk td:first-child{word-break:break-all}
.paper.biz table.wk tr.tot th{background:#e7ecf1;text-align:center}
.paper.biz table.wk tr.tot td{font-weight:700;background:#f4f6f8}
.paper.biz .sgn{text-align:center;font-size:13pt;letter-spacing:.12em;margin-top:24px}
.paper.biz .atc{margin-top:15px;display:flex;gap:10px}
.paper.biz .atc .lb{flex:none;letter-spacing:.4em;font-weight:700}
.paper.biz .bz-subj{display:flex;align-items:baseline}
.paper.biz .bz-subj .lb{width:52px;flex:none;text-align:justify;text-align-last:justify;letter-spacing:normal}
.paper.biz .bz-subj .cl{flex:none;width:13px;text-align:center}
.paper.biz .k{display:inline-block;width:62px;text-align:justify;text-align-last:justify}
.paper.biz .sub1{display:block;margin-left:84px;font-size:9.5pt;text-indent:0;color:#333}
.paper.biz .bz-reg{height:64pt}
.paper.biz .bz-reg th,.paper.biz .bz-reg td{height:16pt}
.paper.biz .bz-sign{height:64pt}
.paper.biz .bz-sign th{height:13pt}
.paper.biz .bz-sign td.jg{height:9pt}
.paper.biz .bz-sign tr.cpr th,.paper.biz .bz-sign td.cp{height:12pt}
.paper.biz .bz-name{display:flex;align-items:center;justify-content:center}
td.nv{color:#a52019;text-align:right;font-weight:700}
.pill{display:inline-block;padding:1px 6px;border:0.5pt solid #9aa3ad;border-radius:8px;font-size:8pt}
.tiny{font-size:8pt;color:#666}
ul.rec{margin:4px 0 0;padding-left:18px}
@media print{body{background:#fff}.paper{max-width:none;margin:0;padding:0}@page{size:A4;margin:20mm 20mm 15mm 20mm}}`;

function paperDocHTML(forWord, autoPrint){
  const p = el("paperDoc");
  if(!p) return "";
  const m = meta();
  const head = forWord
    ? `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40"><head><meta charset="utf-8">
<meta name="ProgId" content="Word.Document"><meta name="Generator" content="Microsoft Word 15">
<!--[if gte mso 9]><xml><w:WordDocument><w:View>Print</w:View><w:Zoom>100</w:Zoom></w:WordDocument></xml><![endif]-->`
    : `<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8">`;
  const dt = el("f_form").value === "biz"
    ? (el("b_subject").value.trim() || "실정보고 검토보고")
    : (m.g.subject || "설계변경 실정보고 검토");
  return `${head}<title>${esc(dt)}</title>
<style>${PRINT_CSS}</style></head><body>${p.outerHTML}${
  autoPrint ? '<scr' + 'ipt>window.onload=function(){setTimeout(function(){window.print();},350);};</scr' + 'ipt>' : ""
}</body></html>`;
}
async function getDownloads(){
  try{
    if(!window.claude || typeof window.claude.use !== "function") return null;
    return await window.claude.use("downloads");
  }catch(e){ return null; }
}
function copyText(t){
  try{ navigator.clipboard.writeText(t); return true; }catch(e){ return false; }
}
async function saveFile(filename, text, mime){
  const dl = await getDownloads();
  if(dl){
    try{
      await dl.save({ filename, data: new Blob([text], { type: mime || "text/plain;charset=utf-8" }) });
      toast("저장했습니다 · " + filename);
      return;
    }catch(e){
      const code = (e && e.code) || "unavailable";
      if(code === "declined"){ toast("저장을 취소하셨습니다."); return; }
      if(copyText(text)){ toast((DL_MSG[code] || "저장하지 못했습니다.") + " 내용을 클립보드에 복사했습니다. (" + code + ")"); return; }
      toast((DL_MSG[code] || "저장하지 못했습니다.") + " (" + code + ")");
      return;
    }
  }
  if(copyText(text)) toast("이 화면에서는 파일 저장을 지원하지 않아 내용을 클립보드에 복사했습니다.");
  else toast("파일 저장과 복사 모두 거절되었습니다.");
}
function safeName(s){ return String(s||"보고서").replace(/[\\/:*?"<>|]/g,"").trim() || "보고서"; }
function findingsCSV(){
  const R = state.result;
  if(!R) return "";
  const q = v => '"' + String(v == null ? "" : v).replace(/"/g,'""') + '"';
  const lines = [];
  const a = R.amount, dr = R.direct;
  lines.push(["구분","기존 금액","변경 금액","증감","증감률"].map(q).join(","));
  lines.push([a.basis, a.o, a.c, a.diff, a.rate == null ? "" : a.rate.toFixed(2)+"%"].map(q).join(","));
  lines.push(["직접공사비", dr.o, dr.c, dr.diff, dr.rate == null ? "" : dr.rate.toFixed(2)+"%"].map(q).join(","));
  lines.push("");
  lines.push(["연번","등급","검토항목","분류","제목","위치","확인내용","적용기준","조치요구","차액(원)","처리결정","검토자 의견","처리기한","담당"].map(q).join(","));
  R.findings.forEach(f => {
    const n = noteOf(f);
    lines.push([
      f.no, SEV_LABEL[f.sev], f.rule, f.cat, f.title, f.loc, f.detail, f.basis, n.action || f.action,
      f.impact ? Math.round(f.impact) : 0, JUDGE[n.judge||""].t, n.opinion, n.due, n.owner
    ].map(q).join(","));
  });
  if(R.chg.has){
    lines.push("");
    lines.push(["행","품명","규격","단위","구분","기존수량","기존단가","기존금액","변경수량","변경단가","변경금액","증감수량","증감금액","산출근거"].map(q).join(","));
    R.chg.rows.forEach(r => lines.push([
      r.row, r.name, r.spec, r.unit, KIND_LABEL[r.kind],
      r.oQty, r.oP, r.oA, r.cQty, r.cP, r.cA,
      r.dQtyCalc, (r.dA != null ? r.dA : r.dACalc), r._ho ? r._ho.hoKey : ""
    ].map(q).join(",")));
  }
  if(R.cov.has){
    lines.push("");
    lines.push(["갑지 비목","산출기초","기존 금액","변경 금액","증감"].map(q).join(","));
    R.cov.rows.forEach(r => lines.push([r.group || r.name, r.basis, r.o, r.c,
      r.d != null ? r.d : ((r.c||0)-(r.o||0))].map(q).join(",")));
  }
  return "﻿" + lines.join("\r\n");
}

/* ───────── 5. 기준 데이터 ───────── */
const DB_TABS = [
  {k:"pumsem", t:"표준품셈"}, {k:"wage", t:"노임단가"},
  {k:"loss", t:"재료 할증률"}, {k:"rates", t:"제비율"}
];
function renderStd(){
  el("dbNav").innerHTML = DB_TABS.map(t =>
    `<button class="sheet-tab" type="button" data-k="${t.k}" aria-pressed="${state.stdTab===t.k}">${t.t}</button>`).join("");
  el("dbNav").querySelectorAll("button").forEach(b =>
    b.addEventListener("click", () => { state.stdTab = b.dataset.k; renderStd(); }));

  const q = norm(el("stdSearch").value || "");
  const box = el("stdBox");

  if(state.stdTab === "pumsem"){
    const rows = STD.pumsem.filter(p => !q || norm(p.name + p.spec + p.grp + p.code).includes(q));
    box.innerHTML = `<p class="small muted" style="margin-bottom:8px">${esc(STD_META.pumsem)} · ${esc(STD_META.pumsemSrc)} — 대표 항목 ${STD.pumsem.length}건 수록 (표시 ${rows.length}건)</p>
    <div class="tblwrap" style="max-height:560px;overflow-y:auto"><table class="data"><thead><tr>
      <th>코드</th><th>구분</th><th>품명</th><th>규격</th><th>단위</th><th>단위당 노무품 (인)</th><th>단위당 재료</th></tr></thead><tbody>` +
      rows.map(p => `<tr>
        <td>${esc(p.code)}</td><td>${esc(p.grp)}</td><td>${esc(p.name)}</td><td>${esc(p.spec)}</td><td>${esc(p.unit)}</td>
        <td>${Object.entries(p.labor||{}).map(([j,v]) =>
          `<span style="display:inline-flex;gap:5px;align-items:center;margin:0 9px 3px 0">${esc(j)}
           <input class="editcell num" style="width:66px" type="number" step="0.001" value="${v}" data-ps="${esc(p.code)}" data-job="${esc(j)}"></span>`).join("") || "-"}</td>
        <td>${(p.material||[]).map(mm => `${esc(mm.name)} ${fmt3(mm.qty)}${esc(mm.unit||"")}`).join(", ") || "-"}</td>
      </tr>`).join("") + `</tbody></table></div>`;
    box.querySelectorAll("[data-ps]").forEach(inp => inp.addEventListener("change", () => {
      const p = STD.pumsem.find(x => x.code === inp.dataset.ps);
      if(p){ p.labor[inp.dataset.job] = Number(inp.value) || 0; saveStd(); toast("품셈을 수정했습니다."); }
    }));

  }else if(state.stdTab === "wage"){
    const rows = STD.wage.filter(w => !q || norm(w.job).includes(q));
    box.innerHTML = `<p class="small muted" style="margin-bottom:8px">${esc(STD_META.wage)} · ${esc(STD_META.wageSrc)} — 공표자료 수치로 갱신해 사용하세요.</p>
    <div class="tblwrap" style="max-height:560px;overflow-y:auto"><table class="data"><thead><tr>
      <th>직종</th><th class="n">1일 노임 (원)</th><th>비고</th></tr></thead><tbody>` +
      rows.map(w => `<tr><td>${esc(w.job)}</td>
        <td class="n"><input class="editcell" type="number" step="100" value="${w.rate}" data-wage="${esc(w.job)}"></td>
        <td class="muted small">8시간 기준</td></tr>`).join("") + `</tbody></table></div>`;
    box.querySelectorAll("[data-wage]").forEach(inp => inp.addEventListener("change", () => {
      const w = STD.wage.find(x => x.job === inp.dataset.wage);
      if(w){ w.rate = Number(inp.value) || 0; saveStd(); toast("노임단가를 수정했습니다."); }
    }));

  }else if(state.stdTab === "loss"){
    const rows = STD.loss.filter(l => !q || norm(l.item).includes(q));
    box.innerHTML = `<p class="small muted" style="margin-bottom:8px">표준품셈 재료 할증률 — 적용 할증이 이 값을 넘으면 지적합니다.</p>
    <div class="tblwrap"><table class="data"><thead><tr><th>재료</th><th class="n">할증률 (%)</th></tr></thead><tbody>` +
      rows.map(l => `<tr><td>${esc(l.item)}</td>
        <td class="n"><input class="editcell" type="number" step="0.1" value="${l.rate}" data-loss="${esc(l.item)}"></td></tr>`).join("") +
      `</tbody></table></div>`;
    box.querySelectorAll("[data-loss]").forEach(inp => inp.addEventListener("change", () => {
      const l = STD.loss.find(x => x.item === inp.dataset.loss);
      if(l){ l.rate = Number(inp.value) || 0; saveStd(); toast("할증률을 수정했습니다."); }
    }));

  }else{
    box.innerHTML = `<p class="small muted" style="margin-bottom:8px">공사원가계산 제비율 — 갑지에 계상된 요율이 이 상한을 넘으면 지적합니다. 공사 종류·규모·기간에 따라 달라지므로 해당 현장 기준으로 고쳐 쓰세요.</p>
    <div class="tblwrap"><table class="data"><thead><tr>
      <th>비목</th><th>산정 기초</th><th class="n">적용 요율 (%)</th><th class="n">상한 (%)</th></tr></thead><tbody>` +
      STD.rates.filter(r => !q || norm(r.name + r.base).includes(q)).map(r => `<tr>
        <td>${esc(r.name)}</td><td class="muted">${esc(r.base)}</td>
        <td class="n"><input class="editcell" type="number" step="0.01" value="${r.rate}" data-rate="${esc(r.key)}" data-f="rate"></td>
        <td class="n"><input class="editcell" type="number" step="0.01" value="${r.cap}" data-rate="${esc(r.key)}" data-f="cap"></td>
      </tr>`).join("") + `</tbody></table></div>`;
    box.querySelectorAll("[data-rate]").forEach(inp => inp.addEventListener("change", () => {
      const r = STD.rates.find(x => x.key === inp.dataset.rate);
      if(r){ r[inp.dataset.f] = Number(inp.value) || 0; saveStd(); toast("제비율을 수정했습니다."); }
    }));
  }
}
async function importPumsem(file){
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type:"array" });
  const aoa = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header:1, raw:true, defval:null, blankrows:true });
  const sh = makeSheet(wb.SheetNames[0], aoa, "pumsem", null);
  const jobCol = sh.labels.findIndex(l => /직종|공종별인력|인력/.test(String(l||"")));
  const groups = {};
  let order = 0;
  sh.records.forEach(r => {
    if(!r.name || r.isSum) return;
    const job = jobCol >= 0 ? String(r.ref[jobCol] || "").trim() : "";
    const key = norm(r.name) + "|" + norm(r.spec) + "|" + norm(r.unit);
    if(!groups[key]) groups[key] = { code:"UP-" + (++order), grp:"업로드", name:r.name, spec:r.spec, unit:r.unit, labor:{}, material:[] };
    if(job && r.qty != null) groups[key].labor[job] = r.qty;
    else if(!job && isJob(r.name)) groups[key].labor[r.name] = r.qty;
  });
  const list = Object.values(groups).filter(g => Object.keys(g.labor).length);
  if(!list.length){ toast("품셈으로 읽을 수 있는 행이 없습니다. 품명·규격·단위·직종·품 열이 필요합니다."); return; }
  STD.pumsem = list.concat(STD.pumsem);
  saveStd(); renderStd();
  toast(`품셈 ${list.length}건을 추가했습니다.`);
}

/* ───────── 파일 입력 ───────── */
async function takeFiles(fl){
  const arr = Array.from(fl || []);
  if(!arr.length) return;
  let wasDemo = false;
  if(state.demo){            /* 예시 데이터 위에 실제 자료를 올리면 예시는 통째로 비운다 */
    state.files = [];
    state.result = null;
    el("tabCount").hidden = true;
    clearDemoDoc();
    state.demo = false;
    wasDemo = true;
  }
  let ok = 0, red = 0;
  for(const f of arr){
    try{
      const parsed = await readFileToSheets(f);
      state.files.push(parsed);
      red += parsed.redCount || 0;
      ok++;
    }catch(e){ toast(`${f.name} 을(를) 읽지 못했습니다. 엑셀 또는 CSV 파일인지 확인하세요.`); }
  }
  state.demo = false;
  renderFiles();
  if(wasDemo){ renderData(); renderReport(); }
  if(ok) toast(`${ok}개 파일을 읽었습니다.` + (wasDemo ? " 예시 데이터와 예시 보고서 기재사항은 지웠습니다." : "") +
    (red ? ` 붉은색 표기 ${red}셀을 변경분으로 인식했습니다.` : " 붉은색 표기는 없었습니다."));
}
const drop = el("drop");
drop.addEventListener("click", () => el("fileInput").click());
drop.addEventListener("keydown", e => { if(e.key === "Enter" || e.key === " "){ e.preventDefault(); el("fileInput").click(); } });
["dragenter","dragover"].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add("hot"); }));
["dragleave","drop"].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove("hot"); }));
drop.addEventListener("drop", e => takeFiles(e.dataTransfer.files));
el("fileInput").addEventListener("change", e => { takeFiles(e.target.files); e.target.value = ""; });

el("btnRun").addEventListener("click", doReview);
el("btnRun2").addEventListener("click", doReview);
el("btnClear").addEventListener("click", () => {
  const wasDemo = state.demo;
  state.files = []; state.result = null; state.demo = false;
  if(wasDemo) clearDemoDoc();
  el("tabCount").hidden = true;
  renderFiles(); renderData();
  el("reviewBox").innerHTML = `<div class="card"><div class="empty">아직 검토를 실행하지 않았습니다.</div></div>`;
  renderReport();
  toast("접수자료를 모두 지웠습니다.");
});
el("btnDemo").addEventListener("click", () => loadDemo(true));
el("btnTheme").addEventListener("click", () => {
  const cur = document.documentElement.getAttribute("data-theme");
  const dark = cur ? cur === "dark" : window.matchMedia("(prefers-color-scheme: dark)").matches;
  document.documentElement.setAttribute("data-theme", dark ? "light" : "dark");
});
el("f_form").addEventListener("change", renderReport);
function docBaseName(){
  const f = el("f_form").value;
  const nm = f === "biz" ? "업무보고_실정보고검토보고" : f === "gov" ? "설계변경실정보고_검토결과통보" : "설계변경실정보고_검토서";
  return `${nm}_${safeName(el("f_docno").value)}`;
}
const DL_MSG = {
  rejected_extension: "이 확장자는 저장이 막혀 있습니다.",
  extension_not_enabled: "이 환경에서는 해당 형식을 저장할 수 없습니다.",
  declined: "저장을 취소하셨습니다.",
  rate_limited: "저장 요청이 몰렸습니다. 잠시 뒤 다시 눌러 주세요.",
  too_large: "파일이 너무 큽니다.",
  host_unavailable: "이 앱에서는 파일을 저장할 수 없습니다. 브라우저나 PC에서 열어 주세요.",
  unavailable: "이 화면에서는 파일 저장을 쓸 수 없습니다.",
  bad_request: "파일을 만드는 중 문제가 생겼습니다."
};
/* alt: 확장자가 막혔을 때 대신 쓸 파일명 */
async function saveBinary(filename, u8, mime, alt){
  const dl = await getDownloads();
  if(!dl){ toast("이 화면에서는 파일 저장을 지원하지 않습니다. 브라우저에서 아티팩트를 열어 다시 시도하세요."); return null; }
  const blob = new Blob([u8], { type: mime });
  try{
    await dl.save({ filename, data: blob });
    return filename;
  }catch(e){
    const code = (e && e.code) || "unavailable";
    if(code === "rejected_extension" && alt){
      try{
        await dl.save({ filename: alt, data: blob });
        return alt;
      }catch(e2){
        toast((DL_MSG[(e2 && e2.code) || "unavailable"] || "저장하지 못했습니다.") + " (" + ((e2 && e2.code) || "?") + ")");
        return null;
      }
    }
    toast((DL_MSG[code] || "저장하지 못했습니다.") + " (" + code + ")");
    return null;
  }
}
el("btnSaveWord").addEventListener("click", async () => {
  if(!state.result){ toast("검토를 먼저 실행하세요."); return; }
  const p = el("paperDoc");
  if(!p){ toast("보고서가 아직 만들어지지 않았습니다."); return; }
  let pkg;
  try{ pkg = buildDocx(p); }
  catch(e){ toast("Word 문서를 만들지 못했습니다. HTML로 저장해 열어 보세요."); return; }
  const got = await saveBinary(`${docBaseName()}.docx`, pkg,
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document");
  if(got) toast("Word 파일로 저장했습니다 · 한글에서도 바로 열립니다");
});
el("btnSaveHwp").addEventListener("click", async () => {
  if(!state.result){ toast("검토를 먼저 실행하세요."); return; }
  const p = el("paperDoc");
  if(!p){ toast("보고서가 아직 만들어지지 않았습니다."); return; }
  let pkg;
  try{
    pkg = buildHwpx(p, el("f_form").value === "biz" ? (el("b_subject").value.trim() || "업무보고") : "설계변경 실정보고 검토");
  }catch(e){
    toast("한글 문서를 만들지 못했습니다. Word용 .doc로 저장해 한글에서 불러오기 하세요.");
    return;
  }
  const base = docBaseName();
  const got = await saveBinary(`${base}.hwpx`, pkg, "application/hwp+zip", `${base}.hwpx.zip`);
  if(got && /\.zip$/.test(got))
    toast("받은 파일 이름 끝의 .zip 을 지워 " + base + ".hwpx 로 바꾼 뒤 한글에서 여세요.");
  else if(got)
    toast("한글 파일로 저장했습니다 · 한글에서 열어 다른 이름으로 저장 → .hwp");
});
el("btnSaveHtml").addEventListener("click", () => {
  if(!state.result){ toast("검토를 먼저 실행하세요."); return; }
  saveFile(`${docBaseName()}.html`, paperDocHTML(false), "text/html;charset=utf-8");
});
el("btnSaveCsv").addEventListener("click", () => {
  if(!state.result){ toast("검토를 먼저 실행하세요."); return; }
  saveFile(`검토결과_${safeName(el("f_docno").value)}.csv`, findingsCSV(), "text/csv;charset=utf-8");
});
el("btnCopy").addEventListener("click", () => {
  const p = el("paperDoc");
  if(!p){ toast("검토를 먼저 실행하세요."); return; }
  if(copyText(p.innerText)) toast("보고서 본문을 복사했습니다. 한글에 붙여넣기 하세요.");
  else toast("복사가 거절되었습니다.");
});
el("btnStdUpload").addEventListener("click", () => el("stdFile").click());
el("stdFile").addEventListener("change", e => {
  if(e.target.files && e.target.files[0]) importPumsem(e.target.files[0]).catch(() => toast("품셈 파일을 읽지 못했습니다."));
  e.target.value = "";
});
el("btnStdReset").addEventListener("click", () => {
  resetStd(); renderStd(); toast("기준 데이터를 내장 초기값으로 되돌렸습니다.");
});
el("stdSearch").addEventListener("input", () => renderStd());
["f_tol","f_qtol","f_mtol","f_award","f_ctype","f_newrule","f_round"].forEach(id =>
  el(id).addEventListener("change", () => { if(state.result) doReview(); }));
["f_project","f_vendor","f_recv","f_rev","f_trade","f_reviewer","f_reason",
 "g_org","g_to","g_via","g_subject","g_signer","g_drafter","g_checker","g_approver",
 "g_coop","g_sno","g_sdate","g_open","g_addr","g_tel","g_mail"].forEach(id =>
  el(id).addEventListener("input", () => {
    if(!state.result) return;
    bizAutoFill(state.result); loadBiz(); renderReport();
  }));
el("f_docno").addEventListener("change", () => {
  if(!state.result) return;
  loadDoc(); loadBiz();
  bizAutoFill(state.result); loadBiz();
  renderReview(); renderReport();
});
BIZ_FIELDS.forEach(id => {
  const n = el(id);
  if(!n) return;
  n.addEventListener(n.tagName === "SELECT" || n.type === "date" ? "change" : "input", () => { saveBiz(); renderReport(); });
});
el("btnBizAuto").addEventListener("click", () => {
  if(!state.result){ toast("검토를 먼저 실행하세요."); return; }
  if(!state.doc.auto) state.doc.auto = {};
  AUTO_FIELDS.forEach(k => { if(el(k)) state.doc.auto[k] = el(k).value; });
  const cc = costState();
  ["o","c"].forEach(sd => { state.doc.auto["cost.dogup." + sd] = String(cc.dogup[sd] == null ? "" : cc.dogup[sd]); });
  bizAutoFill(state.result); loadBiz(); renderReport();
  toast("검토결과로 업무보고 항목을 채웠습니다.");
});
el("btnBizReset").addEventListener("click", () => {
  BIZ_FIELDS.forEach(id => { if(el(id)) el(id).value = ""; });
  state.doc.biz = {};
  state.doc.cost = {};
  state.doc.auto = {};
  saveDoc();
  if(state.result){ bizAutoFill(state.result); loadBiz(); }
  else renderCostTable();
  renderReport();
  toast("보고서 기재사항을 비우고 검토결과로 다시 채웠습니다.");
});
el("btnSavePdf").addEventListener("click", () => {
  if(!state.result){ toast("검토를 먼저 실행하세요."); return; }
  saveFile(`${docBaseName()}_인쇄용.html`, paperDocHTML(false, true), "text/html;charset=utf-8");
  toast("저장한 파일을 열면 인쇄창이 뜹니다. 대상을 'PDF로 저장'으로 고르세요.");
});

/* ───────── 시작 ───────── */
const DEMO_BIZ = {
  b_regno: "○○과-00000",
  b_open: "비공개(5,6)",
  b_signs: "주무관|○ ○ ○\n공무팀장|○ ○ ○\n○○과장|○ ○ ○",
  b_coop: "재무과장|○ ○ ○",
  b_pos: "○○시 ○○구 ○○동 일원",
  b_scale: "지하주차장 램프부 옹벽 L=12m, T=500mm",
  b_period: "2026. 3. 2. ~ 2026. 12. 31.",
  b_rate: "약 60%",
  b_dept: "건설과",
  b_grade: "시설7급",
  b_writer: "○ ○ ○"
};
function loadDemo(manual){
  state.files = demoFiles();
  state.demo = true;
  el("f_project").value = DEMO_META.project;
  el("f_vendor").value = DEMO_META.vendor;
  el("f_docno").value = DEMO_META.docno;
  el("f_recv").value = DEMO_META.recv;
  el("f_rev").value = todayISO();
  el("f_trade").value = DEMO_META.trade;
  el("f_reviewer").value = DEMO_META.reviewer;
  el("f_reason").value = DEMO_META.reason;
  el("f_ctype").value = DEMO_META.ctype;
  el("f_award").value = DEMO_META.award;
  const g = DEMO_META.gov;
  el("g_org").value = g.org; el("g_to").value = g.to; el("g_via").value = g.via;
  el("g_subject").value = g.subject; el("g_signer").value = g.signer;
  el("g_drafter").value = g.drafter; el("g_checker").value = g.checker; el("g_approver").value = g.approver;
  el("g_coop").value = g.coop; el("g_sno").value = g.sno; el("g_sdate").value = todayISO();
  el("g_open").value = g.open; el("g_addr").value = g.addr; el("g_tel").value = g.tel; el("g_mail").value = g.mail;
  renderFiles();
  loadDoc();
  loadBiz();
  Object.entries(DEMO_BIZ).forEach(([k, val]) => { if(el(k) && !el(k).value) el(k).value = val; });
  state.result = runReview(state.files, cfgNow());
  bizAutoFill(state.result);
  loadBiz();
  el("tabCount").hidden = false;
  el("tabCount").textContent = state.result.findings.length;
  renderReview();
  renderReport();
  if(manual){ showView("review"); toast(`예시 실정보고를 검토했습니다 · 지적사항 ${state.result.findings.length}건`); }
}
function syncTopbar(){
  const tb = document.querySelector(".topbar");
  if(!tb) return;
  document.documentElement.style.setProperty("--topbar-h", tb.offsetHeight + "px");
}
window.addEventListener("resize", syncTopbar);
if(window.ResizeObserver){
  const tb = document.querySelector(".topbar");
  if(tb) new ResizeObserver(syncTopbar).observe(tb);
}
syncTopbar();
loadStd();
el("f_rev").value = todayISO();
loadDemo(false);
renderData();
renderStd();
