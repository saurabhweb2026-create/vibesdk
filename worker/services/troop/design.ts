import { parseJsonObject, troopComplete } from './troopLlm';
import { runFlux2 } from './flux2';
import type { Brand } from './plan';
import type { SiteInfo } from './troopStore';

/**
 * Zoya designs the brand: logo ideas, a brand kit, and the words for printed and posted designs.
 * The browser lays the designs out, so they print sharp at the right size.
 */

export type DesignKind = 'flyer' | 'menu' | 'card' | 'poster' | 'post';
export const DESIGN_KINDS: readonly DesignKind[] = ['flyer', 'menu', 'card', 'poster', 'post'];

export interface BrandKit {
	palette: Array<{ hex: string; name: string; use: string }>;
	headingFont: string;
	bodyFont: string;
	tagline: string;
	voice: string;
}

export interface DesignCopy {
	headline: string;
	subline: string;
	/** Menu lines or offer points, with an optional price. */
	lines: Array<{ text: string; price: string }>;
	badge: string;
	cta: string;
}

export type LogoStyle = 'modern' | 'classic' | 'playful' | 'handmade';
export const LOGO_STYLES: readonly LogoStyle[] = ['modern', 'classic', 'playful', 'handmade'];

/** Fonts that print shops and design apps in India commonly have, so the kit can be followed anywhere. */
const FONTS = ['Poppins', 'Montserrat', 'Playfair Display', 'Lora', 'Inter', 'Nunito', 'Merriweather', 'Raleway', 'Baloo 2', 'Mukta', 'Josefin Sans', 'DM Serif Display'];
const HEX = /^#[0-9a-f]{6}$/i;
const clean = (value: unknown, max: number): string => (typeof value === 'string' ? value.trim().slice(0, max) : '');

const about = (site: SiteInfo, brand: Brand | null) => `Business: ${site.title}\nAbout: ${(brand?.about ?? site.description ?? '').slice(0, 600)}\nCustomers: ${brand?.audience ?? ''}\nTone: ${brand?.tone ?? ''}\nColours on their website: ${(brand?.colors ?? []).join(', ') || 'none found'}`;

export async function makeBrandKit(env: Env, site: SiteInfo, brand: Brand | null): Promise<BrandKit> {
	const answer = await troopComplete(
		env,
		[
			{
				role: 'system',
				content: `You are Zoya, a brand designer for small Indian businesses. Make a simple brand kit. Reply with JSON only:
{"palette": [5 items of {"hex": "#rrggbb", "name": short colour name, "use": where to use it, at most 6 words}], "headingFont": one of ${FONTS.join(', ')}, "bodyFont": one of the same list, "tagline": at most 8 words, "voice": one sentence on how the brand should sound}
Start the palette from the website's colours when they look intentional. Include one dark colour for text and one light background colour. Colours must have good contrast together.`,
			},
			{ role: 'user', content: about(site, brand) },
		],
		{ maxTokens: 500, temperature: 0.6 },
	);
	const raw = parseJsonObject(answer);
	const palette = (Array.isArray(raw?.palette) ? (raw.palette as Array<Record<string, unknown>>) : [])
		.map((p) => ({ hex: clean(p.hex, 7).toLowerCase(), name: clean(p.name, 30), use: clean(p.use, 60) }))
		.filter((p) => HEX.test(p.hex))
		.slice(0, 6);
	if (palette.length < 3) throw new Error('Zoya could not make the colours this time. Please try again.');
	const font = (value: unknown, fallback: string) => (typeof value === 'string' && FONTS.includes(value) ? value : fallback);
	return {
		palette,
		headingFont: font(raw?.headingFont, 'Poppins'),
		bodyFont: font(raw?.bodyFont, 'Inter'),
		tagline: clean(raw?.tagline, 80),
		voice: clean(raw?.voice, 200),
	};
}

const STYLE_WORDS: Record<LogoStyle, string> = {
	modern: 'clean modern minimal geometric',
	classic: 'elegant classic timeless serif',
	playful: 'friendly playful rounded colourful',
	handmade: 'warm hand-drawn artisanal',
};

/** Four logo ideas, each a flat logo on a plain background. */
export async function makeLogoIdeas(env: Env, site: SiteInfo, brand: Brand | null, style: LogoStyle, wish: string): Promise<string[]> {
	const colours = (brand?.colors ?? []).slice(0, 3).join(', ');
	const directions = ['an icon above the name', 'a bold wordmark of the name', 'a simple emblem or badge with the name', 'a monogram of the first letter beside the name'];
	const base = `Professional flat vector logo for a business named "${site.title}". ${(brand?.about ?? site.description ?? '').slice(0, 200)}. Style: ${STYLE_WORDS[style]}.${colours ? ` Colours: ${colours}.` : ''}${wish ? ` ${wish.slice(0, 200)}.` : ''} Plain white background, centred, crisp edges, no mockup, no shadows, no extra text, spelled exactly "${site.title}".`;
	const results = await Promise.allSettled(directions.map((d) => runFlux2(env, { prompt: `${base} Layout: ${d}.`, width: 768, height: 768 })));
	const images = results.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []));
	if (images.length === 0) throw new Error('Zoya could not draw logos this time. Please try again.');
	return images;
}

const KIND_BRIEF: Record<DesignKind, string> = {
	flyer: 'an A5 flyer to hand out: a strong headline, one line under it, 3 to 5 short points about the offer or services',
	menu: 'a printed menu or price list: a title, one line under it, and every item with its price',
	card: 'a visiting card: the headline is the person or business name, the subline is their role or what they do, no lines',
	poster: 'an A4 poster for a shop wall or window: a big headline, one line under it, up to 3 short points',
	post: 'a square-ish Instagram or WhatsApp status offer post: a short headline, one line under it, up to 2 points',
};

/** The words for a design; the browser lays them out with the brand colours and contact details. */
export async function writeDesign(env: Env, site: SiteInfo, brand: Brand | null, kind: DesignKind, wish: string): Promise<DesignCopy> {
	const products = (brand?.products ?? []).slice(0, 25).map((p) => `${p.name}${p.price ? `: ${p.price}` : ''}`).join('\n');
	const answer = await troopComplete(
		env,
		[
			{
				role: 'system',
				content: `You are Zoya, a designer for small Indian businesses. Write the words for ${KIND_BRIEF[kind]}. Reply with JSON only:
{"headline": at most 6 words, "subline": at most 12 words, "lines": [{"text": at most 8 words, "price": like "₹250" or empty}], "badge": a short offer like "20% OFF" or empty, "cta": at most 4 words like "Call to order" or empty}
Use only real products and prices given below; never invent prices. Plain, friendly English unless the owner writes in Hindi. No emojis.`,
			},
			{ role: 'user', content: `${about(site, brand)}\nProducts and prices:\n${products || 'not known'}\n\nThe owner wants: ${wish.slice(0, 400) || 'a general design for the business'}` },
		],
		{ maxTokens: 700, temperature: 0.5 },
	);
	const raw = parseJsonObject(answer);
	if (!raw) throw new Error('Zoya could not write it this time. Please try again.');
	const lines = (Array.isArray(raw.lines) ? (raw.lines as Array<Record<string, unknown>>) : [])
		.map((l) => ({ text: clean(l.text, 60), price: clean(l.price, 16) }))
		.filter((l) => l.text)
		.slice(0, kind === 'menu' ? 18 : 5);
	return {
		headline: clean(raw.headline, 60) || site.title,
		subline: clean(raw.subline, 100),
		lines: kind === 'card' ? [] : lines,
		badge: clean(raw.badge, 20),
		cta: clean(raw.cta, 30),
	};
}
