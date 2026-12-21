import { fontStack } from './brand-fonts';

/**
 * Turns a drawn logo into a usable logo: the white background taken out, trimmed to the mark,
 * and set beside the business name in a real font, so the name is always spelled right.
 */

export type LockupLayout = 'side' | 'stack' | 'badge' | 'mark';
export type LockupBackground = 'clear' | 'light' | 'dark';

export interface LockupInput {
	symbol: HTMLCanvasElement;
	name: string;
	tagline: string;
	font: string;
	color: string;
	accent: string;
	layout: LockupLayout;
	background: LockupBackground;
}

export function loadImage(src: string): Promise<HTMLImageElement> {
	return new Promise((resolve, reject) => {
		const img = new Image();
		img.crossOrigin = 'anonymous';
		img.onload = () => resolve(img);
		img.onerror = () => reject(new Error('That picture could not be opened'));
		img.src = src;
	});
}

/**
 * Removes the plain background around a logo: pixels connected to the edge that are close to the
 * edge colour become transparent, with a soft edge so curves stay smooth. Then trims to the mark.
 */
export function cutOut(img: HTMLImageElement | HTMLCanvasElement, tolerance = 34): HTMLCanvasElement {
	const w = img.width;
	const h = img.height;
	const canvas = document.createElement('canvas');
	canvas.width = w;
	canvas.height = h;
	const ctx = canvas.getContext('2d', { willReadFrequently: true });
	if (!ctx) return canvas;
	ctx.drawImage(img, 0, 0);
	const data = ctx.getImageData(0, 0, w, h);
	const px = data.data;
	const at = (x: number, y: number) => (y * w + x) * 4;
	const corners = [at(0, 0), at(w - 1, 0), at(0, h - 1), at(w - 1, h - 1)];
	const bg = [0, 1, 2].map((c) => corners.reduce((s, i) => s + px[i + c], 0) / 4);
	const dist = (i: number) => Math.max(Math.abs(px[i] - bg[0]), Math.abs(px[i + 1] - bg[1]), Math.abs(px[i + 2] - bg[2]));

	const seen = new Uint8Array(w * h);
	const stack: number[] = [];
	for (let x = 0; x < w; x++) stack.push(x, (h - 1) * w + x);
	for (let y = 0; y < h; y++) stack.push(y * w, y * w + w - 1);
	while (stack.length) {
		const p = stack.pop() as number;
		if (seen[p]) continue;
		const i = p * 4;
		const d = dist(i);
		if (d > tolerance * 2) continue;
		seen[p] = 1;
		// Close to the background: clear. A little further: partly clear, for a smooth edge.
		px[i + 3] = d <= tolerance ? 0 : Math.round(255 * ((d - tolerance) / tolerance));
		if (d > tolerance) continue;
		const x = p % w;
		const y = (p - x) / w;
		if (x > 0) stack.push(p - 1);
		if (x < w - 1) stack.push(p + 1);
		if (y > 0) stack.push(p - w);
		if (y < h - 1) stack.push(p + w);
	}
	ctx.putImageData(data, 0, 0);
	return trim(canvas);
}

/** Crops a transparent canvas to what is drawn on it, with a little breathing room. */
export function trim(canvas: HTMLCanvasElement): HTMLCanvasElement {
	const ctx = canvas.getContext('2d', { willReadFrequently: true });
	if (!ctx) return canvas;
	const { width: w, height: h } = canvas;
	const px = ctx.getImageData(0, 0, w, h).data;
	let x0 = w;
	let y0 = h;
	let x1 = -1;
	let y1 = -1;
	for (let y = 0; y < h; y++) {
		for (let x = 0; x < w; x++) {
			if (px[(y * w + x) * 4 + 3] > 16) {
				if (x < x0) x0 = x;
				if (x > x1) x1 = x;
				if (y < y0) y0 = y;
				if (y > y1) y1 = y;
			}
		}
	}
	if (x1 < 0) return canvas;
	const pad = Math.round(Math.max(x1 - x0, y1 - y0) * 0.04);
	const out = document.createElement('canvas');
	out.width = x1 - x0 + 1 + pad * 2;
	out.height = y1 - y0 + 1 + pad * 2;
	out.getContext('2d')?.drawImage(canvas, x0, y0, x1 - x0 + 1, y1 - y0 + 1, pad, pad, x1 - x0 + 1, y1 - y0 + 1);
	return out;
}

/** The logo's main colours, strongest first, ignoring near-white, near-grey and see-through pixels. */
export function logoColours(canvas: HTMLCanvasElement, count = 3): string[] {
	const ctx = canvas.getContext('2d', { willReadFrequently: true });
	if (!ctx) return [];
	const px = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
	const buckets = new Map<number, { n: number; r: number; g: number; b: number }>();
	const step = Math.max(1, Math.floor(px.length / 4 / 40000));
	for (let i = 0; i < px.length; i += 4 * step) {
		if (px[i + 3] < 200) continue;
		const r = px[i];
		const g = px[i + 1];
		const b = px[i + 2];
		const max = Math.max(r, g, b);
		const min = Math.min(r, g, b);
		if (max > 240 && min > 230) continue;
		const key = ((r >> 5) << 6) | ((g >> 5) << 3) | (b >> 5);
		const bucket = buckets.get(key) ?? { n: 0, r: 0, g: 0, b: 0 };
		bucket.n += 1;
		bucket.r += r;
		bucket.g += g;
		bucket.b += b;
		buckets.set(key, bucket);
	}
	const hex = (v: number) => Math.round(v).toString(16).padStart(2, '0');
	return [...buckets.values()]
		.sort((a, b) => b.n - a.n)
		.slice(0, count)
		.map((c) => `#${hex(c.r / c.n)}${hex(c.g / c.n)}${hex(c.b / c.n)}`);
}

/** The mark recoloured to one colour, for one-colour printing, stamps and dark backgrounds. */
export function recolour(canvas: HTMLCanvasElement, colour: string): HTMLCanvasElement {
	const out = document.createElement('canvas');
	out.width = canvas.width;
	out.height = canvas.height;
	const ctx = out.getContext('2d');
	if (!ctx) return out;
	ctx.drawImage(canvas, 0, 0);
	ctx.globalCompositeOperation = 'source-in';
	ctx.fillStyle = colour;
	ctx.fillRect(0, 0, out.width, out.height);
	return out;
}

/** Sets the mark and the name together at print size (2000 px on the long side). */
export function composeLockup(input: LockupInput): HTMLCanvasElement {
	const family = fontStack(input.font);
	const canvas = document.createElement('canvas');
	const ctx = canvas.getContext('2d');
	if (!ctx) return canvas;
	const name = input.name.trim();
	const tagline = input.tagline.trim();
	const textColour = input.background === 'dark' ? '#ffffff' : input.color;
	const symbol = input.symbol;

	const measure = (text: string, weight: number, size: number) => {
		ctx.font = `${weight} ${size}px ${family}`;
		return ctx.measureText(text).width;
	};

	let W = 2000;
	let H = 2000;
	if (input.layout === 'side') {
		const markH = 520;
		const markW = (symbol.width / symbol.height) * markH;
		const nameSize = 300;
		const nameW = measure(name, 700, nameSize);
		const tagSize = 92;
		const tagW = tagline ? measure(tagline, 500, tagSize) : 0;
		W = Math.round(markW + 110 + Math.max(nameW, tagW) + 240);
		H = 800;
		canvas.width = W;
		canvas.height = H;
		paintBackground(ctx, W, H, input.background);
		ctx.drawImage(symbol, 120, (H - markH) / 2, markW, markH);
		ctx.fillStyle = textColour;
		ctx.textBaseline = 'alphabetic';
		ctx.font = `700 ${nameSize}px ${family}`;
		const nx = 120 + markW + 110;
		ctx.fillText(name, nx, tagline ? H / 2 + 60 : H / 2 + nameSize * 0.36);
		if (tagline) {
			ctx.font = `500 ${tagSize}px ${family}`;
			ctx.fillStyle = input.background === 'dark' ? 'rgba(255,255,255,0.75)' : input.accent;
			ctx.fillText(tagline, nx + 6, H / 2 + 60 + tagSize * 1.5);
		}
		return canvas;
	}

	canvas.width = W;
	canvas.height = H;
	paintBackground(ctx, W, H, input.background);
	ctx.textAlign = 'center';
	ctx.textBaseline = 'alphabetic';

	if (input.layout === 'mark') {
		const s = Math.min(1400 / symbol.width, 1400 / symbol.height);
		ctx.drawImage(symbol, (W - symbol.width * s) / 2, (H - symbol.height * s) / 2, symbol.width * s, symbol.height * s);
		return canvas;
	}

	if (input.layout === 'badge') {
		const r = 860;
		ctx.fillStyle = input.background === 'dark' ? '#ffffff' : input.color;
		ctx.beginPath();
		ctx.arc(W / 2, H / 2, r, 0, Math.PI * 2);
		ctx.fill();
		ctx.strokeStyle = input.accent;
		ctx.lineWidth = 26;
		ctx.beginPath();
		ctx.arc(W / 2, H / 2, r - 60, 0, Math.PI * 2);
		ctx.stroke();
		const inner = input.background === 'dark' ? input.color : '#ffffff';
		const mark = recolour(symbol, inner);
		const ms = Math.min(700 / mark.width, 600 / mark.height);
		ctx.drawImage(mark, (W - mark.width * ms) / 2, H / 2 - 520, mark.width * ms, mark.height * ms);
		ctx.fillStyle = inner;
		let size = 210;
		while (measure(name.toUpperCase(), 800, size) > 1250 && size > 80) size -= 6;
		ctx.font = `800 ${size}px ${family}`;
		ctx.fillText(name.toUpperCase(), W / 2, H / 2 + 300);
		if (tagline) {
			let ts = 84;
			while (measure(tagline, 500, ts) > 1100 && ts > 40) ts -= 4;
			ctx.font = `500 ${ts}px ${family}`;
			ctx.fillText(tagline, W / 2, H / 2 + 300 + ts * 1.6);
		}
		return canvas;
	}

	// Stacked: the mark above the name.
	const ms = Math.min(900 / symbol.width, 820 / symbol.height);
	const mh = symbol.height * ms;
	ctx.drawImage(symbol, (W - symbol.width * ms) / 2, 300, symbol.width * ms, mh);
	let size = 270;
	while (measure(name, 700, size) > 1700 && size > 90) size -= 6;
	ctx.fillStyle = textColour;
	ctx.font = `700 ${size}px ${family}`;
	ctx.fillText(name, W / 2, 300 + mh + 140 + size * 0.75);
	if (tagline) {
		let ts = 96;
		while (measure(tagline, 500, ts) > 1600 && ts > 40) ts -= 4;
		ctx.font = `500 ${ts}px ${family}`;
		ctx.fillStyle = input.background === 'dark' ? 'rgba(255,255,255,0.75)' : input.accent;
		ctx.fillText(tagline, W / 2, 300 + mh + 140 + size * 0.75 + ts * 1.7);
	}
	return trimTo(canvas, input.background);
}

function paintBackground(ctx: CanvasRenderingContext2D, w: number, h: number, bg: LockupBackground) {
	if (bg === 'clear') return;
	ctx.fillStyle = bg === 'dark' ? '#111418' : '#ffffff';
	ctx.fillRect(0, 0, w, h);
}

/** Transparent lockups are trimmed to their content; filled ones keep their square. */
function trimTo(canvas: HTMLCanvasElement, bg: LockupBackground): HTMLCanvasElement {
	return bg === 'clear' ? trim(canvas) : canvas;
}
