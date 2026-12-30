import { readFileSync, writeFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

// Artifact hosting rejects a literal U+FFFD, which a dependency carries inside a string. Write it as an escape.
const escapeReplacementChar: Plugin = {
  name: 'escape-replacement-char', enforce: 'post',
  writeBundle(o) { const f = `${o.dir}/index.html`; writeFileSync(f, readFileSync(f, 'utf8').replaceAll('\uFFFD', '\\uFFFD')); },
};

// `--mode artifact` builds one self-contained page that reads saved snapshots instead of calling Sleeper.
export default defineConfig(({ mode }) => {
  const artifact = mode === 'artifact';
  return {
    base: './',
    define: { __ARTIFACT__: JSON.stringify(artifact) },
    plugins: [react(), ...(artifact ? [viteSingleFile(), escapeReplacementChar] : [])],
    build: { outDir: artifact ? 'dist-artifact' : 'dist' },
  };
});
