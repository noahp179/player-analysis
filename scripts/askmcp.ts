/** Calls the built add-on or a web address the way an AI would. npx vite-node scripts/askmcp.ts -- <username or url> <tool> '<json>' */
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';

const [to, tool, args = '{}'] = process.argv.slice(2).filter(x => x !== '--');
const c = new Client({ name: 'try', version: '1' });
await c.connect(/^https?:/.test(to) ? new StreamableHTTPClientTransport(new URL(to)) : new StdioClientTransport({ command: 'node', args: ['dist-server/addon/server/index.mjs'], env: { ...process.env as Record<string, string>, SLEEPER_USERNAME: to } }));
if (!tool) console.log((await c.listTools()).tools.map(t => `${t.name}: ${JSON.stringify(t.inputSchema.properties)}`).join('\n'));
else { const at = Date.now(), r = await c.callTool({ name: tool, arguments: JSON.parse(args) }); console.log((r.content as { text: string }[]).map(x => x.text).join('\n')); console.log(`--- ${r.isError ? 'error, ' : ''}${Date.now() - at} ms`); }
await c.close();
