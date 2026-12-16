/* Title-block reader: หา "TITLE" และ "DRAWING NO." จากข้อความใน PDF (ใช้ได้ทั้งในเบราว์เซอร์และ Node)
 * input : items จาก pdf.js getTextContent() + viewport (rotation แล้ว, scale 1)
 * output: { title, dwgNo, confidence, isIndex, textSig }
 */
(function (root) {
  const DASH = /[‐-―−–—]/g;
  const LABELS = /^(DATE|SCALE|DRAWN|DESIGN|DES'?D|CHECK|CHK'?D|APP'?D|APPROVED|PROCESS NO\.?|PROJECT\.?|CONTRACT NO\.?|SHEET|OF|DESCRIPTION|REV\.?|DIMENSION.*|SYMBOL ISO|DAIHEN.*|TITLE.*|DRAWING NO\.?|DWG\.? ?NO\.?)$/i;
  const DWG_A = /^[A-Z]{1,4}-?[A-Z0-9]*(?:-[A-Z0-9]+){1,5}$/;      // CD-PP1038D-4T-01, CS-100917, WD-PP1038D-01-02-1
  const DWG_B = /^[0-9]{6,}[A-Z]{0,2}(?:[_-][0-9A-Z]{1,4})?$/;      // 101334990E, 9126083_03
  const norm = s => String(s || '').replace(DASH, '-').replace(/\s+/g, ' ').trim();

  function toPhrases(items, viewport, Util) {
    const t = [];
    for (const it of items) {
      const s = norm(it.str); if (!s) continue;
      const m = Util.transform(viewport.transform, it.transform);
      const h = Math.hypot(m[2], m[3]) || 1;
      const sx = Math.hypot(m[0], m[1]) / (Math.hypot(it.transform[0], it.transform[1]) || 1);
      t.push({ s, x: m[4], y: m[5], h, w: (it.width || s.length * h * 0.5) * sx, vert: Math.abs(m[1]) > Math.abs(m[0]) });
    }
    t.sort((a, b) => a.y - b.y || a.x - b.x);
    const out = [];
    for (const c of t) {
      const p = out.find(p => !p.vert && !c.vert && Math.abs(p.y - c.y) < 0.45 * Math.max(p.h, c.h) && c.x - (p.x + p.w) < 1.2 * c.h && c.x - (p.x + p.w) > -0.6 * c.h);
      if (p) { const gap = c.x - (p.x + p.w); p.s += (gap > 0.25 * c.h ? ' ' : '') + c.s; p.w = c.x + c.w - p.x; p.h = Math.max(p.h, c.h); }
      else out.push({ ...c });
    }
    out.forEach(p => p.s = norm(p.s));
    return out;
  }

  /* รวมกล่องคำ (จาก OCR) เป็นวลี */
  function boxesToPhrases(boxes) {
    const t = boxes.map(b => ({ s: norm(b.s), x: b.x, y: b.y, h: b.h, w: b.w })).filter(b => b.s).sort((a, b) => a.y - b.y || a.x - b.x);
    const lines = [];
    for (const b of t) { const L = lines.find(L => Math.abs(L.y - b.y) < 0.5 * Math.max(L.h, b.h)); if (L) L.bs.push(b); else lines.push({ y: b.y, h: b.h, bs: [b] }); }
    const ordered = lines.flatMap(L => L.bs.sort((a, b) => a.x - b.x));
    const out = [];
    for (const c of ordered) {
      const p = out.find(p => Math.abs(p.y - c.y) < 0.5 * Math.max(p.h, c.h) && c.x - (p.x + p.w) < 1.1 * c.h && c.x - (p.x + p.w) > -0.6 * c.h);
      if (p) { p.s += ' ' + c.s; p.w = c.x + c.w - p.x; p.h = Math.max(p.h, c.h); } else out.push({ ...c });
    }
    return out;
  }
  /* แก้ตัวอักษรที่ OCR สับสนในเลขที่แบบ: O->0, I/l->1 เฉพาะช่วงที่มีตัวเลข */
  function fixDwg(v) {
    return v.split('-').map(seg => /\d/.test(seg) ? seg.replace(/[Oo]/g, '0').replace(/[Il|]/g, '1') : seg).join('-');
  }
  function analyzeBoxes(boxes, W, H) { return analyzePhrases(boxesToPhrases(boxes), W, H, true); }
  function analyze(items, viewport, Util) { return analyzePhrases(toPhrases(items, viewport, Util), viewport.width, viewport.height, false); }

  function analyzePhrases(ph, W, H, ocr) {
    const all = ph.map(p => p.s).join(' ');
    const res = { title: '', dwgNo: '', confidence: 0, isIndex: false, textSig: '', phrases: ph.length };
    // หน้าที่เป็นสารบัญ/ปก (ระบบสร้างใหม่ให้เอง)
    const dwgCount = ph.filter(p => DWG_A.test(p.s.replace(/\s/g, ''))).length;
    if (/\bCONTENTS\b/i.test(all) && dwgCount >= 3) res.isIndex = true;
    if (/APPROVAL\s+DRAWING/i.test(all) && /Signature|return this document/i.test(all)) res.isIndex = true;
    // ลายเซ็นของเนื้อหา (ไม่รวมวันที่) ใช้ตรวจว่าแบบเปลี่ยนหรือไม่
    res.textSig = ph.map(p => p.s).filter(s => !/\d{1,2}[\/.]\d{1,2}[\/.]\d{2,4}/.test(s)).sort().join('|');

    if (res.isIndex) res.entries = indexEntries(ph);
    const lblD = ph.filter(p => /DRAWING\s*NO|DWG\.?\s*NO/i.test(p.s));
    const lblT = ph.filter(p => /^TITLE/i.test(p.s));
    // ---- drawing no.
    const cands = ph.map(p => ({ p, v: (ocr ? fixDwg : x => x)(p.s.replace(/\s/g, '').replace(/[—–]/g, '-').replace(/-{2,}/g, '-').replace(/^[^A-Z0-9]+|[^A-Z0-9]+$/gi, '')) })).filter(c => (DWG_A.test(c.v) && /\d/.test(c.v) && c.v.includes('-')) || DWG_B.test(c.v));
    let best = null, bestScore = -1e9;
    for (const c of cands) {
      let score = c.p.h * 2 + (c.p.x / W) * 20 + (c.p.y / H) * 30;           // ใหญ่ + อยู่มุมล่างขวา
      for (const L of lblD) {
        const dx = c.p.x - L.x, dy = c.p.y - L.y;
        if (dy > -0.5 * L.h && dy < 6 * L.h && dx > -12 * L.h && dx < 25 * L.h) score += 100 - Math.hypot(dx, dy) / L.h;
      }
      if (DWG_B.test(c.v) && !lblD.length) score -= 30;
      if (score > bestScore) { bestScore = score; best = c; }
    }
    if (best) { if (lblD.length) { res.dwgNo = best.v; res.confidence += 0.5; } else res.dwgGuess = best.v; }
    // ---- title
    for (const L of lblT) {
      const inline = L.s.replace(/^TITLE\s*(DWG\.?|OF DRAWING|:)?\s*/i, '');
      const cell = ph.filter(p => p !== L && p.y > L.y + 0.3 * L.h && p.y < L.y + 8 * L.h && p.x > L.x - 10 * L.h && p.x < L.x + 18 * L.h
        && !LABELS.test(p.s) && !lblD.includes(p) && p.s.replace(/\s/g, '') !== res.dwgNo && !/^\d+$/.test(p.s) && p.s.replace(/[^A-Z0-9]/gi, '').length >= 3
        && /[A-Z]/i.test(p.s) && !DWG_A.test(p.s.replace(/\s/g, '')) && !/^[A-Z]\.[A-Z]/.test(p.s));
      // หยุดที่ช่องว่างใหญ่ (กันไปดึงข้อความช่องอื่น)
      cell.sort((a, b) => Math.abs(a.y - b.y) < 0.5 * Math.max(a.h, b.h) ? a.x - b.x : a.y - b.y);
      const lines = []; let lastY = L.y;
      for (const p of cell) { if (p.y - lastY > 3.2 * L.h && lines.length) break; lines.push(p.s); lastY = p.y; }
      const t = norm([inline, ...lines].filter(Boolean).join(' '));
      if (t.length > res.title.length) res.title = t;
    }
    if (res.title) res.confidence += 0.5;
    res.title = res.title.replace(/\s+/g, ' ');
    return res;
  }
  /* อ่านแถวในหน้าสารบัญเดิม: [ลำดับ] TITLE  DRAWING-NO  [REV] */
  function indexEntries(ph) {
    const rows = [];
    for (const p of [...ph].sort((a, b) => a.y - b.y || a.x - b.x)) {
      const r = rows.find(r => Math.abs(r.y - p.y) < 0.6 * p.h); if (r) r.ps.push(p); else rows.push({ y: p.y, ps: [p] });
    }
    const out = [];
    for (const r of rows) {
      r.ps.sort((a, b) => a.x - b.x);
      const di = r.ps.findIndex(p => { const v = p.s.split(' ').pop(); return (DWG_A.test(v) && v.includes('-') && /\d/.test(v)) || DWG_B.test(v); });
      if (di < 0) continue;
      const dp = r.ps[di]; const parts = dp.s.split(' '); const dwgNo = parts.pop();
      let title = [...r.ps.slice(0, di).map(p => p.s), parts.join(' ')].join(' ').replace(/^\s*\d+(\.\d+)*[.)]?\s+/, '').trim();
      const rev = (r.ps[di + 1] && r.ps[di + 1].s.length <= 3) ? r.ps[di + 1].s : '';
      if (title) out.push({ title: norm(title), dwgNo, rev });
    }
    return out;
  }
  /* เทียบเลขที่แบบกับรายการที่รู้จัก (ตัวอักษรที่ OCR มักสับสนมีค่าเสียน้อย) */
  const AMB = { '5': 'S', 'S': '5', '0': 'O', 'O': '0', '1': 'I', 'I': '1', '8': 'B', 'B': '8', '2': 'Z', 'Z': '2', '6': 'G', 'G': '6' };
  function dist(a, b) {
    const m = a.length, n = b.length, d = Array.from({ length: m + 1 }, (_, i) => [i, ...Array(n).fill(0)]);
    for (let j = 1; j <= n; j++) d[0][j] = j;
    for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) {
      const ca = a[i - 1], cb = b[j - 1]; const sub = ca === cb ? 0 : (AMB[ca] === cb ? 0.3 : 1);
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + sub);
    }
    return d[m][n];
  }
  function snap(v, dict, maxD = 2.2) {
    if (!v || !dict || !dict.length) return null;
    let best = null, bd = 1e9, second = 1e9;
    for (const k of dict) { const dd = dist(v.toUpperCase(), k.toUpperCase()); if (dd < bd) { second = bd; bd = dd; best = k; } else if (dd < second) second = dd; }
    return bd <= maxD && (bd === 0 || second - bd >= 0.6) ? best : null;
  }
  /* แก้ตาม pattern ของ Package เช่น ^CD-{JOB}-4[ST]-\d{2}$ : ลองสลับตัวอักษรที่กำกวม */
  function fitPattern(v, re) {
    if (!v || !re) return v; if (re.test(v)) return v;
    const idx = [...v].map((c, i) => AMB[c] ? i : -1).filter(i => i >= 0).slice(0, 10);
    for (let mask = 1; mask < (1 << idx.length); mask++) {
      const a = [...v]; idx.forEach((i, k) => { if (mask & (1 << k)) a[i] = AMB[a[i]]; });
      const t = a.join(''); if (re.test(t)) return t;
    }
    const cut = v.replace(/[A-Z]$/, ''); if (cut !== v && re.test(cut)) return cut;   // ตัวอักษร Rev ติดท้าย
    return v;
  }
  const api = { analyze, analyzeBoxes, toPhrases, norm, fixDwg, snap, fitPattern, dist };
  if (typeof module !== 'undefined') module.exports = api; else root.TitleBlock = api;
})(typeof window !== 'undefined' ? window : globalThis);
