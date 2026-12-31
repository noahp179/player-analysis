import { afterEach, describe, expect, it, vi } from 'vitest';
import { keyBrain, keyOwner } from '../src/ai';
import { choose } from '../server/league';
import { answer } from '../server/http';
import { find } from '../server/tools';
import type { Found } from '../src/sleeper';
import type { World } from '../src/types';

afterEach(() => vi.unstubAllGlobals());
const lg = (name: string, status: string, id = name) => ({ sport: 'nfl', league: { name, status, league_id: id, season: '2026' } }) as Found;

describe('picking the league', () => {
  it('uses the only one being played and otherwise asks', () => {
    expect(choose([lg('A', 'in_season'), lg('B', 'complete')]).league.name).toBe('A');
    expect(() => choose([lg('A', 'in_season'), lg('B', 'in_season')])).toThrow(/Ask which league/);
    expect(choose([lg('Alpha', 'in_season'), lg('Alpha two', 'in_season')], 'alpha').league.name).toBe('Alpha');
    expect(() => choose([lg('A', 'in_season')], 'zed')).toThrow(/No league matches/);
  });
});
it('finds a player by full or part name, preferring rostered ones', () => {
  const p = (id: string, name: string) => ({ id, name, pos: 'QB', team: 'X' });
  const w = { players: { 1: p('1', 'Josh Allen'), 2: p('2', 'Josh Allen'), 3: p('3', 'Marvin Harrison Jr.') }, teams: [{ name: 'T', players: ['2'] }] } as unknown as World;
  expect(find(w, 'josh allen').id).toBe('2');
  expect(find(w, 'Marvin Harrison').id).toBe('3');
  expect(() => find(w, '!!')).toThrow(/No player/);
});
describe('the web address', () => {
  const call = (url: string, method: string) => answer(new Request(url, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params: {} }) }));
  it('asks for a username only when the link has none, and every tool is read-only', async () => {
    const read = async (u: string) => { const t = await (await call(u, 'tools/list')).text(); return JSON.parse(t.startsWith('{') ? t : /^data: (.*)$/m.exec(t)![1]).result.tools as { name: string; inputSchema: { properties?: object }; annotations: { readOnlyHint: boolean } }[]; };
    const open = await read('https://x.test/mcp'), mine = await read('https://x.test/mcp?user=someone');
    expect(open).toHaveLength(6);
    expect(open.every(t => 'username' in t.inputSchema.properties! && t.annotations.readOnlyHint)).toBe(true);
    expect(mine.some(t => 'username' in (t.inputSchema.properties ?? {}))).toBe(false);
  });
  it('turns away a bad username', async () => expect((await call('https://x.test/mcp?user=a/b', 'tools/list')).status).toBe(400));
});
describe('an OpenAI key', () => {
  const ask = (r: Response) => { vi.stubGlobal('fetch', vi.fn(async () => r)); const seen: string[] = []; return { seen, done: keyBrain('sk-proj-x').ask({ system: 's', turns: [{ role: 'user', content: 'q' }], web: true, onText: t => seen.push(t) }) }; };
  it('is told apart from a Claude key', () => { expect(keyOwner('sk-ant-1')).toBe('Claude'); expect(keyOwner('sk-proj-1')).toBe('ChatGPT'); expect(keyOwner('hello')).toBeUndefined(); });
  it('streams text split anywhere and lists the sources', async () => {
    const ev = (o: object) => `data: ${JSON.stringify(o)}\n\n`, all = ev({ type: 'response.output_text.delta', delta: 'Start **Dak**' }) + ev({ type: 'response.output_text.delta', delta: ' ([nfl.com](https://nfl.com/a)).' }) + ev({ type: 'response.completed', response: { output: [{ type: 'message', content: [{ type: 'output_text', annotations: [{ type: 'url_citation', url: 'https://nfl.com/a', title: 'NFL' }] }] }] } });
    const bytes = new TextEncoder().encode(all), cut = new ReadableStream({ start(c) { for (let i = 0; i < bytes.length; i += 7) c.enqueue(bytes.slice(i, i + 7)); c.close(); } });
    const { seen, done } = ask(new Response(cut)), a = await done;
    expect(a).toEqual({ text: 'Start **Dak**.', sources: [{ url: 'https://nfl.com/a', title: 'NFL' }] });
    expect(seen[0]).toBe('Start **Dak**');
  });
  it('finds out why when the browser hides the refusal', async () => {
    const go = (status: number) => { vi.stubGlobal('fetch', vi.fn(async (u: string) => { if (u.endsWith('/responses')) throw new TypeError('Failed to fetch'); return new Response('', { status }); })); return keyBrain('sk-x').ask({ system: 's', turns: [{ role: 'user', content: 'q' }], onText: () => {} }); };
    await expect(go(401)).rejects.toThrow(/did not accept/);
    await expect(go(200)).rejects.toThrow(/has credit/);
  });
  it('explains a refused key, no credit and a dropped line', async () => {
    await expect(ask(Response.json({ error: {} }, { status: 401 })).done).rejects.toThrow(/did not accept/);
    await expect(ask(Response.json({ error: { code: 'insufficient_quota' } }, { status: 429 })).done).rejects.toThrow(/no credit/);
    await expect(ask(new Response('data: {"type":"response.output_text.delta","delta":"x"}\n\n')).done).rejects.toThrow(/dropped/);
  });
});
