import { useEffect, useRef } from 'react';
import { isLightDevice } from '@/lib/motion';

interface Wave {
	y: number;
	amp: number;
	freq: number;
	speed: number;
	phase: number;
	color: string;
}

const WAVES: Wave[] = [
	{ y: 0.58, amp: 0.1, freq: 1.1, speed: 0.55, phase: 0, color: '245,176,65' },
	{ y: 0.68, amp: 0.12, freq: 0.9, speed: -0.45, phase: 2.1, color: '236,100,140' },
	{ y: 0.78, amp: 0.1, freq: 1.3, speed: 0.4, phase: 4.2, color: '139,240,196' },
	{ y: 0.88, amp: 0.08, freq: 1.0, speed: -0.35, phase: 5.6, color: '129,140,248' },
];

/** '#f97316' to '249,115,22', for the canvas colour strings. */
export function hexToRgb(hex: string): string {
	const h = hex.replace('#', '');
	const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
	const n = Number.parseInt(full.slice(0, 6), 16);
	return Number.isNaN(n) ? '139,240,196' : `${(n >> 16) & 255},${(n >> 8) & 255},${n & 255}`;
}

/** Layered silk waves rolling across the surface, in marigold, rose, emerald and indigo unless a palette is given. */
export function SilkField({ className = '', intensity = 1, colors }: { className?: string; intensity?: number; colors?: readonly string[] }) {
	const ref = useRef<HTMLCanvasElement>(null);
	const palette = colors && colors.length > 0 ? colors.map(hexToRgb).join('|') : '';

	useEffect(() => {
		const canvas = ref.current;
		const ctx = canvas?.getContext('2d');
		if (!canvas || !ctx) return;
		const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
		const light = isLightDevice();
		const dpr = Math.min(window.devicePixelRatio || 1, light ? 2 : 1.5);
		const frameMs = light ? 42 : 32;
		let w = 0;
		let h = 0;
		let raf = 0;
		let last = 0;
		let t = 0;

		const waveY = (wave: Wave, x: number, lane: number, spread: number): number => {
			const u = x / w;
			const stretch = w < 600 ? 0.7 : 1;
			const f = wave.freq * stretch;
			return (
				h * (wave.y + lane * spread) +
				Math.sin(u * Math.PI * 2 * f + t * wave.speed + wave.phase) * h * wave.amp +
				Math.sin(u * Math.PI * 3.3 * f - t * wave.speed * 0.7 + wave.phase * 1.3) * h * wave.amp * 0.35
			);
		};

		const tints = palette ? palette.split('|') : [];
		const waves = WAVES.map((wave, i) => (tints.length ? { ...wave, color: tints[i % tints.length] } : wave));

		const draw = () => {
			if (!w || !h) return;
			ctx.clearRect(0, 0, w, h);
			const step = Math.max(6, Math.round(w / 90));
			for (const wave of waves) {
				const fill = ctx.createLinearGradient(0, h * (wave.y - wave.amp), 0, h);
				fill.addColorStop(0, `rgba(${wave.color},${0.2 * intensity})`);
				fill.addColorStop(1, `rgba(${wave.color},0)`);
				ctx.beginPath();
				ctx.moveTo(0, h);
				for (let x = 0; x <= w + step; x += step) ctx.lineTo(x, waveY(wave, x, 0, 0));
				ctx.lineTo(w + step, h);
				ctx.closePath();
				ctx.fillStyle = fill;
				ctx.fill();

				const edge = ctx.createLinearGradient(0, 0, w, 0);
				edge.addColorStop(0, `rgba(${wave.color},0.1)`);
				edge.addColorStop(0.5, `rgba(${wave.color},${Math.min(0.85, 0.7 * intensity)})`);
				edge.addColorStop(1, `rgba(${wave.color},0.1)`);
				ctx.strokeStyle = edge;
				for (let lane = 0; lane < 3; lane += 1) {
					ctx.lineWidth = lane === 0 ? 1.8 : 1;
					ctx.globalAlpha = lane === 0 ? 1 : 0.55;
					ctx.beginPath();
					for (let x = 0; x <= w + step; x += step) {
						const y = waveY(wave, x, lane, 0.012);
						if (x === 0) ctx.moveTo(x, y);
						else ctx.lineTo(x, y);
					}
					ctx.stroke();
				}
				ctx.globalAlpha = 1;
			}
		};

		const resize = () => {
			w = canvas.clientWidth;
			h = canvas.clientHeight;
			canvas.width = Math.max(1, Math.floor(w * dpr));
			canvas.height = Math.max(1, Math.floor(h * dpr));
			ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
			draw();
		};

		const frame = (now: number) => {
			raf = requestAnimationFrame(frame);
			if (now - last < frameMs || document.hidden) return;
			last = now;
			t += frameMs / 1000;
			draw();
		};

		resize();
		const observer = new ResizeObserver(resize);
		observer.observe(canvas);
		if (!reduce) raf = requestAnimationFrame(frame);
		return () => {
			observer.disconnect();
			cancelAnimationFrame(raf);
		};
	}, [intensity, palette]);

	return <canvas ref={ref} aria-hidden className={`pointer-events-none absolute inset-0 h-full w-full ${className}`} />;
}
