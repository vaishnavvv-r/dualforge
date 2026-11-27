import { defineConfig } from 'tsup'

export default defineConfig([
  {
    entry: { dualforge: 'bin/dualforge.ts' },
    format: ['esm'],
    dts: true,
    clean: true,
    target: 'node20',
    banner: { js: '#!/usr/bin/env node' },
  },
  {
    entry: { index: 'src/index.ts' },
    format: ['esm'],
    dts: true,
    target: 'node20',
  },
  {
    entry: { server: 'src/server.ts' },
    format: ['esm'],
    target: 'node20',
  },
])
