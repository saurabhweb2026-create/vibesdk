// John's content calendar: learn the business from a link, plan a month of posts, and publish the approved ones on their dates.
import { activeHostname } from '../domains/customDomains';
import { buildSpacePreviewPath } from '../../utils/urls';
import { canAffordMedia, chargeMedia } from '../credits/purchasedCredits';
import { createPost, type MetaPostRow, type MetaTarget } from '../meta/metaService';
import { parseJsonObject, troopComplete } from './troopLlm';
import { readSiteSource } from './siteSource';
import { captureScreenshots, fetchSiteImage, findBundleImages, findSiteImages, readSiteShot, SHOT_PREFIX } from './siteImages';
import { researchTrends } from './trends';
import { parseCamera, parseReelStyle, VIRAL_REEL_RULES, type ReelCamera, type ReelStyle } from './viralReels';
import { getOwnedSite, isBusinessId, setBusinessAbout, type SiteInfo } from './troopStore';

export interface Brand {
	url: string;
	about: string;
	tone: string;
	audience: string;
	/** Main colours found on the website, as hex values. */
	colors: string[];
	products: Array<{ name: string; price: string }>;
	/** Pictures found on the website; posts and ads are built from these. Missing on brands learned before this existed. */
	images?: string[];
	/** The website's logo address, or empty. */
	logo?: string;
	/** Which picture-finding method produced `images`; older brands are refreshed on first use. */
	imagesVersion?: number;
	/** The owner's UPI ID, so Maria, Anni and the website can take payments. Only ever set by the owner. */
	upiId?: string;
}

const IMAGES_VERSION = 3;

export interface PlanShot {
	seconds: number;
	text: string;
	imagePrompt: string;
	camera?: ReelCamera;
}

export type PlanStatus = 'draft' | 'approved' | 'posted' | 'failed' | 'skipped';

export interface PlanItem {
	id: string;
	appId: string;
	day: string;
	kind: 'image' | 'reel';
	idea: string;
	caption: string;
	imagePrompt: string;
	overlay: string;
	shots: PlanShot[];
	style: ReelStyle | null;
	cta: string;
	status: PlanStatus;
	scheduledAt: number | null;
	error: string | null;
}

interface PlanRecord {
	id: string;
	app_id: string;
	day: string;
	kind: 'image' | 'reel';
	idea: string;
	caption: string;
	image_prompt: string;
	overlay: string;
	shots: string;
	cta: string;
	status: PlanStatus;
	post_id: string | null;
	scheduled_at: number | null;
	post_status: MetaPostRow['status'] | null;
	post_error: string | null;
}

const POSTS_PER_MONTH = 12;
const PAGE_CHARS = 6000;
const DAY_MS = 24 * 60 * 60 * 1000;
const PUBLISH_HOUR_UTC = 4;
const MIN_LEAD_MS = 6 * 60 * 1000;

let tablesReady = false;

async function ensureTables(env: Env): Promise<void> {
	if (tablesReady) return;
	await env.DB.batch([
		env.DB.prepare('CREATE TABLE IF NOT EXISTS troop_brand (app_id TEXT PRIMARY KEY, user_id TEXT NOT NULL, profile TEXT NOT NULL, updated_at INTEGER NOT NULL)'),
		env.DB.prepare(
			'CREATE TABLE IF NOT EXISTS troop_plan (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, app_id TEXT NOT NULL, day TEXT NOT NULL, kind TEXT NOT NULL, idea TEXT, caption TEXT, image_prompt TEXT, overlay TEXT, shots TEXT, cta TEXT, status TEXT NOT NULL DEFAULT \'draft\', post_id TEXT, created_at INTEGER NOT NULL)',
		),
		env.DB.prepare('CREATE INDEX IF NOT EXISTS troop_plan_app ON troop_plan (user_id, app_id, day)'),
	]);
	tablesReady = true;
}

const str = (v: unknown, max: number): string => (typeof v === 'string' ? v.trim().slice(0, max) : '');

const PRIVATE_HOST = /^(localhost|.*\.local|.*\.internal|\[.*\]|\d{1,3}(\.\d{1,3}){3})$/i;

/** John's own words when the project has no readable text yet. */
export const NO_CONTENT = "I could not find any words on your website yet. Ask Jack to add your business details to the site, then ask me to learn again. Or paste a public link, like your Instagram page, and I will learn from that.";

export function safeUrl(raw: string): URL {
	const url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
	if (url.protocol !== 'https:' || PRIVATE_HOST.test(url.hostname) || !url.hostname.includes('.')) throw new Error('Paste a public website link that starts with https');
	return url;
}

const HEX = /#([0-9a-f]{6})\b/gi;

/** Picks the most used colourful hex values; greys and near-white or near-black are skipped. */
export function brandColors(html: string): string[] {
	const counts = new Map<string, number>();
	const theme = /<meta[^>]+name=["']theme-color["'][^>]+content=["'](#[0-9a-f]{6})["']/i.exec(html)?.[1];
	if (theme) counts.set(theme.toLowerCase(), 50);
	for (const [, hex] of html.matchAll(HEX)) {
		const r = parseInt(hex.slice(0, 2), 16) / 255;
		const g = parseInt(hex.slice(2, 4), 16) / 255;
		const b = parseInt(hex.slice(4, 6), 16) / 255;
		const max = Math.max(r, g, b);
		const min = Math.min(r, g, b);
		const light = (max + min) / 2;
		const sat = max === min ? 0 : (max - min) / (1 - Math.abs(2 * light - 1));
		if (sat < 0.35 || light < 0.18 || light > 0.82) continue;
		const key = `#${hex.toLowerCase()}`;
		counts.set(key, (counts.get(key) ?? 0) + 1);
	}
	return [...counts.entries()].sort((x, y) => y[1] - x[1]).slice(0, 2).map(([hex]) => hex);
}

export const BROWSER_UA = 'Mozilla/5.0 (compatible; AlwaysBroBot/1.0; +https://alwaysbro.com) AppleWebKit/537.36 Chrome/124 Safari/537.36';

/** Title, description and social tags: the words a page that draws itself in the browser still gives to link previews. */
export function pageMeta(html: string): string {
	const tag = (re: RegExp) => re.exec(html)?.[1]?.trim() ?? '';
	const parts = [
		tag(/<title[^>]*>([^<]{2,200})<\/title>/i),
		tag(/<meta[^>]+(?:name|property)=["'](?:description|og:description|twitter:description)["'][^>]+content=["']([^"']{10,400})["']/i),
		tag(/<meta[^>]+content=["']([^"']{10,400})["'][^>]+(?:name|property)=["'](?:description|og:description)["']/i),
		tag(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']{2,200})["']/i),
	];
	return [...new Set(parts.filter(Boolean))].join('. ');
}

async function readPage(env: Env, url: URL): Promise<{ text: string; colors: string[]; images: string[]; logo: string }> {
	const own = env.CUSTOM_DOMAIN;
	// A Worker cannot call its own domain over the network, so the platform's own pages come from its assets.
	const isOwnHost = !!own && (url.hostname === own || url.hostname === `www.${own}`);
	const res = isOwnHost
		? await env.ASSETS.fetch(new Request(new URL('/', url).toString(), { headers: { accept: 'text/html' } }))
		: await fetch(url.toString(), { headers: { 'user-agent': BROWSER_UA, accept: 'text/html,application/xhtml+xml', 'accept-language': 'en-IN,en;q=0.9' }, redirect: 'follow', signal: AbortSignal.timeout(10_000) });
	if (!res.ok) throw new Error(`John could not open that link (the website answered ${res.status}). Check the link, or tell John about your business in your own words.`);
	const html = (await res.text()).slice(0, 400_000);
	const body = html
		.replace(/<(script|style|noscript|svg)[\s\S]*?<\/\1>/gi, ' ')
		.replace(/<[^>]+>/g, ' ')
		.replace(/&[a-z#0-9]+;/gi, ' ')
		.replace(/\s+/g, ' ')
		.trim();
	const text = `${pageMeta(html)} ${body}`.trim().slice(0, PAGE_CHARS);
	const base = new URL(res.url || url.toString());
	const found = findSiteImages(html, base);
	const fromScripts = await findBundleImages(env, html, base).catch(() => [] as string[]);
	// The platform's own site shows its product through the five team characters.
	const team = isOwnHost ? ['jack', 'john', 'maria', 'anni', 'bob'].map((n) => new URL(`/troop/${n}-wave.webp`, url).toString()) : [];
	return { text, colors: brandColors(html), images: [...new Set([...found.images, ...fromScripts, ...team])].slice(0, 12), logo: found.logo };
}

/** The public address of a website the user built: its connected domain, otherwise the platform preview. */
export async function siteLink(env: Env, userId: string, appId: string): Promise<string> {
	if (isBusinessId(appId)) return (await getOwnedSite(env, userId, appId))?.url ?? '';
	const host = await activeHostname(env, userId, appId);
	return host ? `https://${host}` : `https://${env.CUSTOM_DOMAIN}${buildSpacePreviewPath(appId, 'main')}`;
}

function toBrand(raw: Record<string, unknown>, url: string, colors: string[], found: { images: string[]; logo: string }): Brand {
	const products = Array.isArray(raw.products) ? raw.products : [];
	return {
		url,
		about: str(raw.about, 500),
		tone: str(raw.tone, 120),
		audience: str(raw.audience, 200),
		colors,
		images: found.images,
		logo: found.logo,
		products: products
			.filter((p): p is Record<string, unknown> => !!p && typeof p === 'object')
			.slice(0, 8)
			.map((p) => ({ name: str(p.name, 80), price: str(p.price, 30) }))
			.filter((p) => p.name),
	};
}

export async function getBrand(env: Env, userId: string, appId: string): Promise<Brand | null> {
	await ensureTables(env);
	const row = await env.DB.prepare('SELECT profile FROM troop_brand WHERE app_id = ?1 AND user_id = ?2').bind(appId, userId).first<{ profile: string }>();
	return row ? (JSON.parse(row.profile) as Brand) : null;
}

/** The brand profile of a website for the people who serve its customers (Maria, Anni); no owner check, so call it only after one. */
export async function getSiteBrand(env: Env, appId: string): Promise<Brand | null> {
	await ensureTables(env);
	const row = await env.DB.prepare('SELECT profile FROM troop_brand WHERE app_id = ?1').bind(appId).first<{ profile: string }>();
	return row ? (JSON.parse(row.profile) as Brand) : null;
}

export interface BrandEdits {
	about: string;
	tone: string;
	audience: string;
	products: Array<{ name: string; price: string }>;
	upiId?: string;
	/** Set when the profile comes from Bro Scan rather than the owner's typing. */
	url?: string;
	colors?: string[];
}

const UPI_ID = /^[a-z0-9._-]{2,64}@[a-z0-9]{2,32}$/i;

/** A UPI ID as the owner typed it, or an error the owner can act on. Empty means "no UPI". */
export function cleanUpiId(raw: string): string {
	const id = raw.trim();
	if (!id) return '';
	if (!UPI_ID.test(id)) throw new Error('That UPI ID does not look right. It should look like yourname@okhdfcbank.');
	return id.toLowerCase();
}

/** A tap-to-pay link that opens any UPI app; the customer types the amount. */
export function upiLink(upiId: string, payee: string): string {
	return `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(payee.slice(0, 50))}&cu=INR`;
}

/** Saves the owner's corrections to the profile. The owner's words replace what was learned and are kept until the next "learn again". */
export async function saveBrandEdits(env: Env, userId: string, site: SiteInfo, edits: BrandEdits): Promise<Brand> {
	const current = await getBrand(env, userId, site.id);
	const upiId = edits.upiId === undefined ? current?.upiId : cleanUpiId(edits.upiId);
	const next: Brand = {
		...(current ?? { url: '', colors: [] }),
		...(edits.url ? { url: safeUrl(edits.url).toString() } : {}),
		...(edits.colors ? { colors: edits.colors.filter((c) => /^#[0-9a-f]{6}$/i.test(c)).slice(0, 3) } : {}),
		upiId: upiId || undefined,
		about: str(edits.about, 500),
		tone: str(edits.tone, 120),
		audience: str(edits.audience, 200),
		products: edits.products
			.slice(0, 20)
			.map((p) => ({ name: str(p.name, 80), price: str(p.price, 30) }))
			.filter((p) => p.name),
	};
	await env.DB.prepare('INSERT INTO troop_brand (app_id, user_id, profile, updated_at) VALUES (?1, ?2, ?3, ?4) ON CONFLICT(app_id) DO UPDATE SET profile = ?3, updated_at = ?4')
		.bind(site.id, userId, JSON.stringify(next), Date.now())
		.run();
	if (isBusinessId(site.id) && next.about) await setBusinessAbout(env, site.id, next.about);
	return next;
}

/** The profile as plain lines, for any teammate's prompt. Empty when nothing is known yet. */
export function brandFacts(brand: Brand | null, businessName = ''): string {
	if (!brand) return '';
	const products = brand.products.map((p) => (p.price ? `${p.name}: ${p.price}` : p.name)).join('; ');
	return [
		brand.about ? `About the business: ${brand.about}` : '',
		brand.audience ? `Who buys: ${brand.audience}` : '',
		brand.tone ? `How the brand talks: ${brand.tone}` : '',
		products ? `Products and prices: ${products}` : '',
		brand.url ? `Website: ${brand.url}` : '',
		brand.upiId ? `Payment: customers can pay by UPI to ${brand.upiId}. Tap-to-pay link for phones: ${upiLink(brand.upiId, businessName || 'Payment')}` : '',
	]
		.filter(Boolean)
		.join('\n');
}

/** Reads the business link (or, without one, the website description) and keeps what John needs to write in the brand's voice. */
export async function learnBrand(env: Env, userId: string, site: SiteInfo, link: string, about = ''): Promise<Brand> {
	await ensureTables(env);
	const own = await siteLink(env, userId, site.id);
	const url = safeUrl(link.trim() || own);
	const usesOwnSite = !isBusinessId(site.id) && url.toString().replace(/\/$/, '') === new URL(own).toString().replace(/\/$/, '');
	// The owner's own site is read from its project files: previews need a private token, so a web fetch cannot see them.
	let page: { text: string; colors: string[]; images: string[]; logo: string };
	if (usesOwnSite) {
		const files = await readSiteSource(env, site.id, PAGE_CHARS);
		page = { text: files.text, colors: brandColors(files.raw), images: [], logo: '' };
		if (page.text.length < 40) throw new Error(NO_CONTENT);
	} else {
		// The owner's own words stand in when the page cannot be opened or only draws itself in the browser.
		page = await readPage(env, url).catch((error: unknown) => {
			if (about.length >= 20) return { text: '', colors: [] as string[], images: [] as string[], logo: '' };
			throw error;
		});
		if (page.text.length < 40 && about.length < 20) throw new Error(NO_CONTENT);
	}
	const source = `${about ? `What the owner says about the business: ${about}\n\n` : ''}${page.text}\n\nWhat the owner told the website builder: ${site.title}. ${site.description ?? ''} ${site.originalPrompt}`.slice(0, PAGE_CHARS + 1200);
	const answer = await troopComplete(
		env,
		[
			{
				role: 'system',
				content:
					'You read a small business page and describe the business for its social media manager. Reply with JSON only: {"about": string (what they sell and what makes them different, 2 sentences), "tone": string (how the brand talks, 6 words), "audience": string (who buys), "products": [{"name": string, "price": string}]}. Use only facts found in the text. Leave price empty when it is not shown.',
			},
			{ role: 'user', content: `Business name: ${site.title}\n\nPage text:\n${source}` },
		],
		{ maxTokens: 900, temperature: 0.2 },
	);
	const raw = parseJsonObject(answer);
	if (!raw) throw new Error('John could not read that page. Try another link.');
	// Screenshots of the real website come first, then the pictures found on it.
	const shots = isBusinessId(site.id) && !usesOwnSite ? await captureScreenshots(env, site.id, url).catch(() => [] as string[]) : [];
	const brand = toBrand(raw, url.toString(), page.colors, { images: [...shots, ...page.images].slice(0, 12), logo: page.logo });
	brand.imagesVersion = IMAGES_VERSION;
	// Learning again rewrites what was read from the website, never the payment details the owner typed.
	const previousUpi = (await getBrand(env, userId, site.id))?.upiId;
	if (previousUpi) brand.upiId = previousUpi;
	await env.DB.prepare('INSERT INTO troop_brand (app_id, user_id, profile, updated_at) VALUES (?1, ?2, ?3, ?4) ON CONFLICT(app_id) DO UPDATE SET profile = ?3, updated_at = ?4')
		.bind(site.id, userId, JSON.stringify(brand), Date.now())
		.run();
	if (isBusinessId(site.id) && brand.about) await setBusinessAbout(env, site.id, brand.about);
	return brand;
}

export interface SitePicture {
	/** A picture from the business website as a data URL, or null when it has none to offer. */
	image: string | null;
	/** The website logo as a data URL, or null. */
	logo: string | null;
}

/** Re-reads the website's pictures for a brand learned before screenshots existed. Not shared between requests: a Worker cannot wait on work started by another request. */
async function refreshSiteImages(env: Env, siteId: string, brand: Brand): Promise<Brand> {
	const url = safeUrl(brand.url);
	const page = await readPage(env, url).catch(() => null);
	const shots = await captureScreenshots(env, siteId, url).catch((e: unknown) => {
		console.warn('site screenshots failed', e instanceof Error ? e.message : String(e));
		return [] as string[];
	});
	const next: Brand = { ...brand, images: [...shots, ...(page?.images ?? [])].slice(0, 12), logo: page?.logo || brand.logo || '', imagesVersion: IMAGES_VERSION };
	await env.DB.prepare('UPDATE troop_brand SET profile = ?2, updated_at = ?3 WHERE app_id = ?1').bind(siteId, JSON.stringify(next), Date.now()).run();
	return next;
}

/** Picks one of the website's own pictures or screenshots (the same one for the same `pick`) and the logo. */
export async function pickSitePicture(env: Env, userId: string, site: SiteInfo, pick?: number): Promise<SitePicture> {
	let brand = await getBrand(env, userId, site.id);
	if (!brand || !isBusinessId(site.id)) return { image: null, logo: null };
	if (brand.imagesVersion !== IMAGES_VERSION) brand = await refreshSiteImages(env, site.id, brand).catch(() => brand as Brand);
	const refs = brand.images ?? [];
	if (refs.length === 0) return { image: null, logo: null };
	const start = pick === undefined ? Math.floor(Math.random() * refs.length) : Math.abs(pick) % refs.length;
	// A picture that cannot be loaded is skipped for the next one.
	for (let i = 0; i < refs.length; i += 1) {
		const ref = refs[(start + i) % refs.length];
		const image = ref.startsWith(SHOT_PREFIX) ? await readSiteShot(env, ref).catch(() => null) : await fetchSiteImage(env, safeUrl(ref)).catch(() => null);
		if (!image) continue;
		const logo = brand.logo ? await fetchSiteImage(env, safeUrl(brand.logo)).catch(() => null) : null;
		return { image, logo };
	}
	return { image: null, logo: null };
}

function toItem(r: PlanRecord): PlanItem {
	const status: PlanStatus = r.post_status === 'posted' ? 'posted' : r.post_status === 'failed' ? 'failed' : r.status;
	return {
		id: r.id,
		appId: r.app_id,
		day: r.day,
		kind: r.kind,
		idea: r.idea,
		caption: r.caption,
		imagePrompt: r.image_prompt,
		overlay: r.overlay,
		...parseStoredShots(r.shots),
		cta: r.cta,
		status,
		scheduledAt: r.scheduled_at,
		error: r.post_error,
	};
}

/** Shots are stored as a bare list (older rows) or as {shots, style}. */
function parseStoredShots(stored: string): { shots: PlanShot[]; style: ReelStyle | null } {
	const parsed = JSON.parse(stored || '[]') as PlanShot[] | { shots?: PlanShot[]; style?: ReelStyle };
	if (Array.isArray(parsed)) return { shots: parsed, style: null };
	return { shots: parsed.shots ?? [], style: parsed.style ?? null };
}

function cleanShots(value: unknown, max: number): PlanShot[] {
	if (!Array.isArray(value)) return [];
	return value
		.filter((s): s is Record<string, unknown> => !!s && typeof s === 'object')
		.slice(0, max)
		.map((s, i) => ({ seconds: Math.max(2, Math.min(6, Math.round(Number(s.seconds) || 4))), text: str(s.text, 80), imagePrompt: str(s.imagePrompt, 300), camera: parseCamera(s.camera, i) }));
}

const REEL_FIELDS = '"shots": [{"seconds": 2-5, "text": string (the on-screen line, how a person talks, at most 7 words), "imagePrompt": string (one real photographable scene with a clear subject, no text in the picture), "camera": "push" | "pull" | "left" | "right"}] (4 or 5 shots, the last one is the payoff scene), "style": {"mood": "chill" | "upbeat" | "beat" | "desi" | "warm", "layout": "bold" | "subtitle" | "lowerthird" | "headline", "hook": string (the hook pattern used)}';

export async function listPlan(env: Env, userId: string, appId: string): Promise<PlanItem[]> {
	await ensureTables(env);
	const { results } = await env.DB
		.prepare(
			`SELECT p.*, m.scheduled_at AS scheduled_at, m.status AS post_status, m.error AS post_error
			 FROM troop_plan p LEFT JOIN meta_posts m ON m.id = p.post_id
			 WHERE p.user_id = ?1 AND p.app_id = ?2 ORDER BY p.day ASC, p.created_at ASC LIMIT 60`,
		)
		.bind(userId, appId)
		.all<PlanRecord>();
	return results.map(toItem);
}

const isoDay = (ms: number): string => new Date(ms).toISOString().slice(0, 10);

/** Plans a fresh month. Posts that were already approved or published stay; unapproved drafts are replaced. */
export async function planMonth(env: Env, userId: string, site: SiteInfo, brand: Brand, focus: string): Promise<PlanItem[]> {
	await ensureTables(env);
	const trends = await researchTrends(env, site.title, brand.about);
	const answer = await troopComplete(
		env,
		[
			{
				role: 'system',
				content: `You are John, the social media marketer for a small Indian business. Plan exactly ${POSTS_PER_MONTH} scroll-stopping Instagram posts for the next 27 days: about two thirds single pictures and one third short reels (10 to 15 seconds). Mix product posts, offers, behind the scenes, customer proof, tips and festive or seasonal moments. Write like the brand, plain and warm, with at most 4 hashtags in each caption.\n\n${VIRAL_REEL_RULES}\n\nReply with JSON only: {"posts": [{"dayOffset": number 1-27 ascending, "kind": "image" | "reel", "idea": string (one line), "caption": string, "imagePrompt": string (a vivid art-directed photo brief: one clear hero subject, a specific setting, lighting, colours and mood, premium magazine quality, no text in the picture), "overlay": string (a punchy headline of at most 5 words, for pictures), ${REEL_FIELDS} (reels only; for pictures use an empty shots list and no style), "cta": string (a 2 or 3 word action such as Order now, for every post)}]}`,
			},
			{
				role: 'user',
				content: `Business: ${site.title}\nAbout: ${brand.about}\nTone: ${brand.tone}\nAudience: ${brand.audience}\nProducts: ${brand.products.map((p) => `${p.name} ${p.price}`.trim()).join('; ') || 'not listed'}\nFocus this month: ${focus || 'steady growth and more enquiries'}${trends ? `\n\nWhat is trending right now (use these formats, hooks and moments where they fit the brand):\n${trends}` : ''}`,
			},
		],
		{ maxTokens: 6000, temperature: 0.7 },
	);
	const raw = parseJsonObject(answer);
	const posts = raw && Array.isArray(raw.posts) ? raw.posts.filter((p): p is Record<string, unknown> => !!p && typeof p === 'object') : [];
	if (posts.length === 0) throw new Error('John could not plan the month. Please try again.');

	const now = Date.now();
	const statements = [env.DB.prepare("DELETE FROM troop_plan WHERE user_id = ?1 AND app_id = ?2 AND status IN ('draft', 'skipped')").bind(userId, site.id)];
	for (const [index, p] of posts.slice(0, POSTS_PER_MONTH).entries()) {
		const kind = p.kind === 'reel' ? 'reel' : 'image';
		const offset = Math.max(1, Math.min(27, Math.round(Number(p.dayOffset) || 1)));
		const shots = cleanShots(p.shots, 5);
		const style = parseReelStyle(p.style, index);
		if (kind === 'reel' && shots.length === 0) continue;
		statements.push(
			env.DB.prepare(
				'INSERT INTO troop_plan (id, user_id, app_id, day, kind, idea, caption, image_prompt, overlay, shots, cta, status, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, \'draft\', ?12)',
			).bind(crypto.randomUUID(), userId, site.id, isoDay(now + offset * DAY_MS), kind, str(p.idea, 200), str(p.caption, 1500), str(p.imagePrompt, 400), str(p.overlay, 60), JSON.stringify(kind === 'reel' ? { shots, style } : []), str(p.cta, 60), now),
		);
	}
	await env.DB.batch(statements);
	return listPlan(env, userId, site.id);
}

export interface PlanEdit {
	caption?: string;
	day?: string;
	skip?: boolean;
}

export async function editPlanItem(env: Env, userId: string, id: string, edit: PlanEdit): Promise<void> {
	await ensureTables(env);
	if (edit.skip !== undefined) {
		await env.DB.prepare("UPDATE troop_plan SET status = ?3 WHERE id = ?1 AND user_id = ?2 AND status IN ('draft', 'skipped')").bind(id, userId, edit.skip ? 'skipped' : 'draft').run();
	}
	if (edit.caption !== undefined) {
		await env.DB.prepare("UPDATE troop_plan SET caption = ?3 WHERE id = ?1 AND user_id = ?2 AND status IN ('draft', 'skipped')").bind(id, userId, edit.caption.trim().slice(0, 2200)).run();
	}
	if (edit.day !== undefined && /^\d{4}-\d{2}-\d{2}$/.test(edit.day)) {
		await env.DB.prepare("UPDATE troop_plan SET day = ?3 WHERE id = ?1 AND user_id = ?2 AND status IN ('draft', 'skipped')").bind(id, userId, edit.day).run();
	}
}

/** Rewrites one draft post around the owner's instruction, keeping its day and kind. */
export async function remakePlanItem(env: Env, userId: string, site: SiteInfo, brand: Brand, id: string, instruction: string): Promise<PlanItem> {
	await ensureTables(env);
	const current = (await listPlan(env, userId, site.id)).find((i) => i.id === id);
	if (!current || (current.status !== 'draft' && current.status !== 'skipped')) throw new Error('This post was already handled');
	const note = instruction.trim().slice(0, 400);
	if (!note) throw new Error('Tell John what to change first');
	const reel = current.kind === 'reel';
	const answer = await troopComplete(
		env,
		[
			{
				role: 'system',
				content: `You are John, the social media marketer for a small Indian business. The owner wants one Instagram ${reel ? 'reel' : 'post'} remade. Follow their instruction first, keep the brand voice plain and warm, and use at most 4 hashtags in the caption.\n\n${reel ? `${VIRAL_REEL_RULES}\n\n` : ''}Reply with JSON only: {"idea": string (one line), "caption": string, "imagePrompt": string (a vivid art-directed photo brief: one clear hero subject, a specific setting, lighting, colours and mood, no text in the picture), "overlay": string (a punchy headline of at most 5 words), ${reel ? REEL_FIELDS : '"shots": []'}, "cta": string (a 2 or 3 word action)}`,
			},
			{
				role: 'user',
				content: `Business: ${site.title}\nAbout: ${brand.about}\nTone: ${brand.tone}\nAudience: ${brand.audience}\nProducts: ${brand.products.map((p) => `${p.name} ${p.price}`.trim()).join('; ') || 'not listed'}\n\nCurrent idea: ${current.idea}\nCurrent caption: ${current.caption}${reel ? `\nCurrent shots: ${current.shots.map((s) => s.text).join(' | ')}` : ''}\n\nOwner's instruction: ${note}`,
			},
		],
		{ maxTokens: 2500, temperature: 0.8 },
	);
	const raw = parseJsonObject(answer);
	if (!raw) throw new Error('John could not remake that. Please try again.');
	const shots = reel ? cleanShots(raw.shots, 5) : [];
	if (reel && shots.length === 0) throw new Error('John could not remake that. Please try again.');
	const style = reel ? parseReelStyle(raw.style, Math.floor(Math.random() * 1000)) : null;
	await env.DB
		.prepare("UPDATE troop_plan SET idea = ?3, caption = ?4, image_prompt = ?5, overlay = ?6, shots = ?7, cta = ?8, status = 'draft' WHERE id = ?1 AND user_id = ?2 AND status IN ('draft', 'skipped')")
		.bind(
			id,
			userId,
			str(raw.idea, 200) || current.idea,
			str(raw.caption, 1500) || current.caption,
			str(raw.imagePrompt, 400) || current.imagePrompt,
			str(raw.overlay, 60) || current.overlay,
			JSON.stringify(reel ? { shots, style } : []),
			str(raw.cta, 60) || current.cta,
		)
		.run();
	const updated = (await listPlan(env, userId, site.id)).find((i) => i.id === id);
	if (!updated) throw new Error('Could not load the remade post');
	return updated;
}

export interface PlanApproval {
	message: string;
	image?: string;
	video?: string;
	target: MetaTarget;
}

/** Approving schedules the post: it goes out on the planned day, at 9:30 in the morning India time, or a few minutes from now for a day already here. */
export async function approvePlanItem(env: Env, userId: string, id: string, input: PlanApproval): Promise<PlanItem> {
	await ensureTables(env);
	const row = await env.DB.prepare("SELECT app_id, day, kind FROM troop_plan WHERE id = ?1 AND user_id = ?2 AND status = 'draft'").bind(id, userId).first<{ app_id: string; day: string; kind: string }>();
	if (!row) throw new Error('This post was already handled');
	if (row.kind === 'reel' ? !input.video : !input.image) throw new Error(row.kind === 'reel' ? 'Make the video first' : 'Make the picture first');
	const mediaKind = row.kind === 'reel' ? 'reel' : 'picture';
	if (!(await canAffordMedia(env, userId, mediaKind))) throw new Error(`Your monthly ${mediaKind}s are used up. Top up credits to schedule another.`);
	const planned = Date.parse(`${row.day}T00:00:00Z`) + PUBLISH_HOUR_UTC * 60 * 60 * 1000 + 30 * 60 * 1000;
	const scheduleAt = Math.max(planned, Date.now() + MIN_LEAD_MS);
	const post = await createPost(env, userId, {
		appId: row.app_id,
		message: input.message,
		image: row.kind === 'image' ? input.image : undefined,
		video: row.kind === 'reel' ? input.video : undefined,
		target: input.target,
		scheduleAt,
	});
	await chargeMedia(env, userId, mediaKind);
	await env.DB.prepare("UPDATE troop_plan SET status = 'approved', post_id = ?3, caption = ?4 WHERE id = ?1 AND user_id = ?2").bind(id, userId, post.id, input.message.trim()).run();
	const items = await listPlan(env, userId, row.app_id);
	const item = items.find((i) => i.id === id);
	if (!item) throw new Error('Could not load the scheduled post');
	return item;
}

export interface WrittenCaption {
	caption: string;
	headline: string;
	cta: string;
}

/** John's caption for a picture or video the owner uploaded. */
export async function writeCaption(env: Env, site: SiteInfo, brand: Brand | null, note: string): Promise<WrittenCaption> {
	const answer = await troopComplete(
		env,
		[
			{
				role: 'system',
				content:
					'You are John, the social media marketer for a small Indian business. The owner uploaded their own photo or video. Write for Instagram and Facebook. Reply with JSON only: {"caption": string (2 to 4 short lines, plain and warm, at most 4 hashtags), "headline": string (at most 5 words, for text on the picture), "cta": string (2 or 3 words, such as Order now)}.',
			},
			{
				role: 'user',
				content: `Business: ${site.title}\nAbout: ${brand?.about ?? site.description ?? ''}\nTone: ${brand?.tone ?? 'friendly'}\nWhat the owner says about this upload: ${note.trim().slice(0, 400) || 'nothing, so keep it general'}`,
			},
		],
		{ maxTokens: 500, temperature: 0.7 },
	);
	const raw = parseJsonObject(answer);
	const caption = raw ? str(raw.caption, 1800) : '';
	if (!caption) throw new Error('John could not write that. Please try again.');
	return { caption, headline: str(raw?.headline, 60), cta: str(raw?.cta, 30) };
}
