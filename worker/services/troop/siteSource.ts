// Reads the words a project shows its visitors straight from the project's own files,
// so John can learn a site that is private, unpublished or rendered in the browser.
import type { SpaceWorkspaceStub } from '../../agents/think/space-workspace-ops';

const PATTERNS = ['**/*.html', '**/*.tsx', '**/*.jsx', '**/*.md'];
const SKIP = /(^|\/)(node_modules|dist|build|\.git|\.next)\//;
const MAX_FILES = 14;
const MAX_FILE_CHARS = 40_000;
const STYLE_WORDS = /\b(flex|grid|px-|py-|mx-|my-|bg-|text-|rounded|items-|justify-|gap-|w-|h-|border|shadow|font-|hover:|md:|sm:|lg:)/;
const CODE_WORDS = /=>|\bimport\b|\bexport\b|\breturn\b|\bconst\b|function\s*\(|\.\w+\(/;

export interface SiteSource {
	/** Visible wording found in the files. */
	text: string;
	/** Raw file content, used to find brand colours. */
	raw: string;
}

function extractWords(source: string): string[] {
	const found: string[] = [];
	for (const m of source.matchAll(/>([^<>{}\n][^<>{}]{3,})</g)) found.push(m[1].trim());
	for (const m of source.matchAll(/["'`]([^"'`\n]{14,160})["'`]/g)) {
		const s = m[1].trim();
		if (!/\s/.test(s) || !/[a-z]{3}/i.test(s) || STYLE_WORDS.test(s) || CODE_WORDS.test(s) || /^(https?:|\/|\.)/.test(s)) continue;
		found.push(s);
	}
	return found.filter((s) => s.length > 3 && !CODE_WORDS.test(s));
}

export async function readSiteSource(env: Env, appId: string, charLimit: number): Promise<SiteSource> {
	const ns = (env as unknown as { SPACE_DO?: DurableObjectNamespace }).SPACE_DO;
	if (!ns) return { text: '', raw: '' };
	const stub = ns.get(ns.idFromName(appId)) as unknown as SpaceWorkspaceStub;

	const paths = new Set<string>();
	for (const pattern of PATTERNS) {
		const matches = await stub.glob(pattern).catch(() => [] as string[]);
		for (const path of matches) if (!SKIP.test(path)) paths.add(path);
	}
	// Pages and the home screen first, then the rest.
	const ordered = [...paths].sort((a, b) => Number(/index|home|app|page/i.test(b)) - Number(/index|home|app|page/i.test(a))).slice(0, MAX_FILES);

	const words = new Set<string>();
	let raw = '';
	for (const path of ordered) {
		const content = (await stub.readFile(path).catch(() => '')).slice(0, MAX_FILE_CHARS);
		raw += content;
		for (const w of extractWords(content)) words.add(w);
	}
	return { text: [...words].join(' . ').slice(0, charLimit), raw };
}
