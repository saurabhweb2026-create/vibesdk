// Finds the pictures and logo a business already shows on its website, so John can build posts and ads from them.

const MAX_IMAGES = 10;
const MAX_BYTES = 5 * 1024 * 1024;
const PICTURE = /\.(jpe?g|png|webp)(\?|#|$)/i;
const SKIP = /(sprite|favicon|icon|avatar|pixel|tracking|placeholder|blank|spacer|badge|flag|emoji|payment|loader)/i;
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

	for (const m of html.matchAll(/<meta[^>]+(?:property|name)=["'](?:og:image|twitter:image)["'][^>]*>/gi)) add(images, attr(m[0], 'content'), false);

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
	for (const m of html.matchAll(/url\((["']?)([^)"']+)\1\)/gi)) if (!SKIP.test(m[2])) add(images, m[2], true);

	if (!logo) {
		const touch = /<link[^>]+rel=["'][^"']*apple-touch-icon[^"']*["'][^>]*>/i.exec(html);
		if (touch) logo = resolve(attr(touch[0], 'href'), base) ?? '';
	}
	return { images: images.filter((u) => !SKIP.test(u)).slice(0, MAX_IMAGES), logo };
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
