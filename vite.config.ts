import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { readFileSync } from 'node:fs'
import { defineConfig } from 'vitest/config'
import { resolve } from 'node:path'

// Fonte única da versão do app (#199): o package.json alimenta o build web
// (import.meta.env.PACKAGE_VERSION) e é conferido com o manifesto nativo
// (src-tauri/tauri.conf.json) pelo sanity check nos testes do RuntimeInfoPort.
const packageVersion = JSON.parse(
  readFileSync(resolve(__dirname, 'package.json'), 'utf-8'),
).version as string

// Dois modos de build:
// - web (padrão, `npm run build`): externaliza @tauri-apps/* (não vai pro bundle)
// - tauri (`npm run build:tauri`): NÃO externaliza, bundla @tauri-apps/* para o app desktop
const isTauriBuild = process.env.TAURI_BUILD === 'true'

// Stub sem imports Tauri para o build web redirecionar os adaptadores Tauri
const tauriAdaptersStub = resolve(
  __dirname,
  'src/runtime/adapters/tauri-adapters-stub.ts',
)

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // Exclui @tauri-apps/* do pré-bundling de dependências (dev server)
  optimizeDeps: {
    exclude: isTauriBuild
      ? []
      : [
          '@tauri-apps/api',
          '@tauri-apps/api/core',
          '@tauri-apps/plugin-dialog',
        ],
  },
  // Define a flag TAURI_BUILD para uso em import.meta.env
  define: {
    'import.meta.env.TAURI_BUILD': JSON.stringify(isTauriBuild),
    'import.meta.env.PACKAGE_VERSION': JSON.stringify(packageVersion),
  },
  // No build web, redireciona os imports dos adaptadores Tauri para o stub sem Tauri
  resolve: isTauriBuild
    ? {}
    : {
        alias: {
          './adapters/tauri-backup-file-adapter': tauriAdaptersStub,
          './adapters/tauri-runtime-info-adapter': tauriAdaptersStub,
        },
      },
  build: {
    // No build web, externaliza @tauri-apps/* para não incluí-los no bundle.
    // No build Tauri, NÃO externaliza — os módulos vão no bundle final.
    rollupOptions: isTauriBuild
      ? {}
      : {
          external: (id: string) => id.startsWith('@tauri-apps/'),
        },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    css: false,
    // Cria um ambiente jsdom por worker (não por arquivo): a suíte de UI
    // criava 24 ambientes por run (~52% do tempo rastreado).
    pool: 'vmThreads',
  },
})
