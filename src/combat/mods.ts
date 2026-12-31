/** Aufsätze für Waffen (Schalldämpfer, Visier, größeres Magazin): Regeln und Wirkung, ohne Three.js. */
import { WEAPONS, type Loadout, type WeaponId, type WeaponSpec } from './weapons';

export type ModId = 'silencer' | 'scope' | 'mag';
export const MOD_IDS: ModId[] = ['silencer', 'scope', 'mag'];
export const MOD_NAMES: Record<ModId, string> = { silencer: 'Schalldämpfer', scope: 'Visier', mag: 'Großes Magazin' };

/** Welche Aufsätze auf welche Waffe passen (Gewehre mit Fernrohr brauchen kein Visier, ein Revolver hat kein Magazin). */
export const MOD_FIT: Record<WeaponId, readonly ModId[]> = {
  pistol: ['silencer', 'mag'], revolver: ['scope'], smg: ['silencer', 'scope', 'mag'], shotgun: ['mag'], rifle: ['silencer', 'scope', 'mag'],
  sniper: ['silencer', 'mag'], autoshot: ['scope', 'mag'], dmr: ['silencer', 'mag'], lmg: ['scope', 'mag'], grenade: [], rpg: [],
};
/** Zoom des Visiers (Grad Blickwinkel). */
export const SCOPE_ZOOM = 12;
/** So weit (m) schreckt ein gedämpfter Schuss Passanten auf bzw. hören ihn Beamte (ungedämpft 40 m und die ganze Stadt). */
export const QUIET_ALARM = 9, QUIET_PED = 12, QUIET_COP = 22;

export const magWith = (id: WeaponId, big: boolean) => (big ? Math.ceil(WEAPONS[id].mag * 1.5) : WEAPONS[id].mag);
/** Schießt die Waffe gedämpft? */
export const quiet = (lo: Loadout, id: WeaponId = lo.current) => lo.hasMod(id, 'silencer');
/** Werte der Waffe mit Aufsätzen: gedämpft etwas weniger Schaden und ein eigener Ton, mit Visier weniger Streuung. */
export function modSpec(lo: Loadout, id: WeaponId, s: WeaponSpec): WeaponSpec {
  const q = lo.hasMod(id, 'silencer'), z = lo.hasMod(id, 'scope');
  return q || z ? { ...s, damage: q ? s.damage * 0.9 : s.damage, spread: z ? s.spread * 0.7 : s.spread, sound: q ? 'silenced' : s.sound } : s;
}

/** Einträge im Waffenladen für die gewählte Waffe: Beschriftung und warum sie nicht zu kaufen sind. */
export function modRow(lo: Loadout, mod: ModId): { label: string; note?: string } {
  const id = lo.current, label = `${MOD_NAMES[mod]} für: ${WEAPONS[id].name}`;
  if (!MOD_FIT[id].includes(mod)) return { label, note: 'passt nicht' };
  return lo.hasMod(id, mod) ? { label, note: 'montiert' } : { label };
}
