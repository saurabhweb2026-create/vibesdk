// Bro Scan: one website link in, a brand kit and an honest rough estimate of missed enquiries out.

import { BROWSER_UA, brandColors, pageMeta, safeUrl } from './plan';
import { findSiteImages } from './siteImages';
import { parseJsonObject, troopComplete } from './troopLlm';

const PAGE_CHARS = 5000;

export interface ScanGap {
	id: string;
	title: string;
	why: string;
	/** Share of enquiries this gap typically loses, as a low and high percentage. */
	lossPct: [number, number];
}

export interface ScanResult {
	url: string;
	name: string;
	tagline: string;
	about: string;
	tone: string;
	audience: string;
	category: string;
	colors: string[];
	logo: string;
	products: Array<{ name: string; price: string }>;
	gaps: ScanGap[];
	estimate: { enquiriesLow: number; enquiriesHigh: number; valueLowInr: number; valueHighInr: number; assumptions: string[] } | null;
}

const clean = (v: unknown, max: number): string => (typeof v === 'string' ? v.trim().slice(0, max) : '');

/** Checks the page for the things that cost a small business enquiries. Each check reads only what the page shows. */
export function findGaps(html: string): ScanGap[] {
	const gaps: ScanGap[] = [];
	if (!/wa\.me\/|api\.whatsapp\.com|whatsapp:\/\//i.test(html)) {
		gaps.push({ id: 'whatsapp', title: 'No WhatsApp button', why: 'Most Indian customers prefer to message first. Without a WhatsApp link they have to call or leave.', lossPct: [5, 15] });
	}
	if (!/<form[\s>]/i.test(html) && !/mailto:|tel:/i.test(html)) {
		gaps.push({ id: 'contact', title: 'No way to leave contact details', why: 'There is no form, phone link or email link, so a visitor who is interested has nowhere to go.', lossPct: [10, 25] });
	} else if (!/<form[\s>]/i.test(html)) {
		gaps.push({ id: 'form', title: 'No enquiry form', why: 'A short form collects details while the visitor is interested, and works at night.', lossPct: [3, 10] });
	}
	if (!/instagram\.com|facebook\.com|fb\.com/i.test(html)) {
		gaps.push({ id: 'social', title: 'No social links', why: 'People check Instagram or Facebook to see if a business is real and active.', lossPct: [2, 6] });
	}
	if (!/<meta[^>]+name=["']viewport["']/i.test(html)) {
		gaps.push({ id: 'mobile', title: 'Not set up for phones', why: 'Most visitors arrive on a phone; a page that is not made for it is hard to use.', lossPct: [10, 30] });
	}
	if (!/<meta[^>]+name=["']description["']/i.test(html)) {
		gaps.push({ id: 'search', title: 'No search description', why: 'Google has nothing written by you to show under your link.', lossPct: [2, 5] });
	}
	return gaps;
}

/** Turns the gaps into a range. It assumes a small shop gets about 200 to 600 visits a month, and says so. */
export function estimateMissed(gaps: ScanGap[], avgOrderInr: number | null): ScanResult['estimate'] {
	if (gaps.length === 0) return null;
	const VISITS: [number, number] = [200, 600];
	const ENQUIRY_RATE: [number, number] = [0.02, 0.05];
	const lowLoss = Math.min(0.6, gaps.reduce((sum, g) => sum + g.lossPct[0], 0) / 100);
	const highLoss = Math.min(0.6, gaps.reduce((sum, g) => sum + g.lossPct[1], 0) / 100);
	const enquiriesLow = Math.round(VISITS[0] * ENQUIRY_RATE[0] * lowLoss);
	const enquiriesHigh = Math.round(VISITS[1] * ENQUIRY_RATE[1] * highLoss);
	const order = avgOrderInr && avgOrderInr > 0 ? avgOrderInr : null;
	const CLOSE_RATE: [number, number] = [0.2, 0.4];
	const round = (n: number) => Math.round(n / 100) * 100;
	const assumptions = [
		`A small business site gets about ${VISITS[0]} to ${VISITS[1]} visits a month.`,
		'About 2 to 5 in 100 visitors enquire when the page makes it easy.',
		'The gaps above each lose a share of those enquiries, added up and capped at 60 percent.',
	];
	if (!order) return { enquiriesLow, enquiriesHigh, valueLowInr: 0, valueHighInr: 0, assumptions };
	assumptions.push(`About 2 to 4 in 10 enquiries become a sale, at about ₹${order} per sale (from prices on your page).`);
	return { enquiriesLow, enquiriesHigh, valueLowInr: round(enquiriesLow * CLOSE_RATE[0] * order), valueHighInr: round(enquiriesHigh * CLOSE_RATE[1] * order), assumptions };
}

const firstPrice = (products: Array<{ price: string }>): number | null => {
	const nums = products.map((p) => Number(p.price.replace(/[^\d.]/g, ''))).filter((n) => n >= 10 && n <= 500_000);
	return nums.length ? Math.round(nums.reduce((a, b) => a + b, 0) / nums.length) : null;
};

export async function scanSite(env: Env, link: string): Promise<ScanResult> {
	const url = safeUrl(link.trim());
	const res = await fetch(url.toString(), { headers: { 'user-agent': BROWSER_UA, accept: 'text/html', 'accept-language': 'en-IN,en;q=0.9' }, redirect: 'follow', signal: AbortSignal.timeout(10_000) });
	if (!res.ok) {
		const reason = res.status >= 520 && res.status <= 530 ? 'its server did not answer properly' : `it answered ${res.status}`;
		throw new Error(`We could not open that website (${reason}). Check the link, or try the Instagram page or another page of the site.`);
	}
	const html = (await res.text()).slice(0, 400_000);
	const body = html.replace(/<(script|style|noscript|svg)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/gi, ' ').replace(/\s+/g, ' ').trim();
	const text = `${pageMeta(html)} ${body}`.trim().slice(0, PAGE_CHARS);
	if (text.length < 40) throw new Error('This page shows almost no words to read. Try another page of the website, or an Instagram link.');

	const answer = await troopComplete(
		env,
		[
			{
				role: 'system',
				content:
					'You read a small business page. Reply with JSON only: {"name": string, "tagline": string (8 words max, in the brand voice), "about": string (what they sell, 2 sentences), "tone": string (6 words), "audience": string, "category": string (2-3 words, like "bakery" or "dental clinic"), "products": [{"name": string, "price": string}]}. Use only facts found in the text. Leave price empty when not shown.',
			},
			{ role: 'user', content: `Page text:\n${text}` },
		],
		{ maxTokens: 700, temperature: 0.2 },
	);
	const raw = parseJsonObject(answer);
	if (!raw) throw new Error('We could not read that page. Try another link.');
	const products = (Array.isArray(raw.products) ? raw.products : [])
		.filter((p): p is Record<string, unknown> => !!p && typeof p === 'object')
		.slice(0, 6)
		.map((p) => ({ name: clean(p.name, 80), price: clean(p.price, 30) }))
		.filter((p) => p.name);
	const gaps = findGaps(html);
	return {
		url: url.toString(),
		name: clean(raw.name, 80),
		tagline: clean(raw.tagline, 90),
		about: clean(raw.about, 400),
		tone: clean(raw.tone, 80),
		audience: clean(raw.audience, 160),
		category: clean(raw.category, 40),
		colors: brandColors(html),
		logo: findSiteImages(html, new URL(res.url || url.toString())).logo,
		products,
		gaps,
		estimate: estimateMissed(gaps, firstPrice(products)),
	};
}
