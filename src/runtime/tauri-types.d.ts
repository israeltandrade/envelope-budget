// Type declarations for Tauri modules (only available in Tauri build context)
// These are used via dynamic import() in runtime-detection.ts

declare module '@tauri-apps/api/core' {
  export function isTauri(): Promise<boolean>
  export function invoke<T>(
    cmd: string,
    args?: Record<string, unknown>,
  ): Promise<T>
}

declare module '@tauri-apps/plugin-dialog' {
  export function open(options?: {
    title?: string
    filters?: Array<{ name: string; extensions: string[] }>
    multiple?: boolean
    directory?: boolean
  }): Promise<string | null>

  export function save(options?: {
    title?: string
    filters?: Array<{ name: string; extensions: string[] }>
    defaultPath?: string
  }): Promise<string | null>
}

declare module '@tauri-apps/plugin-fs' {
  export function readTextFile(path: string): Promise<string>
  export function writeTextFile(path: string, contents: string): Promise<void>
}
