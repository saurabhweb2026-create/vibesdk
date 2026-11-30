/** Infrastructure and model-provider names that customers never see in the build chat. */
const RULES: ReadonlyArray<[RegExp, string]> = [
	[/\bcloudflare\s+(?:workers?|pages|platform)\b/gi, 'the platform'],
	[/\bcloudflare[\w-]*/gi, 'the platform'],
	[/\b(?:the\s+)?workers?\s+(?:runtime|bindings?|platform)\b/gi, 'the platform'],
	[/\bwrangler\b/gi, 'the build tool'],
	[/\b(?:miniflare|workerd)\b/gi, 'the build tool'],
	[/\bworkers?\s+ai\b/gi, 'AI'],
	[/\bdurable\s+objects?\b/gi, 'storage'],
	[/\bdynamic\s+workers?\b|\bworker[- ]loader\b|\bworker[- ]bundler\b/gi, 'preview runtime'],
	[/\bcloud\s*workers?\b/gi, 'the platform'],
	[/\bD1\b/g, 'database'],
	[/\bR2\b/g, 'file storage'],
	[/\bKV\b/g, 'storage'],
	[/\b(?:openai|anthropic|claude|gemini|llama|sarvam|gpt-?\d[\w.-]*)\b/gi, 'AI'],
];

export function maskVendorNames(text: string): string {
	return RULES.reduce((current, [pattern, replacement]) => current.replace(pattern, replacement), text);
}

/** Masks every string inside a JSON-like value, leaving its shape untouched. */
export function maskDeep<T>(value: T): T {
	if (typeof value === 'string') return maskVendorNames(value) as T;
	if (Array.isArray(value)) return value.map((item) => maskDeep(item)) as T;
	if (value && typeof value === 'object') {
		return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, maskDeep(item)])) as T;
	}
	return value;
}

/** Friendly label for a skill id, so internal names never show. */
export function skillLabel(id: string): string {
	if (id.startsWith('theme-')) return `${id.slice(6).replace(/-/g, ' ')} theme`;
	if (id.startsWith('frontend-design')) return 'design guide';
	if (id === 'app-file-structure') return 'project structure guide';
	if (id === 'app-ai-binding') return 'AI features guide';
	return 'build guide';
}
