import { PHOTO_FILTERS, nextFilter, photoFileName } from './photoFilter';

/** Kamera des Handys: Sucherbild und gespeicherte Fotos; beides wird unmittelbar nach dem Rendern vom Spielbild kopiert, solange dessen Puffer gültig ist. */
export function createPhoneCamera(banner: (t: string) => void) {
  let filter = 0, pending = false, last = 0;
  const shots: string[] = [];
  function copy(src: HTMLCanvasElement, to: HTMLCanvasElement, w: number, h: number) {
    const ctx = to.getContext('2d');
    if (!ctx) return false;
    if (to.width !== w || to.height !== h) { to.width = w; to.height = h; }
    const { css, tint } = PHOTO_FILTERS[filter], k = Math.max(w / src.width, h / src.height), sw = w / k, sh = h / k; // mittig zuschneiden
    ctx.globalCompositeOperation = 'source-over'; ctx.filter = css;
    ctx.drawImage(src, (src.width - sw) / 2, (src.height - sh) / 2, sw, sh, 0, 0, w, h);
    ctx.filter = 'none';
    if (tint) { ctx.globalCompositeOperation = 'soft-light'; ctx.fillStyle = tint; ctx.fillRect(0, 0, w, h); }
    return true;
  }
  function save(src: HTMLCanvasElement) {
    const cv = document.createElement('canvas'), small = document.createElement('canvas');
    if (!copy(src, cv, src.width, src.height)) return;
    if (copy(src, small, 96, 72)) { shots.unshift(small.toDataURL('image/jpeg', 0.7)); shots.length = Math.min(shots.length, 4); }
    const name = photoFileName(new Date(), filter);
    cv.toBlob((blob) => {
      if (!blob) { banner('FOTO FEHLGESCHLAGEN'); return; }
      const url = URL.createObjectURL(blob), a = document.createElement('a');
      a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      banner(`FOTO GESPEICHERT: ${name}`);
    }, 'image/png');
  }
  return {
    shots,
    get filterName() { return PHOTO_FILTERS[filter].name; },
    cycle() { filter = nextFilter(filter); return `Filter: ${PHOTO_FILTERS[filter].name}`; },
    shoot() { pending = true; },
    /** Direkt nach `renderer.render`: Foto sichern, Sucher rund zwölfmal je Sekunde auffrischen. */
    afterRender(src: HTMLCanvasElement, finder: HTMLCanvasElement | null) {
      if (pending) { pending = false; save(src); }
      const now = performance.now();
      if (finder && now - last > 80) { last = now; copy(src, finder, 288, 216); }
    },
  };
}
