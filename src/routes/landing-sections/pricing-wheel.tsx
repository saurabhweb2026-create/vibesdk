import { useCallback, useEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'framer-motion';
import { CREDIT_COSTS, FREE_DAILY_CREDITS, PLAN_SPECS, formatRupees, type PlanSpec } from 'shared/pricing';

const SIZE = 320;
const RADIUS = 150;
const CENTER = SIZE / 2;
const SLICE = 360 / PLAN_SPECS.length;
const SPIN_SPEED = 70; // degrees per second while spinning

const polar = (angle: number, radius: number): [number, number] => {
	const rad = ((angle - 90) * Math.PI) / 180;
	return [CENTER + radius * Math.cos(rad), CENTER + radius * Math.sin(rad)];
};

function slicePath(index: number): string {
	const [x1, y1] = polar(index * SLICE, RADIUS);
	const [x2, y2] = polar((index + 1) * SLICE, RADIUS);
	return `M${CENTER},${CENTER} L${x1},${y1} A${RADIUS},${RADIUS} 0 0 1 ${x2},${y2} Z`;
}

/** The slice under the pointer at the top of the wheel for a given rotation. */
function sliceAt(rotation: number): number {
	const normal = ((-rotation % 360) + 360) % 360;
	return Math.floor(normal / SLICE) % PLAN_SPECS.length;
}

interface WheelProps {
	onChoose: (plan: PlanSpec) => void;
}

/** Pricing as a wheel: it spins until the visitor stops it, and the teammate it lands on shows its price. */
export function PricingWheel({ onChoose }: WheelProps) {
	const reduceMotion = useReducedMotion();
	const [rotation, setRotation] = useState(0);
	const [spinning, setSpinning] = useState(!reduceMotion);
	const [picked, setPicked] = useState<number | null>(reduceMotion ? 0 : null);
	const velocity = useRef(SPIN_SPEED);
	const angle = useRef(0);
	const stopping = useRef(false);
	const frame = useRef<number | null>(null);
	const last = useRef(0);

	const tick = useCallback((now: number) => {
		const dt = Math.min(0.05, (now - last.current) / 1000);
		last.current = now;
		if (stopping.current) velocity.current *= Math.pow(0.04, dt);
		angle.current = (angle.current + velocity.current * dt) % 360;
		setRotation(angle.current);
		if (stopping.current && velocity.current < 3) {
			stopping.current = false;
			setSpinning(false);
			setPicked(sliceAt(angle.current));
			frame.current = null;
			return;
		}
		frame.current = requestAnimationFrame(tick);
	}, []);

	useEffect(() => {
		if (!spinning || frame.current !== null) return undefined;
		last.current = performance.now();
		frame.current = requestAnimationFrame(tick);
		return () => {
			if (frame.current !== null) cancelAnimationFrame(frame.current);
			frame.current = null;
		};
	}, [spinning, tick]);

	const stop = () => {
		if (!spinning || stopping.current) return;
		stopping.current = true;
	};

	const spin = () => {
		stopping.current = false;
		velocity.current = SPIN_SPEED + Math.random() * 40;
		setPicked(null);
		setSpinning(true);
	};

	const plan = picked !== null ? PLAN_SPECS[picked] : null;

	return (
		<div className="grid items-center gap-10 lg:grid-cols-[360px_1fr]">
			<div className="mx-auto w-full max-w-[360px]">
				<div className="relative">
					<div className="absolute left-1/2 top-[-6px] z-10 -translate-x-1/2" aria-hidden>
						<svg width="30" height="34" viewBox="0 0 30 34"><path d="M15 34 L2 6 Q15 -4 28 6 Z" fill="#ffffff" stroke="#0b0b14" strokeWidth="2" /></svg>
					</div>
					<svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="w-full" role="img" aria-label="Pricing wheel with Jack, John, Maria, Anni and the all in one pack">
						<g style={{ transform: `rotate(${rotation}deg)`, transformOrigin: `${CENTER}px ${CENTER}px` }}>
							{PLAN_SPECS.map((spec, i) => {
								const [tx, ty] = polar(i * SLICE + SLICE / 2, RADIUS * 0.66);
								const lit = picked === i;
								return (
									<g key={spec.id}>
										<path d={slicePath(i)} fill={spec.color} fillOpacity={lit ? 1 : 0.82} stroke="#0b0b14" strokeWidth="3" />
										<text
											x={tx}
											y={ty}
											fill="#fff"
											fontSize={spec.id === 'pro' ? 13 : 16}
											fontWeight="700"
											textAnchor="middle"
											dominantBaseline="middle"
											transform={`rotate(${i * SLICE + SLICE / 2} ${tx} ${ty})`}
										>
											{spec.name}
										</text>
									</g>
								);
							})}
						</g>
						<circle cx={CENTER} cy={CENTER} r="30" fill="#0b0b14" stroke="#ffffff33" strokeWidth="2" />
					</svg>
					<button
						type="button"
						onClick={spinning ? stop : spin}
						className="absolute left-1/2 top-1/2 size-[72px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-white text-xs font-bold uppercase tracking-wide text-black shadow-lg transition-transform hover:scale-105 active:scale-95"
					>
						{spinning ? 'Stop' : 'Spin'}
					</button>
				</div>
				<p className="mt-4 text-center text-sm text-white/50">{spinning ? 'Press Stop to see what it costs' : 'Press Spin to try another teammate'}</p>
			</div>

			<div className="min-h-[300px]">
				{plan ? (
					<div className="rounded-3xl border p-6 sm:p-8" style={{ borderColor: `${plan.color}99`, background: `${plan.color}12` }}>
						<div className="font-label text-xs" style={{ color: plan.color }}>{plan.tag.toUpperCase()}</div>
						<div className="mt-2 flex flex-wrap items-baseline gap-x-3">
							<h3 className="text-4xl font-medium tracking-tight">{plan.name}</h3>
							<div className="text-3xl font-medium">{formatRupees(plan.priceInr)}<span className="text-base text-white/50"> / month</span></div>
						</div>
						<p className="mt-2 text-white/75">{plan.headline}</p>
						<ul className="mt-5 space-y-2 text-sm text-white/75">
							{plan.includes.map((line) => (
								<li key={line} className="flex gap-2"><span style={{ color: plan.color }}>+</span>{line}</li>
							))}
						</ul>
						<div className="mt-6 flex flex-wrap items-center gap-3">
							<button type="button" onClick={() => onChoose(plan)} className="rounded-full bg-white px-6 py-2.5 text-sm font-medium text-black transition-colors hover:bg-white/85">
								Choose {plan.name}
							</button>
							<button type="button" onClick={spin} className="rounded-full border border-white/20 px-5 py-2.5 text-sm text-white transition-colors hover:bg-white/10">Spin again</button>
						</div>
					</div>
				) : (
					<div className="flex h-full min-h-[300px] flex-col justify-center rounded-3xl border border-white/10 bg-white/[0.03] p-6 sm:p-8">
						<div className="font-label text-xs text-white/50">HOW IT WORKS</div>
						<h3 className="mt-2 text-3xl font-medium tracking-tight">Pay for the teammate you need</h3>
						<p className="mt-3 max-w-md text-white/60">Every teammate has a small monthly price. What they do beyond that uses credits, about one rupee each, so you only pay for what you use.</p>
					</div>
				)}

				<div className="mt-5 grid gap-3 sm:grid-cols-2">
					<div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 text-sm text-white/65">
						<div className="font-medium text-white">Start free</div>
						{FREE_DAILY_CREDITS} free credits every day. Build and preview your website, no card needed. Going live or adding your domain needs a plan.
					</div>
					<div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 text-sm text-white/65">
						<div className="font-medium text-white">What credits buy</div>
						{CREDIT_COSTS.slice(0, 3).map((c) => `${c.label.replace(/^John |^Jack /, '')}: ${c.credits}`).join(' · ')}
					</div>
				</div>
			</div>
		</div>
	);
}
