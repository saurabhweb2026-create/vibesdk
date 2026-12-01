/**
 * `find_images` - returns free, high-quality photographs for website image slots.
 * Unsplash is used when UNSPLASH_ACCESS_KEY is set, then Pexels when PEXELS_API_KEY is set (both: best quality,
 * free licence, hotlinking allowed). Openverse (CC0 and public-domain works, no key) is the fallback.
 */
import { tool, type Tool } from 'ai';
import { z } from 'zod';
import { createLogger } from '../../logger';

const DESCRIPTION = [
	'Find free, high-quality photographs for the image slots of a website (hero, product cards, gallery, team, blog).',
	'',
	'Request several images per call (count up to 12) and use as few calls as possible: one call for the hero, one per product group or section. Use a specific query that names the subject and setting, for example "gold chain necklace on linen" or "barber trimming beard warm light". Each result has a ready-to-use `url`, `alt` text and a `credit` line.',
	'',
	'Use only the URLs returned here and never invent image addresses. Every image slot on a customer website must be filled with a real photograph.',
].join('\n');

const FETCH_TIMEOUT_MS = 8000;
const MAX_COUNT = 12;
const CACHE_TTL_SECONDS = 7 * 24 * 60 * 60;

export interface FoundImage {
	url: string;
	alt: string;
	credit: string;
	width: number;
	height: number;
}

type Orientation = 'landscape' | 'portrait' | 'square';

interface UnsplashPhoto {
	alt_description?: string | null;
	width?: number;
	height?: number;
	urls?: { regular?: string };
	user?: { name?: string };
}

interface PexelsPhoto {
	alt?: string;
	photographer?: string;
	width?: number;
	height?: number;
	src?: { large2x?: string; large?: string; landscape?: string; portrait?: string };
}

interface OpenverseImage {
	url?: string;
	title?: string;
	creator?: string;
	license?: string;
	width?: number;
	height?: number;
}

const getJson = async <T>(url: string, headers: Record<string, string> = {}): Promise<T> => {
	const res = await fetch(url, { headers, signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
	if (!res.ok) throw new Error(`Image search failed (${res.status})`);
	return (await res.json()) as T;
};

async function searchUnsplash(key: string, query: string, count: number, orientation: Orientation): Promise<FoundImage[]> {
	const params = new URLSearchParams({ query, per_page: String(Math.min(30, count * 2)), orientation: orientation === 'square' ? 'squarish' : orientation, content_filter: 'high' });
	const data = await getJson<{ results?: UnsplashPhoto[] }>(`https://api.unsplash.com/search/photos?${params}`, { Authorization: `Client-ID ${key}`, 'Accept-Version': 'v1' });
	return (data.results ?? [])
		.flatMap((p) => {
			const url = p.urls?.regular;
			return url ? [{ url, alt: (p.alt_description || query).slice(0, 140), credit: `Photo by ${p.user?.name ?? 'an Unsplash photographer'} on Unsplash`, width: p.width ?? 0, height: p.height ?? 0 }] : [];
		})
		.slice(0, count);
}

async function searchPexels(key: string, query: string, count: number, orientation: Orientation): Promise<FoundImage[]> {
	const params = new URLSearchParams({ query, per_page: String(Math.min(40, count * 3)), orientation, size: 'large' });
	const data = await getJson<{ photos?: PexelsPhoto[] }>(`https://api.pexels.com/v1/search?${params}`, { Authorization: key });
	const pick = (p: PexelsPhoto): string | undefined => (orientation === 'portrait' ? p.src?.portrait : orientation === 'landscape' ? p.src?.large2x : p.src?.large) ?? p.src?.large2x;
	return (data.photos ?? [])
		.flatMap((p) => {
			const url = pick(p);
			return url ? [{ url, alt: (p.alt || query).slice(0, 140), credit: `Photo by ${p.photographer ?? 'a Pexels photographer'} on Pexels`, width: p.width ?? 0, height: p.height ?? 0 }] : [];
		})
		.slice(0, count);
}

async function searchOpenverse(query: string, count: number, orientation: Orientation): Promise<FoundImage[]> {
	const aspect = orientation === 'landscape' ? 'wide' : orientation === 'portrait' ? 'tall' : 'square';
	const params = new URLSearchParams({ q: query, license: 'cc0,pdm', category: 'photograph', extension: 'jpg', size: 'large', aspect_ratio: aspect, mature: 'false', page_size: String(Math.min(40, count * 3)) });
	const data = await getJson<{ results?: OpenverseImage[] }>(`https://api.openverse.org/v1/images/?${params}`);
	return (data.results ?? [])
		.filter((r): r is OpenverseImage & { url: string } => typeof r.url === 'string' && r.url.startsWith('https://') && (r.width ?? 0) >= 1000)
		.map((r) => ({ url: r.url, alt: (r.title || query).slice(0, 140), credit: r.creator ? `Photo by ${r.creator} (${(r.license ?? 'cc0').toUpperCase()})` : 'Public domain photograph', width: r.width ?? 0, height: r.height ?? 0 }))
		.slice(0, count);
}

export function createFindImagesTool(opts: { env: Env }): Tool {
	const logger = createLogger('ThinkFindImages');
	const secrets = opts.env as unknown as Record<string, string | undefined>;
	const pexelsKey = secrets.PEXELS_API_KEY?.trim();
	const unsplashKey = secrets.UNSPLASH_ACCESS_KEY?.trim();
	return tool({
		description: DESCRIPTION,
		inputSchema: z.object({
			query: z.string().min(2).describe('Specific subject and setting, in English.'),
			count: z.number().int().min(1).max(MAX_COUNT).optional().describe('How many images, default 3.'),
			orientation: z.enum(['landscape', 'portrait', 'square']).optional().describe('landscape for heroes and banners, portrait or square for products and people. Default landscape.'),
		}),
		execute: async (args: { query: string; count?: number; orientation?: Orientation }) => {
			const count = args.count ?? 3;
			const orientation = args.orientation ?? 'landscape';
			// Repeated queries (many sites need the same kinds of photo) are served from cache so the free API quota lasts.
			const cacheKey = `findimg:${args.query.trim().toLowerCase()}:${orientation}:${count}`;
			const cached = await opts.env.VibecoderStore.get(cacheKey).catch(() => null);
			if (cached) return cached;
			const attempts: Array<() => Promise<FoundImage[]>> = [];
			if (unsplashKey) attempts.push(() => searchUnsplash(unsplashKey, args.query, count, orientation));
			if (pexelsKey) attempts.push(() => searchPexels(pexelsKey, args.query, count, orientation));
			attempts.push(() => searchOpenverse(args.query, count, orientation));
			for (const attempt of attempts) {
				try {
					const images = await attempt();
					if (images.length > 0) {
						const payload = JSON.stringify({ images });
						await opts.env.VibecoderStore.put(cacheKey, payload, { expirationTtl: CACHE_TTL_SECONDS }).catch(() => undefined);
						return payload;
					}
				} catch (error) {
					logger.warn('Image source failed', error);
				}
			}
			return JSON.stringify({ images: [], error: 'No photos found. Try a broader query, for example the product category instead of the exact product.' });
		},
	});
}
