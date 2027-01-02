import { esc } from './html';
import { weatherText, type AppIcon, type PhoneHero, type PhoneMenu, type PhoneMessage, type WeatherState } from '../gameplay/phone';

const CSS = `
#phone{position:fixed;right:28px;bottom:28px;width:292px;height:min(600px,calc(100vh - 200px));box-sizing:border-box;padding:9px;border-radius:44px;background:linear-gradient(135deg,#50565e,#15181c 22%,#0c0e11 78%,#3b4148);box-shadow:0 18px 50px #000b,inset 0 0 0 1.5px #ffffff2e;color:#fff;font:500 14px "Segoe UI",system-ui,sans-serif;display:none;z-index:20;animation:ph-in .28s cubic-bezier(.2,.9,.3,1)}
#phone::after{content:"";position:absolute;right:-3px;top:120px;width:3px;height:54px;border-radius:0 3px 3px 0;background:#2b3036}
@keyframes ph-in{from{transform:translateY(70px) rotate(3deg);opacity:0}}
@keyframes ph-page{from{transform:translateX(18px);opacity:0}}
.phone-open #speed,.phone-open #radio{opacity:0}
#phone .ph-screen{position:relative;height:100%;border-radius:36px;overflow:hidden;background:#0d1117;display:flex;flex-direction:column}
#phone .ph-screen.home{background:var(--wall)}
#phone .ph-bar{display:flex;justify-content:space-between;align-items:center;padding:9px 20px 5px 24px;font-size:12px;font-weight:700;flex:none}
#phone .ph-bar i{position:absolute;left:50%;top:8px;width:78px;height:21px;margin-left:-39px;border-radius:12px;background:#000}
#phone .ph-bar svg{height:11px;margin-left:5px;vertical-align:-1px}
#phone .ph-call{margin:3px 12px 0;padding:6px 12px;border-radius:14px;background:#1f9d4c;font-weight:600;font-size:12px;flex:none;animation:ph-ring 1s infinite alternate}
@keyframes ph-ring{to{background:#2dc065}}
#phone .ph-head{display:flex;align-items:center;gap:9px;padding:9px 16px 7px;flex:none}
#phone .ph-head button{all:unset;cursor:pointer;color:#7fc4ff;font-size:25px;line-height:20px;padding:0 6px 4px 0}
#phone .ph-title{font-size:18px;font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#phone .ph-body{flex:1;overflow-y:auto;padding:0 12px 4px;scrollbar-width:thin;scrollbar-color:#3a424c transparent}
#phone .ph-body.new{animation:ph-page .18s ease-out}
#phone .ph-ico{width:26px;height:26px;border-radius:8px;display:grid;place-items:center;flex:none}
#phone .ph-ico svg{width:62%;height:62%;fill:none;stroke:#fff;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
#phone .ph-group{font-size:11px;font-weight:700;color:#8a95a3;margin:9px 6px 4px}
#phone .ph-row{position:relative;display:grid;grid-template-columns:22px 1fr auto;column-gap:8px;align-items:center;padding:7px 11px;border-radius:12px;margin-bottom:5px;background:#1b222c;cursor:pointer}
#phone .ph-row:hover{background:#27313e}
#phone .ph-row b{font-size:11px;font-weight:700;color:#9fb0c3;background:#2b3542;border-radius:6px;text-align:center;line-height:20px}
#phone .ph-row span{font-weight:600;line-height:1.2}
#phone .ph-row small{grid-column:2/4;color:#93a0af;font-size:12px;line-height:1.25;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
#phone .ph-row em{grid-column:2/4;height:4px;margin-top:4px;border-radius:2px;background:#0c1016;overflow:hidden}
#phone .ph-row em u{display:block;height:100%;border-radius:2px}
#phone .ph-badge{background:#ff3b30;color:#fff;font-size:11px;font-weight:700;border-radius:10px;min-width:18px;line-height:18px;text-align:center;padding:0 4px;box-sizing:border-box}
#phone .ph-widget{margin:6px 14px 8px;padding:11px 14px;border-radius:20px;background:#0006;flex:none}
#phone .ph-widget p{margin:0;font-size:12px;opacity:.92;line-height:1.35}
#phone .ph-clock{display:flex;justify-content:space-between;align-items:baseline;font-size:36px;font-weight:300;line-height:1.1}
#phone .ph-clock span{font-size:14px;font-weight:600}
#phone .ph-apps{flex:1;display:grid;grid-template-columns:repeat(3,1fr);grid-auto-rows:1fr;padding:0 10px 2px;align-items:center}
#phone .ph-app{position:relative;display:flex;flex-direction:column;align-items:center;gap:4px;cursor:pointer;font-size:12px;font-weight:600;text-shadow:0 1px 3px #0009}
#phone .ph-app .ph-ico{width:52px;height:52px;border-radius:15px;box-shadow:0 3px 9px #0006,inset 0 1px 0 #ffffff45;transition:transform .12s}
#phone .ph-app:hover .ph-ico{transform:scale(1.07)}
#phone .ph-app .ph-badge{position:absolute;top:-5px;left:calc(50% + 16px)}
#phone .ph-app b{position:absolute;top:36px;left:calc(50% + 13px);font-size:10px;line-height:15px;width:15px;text-align:center;border-radius:5px;background:#000a;text-shadow:none}
#phone .ph-msg{flex:none;margin:0 12px 4px;padding:8px 12px;border-radius:13px;background:#24503a;font-size:13px;line-height:1.3}
#phone .ph-msg:empty{display:none}
#phone .ph-hint{flex:none;font-size:11px;color:#c3ccd6;text-align:center;padding:2px 10px 0;opacity:.75}
#phone .home .ph-hint{color:#fff;opacity:.95}
#phone .ph-line{flex:none;width:104px;height:4px;border-radius:2px;background:#fffc;margin:5px auto 8px;cursor:pointer}
#phone .ph-card{border-radius:16px;padding:14px 16px;margin:2px 0 9px;background:linear-gradient(130deg,#0f5c4a,#13896b 60%,#2fb98f)}
#phone .ph-card p{margin:0;font-size:12px;opacity:.9}#phone .ph-card strong{display:block;font-size:26px;font-weight:700;line-height:1.25}
#phone .ph-log{display:flex;justify-content:space-between;font-size:12px;padding:3px 8px;color:#b6c1cd}#phone .ph-log.in{color:#7fe0a8}
#phone .ph-sky{border-radius:16px;padding:14px 16px;margin:2px 0 9px;display:flex;justify-content:space-between;align-items:center}
#phone .ph-sky strong{font-size:40px;font-weight:300;line-height:1}#phone .ph-sky p{margin:3px 0 0;font-size:12px}#phone .ph-sky svg{width:62px;height:62px}
#phone .ph-chat{display:flex;flex-direction:column;gap:5px;margin:2px 0 9px;min-height:120px;justify-content:flex-end}
#phone .ph-chat div{max-width:82%;padding:7px 11px;border-radius:15px 15px 15px 5px;background:#2a323d;font-size:13px;line-height:1.32;align-self:flex-start}
#phone .ph-chat div.me{align-self:flex-end;background:#1677f0;border-radius:15px 15px 5px 15px}#phone .ph-chat small{display:block;font-size:10px;opacity:.65;text-align:right}
#phone .ph-text{padding:12px 14px;border-radius:14px;background:#1b222c;color:#b6c1cd;font-size:13px;line-height:1.4;margin:2px 0 9px}
#phone .ph-find{position:relative;margin:2px 0 7px;border-radius:14px;overflow:hidden;background:#000;aspect-ratio:4/3}#phone .ph-find canvas{width:100%;height:100%;display:block}
#phone .ph-find::after{content:"";position:absolute;inset:0;background:linear-gradient(90deg,transparent 33.2%,#fff5 33.3% 33.6%,transparent 33.7% 66.4%,#fff5 66.5% 66.8%,transparent 66.9%),linear-gradient(transparent 33.1%,#fff5 33.3% 33.7%,transparent 33.9% 66.2%,#fff5 66.4% 66.8%,transparent 67%)}
#phone .ph-shots{display:flex;gap:5px;margin-bottom:7px}#phone .ph-shots img{width:calc(25% - 4px);border-radius:7px}
#phone .ph-disc{display:flex;align-items:center;gap:14px}#phone .ph-disc span{width:54px;height:54px;border-radius:50%;flex:none;background:repeating-radial-gradient(#23272d 0 2px,#101215 3px 4px);box-shadow:inset 0 0 0 17px #0000,inset 0 0 0 27px #0000;position:relative}
#phone .ph-disc span::after{content:"";position:absolute;inset:18px;border-radius:50%;background:conic-gradient(#ff5d8f,#ffb14a,#ff5d8f)}#phone .ph-disc.on span{animation:ph-spin 2.4s linear infinite}@keyframes ph-spin{to{transform:rotate(1turn)}}
#ph-note{position:fixed;right:24px;bottom:28px;width:270px;box-sizing:border-box;display:flex;gap:10px;align-items:center;padding:10px 13px;border-radius:17px;background:#161b22ee;box-shadow:0 6px 22px #0009;color:#fff;font:500 13px "Segoe UI",system-ui,sans-serif;line-height:1.3;z-index:19;pointer-events:none;opacity:0;transform:translateY(24px);transition:opacity .25s,transform .25s}
#ph-note.on{opacity:1;transform:none}#ph-note.warm{display:flex !important;opacity:.01;transform:none}#ph-note b{display:block;font-size:12px}#ph-note .ph-ico{width:32px;height:32px;border-radius:10px;display:grid;place-items:center;flex:none;background:linear-gradient(#5fe07a,#22a843)}#ph-note svg{width:62%;height:62%;fill:none;stroke:#fff;stroke-width:2;stroke-linejoin:round}
#ph-note p{margin:0;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}#ph-note.car{bottom:190px}
.in-map #ph-note,.in-menu #ph-note,.frozen #ph-note,.phone-open #ph-note{display:none}
/* Niedrige Fenster: über die volle Höhe links neben der Anzeige, Listen in zwei Spalten */
@media (max-height:660px){#phone{right:226px;bottom:10px;width:min(400px,calc(100vw - 240px));height:calc(100vh - 20px);border-radius:30px;padding:7px}#phone .ph-screen{border-radius:24px}#phone .ph-list{display:grid;grid-template-columns:1fr 1fr;gap:0 6px;align-content:start}#phone .ph-group{grid-column:1/-1;margin:4px 6px 2px}#phone .ph-widget{margin:2px 14px 4px;padding:7px 14px}#phone .ph-clock{font-size:26px}#phone .ph-app .ph-ico{width:44px;height:44px}#phone .ph-find{max-height:38vh;aspect-ratio:auto}#phone .ph-row{padding:5px 9px}#phone .home .ph-hint{color:#fff;opacity:.95}
#phone .ph-line{margin:3px auto 6px}#phone .ph-chat{min-height:60px}}
@media (prefers-reduced-motion:reduce){#phone,#phone *,#ph-note{animation:none !important;transition:none !important}}`;

/** Strichsymbole (24 × 24) und Farbverlauf je App. */
const ICONS: Record<AppIcon, [path: string, from: string, to: string]> = {
  call: ['M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2', '#ff6a5e', '#d92a1c'],
  taxi: ['M4 16v-3l2-5h12l2 5v3zM4 13h16M9 8V5h6v3M7 16v2M17 16v2', '#ffd84a', '#e39a00'],
  car: ['M3 15v-3l3-1 2.5-4h6L18 11l3 1v3h-3M9 15h6M3 15h1M7 13.5a2 2 0 1 0 0 4 2 2 0 0 0 0-4M17 13.5a2 2 0 1 0 0 4 2 2 0 0 0 0-4', '#7f8fa6', '#46546a'],
  bank: ['M3 9l9-5 9 5zM5 9v8M10 9v8M14 9v8M19 9v8M3 20h18', '#2fc79a', '#0c7a5b'],
  sms: ['M4 5h16v11H10l-5 4v-4H4z', '#5fe07a', '#22a843'],
  nav: ['M12 21s7-6.5 7-12a7 7 0 0 0-14 0c0 5.5 7 12 7 12M12 6.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5', '#4fb0ff', '#1567d8'],
  cam: ['M4 8h4l2-3h4l2 3h4v11H4zM12 10a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7', '#a3abb6', '#5a626d'],
  goal: ['M8 4h8v6a4 4 0 0 1-8 0zM8 6H4a4 4 0 0 0 4 4M16 6h4a4 4 0 0 1-4 4M12 14v4M8 20h8', '#ffb14a', '#e8641b'],
  more: ['M5 5h5v5H5zM14 5h5v5h-5zM5 14h5v5H5zM14 14h5v5h-5z', '#9b7bff', '#5b3bd1'],
  sun: ['M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M5 19l1.5-1.5M17.5 6.5L19 5', '#5cc3ff', '#1b86e0'],
  music: ['M9 18V6l10-2v12M9 18a2.5 2.5 0 1 1-2.5-2.5A2.5 2.5 0 0 1 9 18M19 16a2.5 2.5 0 1 1-2.5-2.5A2.5 2.5 0 0 1 19 16', '#ff5d8f', '#c9184a'],
  fish: ['M3 12c4-6 10-6 14 0-4 6-10 6-14 0M17 12l4-4v8zM7 11v.1', '#3fd0d8', '#0d8390'],
  stats: ['M5 20V11M12 20V4M19 20v-6', '#8fa0ff', '#4453d6'],
  gear: ['M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6M12 3v3M12 18v3M3 12h3M18 12h3M6 6l2 2M16 16l2 2M6 18l2-2M16 8l2-2', '#8c96a3', '#4c545f'],
  funk: ['M8 8h8v13H8zM10 8V3M10.5 11.5h3M10.5 14h3M10.5 16.5h.1M13.4 16.5h.1', '#7f9bd8', '#35508f'],
  home: ['M4 11l8-7 8 7v9H4z', '#8c96a3', '#4c545f'],
};
const icon = (k: AppIcon) => `<span class="ph-ico" style="background:linear-gradient(${ICONS[k][1]},${ICONS[k][2]})"><svg viewBox="0 0 24 24"><path d="${ICONS[k][0]}"/></svg></span>`;

export const WALLPAPERS: [name: string, css: string][] = [
  ['Abendrot', 'linear-gradient(165deg,#2b1a4f,#a03668 48%,#ff9a56)'], ['Ozean', 'linear-gradient(165deg,#06243f,#0f6a94 55%,#63d1c8)'],
  ['Wald', 'linear-gradient(165deg,#0d231b,#2c6a45 55%,#b3cf6a)'], ['Nacht', 'radial-gradient(120% 70% at 70% 0,#33406e,#0b0e1a 70%)'],
];

/** Wetterbild: Sonne oder Mond, davor Wolke und Niederschlag. */
function skyIcon(w: WeatherState) {
  const day = w.day > 0.27 && w.day < 0.78, wet = w.rain > 0.15, cloud = wet || w.fog > 0.4 || w.dust > 0.4, drops = w.rain > 0.6 ? 4 : 2;
  const orb = day ? '<circle cx="24" cy="22" r="11" fill="#ffd34d"/>' : '<path d="M28 10a13 13 0 1 0 9 19 11 11 0 0 1-9-19" fill="#e9edff"/>';
  return `<svg viewBox="0 0 64 64">${orb}${cloud ? `<path d="M18 46a10 10 0 0 1 1-20 13 13 0 0 1 25-1 10.5 10.5 0 0 1 2 21z" fill="${w.dust > 0.4 ? '#d9b27a' : '#e4ebf2'}"/>` : ''}${wet ? Array.from({ length: drops }, (_, i) => `<path d="M${22 + i * 7} 50l-3 8" stroke="#9fd4ff" stroke-width="3" stroke-linecap="round"/>`).join('') : ''}</svg>`;
}
const skyBack = (w: WeatherState) => (w.dust > 0.4 ? '#7a5a2c,#c49a5a' : w.rain > 0.15 || w.fog > 0.4 ? '#3c4a5a,#71869b' : w.day > 0.27 && w.day < 0.78 ? '#1d72c9,#6fbdf5' : '#111a38,#36467a');

function heroHtml(h: PhoneHero): string {
  switch (h.kind) {
    case 'bank': return `<div class="ph-card"><p>Kontostand</p><strong>${esc(h.bank)}</strong><p>Bargeld ${esc(h.cash)}</p></div>${h.log.map((e) => `<div class="ph-log${e.amount > 0 ? ' in' : ''}"><span>${esc(e.text)}</span><span>${e.amount > 0 ? '+' : '−'}${esc(Math.abs(e.amount).toLocaleString('de-DE'))} €</span></div>`).join('')}`;
    case 'weather': return `<div class="ph-sky" style="background:linear-gradient(${skyBack(h.state)})"><div><strong>${esc(String(h.temp))}°</strong><p>${esc(weatherText(h.state))}</p><p>${esc(h.next)}</p></div>${skyIcon(h.state)}</div>`;
    case 'chat': return `<div class="ph-chat">${h.msgs.map((m) => `<div${m.mine ? ' class="me"' : ''}>${esc(m.text)}<small>${esc(m.at)}</small></div>`).join('') || '<div>Noch keine Nachrichten.</div>'}</div>`;
    case 'route': return `<div class="ph-card" style="background:linear-gradient(130deg,#123a74,#1f74d1)"><p>Route zu</p><strong style="font-size:19px">${esc(h.label)}</strong><p>${esc(h.dist)} · ${esc(h.time)}</p></div>`;
    case 'music': return `<div class="ph-card ph-disc${h.on ? ' on' : ''}" style="background:linear-gradient(130deg,#4a1230,#a3265a)"><span></span><div><p>${h.on ? 'Läuft gerade' : 'Pause'}</p><strong style="font-size:17px">${esc(h.name)}</strong></div></div>`;
    case 'camera': return `<div class="ph-find"></div>${h.shots.length ? `<div class="ph-shots">${h.shots.map((s) => `<img alt="" src="${esc(s)}">`).join('')}</div>` : ''}`;
    case 'text': return `<div class="ph-text">${esc(h.text)}</div>`;
    case 'home': return '';
  }
}
const barColor = (k: number) => (k > 0.6 ? '#3ecf74' : k > 0.3 ? '#f0b43a' : '#f0563a');

export interface PhoneLook { clock: () => string; /** Akku 0..1 */ battery: () => number; wallpaper: () => string; /** Laufender Anruf („Leitstelle · 0:03“) */ call: () => string }

/** Handy-Anzeige unten rechts; zeichnet den Zustand des `PhoneMenu`. Eingabe über Ziffern, Klick, Esc/Rücktaste, P. */
export function createPhoneView(menu: PhoneMenu, look: PhoneLook) {
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.appendChild(style);
  const el = document.createElement('div'), note = document.createElement('div'), finder = document.createElement('canvas');
  el.id = 'phone'; note.id = 'ph-note';
  el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Handy');
  const fill = (from: string, text: string) => { note.innerHTML = `<span class="ph-ico"><svg viewBox="0 0 24 24"><path d="${ICONS.sms[0]}"/></svg></span><div><b>${esc(from)}</b><p>${esc(text)}</p></div>`; };
  document.body.append(el, note);
  note.setAttribute('role', 'status');
  let shown = '', page = '', noteT = 0, camera = false;

  function render() {
    const v = menu.view();
    camera = v?.hero?.kind === 'camera';
    if (!v) { el.style.display = 'none'; document.body.classList.remove('phone-open'); shown = page = ''; return; }
    const pct = Math.round(look.battery() * 100), call = look.call(), clock = look.clock();
    const bar = `<div class="ph-bar"><span>${esc(clock)}</span><i></i><span>5G<svg viewBox="0 0 18 11"><path d="M1 8h2v3H1zM6 6h2v5H6zM11 3h2v8h-2zM16 0h2v11h-2z" fill="#fff"/></svg><svg viewBox="0 0 26 11"><rect x=".5" y=".5" width="22" height="10" rx="3" fill="none" stroke="#fff"/><rect x="2" y="2" width="${(pct / 100) * 19}" height="7" rx="1.5" fill="${pct > 20 ? '#fff' : '#ff5a46'}"/><path d="M24 3.5v4" stroke="#fff" stroke-width="2"/></svg></span></div>${call ? `<div class="ph-call">${esc(call)}</div>` : ''}`;
    const h = v.hero?.kind === 'home' ? v.hero : null;
    const body = v.home
      ? `${h ? `<div class="ph-widget"><div class="ph-clock">${esc(clock)}<span>${esc(String(h.temp))}° · ${esc(h.money)}</span></div><p>${esc(h.weather)}</p><p>${esc(h.line)}</p></div>` : ''}<div class="ph-apps">${v.items.map((it, i) => `<div class="ph-app" data-n="${i + 1}">${icon(it.icon ?? 'more')}${it.badge ? `<span class="ph-badge">${it.badge}</span>` : ''}<b>${i + 1}</b>${esc(it.label)}</div>`).join('')}</div>`
      : `<div class="ph-head"><button data-act="back" aria-label="Zurück">‹</button>${v.icon ? icon(v.icon) : ''}<div class="ph-title">${esc(v.title)}</div></div><div class="ph-body${v.title === page ? '' : ' new'}">${v.hero ? heroHtml(v.hero) : ''}<div class="ph-list">` +
        v.items.map((it, i) => (!it.label ? '' : (it.group && it.group !== v.items[i - 1]?.group ? `<div class="ph-group">${esc(it.group)}</div>` : '') +
          `<div class="ph-row" data-n="${i + 1}"><b>${i + 1}</b><span>${esc(it.label)}</span>${it.badge ? `<span class="ph-badge">${it.badge}</span>` : ''}${it.hint ? `<small>${esc(it.hint)}</small>` : ''}${it.bar !== undefined ? `<em><u style="width:${Math.round(it.bar * 100)}%;background:${barColor(it.bar)}"></u></em>` : ''}</div>`)).join('') + '</div></div>';
    const html = `<div class="ph-screen${v.home ? ' home' : ''}" style="--wall:${look.wallpaper()}">${bar}${body}<div class="ph-msg">${esc(v.msg)}</div><div class="ph-hint">${v.canGoBack ? 'Rücktaste: zurück · ' : ''}Ziffern: wählen · P: schließen</div><div class="ph-line" data-act="home"></div></div>`;
    el.style.display = 'block'; document.body.classList.add('phone-open'); // Tempo- und Radioanzeige liegen darunter: solange ausgeblendet
    if (html === shown) return; // nichts neu: Bildlauf und Animationen behalten
    const top = v.title === page ? el.querySelector('.ph-body')?.scrollTop ?? 0 : 0;
    shown = html; page = v.title; el.innerHTML = html;
    const b = el.querySelector('.ph-body'); if (b) b.scrollTop = top;
    if (camera) el.querySelector('.ph-find')?.append(finder);
  }
  el.addEventListener('mousedown', (e) => {
    e.stopPropagation();
    const at = (e.target as HTMLElement).closest('[data-n],[data-act]') as HTMLElement | null;
    if (!at) return;
    if (at.dataset.n) menu.choose(Number(at.dataset.n)); else if (at.dataset.act === 'back') menu.back(); else menu.home();
    render();
  });
  return {
    render,
    /** Zeichenfläche für das Sucherbild, solange die Kamera offen ist. */
    get finder() { return camera ? finder : null; },
    /** Einblendung einmal fast unsichtbar über das laufende Spiel legen (hinter Startbild oder Menü hilft es nicht): Die erste Nachricht hielt die Fahrt sonst zweimal 60 ms an. */
    warm() { fill('Handy', 'Nachricht'); note.className = 'warm'; note.setAttribute('aria-hidden', 'true'); setTimeout(() => { note.classList.remove('warm'); note.removeAttribute('aria-hidden'); }, 600); },
    /** Einblendung einer neuen Nachricht, wenn das Handy zu ist. */
    notify(m: PhoneMessage, inCar: boolean) {
      fill(m.from, m.text);
      note.className = inCar ? 'on car' : 'on'; noteT = 6;
    },
    tick(dt: number) { if (noteT > 0 && (noteT -= dt) <= 0) note.classList.remove('on'); },
  };
}
