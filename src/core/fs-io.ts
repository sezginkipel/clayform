/**
 * Isomorphic asset I/O for mesh sources (.glb / .obj) and style sheets (.style.json).
 *
 * - In browsers / Edge Workers, assets can be registered in memory via `registerMemoryAsset`,
 *   with zero static `node:*` imports so Vite/Rollup/esbuild bundle cleanly.
 * - In Node.js, falls back to the local filesystem via `process.getBuiltinModule` and honors
 *   any active hosted-session sandbox jail registered by `files.ts`.
 */

interface MemoryEntry {
	data: Uint8Array | string;
	version: number;
}

const memoryStore = new Map<string, MemoryEntry>();
let versionCounter = 1;

let jailHook: { fileRoot: () => string | undefined; userPath: (p: string) => string } | null = null;

/** Internal hook called by `files.ts` in Node.js so hosted session sandboxes apply automatically. */
export function registerJailHook(hook: { fileRoot: () => string | undefined; userPath: (p: string) => string }): void {
	jailHook = hook;
}

/** Register an in-memory `.glb`, `.obj`, or `.style.json` asset for browser or serverless builds. */
export function registerMemoryAsset(name: string, data: Uint8Array | string): void {
	const norm = name.replace(/^\.\//, '');
	memoryStore.set(norm, { data, version: versionCounter++ });
	if (norm !== name) memoryStore.set(name, { data, version: versionCounter });
}

export function unregisterMemoryAsset(name: string): void {
	memoryStore.delete(name);
	memoryStore.delete(name.replace(/^\.\//, ''));
}

export function clearMemoryAssets(): void {
	memoryStore.clear();
}

export function getMemoryAsset(name: string): MemoryEntry | undefined {
	return memoryStore.get(name) ?? memoryStore.get(name.replace(/^\.\//, ''));
}

type NodeFs = typeof import('node:fs');
type NodePath = typeof import('node:path');

function nodeBuiltins(): { fs: NodeFs; path: NodePath } | null {
	const proc = (globalThis as { process?: { getBuiltinModule?: (id: string) => unknown } }).process;
	if (!proc || typeof proc.getBuiltinModule !== 'function') return null;
	const fs = proc.getBuiltinModule('node:fs') as NodeFs | undefined;
	const path = proc.getBuiltinModule('node:path') as NodePath | undefined;
	if (!fs || !path || typeof fs.existsSync !== 'function') return null;
	return { fs, path };
}

export function resolveAssetPath(src: string): string {
	if (getMemoryAsset(src)) return src;
	if (jailHook?.fileRoot()) return jailHook.userPath(src);
	const nb = nodeBuiltins();
	if (!nb) return src;
	const { fs, path } = nb;
	if (path.isAbsolute(src)) return src;
	const tries = [path.resolve(src)];
	const ws = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env?.CLAYFORM_WORKSPACE;
	if (ws) tries.push(path.join(path.resolve(ws), src));
	tries.push(path.join(path.resolve('.clayform'), src));
	return tries.find((p) => fs.existsSync(p)) ?? tries[0];
}

export function assetMeta(resolvedPath: string): { exists: boolean; size: number; mtimeMs: number; memory?: MemoryEntry } {
	const mem = getMemoryAsset(resolvedPath);
	if (mem) {
		const size = typeof mem.data === 'string' ? mem.data.length : mem.data.byteLength;
		return { exists: true, size, mtimeMs: mem.version, memory: mem };
	}
	const nb = nodeBuiltins();
	if (!nb || !nb.fs.existsSync(resolvedPath)) return { exists: false, size: 0, mtimeMs: 0 };
	const st = nb.fs.statSync(resolvedPath);
	return { exists: true, size: st.size, mtimeMs: st.mtimeMs };
}

export function readAssetBytes(resolvedPath: string): Uint8Array {
	const mem = getMemoryAsset(resolvedPath);
	if (mem) {
		return typeof mem.data === 'string' ? new TextEncoder().encode(mem.data) : mem.data;
	}
	const nb = nodeBuiltins();
	if (!nb) throw new Error(`cannot read file "${resolvedPath}" in a browser environment — call registerMemoryAsset("${resolvedPath}", bytes) first`);
	return new Uint8Array(nb.fs.readFileSync(resolvedPath));
}

export function readAssetText(resolvedPath: string): string {
	const mem = getMemoryAsset(resolvedPath);
	if (mem) {
		return typeof mem.data === 'string' ? mem.data : new TextDecoder().decode(mem.data);
	}
	const nb = nodeBuiltins();
	if (!nb) throw new Error(`cannot read file "${resolvedPath}" in a browser environment — call registerMemoryAsset("${resolvedPath}", text) first`);
	return nb.fs.readFileSync(resolvedPath, 'utf8');
}
