// Minimal ambient typings for the node builtins used by the ADR 0002 i18n
// hygiene guards (no @types/node in this repo). Script file (no imports), so
// these `declare module` blocks create new ambient modules for the scanner.
declare module "node:fs" {
  export function readdirSync(path: string): string[];
  export function readFileSync(path: string, encoding: string): string;
  export function writeFileSync(path: string, data: string, encoding?: string): void;
  export function existsSync(path: string): boolean;
  export function statSync(path: string): { isDirectory(): boolean };
}
declare module "node:path" {
  export function join(...paths: string[]): string;
  export function resolve(...paths: string[]): string;
  export function relative(from: string, to: string): string;
}
declare module "node:url" {
  export function fileURLToPath(url: string | { href: string }): string;
}
