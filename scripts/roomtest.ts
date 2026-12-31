/** Replays past drafts: one seat follows the draft room, or plain draft position, against eleven others drafting by position.
 * Then plays every week with the real scores. Run: npx vite-node scripts/roomtest.ts -- 2020 2026 */
import raw from '../src/data/drafts.json';
import { curve, type DraftFile } from '../src/draft';
import { advise, botPick, needs, slotAt, type Cand } from '../src/room';

const d = raw as unknown as DraftFile, args = process.argv.slice(2).map(Number).filter(Boolean), [from, to] = [args[0] ?? 2014, args[1] ?? 2019], SEEDS = args[2] ?? 6, T = 12, R = 12;
const need = needs(['QB', 'RB', 'RB', 'WR', 'WR', 'TE', 'FLEX'], 5);
let s0 = 1; const rnd = () => { s0 = (s0 * 1664525 + 1013904223) >>> 0; return (s0 + .5) / 4294967296; }, gauss = () => Math.sqrt(-2 * Math.log(rnd())) * Math.cos(6.283185 * rnd());
const all: number[] = [];
for (let y = from; y <= to; y++) {
  const ps = d.picks.filter(p => p.y === y && p.f.r), cand: Cand[] = ps.map((p, i) => ({ id: String(i), name: p.n, pos: p.p, team: p.t, adp: p.f.r![0] })), W = Math.max(...ps.map(p => p.w.length)), diff: number[] = [], win = [0, 0];
  const draft = (seat: number, noise: number[][], smart: boolean) => {
    const left = new Set(cand), teams: Cand[][] = Array.from({ length: T }, () => []);
    for (let no = 1; no <= T * R; no++) {
      const s = slotAt(no, { teams: T }) - 1, picks = R - teams[s].length; let c: Cand | undefined;
      if (s === seat && smart) { let nx = no + 1; while (nx < T * R && slotAt(nx, { teams: T }) - 1 !== seat) nx++; c = advise([...left], teams[s], need, no, nx, picks, x => curve(d, y, 'r', x))[0]?.p; }
      c ??= botPick([...left], teams[s], need, picks, x => s === seat ? x.adp : noise[s][+x.id]);
      if (c) { left.delete(c); teams[s].push(c); }
    }
    return teams;
  };
  // Lineups use only what was known before each week: draft spot, then scores so far.
  const score = (t: Cand[], w: number) => {
    const on = t.map(c => { const p = ps[+c.id], seen = p.w.slice(0, w).filter((x): x is number => x != null), prior = Math.max(p.b * .8, 21 - 4.2 * Math.log(c.adp) * .8); return { pos: c.pos, pts: p.w[w], guess: (4 * prior + seen.reduce((a, b) => a + b, 0)) / (4 + seen.length) }; }).filter(x => x.pts != null) as { pos: string; pts: number; guess: number }[];
    for (const pos of ['QB', 'RB', 'WR', 'TE']) { const b = ps.find(p => p.p === pos)!.b; on.push({ pos, pts: b, guess: b }, { pos, pts: b, guess: b }); }
    on.sort((a, b) => b.guess - a.guess); let sum = 0;
    for (const [pos, k] of [['QB', 1], ['RB', 2], ['WR', 2], ['TE', 1]] as const) for (let i = 0; i < k; i++) sum += on.splice(on.findIndex(x => x.pos === pos), 1)[0].pts;
    return sum + on.find(x => x.pos !== 'QB')!.pts;
  };
  for (let sd = 0; sd < SEEDS; sd++) { const noise = Array.from({ length: T }, () => cand.map(c => c.adp + gauss() * Math.max(2, c.adp * .16)));
    for (let seat = 0; seat < T; seat++) { const r = [false, true].map(sm => { const t = draft(seat, noise, sm); let b = 0; for (let w = 0; w < W; w++) { const pts = t.map(x => score(x, w)); b += pts.filter((x, i) => i !== seat && pts[seat] > x).length / (T - 1); } return b / W; }); win[0] += r[0]; win[1] += r[1]; diff.push(r[1] - r[0]); } }
  const n = SEEDS * T; all.push((win[1] - win[0]) / n); console.log(y, 'ADP', (100 * win[0] / n).toFixed(1), 'draft room', (100 * win[1] / n).toFixed(1));
}
console.log('average gain', (100 * all.reduce((a, b) => a + b, 0) / all.length).toFixed(1), 'better in', all.filter(x => x > 0).length, 'of', all.length);
