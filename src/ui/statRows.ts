import { formatDistance, formatDuration, type ProgressData } from '../gameplay/progress';
import { PHOTO_KINDS, photoCount } from '../gameplay/photo';
import { FISH, fishCount } from '../gameplay/fishing';
import { levelInfo } from '../gameplay/level';
import { stuntCount } from '../gameplay/stunts';
import { ramps } from '../world/ramps';
import { BONN_COLLECTIBLES, COLLECTIBLE_COUNT, foundCount } from '../world/collectibles';
import { money as fmtMoney } from './html';
import { FITNESS_MAX } from '../gameplay/wellness';
import { completionPercent, type CompletionPart } from '../gameplay/completion';

/** Zeilen der Statistikseite im Menü (Beschriftung, Wert). */
export function statRows(progress: ProgressData, money: number, earned: number, jobsDone: number, biz?: { earned: number; defended: number; owned: number }, completion?: readonly CompletionPart[]): [string, string][] {
  const part = (k: string): [string, string][] => { const p = completion?.find((x) => x.key === k); return p && p.total > 0 ? [[p.label, `${p.done} / ${p.total}`]] : []; };
  return [
    ...(completion ? [['Fortschritt gesamt', `${completionPercent(completion)} %`] as [string, string]] : []),
    ...part('story'),
    ...part('property'),
    ...part('business'),
    ...(biz && (biz.owned || biz.earned) ? [['Unternehmen (Umsatz / abgewehrte Überfälle)', `${biz.owned} · ${fmtMoney(biz.earned)} / ${biz.defended}`] as [string, string]] : []),
    ['Spielzeit', formatDuration(progress.playSeconds)],
    ['Getötete Passanten', String(progress.kills)],
    ['Besiegte Polizisten', String(progress.copKills)],
    ['Überfälle (Passanten / Läden)', `${progress.muggings} / ${progress.holdups}`],
    ['Einbrüche', String(progress.burglaries)],
    ['Verkaufte Autos', String(progress.carsSold)],
    ['Level', `${levelInfo(progress.xp).level} (${progress.xp} XP)`],
    ['Krafttraining', `${progress.fitness} / ${FITNESS_MAX}`],
    ...(progress.blessed ? [['Segen', 'aktiv (nächster Verlust halbiert)'] as [string, string]] : []),
    ['Gestorben', String(progress.deaths)],
    ['Festgenommen', String(progress.busted)],
    ['Geld eingenommen', fmtMoney(earned)],
    ['Aktuelles Geld', fmtMoney(money)],
    ['Schüsse abgegeben', String(progress.shots)],
    ['Strecke', formatDistance(progress.distance)],
    ['Aufträge erledigt', String(jobsDone)],
    ['Beute eingesammelt', String(progress.pickups)],
    ['Stunt-Sprünge', `${stuntCount(progress.stuntMask)} / ${ramps().length}`],
    ['Weitester Sprung', `${progress.bestJump} m`],
    ['Beste Fahrkunst-Kombo', fmtMoney(progress.bestSkill)],
    ['Straßenrennen gewonnen', String(progress.racesWon)],
    ['Schießstand-Rekord', `${progress.rangeBest} Treffer`],
    ['Tierfotos', `${photoCount(progress.photoMask)} / ${PHOTO_KINDS.length}`],
    ['Fischarten gefangen', `${fishCount(progress.fishMask)} / ${FISH.length}`],
    ['Einsätze im Dienstwagen', String(progress.dutyJobs)],
    ['Päckchen gefunden', `${foundCount(progress.pkgA, progress.pkgB)} / ${COLLECTIBLE_COUNT}`],
    ...(progress.pkgC > 0 ? [['Päckchen in Bonn', `${foundCount(progress.pkgC, 0)} / ${BONN_COLLECTIBLES}`] as [string, string]] : []),
  ];
}
