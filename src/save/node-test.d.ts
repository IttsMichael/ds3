// The few Node APIs save.test.ts uses to read the owner's save (no @types/node dependency for this).
declare module 'node:fs' {
  export function readFileSync(path: string): Uint8Array;
  export function existsSync(path: string): boolean;
}
declare module 'node:os' {
  export function homedir(): string;
}
declare const process: { env: Record<string, string | undefined> };
