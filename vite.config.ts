import { readFileSync, writeFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

// Artifact hosting rejects a literal U+FFFD, which a dependency carries inside a string. Write it as an escape.
const escapeReplacementChar: Plugin = {
  name: 'escape-replacement-char', enforce: 'post',
  writeBundle(o) { const f = `${o.dir}/index.html`; writeFileSync(f, readFileSync(f, 'utf8').replaceAll('\uFFFD', '\\uFFFD')); },
};

// `--mode file` builds the live app as one HTML file that opens from a folder, no hosting needed.
// `--mode artifact` builds one self-contained page that reads saved snapshots instead of calling Sleeper.
export default defineConfig(({ mode }) => {
  const artifact = mode === 'artifact', single = artifact || mode === 'file';
  return {
    base: './',
    define: { __ARTIFACT__: JSON.stringify(artifact) },
    plugins: [react(), ...(single ? [viteSingleFile(), escapeReplacementChar] : [])],
    build: { outDir: artifact ? 'dist-artifact' : single ? 'dist-file' : 'dist' },
  };
});
