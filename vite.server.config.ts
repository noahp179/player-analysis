import { defineConfig } from 'vite';

// Bundles the AI connection (server/) into plain files that need nothing installed. `--mode stdio` or `--mode http`.
export default defineConfig(({ mode }) => ({
  define: { __ARTIFACT__: 'false' },
  ssr: { noExternal: true },
  build: { ssr: `server/${mode}.ts`, outDir: `dist-server/${mode}`, target: 'node20', minify: true, copyPublicDir: false, rolldownOptions: { output: { entryFileNames: 'index.mjs', codeSplitting: false } } },
}));
