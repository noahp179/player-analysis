/* The same tools at a web address, for ChatGPT, claude.ai and anything else that takes an MCP link.
   Nothing is stored and there is no sign-in: a link carries only a Sleeper username, and Sleeper shows leagues to anyone who has that. */
import type { IncomingMessage, ServerResponse } from 'node:http';
import { createMcpHandler } from '@modelcontextprotocol/server';
import { build } from './tools';

const NAME = /^[\w.-]{1,40}$/, LIMIT = 256 * 1024;
export async function answer(req: Request): Promise<Response> {
  const user = new URL(req.url).searchParams.get('user')?.trim() || undefined;
  if (user && !NAME.test(user)) return new Response('That is not a Sleeper username.', { status: 400 });
  return createMcpHandler(() => build(user)).fetch(req);
}
/** Node and Vercel both call this shape. */
export default async function handler(req: IncomingMessage & { body?: unknown }, res: ServerResponse) {
  try {
    const chunks: Buffer[] = []; let size = 0;
    for await (const c of req) { size += (c as Buffer).length; if (size > LIMIT) { res.writeHead(413).end('Too large'); return; } chunks.push(c as Buffer); }
    const headers = new Headers(); for (const [k, v] of Object.entries(req.headers)) if (v != null) headers.set(k, Array.isArray(v) ? v.join(', ') : v);
    const r = await answer(new Request(new URL(req.url ?? '/', `https://${req.headers.host ?? 'localhost'}`), { method: req.method, headers, ...(size ? { body: Buffer.concat(chunks) } : {}) }));
    res.writeHead(r.status, Object.fromEntries(r.headers));
    if (r.body) for await (const c of r.body) res.write(c);
    res.end();
  } catch (e) { console.error(e); if (!res.headersSent) res.writeHead(500); res.end('Something went wrong.'); }
}
