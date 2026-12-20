import { esc } from './html';
import { Loadout, WEAPONS, WEAPON_IDS, type WeaponId } from '../combat/weapons';
import { weaponIcon } from './weaponIcons';

/**
 * Waffenmenü (Tab): alle Waffen mit Munition, Auswahl per Klick oder Ziffer; Tasten 1 bis 0 und Mausrad wechseln die Waffe.
 * `canUse` sagt, ob gerade gespielt wird (nicht im Menü, Laden, Dialog oder Innenraum).
 */
export function createWeaponMenu(loadout: Loadout, el: HTMLElement, canUse: () => boolean, isPlaying: () => boolean) {
  let open = false, shown = '';
  const signature = () => loadout.current + WEAPON_IDS.map((id) => `${loadout.owned.has(id)}${loadout.ammo[id].mag}/${loadout.ammo[id].reserve}`).join();
  function render() {
    shown = signature();
    el.innerHTML = '<div class="sh-title" role="presentation">Waffen</div>' + WEAPON_IDS.map((id, i) => {
      const has = loadout.owned.has(id), sp = WEAPONS[id], cur = loadout.current === id;
      const ammo = id === 'grenade' ? `x${loadout.ammo.grenade.reserve}` : `${loadout.ammo[id].mag} / ${loadout.ammo[id].reserve}`;
      return `<div class="wm-row${cur ? ' cur' : ''}${has ? '' : ' off'}" data-w="${id}" role="option" aria-selected="${cur ? 'true' : 'false'}" aria-disabled="${has ? 'false' : 'true'}"><i class="wm-name"><b>${esc(String((i + 1) % 10))}</b> ${weaponIcon(id)} ${esc(sp.name)}</i><span>${has ? ammo : 'nicht im Besitz'}</span></div>`;
    }).join('') + '<div class="wm-hint" role="presentation">Tab: schließen</div>';
  }
  function set(on: boolean) { open = on; el.style.display = on ? 'block' : 'none'; if (on) render(); }
  addEventListener('keydown', (e) => {
    if (canUse()) { const m = /^Digit([0-9])$/.exec(e.code); if (m) loadout.select(WEAPON_IDS[(Number(m[1]) + 9) % 10]); } // 1 bis 9, danach 0 als zehnte Waffe
  });
  el.addEventListener('mousedown', (e) => {
    e.stopPropagation();
    const row = (e.target as HTMLElement).closest('[data-w]') as HTMLElement | null;
    if (row) { loadout.select(row.dataset.w as WeaponId); render(); }
  });
  addEventListener('keydown', (e) => {
    if (e.code === 'Tab') { e.preventDefault(); if (e.repeat) return; set(!open && canUse()); return; }
    if (open && /^Digit[0-9]$/.test(e.code)) setTimeout(render, 0);
    if (open && (!isPlaying() || e.code === 'Escape' || e.code === 'KeyG')) set(false); // Ziehen/Schießen schließt das Menü
  });
  addEventListener('mousedown', () => { if (open) set(false); }); // Klick außerhalb (das Menü selbst stoppt sein Ereignis)
  addEventListener('wheel', (e) => { if (canUse() && e.deltaY !== 0) loadout.cycle(e.deltaY > 0 ? 1 : -1); });
  /** Je Bild: neu zeichnen, wenn sich Munition oder Auswahl geändert haben (Schießen, Nachladen, Aufheben). */
  function update() { if (open && signature() !== shown) render(); }
  return { render, set, update, get open() { return open; } };
}
