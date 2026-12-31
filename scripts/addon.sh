#!/bin/sh
# Builds dist-server/fantasy-master.mcpb, the add-on that opens in the Claude desktop app.
set -e
npx vite build -c vite.server.config.ts --mode stdio --logLevel warn
rm -rf dist-server/addon && mkdir -p dist-server/addon/server
cp addon/manifest.json dist-server/addon/
cp dist-server/stdio/index.mjs dist-server/addon/server/
npx -y @anthropic-ai/mcpb@2.1.2 validate dist-server/addon/manifest.json
npx -y @anthropic-ai/mcpb@2.1.2 pack dist-server/addon dist-server/fantasy-master.mcpb
