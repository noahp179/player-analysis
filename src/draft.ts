/** Regrades draft picks the same way as draft/ does, for any pick number. */
export type Format = 'r' | 'k' | 'd';
/** [average draft position, draft-day grade, result grade, points expected, points returned] */
export type Grades = [number, string, string | null, number, number | null];
export interface Pick { y: number; n: string; p: string; t: string; w: (number | null)[]; b: number; f: Partial<Record<Format, Grades>>; age?: number; v: (number | null)[] }
export interface DraftFile { picks: Pick[]; spots: number[]; curves: Record<string, Record<Format, number[]>> }
export interface Graded { spot: number; day: string; result: string | null; exp: number; got: number | null; usual: number }

const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
const cut = (q: number, c: number[]) => 'ABCDF'[c.filter(z => q < z).length];
/** Points above a free pickup that a pick at this spot normally returns. */
export function curve(d: DraftFile, y: number, f: Format, spot: number): number {
  const x = d.spots, c = d.curves[y][f], l = Math.log(clamp(spot, 1, 200));
  let i = 1; while (i < x.length - 1 && Math.log(x[i]) < l) i++;
  const a = Math.log(x[i - 1]), b = Math.log(x[i]);
  return c[i - 1] + (c[i] - c[i - 1]) * clamp((l - a) / (b - a), 0, 1);
}

/** The grade for a pick, at its average draft position or wherever it was really taken. */
export function grade(d: DraftFile, r: Pick, f: Format, at?: number): Graded | undefined {
  const v = r.f[f]; if (!v) return;
  const spot = at ?? v[0], usual = curve(d, r.y, f, spot);
  if (at == null) return { spot, day: v[1], result: v[2], exp: v[3], got: v[4], usual };
  const edge = v[3] - usual, all = d.picks.filter(o => o.y === r.y && o.f[f]).map(o => o.f[f]![3] - curve(d, r.y, f, o.f[f]![0]));
  let result: string | null = null;
  if (v[4] != null) {
    const far = (o: Pick) => Math.abs(Math.log(at) - Math.log(o.f[f]![0])), got = v[4];
    const near = d.picks.filter(o => o.f[f] && o.f[f]![4] != null).sort((a, b) => far(a) - far(b)).slice(0, 80).map(o => o.f[f]![4]!);
    result = cut((near.filter(x => x < got).length + near.filter(x => x <= got).length) / 160, [.8, .6, .4, .2]);
  }
  return { spot, day: cut(all.filter(x => x <= edge).length / all.length, [.85, .6, .3, .1]), result, exp: v[3], got: v[4], usual };
}
/** Names differ between sources: 'Luther Burden III' and 'Luther Burden', 'D.J. Moore' and 'DJ Moore'. */
export const plain = (n: string) => n.toLowerCase().replace(/[^a-z ]/g, '').replace(/ (jr|sr|ii|iii|iv|v)$/, '').replace(/ /g, '');
export const NAME: Record<Format, string> = { r: 'One season', k: 'Keeper', d: 'Dynasty' };
/** How the method did against other ways to draft, in seasons it had not seen. Share of weekly matchups won. */
export const TEST: Record<Format, string> = {
  r: 'In one-season leagues these grades did no better than the usual rankings: teams drafted this way won 49.3% of weekly matchups from 2020 to 2026, against 51.0% for average draft position and 51.4% for expert rankings.',
  k: 'In keeper leagues these grades sorted players about as well as average draft position, not better.',
  d: 'In dynasty leagues held three years, teams drafted this way won 61.9% of weekly matchups, against 59.3% for expert rankings and 51.2% for average draft position. That covers five drafts, so the lead over the experts could be luck.',
};
