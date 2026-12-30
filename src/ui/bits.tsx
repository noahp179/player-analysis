import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Player, World } from '../types';
import { isOut, ord } from '../engine';
import type { Answer } from '../ai';

export const n1 = (x: number) => x.toFixed(1);
export const plus = (x: number) => (x >= 0 ? '+' : '−') + Math.abs(x).toFixed(1);
export const pct = (x: number) => { const v = Math.round(x * 100); return v >= 100 ? '99%' : v <= 0 ? '1%' : `${v}%`; };
export const day = (d?: string) => d ? new Date(d + 'T12:00').toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }) : '';
export const short = (name: string, pos?: string) => { const p = name.split(' '); return pos === 'DEF' ? p.at(-1)! : p.length > 1 && name.length > 13 ? `${p[0][0]}. ${p.slice(1).join(' ')}` : name; };
/** '4th most', or plain 'most' for first. */
export const nth = (n: number) => n === 1 ? 'Most' : `${ord(n)} most`;

const CDN = 'https://sleepercdn.com';
export function Face({ p, w, size = 40 }: { p: Player; w: World; size?: number }) {
  const [bad, setBad] = useState(false);
  const src = p.pos === 'DEF' ? `${CDN}/images/team_logos/${w.sport}/${p.id.toLowerCase()}.png` : `${CDN}/content/${w.sport}/players/thumb/${p.id}.jpg`;
  const init = p.name.split(' ').map(x => x[0]).slice(0, 2).join('');
  return <span className="face" style={{ width: size, height: size, fontSize: size * .36 }} aria-hidden>
    {bad || __ARTIFACT__ ? init : <img src={src} alt="" loading="lazy" onError={() => setBad(true)} />}
  </span>;
}
export function Tag({ p }: { p: Player }) {
  if (isOut(p)) return <span className="tag out">{p.injury}</span>;
  if (p.injury) return <span className="tag maybe">{p.injury}</span>;
  if (!p.games && p.status !== 'done') return <span className="tag out">No game</span>;
  if (p.status === 'live') return <span className="tag live">Playing</span>;
  if (p.status === 'done') return <span className="tag">Final</span>;
  return null;
}
export const where = (p: Player) => p.games ? `${p.team} ${p.games > 1 ? `, ${p.games} games` : `${p.home ? 'vs' : 'at'} ${p.opp}`}`.replace(' ,', ',') : p.team || 'Free agent';

/** Claude's text as elements: bold and bullets only, never HTML. */
export function Prose({ text }: { text: string }) {
  const bold = (s: string): ReactNode[] => s.split(/(\*\*[^*]+\*\*)/).map((x, i) => x.startsWith('**') && x.endsWith('**') && x.length > 4 ? <b key={i}>{x.slice(2, -2)}</b> : x);
  const out: ReactNode[] = []; let list: string[] = [];
  const flush = () => { if (list.length) out.push(<ul key={out.length}>{list.map((l, i) => <li key={i}>{bold(l)}</li>)}</ul>); list = []; };
  for (const l of text.split('\n')) {
    if (/^\s*[-•] /.test(l)) list.push(l.replace(/^\s*[-•] /, '')); else { flush(); if (l.trim()) out.push(<p key={out.length}>{bold(l.replace(/^#+ /, ''))}</p>); }
  }
  flush();
  return <div className="prose">{out}</div>;
}
export const Sources = ({ a }: { a?: Answer }) => a?.sources.length ? <p className="sources">Sources: {a.sources.map((s, i) => <a key={i} href={s.url} target="_blank" rel="noreferrer">{s.title || new URL(s.url).hostname}</a>)}</p> : null;

export function useWidth<T extends Element>(): [React.RefObject<T | null>, number] {
  const ref = useRef<T>(null), [wd, set] = useState(0);
  useEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver(e => set(e[0].contentRect.width));
    ro.observe(ref.current); return () => ro.disconnect();
  }, []);
  return [ref, wd];
}
