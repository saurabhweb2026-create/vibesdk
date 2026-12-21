// Web research through Gemini with Google Search. John uses it for trends, Leo for where customers are,
// Rita for what competitors are doing. Any failure returns empty notes, so callers carry on without them.

const MODEL = 'gemini-2.5-flash';
const TIMEOUT_MS = 12_000;
const MAX_NOTES = 1400;

interface GeminiResponse {
	candidates?: Array<{
		content?: { parts?: Array<{ text?: string }> };
		groundingMetadata?: { groundingChunks?: Array<{ web?: { uri?: string; title?: string } }> };
	}>;
}

export interface WebSource {
	title: string;
	url: string;
}

/** Asks Gemini with Google Search and returns its plain-text notes, or an empty string on any failure. */
export async function searchWeb(env: Env, prompt: string, maxChars = MAX_NOTES): Promise<string> {
	const key = env.GOOGLE_AI_STUDIO_API_KEY;
	if (!key) return '';
	try {
		const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
			method: 'POST',
			headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
			body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], tools: [{ google_search: {} }] }),
			signal: AbortSignal.timeout(TIMEOUT_MS),
		});
		if (!res.ok) return '';
		const body = (await res.json()) as GeminiResponse;
		const text = body.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('').trim() ?? '';
		return text.slice(0, maxChars);
	} catch {
		return '';
	}
}

/** The same search, with the pages Google used, so the owner can open them. */
export async function searchWebWithSources(env: Env, prompt: string, maxChars = MAX_NOTES): Promise<{ text: string; sources: WebSource[] }> {
	const key = env.GOOGLE_AI_STUDIO_API_KEY;
	if (!key) return { text: '', sources: [] };
	try {
		const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
			method: 'POST',
			headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
			body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], tools: [{ google_search: {} }] }),
			signal: AbortSignal.timeout(TIMEOUT_MS * 2),
		});
		if (!res.ok) return { text: '', sources: [] };
		const body = (await res.json()) as GeminiResponse;
		const first = body.candidates?.[0];
		const text = first?.content?.parts?.map((p) => p.text ?? '').join('').trim() ?? '';
		const seen = new Set<string>();
		const sources: WebSource[] = [];
		for (const chunk of first?.groundingMetadata?.groundingChunks ?? []) {
			const url = chunk.web?.uri ?? '';
			const title = (chunk.web?.title ?? '').trim();
			if (!url || seen.has(title || url)) continue;
			seen.add(title || url);
			sources.push({ title: title || new URL(url).hostname, url });
		}
		return { text: text.slice(0, maxChars), sources: sources.slice(0, 10) };
	} catch {
		return { text: '', sources: [] };
	}
}

export async function researchTrends(env: Env, business: string, about: string): Promise<string> {
	return searchWeb(
		env,
		`Search the web for what is trending right now on Instagram and Facebook for a small Indian business like this one: ${business}. ${about.slice(0, 300)}
Today is ${new Date().toISOString().slice(0, 10)}. Report only what you found, as short bullet lines: trending reel formats and audio styles, popular hooks and caption styles, upcoming festivals or sales moments in the next 4 weeks, and hashtags in use. No more than 12 lines. Plain text.`,
	);
}
