import type { CSSProperties } from 'react';

interface Petal {
	left: number;
	top: number;
	drift: number;
	size: number;
	dur: number;
	delay: number;
	color: string;
}

const PETALS: Petal[] = Array.from({ length: 16 }, (_, i) => ({
	left: 80 + ((i * 7) % 18),
	top: 4 + ((i * 5) % 18),
	drift: -(10 + ((i * 9) % 38)),
	size: 5 + (i % 4) * 2,
	dur: 9 + (i % 5) * 1.6,
	delay: -((i * 1.3) % 12),
	color: ['#ec4899', '#f59e0b', '#d1242a', '#fb7185'][i % 4],
}));

const GLINTS = Array.from({ length: 22 }, (_, i) => ({
	left: 30 + ((i * 17) % 62),
	top: 68 + ((i * 11) % 26),
	dur: 2.2 + (i % 5) * 0.7,
	delay: -((i * 0.9) % 5),
}));

const CLOUDS = [
	{ top: 6, w: 26, h: 9, dur: 90, delay: -10, opacity: 0.5 },
	{ top: 17, w: 20, h: 7, dur: 120, delay: -70, opacity: 0.4 },
	{ top: 11, w: 30, h: 8, dur: 150, delay: -40, opacity: 0.3 },
];

const BIRDS = [
	{ top: 14, delay: 0, scale: 1 },
	{ top: 11, delay: 0.6, scale: 0.8 },
	{ top: 17, delay: 1.1, scale: 0.9 },
	{ top: 13, delay: 1.8, scale: 0.7 },
	{ top: 19, delay: 2.4, scale: 0.75 },
];

/** The festival-of-India picture with living light: breathing sun, drifting clouds, a flock crossing, shimmering water and falling petals. */
export function IndiaScene({ className = '' }: { className?: string }) {
	return (
		<div className={`ib-scene relative w-full overflow-hidden bg-[#f1e8d4] h-[clamp(16rem,34vw,38rem)] ${className}`}>
			<div
				className="ib-drift absolute left-1/2 aspect-[16/9] -translate-x-1/2 -translate-y-1/2"
				style={{ width: 'max(100cqw, 177.78cqh)', top: 'calc(50% - min(4cqh, (max(56.25cqw, 100cqh) - 100cqh) / 2))' }}
			>
				<div className="ib-wash absolute inset-0">
					<img
						src="/media/india-footer.jpg"
						srcSet="/media/india-footer-sm.jpg 900w, /media/india-footer.jpg 1672w"
						sizes="100vw"
						alt=""
						loading="lazy"
						decoding="async"
						className="absolute inset-0 size-full scale-105 select-none object-cover [filter:blur(7px)_saturate(1.2)]"
					/>
				</div>
				<img
					src="/media/india-footer-sketch.jpg"
					srcSet="/media/india-footer-sketch-sm.jpg 900w, /media/india-footer-sketch.jpg 1672w"
					sizes="100vw"
					alt="Pen sketch of India: India Gate, the Taj Mahal, a Chola temple, the Himalayas and a classical dancer with a decorated elephant, washed with colour"
					loading="lazy"
					decoding="async"
					className="absolute inset-0 size-full select-none object-cover mix-blend-multiply"
				/>

				{CLOUDS.map((c) => (
					<span
						key={c.top}
						aria-hidden
						className="ib-cloud absolute rounded-full bg-white blur-2xl"
						style={{ top: `${c.top}%`, width: `${c.w}%`, height: `${c.h}%`, opacity: c.opacity, animationDuration: `${c.dur}s`, animationDelay: `${c.delay}s` }}
					/>
				))}

				<span aria-hidden className="ib-sun absolute rounded-full" style={{ left: '8%', top: '30%', width: '20%', height: '36%' }} />
				<span aria-hidden className="ib-rays absolute inset-0" />

				{BIRDS.map((b) => (
					<svg
						key={b.delay}
						aria-hidden
						viewBox="0 0 30 12"
						className="ib-bird absolute w-6 sm:w-8"
						style={{ top: `${b.top}%`, animationDelay: `${b.delay}s`, scale: String(b.scale) }}
					>
						<path className="ib-wing" d="M1 8 Q8 0 15 7 Q22 0 29 8" fill="none" stroke="#2b1d16" strokeWidth="1.8" strokeLinecap="round" />
					</svg>
				))}

				<span aria-hidden className="ib-water absolute" style={{ left: '28%', top: '66%', width: '70%', height: '30%' }} />
				{GLINTS.map((g, i) => (
					<span
						key={i}
						aria-hidden
						className="ib-glint absolute size-[3px] rounded-full bg-white"
						style={{ left: `${g.left}%`, top: `${g.top}%`, animationDuration: `${g.dur}s`, animationDelay: `${g.delay}s` }}
					/>
				))}

				{PETALS.map((p, i) => (
					<span
						key={i}
						aria-hidden
						className="ib-petal absolute rounded-[60%_40%_60%_40%]"
						style={
							{
								left: `${p.left}%`,
								top: `${p.top}%`,
								width: p.size,
								height: p.size * 0.7,
								background: p.color,
								animationDuration: `${p.dur}s`,
								animationDelay: `${p.delay}s`,
								'--drift': `${p.drift}vw`,
							} as CSSProperties
						}
					/>
				))}
			</div>
			<span aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-[24%] bg-gradient-to-b from-[#f6f0e4] via-[#f6f0e4]/50 to-transparent" />
		</div>
	);
}
