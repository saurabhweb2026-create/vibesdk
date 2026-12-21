/**
 * Pulls the photos out of a PDF catalog in the browser, so product pictures reach Jack as real images.
 * Handles JPEG photos (most catalogs) and Flate-compressed 8-bit pictures, with their transparency masks.
 */

const MIN_SIDE = 180;
const MIN_AREA = 32_000;
const MAX_RATIO = 5;
const MAX_PHOTOS = 40;

interface ImageObject {
	num: number;
	width: number;
	height: number;
	bits: number;
	filters: string[];
	predictor: number;
	smask: number | null;
	colorSpace: string;
	data: Uint8Array;
}

const latin1 = new TextDecoder('latin1');

function numberIn(dict: string, key: string): number | null {
	const m = dict.match(new RegExp(`/${key}\\s+(\\d+)(?!\\s+\\d+\\s+R)`));
	return m ? Number(m[1]) : null;
}

function filtersIn(dict: string): string[] {
	const arr = dict.match(/\/Filter\s*\[([^\]]*)\]/);
	if (arr) return Array.from(arr[1].matchAll(/\/(\w+)/g), (m) => m[1]);
	const one = dict.match(/\/Filter\s*\/(\w+)/);
	return one ? [one[1]] : [];
}

function streamAt(bytes: Uint8Array, text: string, dictEnd: number, dict: string): Uint8Array | null {
	const kw = text.indexOf('stream', dictEnd);
	if (kw === -1 || kw - dictEnd > 64) return null;
	let start = kw + 6;
	if (text[start] === '\r') start++;
	if (text[start] === '\n') start++;
	const length = numberIn(dict, 'Length');
	if (length && start + length <= bytes.length && text.startsWith('endstream', text.indexOf('e', start + length))) {
		return bytes.subarray(start, start + length);
	}
	const end = text.indexOf('endstream', start);
	if (end === -1) return null;
	let stop = end;
	while (stop > start && (text[stop - 1] === '\n' || text[stop - 1] === '\r')) stop--;
	return bytes.subarray(start, stop);
}

/** Every image object in the file, keyed by object number. */
function findImages(bytes: Uint8Array): Map<number, ImageObject> {
	const text = latin1.decode(bytes);
	const found = new Map<number, ImageObject>();
	const objects = /(\d+)\s+\d+\s+obj\s*<</g;
	let m: RegExpExecArray | null;
	while ((m = objects.exec(text))) {
		const dictStart = m.index + m[0].length - 2;
		const kw = text.indexOf('stream', dictStart);
		const endobj = text.indexOf('endobj', dictStart);
		if (kw === -1 || (endobj !== -1 && endobj < kw)) continue;
		const dict = text.slice(dictStart, kw);
		if (!/\/Subtype\s*\/Image/.test(dict) || /\/ImageMask\s+true/.test(dict)) continue;
		const width = numberIn(dict, 'Width') ?? 0;
		const height = numberIn(dict, 'Height') ?? 0;
		const data = streamAt(bytes, text, kw - 1, dict);
		if (!data || !width || !height) continue;
		const smask = dict.match(/\/SMask\s+(\d+)\s+\d+\s+R/);
		const cs = dict.match(/\/ColorSpace\s*(\/\w+|\[\s*\/\w+)/);
		found.set(Number(m[1]), {
			num: Number(m[1]),
			width,
			height,
			bits: numberIn(dict, 'BitsPerComponent') ?? 8,
			filters: filtersIn(dict),
			predictor: numberIn(dict, 'Predictor') ?? 1,
			smask: smask ? Number(smask[1]) : null,
			colorSpace: cs ? cs[1].replace(/[[\s]/g, '') : '',
			data,
		});
		const after = text.indexOf('endstream', kw);
		objects.lastIndex = after === -1 ? kw : after;
	}
	return found;
}

async function inflate(data: Uint8Array): Promise<Uint8Array> {
	const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate'));
	return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** Undoes PNG row filters (Predictor 10 to 15). */
function unpredict(raw: Uint8Array, width: number, height: number, channels: number): Uint8Array {
	const row = width * channels;
	const out = new Uint8Array(row * height);
	for (let y = 0; y < height; y++) {
		const type = raw[y * (row + 1)];
		const src = y * (row + 1) + 1;
		const dst = y * row;
		for (let x = 0; x < row; x++) {
			const a = x >= channels ? out[dst + x - channels] : 0;
			const b = y > 0 ? out[dst - row + x] : 0;
			const c = x >= channels && y > 0 ? out[dst - row + x - channels] : 0;
			const v = raw[src + x];
			let p = 0;
			if (type === 1) p = a;
			else if (type === 2) p = b;
			else if (type === 3) p = (a + b) >> 1;
			else if (type === 4) {
				const pa = Math.abs(b - c), pb = Math.abs(a - c), pc = Math.abs(a + b - 2 * c);
				p = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
			}
			out[dst + x] = (v + p) & 255;
		}
	}
	return out;
}

function ascii85(data: Uint8Array): Uint8Array {
	const out: number[] = [];
	let group: number[] = [];
	const flush = (n: number) => {
		while (group.length < 5) group.push(84);
		let v = 0;
		for (const g of group) v = v * 85 + g;
		const b = [(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255];
		out.push(...b.slice(0, n));
		group = [];
	};
	let i = 0;
	if (data[0] === 60 && data[1] === 126) i = 2;
	for (; i < data.length; i++) {
		const c = data[i];
		if (c === 126) break;
		if (c === 122 && group.length === 0) {
			out.push(0, 0, 0, 0);
			continue;
		}
		if (c < 33 || c > 117) continue;
		group.push(c - 33);
		if (group.length === 5) flush(4);
	}
	if (group.length > 0) flush(group.length - 1);
	return new Uint8Array(out);
}

function asciiHex(data: Uint8Array): Uint8Array {
	const hex = latin1.decode(data).replace(/[^0-9a-fA-F]/g, '');
	const out = new Uint8Array(Math.ceil(hex.length / 2));
	for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2).padEnd(2, '0'), 16);
	return out;
}

/** Runs the filter chain: the bytes of a JPEG when the last filter is DCTDecode, otherwise raw samples. */
async function decode(img: ImageObject): Promise<{ jpeg: boolean; bytes: Uint8Array } | null> {
	let bytes = img.data;
	for (let i = 0; i < img.filters.length; i++) {
		const f = img.filters[i];
		if (f === 'DCTDecode' && i === img.filters.length - 1) return { jpeg: true, bytes };
		if (f === 'ASCII85Decode' || f === 'A85') bytes = ascii85(bytes);
		else if (f === 'ASCIIHexDecode' || f === 'AHx') bytes = asciiHex(bytes);
		else if (f === 'FlateDecode' || f === 'Fl') bytes = await inflate(bytes);
		else return null;
	}
	return { jpeg: false, bytes };
}

/** Raw samples of an 8-bit image, with the channel count worked out from the data size. */
async function samples(img: ImageObject): Promise<{ pixels: Uint8Array; channels: number } | null> {
	if (img.bits !== 8) return null;
	const decoded = await decode(img);
	if (!decoded || decoded.jpeg) return null;
	const raw = decoded.bytes;
	const area = img.width * img.height;
	for (const channels of [3, 1, 4]) {
		if (img.predictor >= 10 && raw.length >= (img.width * channels + 1) * img.height && raw.length < (img.width * (channels + 1) + 1) * img.height) {
			return { pixels: unpredict(raw, img.width, img.height, channels), channels };
		}
		if (img.predictor < 10 && raw.length === area * channels) return { pixels: raw, channels };
	}
	return null;
}

function toRgba(pixels: Uint8Array, channels: number, area: number): Uint8ClampedArray {
	const out = new Uint8ClampedArray(area * 4);
	for (let i = 0; i < area; i++) {
		const o = i * 4;
		if (channels === 1) {
			out[o] = out[o + 1] = out[o + 2] = pixels[i];
		} else if (channels === 3) {
			out[o] = pixels[i * 3];
			out[o + 1] = pixels[i * 3 + 1];
			out[o + 2] = pixels[i * 3 + 2];
		} else {
			const k = 255 - pixels[i * 4 + 3];
			out[o] = ((255 - pixels[i * 4]) * k) / 255;
			out[o + 1] = ((255 - pixels[i * 4 + 1]) * k) / 255;
			out[o + 2] = ((255 - pixels[i * 4 + 2]) * k) / 255;
		}
		out[o + 3] = 255;
	}
	return out;
}

async function jpegCanvas(data: Uint8Array): Promise<HTMLCanvasElement | null> {
	try {
		const bitmap = await createImageBitmap(new Blob([data], { type: 'image/jpeg' }));
		const canvas = document.createElement('canvas');
		canvas.width = bitmap.width;
		canvas.height = bitmap.height;
		canvas.getContext('2d')?.drawImage(bitmap, 0, 0);
		bitmap.close();
		return canvas;
	} catch {
		return null;
	}
}

async function renderImage(img: ImageObject, all: Map<number, ImageObject>): Promise<HTMLCanvasElement | null> {
	let canvas: HTMLCanvasElement | null = null;
	if (img.filters[img.filters.length - 1] === 'DCTDecode') {
		const decoded = await decode(img);
		if (decoded?.jpeg) canvas = await jpegCanvas(decoded.bytes);
	} else {
		const s = await samples(img);
		if (s) {
			canvas = document.createElement('canvas');
			canvas.width = img.width;
			canvas.height = img.height;
			canvas.getContext('2d')?.putImageData(new ImageData(toRgba(s.pixels, s.channels, img.width * img.height), img.width, img.height), 0, 0);
		}
	}
	if (!canvas) return null;
	const mask = img.smask !== null ? all.get(img.smask) : undefined;
	if (mask && mask.width === canvas.width && mask.height === canvas.height) {
		const alpha = await samples(mask).catch(() => null);
		const ctx = canvas.getContext('2d');
		if (alpha && alpha.channels === 1 && ctx) {
			const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
			for (let i = 0; i < alpha.pixels.length; i++) data.data[i * 4 + 3] = alpha.pixels[i];
			ctx.putImageData(data, 0, 0);
		}
	}
	return canvas;
}

/** True when nearly every pixel is the same colour: page backgrounds and blank panels, not photos. */
function isFlat(canvas: HTMLCanvasElement): boolean {
	const probe = document.createElement('canvas');
	probe.width = probe.height = 24;
	const ctx = probe.getContext('2d');
	if (!ctx) return false;
	ctx.drawImage(canvas, 0, 0, 24, 24);
	const d = ctx.getImageData(0, 0, 24, 24).data;
	let min = 255, max = 0;
	for (let i = 0; i < d.length; i += 4) {
		const v = (d[i] + d[i + 1] + d[i + 2]) / 3;
		min = Math.min(min, v);
		max = Math.max(max, v);
	}
	return max - min < 18;
}

/** The photos in a PDF, in page order, as image files ready for the material tray. */
export async function extractPdfPhotos(file: File): Promise<File[]> {
	const bytes = new Uint8Array(await file.arrayBuffer());
	const head = latin1.decode(bytes.subarray(Math.max(0, bytes.length - 4096)));
	if (/\/Encrypt\s/.test(head)) return [];
	const all = findImages(bytes);
	const masks = new Set([...all.values()].map((i) => i.smask).filter((n): n is number => n !== null));
	const seen = new Set<string>();
	const base = file.name.replace(/\.pdf$/i, '').replace(/[^\w-]+/g, '-').slice(0, 40) || 'catalog';
	const photos: File[] = [];
	for (const img of all.values()) {
		if (photos.length >= MAX_PHOTOS) break;
		if (masks.has(img.num)) continue;
		const { width: w, height: h } = img;
		if (Math.min(w, h) < MIN_SIDE || w * h < MIN_AREA || Math.max(w, h) / Math.min(w, h) > MAX_RATIO) continue;
		const key = `${w}x${h}:${img.data.length}`;
		if (seen.has(key)) continue;
		seen.add(key);
		const canvas = await renderImage(img, all).catch(() => null);
		if (!canvas || isFlat(canvas)) continue;
		const transparent = img.smask !== null;
		const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, transparent ? 'image/png' : 'image/jpeg', 0.92));
		if (blob) photos.push(new File([blob], `${base}-photo-${photos.length + 1}.${transparent ? 'png' : 'jpg'}`, { type: blob.type }));
	}
	return photos;
}
