export type Shape = 'square' | 'portrait' | 'story';
export type ShapeChoice = Shape | 'original';
export type Look = 'original' | 'bright' | 'warm' | 'cool' | 'mono' | 'vivid';
export type Frame = HTMLImageElement | HTMLVideoElement;

export const OUT_WIDTH = 1080;

export const SHAPES: Record<Shape, { label: string; ratio: number }> = {
	square: { label: 'Square', ratio: 1 },
	portrait: { label: 'Portrait', ratio: 4 / 5 },
	story: { label: 'Story', ratio: 9 / 16 },
};

export const LOOKS: Record<Look, { label: string; filter: string }> = {
	original: { label: 'Original', filter: 'none' },
	bright: { label: 'Bright', filter: 'brightness(1.12) contrast(1.05)' },
	warm: { label: 'Warm', filter: 'sepia(0.25) saturate(1.2) brightness(1.04)' },
	cool: { label: 'Cool', filter: 'saturate(1.1) hue-rotate(-10deg) brightness(1.03)' },
	mono: { label: 'Mono', filter: 'grayscale(1) contrast(1.1)' },
	vivid: { label: 'Vivid', filter: 'saturate(1.5) contrast(1.08)' },
};

export interface Overlay {
	shape: ShapeChoice;
	look: Look;
	headline: string;
	cta: string;
	brand: string;
}

export function frameSize(frame: Frame): { width: number; height: number } {
	return frame instanceof HTMLVideoElement ? { width: frame.videoWidth, height: frame.videoHeight } : { width: frame.width, height: frame.height };
}

/** Draws a picture or video frame cropped to the chosen shape, with a look, headline and call to action. */
export function paint(canvas: HTMLCanvasElement, frame: Frame, opts: Overlay): void {
	const source = frameSize(frame);
	if (!source.width || !source.height) return;
	const ratio = opts.shape === 'original' ? source.width / source.height : SHAPES[opts.shape].ratio;
	const w = OUT_WIDTH;
	const h = Math.round(w / ratio);
	if (canvas.width !== w || canvas.height !== h) {
		canvas.width = w;
		canvas.height = h;
	}
	const ctx = canvas.getContext('2d');
	if (!ctx) return;
	const scale = Math.max(w / source.width, h / source.height);
	const dw = source.width * scale;
	const dh = source.height * scale;
	ctx.filter = LOOKS[opts.look].filter;
	ctx.drawImage(frame, (w - dw) / 2, (h - dh) / 2, dw, dh);
	ctx.filter = 'none';

	if (opts.headline.trim()) {
		const shade = ctx.createLinearGradient(0, h * 0.55, 0, h);
		shade.addColorStop(0, 'rgba(0,0,0,0)');
		shade.addColorStop(1, 'rgba(0,0,0,0.78)');
		ctx.fillStyle = shade;
		ctx.fillRect(0, h * 0.55, w, h * 0.45);
		ctx.fillStyle = '#fff';
		ctx.textBaseline = 'alphabetic';
		let size = Math.round(w * 0.085);
		ctx.font = `800 ${size}px system-ui, -apple-system, sans-serif`;
		while (ctx.measureText(opts.headline).width > w * 0.86 && size > 28) {
			size -= 4;
			ctx.font = `800 ${size}px system-ui, -apple-system, sans-serif`;
		}
		const baseline = opts.cta.trim() ? h - w * 0.2 : h - w * 0.08;
		ctx.fillText(opts.headline.trim(), w * 0.07, baseline);
	}
	if (opts.cta.trim()) {
		ctx.font = `700 ${Math.round(w * 0.04)}px system-ui, -apple-system, sans-serif`;
		const label = opts.cta.trim();
		const padX = w * 0.04;
		const bw = ctx.measureText(label).width + padX * 2;
		const bh = w * 0.085;
		const by = h - w * 0.15;
		ctx.fillStyle = opts.brand;
		ctx.beginPath();
		ctx.roundRect(w * 0.07, by, bw, bh, bh / 2);
		ctx.fill();
		ctx.fillStyle = '#000';
		ctx.fillText(label, w * 0.07 + padX, by + bh * 0.66);
	}
}
