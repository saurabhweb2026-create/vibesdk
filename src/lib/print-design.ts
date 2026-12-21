import qrcode from 'qrcode-generator';
import type { DesignCopy, DesignKind } from '@/lib/api-client';
import { fontStack, loadBrandFont } from './brand-fonts';

/**
 * Lays out Zoya's designs on a canvas at print size: a coloured header band with the headline,
 * the points or menu below, and a contact strip at the foot. Everything is drawn here so the
 * download is one sharp picture that prints the same everywhere.
 */

export const DESIGN_SIZES: Record<DesignKind, { width: number; height: number; label: string; paper: string }> = {
	flyer: { width: 1240, height: 1748, label: 'Flyer', paper: 'A5' },
	menu: { width: 1240, height: 1754, label: 'Menu or price list', paper: 'A4' },
	card: { width: 1050, height: 600, label: 'Visiting card', paper: '3.5 x 2 inch' },
	poster: { width: 1240, height: 1754, label: 'Poster', paper: 'A4' },
	post: { width: 1080, height: 1350, label: 'Offer post', paper: 'Instagram and WhatsApp' },
	story: { width: 1080, height: 1920, label: 'Story or status', paper: 'Instagram story and WhatsApp status' },
	banner: { width: 1640, height: 720, label: 'Banner', paper: 'Facebook cover, website top or shop board' },
};

export interface DesignTheme {
	primary: string;
	accent: string;
	dark: string;
	light: string;
	/** Serif headings suit classic brands; sans suits the rest. */
	serif: boolean;
}

export interface DesignContact {
	name: string;
	phone: string;
	address: string;
	website: string;
	upiId: string;
}

export interface DesignInput {
	kind: DesignKind;
	copy: DesignCopy;
	theme: DesignTheme;
	contact: DesignContact;
	logo: HTMLImageElement | null;
	/** The kit's fonts; system fonts are used when they cannot load. */
	fonts?: { heading: string; body: string };
	/** A photograph behind the words, made by Zoya. */
	photo?: HTMLImageElement | null;
	/** A link printed as a QR code: the website, a menu or a UPI payment. */
	qr?: { text: string; label: string } | null;
}

function luminance(hex: string): number {
	const n = parseInt(hex.slice(1), 16);
	const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
		const c = v / 255;
		return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
	});
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Blends two colours; `t` is how much of the second to use. */
function mix(a: string, b: string, t: number): string {
	const pa = parseInt(a.slice(1), 16);
	const pb = parseInt(b.slice(1), 16);
	const ch = (shift: number) => Math.round(((pa >> shift) & 255) * (1 - t) + ((pb >> shift) & 255) * t);
	return `#${[16, 8, 0].map((sh) => ch(sh).toString(16).padStart(2, '0')).join('')}`;
}

/** White or near-black, whichever reads better on the colour. */
export const textOn = (hex: string): string => (luminance(hex) > 0.45 ? '#111418' : '#ffffff');

/** Picks the colours for the design from a palette: a strong main colour, an accent, a dark and a light. */
export function themeFrom(palette: string[], serif = false): DesignTheme {
	const colours = palette.filter((c) => /^#[0-9a-f]{6}$/i.test(c));
	const fallback = ['#0b8a5e', '#f59e0b', '#14181f', '#fbf8f2'];
	const all = colours.length >= 2 ? colours : [...colours, ...fallback];
	const byLight = [...all].sort((a, b) => luminance(a) - luminance(b));
	const dark = luminance(byLight[0]) < 0.08 ? byLight[0] : '#14181f';
	const light = luminance(byLight[byLight.length - 1]) > 0.8 ? byLight[byLight.length - 1] : '#fbf8f2';
	const middle = all.filter((c) => c !== dark && c !== light);
	return { primary: middle[0] ?? all[0], accent: middle[1] ?? fallback[1], dark, light, serif };
}

const BODY = '"Fira Sans", system-ui, sans-serif';
const SERIF = 'Georgia, "Times New Roman", serif';

function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
	const words = text.split(/\s+/).filter(Boolean);
	const lines: string[] = [];
	let line = '';
	for (const word of words) {
		const next = line ? `${line} ${word}` : word;
		if (ctx.measureText(next).width > maxWidth && line) {
			lines.push(line);
			line = word;
		} else line = next;
	}
	if (line) lines.push(line);
	return lines;
}

/** The largest font size, down to `min`, at which the text fits in the box. */
function fit(ctx: CanvasRenderingContext2D, text: string, family: string, weight: number, max: number, min: number, width: number, maxLines: number): { size: number; lines: string[] } {
	for (let size = max; size >= min; size -= 2) {
		ctx.font = `${weight} ${size}px ${family}`;
		const lines = wrap(ctx, text, width);
		if (lines.length <= maxLines && lines.every((l) => ctx.measureText(l).width <= width)) return { size, lines };
	}
	ctx.font = `${weight} ${min}px ${family}`;
	return { size: min, lines: wrap(ctx, text, width).slice(0, maxLines) };
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
	ctx.beginPath();
	ctx.roundRect(x, y, w, h, r);
}

function drawLogo(ctx: CanvasRenderingContext2D, logo: HTMLImageElement, x: number, y: number, box: number) {
	const scale = Math.min(box / logo.width, box / logo.height);
	const w = logo.width * scale;
	const h = logo.height * scale;
	roundRect(ctx, x - 12, y - 12, box + 24, box + 24, 24);
	ctx.fillStyle = '#ffffff';
	ctx.fill();
	ctx.drawImage(logo, x + (box - w) / 2, y + (box - h) / 2, w, h);
}

/** Draws a QR code on a white tile with a short label under it. */
function drawQr(ctx: CanvasRenderingContext2D, text: string, label: string, x: number, y: number, size: number, labelColour: string, family: string) {
	const qr = qrcode(0, 'M');
	qr.addData(text);
	qr.make();
	const n = qr.getModuleCount();
	const pad = size * 0.08;
	roundRect(ctx, x, y, size, size, size * 0.08);
	ctx.fillStyle = '#ffffff';
	ctx.fill();
	const cell = (size - pad * 2) / n;
	ctx.fillStyle = '#111418';
	for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) ctx.fillRect(x + pad + c * cell, y + pad + r * cell, Math.ceil(cell), Math.ceil(cell));
	if (label) {
		ctx.fillStyle = labelColour;
		ctx.font = `600 ${Math.round(size * 0.1)}px ${family}`;
		ctx.textAlign = 'center';
		ctx.fillText(label, x + size / 2, y + size + size * 0.15);
		ctx.textAlign = 'left';
	}
}

/** A photograph covering the area, with a soft dark wash so white words read on it. */
function drawPhoto(ctx: CanvasRenderingContext2D, photo: HTMLImageElement, x: number, y: number, w: number, h: number, dark: string) {
	const s = Math.max(w / photo.width, h / photo.height);
	ctx.drawImage(photo, x + (w - photo.width * s) / 2, y + (h - photo.height * s) / 2, photo.width * s, photo.height * s);
	const wash = ctx.createLinearGradient(0, y, 0, y + h);
	wash.addColorStop(0, `${dark}d9`);
	wash.addColorStop(0.42, `${dark}40`);
	wash.addColorStop(0.62, `${dark}55`);
	wash.addColorStop(1, `${dark}eb`);
	ctx.fillStyle = wash;
	ctx.fillRect(x, y, w, h);
}

function contactLine(c: DesignContact): string {
	return [c.phone, c.website, c.address].filter(Boolean).join('   ·   ');
}

function drawCard(ctx: CanvasRenderingContext2D, input: DesignInput, W: number, H: number) {
	const { theme, copy, contact, logo } = input;
	const head = input.fonts ? fontStack(input.fonts.heading, theme.serif) : theme.serif ? SERIF : BODY;
	const SANS = input.fonts ? fontStack(input.fonts.body) : BODY;
	ctx.fillStyle = theme.light;
	ctx.fillRect(0, 0, W, H);
	ctx.fillStyle = theme.primary;
	ctx.fillRect(0, 0, 28, H);
	ctx.fillStyle = theme.accent;
	ctx.fillRect(28, 0, 8, H);

	const left = 90;
	let y = 120;
	if (logo) {
		drawLogo(ctx, logo, W - 230, 70, 150);
	}
	const name = fit(ctx, copy.headline || contact.name, head, 700, 64, 36, W - left - (logo ? 300 : 90), 2);
	ctx.fillStyle = theme.dark;
	ctx.font = `700 ${name.size}px ${head}`;
	for (const l of name.lines) {
		ctx.fillText(l, left, y);
		y += name.size * 1.12;
	}
	if (copy.subline) {
		ctx.fillStyle = theme.primary;
		ctx.font = `500 30px ${SANS}`;
		ctx.fillText(copy.subline, left, y + 8, W - left - 90);
	}
	ctx.font = `400 28px ${SANS}`;
	ctx.fillStyle = theme.dark;
	const details = [contact.name !== (copy.headline || contact.name) ? contact.name : '', contact.phone, contact.website, contact.address].filter(Boolean);
	let dy = H - 70 - (details.length - 1) * 40;
	for (const d of details) {
		ctx.fillText(d, left, dy, W - left - 70);
		dy += 40;
	}
}

function drawPage(ctx: CanvasRenderingContext2D, input: DesignInput, W: number, H: number) {
	const { kind, theme, copy, contact, logo, photo } = input;
	const head = input.fonts ? fontStack(input.fonts.heading, theme.serif) : theme.serif ? SERIF : BODY;
	const SANS = input.fonts ? fontStack(input.fonts.body) : BODY;
	const pad = Math.round(W * 0.08);
	const bandH = Math.round(H * (kind === 'menu' ? 0.3 : kind === 'post' ? 0.5 : kind === 'story' ? 0.46 : 0.42));
	const onPrimary = photo ? '#ffffff' : textOn(theme.primary);

	ctx.fillStyle = theme.light;
	ctx.fillRect(0, 0, W, H);
	if (photo) {
		drawPhoto(ctx, photo, 0, 0, W, H, theme.dark);
	} else {
		const band = ctx.createLinearGradient(0, 0, W, bandH);
		band.addColorStop(0, theme.primary);
		band.addColorStop(1, mix(theme.primary, theme.dark, 0.22));
		ctx.fillStyle = band;
		ctx.beginPath();
		ctx.moveTo(0, 0);
		ctx.lineTo(W, 0);
		ctx.lineTo(W, bandH - 60);
		ctx.quadraticCurveTo(W / 2, bandH + 50, 0, bandH - 60);
		ctx.closePath();
		ctx.fill();
	}

	let y = pad;
	if (logo) {
		const box = Math.round(W * 0.13);
		drawLogo(ctx, logo, pad, y, box);
		y += box + 50;
	} else {
		ctx.fillStyle = onPrimary;
		ctx.globalAlpha = 0.85;
		ctx.font = `600 ${Math.round(W * 0.03)}px ${SANS}`;
		ctx.fillText(contact.name.toUpperCase(), pad, y + 30, W - pad * 2);
		ctx.globalAlpha = 1;
		y += 90;
	}

	if (copy.badge) {
		const r = Math.round(W * 0.11);
		const cx = W - pad - r + 20;
		const cy = pad + r - 10;
		ctx.fillStyle = theme.accent;
		ctx.beginPath();
		ctx.arc(cx, cy, r, 0, Math.PI * 2);
		ctx.fill();
		ctx.fillStyle = textOn(theme.accent);
		const badge = fit(ctx, copy.badge, SANS, 800, Math.round(r * 0.5), 22, r * 1.6, 2);
		ctx.font = `800 ${badge.size}px ${SANS}`;
		ctx.textAlign = 'center';
		badge.lines.forEach((l, i) => ctx.fillText(l, cx, cy + badge.size * 0.35 + (i - (badge.lines.length - 1) / 2) * badge.size * 1.05));
		ctx.textAlign = 'left';
	}

	const headline = fit(ctx, copy.headline, head, 800, Math.round(W * 0.11), Math.round(W * 0.05), W - pad * 2 - (copy.badge ? W * 0.12 : 0), 3);
	ctx.fillStyle = onPrimary;
	ctx.font = `800 ${headline.size}px ${head}`;
	for (const l of headline.lines) {
		y += headline.size;
		ctx.fillText(l, pad, y);
		y += headline.size * 0.12;
	}
	if (copy.subline) {
		const sub = fit(ctx, copy.subline, SANS, 400, Math.round(W * 0.038), 22, W - pad * 2, 2);
		ctx.font = `400 ${sub.size}px ${SANS}`;
		ctx.globalAlpha = 0.9;
		for (const l of sub.lines) {
			y += sub.size * 1.35;
			ctx.fillText(l, pad, y);
		}
		ctx.globalAlpha = 1;
	}

	// Light main colours are deepened for text on the white part of the page; on a photo everything is white.
	const ink = photo ? (luminance(theme.accent) > 0.3 ? theme.accent : '#ffffff') : luminance(theme.primary) > 0.35 ? mix(theme.primary, theme.dark, 0.5) : theme.primary;
	const body = photo ? '#ffffff' : theme.dark;
	const footerH = Math.round(H * 0.085);
	let ly = photo ? Math.max(y + 90, H * 0.56) : Math.max(y + 90, bandH + 70);
	const room = H - footerH - 80 - (copy.cta ? 130 : 0) - ly;
	if (copy.lines.length) {
		const menu = kind === 'menu';
		const step = Math.min(menu ? 78 : Math.round(W * 0.11), room / copy.lines.length);
		const size = Math.max(22, Math.min(Math.round(W * 0.045), Math.round(step * (menu ? 0.42 : 0.5))));
		// A short list sits in the middle of the free space instead of hugging the top.
		if (!menu) ly += Math.max(0, (room - step * copy.lines.length) / 2);
		for (const line of copy.lines) {
			ctx.fillStyle = body;
			ctx.font = `${menu ? 500 : 600} ${size}px ${SANS}`;
			const priceW = line.price ? ctx.measureText(line.price).width : 0;
			if (!menu) {
				ctx.fillStyle = ink;
				ctx.beginPath();
				ctx.arc(pad + 10, ly - size * 0.35, size * 0.22, 0, Math.PI * 2);
				ctx.fill();
				ctx.fillStyle = body;
			}
			const textX = menu ? pad : pad + 40;
			const maxText = W - pad - textX - (priceW ? priceW + 40 : 0);
			ctx.fillText(line.text, textX, ly, maxText);
			if (line.price) {
				const textW = Math.min(ctx.measureText(line.text).width, maxText);
				if (menu) {
					ctx.strokeStyle = `${body}55`;
					ctx.setLineDash([3, 9]);
					ctx.lineWidth = 2;
					ctx.beginPath();
					ctx.moveTo(textX + textW + 16, ly - 6);
					ctx.lineTo(W - pad - priceW - 16, ly - 6);
					ctx.stroke();
					ctx.setLineDash([]);
				}
				ctx.fillStyle = ink;
				ctx.font = `700 ${size}px ${SANS}`;
				ctx.fillText(line.price, W - pad - priceW, ly);
			}
			ly += step;
		}
	}

	if (copy.cta) {
		ctx.font = `700 ${Math.round(W * 0.034)}px ${SANS}`;
		const w = ctx.measureText(copy.cta).width + 90;
		const h = Math.round(W * 0.075);
		const cy = H - footerH - 60 - h;
		roundRect(ctx, pad, cy, w, h, h / 2);
		ctx.fillStyle = theme.accent;
		ctx.fill();
		ctx.fillStyle = textOn(theme.accent);
		ctx.fillText(copy.cta, pad + 45, cy + h * 0.64);
	}

	if (input.qr?.text) {
		const q = Math.round(W * (kind === 'story' ? 0.2 : 0.16));
		drawQr(ctx, input.qr.text, input.qr.label, W - pad - q, H - footerH - 60 - q - Math.round(q * 0.2), q, body, SANS);
	}

	ctx.fillStyle = theme.dark;
	ctx.fillRect(0, H - footerH, W, footerH);
	ctx.fillStyle = '#ffffff';
	const foot = contactLine(contact) || contact.name;
	const fs = fit(ctx, foot, SANS, 500, Math.round(footerH * 0.32), 18, W - pad * 2, 1);
	ctx.font = `500 ${fs.size}px ${SANS}`;
	ctx.textAlign = 'center';
	ctx.fillText(fs.lines[0] ?? '', W / 2, H - footerH / 2 + fs.size * 0.35);
	if (contact.upiId && kind !== 'post' && kind !== 'story' && !input.qr) {
		ctx.fillStyle = body;
		ctx.globalAlpha = 0.6;
		ctx.font = `400 ${Math.round(fs.size * 0.8)}px ${SANS}`;
		ctx.fillText(`UPI: ${contact.upiId}`, W / 2, H - footerH - 22);
		ctx.globalAlpha = 1;
	}
	ctx.textAlign = 'left';
}

/** A wide banner: the words on the left, the points on the right, over the brand colour or a photo. */
function drawBanner(ctx: CanvasRenderingContext2D, input: DesignInput, W: number, H: number) {
	const { theme, copy, contact, logo, photo } = input;
	const head = input.fonts ? fontStack(input.fonts.heading, theme.serif) : theme.serif ? SERIF : BODY;
	const SANS = input.fonts ? fontStack(input.fonts.body) : BODY;
	const pad = Math.round(H * 0.11);
	if (photo) {
		const s = Math.max(W / photo.width, H / photo.height);
		ctx.drawImage(photo, (W - photo.width * s) / 2, (H - photo.height * s) / 2, photo.width * s, photo.height * s);
		const wash = ctx.createLinearGradient(0, 0, W, 0);
		wash.addColorStop(0, `${theme.dark}f0`);
		wash.addColorStop(0.55, `${theme.dark}99`);
		wash.addColorStop(1, `${theme.dark}22`);
		ctx.fillStyle = wash;
		ctx.fillRect(0, 0, W, H);
	} else {
		const g = ctx.createLinearGradient(0, 0, W, H);
		g.addColorStop(0, theme.primary);
		g.addColorStop(1, mix(theme.primary, theme.dark, 0.35));
		ctx.fillStyle = g;
		ctx.fillRect(0, 0, W, H);
		ctx.fillStyle = `${theme.accent}33`;
		ctx.beginPath();
		ctx.arc(W * 0.92, H * 0.15, H * 0.6, 0, Math.PI * 2);
		ctx.fill();
	}
	const onBg = photo ? '#ffffff' : textOn(theme.primary);
	let y = pad;
	if (logo) {
		const box = Math.round(H * 0.16);
		drawLogo(ctx, logo, pad, y, box);
		y += box + Math.round(H * 0.09);
	}
	const textW = W * 0.56;
	const headline = fit(ctx, copy.headline, head, 800, Math.round(H * 0.16), Math.round(H * 0.07), textW, 2);
	ctx.fillStyle = onBg;
	ctx.font = `800 ${headline.size}px ${head}`;
	for (const l of headline.lines) {
		y += headline.size;
		ctx.fillText(l, pad, y);
		y += headline.size * 0.1;
	}
	if (copy.subline) {
		const sub = fit(ctx, copy.subline, SANS, 400, Math.round(H * 0.055), 20, textW, 2);
		ctx.font = `400 ${sub.size}px ${SANS}`;
		ctx.globalAlpha = 0.9;
		for (const l of sub.lines) {
			y += sub.size * 1.4;
			ctx.fillText(l, pad, y);
		}
		ctx.globalAlpha = 1;
	}
	if (copy.cta) {
		ctx.font = `700 ${Math.round(H * 0.05)}px ${SANS}`;
		const w = ctx.measureText(copy.cta).width + H * 0.12;
		const h = Math.round(H * 0.1);
		const cy = Math.min(H - pad - h, y + H * 0.06);
		roundRect(ctx, pad, cy, w, h, h / 2);
		ctx.fillStyle = theme.accent;
		ctx.fill();
		ctx.fillStyle = textOn(theme.accent);
		ctx.fillText(copy.cta, pad + H * 0.06, cy + h * 0.66);
	}
	const points = copy.lines.slice(0, 3);
	if (points.length) {
		const size = Math.round(H * 0.05);
		let py = H / 2 - ((points.length - 1) * size * 1.9) / 2;
		const px = W * 0.66;
		ctx.font = `600 ${size}px ${SANS}`;
		for (const p of points) {
			ctx.fillStyle = theme.accent;
			ctx.beginPath();
			ctx.arc(px, py - size * 0.35, size * 0.22, 0, Math.PI * 2);
			ctx.fill();
			ctx.fillStyle = onBg;
			ctx.fillText(p.price ? `${p.text}  ${p.price}` : p.text, px + size * 0.8, py, W - px - pad);
			py += size * 1.9;
		}
	}
	const foot = contactLine(contact);
	if (foot) {
		ctx.fillStyle = onBg;
		ctx.globalAlpha = 0.8;
		ctx.font = `500 ${Math.round(H * 0.036)}px ${SANS}`;
		ctx.fillText(foot, pad, H - Math.round(H * 0.06), W - pad * 2);
		ctx.globalAlpha = 1;
	}
}

/** Draws the design onto the canvas at its full print size. */
export async function drawDesign(canvas: HTMLCanvasElement, input: DesignInput): Promise<void> {
	const { width, height } = DESIGN_SIZES[input.kind];
	await Promise.all([
		document.fonts.load(`700 40px "Fira Sans"`),
		document.fonts.load(`400 40px "Fira Sans"`),
		...(input.fonts ? [loadBrandFont(input.fonts.heading), loadBrandFont(input.fonts.body)] : []),
	]).catch(() => undefined);
	canvas.width = width;
	canvas.height = height;
	const ctx = canvas.getContext('2d');
	if (!ctx) return;
	ctx.textBaseline = 'alphabetic';
	if (input.kind === 'card') drawCard(ctx, input, width, height);
	else if (input.kind === 'banner') drawBanner(ctx, input, width, height);
	else drawPage(ctx, input, width, height);
}
