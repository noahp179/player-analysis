/* Runs inside the Claude desktop app, which starts it and talks to it directly. */
import { serveStdio } from '@modelcontextprotocol/server/stdio';
import { build } from './tools';

const user = process.env.SLEEPER_USERNAME?.trim();
serveStdio(() => build(user && !user.startsWith('${') ? user : undefined));
