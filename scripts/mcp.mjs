// Runs the web connection on this computer: npm run mcp, then use http://localhost:8787/mcp?user=<Sleeper username>
import { createServer } from 'node:http';
import handler from '../dist-server/http/index.mjs';

const port = +(process.env.PORT ?? 8787);
createServer((q, s) => new URL(q.url, 'http://x').pathname === '/mcp' ? handler(q, s) : s.writeHead(404).end()).listen(port, '127.0.0.1', () => console.log(`http://localhost:${port}/mcp`));
