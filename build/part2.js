/* ════════════════════════════════════════════════════════════════
   설계변경 실정보고 검토 — 기준 데이터 · 파싱 · 검토 엔진
   ════════════════════════════════════════════════════════════════ */
"use strict";

/* ───────── 1. 기준 데이터 ─────────
   품셈: 2026년 건설공사 표준품셈(국토교통부 2025.12.23 공고, 2026.1.1 시행) 대표 항목 발췌.
   노임: 2026년 상반기 건설업 임금실태조사 적용분 기준.
   화면에서 수정·추가할 수 있고, 수정한 값은 이 브라우저에 저장된다.            */

const STD_META = {
  pumsem: "2026년 건설공사 표준품셈",
  pumsemSrc: "국토교통부 공고(2025.12.23) · 2026.1.1 시행 · 전체 1,459개 항목 중 349개 개정",
  wage: "2026년 상반기 건설업 시중노임단가",
  wageSrc: "대한건설협회 건설업 임금실태조사 공표(2026.1.1 적용) 기준",
  price: "물가자료 · 거래가격 · 업체 견적",
  caution: "내장 수치는 실무 검토용 기본값입니다. 공고 원문과 대조해 갱신한 뒤 사용하세요."
};

/* 품셈: labor = 단위당 직종별 품(인), material = 단위당 주요 재료 소요량 */
const PUMSEM_BASE = [
  {code:"공-01", grp:"공통", name:"터파기", spec:"인력 · 보통토사", unit:"m3", labor:{"보통인부":0.250}, material:[]},
  {code:"공-02", grp:"공통", name:"터파기", spec:"기계 · 백호 0.7m3 · 보통토사", unit:"m3", labor:{"보통인부":0.012}, equip:{"백호 0.7m3":0.0088}, material:[]},
  {code:"공-03", grp:"공통", name:"되메우기 및 다짐", spec:"인력다짐 포함", unit:"m3", labor:{"보통인부":0.110}, material:[]},
  {code:"공-04", grp:"공통", name:"잔토처리", spec:"상차 · 기계", unit:"m3", labor:{"보통인부":0.015}, equip:{"백호 0.7m3":0.0055}, material:[]},
  {code:"공-05", grp:"공통", name:"기초잡석다짐", spec:"T=200mm", unit:"m3", labor:{"보통인부":0.300}, material:[{name:"잡석",qty:1.1,unit:"m3"}]},
  {code:"공-06", grp:"공통", name:"폐기물 상차", spec:"인력 · 건설폐재", unit:"m3", labor:{"보통인부":0.320}, material:[]},

  {code:"철-01", grp:"철근콘크리트", name:"콘크리트 타설", spec:"펌프카 · 벽체/기둥", unit:"m3", labor:{"콘크리트공":0.170,"보통인부":0.250}, material:[{name:"레미콘",qty:1.01,unit:"m3"}]},
  {code:"철-02", grp:"철근콘크리트", name:"콘크리트 타설", spec:"펌프카 · 슬래브", unit:"m3", labor:{"콘크리트공":0.130,"보통인부":0.190}, material:[{name:"레미콘",qty:1.01,unit:"m3"}]},
  {code:"철-03", grp:"철근콘크리트", name:"콘크리트 양생", spec:"살수 · 보양", unit:"m3", labor:{"보통인부":0.040}, material:[]},
  {code:"철-04", grp:"철근콘크리트", name:"거푸집 설치·해체", spec:"합판거푸집 · 벽체 (3회 전용)", unit:"m2", labor:{"형틀목공":0.220,"보통인부":0.070}, material:[{name:"합판",qty:0.38,unit:"m2"},{name:"각재",qty:0.006,unit:"m3"}]},
  {code:"철-05", grp:"철근콘크리트", name:"거푸집 설치·해체", spec:"유로폼 · 벽체", unit:"m2", labor:{"형틀목공":0.180,"보통인부":0.060}, material:[]},
  {code:"철-06", grp:"철근콘크리트", name:"철근 가공조립", spec:"D10~D16 · 복잡", unit:"ton", labor:{"철근공":5.000,"보통인부":1.500}, material:[{name:"이형철근",qty:1.03,unit:"ton"}]},
  {code:"철-07", grp:"철근콘크리트", name:"철근 가공조립", spec:"D19 이상 · 보통", unit:"ton", labor:{"철근공":4.000,"보통인부":1.200}, material:[{name:"이형철근",qty:1.03,unit:"ton"}]},
  {code:"철-08", grp:"철근콘크리트", name:"무수축 그라우팅", spec:"충전", unit:"m3", labor:{"콘크리트공":1.200,"보통인부":1.000}, material:[]},

  {code:"가-01", grp:"가설", name:"강관비계 설치·해체", spec:"쌍줄 · H≤31m", unit:"m2", labor:{"비계공":0.088,"보통인부":0.044}, material:[]},
  {code:"가-02", grp:"가설", name:"시스템비계 설치·해체", spec:"쌍줄", unit:"m2", labor:{"비계공":0.075,"보통인부":0.038}, material:[]},
  {code:"가-03", grp:"가설", name:"안전난간 설치·해체", spec:"강관 2단", unit:"m", labor:{"비계공":0.040,"보통인부":0.030}, material:[]},
  {code:"가-04", grp:"가설", name:"동바리 설치·해체", spec:"강관동바리 · H≤3.5m", unit:"공m3", labor:{"형틀목공":0.016,"보통인부":0.008}, material:[]},
  {code:"가-05", grp:"가설", name:"낙하물방지망 설치·해체", spec:"", unit:"m2", labor:{"비계공":0.055,"보통인부":0.028}, material:[]},

  {code:"조-01", grp:"조적·미장", name:"시멘트벽돌 쌓기", spec:"0.5B", unit:"m2", labor:{"조적공":0.170,"보통인부":0.100}, material:[{name:"시멘트벽돌",qty:78.75,unit:"매"}]},
  {code:"조-02", grp:"조적·미장", name:"시멘트벽돌 쌓기", spec:"1.0B", unit:"m2", labor:{"조적공":0.310,"보통인부":0.180}, material:[{name:"시멘트벽돌",qty:157.5,unit:"매"}]},
  {code:"조-03", grp:"조적·미장", name:"시멘트 미장", spec:"바탕+정벌 T=18mm", unit:"m2", labor:{"미장공":0.140,"보통인부":0.050}, material:[]},
  {code:"조-04", grp:"조적·미장", name:"방수 모르타르", spec:"T=12mm", unit:"m2", labor:{"미장공":0.120,"보통인부":0.045}, material:[]},

  {code:"방-01", grp:"방수·마감", name:"도막방수", spec:"우레탄 3mm · 3회", unit:"m2", labor:{"방수공":0.080,"보통인부":0.030}, material:[]},
  {code:"방-02", grp:"방수·마감", name:"시트방수", spec:"개량아스팔트 1겹", unit:"m2", labor:{"방수공":0.070,"보통인부":0.028}, material:[]},
  {code:"방-03", grp:"방수·마감", name:"타일 붙임", spec:"자기질 300×300 · 압착", unit:"m2", labor:{"타일공":0.200,"보통인부":0.080}, material:[]},
  {code:"방-04", grp:"방수·마감", name:"수성페인트 도장", spec:"3회 · 내부", unit:"m2", labor:{"도장공":0.055,"보통인부":0.020}, material:[]},
  {code:"방-05", grp:"방수·마감", name:"석고보드 붙임", spec:"T=9.5mm 2겹", unit:"m2", labor:{"내장공":0.110,"보통인부":0.030}, material:[]},
  {code:"방-06", grp:"방수·마감", name:"경량철골 천장틀", spec:"M-bar", unit:"m2", labor:{"경량철골공":0.130,"보통인부":0.040}, material:[]},
  {code:"방-07", grp:"방수·마감", name:"에폭시 라이닝", spec:"2mm", unit:"m2", labor:{"도장공":0.090,"보통인부":0.035}, material:[]},

  {code:"기-01", grp:"기계설비", name:"강관 배관", spec:"25A · 나사이음 · 노출", unit:"m", labor:{"배관공":0.120,"보통인부":0.040}, material:[]},
  {code:"기-02", grp:"기계설비", name:"강관 배관", spec:"50A · 용접이음", unit:"m", labor:{"배관공":0.210,"용접공":0.060,"보통인부":0.060}, material:[]},
  {code:"기-03", grp:"기계설비", name:"위생기구 설치", spec:"양변기", unit:"개", labor:{"위생공":0.900,"보통인부":0.300}, material:[]},
  {code:"기-04", grp:"기계설비", name:"덕트 제작·설치", spec:"아연도강판 각형", unit:"kg", labor:{"덕트공":0.065,"보통인부":0.020}, material:[]},
  {code:"기-05", grp:"기계설비", name:"보온", spec:"배관 · 글라스울 25T", unit:"m", labor:{"보온공":0.085,"보통인부":0.025}, material:[]},

  {code:"전-01", grp:"전기", name:"전선관 배관", spec:"CD관 16mm · 콘크리트 매입", unit:"m", labor:{"내선전공":0.050}, material:[]},
  {code:"전-02", grp:"전기", name:"전선관 배관", spec:"금속관 22mm · 노출", unit:"m", labor:{"내선전공":0.110}, material:[]},
  {code:"전-03", grp:"전기", name:"케이블 포설", spec:"F-CV 1C 16sq", unit:"m", labor:{"내선전공":0.032}, material:[]},
  {code:"전-04", grp:"전기", name:"조명기구 설치", spec:"LED 매입등 1구", unit:"개", labor:{"내선전공":0.220}, material:[]},
  {code:"전-05", grp:"전기", name:"분전반 설치", spec:"벽부형 · 중형", unit:"면", labor:{"내선전공":2.400,"보통인부":0.800}, material:[]},

  {code:"토-01", grp:"토목·포장", name:"아스팔트 포장", spec:"표층 T=50mm · 기계", unit:"m2", labor:{"보통인부":0.012}, equip:{"아스팔트피니셔":0.0015}, material:[]},
  {code:"토-02", grp:"토목·포장", name:"경계블록 설치", spec:"화강석 B-type", unit:"m", labor:{"석공":0.090,"보통인부":0.090}, material:[]},
  {code:"토-03", grp:"토목·포장", name:"콘크리트 커터", spec:"T=200mm 이하", unit:"m", labor:{"특별인부":0.060,"보통인부":0.060}, material:[]},
  {code:"토-04", grp:"토목·포장", name:"우수관 부설", spec:"흄관 D300", unit:"m", labor:{"배관공":0.140,"보통인부":0.260}, material:[]}
];

/* 시중노임단가 (원/인) */
const WAGE_BASE = [
  {job:"보통인부", rate:170200}, {job:"특별인부", rate:211500}, {job:"작업반장", rate:230400},
  {job:"형틀목공", rate:275800}, {job:"철근공", rate:264300}, {job:"콘크리트공", rate:260100},
  {job:"비계공", rate:290600}, {job:"조적공", rate:263800}, {job:"미장공", rate:265400},
  {job:"방수공", rate:252700}, {job:"타일공", rate:267900}, {job:"도장공", rate:252300},
  {job:"내장공", rate:258600}, {job:"경량철골공", rate:251800}, {job:"석공", rate:280500},
  {job:"용접공", rate:272400}, {job:"배관공", rate:258900}, {job:"위생공", rate:251300},
  {job:"덕트공", rate:254600}, {job:"보온공", rate:243700}, {job:"내선전공", rate:271500},
  {job:"플랜트전공", rate:306800}, {job:"철골공", rate:289400}, {job:"중기운전사", rate:275600}
];

/* 재료 할증률 (표준품셈 적용 기준) */
const LOSS_BASE = [
  {item:"이형철근", rate:3}, {item:"원형철근", rate:5}, {item:"고장력볼트", rate:3},
  {item:"강판", rate:10}, {item:"형강", rate:7}, {item:"봉강", rate:5},
  {item:"레미콘(무근)", rate:2}, {item:"레미콘(철근)", rate:1}, {item:"아스팔트콘크리트", rate:2},
  {item:"시멘트벽돌", rate:5}, {item:"블록", rate:4}, {item:"타일", rate:3},
  {item:"유리", rate:1}, {item:"도료", rate:2}, {item:"목재(각재)", rate:5},
  {item:"합판(일반)", rate:3}, {item:"합판(수장)", rate:5}, {item:"석재(정형)", rate:10},
  {item:"전선", rate:5}, {item:"케이블", rate:3}, {item:"전선관(옥내)", rate:10}, {item:"전선관(옥외)", rate:5}
];

/* 제비율 (공사원가계산 예시 요율 — 공사 종류·규모·기간에 따라 달라진다) */
const RATE_BASE = [
  {key:"indirect", name:"간접노무비", base:"직접노무비", rate:12.0, cap:15.0},
  {key:"sanjae",   name:"산재보험료", base:"노무비", rate:3.65, cap:3.65},
  {key:"goyong",   name:"고용보험료", base:"노무비", rate:0.87, cap:0.87},
  {key:"health",   name:"국민건강보험료", base:"직접노무비", rate:3.545, cap:3.545},
  {key:"pension",  name:"국민연금보험료", base:"직접노무비", rate:4.5, cap:4.5},
  {key:"care",     name:"노인장기요양보험료", base:"건강보험료", rate:12.95, cap:12.95},
  {key:"retire",   name:"퇴직공제부금비", base:"직접노무비", rate:2.3, cap:2.3},
  {key:"safety",   name:"산업안전보건관리비", base:"재료비+직접노무비", rate:2.93, cap:3.43},
  {key:"etc",      name:"기타경비", base:"재료비+노무비", rate:5.5, cap:6.0},
  {key:"env",      name:"환경보전비", base:"재료비+노무비+경비", rate:0.3, cap:0.5},
  {key:"admin",    name:"일반관리비", base:"순공사원가", rate:5.5, cap:6.0},
  {key:"profit",   name:"이윤", base:"노무비+경비+일반관리비", rate:10.0, cap:15.0}
];

const STD = {
  pumsem: JSON.parse(JSON.stringify(PUMSEM_BASE)),
  wage: JSON.parse(JSON.stringify(WAGE_BASE)),
  loss: JSON.parse(JSON.stringify(LOSS_BASE)),
  rates: JSON.parse(JSON.stringify(RATE_BASE))
};

const STORE_KEY = "sjb-review-std-v1";
function loadStd(){
  try{
    const raw = localStorage.getItem(STORE_KEY);
    if(!raw) return;
    const o = JSON.parse(raw);
    if(o && o.pumsem && o.pumsem.length) STD.pumsem = o.pumsem;
    if(o && o.wage && o.wage.length) STD.wage = o.wage;
    if(o && o.loss && o.loss.length) STD.loss = o.loss;
    if(o && o.rates && o.rates.length) STD.rates = o.rates;
  }catch(e){ /* 저장소를 못 읽으면 내장 기본값으로 간다 */ }
}
function saveStd(){
  try{ localStorage.setItem(STORE_KEY, JSON.stringify(STD)); }catch(e){}
}
function resetStd(){
  STD.pumsem = JSON.parse(JSON.stringify(PUMSEM_BASE));
  STD.wage = JSON.parse(JSON.stringify(WAGE_BASE));
  STD.loss = JSON.parse(JSON.stringify(LOSS_BASE));
  STD.rates = JSON.parse(JSON.stringify(RATE_BASE));
  try{ localStorage.removeItem(STORE_KEY); }catch(e){}
}
function wageOf(job){
  const k = norm(job);
  const hit = STD.wage.find(w => norm(w.job) === k) || STD.wage.find(w => k && (norm(w.job).includes(k) || k.includes(norm(w.job))));
  return hit ? Number(hit.rate)||0 : 0;
}

/* ───────── 2. 유틸 ───────── */
function num(v){
  if(v == null || v === "") return null;
  if(typeof v === "number") return isFinite(v) ? v : null;
  const s = String(v).replace(/[,\s₩원]/g,"").replace(/[()]/g,"");
  if(s === "" || s === "-") return null;
  const n = Number(s);
  return isFinite(n) ? n : null;
}
function fmt(n, d){
  if(n == null || !isFinite(n)) return "-";
  return Number(n).toLocaleString("ko-KR", {minimumFractionDigits: d||0, maximumFractionDigits: d==null?0:d});
}
function fmt3(n){ return (n==null||!isFinite(n)) ? "-" : Number(n).toLocaleString("ko-KR",{maximumFractionDigits:3}); }
function won(n){ return (n==null||!isFinite(n)) ? "-" : fmt(Math.round(n)) + "원"; }
function pct(n, d){ return (n==null||!isFinite(n)) ? "-" : Number(n).toFixed(d==null?1:d) + "%"; }
function norm(s){ return String(s==null?"":s).replace(/[\s ·.,()\-_/×x*]/g,"").toLowerCase(); }
function esc(s){ return String(s==null?"":s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])); }
function todayISO(){ const d=new Date(); return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0"); }
function korDate(iso){
  if(!iso) return "";
  const p = String(iso).split("-");
  return p.length===3 ? `${p[0]}년 ${Number(p[1])}월 ${Number(p[2])}일` : iso;
}
function uid(){ return "x" + Math.random().toString(36).slice(2,9); }

/* ───────── 3. 엑셀 파싱 ───────── */
const FILE_KINDS = {
  cover:  "갑지 (공사원가계산서)",
  uprice: "일위대가",
  unit:   "단가산출서",
  mat:    "자재비 근거자료",
  equip:  "중기사용료",
  boq:    "내역서",
  pumsem: "품셈 자료",
  etc:    "기타 참고자료"
};
function guessKind(fname, sheetNames){
  const fn = norm(fname);
  const all = norm(fname + " " + (sheetNames||[]).join(" "));
  const t = re => re.test(fn) || re.test(all);
  if(t(/일위대가|대가표/)) return "uprice";
  if(t(/단가산출|단가계산|단가근거|산출근거서/)) return "unit";
  if(t(/자재|재료비|견적|물가|거래가격|유통물가|조달/)) return "mat";
  if(t(/중기|장비|기계경비|기계사용/)) return "equip";
  if(t(/품셈|표준품셈/)) return "pumsem";
  if(/갑지|원가계산|공사비총괄|도급내역총괄/.test(fn) && !/내역|대비/.test(fn)) return "cover";
  if(t(/내역|집계|산출서|공사비|총괄|변경|대비/)) return "boq";
  if(/갑지|원가계산/.test(all)) return "cover";
  return "etc";
}

const HDR_WORDS = ["품명","공종","명칭","품목","규격","단위","수량","물량","단가","금액","비고","재료비","노무비","경비","합계","산출근거","산출기초","호표","적용단가","업체","견적","자재명","소요량","구분","번호","비목","당초","변경","증감","요율","도급"];
function hdrScore(row){
  if(!row) return 0;
  let n = 0;
  for(const c of row){
    if(c == null) continue;
    const t = String(c).replace(/\s/g,"");
    if(!t) continue;
    if(HDR_WORDS.some(w => t.includes(w))) n++;
  }
  return n;
}
const GROUPWORD = /당초|변경|증감|기존|설계|계약|실정|금회|재료비|노무비|경비|합계|직접|간접/;
function findHeader(rows){
  let best = -1, bi = -1;
  const lim = Math.min(rows.length, 30);
  for(let i=0;i<lim;i++){
    const s = hdrScore(rows[i]);
    if(s > best){ best = s; bi = i; }
  }
  if(best < 2) return -1;
  /* "당초 | 변경 | 증감" 처럼 상위 묶음 머리글이 윗 행에 있으면 그 행이 머리글 시작 */
  if(bi > 0){
    const up = rows[bi-1] || [];
    const upGroup = up.some(c => c != null && GROUPWORD.test(String(c)));
    const upBlank = up.some((c,i) => (c == null || String(c).trim() === "") && i < up.length - 1);
    const curSub = (rows[bi]||[]).filter(c => c != null && /^(수량|단가|금액|물량|계)$/.test(String(c).replace(/\s/g,""))).length >= 2;
    if(upGroup && upBlank && curSub) bi = bi - 1;
  }
  return bi;
}
/* 2단 머리글(재료비/노무비 밑에 단가·금액)을 하나로 합친다 */
function buildLabels(rows, hi){
  const top = rows[hi] || [];
  const sub = rows[hi+1] || [];
  const width = Math.max(top.length, sub.length);
  const subIsHeader = hdrScore(sub) >= 2 &&
    sub.filter(c => c!=null && /단가|금액|수량|규격/.test(String(c))).length >= 2;
  const labels = [];
  let carry = "";
  for(let j=0;j<width;j++){
    const t = top[j] == null ? "" : String(top[j]).trim();
    if(t) carry = t;
    if(subIsHeader){
      const b = sub[j] == null ? "" : String(sub[j]).trim();
      labels.push(((b && t!==b ? (carry + " " + b) : (b || carry))).trim());
    }else{
      labels.push(t || "");
    }
  }
  return { labels, dataStart: hi + (subIsHeader ? 2 : 1) };
}
function roleOf(label){
  const t = String(label||"").replace(/\s/g,"");
  if(!t) return null;
  const isP = /단가|금액|계/.test(t);
  if(/^(번호|no|순번|연번)$/i.test(t)) return "no";
  if(/호표/.test(t)) return "ho";
  if(/산출기초|산출기준|산정기초|적용기초/.test(t)) return "basis";
  if(/비고|산출근거|근거|출처|적요/.test(t)) return "note";
  if(/규격|사양|size/i.test(t)) return "spec";
  /* 당초 · 변경 · 증감 3단 블록 */
  const GPRE = "증감분|증감액|증·감|증감|가감|차액|당초설계|변경전|당초|기존|현계약|계약|설계|변경분|변경후|변경|실정|금회|정산";
  const gm = t.match(new RegExp("^(" + GPRE + ")"));
  if(gm){
    const head = gm[1];
    const g = /^(증감|증·감|가감|차액|증감액|증감분)$/.test(head) ? "d"
            : /^(당초|기존|설계|변경전|당초설계|현계약|계약)$/.test(head) ? "o" : "c";
    const b = t.slice(head.length);
    if(/수량|물량/.test(b)) return g + "Qty";
    if(/단가/.test(b)) return g + "P";
    if(/금액|공사비/.test(b) || b === "" || b === "계") return g + "A";
  }
  if(/^단위$/.test(t) || /단위/.test(t) && !isP) return "unit";
  if((/수량|물량|소요량|투입량/.test(t) || /^품$/.test(t)) && !isP) return "qty";
  if(/적용단가|채택단가|적용가/.test(t)) return "applied";
  if(/(재료|자재)/.test(t) && /단가/.test(t)) return "matP";
  if(/(재료|자재)/.test(t) && /(금액|계)/.test(t)) return "matA";
  if(/(노무|인건)/.test(t) && /단가/.test(t)) return "labP";
  if(/(노무|인건)/.test(t) && /(금액|계)/.test(t)) return "labA";
  if(/(경비|장비|중기)/.test(t) && /단가/.test(t)) return "expP";
  if(/(경비|장비|중기)/.test(t) && /(금액|계)/.test(t)) return "expA";
  if(/(합계|총계|소계|계)/.test(t) && /단가/.test(t)) return "totP";
  if(/(합계|총계|소계)/.test(t) && /금액/.test(t)) return "totA";
  if(/단가/.test(t)) return "totP";
  if(/금액|공사비|^계$/.test(t)) return "totA";
  if(/(품명|공종|명칭|품목|자재명|내역|항목|구분|직종)/.test(t)) return "name";
  if(/(견적|업체|물가|거래가격|유통물가|조달|㈜)/.test(t)) return "quote";
  return null;
}
function autoMap(labels){
  const map = {};
  const quotes = [];
  labels.forEach((lb, j) => {
    const r = roleOf(lb);
    if(!r) return;
    if(r === "quote"){ quotes.push(j); return; }
    if(map[r] == null) map[r] = j;
  });
  if(map.name == null){
    const j = labels.findIndex(lb => lb && !roleOf(lb));
    if(j >= 0) map.name = j;
  }
  map.__quotes = quotes;
  return map;
}
const SUM_RE = /^(합\s*계|총\s*계|소\s*계|계|직접공사비|순공사원가|총공사비|합계금액)$/;

function makeSheet(name, aoa, kind, red){
  const rows = aoa.filter(r => Array.isArray(r));
  const hi = findHeader(rows);
  const sh = { id: uid(), name, kind, raw: rows, headerAt: hi, labels: [], dataStart: 0, map: {},
               records: [], red: red || null, redCount: red ? red.size : 0 };
  if(hi < 0){
    sh.labels = (rows[0]||[]).map((c,i)=> c==null? ("열"+(i+1)) : String(c));
    sh.dataStart = 0;
    sh.map = {};
  }else{
    const b = buildLabels(rows, hi);
    sh.labels = b.labels;
    sh.dataStart = b.dataStart;
    sh.map = autoMap(b.labels);
  }
  rebuildRecords(sh);
  return sh;
}
function rebuildRecords(sh){
  const m = sh.map || {};
  const g = (r, key) => (m[key] == null ? null : r[m[key]]);
  const out = [];
  for(let i = sh.dataStart; i < sh.raw.length; i++){
    const r = sh.raw[i] || [];
    if(r.every(c => c == null || String(c).trim() === "")) continue;
    const nameRaw = g(r, "name");
    const name = nameRaw == null ? "" : String(nameRaw).trim();
    const rec = {
      row: i + 1,
      name,
      spec: (g(r,"spec") == null ? "" : String(g(r,"spec")).trim()),
      unit: (g(r,"unit") == null ? "" : String(g(r,"unit")).trim()),
      ho:   (g(r,"ho") == null ? "" : String(g(r,"ho")).trim()),
      note: (g(r,"note") == null ? "" : String(g(r,"note")).trim()),
      basis:(g(r,"basis") == null ? "" : String(g(r,"basis")).trim()),
      qty:  num(g(r,"qty")),
      matP: num(g(r,"matP")), matA: num(g(r,"matA")),
      labP: num(g(r,"labP")), labA: num(g(r,"labA")),
      expP: num(g(r,"expP")), expA: num(g(r,"expA")),
      totP: num(g(r,"totP")), totA: num(g(r,"totA")),
      applied: num(g(r,"applied")),
      oQty: num(g(r,"oQty")), oP: num(g(r,"oP")), oA: num(g(r,"oA")),
      cQty: num(g(r,"cQty")), cP: num(g(r,"cP")), cA: num(g(r,"cA")),
      dQty: num(g(r,"dQty")), dA: num(g(r,"dA")),
      quotes: (m.__quotes||[]).map(j => ({ label: sh.labels[j]||("열"+(j+1)), value: num(r[j]) })).filter(q => q.value != null),
      isSum: SUM_RE.test(String(name).replace(/\s/g,"")),
      ref: r
    };
    rec.red = {};
    if(sh.red){
      Object.keys(m).forEach(role => {
        if(role === "__quotes") return;
        if(sh.red.has(i + "," + m[role])) rec.red[role] = true;
      });
    }
    rec.redAny = Object.keys(rec.red).length > 0;
    rec.isCompare = ["oQty","oP","oA","cQty","cP","cA","dQty","dA"].some(k => rec[k] != null);
    if(!rec.name && rec.qty == null && rec.totA == null && rec.matA == null && !rec.isCompare) continue;
    /* 호표 머리행 인식: "제3호표 철근가공조립 (ton)" */
    const hm = String(name).match(/(?:제\s*)?(\d+)\s*호\s*표/);
    if(hm){ rec.isHoHead = true; rec.hoNo = Number(hm[1]); }
    out.push(rec);
  }
  sh.records = out;
}

/* ───────── 세로형(행 방향) 당초 · 변경 · 증감 양식 ─────────
   가로형은 머리글이 "당초금액 | 변경금액 | 증감금액" 처럼 열로 나뉘지만,
   실무 양식 중에는 한 품목이 여러 행으로 쪼개져 "당초 / 변경 / 증감" 이
   행 레이블(구분 열 또는 품명 열)로 들어오는 세로형이 섞여 있다.
   세로형은 열 매핑만으로는 증감이 전혀 잡히지 않으므로, 단계 레이블이
   모여 있는 열을 찾아 한 품목을 한 행으로 합친다. */
const STAGE_O_RE = /^(당초|당초설계|당초분|기존|기존분|설계|설계분|계약|현계약|기계약|변경전|전)$/;
const STAGE_C_RE = /^(변경|변경후|변경분|설계변경|실정|금회|정산|후)$/;
const STAGE_D_RE = /^(증감|증·감|증감액|증감분|증감계|가감|차액|과부족|증감량)$/;
function stageOf(v){
  const t = String(v == null ? "" : v).replace(/[\s()[\]]/g, "");
  if(!t) return null;
  if(STAGE_D_RE.test(t)) return "d";
  if(STAGE_O_RE.test(t)) return "o";
  if(STAGE_C_RE.test(t)) return "c";
  return null;
}
/* 단계 레이블이 모여 있는 열을 찾는다 (없으면 -1).
   비고란에 "감액" 같은 말이 적힌 경우를 단계열로 오인하지 않도록
   그 열에 값이 있는 칸의 과반이 단계 레이블일 때만 인정한다. */
function findStageCol(sh){
  const width = sh.raw.reduce((w, r) => Math.max(w, (r || []).length), 0);
  let best = -1, bestHit = 0;
  for(let j = 0; j < width; j++){
    let hit = 0, filled = 0;
    for(let i = sh.dataStart; i < sh.raw.length; i++){
      const v = (sh.raw[i] || [])[j];
      if(v == null || String(v).trim() === "") continue;
      filled++;
      if(stageOf(v)) hit++;
    }
    if(hit >= 2 && hit >= filled * 0.6 && hit > bestHit){ best = j; bestHit = hit; }
  }
  return best;
}
/* 세로형이면 품목당 1건으로 합친 레코드 배열을, 아니면 null 을 돌려준다. */
function pivotStageRows(sh){
  const m = sh.map || {};
  /* 이미 가로형으로 잡혔으면 그대로 둔다 */
  if(["oQty","oP","oA","cQty","cP","cA"].some(k => m[k] != null)) return null;
  const col = findStageCol(sh);
  if(col < 0) return null;
  const stageIsName = (m.name != null && m.name === col);
  const groups = [];
  let cur = null;
  sh.records.forEach(rec => {
    const st = stageOf((rec.ref || [])[col]);
    const hasName = !!rec.name && !(stageIsName && st);
    if(hasName || !cur){
      cur = { row: rec.row, name: hasName ? rec.name : "", spec:"", unit:"", ho:"",
              note:"", basis:"", isSum: hasName ? rec.isSum : false,
              red:{}, redAny:false, stages:{} };
      groups.push(cur);
    }
    /* 품목 머리행과 단계행에 흩어진 규격·단위·호표를 모은다 */
    if(!cur.spec  && rec.spec)  cur.spec  = rec.spec;
    if(!cur.unit  && rec.unit)  cur.unit  = rec.unit;
    if(!cur.ho    && rec.ho)    cur.ho    = rec.ho;
    if(!cur.note  && rec.note)  cur.note  = rec.note;
    if(!cur.basis && rec.basis) cur.basis = rec.basis;
    if(st){
      cur.stages[st] = rec;
      if(rec.redAny){ cur.redAny = true; Object.assign(cur.red, rec.red); }
    }
  });
  const amtOf = r => {
    if(r == null) return null;
    if(r.totA != null) return r.totA;
    const s = (r.matA||0) + (r.labA||0) + (r.expA||0);
    return s || null;
  };
  const out = [];
  groups.forEach(gp => {
    if(!Object.keys(gp.stages).length) return;
    const o = gp.stages.o || null, c = gp.stages.c || null, d = gp.stages.d || null;
    const base = c || o || d;
    const rec = {
      row: gp.row, name: gp.name, spec: gp.spec, unit: gp.unit, ho: gp.ho,
      note: gp.note, basis: gp.basis, isSum: gp.isSum,
      qty:  base ? base.qty  : null,
      totP: base ? base.totP : null,
      totA: amtOf(base),
      matP: base ? base.matP : null, matA: base ? base.matA : null,
      labP: base ? base.labP : null, labA: base ? base.labA : null,
      expP: base ? base.expP : null, expA: base ? base.expA : null,
      applied: base ? base.applied : null,
      oQty: o ? o.qty : null, oP: o ? o.totP : null, oA: amtOf(o),
      cQty: c ? c.qty : null, cP: c ? c.totP : null, cA: amtOf(c),
      dQty: d ? d.qty : null, dA: amtOf(d),
      quotes: [], red: gp.red, redAny: gp.redAny,
      vertical: true, stageRows: Object.keys(gp.stages).join("")
    };
    rec.isCompare = ["oQty","oP","oA","cQty","cP","cA","dQty","dA"].some(k => rec[k] != null);
    if(!rec.name && !rec.isCompare) return;
    out.push(rec);
  });
  return out.length ? out : null;
}

/* 엑셀에서 붉은 글씨(또는 붉은 채움)로 표기된 셀을 찾는다 — 실무에서 변경분 표기 관행 */
function isRedColor(c){
  if(!c) return false;
  let rgb = String(c.rgb || "").toUpperCase();
  if(rgb.length === 8) rgb = rgb.slice(2);
  if(/^[0-9A-F]{6}$/.test(rgb)){
    const r = parseInt(rgb.slice(0,2),16), g = parseInt(rgb.slice(2,4),16), b = parseInt(rgb.slice(4,6),16);
    if(r >= 110 && r - g >= 60 && r - b >= 60) return true;
  }
  if(c.theme === 5 || c.theme === 10) return true;   /* 테마 강조색(붉은 계열) */
  return false;
}
function cellIsRed(cell){
  const st = cell && cell.s;
  if(!st) return false;
  const cands = [st.color, st.fgColor, st.font && st.font.color, st.font && st.font.fgColor];
  for(const c of cands) if(isRedColor(c)) return true;
  if(st.font && st.font.bold && isRedColor(st.font.color)) return true;
  return false;
}
function redMapOf(ws){
  const set = new Set();
  if(!ws || !ws["!ref"]) return set;
  let rng;
  try{ rng = XLSX.utils.decode_range(ws["!ref"]); }catch(e){ return set; }
  const rmax = Math.min(rng.e.r, rng.s.r + 4000);
  const cmax = Math.min(rng.e.c, rng.s.c + 80);
  for(let r = rng.s.r; r <= rmax; r++){
    for(let c = rng.s.c; c <= cmax; c++){
      const cell = ws[XLSX.utils.encode_cell({ r, c })];
      if(cell && cellIsRed(cell)) set.add(r + "," + c);
    }
  }
  return set;
}
async function readFileToSheets(file){
  const buf = await file.arrayBuffer();
  let wb;
  try{ wb = XLSX.read(buf, { type:"array", cellDates:false, cellStyles:true }); }
  catch(e){ wb = XLSX.read(buf, { type:"array", cellDates:false }); }
  const kind = guessKind(file.name, wb.SheetNames);
  const sheets = wb.SheetNames.map(nm => {
    const ws = wb.Sheets[nm];
    /* blankrows:true — 배열 index가 엑셀 행 번호와 그대로 맞는다 */
    const aoa = XLSX.utils.sheet_to_json(ws, { header:1, raw:true, defval:null, blankrows:true });
    return makeSheet(nm, aoa, kind, redMapOf(ws));
  }).filter(s => s.raw.length > 0);
  return { id: uid(), fname: file.name, size: file.size, kind, sheets,
           redCount: sheets.reduce((a,s)=> a + s.redCount, 0) };
}

/* ───────── 갑지(공사원가계산서) ───────── */
function isCoverSheet(sh){
  const hit = new Set();
  sh.records.forEach(r => {
    const t = norm(r.name) + norm(r.basis || "");
    if(/순공사원가|순공사비/.test(t)) hit.add("net");
    if(/일반관리비/.test(t)) hit.add("admin");
    if(/이윤/.test(t)) hit.add("profit");
    if(/부가가치세|부가세/.test(t)) hit.add("vat");
    if(/도급금액|도급액|총공사비/.test(t)) hit.add("total");
    if(/공급가액|총원가/.test(t)) hit.add("supply");
    if(/간접노무비/.test(t)) hit.add("labI");
  });
  return hit.size >= 3;
}
function topKey(n){
  if(/도급금액|도급액|총공사비|계약금액/.test(n)) return "total";
  if(/부가가치세|부가세|vat/.test(n)) return "vat";
  if(/공급가액|총원가/.test(n)) return "supply";
  if(/이윤/.test(n)) return "profit";
  if(/일반관리비/.test(n)) return "admin";
  if(/순공사원가|순공사비/.test(n)) return "net";
  return null;
}
function subKey(lab, carried){
  if(/간접노무비/.test(lab)) return "labI";
  if(/직접노무비/.test(lab)) return "labD";
  if(/간접재료비/.test(lab)) return "matI";
  if(/직접재료비/.test(lab)) return "matD";
  if(/직접경비/.test(lab)) return "expD";
  if(/소계|^계$|합계/.test(lab)){
    if(/재료비/.test(carried)) return "mat";
    if(/노무비/.test(carried)) return "lab";
    if(/경비/.test(carried)) return "exp";
  }
  if(!lab){
    if(/^재료비$/.test(carried)) return "mat";
    if(/^노무비$/.test(carried)) return "lab";
    if(/^경비$/.test(carried)) return "exp";
  }
  const ri = STD.rates.find(x => lab.includes(norm(x.name)));
  if(ri) return "rate:" + ri.key;
  return null;
}
function coverKey(name, basis, carried){
  const n = norm(name);
  const byTop = topKey(n);
  if(byTop) return byTop;
  const lab = norm(String(basis || "").split("(")[0]);
  return subKey(lab, norm(carried || name));
}
function buildCover(sh, src){
  const rows = [];
  let carry = "";
  sh.records.forEach(r => {
    const nm = String(r.name || "").trim();
    if(nm) carry = nm;
    const basis = String(r.basis || r.note || "").trim();
    const o = r.oA, c = (r.cA != null ? r.cA : r.totA), d = r.dA;
    if(o == null && c == null && d == null) return;
    rows.push({ row:r.row, name: nm || carry, group: carry, basis,
                o: o == null ? null : o, c: c == null ? null : c, d: d == null ? null : d,
                key: coverKey(nm, basis, carry) });
  });
  const pick = (k, f) => { const x = rows.find(r => r.key === k); return x ? x[f] : null; };
  const vals = f => {
    const v = {};
    ["matD","matI","mat","labD","labI","lab","expD","exp","net","admin","profit","supply","vat","total"]
      .forEach(k => v[k] = pick(k, f));
    if(v.mat == null) v.mat = v.matD;
    if(v.lab == null && (v.labD != null || v.labI != null)) v.lab = (v.labD||0) + (v.labI||0);
    if(v.exp == null) v.exp = v.expD;
    v.direct = (v.mat||0) + (v.labD != null ? v.labD : (v.lab||0)) + (v.expD != null ? v.expD : (v.exp||0));
    if(v.net == null && v.mat != null) v.net = (v.mat||0) + (v.lab||0) + (v.exp||0);
    if(v.supply == null && v.net != null) v.supply = (v.net||0) + (v.admin||0) + (v.profit||0);
    if(v.total == null && v.supply != null) v.total = (v.supply||0) + (v.vat||0);
    return v;
  };
  return { src, rows, o: vals("o"), c: vals("c"), d: vals("d"),
           hasO: rows.some(r => r.o != null) };
}

/* ───────── 4. 구조화 ─────────
   업로드한 시트들을 내역서 항목 / 일위대가 호표 / 자재 근거로 정리한다. */
function buildModel(files){
  const model = { boq: [], hopyo: [], mats: [], equips: [], compare: [], compareSum: null, cover: null, warns: [] };

  files.forEach(f => {
    f.sheets.forEach(sh => {
      const kind = f.kind;
      if(kind === "boq" || kind === "cover"){
        if(kind === "cover" || isCoverSheet(sh)){
          const cv = buildCover(sh, f.fname + " / " + sh.name);
          if(cv.rows.length) model.cover = cv;
          return;
        }
        /* 세로형(당초·변경·증감이 행으로 내려오는) 양식이면 품목당 한 행으로 합친다 */
        const pivoted = pivotStageRows(sh);
        const recs = pivoted || sh.records;
        if(pivoted) model.warns.push(f.fname + " / " + sh.name + " : 세로형 당초·변경·증감 양식으로 인식했습니다 (" + pivoted.length + "항목)");
        let carryName = "";
        recs.forEach(r0 => {
          if(r0.name) carryName = String(r0.name).trim();
          /* 품명 칸이 비어도 수량·금액이 있으면 직전 품명을 승계해 반드시 보존한다.
             (병합셀·계속행 때문에 품명이 비는 일이 잦고, 그대로 버리면 증감액이 누락된다) */
          const hasVal = ["qty","totP","totA","matA","labA","expA",
                          "oQty","oP","oA","cQty","cP","cA","dQty","dA"]
                         .some(k => r0[k] != null && r0[k] !== 0);
          if(!r0.name && !hasVal) return;
          const r = Object.assign({}, r0);
          if(!r.name){ r.name = carryName; r.nameCarried = true; }
          if(!r.name) return;
          const tag = { src: f.fname + " / " + sh.name, sheet: sh.name };
          if(r.isCompare){
            if(r.isSum) model.compareSum = Object.assign(tag, r);
            else model.compare.push(Object.assign({}, tag, r));
            return;
          }
          if(r.isSum) return;
          model.boq.push(Object.assign({}, tag, r));
        });
      }else if(kind === "uprice" || kind === "unit"){
        let cur = null;
        sh.records.forEach(r => {
          const isHead = r.isHoHead || (r.ho && !cur) ;
          if(r.isHoHead || (r.ho && (!cur || cur.hoKey !== r.ho))){
            cur = {
              id: uid(), src: f.fname + " / " + sh.name, kind,
              no: r.hoNo || null, hoKey: r.ho || ("제"+(r.hoNo||model.hopyo.length+1)+"호표"),
              title: String(r.name||"").replace(/(?:제\s*)?\d+\s*호\s*표/,"").trim() || r.ho || "",
              spec: r.spec, unit: r.unit || "", rows: [], sumRow: null, row: r.row
            };
            model.hopyo.push(cur);
            if(r.qty == null && r.totA == null) return;
          }
          if(!cur){
            cur = { id: uid(), src: f.fname + " / " + sh.name, kind, no:null,
                    hoKey:"호표 미상", title: sh.name, spec:"", unit:"", rows:[], sumRow:null, row:r.row };
            model.hopyo.push(cur);
          }
          if(r.isSum){ cur.sumRow = r; return; }
          cur.rows.push(r);
        });
      }else if(kind === "mat"){
        sh.records.forEach(r => {
          if(r.isSum || !r.name) return;
          model.mats.push(Object.assign({ src: f.fname + " / " + sh.name }, r));
        });
      }else if(kind === "equip"){
        sh.records.forEach(r => {
          if(r.isSum || !r.name) return;
          model.equips.push(Object.assign({ src: f.fname + " / " + sh.name }, r));
        });
      }
    });
  });

  /* 호표 제목이 비면 첫 행 이름으로 메운다 */
  model.hopyo.forEach(h => {
    if(!h.title && h.rows.length) h.title = h.rows[0].name;
    h.calcMat = h.rows.reduce((a,r)=> a + (r.matA != null ? r.matA : (r.matP!=null&&r.qty!=null ? r.matP*r.qty : 0)), 0);
    h.calcLab = h.rows.reduce((a,r)=> a + (r.labA != null ? r.labA : (r.labP!=null&&r.qty!=null ? r.labP*r.qty : 0)), 0);
    h.calcExp = h.rows.reduce((a,r)=> a + (r.expA != null ? r.expA : (r.expP!=null&&r.qty!=null ? r.expP*r.qty : 0)), 0);
    h.calcTot = h.rows.reduce((a,r)=> {
      if(r.totA != null) return a + r.totA;
      const s = (r.matA||0)+(r.labA||0)+(r.expA||0);
      if(s) return a + s;
      if(r.totP != null && r.qty != null) return a + r.totP*r.qty;
      return a;
    }, 0);
    h.declared = h.sumRow ? (h.sumRow.totA != null ? h.sumRow.totA
      : ((h.sumRow.matA||0)+(h.sumRow.labA||0)+(h.sumRow.expA||0)) || h.sumRow.totP) : null;
  });
  return model;
}

/* 품셈 매칭: 품명+규격 토큰 겹침 점수 */
function tokens(s){
  return String(s||"").replace(/[()\[\]·,/]/g," ").split(/\s+/).map(t=>t.trim()).filter(t=>t.length>1);
}
function matchPumsem(name, spec, unit){
  const a = norm(name), b = norm(spec);
  let best = null, bestScore = 0;
  for(const p of STD.pumsem){
    const pn = norm(p.name), ps = norm(p.spec);
    let sc = 0;
    if(pn && (a.includes(pn) || pn.includes(a))) sc += 5;
    else {
      const ts = tokens(p.name).filter(t => a.includes(norm(t)));
      sc += ts.length * 2;
    }
    if(ps){
      const st = tokens(p.spec).filter(t => (b+a).includes(norm(t)));
      sc += st.length;
    }
    if(unit && p.unit && norm(unit) === norm(p.unit)) sc += 2;
    else if(unit && p.unit && norm(unit) !== norm(p.unit)) sc -= 1;
    if(sc > bestScore){ bestScore = sc; best = p; }
  }
  return bestScore >= 5 ? { item: best, score: bestScore } : null;
}
