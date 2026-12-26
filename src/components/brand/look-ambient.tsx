import { useEffect, useRef, type CSSProperties } from 'react';
import { useReducedMotion } from 'framer-motion';

type Kind = 'bubble' | 'petal' | 'star' | 'lantern' | 'shoot' | 'spark';

const KIND: Record<string, Kind> = {
	daylight: 'bubble',
	marigold: 'petal',
	midnight: 'star',
	sunset: 'lantern',
	ocean: 'bubble',
	galaxy: 'shoot',
	neon: 'spark',
};

const COLORS: Record<string, string[]> = {
	daylight: ['#6ee7b7', '#93c5fd', '#c4b5fd'],
	marigold: ['#f97316', '#facc15', '#db2777', '#fb923c'],
	midnight: ['#ffffff', '#c7d2fe', '#8bf0c4'],
	sunset: ['#fbbf24', '#fb923c', '#f472b6'],
	ocean: ['#67e8f9', '#7dd3fc', '#99f6e4'],
	galaxy: ['#ffffff', '#f0abfc', '#93c5fd'],
	neon: ['#22d3ee', '#e879f9', '#60a5fa'],
};

/** Fixed positions and timings so the effect is calm and never reshuffles. */
const SEEDS = Array.from({ length: 18 }, (_, i) => ({
	left: (i * 53 + 7) % 100,
	top: (i * 31 + 11) % 100,
	size: 6 + ((i * 7) % 12),
	dur: 9 + ((i * 5) % 10),
	delay: -((i * 2.3) % 14),
}));

/**
 * A light effect that gives each look its own life (bubbles, petals, stars, lanterns, shooting stars, sparks),
 * plus a soft glow that follows the pointer. Nothing here takes clicks.
 */
export function LookAmbient({ look }: { look: string }) {
	const reduce = useReducedMotion();
	const glow = useRef<HTMLDivElement>(null);
	const kind = KIND[look] ?? 'bubble';
	const colors = COLORS[look] ?? COLORS.daylight;

	useEffect(() => {
		if (reduce || !window.matchMedia('(pointer: fine)').matches) return;
		let frame = 0;
		const move = (e: PointerEvent) => {
			cancelAnimationFrame(frame);
			frame = requestAnimationFrame(() => {
				glow.current?.style.setProperty('transform', `translate(${e.clientX - 200}px, ${e.clientY - 200}px)`);
				glow.current?.style.setProperty('opacity', '1');
			});
		};
		window.addEventListener('pointermove', move, { passive: true });
		return () => {
			cancelAnimationFrame(frame);
			window.removeEventListener('pointermove', move);
		};
	}, [reduce]);

	if (reduce) return null;

	return (
		<div aria-hidden className="pointer-events-none fixed inset-0 z-[1] overflow-hidden">
			<div ref={glow} className="absolute left-0 top-0 size-[400px] rounded-full opacity-0 transition-opacity duration-700" style={{ background: 'radial-gradient(circle, color-mix(in oklab, var(--lp-accent) 16%, transparent), transparent 65%)' }} />
			{SEEDS.map((s, i) => {
				const color = colors[i % colors.length];
				const style: CSSProperties = { left: `${s.left}%`, top: `${s.top}%`, animationDuration: `${s.dur}s`, animationDelay: `${s.delay}s` };
				if (kind === 'bubble')
					return <span key={i} className="lp-amb-rise absolute rounded-full" style={{ ...style, top: '100%', width: s.size * 1.6, height: s.size * 1.6, border: `1.5px solid ${color}`, background: `radial-gradient(circle at 30% 30%, rgba(255,255,255,0.7), transparent 40%), color-mix(in oklab, ${color} 18%, transparent)`, opacity: 0.55 }} />;
				if (kind === 'petal')
					return <span key={i} className="lp-amb-fall absolute" style={{ ...style, top: '-5%', width: s.size, height: s.size * 0.7, background: color, borderRadius: '70% 0 70% 0', opacity: 0.7 }} />;
				if (kind === 'star')
					return <span key={i} className="lp-twinkle absolute rounded-full" style={{ ...style, width: 2 + (i % 3), height: 2 + (i % 3), background: color, boxShadow: `0 0 8px ${color}`, animationDuration: `${2 + (i % 4)}s` }} />;
				if (kind === 'lantern')
					return <span key={i} className="lp-amb-rise absolute rounded-[40%]" style={{ ...style, top: '100%', width: s.size, height: s.size * 1.3, background: `linear-gradient(${color}, #f97316)`, boxShadow: `0 0 18px ${color}`, opacity: 0.65 }} />;
				if (kind === 'shoot')
					return i % 3 === 0 ? (
						<span key={i} className="lp-amb-shoot absolute h-[2px] w-24 rounded-full" style={{ ...style, top: `${s.top * 0.6}%`, background: `linear-gradient(90deg, transparent, ${color})`, animationDuration: `${6 + (i % 5)}s` }} />
					) : (
						<span key={i} className="lp-twinkle absolute rounded-full" style={{ ...style, width: 2, height: 2, background: color, animationDuration: `${2 + (i % 4)}s` }} />
					);
				return <span key={i} className="lp-amb-float absolute rounded-full" style={{ ...style, width: 4, height: 4, background: color, boxShadow: `0 0 12px 2px ${color}`, opacity: 0.8 }} />;
			})}
		</div>
	);
}
