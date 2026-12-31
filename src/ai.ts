import Anthropic from '@anthropic-ai/sdk';

/* An AI writes the explanations. The numbers always come from the engine, and it is told to stick to them.
   Inside a Claude artifact the page uses the viewer's own Claude account. Anywhere else it takes an API key from
   Anthropic or OpenAI, which stays in this browser and goes only to the company that issued it. */

export const MODEL = 'claude-opus-5-6', OPENAI_MODEL = 'gpt-6.2-sol';
export type Turn = { role: 'user' | 'assistant'; content: string };
export interface Answer { text: string; sources: { url: string; title: string }[] }
export interface Ask { system: string; turns: Turn[]; web?: boolean; onText: (t: string) => void; signal?: AbortSignal }
export interface Brain { kind: 'account' | 'key'; name: 'Claude' | 'ChatGPT'; web: boolean; ask: (a: Ask) => Promise<Answer> }

type Sample = ((input: Turn[], opts: object) => Promise<{ text: string; sources?: { url: string; title: string }[] }>) & { limits?: () => Promise<{ webSearch?: boolean }> };
declare global { interface Window { claude?: { use?: (name: string) => Promise<unknown> } } }

const KEY = 'fm.key';
export const readKey = () => { try { return localStorage.getItem(KEY) ?? sessionStorage.getItem(KEY) ?? ''; } catch { return ''; } };
export const saveKey = (k: string, remember: boolean) => {
  try { localStorage.removeItem(KEY); sessionStorage.removeItem(KEY); if (k) (remember ? localStorage : sessionStorage).setItem(KEY, k); } catch { /* private mode */ }
};

export async function accountBrain(): Promise<Brain | null> {
  const sample = await window.claude?.use?.('sample').catch(() => null) as Sample | null | undefined;
  if (!sample) return null;
  const web = !!(await sample.limits?.().catch(() => undefined))?.webSearch;
  return {
    kind: 'account', name: 'Claude', web,
    async ask({ system, turns, web: search, onText, signal }) {
      const [first, ...rest] = turns;
      try {
        const r = await sample([{ role: 'user', content: `${system}\n\n${first.content}` }, ...rest], {
          onText: ({ text }: { text: string }) => onText(text), signal, cache: false, ...(search && web ? { webSearch: true } : {}),
        });
        return { text: r.text, sources: safe(r.sources ?? []) };
      } catch (e) {
        const code = (e as { code?: string }).code;
        throw new Error(code === 'not_granted' ? 'Claude was not allowed to answer on this page. Reload to be asked again.'
          : code === 'rate_limited' ? 'Claude is at its usage limit for now. Try again in a few minutes.' : 'Claude could not answer. Try again.');
      }
    },
  };
}
const safe = (s: { url: string; title: string }[]) => s.filter((x, i) => /^https?:\/\//.test(x.url) && s.findIndex(y => y.url === x.url) === i).slice(0, 8);

/** Whose key this is, from how it starts. Undefined when it is neither. */
export const keyOwner = (k: string) => /^sk-ant-/.test(k) ? 'Claude' as const : /^sk-/.test(k) ? 'ChatGPT' as const : undefined;
export const keyBrain = (k: string): Brain => keyOwner(k) === 'ChatGPT' ? openaiBrain(k) : claudeBrain(k);

function claudeBrain(apiKey: string): Brain {
  // The key belongs to the person using this browser, which is the case dangerouslyAllowBrowser is for.
  const client = new Anthropic({ apiKey, dangerouslyAllowBrowser: true });
  return {
    kind: 'key', name: 'Claude', web: true,
    async ask({ system, turns, web, onText, signal }) {
      const messages: Anthropic.Beta.BetaMessageParam[] = [...turns];
      const sources: Answer['sources'] = [];
      let text = '';
      try {
        for (let hop = 0; hop < 4; hop++) {
          const stream = client.beta.messages.stream({
            model: MODEL, max_tokens: 16000, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default',
            output_config: { effort: web ? 'medium' : 'low' }, cache_control: { type: 'ephemeral' }, system, messages,
            ...(web ? { tools: [{ type: 'web_search_20260318', name: 'web_search', max_uses: 5 }] } : {}),
          }, { signal });
          stream.on('text', d => { text += d; onText(text); });
          const msg = await stream.finalMessage();
          for (const b of msg.content) if (b.type === 'web_search_tool_result' && Array.isArray(b.content)) for (const r of b.content) sources.push({ url: r.url, title: r.title });
          if (msg.stop_reason === 'refusal') throw new Error('Claude declined to answer that one. Try asking it another way.');
          if (msg.stop_reason !== 'pause_turn') break;
          messages.push({ role: 'assistant', content: msg.content });
        }
      } catch (e) {
        if (e instanceof Anthropic.AuthenticationError) throw new Error('Anthropic did not accept that API key. Copy it again and reconnect.');
        if (e instanceof Anthropic.RateLimitError) throw new Error('Your API key is at its rate limit. Try again in a minute.');
        if (e instanceof Anthropic.APIUserAbortError) return { text, sources: [] };
        if (e instanceof Anthropic.APIConnectionError) throw new Error('Could not reach Claude. Check your connection and try again.');
        if (e instanceof Anthropic.APIError) throw new Error(`Claude could not answer (error ${e.status ?? 'unknown'}). Try again.`);
        throw e;
      }
      return { text, sources: safe(sources) };
    },
  };
}

type Event = { type: string; delta?: string; message?: string; response?: { error?: { message?: string } | null; output?: { type: string; content?: { type: string; annotations?: { type: string; url?: string; title?: string }[] }[] }[] } };
function openaiBrain(key: string): Brain {
  return {
    kind: 'key', name: 'ChatGPT', web: true,
    async ask({ system, turns, web, onText, signal }) {
      let text = '';
      try {
        const r = await fetch('https://api.openai.com/v1/responses', {
          method: 'POST', signal, headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ model: OPENAI_MODEL, instructions: system, input: turns, stream: true, store: false, reasoning: { effort: web ? 'medium' : 'low' }, ...(web ? { tools: [{ type: 'web_search' }] } : {}) }),
        });
        if (!r.ok) {
          const code = ((await r.json().catch(() => ({}))) as { error?: { code?: string } }).error?.code;
          throw new Told(r.status === 401 ? BAD_KEY : code === 'insufficient_quota' ? 'Your OpenAI API account has no credit. A ChatGPT subscription does not include any, so add some at platform.openai.com.'
            : r.status === 429 ? 'Your OpenAI key is at its rate limit. Try again in a minute.' : r.status === 403 || r.status === 404 ? `Your OpenAI key cannot use ${OPENAI_MODEL}. Check its permissions at platform.openai.com.` : `ChatGPT could not answer (error ${r.status}). Try again.`);
        }
        const sources: Answer['sources'] = [], read = r.body!.pipeThrough(new TextDecoderStream()).getReader();
        let rest = '', done = false;
        for (;;) {
          const x = await read.read(); if (x.done) break;
          const parts = (rest + x.value.replaceAll('\r', '')).split('\n\n'); rest = parts.pop()!;
          for (const part of parts) {
            const data = part.split('\n').filter(l => l.startsWith('data:')).map(l => l.slice(5).trim()).join(''); if (!data || data === '[DONE]') continue;
            const e = JSON.parse(data) as Event;
            if (e.type === 'response.output_text.delta' || e.type === 'response.refusal.delta') { text += e.delta ?? ''; onText(text); }
            else if (e.type === 'error' || e.type === 'response.failed') throw new Told('ChatGPT could not finish that answer. Try again.');
            else if (e.type === 'response.completed' || e.type === 'response.incomplete') { done = true; for (const o of e.response?.output ?? []) for (const c of o.content ?? []) for (const a of c.annotations ?? []) if (a.type === 'url_citation' && a.url) sources.push({ url: a.url, title: a.title ?? '' }); }
          }
        }
        if (!done) throw new Told('The connection to ChatGPT dropped. Try again.');
        // The links are listed under the answer, so take them out of the sentences.
        return { text: text.replace(/ ?\(?\[[^\]]+\]\(https?:[^)]+\)\)?/g, ''), sources: safe(sources) };
      } catch (e) {
        if (signal?.aborted) return { text, sources: [] };
        if (e instanceof Told) throw e;
        // OpenAI hides refusals from browsers on this address, so a bad key looks like a dead connection. Its model list does say.
        const seen = await fetch('https://api.openai.com/v1/models', { headers: { Authorization: `Bearer ${key}` } }).then(r => r.status, () => 0);
        throw new Error(seen === 401 ? BAD_KEY : seen === 200 ? 'OpenAI accepted your key but refused the question. Check that the account has credit, which a ChatGPT subscription does not include.' : 'Could not reach ChatGPT. Check your connection and try again.');
      }
    },
  };
}
class Told extends Error {}
const BAD_KEY = 'OpenAI did not accept that API key. Copy it again and reconnect.';
