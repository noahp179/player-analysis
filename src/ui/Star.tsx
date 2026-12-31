import { useWatch, watch } from '../watch';
import type { Bio } from '../college';
import { Icon } from './bits';

/** Puts someone on the watchlist, or takes them off. */
export function Star({ id, name, bio, label }: { id: string; name: string; bio?: Bio; label?: boolean }) {
  const on = useWatch().some(x => x.key === id);
  return <button className={`star ${on ? 'on' : ''}`} aria-pressed={on} aria-label={`Watch ${name}`} title={on ? 'Remove from watchlist' : 'Add to watchlist'} onClick={e => { e.stopPropagation(); watch(id, bio); }}><Icon n="watchlist" size={19} />{label && (on ? 'Watching' : 'Watch')}</button>;
}
