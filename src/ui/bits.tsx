import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Player, World } from '../types';
import { expected, isOut, mean, ord } from '../engine';
import { teamColor } from '../teams';
import type { Answer } from '../ai';

export const n1 = (x: number) => x.toFixed(1);
export const plus = (x: number) => (x >= 0 ? '+' : '−') + Math.abs(x).toFixed(1);
export const pct = (x: number) => { const v = Math.round(x * 100); return v >= 100 ? '99%' : v <= 0 ? '1%' : `${v}%`; };
export const day = (d?: string, long?: boolean) => d ? new Date(d + 'T12:00').toLocaleDateString(undefined, long ? { weekday: 'long', month: 'short', day: 'numeric' } : { weekday: 'short' }) : '';
export const last = (p: Player) => p.pos === 'DEF' ? p.name.split(' ').at(-1)! : p.name.split(' ').slice(1).join(' ') || p.name;
export const short = (p: Player) => p.pos === 'DEF' || !p.name.includes(' ') ? last(p) : `${p.name[0]}. ${last(p)}`;
/** 'the Buffalo Bills', but plain 'Tee Higgins'. */
export const full = (p: Player) => p.pos === 'DEF' ? `the ${p.name}` : p.name;
export const nth = (n: number) => n === 1 ? 'most' : `${ord(n)} most`;
export const pts = (p: Player) => isOut(p) ? 'Out' : !p.games && p.status !== 'done' ? 'Bye' : n1(expected(p));
export const seasonAvg = (p: Player) => mean(p.hist.map(h => h.pts));
export const form = (p: Player) => mean(p.hist.slice(-3).map(h => h.pts));

const PATHS: Record<string, ReactNode> = {
  home: <path d="M4 11.2 12 4.5l8 6.7V19a1.5 1.5 0 0 1-1.5 1.5H15v-6H9v6H5.5A1.5 1.5 0 0 1 4 19z" />,
  team: <path d="M8.5 4 3.5 6.5 5 11l2-.6V20h10v-9.6l2 .6 1.5-4.5L15.5 4c-.7 1.5-1.900 2.200-3.5 2.200S9.200 5.5 8.5 4z" />,
  pickups: <path d="M10 11.5a3.7 3.7 0 1 0 0-7.4 3.7 3.7 0 0 0 0 7.4zM3.5 20c.3-3.800 2.900-5.800 6.5-5.800 1.5 0 2.800.3 3.900 1M18 13.5v7M14.5 17h7" />,
  players: <path d="M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM15.300 15.300 20.5 20.5" />,
  ask: <path d="M5.5 4.5h13A1.5 1.5 0 0 1 20 6v9.5a1.5 1.5 0 0 1-1.5 1.5H12l-4.5 3.5V17h-2A1.5 1.5 0 0 1 4 15.5V6a1.5 1.5 0 0 1 1.5-1.5zM8.5 9h7M8.5 12.5h4.5" />,
  swap: <path d="M7.5 4v15M4 7.5 7.5 4 11 7.5M16.5 20V5M13 16.5l3.5 3.5 3.5-3.5" />,
  right: <path d="m9 5 7 7-7 7" />, left: <path d="m15 5-7 7 7 7" />, down: <path d="m5 9 7 7 7-7" />,
  x: <path d="M6 6l12 12M18 6 6 18" />, check: <path d="m5 12.5 4.5 4.5L19 7.5" />, send: <path d="M12 19V5M5.5 11.5 12 5l6.5 6.5" />,
  into: <path d="M4 12h15M13 6l6 6-6 6" />,
};
export const Icon = ({ n, size = 24 }: { n: string; size?: number }) => <svg className="icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{PATHS[n]}</svg>;

/** Photos bundled with the self-contained page, which cannot load images from Sleeper. */
export const photos = new Map<string, string>();
const CDN = 'https://sleepercdn.com', broken = new Set<string>();
const photo = (p: Player, w: World) => __ARTIFACT__ ? photos.get(`${w.sport}/${p.id}`) : p.pos === 'DEF' ? `${CDN}/images/team_logos/${w.sport}/${p.id.toLowerCase()}.png` : w.sport === 'clubsoccer:epl' ? undefined : `${CDN}/content/${w.sport}/players/thumb/${p.id}.jpg`;

/** A player's photo on their team's color. Falls back to initials. */
export function Face({ p, w, size = 48, cut }: { p: Player; w: World; size?: number; cut?: boolean }) {
  const [, redo] = useState(0), src = photo(p, w), ok = src && !broken.has(src);
  return <span className={`face ${cut ? 'cut' : ''} ${p.pos === 'DEF' ? 'logo' : ''}`} style={{ width: cut ? undefined : size, height: size, fontSize: size * (cut ? .5 : .36), background: cut ? undefined : teamColor(w, p) }} aria-hidden>
    {ok ? <img src={src} alt="" loading="lazy" onError={() => { broken.add(src); redo(x => x + 1); }} /> : <i>{p.pos === 'DEF' ? p.team : p.name.split(' ').map(x => x[0]).slice(0, 2).join('')}</i>}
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
export const game = (p: Player) => !p.games ? '' : p.games > 1 ? `${p.games} games` : `${p.home ? 'vs' : 'at'} ${p.opp}`;
export const Meta = ({ p, lean }: { p: Player; lean?: boolean }) => <span className={`meta ${lean ? 'lean' : ''}`}><b>{p.pos}</b> {[!lean && p.team, game(p) + (p.games === 1 && p.date ? ` ${day(p.date)}` : '')].filter(Boolean).join(' · ')} <Tag p={p} /></span>;

export const Reasons = ({ list }: { list: { for: boolean; text: string }[] }) => <ul className="reasons">{list.map((r, i) => <li key={i} className={r.for ? 'for' : 'against'}><i aria-label={r.for ? 'For' : 'Against'}>{r.for ? '+' : '−'}</i>{r.text}</li>)}</ul>;

export function Pills<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return <div className="pills" role="group" aria-label={label}>{options.map(([k, l]) => <button key={k} aria-pressed={value === k} onClick={() => onChange(k)}>{l}</button>)}</div>;
}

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

/** Bottom sheet on a phone, side panel on a wide screen. */
export function Sheet({ label, onClose, onBack, side, children }: { label: string; onClose: () => void; onBack?: () => void; side?: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current!; if (!d.open) d.showModal(); document.documentElement.classList.add('held'); return () => { document.documentElement.classList.remove('held'); }; }, []);
  useEffect(() => { ref.current?.querySelector('.sheet-body')?.scrollTo(0, 0); }, [label]);
  return <dialog ref={ref} className={`sheet ${side ? 'side' : ''}`} aria-label={label} onCancel={e => { e.preventDefault(); onClose(); }} onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
    <div className="sheet-in">
      <div className="sheet-bar">{onBack ? <button className="round" onClick={onBack} aria-label="Back"><Icon n="left" size={20} /></button> : <span />}<button className="round" onClick={onClose} aria-label="Close"><Icon n="x" size={20} /></button></div>
      <div className="sheet-body">{children}</div>
    </div>
  </dialog>;
}
