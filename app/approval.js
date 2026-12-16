'use strict';
/* =========================================================================
   Approval Drawing (AC / AD)
   AC = Approval drawing for CONTROL CIRCUIT   (Control section: spec, outline LCC, schematic, terminal…)
   AD = Approval drawing for POWER TRANSFORMER (Rating plate, Outline, Foundation, Transportation…)
   - นำเข้า PDF → อ่าน TITLE / DRAWING NO. จาก title block อัตโนมัติ (ข้อความใน PDF / OCR / สารบัญเดิม)
   - ออกเอกสารเป็น Revision (Rev.0, Rev.1 …) ระบบเทียบกับครั้งก่อนเองว่าแบบไหน เพิ่ม / แก้ไข / ลบ
   - เล่ม PDF: ปก + สารบัญ (คลิกได้) + Revision Record + แบบทุกแผ่น พร้อม ▲ บอกแผ่นที่แก้ไข
   Folder: APPROVAL DRAWINGS\<Job>\  ข้อมูล: _data/approval/<AC|AD>.json · ไฟล์แบบ: <AC|AD>/ · เล่มที่ออก: <AC|AD>/_issued/
   ========================================================================= */
const AP = (() => {
  const KINDS = {
    AC: { code: 'AC', th: 'แบบวงจรควบคุม (Control Circuit)', heading: 'APPROVAL DRAWING', sub: 'FOR CONTROL CIRCUIT',
      revStyle: 'num', pattern: '^CD-{JOB}-4[ST]-\\d{2}$', group: '' },
    AD: { code: 'AD', th: 'แบบหม้อแปลง (Rating plate / Outline)', heading: 'APPROVAL DRAWING', sub: 'FOR POWER TRANSFORMER',
      revStyle: 'alpha', pattern: '', group: 'Approval for transformer drawing' }
  };
  const A = { kind: localStorage.getItem('mh_apkind') || 'AC', pk: {}, out: null };
  const P = () => A.pk[A.kind];
  const K = () => KINDS[A.kind];
  const jsonPath = k => `${S.project.folder}/${DATA}/approval/${k}.json`;
  const fileDir = k => `${S.project.folder}/${k}`;   // Folder ของโหมดนี้ = APPROVAL DRAWINGS อยู่แล้ว
  const docNo = k => `${S.project.jobNo}-${k}`;
  const today = () => new Date().toISOString().slice(0, 10);
  const addDays = (d, n) => { const t = new Date(d); t.setDate(t.getDate() + (+n || 0)); return t.toISOString().slice(0, 10); };
  const fmtD = d => d ? new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '-';
  const fmtTh = d => d ? new Date(d).toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: 'numeric' }) : '-';
  const normDwg = v => String(v || '').toUpperCase().replace(/[\s\u2010-\u2015\u2212]/g, '').replace(/-+/g, '-');
  async function sha(data) {
    const buf = typeof data === 'string' ? new TextEncoder().encode(data) : data;
    const h = await crypto.subtle.digest('SHA-256', buf); return [...new Uint8Array(h)].slice(0, 12).map(b => b.toString(16).padStart(2, '0')).join('');
  }
  function nextRev(r, style) {
    r = String(r ?? '').trim();
    if (r === '' || r === '-') return style === 'alpha' ? 'A' : '1';
    if (/^\d+$/.test(r)) return String(+r + 1);
    if (/^[A-Y]$/i.test(r)) return String.fromCharCode(r.toUpperCase().charCodeAt(0) + 1);
    return r + '1';
  }
  const goodTitle = t => !!t && t.trim().split(/\s+/).length >= 2 && !/[\[\]{}|]/.test(t);

  /* ---------------- storage ---------------- */
  function blank(k) {
    const k0 = KINDS[k];
    return { kind: k, updatedAt: 0, revStyle: k0.revStyle, pattern: k0.pattern,
      cover: { heading: k0.heading, sub: k0.sub, returnDays: 14, signName: '', signTitle: 'General Manager', signDept: 'Design Department' },
      items: [], issues: [] };
  }
  async function load() {
    if (!S.project) return;
    for (const k of Object.keys(KINDS)) {
      const p = (await S.store.readJSON(jsonPath(k))) || blank(k);
      p._base = p.updatedAt; A.pk[k] = p;
    }
  }
  async function save(k = A.kind) {
    const p = A.pk[k];
    const cur = await S.store.readJSON(jsonPath(k));
    if (cur && cur.updatedAt && cur.updatedAt !== p._base) {
      toast('มีผู้ใช้อื่นแก้ไข Package นี้ก่อนหน้า — โหลดข้อมูลล่าสุดแล้ว กรุณาทำรายการอีกครั้ง', 6000);
      await load(); render(); return false;
    }
    p.updatedAt = Date.now(); const o = { ...p }; delete o._base;
    await S.store.writeJSON(jsonPath(k), o); p._base = p.updatedAt; return true;
  }

  /* ---------------- revision logic ---------------- */
  const lastIssue = p => p.issues[p.issues.length - 1];
  function changes(p) {
    const li = lastIssue(p);
    if (!li) return { first: true, added: p.items.map(i => i.id), revised: [], deleted: [], same: [] };
    const snap = new Map(li.snapshot.map(s => [s.id, s]));
    const added = [], revised = [], same = [];
    for (const it of p.items) {
      const s = snap.get(it.id);
      if (!s) added.push(it.id);
      else if (s.sig !== it.sig || s.title !== it.title || s.dwgNo !== it.dwgNo || s.rev !== it.rev) revised.push(it.id);
      else same.push(it.id);
    }
    const ids = new Set(p.items.map(i => i.id));
    return { first: false, added, revised, deleted: li.snapshot.filter(s => !ids.has(s.id)), same };
  }
  function itemFlag(p, it, ch = changes(p)) {
    if (ch.first) return 'draft';
    if (ch.added.includes(it.id)) return 'added';
    if (ch.revised.includes(it.id)) return 'revised';
    return 'same';
  }
  function numbered(p) {
    const hasGroups = p.items.some(i => i.group);
    if (!hasGroups) return p.items.map((it, i) => ({ it, no: String(i + 1), group: '' }));
    const groups = []; p.items.forEach(it => { const g = it.group || 'General'; if (!groups.includes(g)) groups.push(g); });
    const out = [];
    groups.forEach((g, gi) => p.items.filter(it => (it.group || 'General') === g).forEach((it, ii) => out.push({ it, no: `${gi + 1}.${ii + 1}`, group: g, gno: gi + 1 })));
    return out;
  }

  /* ======================= UI ======================= */
  const CSS = `
  .modesw{display:flex;background:var(--navy2);border-radius:10px;padding:3px;margin-left:10px}
  .modesw button{border:0;background:none;color:#cbd5e1;padding:6px 12px;border-radius:8px;white-space:nowrap;font-size:13px}
  .modesw button.on{background:var(--accent);color:#fff;font-weight:700}
  .pkbtn .secletter{font-size:13px}
  .revbadge{display:inline-flex;align-items:center;gap:6px;font-weight:800;font-size:13px;padding:4px 12px;border-radius:20px;background:var(--navy);color:#fff}
  .revbadge.draft{background:#e2e8f0;color:#334155}
  .chg{display:inline-flex;align-items:center;gap:5px;font-size:11.5px;font-weight:700;padding:3px 9px;border-radius:20px;white-space:nowrap}
  .chg.added{background:#dbeafe;color:#1d4ed8}.chg.revised{background:#ffedd5;color:#c2410c}.chg.same{background:#f1f5f9;color:#64748b}.chg.draft{background:#f1f5f9;color:#475569}.chg.deleted{background:#fee2e2;color:#b91c1c}
  .tri{display:inline-block;width:0;height:0;border-left:7px solid transparent;border-right:7px solid transparent;border-bottom:12px solid currentColor;vertical-align:-1px}
  .thumb{width:84px;height:60px;object-fit:contain;background:#fff;border:1px solid var(--line);border-radius:6px}
  .tbimg{width:100%;max-width:420px;border:1px solid var(--line);border-radius:6px;background:#fff;display:block;transition:transform .15s;cursor:zoom-in}
  .lightbox{position:fixed;inset:0;background:rgba(11,31,58,.8);z-index:80;display:grid;place-items:center;cursor:zoom-out;padding:24px}
  .lightbox img{max-width:96vw;max-height:90vh;background:#fff;border-radius:8px;box-shadow:0 20px 60px rgba(0,0,0,.5)}
  tr.revised td{background:#fff7ed}tr.added td{background:#eff6ff}tr.deleted td{color:#94a3b8;text-decoration:line-through}
  .dwg{font-family:Consolas,monospace;font-weight:700;font-size:12.5px;white-space:nowrap}
  .rv{font-weight:800;text-align:center}
  .stat4{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin-bottom:16px}
  .stat4 .card{margin:0}
  .hist{border-left:3px solid var(--line);padding:2px 0 2px 16px;margin:0 0 18px 8px;position:relative}
  .hist:before{content:'';position:absolute;left:-8px;top:4px;width:13px;height:13px;border-radius:50%;background:var(--accent);border:2px solid #fff;box-shadow:0 0 0 1px var(--line)}
  .hist.old:before{background:#cbd5e1}
  .hist ul{margin:6px 0;padding-left:18px;font-size:12.5px}
  .review td{vertical-align:top}.review input{width:100%;padding:6px 8px;border:1px solid var(--line);border-radius:6px;font-size:13px}
  .review .warn input{border-color:#f59e0b;background:#fffbeb}
  .dialog.wide{width:min(1180px,100%)}
  .src{font-size:11px;color:var(--muted)}
  details.cov summary{cursor:pointer;font-weight:700;padding:14px 18px}
  .howto{font-size:12.5px;color:var(--muted);line-height:1.7;padding:12px 8px;border-top:1px solid var(--line);margin-top:14px}
  .howto b{color:var(--text)}`;
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);

  function modeSwitch() {
    return `<div class="modesw"><button data-mode="approval" class="${S.mode === 'approval' ? 'on' : ''}">📐 Approval Drawing</button><button data-mode="im" class="${S.mode === 'im' ? 'on' : ''}">📘 Instruction Manual</button></div>`;
  }
  function pkStatus(p) {
    const li = lastIssue(p); const ch = changes(p);
    const pend = ch.first ? 0 : ch.added.length + ch.revised.length + ch.deleted.length;
    return { li, ch, pend, nextRev: p.issues.length };
  }
  function side() {
    return `<aside class="side"><h4>Approval Drawing</h4>
      ${Object.keys(KINDS).map(k => { const p = A.pk[k]; if (!p) return ''; const s = pkStatus(p);
        return `<button class="secbtn pkbtn ${A.kind === k ? 'on' : ''}" data-pk="${k}"><span class="secletter">${k}</span>
          <span><span class="t">${esc(p.cover.sub.replace(/^FOR\s+/i, ''))}</span><br><span class="s">${p.items.length} แบบ · ${s.li ? `ออกแล้ว Rev.${s.li.rev}` : 'ยังไม่ออก'}${s.pend ? ` · <b style="color:#c2410c">แก้ไข ${s.pend}</b>` : ''}</span></span></button>`; }).join('')}
      <div class="howto"><b>ขั้นตอน</b><br>① <b>นำเข้าแบบ</b> PDF (ไฟล์เดียวหลายแผ่น หรือหลายไฟล์)<br>② ระบบอ่าน <b>Title / Drawing No.</b> จาก title block → ตรวจ/แก้<br>③ <b>ออกเอกสาร Rev.0</b> ส่งลูกค้า<br>④ ถ้าแก้แบบ: นำเข้าใหม่ทั้งชุดได้เลย ระบบจับคู่ตาม Drawing No. และบอกเองว่าแผ่นไหนเปลี่ยน → ออก <b>Rev.1</b></div>
    </aside>`;
  }
  function main() {
    const p = P(); if (!p) return '<div class="empty">กำลังโหลด…</div>';
    const s = pkStatus(p); const rows = numbered(p); const k = K();
    const totalPages = p.items.reduce((n, i) => n + (i.pages || 0), 0);
    const issueLabel = s.li ? (s.pend ? `ออก Rev.${s.nextRev}` : `ออก Rev.${s.nextRev} (ไม่มีการแก้ไข)`) : 'ออกเอกสาร Rev.0';
    let lastGroup = null;
    return `
    <div class="pagehead"><div>
      <h1>${esc(docNo(A.kind))} · ${esc(p.cover.heading)} ${esc(p.cover.sub)}</h1>
      <div class="sub">${esc(k.th)} · ${esc(S.project.info.customer || '')} ${S.project.info.rating ? '· ' + esc(S.project.info.rating) : ''}</div></div>
      <div class="spacer"></div>
      ${s.li ? `<span class="revbadge">Rev.${s.li.rev} · ${fmtTh(s.li.date)}</span>` : '<span class="revbadge draft">DRAFT</span>'}
    </div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:16px">
      <label class="btn pri big">⬆ นำเข้าแบบ (PDF)<input type="file" id="apImport" hidden multiple accept="application/pdf,.pdf"></label>
      <button class="btn big" id="apPreview" ${p.items.length ? '' : 'disabled'}>👁 ดูตัวอย่างเล่ม</button>
      <span class="spacer"></span>
      <button class="btn big ${s.pend || !s.li ? 'pri' : ''}" id="apIssue" ${p.items.length ? '' : 'disabled'}>📤 ${issueLabel}</button>
    </div>
    <div class="stat4">
      <div class="card kpi"><div class="k">แบบทั้งหมด</div><div class="v">${p.items.length}</div><div class="h">${totalPages} หน้า</div></div>
      <div class="card kpi"><div class="k">Revision ปัจจุบัน</div><div class="v">${s.li ? 'Rev.' + s.li.rev : '—'}</div><div class="h">${s.li ? 'ออกเมื่อ ' + fmtTh(s.li.date) : 'ยังไม่เคยออกเอกสาร'}</div></div>
      <div class="card kpi"><div class="k">รอออก Rev.${s.nextRev}</div><div class="v" style="color:${s.pend ? '#c2410c' : 'var(--ok)'}">${s.ch.first ? p.items.length : s.pend}</div>
        <div class="h">${s.ch.first ? 'ฉบับแรก' : `แก้ไข ${s.ch.revised.length} · เพิ่ม ${s.ch.added.length} · ลบ ${s.ch.deleted.length}`}</div></div>
      <div class="card kpi"><div class="k">ลูกค้าตอบกลับ</div><div class="v" style="font-size:18px;margin-top:10px">${s.li ? custLabel(s.li.customer?.status) : '—'}</div>
        <div class="h">${s.li ? 'กำหนดส่งคืน ' + fmtTh(s.li.returnBy) : ''}</div></div>
    </div>
    <div class="card">
      <div class="chhead"><span class="chtitle">รายการแบบ (Contents)</span><span class="meta">Title และ Drawing No. อ่านจาก title block ของแต่ละแผ่น · แก้ได้ด้วย ✎</span></div>
      <table><thead><tr><th>No.</th><th></th><th>Title</th><th>Drawing No.</th><th>Rev.</th><th>หน้า</th><th>สถานะ</th><th></th></tr></thead><tbody>
      ${rows.map((r, i) => {
        let g = '';
        if (r.group && r.group !== lastGroup) g = `<tr class="grp"><td colspan="8">${r.gno}) ${esc(r.group)}</td></tr>`;
        lastGroup = r.group;
        const f = itemFlag(p, r.it, s.ch);
        const prev = s.li?.snapshot.find(x => x.id === r.it.id);
        return g + `<tr class="${f === 'revised' || f === 'added' ? f : ''}" data-ap="${r.it.id}">
          <td class="no">${r.no}</td>
          <td>${r.it.thumb ? `<img class="thumb" src="${r.it.thumb}" alt="">` : ''}</td>
          <td><div class="ttl">${esc(r.it.title) || '<span class="meta">— ไม่มีชื่อ —</span>'}</div>${f === 'revised' && r.it.changeNote ? `<div class="meta" style="color:#c2410c">▲ ${esc(r.it.changeNote)}</div>` : ''}</td>
          <td class="dwg">${esc(r.it.dwgNo) || '<span class="meta">—</span>'}</td>
          <td class="rv">${f === 'revised' && prev && prev.rev !== r.it.rev ? `<span class="meta">${esc(prev.rev || '-')}→</span>` : ''}${esc(r.it.rev || '-')}</td>
          <td>${r.it.pages || 0}</td>
          <td>${flagChip(f)}</td>
          <td class="acts"><button class="iconbtn" data-a="view" title="เปิดดู">👁</button>
            <label class="iconbtn" title="แทนที่ด้วยไฟล์ใหม่ (Revision)" style="cursor:pointer">⟳<input type="file" hidden data-a="replace" accept="application/pdf,.pdf"></label>
            <button class="iconbtn" data-a="edit" title="แก้ไข">✎</button><button class="iconbtn" data-a="up" title="เลื่อนขึ้น" ${i ? '' : 'disabled'}>↑</button><button class="iconbtn" data-a="down" title="เลื่อนลง">↓</button><button class="iconbtn" data-a="del" title="ลบ">🗑</button></td></tr>`;
      }).join('') || `<tr><td colspan="8" class="empty">ยังไม่มีแบบ — กด <b>“นำเข้าแบบ (PDF)”</b> แล้วเลือกไฟล์ PDF ที่ Plot จาก AutoCAD หรือไฟล์สแกน<br><span class="meta">ระบบจะแยกแผ่น อ่าน Title / Drawing No. ให้อัตโนมัติ</span></td></tr>`}
      ${s.ch.deleted.map(d => `<tr class="deleted"><td class="no">—</td><td></td><td>${esc(d.title)}</td><td class="dwg">${esc(d.dwgNo)}</td><td class="rv">${esc(d.rev || '-')}</td><td></td><td>${flagChip('deleted')}</td><td></td></tr>`).join('')}
      </tbody></table></div>
    ${historyCard(p)}
    ${coverCard(p)}`;
  }
  function flagChip(f) {
    return { draft: '<span class="chg draft">ฉบับแรก</span>', added: '<span class="chg added">＋ เพิ่มใหม่</span>', revised: '<span class="chg revised"><span class="tri"></span> แก้ไข</span>',
      same: '<span class="chg same">ไม่เปลี่ยน</span>', deleted: '<span class="chg deleted">ลบออก</span>' }[f];
  }
  const CUST = { pending: 'รอตอบกลับ', approved: '✅ Approved', comments: '📝 Approved with comments', rejected: '❌ Not approved' };
  const custLabel = s => CUST[s || 'pending'];
  function historyCard(p) {
    if (!p.issues.length) return '';
    return `<div class="card pad"><h3>ประวัติ Revision</h3>
      ${p.issues.slice().reverse().map((is, i) => `<div class="hist ${i ? 'old' : ''}">
        <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap"><span class="revbadge" style="${i ? 'background:#64748b' : ''}">Rev.${is.rev}</span>
          <b>${fmtTh(is.date)}</b><span class="meta">โดย ${esc(is.by)} · ส่งคืนภายใน ${fmtTh(is.returnBy)}</span><span class="spacer"></span>
          ${is.file ? `<button class="btn" data-dl="${is.rev}">⬇ ${esc(split(is.file).pop())}</button>` : ''}
          ${i === 0 ? `<button class="btn bad" data-undo="${is.rev}" title="ยกเลิก Revision นี้ (เช่น กดออกผิด)">🗑 ลบ Rev.${is.rev}</button>` : ''}</div>
        <div style="margin-top:6px">${esc(is.note || '')}</div>
        ${is.changes && (is.changes.revised.length + is.changes.added.length + is.changes.deleted.length) && is.rev > 0 ? `<ul>
          ${is.changes.revised.map(c => `<li><span class="chg revised" style="padding:1px 7px"><span class="tri"></span> ${is.rev}</span> <span class="dwg">${esc(c.dwgNo)}</span> Rev.${esc(c.from || '-')}→${esc(c.to || '-')} — ${esc(c.note || '')}</li>`).join('')}
          ${is.changes.added.map(c => `<li><span class="chg added" style="padding:1px 7px">NEW</span> <span class="dwg">${esc(c.dwgNo)}</span> ${esc(c.title)}</li>`).join('')}
          ${is.changes.deleted.map(c => `<li><span class="chg deleted" style="padding:1px 7px">DEL</span> <span class="dwg">${esc(c.dwgNo)}</span> ${esc(c.title)} ${c.note ? '— ' + esc(c.note) : ''}</li>`).join('')}</ul>` : ''}
        <div style="display:flex;gap:8px;align-items:center;margin-top:6px;flex-wrap:wrap"><span class="meta">ผลจากลูกค้า:</span>
          <select data-cust="${is.rev}" style="padding:5px 8px;border:1px solid var(--line);border-radius:6px">${Object.entries(CUST).map(([v, t]) => `<option value="${v}" ${(is.customer?.status || 'pending') === v ? 'selected' : ''}>${t}</option>`).join('')}</select>
          <input data-custc="${is.rev}" value="${esc(is.customer?.comment || '')}" placeholder="หมายเหตุ / Comment จากลูกค้า" style="flex:1;min-width:200px;padding:5px 8px;border:1px solid var(--line);border-radius:6px"></div>
      </div>`).join('')}</div>`;
  }
  function coverCard(p) {
    const c = p.cover;
    return `<div class="card"><details class="cov"><summary>⚙ ตั้งค่าปกและรูปแบบ Package ${esc(A.kind)}</summary><div class="pad" style="padding-top:0"><div class="form">
      <label>หัวเรื่อง<input data-cv="heading" value="${esc(c.heading)}"></label><label>หัวเรื่องรอง<input data-cv="sub" value="${esc(c.sub)}"></label>
      <label>ผู้ลงนาม (ฝั่งบริษัท)<input data-cv="signName" value="${esc(c.signName)}" placeholder="เช่น Mr. Masahiro Deguchi"></label><label>ตำแหน่ง<input data-cv="signTitle" value="${esc(c.signTitle)}"></label>
      <label>แผนก<input data-cv="signDept" value="${esc(c.signDept)}"></label><label>ระยะเวลาให้ลูกค้าส่งคืน (วัน)<input data-cv="returnDays" type="number" min="1" value="${esc(c.returnDays)}"></label>
      <label>รูปแบบ Rev. ของแบบ<select data-pv="revStyle"><option value="num" ${p.revStyle === 'num' ? 'selected' : ''}>ตัวเลข 0, 1, 2…</option><option value="alpha" ${p.revStyle === 'alpha' ? 'selected' : ''}>ตัวอักษร A, B, C…</option></select></label>
      <label>ตัวอักษรของ Title ในเล่ม<select data-pv="titleCase"><option value="upper" ${(p.titleCase || 'upper') === 'upper' ? 'selected' : ''}>ตัวพิมพ์ใหญ่ทั้งหมด (ตาม title block)</option><option value="asis" ${p.titleCase === 'asis' ? 'selected' : ''}>ตามที่บันทึกไว้</option></select></label>
      <label>รูปแบบเลขที่แบบ (ช่วยแก้ OCR อ่านผิด)<input data-pv="pattern" value="${esc(p.pattern)}" placeholder="เช่น ^CD-{JOB}-4[ST]-\\d{2}$"></label>
    </div><p class="meta">ข้อมูลลูกค้า / Rating / Serial No. ใช้จาก Project (โหมด Instruction Manual → ตั้งค่า Project)</p>
    <button class="btn pri" id="apSaveCover">บันทึก</button></div></details></div>`;
  }

  /* ---------------- bindings ---------------- */
  function bind() {
    document.querySelectorAll('[data-pk]').forEach(b => b.onclick = () => { A.kind = b.dataset.pk; localStorage.setItem('mh_apkind', A.kind); render(); window.scrollTo(0, 0); });
    const m = $('#main'); if (!m) return;
    const imp = $('#apImport'); if (imp) imp.onchange = () => { const fs = [...imp.files]; imp.value = ''; if (fs.length) importFiles(fs); };
    if ($('#apPreview')) $('#apPreview').onclick = () => preview();
    if ($('#apIssue')) $('#apIssue').onclick = () => issueDialog();
    m.querySelectorAll('tr[data-ap]').forEach(tr => {
      const id = tr.dataset.ap, p = P(), it = p.items.find(x => x.id === id), idx = p.items.indexOf(it);
      tr.querySelectorAll('[data-a]').forEach(el => {
        const a = el.dataset.a;
        if (a === 'replace') return el.onchange = () => { const f = el.files[0]; el.value = ''; if (f) importFiles([f], { target: id }); };
        el.onclick = async () => {
          if (a === 'view') { const b = await S.store.readFile(it.file); window.open(URL.createObjectURL(new Blob([b], { type: 'application/pdf' })), '_blank'); }
          if (a === 'edit') editDialog(it);
          if (a === 'up' && idx > 0) { [p.items[idx - 1], p.items[idx]] = [p.items[idx], p.items[idx - 1]]; if (await save()) render(); }
          if (a === 'down' && idx < p.items.length - 1) { [p.items[idx + 1], p.items[idx]] = [p.items[idx], p.items[idx + 1]]; if (await save()) render(); }
          if (a === 'del') {
            const inIssue = lastIssue(p)?.snapshot.some(s => s.id === id);
            if (!confirm(`ลบ "${it.dwgNo} ${it.title}" ออกจาก Package?${inIssue ? '\nแบบนี้เคยออกไปแล้ว จะแสดงเป็น "ลบออก" ใน Revision ถัดไป' : ''}`)) return;
            p.items.splice(idx, 1); if (await save()) render();
          }
        };
      });
    });
    m.querySelectorAll('[data-undo]').forEach(b => b.onclick = () => undoIssue());
    m.querySelectorAll('[data-dl]').forEach(b => b.onclick = async () => {
      const is = P().issues.find(x => String(x.rev) === b.dataset.dl);
      try { const blob = await S.store.readFile(is.file); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([blob], { type: 'application/pdf' })); a.download = split(is.file).pop(); a.click(); }
      catch { toast('ไม่พบไฟล์ ' + is.file); }
    });
    m.querySelectorAll('[data-cust]').forEach(s => s.onchange = async () => { const is = P().issues.find(x => String(x.rev) === s.dataset.cust); is.customer = { ...(is.customer || {}), status: s.value, date: today() }; if (await save()) { toast('บันทึกผลจากลูกค้าแล้ว'); render(); } });
    m.querySelectorAll('[data-custc]').forEach(s => s.onchange = async () => { const is = P().issues.find(x => String(x.rev) === s.dataset.custc); is.customer = { ...(is.customer || {}), comment: s.value }; if (await save()) toast('บันทึกแล้ว'); });
    if ($('#apSaveCover')) $('#apSaveCover').onclick = async () => {
      const p = P(); m.querySelectorAll('[data-cv]').forEach(i => p.cover[i.dataset.cv] = i.value.trim());
      m.querySelectorAll('[data-pv]').forEach(i => p[i.dataset.pv] = i.value.trim());
      if (await save()) { toast('บันทึกแล้ว'); render(); }
    };
  }

  function editDialog(it) {
    const p = P(); const li = lastIssue(p); const prev = li?.snapshot.find(s => s.id === it.id);
    modal(`<div class="dh">แก้ไขแบบ · ${esc(it.dwgNo)}</div><div class="db"><div class="form">
      <label class="full">Title<input id="eT" value="${esc(it.title)}"></label>
      <label>Drawing No.<input id="eD" value="${esc(it.dwgNo)}"></label>
      <label>Rev. ${prev ? `<span class="meta">(ออกครั้งล่าสุด: ${esc(prev.rev || '-')})</span>` : ''}<input id="eR" value="${esc(it.rev)}"></label>
      ${p.items.some(i => i.group) || K().group ? `<label class="full">หมวด (Group)<input id="eG" value="${esc(it.group || '')}"></label>` : ''}
      <label class="full">รายละเอียดการแก้ไข (แสดงใน Revision Record)<input id="eN" value="${esc(it.changeNote || '')}" placeholder="เช่น Changed MCB rating from 6A to 10A"></label>
    </div></div><div class="df"><button class="btn" id="eC">ยกเลิก</button><button class="btn pri" id="eOk">บันทึก</button></div>`, md => {
      md.querySelector('#eC').onclick = closeModal;
      md.querySelector('#eOk').onclick = async () => {
        it.title = md.querySelector('#eT').value.trim(); it.dwgNo = md.querySelector('#eD').value.trim(); it.rev = md.querySelector('#eR').value.trim();
        if (md.querySelector('#eG')) it.group = md.querySelector('#eG').value.trim();
        it.changeNote = md.querySelector('#eN').value.trim();
        if (await save()) { closeModal(); render(); }
      };
    });
  }

  /* ======================= IMPORT ======================= */
  function progressModal(title) {
    modal(`<div class="dh">${esc(title)}</div><div class="db"><div class="progress" id="apProg" style="min-height:120px">เริ่ม…</div>
      <div class="meta" style="margin-top:8px">การอ่าน title block ด้วย OCR ใช้เวลาประมาณ 1–3 วินาที/แผ่น (ครั้งแรกโหลดตัวอ่าน ~8 MB)</div></div>`);
    const lines = [];
    return s => { lines.push(s); const el = $('#apProg'); if (el) { el.textContent = lines.slice(-14).join('\n'); el.scrollTop = 1e9; } };
  }
  async function importFiles(files, opt = {}) {
    const p = P(); const folder0 = S.project.folder; const log = progressModal(opt.target ? 'อ่านไฟล์แบบที่แก้ไข' : 'นำเข้าแบบ — อ่าน title block');
    const sources = []; const pages = []; const dict = new Map(); const idxList = [];
    p.items.forEach(i => i.dwgNo && dict.set(normDwg(i.dwgNo), { title: i.title, dwgNo: i.dwgNo, rev: i.rev }));
    try {
      for (const f of files) {
        const bytes = new Uint8Array(await f.arrayBuffer());
        const si = sources.push({ name: f.name, bytes }) - 1;
        const doc = await DrawingReader.open(bytes.slice());
        log(`📄 ${f.name} — ${doc.numPages} หน้า`);
        for (let i = 1; i <= doc.numPages; i++) {
          const r = await DrawingReader.readPage(await doc.getPage(i));
          r.src = si; r.page = i - 1;
          if (!r.isIndex && !r.dwgNo && /return\s+this\s+document|would\s+assume|submit\s+the\s+final\s+drawing|APPROVAL\s+DRAWING/i.test(r.ocrText || '')) r.isIndex = true;   // ปกเดิม (สแกน/ไม่มีข้อความ)
          if (r.isIndex) { (r.entries || []).forEach(e => { dict.set(normDwg(e.dwgNo), e); idxList.push(e); }); log(`  หน้า ${i}: สารบัญ/ปกเดิม — ข้าม${r.entries?.length ? ` (ใช้รายการ ${r.entries.length} แบบช่วยตรวจ)` : ''}`); continue; }
          pages.push(r);
          log(`  หน้า ${i}: ${r.dwgNo || '?'} · ${r.title || '?'} ${r.source === 'ocr' ? '(OCR)' : r.source === 'text' ? '(text)' : ''}`);
        }
        await doc.destroy();
      }
    } catch (e) { closeModal(); return toast('อ่านไฟล์ไม่สำเร็จ: ' + e.message, 6000); }
    /* แก้ค่า: pattern → พจนานุกรม (สารบัญเดิม + แบบที่มีอยู่) */
    const re = p.pattern ? (() => { try { return new RegExp(p.pattern.replace('{JOB}', S.project.jobNo)); } catch { return null; } })() : null;
    const keys = [...dict.keys()];
    for (const r of pages) {
      r.titleRead = r.title; r.dwgRead = r.dwgNo;
      if (r.dwgNo) {
        let v = normDwg(r.dwgNo);
        if (re) v = TitleBlock.fitPattern(v, re);
        const sn = TitleBlock.snap(v, keys); if (sn) { v = sn; r.fromDict = true; }
        r.dwgNo = dict.get(v)?.dwgNo || v;
      }
      const d = r.dwgNo && dict.get(normDwg(r.dwgNo));
      if (d) {
        const same = (r.title || '').toUpperCase().replace(/\W/g, '') === (d.title || '').toUpperCase().replace(/\W/g, '');
        if (same || !goodTitle(r.title)) r.title = d.title;
        if (!r.rev && d.rev) r.rev = d.rev;
        r.confidence = Math.max(r.confidence, 0.95);
      }
    }
    /* รวมแผ่นต่อเนื่องที่เป็นแบบเดียวกัน (เช่น เอกสาร Vendor หลายหน้า) */
    const props = [];
    for (const r of pages) {
      const prev = props[props.length - 1];
      if (opt.target && prev) { prev.pages.push(r.page); prev.sigs.push(r.textSig); continue; }
      const sameSize = prev && Math.abs(prev.size[0] - r.size[0]) < 4 && Math.abs(prev.size[1] - r.size[1]) < 4;
      if (prev && prev.src === r.src && ((r.dwgNo && normDwg(r.dwgNo) === normDwg(prev.dwgNo)) || (!r.dwgNo && !r.title && sameSize))) { prev.pages.push(r.page); prev.sigs.push(r.textSig); continue; }
      props.push({ src: r.src, size: r.size, pages: [r.page], sigs: [r.textSig], title: r.title || '', dwgNo: r.dwgNo || '', rev: r.rev || '', conf: r.confidence || 0, inDict: !!(r.dwgNo && dict.has(normDwg(r.dwgNo))),
        how: r.fromDict ? 'สารบัญ' : r.source === 'ocr' ? 'OCR' : r.source === 'text' ? 'ข้อความใน PDF' : '', tb: r.tbThumb, thumb: r.thumb });
    }
    /* เติมแบบที่อ่านเลขไม่ได้ ตามลำดับในสารบัญเดิม (เมื่อจำนวนช่องว่างตรงกันพอดี) */
    if (idxList.length && !opt.target) {
      const pos = props.map(pr => pr.inDict ? idxList.findIndex(e => normDwg(e.dwgNo) === normDwg(pr.dwgNo)) : -1);
      let i = 0;
      while (i < props.length) {
        if (pos[i] >= 0) { i++; continue; }
        let j = i; while (j < props.length && pos[j] < 0) j++;
        const a = i ? pos[i - 1] : -1, b = j < props.length ? pos[j] : idxList.length;
        const used = new Set(pos.filter(x => x >= 0));
        const gap = []; for (let k = a + 1; k < b; k++) if (!used.has(k)) gap.push(k);
        if (a >= -1 && b > a && gap.length === j - i) gap.forEach((k, n) => { const pr = props[i + n], e = idxList[k];
          pr.dwgNo = e.dwgNo; if (!goodTitle(pr.title) || pr.title.toUpperCase().replace(/\W/g, '') === e.title.toUpperCase().replace(/\W/g, '')) pr.title = e.title;
          if (!pr.rev && e.rev) pr.rev = e.rev; pr.how = 'สารบัญ (ตามลำดับ) — โปรดตรวจ'; pr.conf = 0.55; pos[i + n] = k; });
        i = j;
      }
    }
    A.lastDict = dict;
    if (!props.length) { closeModal(); return toast('ไม่พบหน้าแบบในไฟล์ (มีแต่หน้าปก/สารบัญ)'); }
    /* จับคู่กับแบบเดิม + ตรวจว่าเนื้อหาเปลี่ยนไหม */
    const li = lastIssue(p);
    for (const pr of props) {
      pr.sig = pr.sigs.every(Boolean) ? await sha(pr.sigs.join('\n')) : '';
      const ex = opt.target ? p.items.find(i => i.id === opt.target) : (pr.dwgNo && p.items.find(i => normDwg(i.dwgNo) === normDwg(pr.dwgNo)));
      pr.target = ex ? ex.id : 'new';
      if (ex) {
        if (opt.target) { pr.title = pr.title || ex.title; pr.dwgNo = pr.dwgNo || ex.dwgNo; }
        pr.unchanged = !!pr.sig && pr.sig === ex.sig;
        const snapRev = li?.snapshot.find(s => s.id === ex.id)?.rev;
        pr.rev = pr.unchanged ? ex.rev : (snapRev !== undefined && ex.rev === snapRev ? nextRev(ex.rev, p.revStyle) : ex.rev);
        pr.autoRev = !pr.unchanged && pr.rev !== ex.rev;
        pr.include = !pr.unchanged;
      } else { pr.rev = pr.rev || (p.revStyle === 'num' ? '0' : ''); pr.include = true; }
    }
    if (folder0 !== S.project.folder || p !== P()) { closeModal(); return toast('Project / Package ถูกเปลี่ยนระหว่างอ่านไฟล์ — กรุณานำเข้าใหม่'); }
    reviewDialog(props, sources);
  }

  function reviewDialog(props, sources) {
    const p = P(); A.lastProps = props;
    const opts = pr => `<option value="new" ${pr.target === 'new' ? 'selected' : ''}>＋ เพิ่มเป็นแบบใหม่</option>` +
      p.items.map(i => `<option value="${i.id}" ${pr.target === i.id ? 'selected' : ''}>⟳ แทนที่ ${esc(i.dwgNo || i.title)}</option>`).join('');
    const nNew = props.filter(x => x.target === 'new').length, nRep = props.filter(x => x.target !== 'new' && !x.unchanged).length, nSame = props.filter(x => x.unchanged).length;
    modal(`<div class="dh">ตรวจสอบข้อมูลที่อ่านได้ (${props.length} แบบ) <span class="meta" style="font-weight:400">· เพิ่มใหม่ ${nNew} · แก้ไข ${nRep} · ไม่เปลี่ยน ${nSame}</span></div>
      <div class="db" style="padding:0"><table class="review"><thead><tr><th style="width:30px"></th><th>Title block ที่อ่าน</th><th style="width:30%">Title</th><th style="width:19%">Drawing No.</th><th style="width:70px">Rev.</th><th style="width:19%">นำไปใช้เป็น</th></tr></thead><tbody>
      ${props.map((pr, i) => { const warn = !pr.dwgNo || !pr.title || pr.conf < 0.6;
        return `<tr class="${warn ? 'warn' : ''}" data-pr="${i}">
        <td><input type="checkbox" data-f="include" ${pr.include ? 'checked' : ''}></td>
        <td>${pr.tb ? `<img class="tbimg" src="${pr.tb}" alt="">` : ''}<div class="src">🔍 คลิกภาพเพื่อขยาย · ${esc(sources[pr.src].name)} · หน้า ${pr.pages.map(x => x + 1).join(', ')} ${pr.how ? '· อ่านจาก ' + pr.how : ''}</div></td>
        <td><input data-f="title" value="${esc(pr.title)}" placeholder="⚠ อ่านไม่ได้ — กรุณากรอก"></td>
        <td><input data-f="dwgNo" value="${esc(pr.dwgNo)}" placeholder="⚠ อ่านไม่ได้" style="font-family:Consolas,monospace"></td>
        <td><input data-f="rev" value="${esc(pr.rev)}">${pr.autoRev ? '<div class="src" style="color:#c2410c">ขึ้น Rev. อัตโนมัติ</div>' : ''}</td>
        <td><select data-f="target" style="width:100%;padding:6px;border:1px solid var(--line);border-radius:6px">${opts(pr)}</select>
          ${pr.unchanged ? '<div class="src">เนื้อหาเหมือนเดิม — ไม่ต้องนำเข้า</div>' : pr.target !== 'new' ? '<div class="src" style="color:#c2410c">เนื้อหาเปลี่ยน → จะนับเป็นแบบแก้ไข</div>' : ''}</td></tr>`; }).join('')}
      </tbody></table></div>
      <div class="df"><span class="meta" style="margin-right:auto">ช่องสีเหลือง = ควรตรวจ · ติ๊กออกเพื่อข้าม</span><button class="btn" id="rvC">ยกเลิก</button><button class="btn pri" id="rvOk">นำเข้า</button></div>`, md => {
      md.querySelector('.dialog').classList.add('wide');
      md.querySelectorAll('.tbimg').forEach(im => im.onclick = () => { const lb = document.createElement('div'); lb.className = 'lightbox'; lb.innerHTML = `<img src="${im.src}">`; lb.onclick = () => lb.remove(); document.body.appendChild(lb); });
      md.querySelector('#rvC').onclick = closeModal;
      md.querySelector('#rvOk').onclick = async () => {
        md.querySelectorAll('tr[data-pr]').forEach(tr => { const pr = props[+tr.dataset.pr];
          tr.querySelectorAll('[data-f]').forEach(el => pr[el.dataset.f] = el.type === 'checkbox' ? el.checked : el.value.trim()); });
        const sel = props.filter(x => x.include);
        if (!sel.length) return closeModal();
        md.querySelector('#rvOk').disabled = true; md.querySelector('#rvOk').textContent = 'กำลังบันทึก…';
        try { await applyImport(sel, sources); closeModal(); toast(`นำเข้า ${sel.length} แบบเรียบร้อย`); render(); }
        catch (e) { toast('บันทึกไม่สำเร็จ: ' + e.message, 6000); md.querySelector('#rvOk').disabled = false; }
      };
    });
  }

  async function applyImport(sel, sources) {
    const p = P();
    if (sel.folder0 && sel.folder0 !== S.project.folder) throw new Error('Project ถูกเปลี่ยนระหว่างนำเข้า'); const { PDFDocument } = PDFLib; const cache = {};
    for (const pr of sel) {
      cache[pr.src] = cache[pr.src] || await PDFDocument.load(sources[pr.src].bytes, { ignoreEncryption: true });
      const out = await PDFDocument.create();
      out.setCreationDate(new Date(0)); out.setModificationDate(new Date(0)); out.setProducer('Manual Hub'); out.setCreator('Manual Hub');
      (await out.copyPages(cache[pr.src], pr.pages)).forEach(pg => out.addPage(pg));
      const bytes = await out.save({ useObjectStreams: false });
      const sig = pr.sig || await sha(bytes);
      const fname = `${fileDir(A.kind)}/${safeName(pr.dwgNo || pr.title || 'drawing')}${pr.rev ? ' Rev' + safeName(pr.rev) : ''}.pdf`;
      await S.store.writeFile(fname, new Blob([bytes], { type: 'application/pdf' }));
      const base = { title: pr.title, dwgNo: pr.dwgNo, rev: pr.rev, file: fname, pages: pr.pages.length, sig, thumb: pr.thumb || '', by: S.user.name, at: Date.now() };
      const ex = pr.target !== 'new' && p.items.find(i => i.id === pr.target);
      if (ex) Object.assign(ex, base);
      else p.items.push({ id: uid(), group: K().group, changeNote: '', ...base });
    }
    await save();
  }

  /* ======================= ISSUE ======================= */
  function issueDialog() {
    const p = P(); const ch = changes(p); const n = p.issues.length; const li = lastIssue(p);
    const byId = id => p.items.find(i => i.id === id);
    const nothing = !ch.first && !ch.added.length && !ch.revised.length && !ch.deleted.length;
    const miss = p.items.filter(i => !i.title || !i.dwgNo);
    modal(`<div class="dh">ออกเอกสาร ${esc(docNo(A.kind))} Rev.${n}</div><div class="db">
      ${miss.length ? `<div class="warnbox" style="margin:0 0 12px">⚠ มี ${miss.length} แบบที่ยังไม่มี Title หรือ Drawing No.</div>` : ''}
      ${nothing ? '<div class="warnbox" style="margin:0 0 12px">ไม่มีแบบที่เปลี่ยนแปลงจาก Rev.' + li.rev + ' — ออก Revision ใหม่ได้ (เช่น เปลี่ยนวันส่งคืน)</div>' : ''}
      <div class="form">
        <label>วันที่ออกเอกสาร<input type="date" id="iDate" value="${today()}"></label>
        <label>กำหนดส่งคืนจากลูกค้า<input type="date" id="iRet" value="${addDays(today(), p.cover.returnDays)}"></label>
        <label class="full">คำอธิบาย Revision<input id="iNote" value="${ch.first ? 'First issue for approval' : ''}" placeholder="เช่น Revised as per customer comments dated 10 Aug 2026"></label>
      </div>
      ${!ch.first && (ch.revised.length || ch.added.length || ch.deleted.length) ? `<h4 style="margin:18px 0 8px">รายการที่เปลี่ยนจาก Rev.${li.rev}</h4><table class="review">
        ${ch.revised.map(id => { const it = byId(id); const s = li.snapshot.find(x => x.id === id);
          return `<tr><td style="width:90px">${flagChip('revised')}</td><td><span class="dwg">${esc(it.dwgNo)}</span> ${esc(it.title)}<div class="src">Rev. ${esc(s.rev || '-')} → <b>${esc(it.rev || '-')}</b></div></td>
            <td style="width:45%"><input data-note="${id}" value="${esc(it.changeNote || '')}" placeholder="แก้ไขอะไร? (จำเป็น)"></td></tr>`; }).join('')}
        ${ch.added.map(id => { const it = byId(id); return `<tr><td>${flagChip('added')}</td><td><span class="dwg">${esc(it.dwgNo)}</span> ${esc(it.title)}</td><td><input data-note="${id}" value="${esc(it.changeNote || 'Added')}"></td></tr>`; }).join('')}
        ${ch.deleted.map(d => `<tr><td>${flagChip('deleted')}</td><td><span class="dwg">${esc(d.dwgNo)}</span> ${esc(d.title)}</td><td><input data-del="${d.id}" value="Deleted"></td></tr>`).join('')}
      </table>` : ''}
    </div><div class="df"><button class="btn" id="iC">ยกเลิก</button><button class="btn" id="iPrev">👁 ดูตัวอย่าง</button><button class="btn pri" id="iOk">📤 ออกเอกสาร Rev.${n}</button></div>`, md => {
      const collect = () => {
        const notes = {}; md.querySelectorAll('[data-note]').forEach(i => notes[i.dataset.note] = i.value.trim());
        const delNotes = {}; md.querySelectorAll('[data-del]').forEach(i => delNotes[i.dataset.del] = i.value.trim());
        return { rev: n, date: md.querySelector('#iDate').value || today(), returnBy: md.querySelector('#iRet').value, note: md.querySelector('#iNote').value.trim(), notes, delNotes };
      };
      md.querySelector('#iC').onclick = closeModal;
      md.querySelector('#iPrev').onclick = async () => { const info = collect(); const bytes = await buildPdf(p, info, true); window.open(URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' })), '_blank'); };
      md.querySelector('#iOk').onclick = async () => {
        const info = collect();
        if (nothing && !confirm(`ไม่มีแบบที่เปลี่ยนแปลงจาก Rev.${li.rev}\nยืนยันออก Rev.${n} หรือไม่?`)) return;
        if (!info.note) info.note = ch.first ? 'First issue for approval' : `Revised ${ch.revised.length} drawing(s)${ch.added.length ? `, added ${ch.added.length}` : ''}${ch.deleted.length ? `, deleted ${ch.deleted.length}` : ''}`;
        if (!ch.first) { const empty = ch.revised.filter(id => !info.notes[id]); if (empty.length) return toast(`กรุณาระบุรายละเอียดการแก้ไข ${empty.length} แบบ`); }
        md.querySelector('#iOk').disabled = true; md.querySelector('#iOk').textContent = 'กำลังสร้างเล่ม…';
        try { await doIssue(p, ch, info); } catch (e) { toast('ออกเอกสารไม่สำเร็จ: ' + e.message, 6000); md.querySelector('#iOk').disabled = false; }
      };
    });
  }
  async function doIssue(p, ch, info) {
    const byId = id => p.items.find(i => i.id === id); const li = lastIssue(p);
    p.items.forEach(it => { if (info.notes[it.id] !== undefined) it.changeNote = info.notes[it.id]; });
    const changesRec = {
      added: ch.first ? [] : ch.added.map(id => ({ id, dwgNo: byId(id).dwgNo, title: byId(id).title, note: info.notes[id] || 'Added' })),
      revised: ch.revised.map(id => { const it = byId(id), s = li.snapshot.find(x => x.id === id); return { id, dwgNo: it.dwgNo, title: it.title, from: s.rev, to: it.rev, note: info.notes[id] || '' }; }),
      deleted: ch.deleted.map(d => ({ id: d.id, dwgNo: d.dwgNo, title: d.title, rev: d.rev, note: info.delNotes[d.id] || 'Deleted' }))
    };
    // แบบที่แก้ไข/เพิ่มในรอบนี้ → จำไว้ว่าแก้ใน Rev ไหน (ใช้แสดง ▲ บนสารบัญและบนแบบ)
    if (!ch.first) [...ch.revised, ...ch.added].forEach(id => byId(id).lastChangedIn = info.rev);
    const issue = { rev: info.rev, date: info.date, returnBy: info.returnBy, note: info.note, by: S.user.name, at: Date.now(), changes: changesRec,
      snapshot: p.items.map(i => ({ id: i.id, title: i.title, dwgNo: i.dwgNo, rev: i.rev, sig: i.sig })), customer: { status: 'pending', date: '', comment: '' } };
    const bytes = await buildPdf(p, { ...info, changesRec }, false, issue);
    const name = `${S.project.jobNo}_${A.kind}_Rev.${info.rev}.pdf`;
    issue.file = `${fileDir(A.kind)}/_issued/${name}`;
    await S.store.writeFile(issue.file, new Blob([bytes], { type: 'application/pdf' }));
    p.issues.push(issue); p.items.forEach(i => i.changeNote = '');
    if (!(await save())) return;
    try { await addLog('build', null, name); } catch {}
    const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
    modal(`<div class="dh">✔ ออกเอกสาร ${esc(docNo(A.kind))} Rev.${info.rev} แล้ว</div><div class="db">
      <p>บันทึกไว้ที่ Folder กลาง: <span class="meta">${esc(issue.file.replace(/\//g, '\\'))}</span></p>
      <div style="display:flex;gap:8px"><a class="btn pri" href="${url}" download="${esc(name)}">⬇ ดาวน์โหลด ${esc(name)}</a><a class="btn" href="${url}" target="_blank">เปิดดู</a></div>
      <iframe class="preview" src="${url}" style="height:520px;margin-top:14px"></iframe></div>
      <div class="df"><button class="btn pri" id="dOk">ปิด</button></div>`, md => { md.querySelector('.dialog').classList.add('wide'); md.querySelector('#dOk').onclick = () => { closeModal(); render(); }; });
  }
  /* ลบ Revision ล่าสุดที่ออกไปแล้ว (เช่น กดออกผิด) → กลับไปเป็นสถานะก่อนออก
     - ลบได้เฉพาะ Rev. ล่าสุด เพื่อให้ประวัติต่อเนื่อง
     - แบบในรายการไม่ถูกลบ: แผ่นที่แก้ในรอบนั้นจะกลับมาเป็น "รอออก" พร้อมรายละเอียดการแก้ไขเดิม
     - ไฟล์เล่ม PDF ย้ายไปไว้ที่ _issued/_deleted (ไม่ลบทิ้ง) */
  function undoIssue() {
    const p = P(); const is = lastIssue(p); if (!is) return;
    const c = is.changes || { revised: [], added: [], deleted: [] };
    const n = c.revised.length + c.added.length + c.deleted.length;
    modal(`<div class="dh">ลบ ${esc(docNo(A.kind))} Rev.${is.rev}?</div><div class="db">
      <p>ออกเมื่อ ${fmtTh(is.date)} โดย ${esc(is.by)} — “${esc(is.note || '')}”</p>
      <ul class="meta" style="line-height:1.8">
        <li>ประวัติ Rev.${is.rev} จะถูกลบ และ Package กลับไปเป็น ${is.rev ? `Rev.${is.rev - 1} (รอออก Rev.${is.rev})` : 'Draft (ยังไม่ออก)'}</li>
        ${n ? `<li>แบบ ${n} แผ่นที่แก้ในรอบนี้ จะกลับมาเป็น “รอออก” พร้อมรายละเอียดการแก้ไขเดิม</li>` : ''}
        <li>ไฟล์ ${esc(split(is.file || '').pop() || '')} ย้ายไปไว้ที่ <code>_issued\\_deleted</code> (ไม่ลบทิ้ง)</li>
        ${is.customer?.status && is.customer.status !== 'pending' ? `<li style="color:var(--bad)">มีผลตอบกลับจากลูกค้าบันทึกไว้แล้ว (${custLabel(is.customer.status)}) — จะหายไปด้วย</li>` : ''}
      </ul>
      <label class="form" style="display:block"><span class="meta">พิมพ์ <b>Rev.${is.rev}</b> เพื่อยืนยัน</span><input id="uConfirm" style="width:100%;padding:8px;border:1px solid var(--line);border-radius:8px;margin-top:4px"></label>
    </div><div class="df"><button class="btn" id="uC">ยกเลิก</button><button class="btn pri" id="uOk" style="background:var(--bad);border-color:var(--bad)">ลบ Rev.${is.rev}</button></div>`, md => {
      md.querySelector('#uC').onclick = closeModal;
      md.querySelector('#uOk').onclick = async () => {
        if (md.querySelector('#uConfirm').value.trim().toLowerCase().replace(/\s/g, '') !== `rev.${is.rev}`) return toast(`กรุณาพิมพ์ Rev.${is.rev} เพื่อยืนยัน`);
        // คืนรายละเอียดการแก้ไขให้แบบที่แก้ในรอบนี้
        [...c.revised, ...c.added].forEach(x => { const it = p.items.find(i => i.id === x.id); if (it) it.changeNote = x.note || it.changeNote || ''; });
        p.issues.pop();
        // คำนวณ ▲ ล่าสุดของแต่ละแบบใหม่จาก Rev. ที่เหลือ
        p.items.forEach(it => { delete it.lastChangedIn;
          p.issues.forEach(x => { if (x.rev > 0 && x.changes && [...x.changes.revised, ...x.changes.added].some(y => y.id === it.id)) it.lastChangedIn = x.rev; }); });
        if (is.file) { try { const blob = await S.store.readFile(is.file);
          await S.store.writeFile(`${fileDir(A.kind)}/_issued/_deleted/${Date.now()}_${split(is.file).pop()}`, blob); await S.store.remove(is.file); } catch {} }
        if (await save()) { try { await addLog('missing', null, `ลบ ${docNo(A.kind)} Rev.${is.rev}`); } catch {} closeModal(); toast(`ลบ Rev.${is.rev} แล้ว`); render(); }
      };
    });
  }
  async function preview() {
    const p = P(); const ch = changes(p);
    const info = { rev: p.issues.length, date: today(), returnBy: addDays(today(), p.cover.returnDays), note: ch.first ? 'First issue for approval' : '', notes: {}, delNotes: {} };
    toast('กำลังสร้างตัวอย่าง…');
    const bytes = await buildPdf(p, info, true);
    window.open(URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' })), '_blank');
  }

  /* ======================= PDF ======================= */
  async function buildPdf(p, info, isPreview, issueRec) {
    const { PDFDocument, StandardFonts, rgb, degrees, PDFName, PDFHexString, PDFNumber } = PDFLib;
    setBrandColors();
    const C = a => rgb(a[0], a[1], a[2]); const WHITE = [1, 1, 1];
    const pj = S.project, inf = pj.info, B = S.brand, cv = p.cover;
    const company = inf.company || B.company || '';
    const prior = { ...p, issues: p.issues.filter(x => x.rev < info.rev) };
    const ch = changes(prior);
    // แบบที่เปลี่ยนในรอบนี้ (ใช้ ▲ ทึบ) / รอบก่อน (▲ โปร่ง)
    const nowChanged = new Set(ch.first ? [] : [...ch.revised, ...ch.added]);
    const markRev = it => nowChanged.has(it.id) ? info.rev : (it.lastChangedIn || 0);
    const doc = await PDFDocument.create();
    doc.setTitle(`${docNo(A.kind)} ${cv.heading} ${cv.sub} Rev.${info.rev}`); doc.setAuthor(company); doc.setCreator('Manual Hub');
    const F = await doc.embedFont(StandardFonts.Helvetica), FB = await doc.embedFont(StandardFonts.HelveticaBold);
    let LOGO = null; const fitLogo = (mw, mh) => { const k = Math.min(mw / LOGO.width, mh / LOGO.height); return [LOGO.width * k, LOGO.height * k]; };
    try { if (B.logo) LOGO = /^data:image\/png/.test(B.logo) ? await doc.embedPng(B.logo) : await doc.embedJpg(B.logo); } catch {}
    const W = 595.28, H = 841.89;
    const fit = (s, f, size, maxW) => { s = winAnsi(s); while (s.length > 2 && f.widthOfTextAtSize(s, size) > maxW) s = s.slice(0, -2).trimEnd() + '…'; return s; };
    const txt = (pg, s, x, y, size, f = F, col = NAVY, maxW) => { s = maxW ? fit(s, f, size, maxW) : winAnsi(s); pg.drawText(s, { x, y, size, font: f, color: C(col) }); return f.widthOfTextAtSize(s, size); };
    const right = (pg, s, xr, y, size, f = F, col = NAVY) => { s = winAnsi(s); pg.drawText(s, { x: xr - f.widthOfTextAtSize(s, size), y, size, font: f, color: C(col) }); };
    const center = (pg, s, xc, y, size, f = F, col = NAVY) => { s = winAnsi(s); pg.drawText(s, { x: xc - f.widthOfTextAtSize(s, size) / 2, y, size, font: f, color: C(col) }); };
    const tri = (pg, x, y, s, filled, label) => {          // สามเหลี่ยม Revision (x,y = มุมล่างซ้าย)
      pg.drawSvgPath(`M0,0 L${s / 2},${-s * 0.9} L${s},0 Z`, { x, y, color: filled ? C(ACC) : undefined, borderColor: C(filled ? ACCT : GREY), borderWidth: filled ? 0.6 : 0.8 });
      if (label !== undefined) center(pg, String(label), x + s / 2, y + s * 0.18, s * 0.48, FB, filled ? NAVY : GREY);
    };
    const pageHeader = (pg, title, subtitle) => {
      pg.drawRectangle({ x: 0, y: H - 10, width: W, height: 10, color: C(NAVY) });
      pg.drawRectangle({ x: 0, y: H - 13, width: W * 0.35, height: 3, color: C(ACC) });
      txt(pg, title, 50, H - 62, 20, FB, NAVY);
      if (subtitle) txt(pg, subtitle, 50, H - 78, 9, F, GREY);
      let lx = W - 50;
      if (LOGO) { const [lw, lh] = fitLogo(86, 36); lx = W - 50 - lw; pg.drawImage(LOGO, { x: lx, y: H - 80 + (36 - lh) / 2, width: lw, height: lh }); lx -= 12; }
      right(pg, `${docNo(A.kind)}  |  Rev.${info.rev}`, lx, H - 58, 9, FB, NAVY); right(pg, company, lx, H - 70, 7.5, F, GREY);
      pg.drawLine({ start: { x: 50, y: H - 92 }, end: { x: W - 50, y: H - 92 }, thickness: 0.8, color: C([0.85, 0.88, 0.92]) });
      right(pg, `${inf.product || ''} ${inf.rating ? '· ' + inf.rating : ''}`, W - 50, 24, 8, F, GREY);
      if (isPreview) center(pg, 'PREVIEW - NOT ISSUED', W / 2, 24, 8, FB, [0.86, 0.15, 0.15]);
    };
    const T = t => (p.titleCase || 'upper') === 'upper' ? String(t || '').toUpperCase() : String(t || '');
    const rows = numbered(p);

    /* ---------- 1. COVER ---------- */
    const cover = doc.addPage([W, H]);
    {
      const pg = cover;
      let tx = 50;
      if (LOGO) { const [lw, lh] = fitLogo(120, 60); pg.drawImage(LOGO, { x: 50, y: H - 100 + (60 - lh) / 2, width: lw, height: lh }); tx = 50 + lw + 14; }
      txt(pg, company.toUpperCase(), tx, H - 66, 11.5, FB, NAVY, W - 200 - tx - 12);
      pg.drawRectangle({ x: tx, y: H - 80, width: 34, height: 3, color: C(ACC) });
      // document number block
      const bx = W - 200;
      [['DOCUMENT NO.', docNo(A.kind)], ['REVISION', `Rev.${info.rev}`], ['SERIAL NO.', inf.serialNo || '-'], ['DATE OF ISSUE', fmtD(info.date)]].forEach(([k, v], i) => {
        const y = H - 46 - i * 17; txt(pg, k, bx, y, 6.5, FB, GREY); right(pg, v, W - 50, y, i === 1 ? 10 : 9, FB, i === 1 ? ACCT : NAVY);
        pg.drawLine({ start: { x: bx, y: y - 5 }, end: { x: W - 50, y: y - 5 }, thickness: 0.4, color: C([0.88, 0.9, 0.93]) });
      });
      // hero
      const top = H - 128, bot = H - 390;
      pg.drawRectangle({ x: 0, y: bot, width: W, height: top - bot, color: C(NAVY) });
      const sx = W - 105;
      [175, 145].forEach((r, i) => pg.drawCircle({ x: sx, y: bot, size: r, borderColor: C(LIGHTC), borderWidth: 1, borderOpacity: 0.18 + i * 0.1 }));
      pg.drawCircle({ x: sx, y: bot, size: 108, color: C(ACC) });
      // กล่องรหัส Package
      pg.drawRectangle({ x: sx - 34, y: bot + 26, width: 68, height: 40, color: C(NAVY) });
      center(pg, A.kind, sx, bot + 36, 28, FB, WHITE);
      pg.drawRectangle({ x: 0, y: 0, width: W, height: bot, color: C(WHITE) });
      pg.drawRectangle({ x: 0, y: bot - 6, width: W * 0.45, height: 6, color: C(ACC) });
      txt(pg, cv.heading, 50, top - 78, 34, FB, WHITE, W - 230);
      txt(pg, cv.sub, 50, top - 116, 22, FB, ACC, W - 230);
      pg.drawRectangle({ x: 52, y: top - 136, width: 60, height: 3, color: C(LIGHTC) });
      txt(pg, inf.rating || '', 50, top - 164, 13, F, LIGHTC, W - 250);
      txt(pg, inf.product || '', 50, top - 184, 13, FB, WHITE, W - 250);
      // info
      let y = bot - 40;
      const field = (k, v, x, y, w) => { txt(pg, k, x, y + 12, 6.5, FB, GREY); txt(pg, v || '-', x, y, 11, FB, NAVY, w); };
      field('CUSTOMER', inf.customer, 50, y, W - 100); y -= 32;
      field('PROJECT', inf.projectName, 50, y, W - 100); y -= 32;
      field('DRAWINGS', `${p.items.length} drawings / ${p.items.reduce((n, i) => n + (i.pages || 0), 0)} sheets`, 50, y, 200);
      const sumTxt = ch.first ? 'First issue' : `${ch.revised.length} revised, ${ch.added.length} new, ${ch.deleted.length} deleted`;
      field('THIS REVISION', sumTxt, 300, y, W - 350);
      if (!ch.first && (ch.revised.length || ch.added.length)) tri(pg, 300 + 4 + FB.widthOfTextAtSize(winAnsi(sumTxt), 11) + 6, y - 1, 12, true, info.rev);
      // return notice
      y -= 30;
      const nh = 62;
      pg.drawRectangle({ x: 50, y: y - nh, width: W - 100, height: nh, color: C(LIGHTC), opacity: 0.45 });
      pg.drawRectangle({ x: 50, y: y - nh, width: 4, height: nh, color: C(ACC) });
      txt(pg, 'PLEASE RETURN THIS DOCUMENT BY', 66, y - 16, 7.5, FB, GREY);
      txt(pg, fmtD(info.returnBy), 66, y - 33, 15, FB, NAVY);
      const nt = ['Otherwise we will assume that there is no change on any items of this document,', 'and we will submit the final drawing and start manufacturing in accordance with', 'this document immediately to keep the product delivery.'];
      nt.forEach((l, i) => txt(pg, l, 230, y - 16 - i * 11, 7.6, F, NAVY));
      // signatures
      y = y - nh - 18;
      const bw = (W - 110) / 2, bh = 128;
      const box = (x, title) => { pg.drawRectangle({ x, y: y - bh, width: bw, height: bh, borderColor: C([0.85, 0.88, 0.92]), borderWidth: 0.8 });
        pg.drawRectangle({ x, y: y - 18, width: bw, height: 18, color: C(NAVY) }); txt(pg, title, x + 10, y - 12.5, 7.5, FB, WHITE); };
      box(50, `ISSUED BY - ${company.toUpperCase()}`);
      pg.drawLine({ start: { x: 62, y: y - 78 }, end: { x: 50 + bw - 12, y: y - 78 }, thickness: 0.5, color: C([0.75, 0.78, 0.83]) });
      txt(pg, 'Signature', 62, y - 88, 6.5, F, GREY);
      txt(pg, cv.signName || '', 62, y - 104, 10, FB, NAVY, bw - 24); txt(pg, [cv.signTitle, cv.signDept].filter(Boolean).join(', '), 62, y - 117, 7.5, F, GREY, bw - 24);
      const cx = 60 + bw; box(cx, 'CUSTOMER APPROVAL');
      ['Approved', 'Approved with comments', 'Not approved'].forEach((t, i) => { const yy = y - 36 - i * 15; pg.drawRectangle({ x: cx + 12, y: yy - 1, width: 9, height: 9, borderColor: C(NAVY), borderWidth: 0.8 }); txt(pg, t, cx + 28, yy, 8.5, F, NAVY); });
      [['Name / Signature', cx + 12, bw - 110], ['Date', cx + bw - 88, 76]].forEach(([t, x, w]) => { pg.drawLine({ start: { x, y: y - 104 }, end: { x: x + w, y: y - 104 }, thickness: 0.5, color: C([0.75, 0.78, 0.83]) }); txt(pg, t, x, y - 114, 6.5, F, GREY); });
      pg.drawRectangle({ x: 0, y: 0, width: W, height: 26, color: C(NAVY) });
      pg.drawRectangle({ x: 0, y: 26, width: W * 0.2, height: 2, color: C(ACC) });
      txt(pg, company.toUpperCase(), 50, 9, 8, FB, WHITE);
      right(pg, `${cv.heading} ${cv.sub}  ·  ${docNo(A.kind)} Rev.${info.rev}`, W - 50, 9, 7, F, LIGHTC);
      if (isPreview) { pg.drawText('PREVIEW', { x: 120, y: 300, size: 110, font: FB, color: rgb(0.86, 0.15, 0.15), opacity: 0.12, rotate: degrees(35) }); }
    }

    /* ---------- 2. CONTENTS (จองหน้า) ---------- */
    const ROW = 19, PER = 30;
    const lines = []; let lg = null;
    rows.forEach(r => { if (r.group && r.group !== lg) lines.push({ group: r.group, gno: r.gno }); lg = r.group; lines.push({ r }); });
    const nContents = Math.max(1, Math.ceil(lines.length / PER));
    const contentPages = []; for (let i = 0; i < nContents; i++) contentPages.push(doc.addPage([W, H]));
    /* ---------- 3. REVISION RECORD (จองหน้า) ---------- */
    const allIssues = [...p.issues.filter(x => x.rev !== info.rev), { rev: info.rev, date: info.date, note: info.note, by: S.user.name, current: true,
      changes: info.changesRec || { revised: ch.revised.map(id => { const it = p.items.find(i => i.id === id); const s = lastIssue(prior)?.snapshot.find(x => x.id === id); return { dwgNo: it.dwgNo, title: it.title, from: s?.rev, to: it.rev, note: info.notes?.[id] || it.changeNote || '' }; }),
        added: ch.first ? [] : ch.added.map(id => { const it = p.items.find(i => i.id === id); return { dwgNo: it.dwgNo, title: it.title }; }), deleted: ch.deleted } }];
    const recPage = doc.addPage([W, H]);
    /* ---------- 4. DRAWINGS ---------- */
    const start = {}; const outline = []; const stamps = [];
    for (const r of rows) {
      start[r.it.id] = doc.getPageCount();
      try {
        const blob = await S.store.readFile(r.it.file);
        const src = await PDFDocument.load(new Uint8Array(await blob.arrayBuffer()), { ignoreEncryption: true });
        const pgs = await doc.copyPages(src, src.getPageIndices());
        pgs.forEach((pg, k) => { doc.addPage(pg); stamp(pg, r, k, pgs.length); });
      } catch (e) {
        const pg = doc.addPage([W, H]); txt(pg, `${r.no}  ${r.it.dwgNo}  ${r.it.title}`, 50, H / 2, 11, FB); txt(pg, 'Drawing file not found: ' + e.message, 50, H / 2 - 18, 9, F, GREY);
      }
      outline.push({ title: `${r.no}. ${r.it.dwgNo}  ${T(r.it.title)}`, page: start[r.it.id] });
    }
    const total = doc.getPageCount();
    function stamp(pg, r, k, n) {
      const rot = ((pg.getRotation().angle % 360) + 360) % 360;
      const box = pg.getCropBox(); const bw0 = box.width, bh0 = box.height, x0 = box.x, y0 = box.y;
      const vw = rot % 180 ? bh0 : bw0, vh = rot % 180 ? bw0 : bh0;
      const map = (vx, vy) => rot === 90 ? [x0 + bw0 - vy, y0 + vx] : rot === 180 ? [x0 + bw0 - vx, y0 + bh0 - vy] : rot === 270 ? [x0 + vy, y0 + bh0 - vx] : [x0 + vx, y0 + vy];
      const R = degrees(rot);
      const fs = Math.max(5.5, Math.min(13, vw / 130));
      const label = winAnsi(`${docNo(A.kind)} Rev.${info.rev}   |   No.${r.no}  ${r.it.dwgNo || ''} Rev.${r.it.rev || '-'}${n > 1 ? `  (${k + 1}/${n})` : ''}   |   Page ${doc.getPageCount()} / `);
      // ใส่เลขหน้ารวมทีหลังไม่ได้ (ยังไม่รู้) → ใช้ placeholder แล้วเติมตอนจบ
      stamps.push({ pg, map, R, fs, vw, vh, label, mr: markRev(r.it), now: nowChanged.has(r.it.id) });
    }
    stamps.forEach(s => { const pg = s.pg;
      const label = s.label + total;
      const w = F.widthOfTextAtSize(label, s.fs);
      const pad = s.fs * 0.6, hh = s.fs * 1.8;
      const vx = s.vw - w - pad * 2 - s.fs * 1.2, vy = s.vh - hh - s.fs * 0.6;
      const [rx, ry] = s.map(vx, vy);
      pg.drawRectangle({ x: rx, y: ry, width: w + pad * 2, height: hh, color: rgb(1, 1, 1), opacity: 0.9, borderColor: C(NAVY), borderWidth: 0.4, rotate: s.R });
      const [tx2, ty2] = s.map(vx + pad, vy + hh * 0.32);
      pg.drawText(label, { x: tx2, y: ty2, size: s.fs, font: F, color: C(NAVY), rotate: s.R });
      if (s.mr > 0) {   // ▲n REVISED
        const ts = s.fs * 2.4; const lbl = s.now ? 'REVISED' : 'REV.';
        const lw = FB.widthOfTextAtSize(lbl, s.fs * 0.95);
        const bx = vx - ts - lw - pad * 3;
        const [ax, ay] = s.map(bx, vy);
        pg.drawRectangle({ x: ax, y: ay, width: ts + lw + pad * 2.5, height: hh, color: s.now ? C(ACC) : rgb(1, 1, 1), opacity: 0.95, borderColor: C(NAVY), borderWidth: 0.4, rotate: s.R });
        const [qx, qy] = s.map(bx + pad, vy + hh * 0.18);
        pg.drawSvgPath(`M0,0 L${ts * 0.36},${-ts * 0.6} L${ts * 0.72},0 Z`, { x: qx, y: qy, color: rgb(1, 1, 1), borderColor: C(NAVY), borderWidth: 0.6, rotate: s.R });
        const [nx, ny] = s.map(bx + pad + ts * 0.36 - FB.widthOfTextAtSize(String(s.mr), s.fs * 0.8) / 2, vy + hh * 0.26);
        pg.drawText(String(s.mr), { x: nx, y: ny, size: s.fs * 0.8, font: FB, color: C(NAVY), rotate: s.R });
        const [lx2, ly2] = s.map(bx + pad * 1.6 + ts * 0.75, vy + hh * 0.32);
        pg.drawText(lbl, { x: lx2, y: ly2, size: s.fs * 0.95, font: FB, color: C(NAVY), rotate: s.R });
      }
    });

    /* ---------- เติมหน้า CONTENTS ---------- */
    const linkTo = (pg, x1, y1, x2, y2, pageIdx) => {
      const ctx = doc.context;
      const annot = ctx.obj({ Type: 'Annot', Subtype: 'Link', Rect: [x1, y1, x2, y2], Border: [0, 0, 0], Dest: [doc.getPage(pageIdx).ref, 'XYZ', null, null, null] });
      const ref = ctx.register(annot); let arr = pg.node.Annots(); if (!arr) { arr = ctx.obj([]); pg.node.set(PDFName.of('Annots'), arr); } arr.push(ref);
    };
    const cols = { no: 56, title: 92, dwg: 352, rev: 470, page: 512 };
    contentPages.forEach((pg, pi) => {
      pageHeader(pg, 'CONTENTS', `${cv.heading} ${cv.sub}${nContents > 1 ? `  (${pi + 1}/${nContents})` : ''}`);
      let y = H - 118;
      pg.drawRectangle({ x: 50, y: y - 6, width: W - 100, height: 22, color: C(NAVY) });
      [['NO.', cols.no], ['TITLE', cols.title], ['DRAWING NO.', cols.dwg], ['REV.', cols.rev], ['PAGE', cols.page]].forEach(([t, x]) => txt(pg, t, x, y + 1, 8, FB, WHITE));
      y -= 24;
      lines.slice(pi * PER, (pi + 1) * PER).forEach((ln, i) => {
        if (ln.group) { txt(pg, `${ln.gno})  ${T(ln.group)}`, cols.no, y, 9.5, FB, ACCT); y -= ROW; return; }
        const r = ln.r, it = r.it, mr = markRev(it), now = nowChanged.has(it.id);
        if (now) pg.drawRectangle({ x: 50, y: y - 6, width: W - 100, height: ROW, color: C(ACC), opacity: 0.16 });
        else if (i % 2) pg.drawRectangle({ x: 50, y: y - 6, width: W - 100, height: ROW, color: C(LIGHT) });
        txt(pg, r.no, cols.no + (r.group ? 8 : 0), y, 9, FB, NAVY);
        { const tw = cols.dwg - cols.title - 10, tt = T(it.title); let fz = 8.6; while (fz > 6.8 && F.widthOfTextAtSize(winAnsi(tt), fz) > tw) fz -= 0.2; txt(pg, tt, cols.title, y, fz, F, NAVY, tw); }
        txt(pg, it.dwgNo, cols.dwg, y, 8.5, FB, NAVY, cols.rev - cols.dwg - 22);
        center(pg, it.rev || '-', cols.rev + 9, y, 9, FB, NAVY);
        if (mr > 0) tri(pg, cols.rev - 18, y - 2, 13, now, mr);
        right(pg, String(start[it.id] + 1), cols.page + 22, y, 9, F, NAVY);
        linkTo(pg, 50, y - 6, W - 50, y - 6 + ROW, start[it.id]);
        y -= ROW;
      });
      pg.drawLine({ start: { x: 50, y: y + ROW - 7 }, end: { x: W - 50, y: y + ROW - 7 }, thickness: 0.6, color: C(NAVY) });
      // legend
      const ly = 60;
      tri(pg, 50, ly, 11, true, info.rev); txt(pg, `= revised / added in this issue (Rev.${info.rev})`, 66, ly + 2, 7.5, F, GREY);
      tri(pg, 250, ly, 11, false, 'n'); txt(pg, '= revised in earlier issue Rev.n', 266, ly + 2, 7.5, F, GREY);
      txt(pg, 'Click a row to jump to the drawing.', 430, ly + 2, 7.5, F, GREY);
    });

    /* ---------- เติมหน้า REVISION RECORD ---------- */
    {
      const pg = recPage; pageHeader(pg, 'REVISION RECORD', `${cv.heading} ${cv.sub}`);
      let y = H - 118;
      const c = { rev: 56, date: 100, desc: 172, by: 470 };
      pg.drawRectangle({ x: 50, y: y - 6, width: W - 100, height: 22, color: C(NAVY) });
      [['REV.', c.rev], ['DATE', c.date], ['DESCRIPTION', c.desc], ['ISSUED BY', c.by]].forEach(([t, x]) => txt(pg, t, x, y + 1, 8, FB, WHITE));
      y -= 26;
      for (const is of allIssues) {
        if (y < 90) break;
        if (is.current) pg.drawRectangle({ x: 50, y: y - 6, width: W - 100, height: 18, color: C(ACC), opacity: 0.16 });
        tri(pg, c.rev, y - 2, 13, !!is.current, is.rev);
        txt(pg, fmtD(is.date), c.date, y, 8.5, F, NAVY);
        txt(pg, is.note || (is.rev === 0 ? 'First issue' : ''), c.desc, y, 9, FB, NAVY, c.by - c.desc - 10);
        txt(pg, is.by || '', c.by, y, 8.5, F, NAVY, W - 50 - c.by);
        y -= 15;
        const chg = is.changes || { revised: [], added: [], deleted: [] };
        const det = [...chg.revised.map(x => [`${x.dwgNo}  Rev.${x.from || '-'} > ${x.to || '-'}`, x.note || x.title]),
          ...chg.added.map(x => [`${x.dwgNo}  (new)`, T(x.title)]), ...chg.deleted.map(x => [`${x.dwgNo}  (deleted)`, x.note && x.note !== 'Deleted' ? x.note : T(x.title)])];
        for (const [a, b] of det) { if (y < 90) break; txt(pg, '-  ' + a, c.desc + 6, y, 7.8, FB, GREY, 170); txt(pg, b || '', c.desc + 190, y, 7.8, F, GREY, W - 50 - c.desc - 190); y -= 11.5; }
        pg.drawLine({ start: { x: 50, y: y + 4 }, end: { x: W - 50, y: y + 4 }, thickness: 0.4, color: C([0.85, 0.88, 0.92]) });
        y -= 10;
      }
    }
    /* ---------- bookmarks ---------- */
    const items = [{ title: 'Cover', page: 0 }, { title: 'Contents', page: 1 }, { title: 'Revision record', page: doc.getPages().indexOf(recPage) }, ...outline];
    const ctx = doc.context, rootRef = ctx.nextRef(), refs = items.map(() => ctx.nextRef());
    items.forEach((e, i) => {
      const d = ctx.obj({}); d.set(PDFName.of('Title'), PDFHexString.fromText(e.title)); d.set(PDFName.of('Parent'), rootRef);
      d.set(PDFName.of('Dest'), ctx.obj([doc.getPage(e.page).ref, 'XYZ', null, null, null]));
      if (i) d.set(PDFName.of('Prev'), refs[i - 1]); if (i < items.length - 1) d.set(PDFName.of('Next'), refs[i + 1]);
      ctx.assign(refs[i], d);
    });
    const root = ctx.obj({}); root.set(PDFName.of('Type'), PDFName.of('Outlines')); root.set(PDFName.of('First'), refs[0]); root.set(PDFName.of('Last'), refs[refs.length - 1]); root.set(PDFName.of('Count'), PDFNumber.of(items.length));
    ctx.assign(rootRef, root); doc.catalog.set(PDFName.of('Outlines'), rootRef); doc.catalog.set(PDFName.of('PageMode'), PDFName.of('UseOutlines'));
    return doc.save();
  }

  /* ======================= DEMO ======================= */
  async function seedDemo(store, project) {
    const { PDFDocument, StandardFonts, rgb, degrees } = PDFLib;
    const AC = [['Specification of control cabinet', '4T-01'], ['Outline drawing of local control cabinet', '4T-02'], ['Name plate list of local control cabinet', '4T-03'],
      ['Graphical symbols for schematic diagram', '4S-01'], ['Bill of material local control cabinet', '4S-02'], ['Bill of material local control cabinet', '4S-03'],
      ['Schematic diagram power & control circuit', '4S-04'], ['Schematic diagram fan motor circuit', '4S-05'], ['Schematic diagram fan control circuit', '4S-06'],
      ['Schematic diagram fan control circuit', '4S-07'], ['Schematic diagram indication circuit', '4S-08'], ['Schematic diagram OLTC control circuit', '4S-09'],
      ['Schematic diagram protection circuit', '4S-10'], ['Schematic diagram protection circuit', '4S-11'], ['Schematic diagram analog signal circuit', '4S-12'],
      ['Terminal arrangement of local control cabinet', '4S-16'], ['Terminal arrangement of local control cabinet', '4S-17']];
    const AD = [['Rating plate', 'WD-PP1038D-01-02-1', ''], ['Outline drawing of on-load tap-changing transformer', 'CS-100917', 'A'], ['Foundation drawing', 'CS-305585', 'A'],
      ['Transportation drawing', 'CS-305586', 'A'], ['System for grounding conductor', 'CS-402934', ''], ['Drawing of grounding conductor for LV.N', 'CS-402935', ''], ['Painting process', 'FD-PP1038D-18-01', '']];
    async function sheet(title, dwg, rev, variant) {   // แบบตัวอย่าง A3 แนวนอน + title block
      const d = await PDFDocument.create(); const f = await d.embedFont(StandardFonts.Helvetica), fb = await d.embedFont(StandardFonts.HelveticaBold);
      const pg = d.addPage([1190.55, 841.89]); const w = 1190.55, h = 841.89; const g = rgb(0.2, 0.2, 0.2);
      pg.drawRectangle({ x: 20, y: 20, width: w - 40, height: h - 40, borderColor: g, borderWidth: 1.2 });
      for (let i = 0; i < 14; i++) { pg.drawLine({ start: { x: 80 + i * 75, y: 700 }, end: { x: 80 + i * 75, y: 200 + (i * 37 % 160) }, thickness: 0.8, color: g });
        pg.drawRectangle({ x: 70 + i * 75, y: 420 + (i * 53 % 200), width: 20, height: 30, borderColor: g, borderWidth: 0.8 }); }
      pg.drawLine({ start: { x: 60, y: 700 }, end: { x: 1130, y: 700 }, thickness: 1, color: g });
      if (variant) pg.drawText(winAnsi(variant), { x: 400, y: 640, size: 12, font: fb, color: rgb(0.8, 0.1, 0.1) });
      const ty = 20, tbh = 80; pg.drawRectangle({ x: 20, y: ty, width: w - 40, height: tbh, borderColor: g, borderWidth: 1 });
      [300, 470, 600, 800, 1000].forEach(x => pg.drawLine({ start: { x, y: ty }, end: { x, y: ty + tbh }, thickness: 0.8, color: g }));
      const T = (s, x, y, z, ff = f) => pg.drawText(winAnsi(s), { x, y, size: z, font: ff, color: g });
      T('PROCESS NO.', 28, 88, 6); T('PP1038D', 90, 62, 14); T('PROJECT.', 28, 40, 6); T(project.info.customer || '', 40, 28, 7);
      T('DATE : 22/06/2026', 305, 88, 6); T('DRAWN   S.Thutchanon', 305, 70, 6); T('CHECK   N.Nuttapol', 305, 52, 6); T("APP'D   P.Panuwat", 305, 34, 6);
      T('TITLE DWG.', 606, 88, 6); const words = title.toUpperCase().split(' '); let l1 = words.slice(0, 3).join(' '), l2 = words.slice(3).join(' ');
      T(l1, 620, 64, 8); if (l2) T(l2, 620, 52, 8);
      T('DRAWING NO.', 806, 88, 6); T(dwg, 820, 66, 11, fb); T('DAIHEN ELECTRIC CO.,LTD.', 830, 32, 7);
      T('REV.', 1010, 88, 6); T(rev || '-', 1040, 60, 14, fb); T('SHEET', 1100, 88, 6);
      d.setCreationDate(new Date(0)); d.setModificationDate(new Date(0));
      return d.save({ useObjectStreams: false });
    }
    const mk = async (k, list) => {
      const p = blank(k); const folder = project.folder;
      for (const [title, dwg0, rev0] of list) {
        const dwg = k === 'AC' ? `CD-${project.jobNo}-${dwg0}` : dwg0; const rev = k === 'AC' ? '0' : rev0;
        const bytes = await sheet(title, dwg, rev);
        const file = `${folder}/${k}/${safeName(dwg)} ${rev ? ' Rev' + safeName(rev) : ''}.pdf`;
        await store.writeFile(file, new Blob([bytes], { type: 'application/pdf' }));
        p.items.push({ id: uid(), group: KINDS[k].group, title, dwgNo: dwg, rev, file, pages: 1, sig: await sha(title + dwg + rev), thumb: '', by: 'Demo', at: Date.now(), changeNote: '' });
      }
      return p;
    };
    const ac = await mk('AC', AC), ad = await mk('AD', AD);
    ac.cover.signName = ad.cover.signName = 'Mr. Masahiro Deguchi';
    const d0 = '2026-07-03';
    for (const p of [ac, ad]) p.issues.push({ rev: 0, date: d0, returnBy: '2026-07-17', note: 'First issue for approval', by: 'Document Control', at: Date.now(),
      changes: { added: [], revised: [], deleted: [] }, snapshot: p.items.map(i => ({ id: i.id, title: i.title, dwgNo: i.dwgNo, rev: i.rev, sig: i.sig })),
      customer: p === ad ? { status: 'approved', date: '2026-07-15', comment: '' } : { status: 'comments', date: '2026-07-16', comment: 'Change MCB rating of fan motor circuit; add fiber optic connection drawing' } });
    // ภาพย่อ
    if (window.DrawingReader) for (const p of [ac, ad]) for (const it of p.items) {
      try { const doc = await DrawingReader.open(new Uint8Array(await (await store.readFile(it.file)).arrayBuffer())); const c = await DrawingReader.render(await doc.getPage(1), 0.2); it.thumb = c.toDataURL('image/jpeg', 0.7); } catch {}
    }
    for (const p of [ac, ad]) { p.updatedAt = Date.now(); await store.writeJSON(`${project.folder}/${DATA}/approval/${p.kind}.json`, p); }
    // สร้างไฟล์ Rev.0 ที่ "ออกไปแล้ว"
    const keepKind = A.kind, keepProj = S.project;
    S.project = project; await load();
    for (const k of ['AD', 'AC']) {
      A.kind = k; const p = A.pk[k]; const is = p.issues[0];
      const bytes = await buildPdf(p, { rev: 0, date: is.date, returnBy: is.returnBy, note: is.note, notes: {}, delNotes: {}, changesRec: is.changes }, false);
      is.file = `${project.folder}/${k}/_issued/${project.jobNo}_${k}_Rev.0.pdf`;
      await store.writeFile(is.file, new Blob([bytes], { type: 'application/pdf' }));
    }
    // AC: ลูกค้าคอมเมนต์ → แก้ 2 แผ่น + เพิ่ม 1 แผ่น (ยังไม่ออก Rev.1) เพื่อสาธิตระบบ Revision
    const pac = A.pk.AC;
    const rev1 = async (i, note) => { const it = pac.items[i]; it.rev = '1'; it.changeNote = note;
      const bytes = await sheet(it.title, it.dwgNo, '1', 'REVISED: ' + note); it.file = `${project.folder}/AC/${safeName(it.dwgNo)} Rev1.pdf`;
      await store.writeFile(it.file, new Blob([bytes], { type: 'application/pdf' })); it.sig = await sha(it.file + note); };
    await rev1(7, 'Changed MCB rating of fan motor circuit from 6A to 10A');
    await rev1(15, 'Added spare terminals X1-41 to X1-48');
    { const title = 'Schematic diagram fiber optic connection', dwg = `CD-${project.jobNo}-4S-13`;
      const bytes = await sheet(title, dwg, '0'); const file = `${project.folder}/AC/${dwg} Rev0.pdf`;
      await store.writeFile(file, new Blob([bytes], { type: 'application/pdf' }));
      let thumb = ''; try { const dd = await DrawingReader.open(bytes.slice()); thumb = (await DrawingReader.render(await dd.getPage(1), 0.2)).toDataURL('image/jpeg', 0.7); } catch {}
      pac.items.splice(15, 0, { id: uid(), group: '', title, dwgNo: dwg, rev: '0', file, pages: 1, sig: await sha(title), thumb, by: 'Demo', at: Date.now(), changeNote: 'Added as per customer comment' }); }
    for (const k of ['AD', 'AC']) { const p = A.pk[k]; p.updatedAt = Date.now(); const o = { ...p }; delete o._base; await store.writeJSON(jsonPath(k), o); p._base = p.updatedAt; }
    A.kind = keepKind; S.project = keepProj;
  }

  return { load, side, main, bind, modeSwitch, seedDemo, changes, buildPdf, nextRev, A, KINDS };
})();
