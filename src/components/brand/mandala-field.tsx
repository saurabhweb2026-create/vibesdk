import { useEffect, useRef } from 'react';
import { isLightDevice } from '@/lib/motion';

interface Ring {
	petals: number;
	inner: number;
	outer: number;
	width: number;
	speed: number;
	color: string;
	dots: boolean;
}

const RINGS: Ring[] = [
	{ petals: 8, inner: 0.06, outer: 0.17, width: 0.5, speed: 0.05, color: '245,176,65', dots: false },
	{ petals: 16, inner: 0.15, outer: 0.28, width: 0.34, speed: -0.035, color: '139,240,196', dots: true },
	{ petals: 24, inner: 0.27, outer: 0.42, width: 0.26, speed: 0.025, color: '255,255,255', dots: false },
	{ petals: 32, inner: 0.41, outer: 0.58, width: 0.2, speed: -0.018, color: '245,176,65', dots: true },
	{ petals: 48, inner: 0.57, outer: 0.78, width: 0.14, speed: 0.012, color: '139,240,196', dots: false },
];

interface Spark {
	angle: number;
	radius: number;
	size: number;
	rate: number;
	offset: number;
	drift: number;
}

const SPARK_COUNT = 70;

const makeSparks = (): Spark[] =>
	Array.from({ length: SPARK_COUNT }, () => ({
		angle: Math.random() * Math.PI * 2,
		radius: 0.05 + Math.random() * 0.85,
		size: 0.8 + Math.random() * 1.8,
		rate: 0.6 + Math.random() * 1.8,
		offset: Math.random() * Math.PI * 2,
		drift: (Math.random() - 0.5) * 0.04,
	}));

/** A slowly turning rangoli of petals and dots with twinkling glitter. Used on the splash screen only. */
export function MandalaField({ className = '', intensity = 1, anchor = 0.55, maxRadius = Infinity }: { className?: string; intensity?: number; anchor?: number; maxRadius?: number }) {
	const ref = useRef<HTMLCanvasElement>(null);

	useEffect(() => {
		const canvas = ref.current;
		const ctx = canvas?.getContext('2d');
		if (!canvas || !ctx) return;
		const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
		const light = isLightDevice();
		const dpr = light ? 1 : Math.min(window.devicePixelRatio || 1, 1.5);
		const frameMs = light ? 55 : 36;
		let w = 0;
		let h = 0;
		let raf = 0;
		let last = 0;
		let t = 0;
		const sparks = makeSparks();

		const resize = () => {
			w = canvas.clientWidth;
			h = canvas.clientHeight;
			canvas.width = Math.floor(w * dpr);
			canvas.height = Math.floor(h * dpr);
			ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
		};

		const petal = (r0: number, r1: number, half: number) => {
			ctx.beginPath();
			ctx.moveTo(0, -r0);
			ctx.quadraticCurveTo(half, -(r0 + r1) / 2, 0, -r1);
			ctx.quadraticCurveTo(-half, -(r0 + r1) / 2, 0, -r0);
			ctx.stroke();
		};

		const mandala = () => {
			const cx = w / 2;
			const cy = h * anchor;
			const base = Math.min(w * 0.5, h * 0.66, maxRadius);
			const breathe = 1 + Math.sin(t * 0.35) * 0.012;
			ctx.save();
			ctx.translate(cx, cy);
			ctx.scale(breathe, breathe);
			ctx.lineWidth = 1.2;
			for (const ring of RINGS) {
				const r0 = ring.inner * base;
				const r1 = ring.outer * base;
				const half = ((Math.PI * 2 * ((r0 + r1) / 2)) / ring.petals) * ring.width;
				ctx.strokeStyle = `rgba(${ring.color},${0.3 * intensity})`;
				ctx.save();
				ctx.rotate(t * ring.speed);
				for (let i = 0; i < ring.petals; i += 1) {
					ctx.save();
					ctx.rotate((i * Math.PI * 2) / ring.petals);
					petal(r0, r1, half);
					ctx.restore();
				}
				if (ring.dots) {
					ctx.fillStyle = `rgba(${ring.color},${0.5 * intensity})`;
					for (let i = 0; i < ring.petals; i += 1) {
						const a = ((i + 0.5) * Math.PI * 2) / ring.petals;
						ctx.beginPath();
						ctx.arc(Math.sin(a) * r1 * 1.045, -Math.cos(a) * r1 * 1.045, 1.7, 0, Math.PI * 2);
						ctx.fill();
					}
				}
				ctx.restore();
			}
			ctx.restore();
		};

		const glitter = () => {
			const cx = w / 2;
			const cy = h * anchor;
			const base = Math.min(w * 0.5, h * 0.66, maxRadius);
			for (const spark of sparks) {
				const twinkle = Math.max(0, Math.sin(t * spark.rate + spark.offset));
				if (twinkle < 0.05) continue;
				const a = spark.angle + t * spark.drift;
				const x = cx + Math.cos(a) * spark.radius * base * 1.25;
				const y = cy + Math.sin(a) * spark.radius * base * 1.25;
				const r = spark.size * (0.6 + twinkle);
				ctx.fillStyle = `rgba(255,236,190,${0.85 * twinkle * intensity})`;
				ctx.beginPath();
				ctx.arc(x, y, r, 0, Math.PI * 2);
				ctx.fill();
				if (twinkle > 0.8) {
					ctx.strokeStyle = `rgba(255,236,190,${0.5 * intensity})`;
					ctx.lineWidth = 0.8;
					ctx.beginPath();
					ctx.moveTo(x - r * 3, y);
					ctx.lineTo(x + r * 3, y);
					ctx.moveTo(x, y - r * 3);
					ctx.lineTo(x, y + r * 3);
					ctx.stroke();
				}
			}
		};

		const frame = (now: number) => {
			raf = requestAnimationFrame(frame);
			if (now - last < frameMs || document.hidden) return;
			last = now;
			t += reduce ? 0 : frameMs / 1000;
			ctx.clearRect(0, 0, w, h);
			mandala();
			glitter();
		};

		resize();
		const observer = new ResizeObserver(resize);
		observer.observe(canvas);
		if (reduce) {
			mandala();
			glitter();
		} else {
			raf = requestAnimationFrame(frame);
		}
		return () => {
			observer.disconnect();
			cancelAnimationFrame(raf);
		};
	}, [intensity, anchor, maxRadius]);

	return <canvas ref={ref} aria-hidden className={`pointer-events-none absolute inset-0 h-full w-full ${className}`} />;
}
