/* MHOCR — อ่านตัวอักษรจากภาพ (Tesseract, ทำงานในเครื่อง ไม่ต้องใช้อินเทอร์เน็ต)
 * โหลดเฉพาะตอนต้องใช้ ~8 MB, ทำงานบน main thread เพื่อให้เปิดจาก file:// / Folder กลางได้
 */
window.MHOCR = (() => {
  const BASE = (document.currentScript && document.currentScript.src || '').replace(/ocr\.js(\?.*)?$/, '');
  let ready = null, M = null, api = null;
  const loadScript = src => new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('โหลดไม่ได้: ' + src)); document.head.appendChild(s); });
  function init() {
    if (ready) return ready;
    ready = (async () => {
      if (typeof TesseractCore === 'undefined') await loadScript(BASE + 'vendor/ocr-core.js');
      if (!window.MH_OCR_ENG) await loadScript(BASE + 'vendor/ocr-eng.js');
      M = await TesseractCore();
      const gz = Uint8Array.from(atob(window.MH_OCR_ENG), c => c.charCodeAt(0));
      const data = new Uint8Array(await new Response(new Blob([gz]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
      M.FS.writeFile('./eng.traineddata', data);
      api = new M.TessBaseAPI();
      if (api.Init(null, 'eng', 1)) throw new Error('OCR init failed');
      api.SetVariable('tessedit_pageseg_mode', '11');        // sparse text: เหมาะกับ title block
      api.SetVariable('preserve_interword_spaces', '1');
      return true;
    })();
    ready.catch(() => { ready = null; });
    return ready;
  }
  /* canvas -> [{s,x,y,w,h,conf}] (y = baseline, px ของ canvas) */
  async function words(canvas) {
    await init();
    const blob = await new Promise(r => canvas.toBlob(r, 'image/png'));
    M.FS.writeFile('/input', new Uint8Array(await blob.arrayBuffer()));
    if (api.SetImageFile(1, 0) === 1) throw new Error('OCR อ่านภาพไม่ได้');
    api.Recognize(null);
    const tsv = api.GetTSVText(0) || '';
    api.Clear();
    const out = [];
    for (const line of tsv.split('\n')) {
      const c = line.split('\t'); if (c[0] !== '5' || c.length < 12) continue;
      const s = c.slice(11).join(' ').trim(); const conf = +c[10]; if (!s || conf < 20) continue;
      const x = +c[6], y = +c[7], w = +c[8], h = +c[9];
      out.push({ s, x, y: y + h, w, h, conf });
    }
    return out;
  }
  return { init, words };
})();
