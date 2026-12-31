import { useState } from 'react';
import { keyOwner, type Brain } from '../ai';

// The add-on for the Claude desktop app rides along inside the app, so there is nothing to host. It is missing until `npm run build:addon` has run.
const addon = __ARTIFACT__ ? undefined : Object.values(import.meta.glob<string>('../../dist-server/*.mcpb', { query: '?url&inline', import: 'default' }))[0];
const LINK = (import.meta.env.VITE_MCP_URL as string | undefined)?.trim();

async function toClipboard(t: string) {
  try { await navigator.clipboard.writeText(t); return true; } catch {
    const a = document.createElement('textarea'); a.value = t; (document.querySelector('dialog[open]') ?? document.body).append(a); a.select();
    const ok = document.execCommand('copy'); a.remove(); return ok;
  }
}
async function save() {
  const blob = await (await fetch(await addon!())).blob(), a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = 'fantasy-master.mcpb'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}

/** Three ways to bring your own AI, easiest first. `question` is what they were asking when this opened. */
export function AiSheet({ brain, question, copy, user, onKey }: { brain: Brain | null; question: string; copy: (q: string) => string; user: string; onKey: (k: string, remember: boolean) => void }) {
  const [k, setK] = useState(''), [keep, setKeep] = useState(false), [note, setNote] = useState(''), [got, setGot] = useState(false), whose = keyOwner(k.trim());
  // Copy before opening the chat: once the new tab has the focus, the browser refuses to copy.
  const take = async (name?: string) => setNote(await toClipboard(copy(question || 'Brief me on this week.')) ? name ? `Copied. Paste it into ${name} and send.` : 'Copied. Paste it into any AI.' : 'Your browser blocked copying. Try the other ways below.');
  return <div className="form ai"><h2>Connect your AI</h2>
    {brain && <div className="linked"><p><b>{brain.name} is connected</b>{brain.kind === 'account' ? ' through your account.' : ' with your API key.'}</p>{brain.kind === 'key' && <button className="small" onClick={() => onKey('', false)}>Remove key</button>}</div>}
    <section><h3>Paste into a chat</h3><p>Copies {question ? 'your question and your team’s numbers' : 'your team’s numbers'}, then opens the chat. Works with a free account.</p>
      <div className="acts">{[['ChatGPT', 'https://chatgpt.com/'], ['Claude', 'https://claude.ai/new']].map(([n, u]) => <a key={n} href={u} target="_blank" rel="noreferrer" onClick={async e => { e.preventDefault(); await take(n); open(u, '_blank', 'noopener'); }}>{n}</a>)}<button onClick={() => void take()}>Copy only</button></div>
      {note && <p className="copied" role="status">{note}</p>}</section>
    {addon && <section><h3>Add it to the Claude app</h3><p>Claude can then look up your leagues itself, any time you ask. Needs the Claude desktop app.</p>
      {got ? <ol><li>Open the file you just downloaded, <b>fantasy-master.mcpb</b>. If it does not open, drag it into Claude under Settings, Extensions.</li><li>Click Install and type your Sleeper username{user && <>, <b>{user}</b></>}.</li><li>Ask Claude “Who should I start this week?”</li></ol> : null}
      <button className={got ? 'small' : 'main'} onClick={() => { void save(); setGot(true); }}>{got ? 'Download again' : 'Download the add-on'}</button></section>}
    {LINK && !__ARTIFACT__ && <section><h3>Add it by link</h3><p>In claude.ai, open Connectors and choose Add custom connector. In ChatGPT, open Plugins and choose Add custom MCP server, if your plan has it. Then paste this link and pick no sign-in.</p>
      <div className="acts"><button onClick={async () => setNote(await toClipboard(`${LINK}${user ? `?user=${encodeURIComponent(user)}` : ''}`) ? 'Link copied.' : `Copy this link: ${LINK}`)}>Copy link</button></div></section>}
    {!__ARTIFACT__ && <form onSubmit={e => { e.preventDefault(); if (whose) onKey(k.trim(), keep); }}><h3>Use an API key</h3><p>Answers appear right here in the app. OpenAI or Anthropic bills you for each one, separately from any ChatGPT or Claude subscription.</p>
      <label htmlFor="apikey">Claude or OpenAI key</label><input id="apikey" type="password" autoComplete="off" value={k} onChange={e => setK(e.target.value)} placeholder="sk-…" aria-describedby="keyhelp" />
      <p className="hint" id="keyhelp">{k.trim() && !whose ? 'That does not look like a key. Both kinds start with sk-.' : <>Get one from <a href="https://platform.claude.com/settings/keys" target="_blank" rel="noreferrer">Claude</a> or <a href="https://platform.openai.com/api-keys" target="_blank" rel="noreferrer">OpenAI</a>. It stays in this browser and goes only to them.</>}</p>
      <label className="check"><input type="checkbox" checked={keep} onChange={e => setKeep(e.target.checked)} />Remember it on this device</label>
      <button className="main" disabled={!whose}>{whose ? `Connect ${whose}` : 'Connect'}</button></form>}
  </div>;
}
