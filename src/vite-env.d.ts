// Vite environment types
interface ImportMetaEnv {
  readonly PACKAGE_VERSION: string
  readonly MODE: string
  readonly DEV: boolean
  readonly PROD: boolean
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
