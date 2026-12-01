import { useCallback, useEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'framer-motion';
import { CREDIT_COSTS, FREE_DAILY_CREDITS, PLAN_SPECS, formatRupees, type PlanSpec } from 'shared/pricing';

const SIZE = 320;
const RADIUS = 150;
const CENTER = SIZE / 2;
const SLICE = 360 / PLAN_SPECS.length;
const ACCENT = '#8bf0c4';
const TICKS = 72;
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
				<div className="relative" style={{ perspective: '900px' }}>
					<div className="relative" style={{ transform: 'rotateX(32deg)', transformStyle: 'preserve-3d' }}>
						<div className="absolute left-1/2 top-[-8px] z-10 -translate-x-1/2" aria-hidden>
							<svg width="28" height="34" viewBox="0 0 28 34">
								<defs>
									<linearGradient id="pointerGrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#ffffff" /><stop offset="1" stopColor="#8bf0c4" /></linearGradient>
								</defs>
								<path d="M14 34 L2 4 L26 4 Z" fill="url(#pointerGrad)" stroke="#06080b" strokeWidth="1.5" />
							</svg>
						</div>
						<svg viewBox={`0 0 ${SIZE} ${SIZE + 24}`} className="w-full" role="img" aria-label="Pricing wheel with Jack, John, Maria, Anni and the all in one pack">
							<defs>
								<radialGradient id="wheelShine" cx="35%" cy="28%" r="75%">
									<stop offset="0" stopColor="#ffffff" stopOpacity="0.45" />
									<stop offset="0.45" stopColor="#ffffff" stopOpacity="0.06" />
									<stop offset="1" stopColor="#000000" stopOpacity="0.35" />
								</radialGradient>
								<radialGradient id="hubGrad" cx="35%" cy="30%" r="80%">
									<stop offset="0" stopColor="#2a3a34" />
									<stop offset="1" stopColor="#06080b" />
								</radialGradient>
								{PLAN_SPECS.map((spec) => (
									<radialGradient key={spec.id} id={`slice-${spec.id}`} cx="50%" cy="50%" r="55%">
										<stop offset="0" stopColor={spec.color} stopOpacity="0.55" />
										<stop offset="1" stopColor={spec.color} stopOpacity="1" />
									</radialGradient>
								))}
								<filter id="wheelShadow" x="-20%" y="-20%" width="140%" height="160%"><feDropShadow dx="0" dy="14" stdDeviation="12" floodColor="#000000" floodOpacity="0.6" /></filter>
							</defs>
							<ellipse cx={CENTER} cy={CENTER + 40} rx={RADIUS + 10} ry={RADIUS * 0.28} fill="#8bf0c4" opacity="0.12" />
							{[18, 15, 12, 9, 6, 3].map((d) => (
								<circle key={d} cx={CENTER} cy={CENTER + d} r={RADIUS + 12} fill="#0a0d12" stroke={ACCENT} strokeOpacity="0.18" />
							))}
							<g filter="url(#wheelShadow)">
								<circle cx={CENTER} cy={CENTER} r={RADIUS + 12} fill="#10161c" stroke={ACCENT} strokeOpacity="0.6" strokeWidth="1.5" />
							</g>
							{Array.from({ length: TICKS }, (_, i) => {
								const [x1, y1] = polar((i * 360) / TICKS, RADIUS + 3);
								const [x2, y2] = polar((i * 360) / TICKS, RADIUS + (i % 6 === 0 ? 11 : 7));
								return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke={ACCENT} strokeOpacity={i % 6 === 0 ? 0.85 : 0.35} strokeWidth="1" />;
							})}
							<g style={{ transform: `rotate(${rotation}deg)`, transformOrigin: `${CENTER}px ${CENTER}px` }}>
								{PLAN_SPECS.map((spec, i) => {
									const [tx, ty] = polar(i * SLICE + SLICE / 2, RADIUS * 0.64);
									const lit = picked === i;
									return (
										<g key={spec.id}>
											<path d={slicePath(i)} fill={`url(#slice-${spec.id})`} fillOpacity={lit || picked === null ? 1 : 0.55} stroke="#06080b" strokeOpacity="0.55" strokeWidth="2" />
											<text
												x={tx}
												y={ty}
												fill="#ffffff"
												fontSize={spec.id === 'pro' ? 12 : 15}
												fontWeight="700"
												letterSpacing="2"
												fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
												textAnchor="middle"
												dominantBaseline="middle"
												style={{ textShadow: '0 2px 3px rgba(0,0,0,0.6)' }}
												transform={`rotate(${i * SLICE + SLICE / 2} ${tx} ${ty})`}
											>
												{spec.name.toUpperCase()}
											</text>
										</g>
									);
								})}
							</g>
							<circle cx={CENTER} cy={CENTER} r={RADIUS} fill="url(#wheelShine)" pointerEvents="none" />
							<circle cx={CENTER} cy={CENTER} r={RADIUS} fill="none" stroke="#ffffff" strokeOpacity="0.25" strokeWidth="1.5" />
							<circle cx={CENTER} cy={CENTER} r="44" fill="url(#hubGrad)" stroke={ACCENT} strokeOpacity="0.7" strokeWidth="1.5" />
						</svg>
						<button
							type="button"
							onClick={spinning ? stop : spin}
							style={{ top: `${(CENTER / (SIZE + 24)) * 100}%` }}
							className="font-label absolute left-1/2 size-[76px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-[#8bf0c4]/70 bg-[#8bf0c4]/10 text-xs tracking-[0.2em] text-[#8bf0c4] transition-colors hover:bg-[#8bf0c4] hover:text-black active:scale-95"
						>
							{spinning ? 'Stop' : 'Spin'}
						</button>
					</div>
				</div>
				<p className="font-label mt-5 text-center text-[11px] tracking-[0.18em] text-white/45">{spinning ? 'PRESS STOP TO SEE THE PRICE' : 'PRESS SPIN TO TRY ANOTHER'}</p>
			</div>

			<div className="min-h-[300px]">
				{plan ? (
					<div className="rounded-2xl border border-[#8bf0c4]/40 bg-white/[0.02] p-6 shadow-[0_0_40px_rgba(139,240,196,0.08)] sm:p-8">
						<div className="font-label text-[11px] tracking-[0.2em] text-[#8bf0c4]">{plan.tag.toUpperCase()}</div>
						<div className="mt-2 flex flex-wrap items-baseline gap-x-3">
							<h3 className="text-4xl font-medium tracking-tight">{plan.name}</h3>
							<div className="text-3xl font-medium">{formatRupees(plan.priceInr)}<span className="text-base text-white/50"> / month</span></div>
						</div>
						<p className="mt-2 text-white/75">{plan.headline}</p>
						<ul className="mt-5 space-y-2 text-sm text-white/75">
							{plan.includes.map((line) => (
								<li key={line} className="flex gap-2"><span className="text-[#8bf0c4]">+</span>{line}</li>
							))}
						</ul>
						<div className="mt-6 flex flex-wrap items-center gap-3">
							<button type="button" onClick={() => onChoose(plan)} className="rounded-full bg-[#8bf0c4] px-6 py-2.5 text-sm font-medium text-black transition-colors hover:bg-[#8bf0c4]/85">
								Choose {plan.name}
							</button>
							<button type="button" onClick={spin} className="rounded-full border border-white/20 px-5 py-2.5 text-sm text-white transition-colors hover:bg-white/10">Spin again</button>
						</div>
					</div>
				) : (
					<div className="flex h-full min-h-[300px] flex-col justify-center rounded-2xl border border-white/10 bg-white/[0.02] p-6 sm:p-8">
						<div className="font-label text-[11px] tracking-[0.2em] text-white/45">HOW IT WORKS</div>
						<h3 className="mt-2 text-3xl font-medium tracking-tight">Pay for the teammate you need</h3>
						<p className="mt-3 max-w-md text-white/60">Every teammate has a small monthly price. What they do beyond that uses credits, about one rupee each, so you only pay for what you use.</p>
					</div>
				)}

				<div className="mt-5 grid gap-3 sm:grid-cols-2">
					<div className="rounded-xl border border-white/10 bg-white/[0.02] p-4 text-sm text-white/65">
						<div className="font-medium text-white">Start free</div>
						{FREE_DAILY_CREDITS} free credits every day. Build and preview your website, no card needed. Going live or adding your domain needs a plan.
					</div>
					<div className="rounded-xl border border-white/10 bg-white/[0.02] p-4 text-sm text-white/65">
						<div className="font-medium text-white">What credits buy</div>
						{CREDIT_COSTS.slice(0, 3).map((c) => `${c.label.replace(/^John |^Jack /, '')}: ${c.credits}`).join(' · ')}
					</div>
				</div>
			</div>
		</div>
	);
}
