import { useEffect, useState, type CSSProperties } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Sparkles } from 'lucide-react';
import { LANDING_LOOKS, hasPickedLook, setLandingLook, type LandingLook } from '@/lib/landing-looks';

/*
 * Glass and bubbles are drawn with plain rgba white and black on purpose: the landing page swaps
 * the white and black utilities in light looks, and a glossy highlight must stay white in every look.
 */
const GLASS: CSSProperties = {
	background: 'linear-gradient(180deg, rgba(255,255,255,0.30) 0%, rgba(255,255,255,0.08) 48%, rgba(255,255,255,0.03) 100%), color-mix(in oklab, var(--lp-surface) 72%, transparent)',
	border: '1px solid rgba(255,255,255,0.35)',
	boxShadow:
		'inset 0 1px 0 rgba(255,255,255,0.75), inset 0 -10px 18px -10px rgba(0,0,0,0.35), 0 18px 40px -14px rgba(0,0,0,0.55), 0 0 0 1px rgba(0,0,0,0.06), 0 0 30px -6px color-mix(in oklab, var(--lp-accent) 45%, transparent)',
	backdropFilter: 'blur(18px) saturate(1.6)',
	WebkitBackdropFilter: 'blur(18px) saturate(1.6)',
};

/** Each look is a tiny world: its sky and an emblem. */
const WORLD: Record<string, { sky: string }> = {
	daylight: { sky: 'linear-gradient(180deg, #7cc4ff 0%, #d9f0ff 70%, #a7f3d0 100%)' },
	marigold: { sky: 'linear-gradient(180deg, #fb923c 0%, #fde68a 75%, #fda4af 100%)' },
	midnight: { sky: 'linear-gradient(180deg, #05060a 0%, #1e2a52 100%)' },
	sunset: { sky: 'linear-gradient(180deg, #4c1030 0%, #f97316 70%, #fbbf24 100%)' },
	ocean: { sky: 'linear-gradient(180deg, #0c4a6e 0%, #0891b2 60%, #67e8f9 100%)' },
	galaxy: { sky: 'radial-gradient(circle at 70% 25%, #a855f7 0, transparent 40%), linear-gradient(180deg, #07031a, #3b1a8a)' },
	neon: { sky: 'linear-gradient(180deg, #02060f 0%, #0c1633 100%)' },
};

function Emblem({ id }: { id: string }) {
	const common = { viewBox: '0 0 40 40', className: 'absolute inset-0 size-full', 'aria-hidden': true } as const;
	if (id === 'daylight')
		return (
			<svg {...common}>
				<circle cx="29" cy="11" r="6" fill="#fde047" />
				<ellipse cx="11" cy="13" rx="6" ry="2.6" fill="#ffffff" opacity="0.9" />
			</svg>
		);
	if (id === 'marigold')
		return (
			<svg {...common}>
				{[0, 60, 120, 180, 240, 300].map((r) => (
					<ellipse key={r} cx="29" cy="7.5" rx="2.2" ry="3.6" fill="#ea580c" transform={`rotate(${r} 29 11)`} />
				))}
				<circle cx="29" cy="11" r="2" fill="#facc15" />
			</svg>
		);
	if (id === 'midnight')
		return (
			<svg {...common}>
				<circle cx="28" cy="11" r="5.5" fill="#eef1ff" />
				<circle cx="30.5" cy="9.5" r="5" fill="#0b1022" />
				{[[8, 7], [14, 13], [20, 6], [11, 18]].map(([x, y]) => <circle key={`${x}${y}`} cx={x} cy={y} r="0.9" fill="#ffffff" />)}
			</svg>
		);
	if (id === 'sunset')
		return (
			<svg {...common}>
				<circle cx="20" cy="20" r="8" fill="#ffd27a" />
				<rect x="0" y="20" width="40" height="20" fill="#7c2d12" opacity="0.55" />
			</svg>
		);
	if (id === 'ocean')
		return (
			<svg {...common}>
				<path d="M0 21 q5 -3 10 0 t10 0 t10 0 t10 0 V40 H0 Z" fill="#0e7490" opacity="0.7" />
				<circle cx="10" cy="10" r="1.6" fill="none" stroke="#e0f2fe" strokeWidth="0.8" />
				<circle cx="15" cy="15" r="1" fill="none" stroke="#e0f2fe" strokeWidth="0.8" />
			</svg>
		);
	if (id === 'galaxy')
		return (
			<svg {...common}>
				<circle cx="28" cy="11" r="4.5" fill="#c4b5fd" />
				<ellipse cx="28" cy="11" rx="8.5" ry="2" fill="none" stroke="#f0abfc" strokeWidth="1.2" transform="rotate(-18 28 11)" />
				<line x1="5" y1="6" x2="13" y2="10" stroke="#ffffff" strokeWidth="0.9" strokeLinecap="round" />
			</svg>
		);
	return (
		<svg {...common}>
			<path d="M23 4 L15 16 H21 L17 27 L27 13 H21 Z" fill="#22d3ee" style={{ filter: 'drop-shadow(0 0 2px #22d3ee)' }} />
			<circle cx="9" cy="9" r="1.4" fill="#e879f9" style={{ filter: 'drop-shadow(0 0 2px #e879f9)' }} />
		</svg>
	);
}

/** A glass orb holding the look's tiny world. */
function LookOrb({ l, active, big }: { l: LandingLook; active: boolean; big: boolean }) {
	const reduce = useReducedMotion();
	const w = WORLD[l.id] ?? WORLD.daylight;
	return (
		<span className={`relative block ${big ? 'size-8 sm:size-12' : 'size-9'}`}>
			{active && (
				<motion.span
					aria-hidden
					className="absolute -inset-[3px] rounded-full"
					style={{ background: `conic-gradient(from 0deg, ${l.ball[0]}, ${l.ball[1]}, ${l.ball[0]})`, filter: `drop-shadow(0 0 8px ${l.ball[1]})` }}
					animate={reduce ? undefined : { rotate: 360 }}
					transition={{ duration: 4, repeat: Infinity, ease: 'linear' }}
				/>
			)}
			<span className="absolute inset-0 overflow-hidden rounded-full" style={{ background: w.sky, boxShadow: `inset 0 0 0 1.5px rgba(255,255,255,0.55), inset 0 -6px 12px rgba(0,0,0,0.25), 0 8px 18px -8px ${l.ball[1]}` }}>
				<span className="absolute inset-[6%]">
					<Emblem id={l.id} />
				</span>
				<span aria-hidden className="absolute inset-0 rounded-full" style={{ background: 'radial-gradient(ellipse 60% 40% at 38% 18%, rgba(255,255,255,0.75), transparent 70%)' }} />
			</span>
		</span>
	);
}

/** Hover card: the look's name and mood, with three teammates already dressed for it. */
function LookPreview({ l, centred }: { l: LandingLook; centred: boolean }) {
	const w = WORLD[l.id] ?? WORLD.daylight;
	return (
		<motion.span
			initial={{ opacity: 0, y: 8, scale: 0.92 }}
			animate={{ opacity: 1, y: 0, scale: 1 }}
			exit={{ opacity: 0, y: 6, scale: 0.95 }}
			transition={{ type: 'spring', stiffness: 380, damping: 26 }}
			className={`pointer-events-none absolute bottom-[calc(100%+14px)] z-20 hidden w-44 overflow-hidden sm:block rounded-2xl text-left ${centred ? 'left-1/2 -translate-x-1/2' : '-left-2'}`}
			style={{ background: w.sky, boxShadow: '0 18px 40px -12px rgba(0,0,0,0.5), 0 0 0 1px rgba(255,255,255,0.4)' }}
		>
			<span className="relative flex h-24 items-end justify-center gap-0.5 pt-2">
				<span className="absolute inset-0 opacity-70">
					<Emblem id={l.id} />
				</span>
				{['jack', 'maria', 'arjun'].map((id) => (
					<img key={id} src={`/troop/sm/${id}${l.outfit ? `-${l.outfit}` : ''}-wave.webp`} alt="" draggable={false} className="relative h-[5.5rem] w-auto" style={{ filter: 'drop-shadow(0 4px 4px rgba(0,0,0,0.35))' }} />
				))}
			</span>
			<span className="block px-3 py-2" style={{ background: 'rgba(10,11,17,0.82)' }}>
				<span className="block text-[13px] font-medium" style={{ color: '#ffffff' }}>
					{l.name}
				</span>
				<span className="block text-[11px] leading-snug" style={{ color: 'rgba(255,255,255,0.7)' }}>
					{l.mood}
				</span>
			</span>
		</motion.span>
	);
}

/** A floating glass capsule of glossy bubbles. Each look recolours the page and dresses the team; the choice is remembered. */
export function LookPicker({ look, inline = false }: { look: LandingLook; inline?: boolean }) {
	const reduce = useReducedMotion();
	const [invite, setInvite] = useState(false);
	const [shown, setShown] = useState<string | null>(null);
	const [pop, setPop] = useState(0);
	// Floating, the panel rests as one bubble so it never covers the page; hover or tap opens all seven.
	const [open, setOpen] = useState(inline);

	useEffect(() => {
		if (inline || hasPickedLook()) return;
		const t = window.setTimeout(() => setInvite(true), 4000);
		return () => window.clearTimeout(t);
	}, [inline]);

	useEffect(() => {
		if (!shown) return;
		const t = window.setTimeout(() => setShown(null), 2600);
		return () => window.clearTimeout(t);
	}, [shown]);

	const pick = (id: string) => {
		setInvite(false);
		setLandingLook(id);
		setShown(id);
		setPop((n) => n + 1);
		if (!inline) window.setTimeout(() => setOpen(false), 1400);
	};
	// Surprise spins through the worlds like a slot machine, then lands on a new one.
	const [spinning, setSpinning] = useState(false);
	const surprise = () => {
		if (spinning) return;
		const others = LANDING_LOOKS.filter((l) => l.id !== look.id);
		const final = others[Math.floor(Math.random() * others.length)].id;
		if (reduce) return pick(final);
		setSpinning(true);
		let step = 0;
		const order = [...LANDING_LOOKS].sort(() => Math.random() - 0.5);
		const tick = () => {
			if (step >= 6) {
				setSpinning(false);
				pick(final);
				return;
			}
			setLandingLook(order[step % order.length].id);
			step += 1;
			window.setTimeout(tick, 90 + step * 25);
		};
		tick();
	};
	const [hover, setHover] = useState<string | null>(null);
	const current = LANDING_LOOKS.find((l) => l.id === shown);

	return (
		<div
			className={inline ? 'relative mx-auto flex w-fit flex-col items-center gap-3' : 'fixed bottom-4 left-3 z-40 flex flex-col items-start gap-3 sm:bottom-6 sm:left-6'}
			onMouseEnter={inline ? undefined : () => setOpen(true)}
			onMouseLeave={inline ? undefined : () => setOpen(false)}
		>
			{inline && !current && <div className="font-label text-[10px] text-white/55">Try a world · colours, sky and the team's clothes change</div>}
			<AnimatePresence>
				{(invite || current) && (
					<motion.div
						initial={{ opacity: 0, y: 10, scale: 0.9 }}
						animate={{ opacity: 1, y: 0, scale: 1 }}
						exit={{ opacity: 0, y: 8, scale: 0.95 }}
						transition={{ type: 'spring', stiffness: 320, damping: 22 }}
						className={`relative max-w-[17rem] rounded-[1.25rem] px-4 py-2.5 text-[13px] leading-snug text-white ${inline ? '' : 'ml-2'}`}
						style={GLASS}
					>
						{current ? (
							<>
								<span className="font-medium">{current.name}</span>
								<span className="text-white/65"> · {current.mood}</span>
							</>
						) : (
							<>Try a look. The page, the sky and the team's clothes all change.</>
						)}
						<span aria-hidden className={`absolute -bottom-1.5 size-3 rotate-45 ${inline ? 'left-1/2 -translate-x-1/2' : 'left-6'}`} style={{ background: 'inherit', borderRight: '1px solid rgba(255,255,255,0.35)', borderBottom: '1px solid rgba(255,255,255,0.35)' }} />
					</motion.div>
				)}
			</AnimatePresence>

			<motion.div
				role="radiogroup"
				aria-label="Page look"
				className={`relative flex items-center ${open ? (inline ? 'gap-2 rounded-[2rem] px-3 py-2.5 sm:gap-4 sm:px-5 sm:pb-2.5 sm:pt-3.5' : 'gap-2.5 rounded-full px-3 py-2.5') : 'rounded-full p-2'}`}
				style={{ ...GLASS, transformStyle: 'preserve-3d' }}
				initial={reduce ? false : { y: 20, opacity: 0 }}
				animate={reduce ? { opacity: 1 } : { y: [0, -3, 0], opacity: 1 }}
				transition={reduce ? undefined : { y: { duration: 5, repeat: Infinity, ease: 'easeInOut' }, opacity: { duration: 0.4 } }}
			>
				{invite && !reduce && (
					<motion.span
						aria-hidden
						className="pointer-events-none absolute inset-0 rounded-full"
						style={{ boxShadow: '0 0 0 2px var(--lp-accent)' }}
						animate={{ opacity: [0.9, 0], scale: [1, 1.18] }}
						transition={{ duration: 1.6, repeat: Infinity }}
					/>
				)}
{!open && (
					<motion.button
						type="button"
						onClick={() => setOpen(true)}
						aria-label={`Look: ${look.name}. Tap to change`}
						className="relative shrink-0 rounded-full"
						animate={reduce ? undefined : { y: [0, -3, 0] }}
						transition={reduce ? undefined : { duration: 2.4, repeat: Infinity, ease: 'easeInOut' }}
						whileTap={{ scale: 0.9 }}
					>
						<LookOrb l={look} active big={false} />
					</motion.button>
				)}
				{open &&
					LANDING_LOOKS.map((l, i) => {
						const active = l.id === look.id;
						return (
							<motion.button
								key={l.id}
								type="button"
								role="radio"
								aria-checked={active}
								aria-label={`${l.name}: ${l.mood}`}
								onClick={() => pick(l.id)}
								onMouseEnter={() => setHover(l.id)}
								onMouseLeave={() => setHover((h) => (h === l.id ? null : h))}
								onFocus={() => setHover(l.id)}
								onBlur={() => setHover(null)}
								className="relative shrink-0 rounded-full outline-none"
								initial={reduce ? false : { scale: 0, opacity: 0 }}
								animate={reduce ? undefined : { scale: active ? 1.12 : 1, opacity: 1, y: active ? -4 : [0, -2, 0] }}
								transition={
									reduce
										? undefined
										: {
												scale: { type: 'spring', stiffness: 420, damping: 16, delay: inline ? 0 : i * 0.04 },
												opacity: { duration: 0.2, delay: inline ? 0 : i * 0.04 },
												y: active ? { type: 'spring', stiffness: 400, damping: 14 } : { duration: 2.4 + (i % 3) * 0.5, repeat: Infinity, ease: 'easeInOut', delay: i * 0.18 },
											}
								}
								whileHover={reduce ? undefined : { scale: 1.1, y: -5 }}
								whileTap={{ scale: 0.88 }}
							>
								<span className="flex justify-center">
									<LookOrb l={l} active={active} big={inline} />
								</span>
								<AnimatePresence>{hover === l.id && <LookPreview l={l} centred={inline} />}</AnimatePresence>
								{inline && <span className={`font-label mt-1.5 hidden text-center sm:block text-[9px] transition-colors ${active ? 'text-white' : 'text-white/50'}`}>{l.name.split(' ')[0]}</span>}
								{active && !reduce && (
									<motion.span
										key={pop}
										aria-hidden
										className="pointer-events-none absolute inset-0 rounded-full"
										style={{ boxShadow: `0 0 0 3px ${l.ball[0]}` }}
										initial={{ opacity: 0.9, scale: 1 }}
										animate={{ opacity: 0, scale: 2.4 }}
										transition={{ duration: 0.7 }}
									/>
								)}
							</motion.button>
						);
					})}
				{open && (
					<motion.button
						type="button"
						onClick={surprise}
						aria-label="Surprise me"
						title="Surprise me"
						className={`ml-1 flex shrink-0 items-center justify-center rounded-full ${inline ? 'size-8 sm:mb-[18px] sm:size-12' : 'size-9'}`}
						style={{
							background: 'radial-gradient(circle at 30% 22%, rgba(255,255,255,0.9) 0 7%, transparent 32%), conic-gradient(from 0deg, #f97316, #eab308, #22c55e, #06b6d4, #6366f1, #d946ef, #f97316)',
							boxShadow: 'inset -4px -6px 10px rgba(0,0,0,0.25), 0 8px 16px -6px rgba(99,102,241,0.7)',
						}}
						animate={spinning ? { rotate: 720 } : { rotate: 0 }}
						transition={spinning ? { duration: 1.1, ease: 'easeInOut' } : { duration: 0 }}
						whileHover={reduce ? undefined : { scale: 1.15, rotate: 90 }}
						whileTap={{ scale: 0.9 }}
					>
						<Sparkles className="size-5" style={{ color: '#ffffff', filter: 'drop-shadow(0 1px 2px rgba(0,0,0,0.4))' }} />
					</motion.button>
				)}
			</motion.div>
		</div>
	);
}
