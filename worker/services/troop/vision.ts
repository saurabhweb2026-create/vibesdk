// Looks at a picture the owner gave the team and says what it is, so Jack can put it in the right place.
import { parseJsonObject } from './troopLlm';

const VISION_MODELS = ['@cf/meta/llama-4-scout-17b-16e-instruct', '@cf/google/gemma-3-12b-it'] as const;

export const ASSET_KINDS = ['logo', 'product', 'food', 'menu', 'catalog-page', 'brand-kit', 'storefront', 'interior', 'team', 'work-sample', 'screenshot', 'photo'] as const;
export type AssetKind = (typeof ASSET_KINDS)[number];

export interface AssetReading {
	kind: AssetKind;
	/** One line on what the picture shows. */
	caption: string;
	/** Words printed in the picture: names, prices, contact details. */
	text: string;
	/** Main brand colours as #rrggbb, strongest first. */
	colors: string[];
}

interface VisionRunner {
	run(
		model: string,
		input: { messages: Array<{ role: 'system' | 'user'; content: string | Array<{ type: 'text'; text: string } | { type: 'image_url'; image_url: { url: string } }> }>; max_tokens: number; temperature: number },
	): Promise<{ response?: unknown } | string>;
}

const PROMPT = `You catalogue pictures a small business owner gives their web designer.
Answer with one JSON object only:
{"kind": one of ${ASSET_KINDS.map((k) => `"${k}"`).join(', ')},
 "caption": "under 20 words: what the picture shows, specific (product name, dish, style)",
 "text": "every word, name and price printed in the picture, exactly as written, separated by ' | ', or empty",
 "colors": ["#rrggbb", ...up to 4 dominant brand colours, ignoring plain white or black backgrounds]}
A logo is a mark or wordmark on a plain background. A brand-kit shows colour swatches, fonts or logo variations. A menu or catalog-page lists several items with prices.`;

function toBase64(bytes: Uint8Array): string {
	let binary = '';
	const step = 0x8000;
	for (let i = 0; i < bytes.length; i += step) binary += String.fromCharCode(...bytes.subarray(i, i + step));
	return btoa(binary);
}

const HEX = /^#[0-9a-f]{6}$/i;

function clean(raw: Record<string, unknown> | null): AssetReading | null {
	if (!raw) return null;
	const kind = ASSET_KINDS.find((k) => k === raw.kind) ?? 'photo';
	const caption = typeof raw.caption === 'string' ? raw.caption.trim().slice(0, 200) : '';
	const text = typeof raw.text === 'string' ? raw.text.trim().slice(0, 1500) : '';
	const colors = Array.isArray(raw.colors) ? raw.colors.filter((c): c is string => typeof c === 'string' && HEX.test(c.trim())).map((c) => c.trim().toLowerCase()).slice(0, 4) : [];
	return caption ? { kind, caption, text, colors } : null;
}

/** What the picture is. Falls back to a plain description when the vision models are busy. */
export async function readAsset(env: Env, bytes: Uint8Array, mime: string, filename: string): Promise<AssetReading> {
	const runner = env.AI as unknown as VisionRunner;
	const url = `data:${mime};base64,${toBase64(bytes)}`;
	for (const model of VISION_MODELS) {
		try {
			const out = await runner.run(model, {
				messages: [
					{ role: 'system', content: PROMPT },
					{ role: 'user', content: [{ type: 'text', text: `File name: ${filename}` }, { type: 'image_url', image_url: { url } }] },
				],
				max_tokens: 500,
				temperature: 0.1,
			});
			const answer = typeof out === 'string' ? out : typeof out.response === 'string' ? out.response : JSON.stringify(out.response ?? '');
			const reading = clean(parseJsonObject(answer));
			if (reading) return reading;
		} catch (error) {
			console.error(`Vision model ${model} failed`, error instanceof Error ? error.message : error);
		}
	}
	const guess = /logo/i.test(filename) ? 'logo' : 'photo';
	return { kind: guess, caption: filename.replace(/\.[a-z0-9]+$/i, '').replace(/[-_]+/g, ' '), text: '', colors: [] };
}
