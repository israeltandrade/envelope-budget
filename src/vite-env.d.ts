// Vite environment types
interface ImportMetaEnv {
  readonly PACKAGE_VERSION: string
  readonly MODE: string
  readonly DEV: boolean
  readonly PROD: boolean
  /** Flag de build: true no build Tauri (npm run build:tauri), false no build web */
  readonly TAURI_BUILD: boolean
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
