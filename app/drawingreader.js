/* DrawingReader — เปิด PDF แบบ, อ่าน Title / Drawing No. จาก title block (ข้อความใน PDF ก่อน แล้ว OCR ถ้าไม่มี)
 * ต้องใช้: vendor/pdf.min.js + vendor/pdf.worker.min.js (โหลดเป็น script = ทำงานบน main thread), titleblock.js, ocr.js
 */
window.DrawingReader = (() => {
  const lib = () => window.pdfjsLib;
  const open = bytes => lib().getDocument({ data: bytes, verbosity: 0, isEvalSupported: false }).promise;
  async function render(page, scale, crop) {   // crop = [x0,y0,x1,y1] เป็นสัดส่วนของหน้าที่หมุนแล้ว
    const vp = page.getViewport({ scale });
    const [x0, y0, x1, y1] = crop || [0, 0, 1, 1];
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(vp.width * (x1 - x0))); c.height = Math.max(1, Math.round(vp.height * (y1 - y0)));
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
    await page.render({ canvasContext: g, viewport: vp, transform: [1, 0, 0, 1, -vp.width * x0, -vp.height * y0], background: '#fff' }).promise;
    return c;
  }
  const TB_CROP = [0.30, 0.78, 1, 1];        // มุมล่างขวา (title block มาตรฐาน)
  async function readPage(page, opt = {}) {
    const vp1 = page.getViewport({ scale: 1 });
    const tc = await page.getTextContent();
    const r = TitleBlock.analyze(tc.items, vp1, lib().Util);
    r.source = r.dwgNo || r.title ? 'text' : '';
    r.landscape = vp1.width > vp1.height;
    r.size = [Math.round(vp1.width), Math.round(vp1.height)];
    if (!r.isIndex && opt.ocr !== false && (!r.dwgNo || !r.title)) {
      try {
        const scale = Math.min(6, 2800 / (vp1.width * (TB_CROP[2] - TB_CROP[0])));
        const cv = await render(page, scale, TB_CROP);
        const words = await MHOCR.words(cv);
        const o = TitleBlock.analyzeBoxes(words, cv.width / (TB_CROP[2] - TB_CROP[0]), cv.height / (TB_CROP[3] - TB_CROP[1]));
        if (!r.dwgNo && o.dwgNo) { r.dwgNo = o.dwgNo; r.source = 'ocr'; }
        if (!r.title && o.title) { r.title = o.title; r.source = 'ocr'; }
        r.ocrText = words.map(w => w.s).join(' ');
        if (!r.dwgNo && o.dwgGuess) r.dwgGuess = o.dwgGuess;
        if (!tc.items.length) r.textSig = 'ocr:' + r.ocrText.replace(/\d{1,2}[\/.]\d{1,2}[\/.]\d{2,4}/g, '');
        r.confidence = Math.max(r.confidence, o.confidence * 0.8);
      } catch (e) { r.ocrError = e.message; }
    }
    if (!r.dwgNo && r.dwgGuess) { r.dwgNo = r.dwgGuess; r.confidence = Math.min(r.confidence, 0.3); r.source = r.source || 'guess'; }
    if (opt.thumbs !== false) {
      const th = await render(page, 260 / Math.max(vp1.width, vp1.height));
      r.thumb = th.toDataURL('image/jpeg', 0.7);
      const tb = await render(page, 1500 / (vp1.width * (TB_CROP[2] - TB_CROP[0])), TB_CROP);
      r.tbThumb = tb.toDataURL('image/jpeg', 0.8);
    }
    return r;
  }
  return { open, readPage, render };
})();
