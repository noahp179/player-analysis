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
  plus: <path d="M12 5v14M5 12h14" />,
  watchlist: <path d="m12 4 2.450 5.070 5.550.780-4.020 3.910.970 5.540L12 16.650 7.050 19.300l.970-5.540L4 9.850l5.550-.780z" />,
  draft: <path d="M7 4.500h10A1.500 1.500 0 0 1 18.500 6v13a1.500 1.500 0 0 1-1.500 1.500H7A1.500 1.500 0 0 1 5.500 19V6A1.500 1.500 0 0 1 7 4.500zM9 9h6M9 12.500h6M9 16h3.500" />,
  prospects: <path d="M12 5 3 9l9 4 9-4zM6.500 11v4.500c1.500 1.500 3.300 2.200 5.500 2.200s4-.700 5.500-2.200V11" />,
  trade: <path d="M4 8.5h14M14.5 5 18 8.5 14.5 12M20 15.5H6M9.5 12 6 15.5 9.5 19" />,
  cup: <path d="M7.500 4.500h9v5.500a4.500 4.500 0 0 1-9 0zM7.500 6.500H4.500c0 3 1 4.700 3.200 5M16.500 6.500h3c0 3-1 4.700-3.200 5M12 14.500V18M8.500 20h7" />,
  into: <path d="M4 12h15M13 6l6 6-6 6" />,
};
export const Icon = ({ n, size = 24 }: { n: string; size?: number }) => <svg className="icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{PATHS[n]}</svg>;

/** Photos bundled with the self-contained page, which cannot load images from Sleeper. */
export const photos = new Map<string, string>();
const CDN = 'https://sleepercdn.com', broken = new Set<string>();
const photo = (p: Player, w: World) => __ARTIFACT__ ? photos.get(`${w.sport}/${p.id}`) : p.pos === 'DEF' ? `${CDN}/images/team_logos/${w.sport}/${p.id.toLowerCase()}.png` : w.sport === 'clubsoccer:epl' ? undefined : `${CDN}/content/${w.sport}/players/thumb/${p.id}.jpg`;

/** A photo on a color. Falls back to initials. */
export function Mug({ src, name, color, size = 48, cut, logo, text }: { src?: string; name: string; color: string; size?: number; cut?: boolean; logo?: boolean; text?: string }) {
  const [, redo] = useState(0), ok = src && !broken.has(src);
  return <span className={`face ${cut ? 'cut' : ''} ${logo ? 'logo' : ''}`} style={{ width: cut ? undefined : size, height: size, fontSize: size * (cut ? .5 : .36), background: cut ? undefined : color }} aria-hidden>
    {ok ? <img src={src} alt="" loading="lazy" onError={() => { broken.add(src); redo(x => x + 1); }} /> : <i>{text ?? name.split(' ').map(x => x[0]).slice(0, 2).join('')}</i>}
  </span>;
}
export const Face = ({ p, w, size, cut }: { p: Player; w: World; size?: number; cut?: boolean }) => <Mug src={photo(p, w)} name={p.name} color={teamColor(w, p)} size={size} cut={cut} logo={p.pos === 'DEF'} text={p.pos === 'DEF' ? p.team : undefined} />;
export function Tag({ p, brief }: { p: Player; brief?: boolean }) {
  if (isOut(p)) return <span className="tag out">{p.injury}</span>;
  if (p.injury) return <span className="tag maybe" title={p.injury}>{brief ? p.injury[0] : p.injury}</span>;
  if (!p.games && p.status !== 'done') return <span className="tag out idle">No game</span>;
  if (p.status === 'live') return <span className="tag live">Playing</span>;
  if (p.status === 'done') return <span className="tag">Final</span>;
  return null;
}
export const game = (p: Player) => !p.games ? '' : p.games > 1 ? `${p.games} games` : `${p.home ? 'vs' : 'at'} ${p.opp}`;
export const Meta = ({ p, lean, tight, brief = lean }: { p: Player; lean?: boolean; tight?: boolean; brief?: boolean }) => <span className={`meta ${lean ? 'lean' : ''}`}><b>{p.pos}</b> {[!lean && p.team, tight && p.injury ? '' : game(p) + ((!lean || !p.injury) && p.games === 1 && p.date ? ` ${day(p.date)}` : '')].filter(Boolean).join(' · ')} <Tag p={p} brief={brief} /></span>;

export const Reasons = ({ list }: { list: { for: boolean; text: string }[] }) => <ul className="reasons">{list.map((r, i) => <li key={i} className={r.for ? 'for' : 'against'}><i aria-label={r.for ? 'For' : 'Against'}>{r.for ? '+' : '−'}</i>{r.text}</li>)}</ul>;

export function Pills<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: [T, string, string?][]; onChange: (v: T) => void }) {
  return <div className="pills" role="group" aria-label={label}>{options.map(([k, l, tip]) => <button key={k} title={tip} aria-pressed={value === k} onClick={() => onChange(k)}>{l}</button>)}</div>;
}

/** The AI's text as elements: bold and bullets only, never HTML. */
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

export function Sheet({ label, onClose, children, wide }: { label: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current!; if (!d.open) d.showModal(); }, []);
  return <dialog ref={ref} className={`sheet ${wide ? 'big' : ''}`} aria-label={label} onCancel={e => { e.preventDefault(); onClose(); }} onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
    <div className="sheet-in"><button className="round" onClick={onClose} aria-label="Close"><Icon n="x" size={18} /></button><div className="sheet-body">{children}</div></div>
  </dialog>;
}
