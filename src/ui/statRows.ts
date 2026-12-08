import { formatDistance, formatDuration, type ProgressData } from '../gameplay/progress';
import { PHOTO_KINDS, photoCount } from '../gameplay/photo';
import { levelInfo } from '../gameplay/level';
import { stuntCount } from '../gameplay/stunts';
import { ramps } from '../world/ramps';
import { COLLECTIBLE_COUNT, foundCount } from '../world/collectibles';
import { money as fmtMoney } from './html';

/** Zeilen der Statistikseite im Menü (Beschriftung, Wert). */
export function statRows(progress: ProgressData, money: number, earned: number, jobsDone: number, biz?: { earned: number; defended: number; owned: number }): [string, string][] {
  return [
    ...(biz && (biz.owned || biz.earned) ? [['Unternehmen (Umsatz / abgewehrte Überfälle)', `${biz.owned} · ${fmtMoney(biz.earned)} / ${biz.defended}`] as [string, string]] : []),
    ['Spielzeit', formatDuration(progress.playSeconds)],
    ['Getötete Passanten', String(progress.kills)],
    ['Besiegte Polizisten', String(progress.copKills)],
    ['Überfälle (Passanten / Läden)', `${progress.muggings} / ${progress.holdups}`],
    ['Verkaufte Autos', String(progress.carsSold)],
    ['Level', `${levelInfo(progress.xp).level} (${progress.xp} XP)`],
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
    ['Einsätze im Dienstwagen', String(progress.dutyJobs)],
    ['Päckchen gefunden', `${foundCount(progress.pkgA, progress.pkgB)} / ${COLLECTIBLE_COUNT}`],
  ];
}
