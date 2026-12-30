// Type declarations for Node.js built-in modules in test files
declare module 'node:fs' {
  export function readdirSync(
    path: string,
    options?: { recursive?: boolean; withFileTypes?: boolean },
  ): Array<{
    name: string
    isFile(): boolean
    isDirectory(): boolean
    parentPath: string
  }>
  export function readFileSync(path: string, encoding: 'utf8'): string
}

declare module 'node:path' {
  export function dirname(path: string): string
  export function join(...paths: string[]): string
  export function relative(from: string, to: string): string
}

declare module 'node:url' {
  export function fileURLToPath(url: string): string
}
