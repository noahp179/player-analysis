import { useEffect, useState } from 'react';
import type { World } from '../types';
import { byPoints, market, shapeOf, type Market } from '../market';

/** Player values for this league, loaded the first time a page needs them. */
export function useMarket(w: World) {
  const [m, set] = useState<Market | undefined>(() => w.sport === 'nfl' ? undefined : byPoints(w)), [err, setErr] = useState('');
  useEffect(() => { if (w.sport !== 'nfl') return; let on = true; market(shapeOf(w)).then(x => on && set(x), e => on && setErr((e as Error).message)); return () => { on = false; }; }, [w.league.id]);
  return { m, err };
}
