// Finds the pictures and logo a business already shows on its website, and takes screenshots of its pages, so John can build posts and ads from them.
import puppeteer from '@cloudflare/puppeteer';

const MAX_IMAGES = 12;
const MAX_SHOTS = 4;
const SHOT_WIDTH = 1080;
const SHOT_HEIGHT = 1350;
const SHOT_TTL_SECONDS = 60 * 24 * 60 * 60;
const LOGO_LIKE = /(logo|favicon|icon|brandmark|wordmark)/i;
export const SHOT_PREFIX = 'shot:';
const MAX_BYTES = 5 * 1024 * 1024;
const PICTURE = /\.(jpe?g|png|webp)(\?|#|$)/i;
const SKIP = /(sprite|favicon|icon|avatar|pixel|tracking|placeholder|blank|spacer|badge|flag|emoji|payment|loader|footer|sketch|background|bg-)/i;
const MIN_SIDE = 140;

export interface SiteImages {
	/** Pictures to build posts from, best first. */
	images: string[];
	/** The logo, or an empty string when none was found. */
	logo: string;
}

function resolve(raw: string | undefined, base: URL): string | null {
	if (!raw) return null;
	try {
		const url = new URL(raw.trim().split(/\s+/)[0], base);
		return url.protocol === 'https:' ? url.toString() : null;
	} catch {
		return null;
	}
}

function attr(tag: string, name: string): string {
	return new RegExp(`${name}\\s*=\\s*["']([^"']*)["']`, 'i').exec(tag)?.[1] ?? '';
}

/** Largest candidate in an srcset list. */
function bestFromSrcset(srcset: string): string {
	const parts = srcset.split(',').map((p) => p.trim().split(/\s+/));
	parts.sort((a, b) => (parseInt(b[1] ?? '0', 10) || 0) - (parseInt(a[1] ?? '0', 10) || 0));
	return parts[0]?.[0] ?? '';
}

function tooSmall(tag: string): boolean {
	const w = parseInt(attr(tag, 'width'), 10);
	const h = parseInt(attr(tag, 'height'), 10);
	return (Number.isFinite(w) && w < MIN_SIDE) || (Number.isFinite(h) && h < MIN_SIDE);
}

export function findSiteImages(html: string, base: URL): SiteImages {
	const images: string[] = [];
	let logo = '';
	const add = (list: string[], raw: string | undefined, requirePicture: boolean) => {
		const url = resolve(raw, base);
		if (!url || list.includes(url)) return;
		if (requirePicture && !PICTURE.test(url)) return;
		list.push(url);
	};

	for (const m of html.matchAll(/<meta[^>]+(?:property|name)=["'](?:og:image|twitter:image)["'][^>]*>/gi)) {
		const url = resolve(attr(m[0], 'content'), base);
		if (!url) continue;
		// A share image that is only the logo is kept as the logo, not as a picture to build posts from.
		if (LOGO_LIKE.test(url)) logo = logo || url;
		else add(images, url, false);
	}

	for (const m of html.matchAll(/<img\b[^>]*>/gi)) {
		const tag = m[0];
		const src = attr(tag, 'data-src') || attr(tag, 'data-lazy-src') || bestFromSrcset(attr(tag, 'srcset') || attr(tag, 'data-srcset')) || attr(tag, 'src');
		const marker = `${src} ${attr(tag, 'alt')} ${attr(tag, 'class')} ${attr(tag, 'id')}`;
		if (/logo/i.test(marker)) {
			if (!logo && /\.(png|jpe?g|webp)(\?|#|$)/i.test(src)) logo = resolve(src, base) ?? '';
			continue;
		}
		if (SKIP.test(marker) || tooSmall(tag)) continue;
		add(images, src, true);
	}

	for (const m of html.matchAll(/<source\b[^>]*srcset=["']([^"']+)["']/gi)) add(images, bestFromSrcset(m[1]), true);
	for (const m of html.matchAll(/url\((["']?)([^)"']+)\1\)/gi)) if (!SKIP.test(m[2]) && !LOGO_LIKE.test(m[2])) add(images, m[2], true);

	if (!logo) {
		const touch = /<link[^>]+rel=["'][^"']*apple-touch-icon[^"']*["'][^>]*>/i.exec(html);
		if (touch) logo = resolve(attr(touch[0], 'href'), base) ?? '';
	}
	return { images: images.filter((u) => !SKIP.test(u) && !LOGO_LIKE.test(u)).slice(0, MAX_IMAGES), logo };
}

function toBase64(bytes: Uint8Array): string {
	let binary = '';
	const chunk = 0x8000;
	for (let i = 0; i < bytes.length; i += chunk) binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
	return btoa(binary);
}

/** Downloads one picture as a data URL. The caller has already checked that the address is public. Returns null when it cannot be used. */
export async function fetchSiteImage(env: Env, url: URL): Promise<string | null> {
	const own = env.CUSTOM_DOMAIN;
	const isOwnHost = !!own && (url.hostname === own || url.hostname === `www.${own}`);
	try {
		const res = isOwnHost
			? await env.ASSETS.fetch(new Request(url.toString()))
			: await fetch(url.toString(), { headers: { accept: 'image/*', 'user-agent': 'Mozilla/5.0 (compatible; AlwaysBroBot/1.0)' }, redirect: 'follow', signal: AbortSignal.timeout(10_000) });
		const type = (res.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase();
		if (!res.ok || !/^image\/(jpeg|png|webp)$/.test(type)) return null;
		const bytes = new Uint8Array(await res.arrayBuffer());
		if (bytes.byteLength < 4000 || bytes.byteLength > MAX_BYTES) return null;
		return `data:${type};base64,${toBase64(bytes)}`;
	} catch {
		return null;
	}
}

async function fetchText(env: Env, url: URL): Promise<string> {
	const own = env.CUSTOM_DOMAIN;
	const isOwnHost = !!own && (url.hostname === own || url.hostname === `www.${own}`);
	const res = isOwnHost ? await env.ASSETS.fetch(new Request(url.toString())) : await fetch(url.toString(), { signal: AbortSignal.timeout(10_000) });
	return res.ok ? (await res.text()).slice(0, 1_500_000) : '';
}

/** Pictures named inside the page's scripts: sites that draw themselves in the browser list their images there, not in the HTML. */
export async function findBundleImages(env: Env, html: string, base: URL): Promise<string[]> {
	const scripts = new Set<string>();
	for (const m of html.matchAll(/<script\b[^>]*\bsrc=["']([^"']+)["']/gi)) scripts.add(m[1]);
	for (const m of html.matchAll(/<link\b[^>]*rel=["']modulepreload["'][^>]*href=["']([^"']+)["']/gi)) scripts.add(m[1]);
	const found: string[] = [];
	for (const raw of [...scripts].slice(0, 8)) {
		const url = resolve(raw, base);
		if (!url || new URL(url).host !== base.host) continue;
		const code = await fetchText(env, new URL(url)).catch(() => '');
		for (const m of code.matchAll(/["'`]((?:\/|\.\/)?[\w@%.\/-]+\.(?:png|jpe?g|webp))["'`]/gi)) {
			const picture = resolve(m[1].startsWith('./') ? m[1].slice(1) : m[1].startsWith('/') ? m[1] : `/${m[1]}`, base);
			if (picture && !found.includes(picture) && !SKIP.test(picture) && !LOGO_LIKE.test(picture) && !/-face\./i.test(picture)) found.push(picture);
		}
	}
	return found.slice(0, MAX_IMAGES);
}

// Page scripts are passed as text so no browser types are needed in the Worker.
const CLOSE_POPUPS = `(() => { const b = [...document.querySelectorAll('button,a,[role=button]')].find((e) => /^(skip|close|got it|accept all|accept|no thanks|maybe later)$/i.test((e.textContent || '').trim())); if (b) b.click(); })()`;

/** Marks the element that scrolls the page (sites that fill the screen scroll an inner box, not the window) and returns its full height. */
const FIND_SCROLLER = `(() => { let best = null; let extra = document.documentElement.scrollHeight - window.innerHeight; for (const el of document.querySelectorAll('*')) { const d = el.scrollHeight - el.clientHeight; if (d > extra + 50 && /(auto|scroll)/.test(getComputedStyle(el).overflowY)) { best = el; extra = d; } } if (best) best.setAttribute('data-shot-scroll', '1'); return (best || document.documentElement).scrollHeight; })()`;

const scrollScript = (y: number): string => `(() => { const el = document.querySelector('[data-shot-scroll]'); (el || window).scrollTo(0, ${y}); })()`;

/** Screenshots a few screens of the page. They are stored and returned as `shot:` references. */
export async function captureScreenshots(env: Env, ownerKey: string, url: URL): Promise<string[]> {
	const browser = await puppeteer.launch(env.BROWSER as unknown as Parameters<typeof puppeteer.launch>[0]);
	const refs: string[] = [];
	try {
		const page = await browser.newPage();
		await page.setViewport({ width: SHOT_WIDTH, height: SHOT_HEIGHT, deviceScaleFactor: 1 });
		await page.goto(url.toString(), { waitUntil: 'networkidle2', timeout: 25_000 });
		await new Promise((resolveWait) => setTimeout(resolveWait, 1500));
		await page.evaluate(CLOSE_POPUPS);
		await new Promise((resolveWait) => setTimeout(resolveWait, 800));
		const total = Number(await page.evaluate(FIND_SCROLLER));
		for (let i = 0; i < MAX_SHOTS && i * SHOT_HEIGHT < total; i += 1) {
			await page.evaluate(scrollScript(i * SHOT_HEIGHT));
			await new Promise((resolveWait) => setTimeout(resolveWait, 700));
			const bytes = (await page.screenshot({ type: 'jpeg', quality: 82 })) as Uint8Array;
			const key = `${SHOT_PREFIX}${ownerKey}:${i}`;
			await env.VibecoderStore.put(`site-${key}`, bytes, { expirationTtl: SHOT_TTL_SECONDS });
			refs.push(key);
		}
	} finally {
		await browser.close().catch(() => undefined);
	}
	return refs;
}

/** A stored screenshot as a data URL, or null when it has expired. */
export async function readSiteShot(env: Env, ref: string): Promise<string | null> {
	const bytes = await env.VibecoderStore.get(`site-${ref}`, 'arrayBuffer');
	return bytes ? `data:image/jpeg;base64,${toBase64(new Uint8Array(bytes))}` : null;
}
