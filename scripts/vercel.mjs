// Lays out the app and the AI connection the way Vercel serves them (Build Output API). Deploy with: npx vercel deploy --prebuilt
import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';

const out = '.vercel/output', fn = `${out}/functions/mcp.func`, json = (f, o) => writeFileSync(f, JSON.stringify(o, null, 2));
rmSync(out, { recursive: true, force: true }); mkdirSync(fn, { recursive: true });
cpSync('dist', `${out}/static`, { recursive: true });
cpSync('dist-server/http/index.mjs', `${fn}/index.mjs`);
json(`${fn}/.vc-config.json`, { runtime: 'nodejs22.x', handler: 'index.mjs', launcherType: 'Nodejs', maxDuration: 60 });
json(`${out}/config.json`, { version: 3 });
