import { useEffect, useRef, useState } from 'react';
import { useGame } from './game';
import { full, Icon, Prose, Sources } from './bits';

export function Ask() {
  const { chat: c, ask, brain, mv, ups, opp, open, ai } = useGame(), [q, setQ] = useState(''), end = useRef<HTMLDivElement>(null);
  useEffect(() => { if (c.turns.length) end.current?.scrollIntoView({ block: 'nearest' }); }, [c.turns, c.live]);
  const close = mv.find(m => m.odds != null && m.out);
  const ideas = ['Brief me on this week', close && `${close.in.name} or ${close.out!.name}?`, opp && 'How do I win this matchup?', ups[0] && `Should I add ${full(ups[0].player)}?`, 'Who on my team is trending the wrong way?'].filter((x): x is string => !!x);
  return <div className="chat">
    <div className="talk">
      {!brain && !c.turns.length && <button className="askbar" onClick={() => open({ kind: 'ai' })}><Icon n="ask" size={20} />Connect your Claude or ChatGPT<Icon n="right" size={18} /></button>}
      {!c.turns.length && <p className="hint">{brain ? ai : 'It'} sees your team, your opponent, who is available and every number here.</p>}
      {!c.turns.length && <div className="ideas">{ideas.map(i => <button key={i} onClick={() => ask(i)}>{i}<Icon n="right" size={18} /></button>)}</div>}
      {c.turns.map((t, i) => t.role === 'user' ? <p className="mine" key={i}>{t.content}</p> : <div className="reply" key={i}><Prose text={t.content} /><Sources a={t.a} /></div>)}
      {c.busy && <div className="reply">{c.live ? <Prose text={c.live} /> : <p className="wait"><i /><i /><i /><span>{c.news ? 'Checking the news and your numbers' : 'Reading your numbers'}</span></p>}</div>}
      {c.err && <p className="err" role="alert">{c.err}</p>}
      <div ref={end} />
    </div>
    <form className="composer" onSubmit={e => { e.preventDefault(); if (!q.trim() || c.busy) return; ask(q); setQ(''); }}>
      <div><input id="question" aria-label="Your question" placeholder="Ask about any player or move" value={q} onChange={e => setQ(e.target.value)} enterKeyHint="send" /><button className="main" disabled={c.busy || !q.trim()} aria-label="Send"><Icon n="send" size={20} /></button></div>
      <div className="under">{brain?.web ?  <label className="check"><input type="checkbox" checked={c.news} onChange={e => c.setNews(e.target.checked)} />Check the latest news</label> : <span />}{c.turns.length > 0 && <button type="button" className="more" onClick={c.clear}>New chat</button>}</div>
    </form>
  </div>;
}
