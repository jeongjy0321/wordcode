/* ════════════════════════════════════════════════════════════════
   한글 문서(.hwpx) 생성기 — OWPML(KS X 6101) 패키지를 브라우저에서 직접 조립
   · 이진 .hwp(한컴 전용 바이너리)는 브라우저에서 만들 수 없어,
     한글 2014 이상이 바로 열고 .hwp로 저장할 수 있는 공개표준 .hwpx로 내보냅니다.
   ════════════════════════════════════════════════════════════════ */

/* ───── ZIP (STORE, 무압축) ───── */
const CRC_TBL = (() => {
  const t = new Uint32Array(256);
  for(let i = 0; i < 256; i++){
    let c = i;
    for(let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    t[i] = c >>> 0;
  }
  return t;
})();
function crc32(u8){
  let c = 0xFFFFFFFF;
  for(let i = 0; i < u8.length; i++) c = CRC_TBL[(c ^ u8[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}
function zipStore(entries){
  const enc = new TextEncoder();
  const parts = [], central = [];
  let off = 0;
  const DT = 0x5821, DD = 0x0000; // 2024-01-01 00:00
  entries.forEach(e => {
    const name = enc.encode(e.name);
    const data = e.data instanceof Uint8Array ? e.data : enc.encode(e.data);
    const crc = crc32(data);
    const lh = new Uint8Array(30 + name.length);
    const dv = new DataView(lh.buffer);
    dv.setUint32(0, 0x04034b50, true);
    dv.setUint16(4, 20, true); dv.setUint16(6, 0, true); dv.setUint16(8, 0, true);
    dv.setUint16(10, DD, true); dv.setUint16(12, DT, true);
    dv.setUint32(14, crc, true);
    dv.setUint32(18, data.length, true); dv.setUint32(22, data.length, true);
    dv.setUint16(26, name.length, true); dv.setUint16(28, 0, true);
    lh.set(name, 30);
    parts.push(lh, data);
    const ch = new Uint8Array(46 + name.length);
    const cv = new DataView(ch.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true); cv.setUint16(6, 20, true);
    cv.setUint16(8, 0, true); cv.setUint16(10, 0, true);
    cv.setUint16(12, DD, true); cv.setUint16(14, DT, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, data.length, true); cv.setUint32(24, data.length, true);
    cv.setUint16(28, name.length, true);
    cv.setUint32(42, off, true);
    ch.set(name, 46);
    central.push(ch);
    off += lh.length + data.length;
  });
  const cdSize = central.reduce((a, c) => a + c.length, 0);
  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, entries.length, true); ev.setUint16(10, entries.length, true);
  ev.setUint32(12, cdSize, true); ev.setUint32(16, off, true);
  const all = parts.concat(central, [end]);
  const total = all.reduce((a, c) => a + c.length, 0);
  const out = new Uint8Array(total);
  let p = 0;
  all.forEach(c => { out.set(c, p); p += c.length; });
  return out;
}

/* ───── 공통 ───── */
const NS = 'xmlns:ha="http://www.hancom.co.kr/hwpml/2011/app" ' +
           'xmlns:hp="http://www.hancom.co.kr/hwpml/2011/paragraph" ' +
           'xmlns:hp10="http://www.hancom.co.kr/hwpml/2016/paragraph" ' +
           'xmlns:hs="http://www.hancom.co.kr/hwpml/2011/section" ' +
           'xmlns:hc="http://www.hancom.co.kr/hwpml/2011/core" ' +
           'xmlns:hh="http://www.hancom.co.kr/hwpml/2011/head" ' +
           'xmlns:hhs="http://www.hancom.co.kr/hwpml/2011/history" ' +
           'xmlns:hm="http://www.hancom.co.kr/hwpml/2011/master-page" ' +
           'xmlns:opf="http://www.idpf.org/2007/opf/" ' +
           'xmlns:ooxmlchart="http://www.hancom.co.kr/hwpml/2016/ooxmlchart" ' +
           'xmlns:hwpunitchar="http://www.hancom.co.kr/hwpml/2016/HwpUnitChar" ' +
           'xmlns:epub="http://www.idpf.org/2007/ops" ' +
           'xmlns:config="urn:oasis:names:tc:opendocument:xmlns:config:1.0"';
const XD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
function xe(s){
  return String(s == null ? "" : s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/\u00a0/g, " ");
}
/* A4 세로, 여백 상20·하15·좌우30mm (HWPUNIT = 1/7200인치) */
const PG = { w:59528, h:84186, ml:8504, mr:8504, mt:5668, mb:4252, hd:4252, ft:4252 };
const TEXTW = PG.w - PG.ml - PG.mr;   /* 42520 */

/* ───── 글자/문단 모양 수집 ───── */
function styleBank(){
  const chars = [], cmap = {};
  const charId = (pt, bold, color, sp) => {
    const s = Math.max(-45, Math.min(45, Math.round(sp || 0)));
    const k = pt + "|" + (bold ? 1 : 0) + "|" + color + "|" + s;
    if(cmap[k] != null) return cmap[k];
    const id = chars.length;
    chars.push({ h: Math.round(pt * 100), bold: !!bold, color, sp: s });
    cmap[k] = id;
    return id;
  };
  charId(10, false, "#000000", 0);   /* 0 — 기본 */
  return { chars, charId };
}
function charPrXml(c, id){
  const L = ["hangul","latin","hanja","japanese","other","symbol","user"];
  const at = (v) => L.map(l => `${l}="${v}"`).join(" ");
  return `<hh:charPr id="${id}" height="${c.h}" textColor="${c.color}" shadeColor="none" useFontSpace="0" useKerning="0" symMark="NONE" borderFillIDRef="1">` +
    `<hh:fontRef ${at(0)}/><hh:ratio ${at(100)}/><hh:spacing ${at(c.sp || 0)}/><hh:relSz ${at(100)}/><hh:offset ${at(0)}/>` +
    (c.bold ? "<hh:bold/>" : "") +
    `<hh:underline type="NONE" shape="SOLID" color="#000000"/>` +
    `<hh:strikeout shape="NONE" color="#000000"/>` +
    `<hh:outline type="NONE"/>` +
    `<hh:shadow type="NONE" color="#C0C0C0" offsetX="10" offsetY="10"/>` +
    `</hh:charPr>`;
}
const ALIGNS = ["LEFT", "CENTER", "RIGHT", "JUSTIFY"];
const PP_TBL = 4;   /* 표를 담는 문단 — 줄간격 100% */
function paraPrXml(id, align, lsp){
  return `<hh:paraPr id="${id}" tabPrIDRef="0" condense="0" fontLineHeight="0" snapToGrid="1" suppressLineNumbers="0" checked="0">` +
    `<hh:align horizontal="${align}" vertical="BASELINE"/>` +
    `<hh:heading type="NONE" idRef="0" level="0"/>` +
    `<hh:breakSetting breakLatinWord="KEEP_WORD" breakNonLatinWord="BREAK_WORD" widowOrphan="0" keepWithNext="0" keepLines="0" pageBreakBefore="0" lineWrap="BREAK"/>` +
    `<hh:autoSpacing eAsianEng="0" eAsianNum="0"/>` +
    `<hh:margin><hc:intent value="0" unit="HWPUNIT"/><hc:left value="0" unit="HWPUNIT"/><hc:right value="0" unit="HWPUNIT"/><hc:prev value="0" unit="HWPUNIT"/><hc:next value="0" unit="HWPUNIT"/></hh:margin>` +
    `<hh:lineSpacing type="PERCENT" value="${lsp || 150}" unit="HWPUNIT"/>` +
    `<hh:border borderFillIDRef="1" offsetLeft="0" offsetRight="0" offsetTop="0" offsetBottom="0" connect="0" ignoreMargin="0"/>` +
    `</hh:paraPr>`;
}
function borderFillXml(id, solid){
  const t = solid ? "SOLID" : "NONE";
  const b = n => `<hh:${n} type="${t}" width="0.12 mm" color="#000000"/>`;
  return `<hh:borderFill id="${id}" threeD="0" shadow="0" centerLine="NONE" breakCellSeparateLine="0">` +
    `<hh:slash type="NONE" Crooked="0" isCounter="0"/><hh:backSlash type="NONE" Crooked="0" isCounter="0"/>` +
    b("leftBorder") + b("rightBorder") + b("topBorder") + b("bottomBorder") +
    `<hh:diagonal type="SOLID" width="0.1 mm" color="#000000"/></hh:borderFill>`;
}

/* ───── DOM → 본문 ───── */
function hxLineSeg(w){
  return `<hp:linesegarray><hp:lineseg textpos="0" vertpos="0" vertsize="1000" textheight="1000" baseline="850" spacing="600" horzpos="0" horzsize="${w}" flags="393216"/></hp:linesegarray>`;
}
function hxPara(runs, paraPr, width, extra){
  return `<hp:p id="0" paraPrIDRef="${paraPr}" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0">` +
    (extra || "") + (runs || `<hp:run charPrIDRef="0"><hp:t></hp:t></hp:run>`) +
    hxLineSeg(width || TEXTW) + `</hp:p>`;
}
function hxBuild(root){
  const B = styleBank();
  let tblId = 1;

  const cssColor = (el) => {
    const c = getComputedStyle(el).color;
    const m = c.match(/(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/);
    if(!m) return "#000000";
    const r = +m[1], g = +m[2], b = +m[3];
    if(r > 120 && r - g > 50 && r - b > 50) return "#C00000";
    if(b > 120 && b - r > 50 && b - g > 30) return "#1B5FA8";
    if(r < 90 && g < 90 && b < 90) return "#000000";
    return "#" + [r, g, b].map(v => v.toString(16).padStart(2, "0")).join("").toUpperCase();
  };
  const ptOf = (el) => {
    const px = parseFloat(getComputedStyle(el).fontSize) || 13;
    return Math.max(7, Math.min(24, Math.round(px * 0.75 * 2) / 2));
  };
  const boldOf = (el) => {
    const w = getComputedStyle(el).fontWeight;
    return (w === "bold" || Number(w) >= 600);
  };
  const alignOf = (el) => {
    const a = getComputedStyle(el).textAlign;
    return a === "center" ? 1 : (a === "right" || a === "end") ? 2 : 0;
  };
  /* CSS letter-spacing(px) → 한글 자간(글자 크기의 %) */
  const spOf = (el) => {
    const cs = getComputedStyle(el);
    const ls = parseFloat(cs.letterSpacing);
    const fs = parseFloat(cs.fontSize);
    if(!isFinite(ls) || !fs) return 0;
    return Math.max(-20, Math.min(30, Math.round(ls / fs * 100)));
  };

  /* 인라인 노드 목록 → 줄(line) 단위 run 문자열 */
  const ctxOf = (n) => B.charId(ptOf(n), boldOf(n), cssColor(n), spOf(n));
  function runLines(nodes, baseCtx){
    const lines = [[]];
    (function walk(list, ctx){
      Array.from(list).forEach(c => {
        if(c.nodeType === 3){
          const t = c.nodeValue.replace(/\s+/g, " ");
          if(t.trim() === "") return;
          lines[lines.length - 1].push({ t, c: ctx });
        }else if(c.nodeType === 1){
          if(c.tagName === "BR"){ lines.push([]); return; }
          if(getComputedStyle(c).display === "none") return;
          walk(c.childNodes, ctxOf(c));
          if(c.classList && (c.classList.contains("no") || c.classList.contains("lb")))
            lines[lines.length - 1].push({ t: " ", c: ctx });
        }
      });
    })(nodes, baseCtx);
    return lines
      .map(ls => ls.map(x => `<hp:run charPrIDRef="${x.c}"><hp:t>${xe(x.t)}</hp:t></hp:run>`).join(""))
      .filter(x => x !== "");
  }
  function paraNodes(nodes, owner, width){
    const runs = runLines(nodes, ctxOf(owner));
    const pp = alignOf(owner);
    return runs.map(r => hxPara(r, pp, width)).join("");
  }
  function paraFrom(node, width){
    let out = paraNodes(node.childNodes, node, width);
    if(!out) return hxPara("", alignOf(node), width);
    if(node.tagName === "LI") out = out.replace("<hp:t>", "<hp:t>· ");
    return out;
  }

  /* 표 */
  function tableXml(tbl, width, tight){
    const trs = Array.from(tbl.rows);
    if(!trs.length) return "";
    let maxc = 0;
    trs.forEach(r => {
      let n = 0;
      Array.from(r.cells).forEach(c => n += (c.colSpan || 1));
      maxc = Math.max(maxc, n);
    });
    /* 화면에 그려진 폭 비율로 칸 너비 배분 */
    const base = trs.reduce((best, r) => {
      let n = 0; Array.from(r.cells).forEach(c => n += (c.colSpan || 1));
      return n === maxc && !best ? r : best;
    }, null) || trs[0];
    const ws = [];
    Array.from(base.cells).forEach(c => {
      const span = c.colSpan || 1;
      const w = (c.getBoundingClientRect().width || 60) / span;
      for(let i = 0; i < span; i++) ws.push(w);
    });
    while(ws.length < maxc) ws.push(60);
    const sum = ws.reduce((a, b) => a + b, 0) || 1;
    const cw = ws.map(w => Math.max(500, Math.round(w / sum * width)));
    const fix = width - cw.reduce((a, b) => a + b, 0);
    cw[cw.length - 1] += fix;

    const grid = [];
    let totalH = 0;
    const rowsXml = trs.map((tr, ri) => {
      if(!grid[ri]) grid[ri] = [];
      const hRaw = tr.getBoundingClientRect().height || 20;
      const rh = Math.max(900, Math.round(hRaw * 72));
      totalH += rh;
      let col = 0;
      const cells = Array.from(tr.cells).map(td => {
        while(grid[ri][col]) col++;
        const cs = td.colSpan || 1, rs = td.rowSpan || 1;
        for(let r = 0; r < rs; r++){
          if(!grid[ri + r]) grid[ri + r] = [];
          for(let c = 0; c < cs; c++) grid[ri + r][col + c] = 1;
        }
        let w = 0;
        for(let c = 0; c < cs; c++) w += (cw[col + c] || 600);
        const inner = blocksOf(td, w - 300);
        const addr = col;
        col += cs;
        return `<hp:tc name="" header="${td.tagName === "TH" ? 1 : 0}" hasMargin="0" protect="0" editable="0" dirty="0" borderFillIDRef="2">` +
          `<hp:subList id="" textDirection="HORIZONTAL" lineWrap="BREAK" vertAlign="CENTER" linkListIDRef="0" linkListNextIDRef="0" textWidth="0" textHeight="0" hasTextRef="0" hasNumRef="0">` +
          (inner || hxPara("", 0, w - 300)) + `</hp:subList>` +
          `<hp:cellAddr colAddr="${addr}" rowAddr="${ri}"/>` +
          `<hp:cellSpan colSpan="${cs}" rowSpan="${rs}"/>` +
          `<hp:cellSz width="${w}" height="${rh}"/>` +
          `<hp:cellMargin left="141" right="141" top="56" bottom="56"/></hp:tc>`;
      }).join("");
      return `<hp:tr>${cells}</hp:tr>`;
    }).join("");

    const id = tblId++;
    const tx = `<hp:tbl id="${id}" zOrder="0" numberingType="TABLE" textWrap="TOP_AND_BOTTOM" textFlow="BOTH_SIDES" lock="0" dropcapstyle="None" pageBreak="CELL" repeatHeader="1" rowCnt="${trs.length}" colCnt="${maxc}" cellSpacing="0" borderFillIDRef="2" noAdjust="0">` +
      `<hp:sz width="${width}" widthRelTo="ABSOLUTE" height="${totalH}" heightRelTo="ABSOLUTE" protect="0"/>` +
      `<hp:pos treatAsChar="1" affectLSpacing="0" flowWithText="1" allowOverlap="0" holdAnchorAndSO="0" vertRelTo="PARA" horzRelTo="COLUMN" vertAlign="TOP" horzAlign="LEFT" vertOffset="0" horzOffset="0"/>` +
      `<hp:outMargin left="0" right="0" top="0" bottom="${tight ? 0 : 142}"/>` +
      `<hp:inMargin left="141" right="141" top="56" bottom="56"/>` +
      rowsXml + `</hp:tbl>`;
    return hxPara(`<hp:run charPrIDRef="0">${tx}</hp:run>`, PP_TBL, width);
  }

  function isBlockEl(k){
    if(k.tagName === "TABLE") return true;
    if(k.tagName === "BR") return false;
    return !/^(inline|contents|none)/.test(getComputedStyle(k).display);
  }
  function hasBlockChild(e){ return Array.from(e.children).some(isBlockEl); }
  /* 블록 자식이 있으면 쪼개고, 없으면 노드 전체를 한 문단으로.
     블록 자식 사이에 끼인 글월·인라인도 버리지 않고 모아서 문단으로 만든다. */
  function blocksOf(node, width){
    const w = width || TEXTW;
    if(!hasBlockChild(node)) return paraFrom(node, w);
    let out = "", buf = [];
    const flush = () => { if(buf.length){ out += paraNodes(buf, node, w); buf = []; } };
    Array.from(node.childNodes).forEach(c => {
      if(c.nodeType === 3){ if(c.nodeValue.trim()) buf.push(c); return; }
      if(c.nodeType !== 1) return;
      if(getComputedStyle(c).display === "none") return;
      if(c.classList && c.classList.contains("bz-head")){ flush(); out += headBlock(c); return; }
      if(!isBlockEl(c)){ buf.push(c); return; }
      flush();
      out += (c.tagName === "TABLE") ? tableXml(c, Math.max(2000, w - 120)) : blocksOf(c, w);
    });
    flush();
    return out || hxPara("", 0, w);
  }

  /* 머리(등록번호표 · 업무보고 · 결재란)는 3칸 표로 나란히 */
  function headBlock(head){
    const reg = head.querySelector(".bz-reg"), sign = head.querySelector(".bz-sign");
    const name = head.querySelector(".bz-name");
    if(!reg || !sign) return blocksOf(head, TEXTW);
    /* 화면에 잡힌 세 칸 비율 그대로 본문 폭을 꽉 채운다 */
    const px = [reg, name, sign].map(k => (k ? k.getBoundingClientRect().width : 0) || 0);
    const psum = px[0] + px[1] + px[2];
    let w1 = 13000, w3 = 18000;
    if(psum > 10){
      w1 = Math.round(TEXTW * px[0] / psum);
      w3 = Math.round(TEXTW * px[2] / psum);
    }
    const w2 = TEXTW - w1 - w3;
    /* 속 표의 높이를 미리 재서 바깥 칸과 테두리를 꼭 맞춘다 */
    const tblH = (t) => Array.from(t.rows).reduce((a, tr) =>
      a + Math.max(900, Math.round((tr.getBoundingClientRect().height || 20) * 72)), 0);
    const H = Math.max(tblH(reg), tblH(sign), 5000);
    /* 바깥 칸 자체에도 테두리를 둘러, 속 표의 바깥선이 칸 경계에서 잘려도 선이 남게 한다 */
    const cell = (inner, w, i, box) =>
      `<hp:tc name="" header="0" hasMargin="0" protect="0" editable="0" dirty="0" borderFillIDRef="${box ? 2 : 1}">` +
      `<hp:subList id="" textDirection="HORIZONTAL" lineWrap="BREAK" vertAlign="CENTER" linkListIDRef="0" linkListNextIDRef="0" textWidth="0" textHeight="0" hasTextRef="0" hasNumRef="0">${inner}</hp:subList>` +
      `<hp:cellAddr colAddr="${i}" rowAddr="0"/><hp:cellSpan colSpan="1" rowSpan="1"/>` +
      `<hp:cellSz width="${w}" height="${H}"/><hp:cellMargin left="0" right="0" top="0" bottom="0"/></hp:tc>`;
    const nameCtx = name ? ctxOf(name) : B.charId(20, true, "#000000", 9);
    const mid = hxPara(`<hp:run charPrIDRef="${nameCtx}"><hp:t>${xe(name ? name.textContent.trim() : "업 무 보 고")}</hp:t></hp:run>`, 1, w2);
    const tx = `<hp:tbl id="${tblId++}" zOrder="0" numberingType="NONE" textWrap="TOP_AND_BOTTOM" textFlow="BOTH_SIDES" lock="0" dropcapstyle="None" pageBreak="CELL" repeatHeader="0" rowCnt="1" colCnt="3" cellSpacing="0" borderFillIDRef="1" noAdjust="0">` +
      `<hp:sz width="${TEXTW}" widthRelTo="ABSOLUTE" height="${H}" heightRelTo="ABSOLUTE" protect="0"/>` +
      `<hp:pos treatAsChar="1" affectLSpacing="0" flowWithText="1" allowOverlap="0" holdAnchorAndSO="0" vertRelTo="PARA" horzRelTo="COLUMN" vertAlign="TOP" horzAlign="LEFT" vertOffset="0" horzOffset="0"/>` +
      `<hp:outMargin left="0" right="0" top="0" bottom="283"/><hp:inMargin left="0" right="0" top="0" bottom="0"/>` +
      `<hp:tr>${cell(tableXml(reg, w1 - 60, 1), w1, 0, 1)}${cell(mid, w2, 1, 0)}${cell(tableXml(sign, w3 - 60, 1), w3, 2, 1)}</hp:tr></hp:tbl>`;
    return hxPara(`<hp:run charPrIDRef="0">${tx}</hp:run>`, PP_TBL, TEXTW);
  }

  const body = blocksOf(root, TEXTW);

  const secPr = `<hp:secPr id="" textDirection="HORIZONTAL" spaceColumns="1134" tabStop="8000" tabStopVal="4000" tabStopUnit="HWPUNIT" outlineShapeIDRef="0" memoShapeIDRef="0" textVerticalWidthHead="0" masterPageCnt="0">` +
    `<hp:grid lineGrid="0" charGrid="0" wonggojiFormat="0" strtnum="0"/>` +
    `<hp:startNum pageStartsOn="BOTH" page="0" pic="0" tbl="0" equation="0"/>` +
    `<hp:visibility hideFirstHeader="0" hideFirstFooter="0" hideFirstMasterPage="0" border="SHOW_ALL" fill="SHOW_ALL" hideFirstPageNum="0" hideFirstEmptyLine="0" showLineNumber="0"/>` +
    `<hp:lineNumberShape restartType="0" countBy="0" distance="0" startNumber="0"/>` +
    `<hp:pagePr landscape="WIDELY" width="${PG.w}" height="${PG.h}" gutterType="LEFT_ONLY">` +
    `<hp:margin header="${PG.hd}" footer="${PG.ft}" gutter="0" left="${PG.ml}" right="${PG.mr}" top="${PG.mt}" bottom="${PG.mb}"/></hp:pagePr>` +
    `<hp:footNotePr><hp:autoNumFormat type="DIGIT" userChar="" prefixChar="" suffixChar=")" supscript="0"/><hp:noteLine length="-1" type="SOLID" width="0.12 mm" color="#000000"/><hp:noteSpacing betweenNotes="283" belowLine="567" aboveLine="850"/><hp:numbering type="CONTINUOUS" newNum="1"/><hp:placement place="EACH_COLUMN" beneathText="0"/></hp:footNotePr>` +
    `<hp:endNotePr><hp:autoNumFormat type="DIGIT" userChar="" prefixChar="" suffixChar=")" supscript="0"/><hp:noteLine length="14692344" type="SOLID" width="0.12 mm" color="#000000"/><hp:noteSpacing betweenNotes="0" belowLine="567" aboveLine="850"/><hp:numbering type="CONTINUOUS" newNum="1"/><hp:placement place="END_OF_DOCUMENT" beneathText="0"/></hp:endNotePr>` +
    `<hp:pageBorderFill type="BOTH" borderFillIDRef="1" textBorder="PAPER" headerInside="0" footerInside="0" fillArea="PAPER"><hp:offset left="1417" right="1417" top="1417" bottom="1417"/></hp:pageBorderFill>` +
    `<hp:pageBorderFill type="EVEN" borderFillIDRef="1" textBorder="PAPER" headerInside="0" footerInside="0" fillArea="PAPER"><hp:offset left="1417" right="1417" top="1417" bottom="1417"/></hp:pageBorderFill>` +
    `<hp:pageBorderFill type="ODD" borderFillIDRef="1" textBorder="PAPER" headerInside="0" footerInside="0" fillArea="PAPER"><hp:offset left="1417" right="1417" top="1417" bottom="1417"/></hp:pageBorderFill>` +
    `</hp:secPr><hp:ctrl><hp:colPr id="" type="NEWSPAPER" layout="LEFT" colCount="1" sameSz="1" sameGap="0"/></hp:ctrl>`;

  const first = `<hp:p id="0" paraPrIDRef="0" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0">` +
    `<hp:run charPrIDRef="${B.charId(7, false, "#000000")}">${secPr}<hp:t></hp:t></hp:run>` +
    hxLineSeg(TEXTW) + `</hp:p>`;

  const section = XD + `<hs:sec ${NS}>${first}${body}</hs:sec>`;
  const header = XD + `<hh:head ${NS} version="1.4" secCnt="1">` +
    `<hh:beginNum page="1" footnote="1" endnote="1" pic="1" tbl="1" equation="1"/>` +
    `<hh:refList>` +
    `<hh:fontfaces itemCnt="7">` +
      ["HANGUL","LATIN","HANJA","JAPANESE","OTHER","SYMBOL","USER"].map(l =>
        `<hh:fontface lang="${l}" fontCnt="1"><hh:font id="0" face="함초롬바탕" type="TTF" isEmbedded="0"><hh:typeInfo familyType="FCAT_GOTHIC" weight="6" proportion="4" contrast="0" strokeVariation="1" armStyle="0" letterform="0" midline="0" xHeight="0"/></hh:font></hh:fontface>`
      ).join("") +
    `</hh:fontfaces>` +
    `<hh:borderFills itemCnt="2">${borderFillXml(1, false)}${borderFillXml(2, true)}</hh:borderFills>` +
    `<hh:charProperties itemCnt="${B.chars.length}">${B.chars.map((c, i) => charPrXml(c, i)).join("")}</hh:charProperties>` +
    `<hh:tabProperties itemCnt="1"><hh:tabPr id="0" autoTabLeft="0" autoTabRight="0"/></hh:tabProperties>` +
    `<hh:numberings itemCnt="0"/>` +
    `<hh:paraProperties itemCnt="5">${ALIGNS.map((a, i) => paraPrXml(i, a)).join("")}${paraPrXml(PP_TBL, "LEFT", 100)}</hh:paraProperties>` +
    `<hh:styles itemCnt="1"><hh:style id="0" type="PARA" name="바탕글" engName="Normal" paraPrIDRef="0" charPrIDRef="0" nextStyleIDRef="0" langID="1042" lockForm="0"/></hh:styles>` +
    `</hh:refList>` +
    `<hh:compatibleDocument targetProgram="HWP201X"><hh:layoutCompatibility/></hh:compatibleDocument>` +
    `<hh:docOption><hh:linkinfo path="" pageInherit="0" footnoteInherit="0"/></hh:docOption>` +
    `</hh:head>`;
  return { header, section };
}

/* ───── 패키지 조립 ───── */
function buildHwpx(paperEl, title){
  const { header, section } = hxBuild(paperEl);
  const version = XD +
    `<hv:HCFVersion xmlns:hv="http://www.hancom.co.kr/hwpml/2011/version" tagetApplication="WORDPROCESSOR" major="5" minor="1" micro="0" buildNumber="0" os="1" xmlVersion="1.4" application="Hancom Office Hangul" appVersion="9, 1, 1, 5656 WIN32LEWindows_Unknown_Version"/>`;
  const container = XD +
    `<ocf:container xmlns:ocf="urn:oasis:names:tc:opendocument:xmlns:container" xmlns:hpf="http://www.hancom.co.kr/schema/2011/hpf">` +
    `<ocf:rootfiles><ocf:rootfile full-path="Contents/content.hpf" media-type="application/hwpml-package+xml"/></ocf:rootfiles></ocf:container>`;
  const manifest = XD +
    `<odf:manifest xmlns:odf="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" version="1.2"></odf:manifest>`;
  const hpf = XD +
    `<opf:package xmlns:opf="http://www.idpf.org/2007/opf/" xmlns:ha="http://www.hancom.co.kr/hwpml/2011/app" version="" unique-identifier="" id="">` +
    `<opf:metadata xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:opf="http://www.idpf.org/2007/opf/">` +
    `<opf:title>${xe(title || "업무보고")}</opf:title><opf:language>ko</opf:language>` +
    `<opf:meta name="creator" content="text"></opf:meta><opf:meta name="subject" content="text"></opf:meta>` +
    `<opf:meta name="description" content="text"></opf:meta><opf:meta name="lastsaveby" content="text"></opf:meta>` +
    `<opf:meta name="keyword" content="text"></opf:meta></opf:metadata>` +
    `<opf:manifest><opf:item id="header" href="Contents/header.xml" media-type="application/xml"/>` +
    `<opf:item id="section0" href="Contents/section0.xml" media-type="application/xml"/>` +
    `<opf:item id="settings" href="settings.xml" media-type="application/xml"/></opf:manifest>` +
    `<opf:spine><opf:itemref idref="header" linear="yes"/><opf:itemref idref="section0" linear="yes"/></opf:spine>` +
    `</opf:package>`;
  const settings = XD +
    `<ha:HWPApplicationSetting xmlns:ha="http://www.hancom.co.kr/hwpml/2011/app" xmlns:config="urn:oasis:names:tc:opendocument:xmlns:config:1.0">` +
    `<ha:CaretPosition listIDRef="0" paraIDRef="0" pos="0"/></ha:HWPApplicationSetting>`;

  return zipStore([
    { name:"mimetype", data:"application/hwp+zip" },
    { name:"version.xml", data:version },
    { name:"META-INF/container.xml", data:container },
    { name:"META-INF/manifest.xml", data:manifest },
    { name:"Contents/content.hpf", data:hpf },
    { name:"Contents/header.xml", data:header },
    { name:"Contents/section0.xml", data:section },
    { name:"settings.xml", data:settings }
  ]);
}

/* ════════════════════════════════════════════════════════════════
   Word 문서(.docx) 생성기 — OOXML WordprocessingML
   한글도 .docx를 바로 열어 .hwp로 저장할 수 있습니다.
   ════════════════════════════════════════════════════════════════ */
const W_NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" ' +
             'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
/* A4 twips(1/20pt): 210×297mm, 여백 상20·하15·좌우30mm */
const TW = { w:11906, h:16838, ml:1701, mr:1701, mt:1134, mb:851 };
const TEXTTW = TW.w - TW.ml - TW.mr;   /* 8504 */

function dxBuild(root){
  let tblSeq = 0;
  const cssColor = (el) => {
    const c = getComputedStyle(el).color;
    const m = c.match(/(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/);
    if(!m) return "000000";
    const r = +m[1], g = +m[2], b = +m[3];
    if(r > 120 && r - g > 50 && r - b > 50) return "C00000";
    if(b > 120 && b - r > 50 && b - g > 30) return "1B5FA8";
    if(r < 90 && g < 90 && b < 90) return "000000";
    return [r, g, b].map(v => v.toString(16).padStart(2, "0")).join("").toUpperCase();
  };
  const halfPt = (el) => {
    const px = parseFloat(getComputedStyle(el).fontSize) || 13;
    return Math.max(14, Math.min(48, Math.round(px * 0.75 * 2)));
  };
  const boldOf = (el) => {
    const w = getComputedStyle(el).fontWeight;
    return (w === "bold" || Number(w) >= 600);
  };
  const jcOf = (el) => {
    const a = getComputedStyle(el).textAlign;
    return a === "center" ? "center" : (a === "right" || a === "end") ? "right" : "left";
  };
  /* CSS letter-spacing(px) → Word 자간(1/20 pt) */
  const lsOf = (el) => {
    const ls = parseFloat(getComputedStyle(el).letterSpacing);
    if(!isFinite(ls)) return 0;
    return Math.max(-60, Math.min(120, Math.round(ls * 15)));
  };
  const rPr = (st) => `<w:rPr><w:rFonts w:ascii="함초롬바탕" w:eastAsia="함초롬바탕" w:hAnsi="함초롬바탕" w:cs="함초롬바탕"/>` +
    (st.b ? "<w:b/><w:bCs/>" : "") + `<w:color w:val="${st.c}"/>` +
    (st.ls ? `<w:spacing w:val="${st.ls}"/>` : "") +
    `<w:sz w:val="${st.s}"/><w:szCs w:val="${st.s}"/></w:rPr>`;

  const stOf = (n) => ({ b: boldOf(n), c: cssColor(n), s: halfPt(n), ls: lsOf(n) });
  function runLines(nodes, baseSt){
    const lines = [[]];
    (function walk(list, ctx){
      Array.from(list).forEach(c => {
        if(c.nodeType === 3){
          const t = c.nodeValue.replace(/\s+/g, " ");
          if(t.trim() === "") return;
          lines[lines.length - 1].push({ t, st: ctx });
        }else if(c.nodeType === 1){
          if(c.tagName === "BR"){ lines.push([]); return; }
          if(getComputedStyle(c).display === "none") return;
          walk(c.childNodes, stOf(c));
          if(c.classList && (c.classList.contains("no") || c.classList.contains("lb")))
            lines[lines.length - 1].push({ t: " ", st: ctx });
        }
      });
    })(nodes, baseSt);
    return lines.map(ls => ls.map(x =>
      `<w:r>${rPr(x.st)}<w:t xml:space="preserve">${xe(x.t)}</w:t></w:r>`).join("")).filter(x => x !== "");
  }
  function ppOf(owner){
    return `<w:pPr><w:spacing w:before="0" w:after="20" w:line="264" w:lineRule="auto"/><w:jc w:val="${jcOf(owner)}"/></w:pPr>`;
  }
  function paraNodes(nodes, owner){
    const pp = ppOf(owner);
    return runLines(nodes, stOf(owner)).map(r => `<w:p>${pp}${r}</w:p>`).join("");
  }
  function paraFrom(node){
    let out = paraNodes(node.childNodes, node);
    if(!out) return `<w:p>${ppOf(node)}</w:p>`;
    if(node.tagName === "LI") out = out.replace('<w:t xml:space="preserve">', '<w:t xml:space="preserve">· ');
    return out;
  }
  const EMPTY_P = `<w:p><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr></w:p>`;
  const BRD = (on) => {
    const v = on ? `w:val="single" w:sz="4" w:space="0" w:color="000000"` : `w:val="none" w:sz="0" w:space="0" w:color="auto"`;
    return `<w:tblBorders><w:top ${v}/><w:left ${v}/><w:bottom ${v}/><w:right ${v}/><w:insideH ${v}/><w:insideV ${v}/></w:tblBorders>`;
  };
  function isBlockEl(k){
    if(k.tagName === "TABLE") return true;
    if(k.tagName === "BR") return false;
    return !/^(inline|contents|none)/.test(getComputedStyle(k).display);
  }
  function hasBlockChild(e){ return Array.from(e.children).some(isBlockEl); }

  function tableXml(tbl, width, bordered){
    const trs = Array.from(tbl.rows);
    if(!trs.length) return EMPTY_P;
    let maxc = 0;
    trs.forEach(r => {
      let n = 0;
      Array.from(r.cells).forEach(c => n += (c.colSpan || 1));
      maxc = Math.max(maxc, n);
    });
    let base = trs[0];
    trs.forEach(r => {
      let n = 0; Array.from(r.cells).forEach(c => n += (c.colSpan || 1));
      if(n === maxc && base === trs[0] && r !== trs[0]) base = r;
    });
    let bn = 0; Array.from(base.cells).forEach(c => bn += (c.colSpan || 1));
    if(bn !== maxc) base = trs.find(r => {
      let n = 0; Array.from(r.cells).forEach(c => n += (c.colSpan || 1));
      return n === maxc;
    }) || trs[0];
    const ws = [];
    Array.from(base.cells).forEach(c => {
      const span = c.colSpan || 1;
      const w = (c.getBoundingClientRect().width || 60) / span;
      for(let i = 0; i < span; i++) ws.push(w);
    });
    while(ws.length < maxc) ws.push(60);
    const sum = ws.reduce((a, b) => a + b, 0) || 1;
    const cw = ws.map(w => Math.max(240, Math.round(w / sum * width)));
    cw[cw.length - 1] += width - cw.reduce((a, b) => a + b, 0);

    /* rowspan 추적: 이어지는 행에 vMerge 빈 칸을 채워 넣는다 */
    const pend = {};   /* colIndex → {left, w} */
    const rowsXml = trs.map((tr, ri) => {
      const hpx = tr.getBoundingClientRect().height || 20;
      const trh = `<w:trPr><w:trHeight w:hRule="atLeast" w:val="${Math.max(260, Math.round(hpx * 15))}"/>${
        Array.from(tr.cells).some(c => c.tagName === "TH") && ri === 0 ? "<w:tblHeader/>" : ""}</w:trPr>`;
      const out = [];
      let col = 0;
      const cont = () => {
        while(pend[col] && pend[col].left > 0){
          out.push(`<w:tc><w:tcPr><w:tcW w:w="${pend[col].w}" w:type="dxa"/><w:vMerge/><w:vAlign w:val="center"/></w:tcPr>${EMPTY_P}</w:tc>`);
          pend[col].left--;
          if(pend[col].left === 0) delete pend[col];
          col++;
        }
      };
      cont();
      Array.from(tr.cells).forEach(td => {
        const cs = td.colSpan || 1, rs = td.rowSpan || 1;
        let w = 0;
        for(let c = 0; c < cs; c++) w += (cw[col + c] || 300);
        const fill = td.tagName === "TH" ? `<w:shd w:val="clear" w:color="auto" w:fill="EEF2F6"/>` : "";
        const body = blocksOf(td, w - 160, bordered);
        out.push(`<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/>` +
          (cs > 1 ? `<w:gridSpan w:val="${cs}"/>` : "") +
          (rs > 1 ? `<w:vMerge w:val="restart"/>` : "") +
          fill + `<w:vAlign w:val="center"/></w:tcPr>${body || EMPTY_P}</w:tc>`);
        if(rs > 1) pend[col] = { left: rs - 1, w };
        col += cs;
        cont();
      });
      return `<w:tr>${trh}${out.join("")}</w:tr>`;
    }).join("");

    tblSeq++;
    return `<w:tbl><w:tblPr><w:tblW w:w="${width}" w:type="dxa"/><w:jc w:val="left"/>${BRD(bordered)}` +
      `<w:tblLayout w:type="fixed"/><w:tblCellMar><w:top w:w="20" w:type="dxa"/><w:left w:w="${bordered ? 60 : 0}" w:type="dxa"/>` +
      `<w:bottom w:w="20" w:type="dxa"/><w:right w:w="${bordered ? 60 : 0}" w:type="dxa"/></w:tblCellMar></w:tblPr>` +
      `<w:tblGrid>${cw.map(w => `<w:gridCol w:w="${w}"/>`).join("")}</w:tblGrid>${rowsXml}</w:tbl>`;
  }

  function blocksOf(node, width, bordered){
    const w = width || TEXTTW;
    if(!hasBlockChild(node)) return paraFrom(node);
    let out = "", buf = [];
    const flush = () => { if(buf.length){ out += paraNodes(buf, node); buf = []; } };
    Array.from(node.childNodes).forEach(c => {
      if(c.nodeType === 3){ if(c.nodeValue.trim()) buf.push(c); return; }
      if(c.nodeType !== 1) return;
      if(getComputedStyle(c).display === "none") return;
      if(c.classList && c.classList.contains("bz-head")){ flush(); out += headBlock(c); return; }
      if(!isBlockEl(c)){ buf.push(c); return; }
      flush();
      out += (c.tagName === "TABLE") ? (tableXml(c, w, true) + EMPTY_P) : blocksOf(c, w, bordered);
    });
    flush();
    return out || EMPTY_P;
  }

  function headBlock(head){
    const reg = head.querySelector(".bz-reg"), sign = head.querySelector(".bz-sign");
    const name = head.querySelector(".bz-name");
    if(!reg || !sign) return blocksOf(head, TEXTTW, false);
    const px = [reg, name, sign].map(k => (k ? k.getBoundingClientRect().width : 0) || 0);
    const psum = px[0] + px[1] + px[2];
    let w1 = 2600, w3 = 3600;
    if(psum > 10){
      w1 = Math.round(TEXTTW * px[0] / psum);
      w3 = Math.round(TEXTTW * px[2] / psum);
    }
    const w2 = TEXTTW - w1 - w3;
    const tc = (inner, w) => `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/><w:vAlign w:val="center"/></w:tcPr>${inner}</w:tc>`;
    const mid = `<w:p><w:pPr><w:spacing w:after="0"/><w:jc w:val="center"/></w:pPr>` +
      `<w:r>${rPr(name ? stOf(name) : { b:true, c:"000000", s:40, ls:27 })}` +
      `<w:t xml:space="preserve">${xe(name ? name.textContent.trim() : "업 무 보 고")}</w:t></w:r></w:p>`;
    return `<w:tbl><w:tblPr><w:tblW w:w="${TEXTTW}" w:type="dxa"/>${BRD(false)}<w:tblLayout w:type="fixed"/>` +
      `<w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:left w:w="0" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:right w:w="0" w:type="dxa"/></w:tblCellMar></w:tblPr>` +
      `<w:tblGrid><w:gridCol w:w="${w1}"/><w:gridCol w:w="${w2}"/><w:gridCol w:w="${w3}"/></w:tblGrid>` +
      `<w:tr>${tc(tableXml(reg, w1 - 40, true) + EMPTY_P, w1)}${tc(mid, w2)}${tc(tableXml(sign, w3 - 40, true) + EMPTY_P, w3)}</w:tr></w:tbl>` + EMPTY_P;
  }

  const body = blocksOf(root, TEXTTW, false);
  const sectPr = `<w:sectPr><w:pgSz w:w="${TW.w}" w:h="${TW.h}"/>` +
    `<w:pgMar w:top="${TW.mt}" w:right="${TW.mr}" w:bottom="${TW.mb}" w:left="${TW.ml}" w:header="851" w:footer="851" w:gutter="0"/>` +
    `<w:cols w:space="425"/><w:docGrid w:linePitch="360"/></w:sectPr>`;
  return XD + `<w:document ${W_NS}><w:body>${body}${sectPr}</w:body></w:document>`;
}

function buildDocx(paperEl){
  const doc = dxBuild(paperEl);
  const types = XD +
    `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
    `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
    `<Default Extension="xml" ContentType="application/xml"/>` +
    `<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>` +
    `<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>` +
    `</Types>`;
  const rels = XD +
    `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
    `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>` +
    `</Relationships>`;
  const drels = XD +
    `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
    `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>` +
    `</Relationships>`;
  const styles = XD +
    `<w:styles ${W_NS}><w:docDefaults><w:rPrDefault><w:rPr>` +
    `<w:rFonts w:ascii="함초롬바탕" w:eastAsia="함초롬바탕" w:hAnsi="함초롬바탕" w:cs="함초롬바탕"/>` +
    `<w:sz w:val="20"/><w:szCs w:val="20"/></w:rPr></w:rPrDefault>` +
    `<w:pPrDefault><w:pPr><w:spacing w:after="0" w:line="264" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>` +
    `<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>` +
    `</w:styles>`;
  return zipStore([
    { name:"[Content_Types].xml", data:types },
    { name:"_rels/.rels", data:rels },
    { name:"word/_rels/document.xml.rels", data:drels },
    { name:"word/document.xml", data:doc },
    { name:"word/styles.xml", data:styles }
  ]);
}
