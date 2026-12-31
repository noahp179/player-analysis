import { useState, type ReactNode } from 'react';
import { useGame } from './game';
import { Icon } from './bits';

export interface Col<T> { key: string; label: string; by?: (r: T) => number; show: (r: T) => ReactNode; tip?: string }
/** A table you can sort by any number. Clicking a row shows it in the side panel. */
export function Table<T>({ rows, cols, id, cell, pick, start, limit = 80, head = 'Player' }: { rows: T[]; cols: Col<T>[]; id: (r: T) => string; cell: (r: T) => ReactNode; pick: (r: T) => void; start: string; limit?: number; head?: string }) {
  const { shown } = useGame(), [by, setBy] = useState(start), [up, setUp] = useState(false), col = cols.find(c => c.key === by);
  const list = (col?.by ? [...rows].sort((a, b) => { const x = col.by!(a), y = col.by!(b); return x === y ? 0 : (y > x ? 1 : -1) * (up ? -1 : 1); }) : rows).slice(0, limit);
  return <div className="tablebox"><table className="data"><thead><tr><th>{head}</th>{cols.map(c => <th key={c.key} className={`c-${c.key}`} title={c.tip} aria-sort={by === c.key ? up ? 'ascending' : 'descending' : undefined}>{c.by ? <button onClick={() => { setUp(by === c.key && !up); setBy(c.key); }}>{c.label}<Icon n="down" size={12} /></button> : c.label}</th>)}</tr></thead>
    <tbody>{list.map(r => { const k = id(r); return <tr key={k} className={shown === k ? 'on' : ''} onClick={() => pick(r)}><td><button className="cell" data-pid={k} onClick={e => { e.stopPropagation(); pick(r); }}>{cell(r)}</button></td>{cols.map(c => <td key={c.key} className={`c-${c.key}`}>{c.show(r)}</td>)}</tr>; })}</tbody></table></div>;
}
