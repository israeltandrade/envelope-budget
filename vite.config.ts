import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    // Externaliza módulos Tauri para que o build web não os inclua.
    // O import dinâmico em runtime-detection.ts carrega-os apenas no contexto Tauri.
    rollupOptions: {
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
