import { useEffect, useRef } from 'react';
import { isLightDevice } from '@/lib/motion';

interface Ribbon {
	y: number;
	amp: number;
	freq: number;
	speed: number;
	phase: number;
	color: string;
}

const RIBBONS: Ribbon[] = [
	{ y: 0.3, amp: 0.07, freq: 1.3, speed: 0.12, phase: 0, color: '245,176,65' },
	{ y: 0.45, amp: 0.09, freq: 1.0, speed: -0.09, phase: 1.7, color: '139,240,196' },
	{ y: 0.58, amp: 0.08, freq: 1.6, speed: 0.1, phase: 3.1, color: '236,100,140' },
	{ y: 0.7, amp: 0.1, freq: 0.9, speed: -0.07, phase: 4.6, color: '129,140,248' },
];

/** Threads of colour drifting like silk, in marigold, emerald, rose and indigo. */
export function SilkField({ className = '', intensity = 1 }: { className?: string; intensity?: number }) {
	const ref = useRef<HTMLCanvasElement>(null);

	useEffect(() => {
		const canvas = ref.current;
		const ctx = canvas?.getContext('2d');
		if (!canvas || !ctx) return;
		const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
		const light = isLightDevice();
		const dpr = light ? 1 : Math.min(window.devicePixelRatio || 1, 1.5);
		const frameMs = light ? 60 : 40;
		const threads = light ? 8 : 14;
		const step = light ? 14 : 8;
		let w = 0;
		let h = 0;
		let raf = 0;
		let last = 0;
		let t = 0;

		const resize = () => {
			w = canvas.clientWidth;
			h = canvas.clientHeight;
			canvas.width = Math.floor(w * dpr);
			canvas.height = Math.floor(h * dpr);
			ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
			draw();
		};

		const draw = () => {
			ctx.clearRect(0, 0, w, h);
			ctx.lineWidth = 1;
			for (const r of RIBBONS) {
				const grad = ctx.createLinearGradient(0, 0, w, 0);
				grad.addColorStop(0, `rgba(${r.color},0)`);
				grad.addColorStop(0.5, `rgba(${r.color},${0.34 * intensity})`);
				grad.addColorStop(1, `rgba(${r.color},0)`);
				ctx.strokeStyle = grad;
				for (let k = 0; k < threads; k += 1) {
					const spread = (k - threads / 2) * 0.012;
					ctx.beginPath();
					for (let x = 0; x <= w + step; x += step) {
						const u = x / w;
						const y =
							h * (r.y + spread) +
							Math.sin(u * Math.PI * 2 * r.freq + t * r.speed * 6 + r.phase + k * 0.09) * h * r.amp +
							Math.sin(u * Math.PI * 3.1 * r.freq - t * r.speed * 4 + r.phase) * h * r.amp * 0.4;
						if (x === 0) ctx.moveTo(x, y);
						else ctx.lineTo(x, y);
					}
					ctx.stroke();
				}
			}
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
	}, [intensity]);

	return <canvas ref={ref} aria-hidden className={`pointer-events-none absolute inset-0 h-full w-full ${className}`} />;
}
