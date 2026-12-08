import { esc } from './html';
import type { PhoneMenu } from '../gameplay/phone';

const CSS = `
#phone{position:fixed;right:28px;bottom:28px;width:250px;max-height:calc(100vh - 100px);overflow:auto;background:#0b0e13;border:3px solid #2b3139;border-radius:26px;padding:18px 14px 14px;color:#fff;font:600 14px sans-serif;display:none;box-shadow:0 8px 30px #000a;z-index:20;max-height:calc(100vh - 250px);overflow-y:auto;box-sizing:border-box} /* Platz für die Anzeige oben rechts lassen */
.phone-open #speed,.phone-open #radio{opacity:0}
#phone .ph-bar{display:flex;justify-content:space-between;font-size:11px;color:#9aa4b0;margin:-6px 4px 8px}
#phone .ph-title{font-size:15px;margin:0 4px 8px;color:#7fdcff}
#phone .ph-row{display:flex;flex-direction:column;gap:1px;padding:6px 10px;border-radius:10px;margin-bottom:4px;background:#1a2028;cursor:pointer}
#phone .ph-row:hover{background:#26303b}
#phone .ph-row b{color:#ffd21f;margin-right:6px}
#phone .ph-row small{color:#8b95a1;font-weight:500;margin-left:20px}
#phone .ph-msg{min-height:34px;margin:6px 4px 4px;font-size:13px;color:#9bf0b0;font-weight:500}
#phone .ph-hint{font-size:11px;color:#6b7580;text-align:center;margin-top:4px}`;

/** Handy-Anzeige unten rechts; zeichnet den Zustand des `PhoneMenu`. Eingabe über Ziffern, Klick, Esc/Rücktaste, P. */
export function createPhoneView(menu: PhoneMenu, clock: () => string, onChange: () => void) {
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.appendChild(style);
  const el = document.createElement('div');
  el.id = 'phone';
  el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Handy');
  document.body.appendChild(el);

  function render() {
    const v = menu.view();
    if (!v) { el.style.display = 'none'; document.body.classList.remove('phone-open'); return; }
    el.style.display = 'block'; document.body.classList.add('phone-open'); // Tempo- und Radioanzeige liegen darunter: solange ausgeblendet
    el.innerHTML = `<div class="ph-bar"><span>${clock()}</span><span>Handy</span></div><div class="ph-title">${esc(v.title)}</div>` +
      v.items.map((it, i) => `<div class="ph-row" data-n="${i + 1}"><span><b>${i + 1}</b>${esc(it.label)}</span>${it.hint ? `<small>${esc(it.hint)}</small>` : ''}</div>`).join('') +
      `<div class="ph-msg">${esc(v.msg)}</div><div class="ph-hint">${v.canGoBack ? 'Rücktaste: zurück · ' : ''}P/Esc: schließen</div>`;
  }
  el.addEventListener('mousedown', (e) => {
    e.stopPropagation();
    const row = (e.target as HTMLElement).closest('[data-n]') as HTMLElement | null;
    if (row) { menu.choose(Number(row.dataset.n)); render(); onChange(); }
  });
  return { render };
}
