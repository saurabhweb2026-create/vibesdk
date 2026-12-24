import { useEffect, useState, type CSSProperties } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Shuffle } from 'lucide-react';
import { LANDING_LOOKS, hasPickedLook, setLandingLook, type LandingLook } from '@/lib/landing-looks';

const OUTFIT_NOTE: Record<LandingLook['outfit'], string> = {
	'': 'Team in everyday clothes',
	ethnic: 'Team in festive ethnic wear',
	beach: 'Team on a beach day',
	casual: 'Team in casuals',
	formal: 'Team suited up',
	party: 'Team dressed for a party',
	cowboy: 'Team as space cowboys',
};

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

/** A glossy sphere: a bright specular spot over the look's three colours, shaded underneath. */
function sphere(l: LandingLook): CSSProperties {
	return {
		background: [
			'radial-gradient(circle at 34% 28%, rgba(255,255,255,0.95) 0 6%, rgba(255,255,255,0.5) 12%, transparent 30%)',
			'radial-gradient(circle at 68% 80%, rgba(255,255,255,0.35) 0 5%, transparent 20%)',
			`radial-gradient(circle at 38% 32%, ${l.ball[0]} 0%, ${l.ball[1]} 78%)`,
		].join(', '),
		boxShadow: `inset -4px -6px 10px rgba(0,0,0,0.25), inset 3px 4px 8px rgba(255,255,255,0.4), 0 6px 14px -4px ${l.ball[1]}99`,
	};
}

/** A floating glass capsule of glossy bubbles. Each look recolours the page and dresses the team; the choice is remembered. */
export function LookPicker({ look, inline = false }: { look: LandingLook; inline?: boolean }) {
	const reduce = useReducedMotion();
	const [invite, setInvite] = useState(false);
	const [shown, setShown] = useState<string | null>(null);
	const [pop, setPop] = useState(0);
	// On a phone the floating panel shrinks to one bubble so it does not cover the page; a tap opens all seven.
	const [narrow] = useState(() => typeof window !== 'undefined' && window.innerWidth < 640);
	const [open, setOpen] = useState(inline || !narrow);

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
		if (!inline && narrow) window.setTimeout(() => setOpen(false), 1400);
	};
	const surprise = () => {
		const others = LANDING_LOOKS.filter((l) => l.id !== look.id);
		pick(others[Math.floor(Math.random() * others.length)].id);
	};
	const current = LANDING_LOOKS.find((l) => l.id === shown);

	return (
		<div className={inline ? 'relative mx-auto flex w-fit flex-col items-center gap-3' : 'fixed bottom-4 left-3 z-40 flex flex-col items-start gap-3 sm:bottom-6 sm:left-6'} style={{ perspective: '900px' }}>
			{inline && !current && <div className="font-label text-[10px] text-white/55">Try a look · the page and the team's clothes change</div>}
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
								<span className="text-white/65"> · {OUTFIT_NOTE[current.outfit]}</span>
							</>
						) : (
							<>Try a look. The whole page changes, and so do the team's clothes.</>
						)}
						<span aria-hidden className={`absolute -bottom-1.5 size-3 rotate-45 ${inline ? 'left-1/2 -translate-x-1/2' : 'left-6'}`} style={{ background: 'inherit', borderRight: '1px solid rgba(255,255,255,0.35)', borderBottom: '1px solid rgba(255,255,255,0.35)' }} />
					</motion.div>
				)}
			</AnimatePresence>

			<motion.div
				role="radiogroup"
				aria-label="Page look"
				className={`relative flex items-center rounded-full ${open ? 'gap-3 px-3 py-2.5' : 'p-2'}`}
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
						className="relative size-8 shrink-0 rounded-full"
						style={sphere(look)}
						animate={reduce ? undefined : { y: [0, -3, 0] }}
						transition={reduce ? undefined : { duration: 2.4, repeat: Infinity, ease: 'easeInOut' }}
						whileTap={{ scale: 0.9 }}
					/>
				)}
				{open && LANDING_LOOKS.map((l, i) => {
					const active = l.id === look.id;
					return (
						<motion.button
							key={l.id}
							type="button"
							role="radio"
							aria-checked={active}
							aria-label={l.name}
							title={l.name}
							onClick={() => pick(l.id)}
							className="relative size-7 shrink-0 rounded-full sm:size-8"
							style={sphere(l)}
							animate={reduce ? undefined : { y: active ? -3 : [0, -2, 0], scale: active ? 1.12 : 1 }}
							transition={
								reduce
									? undefined
									: active
										? { type: 'spring', stiffness: 400, damping: 14 }
										: { y: { duration: 2.4 + (i % 3) * 0.5, repeat: Infinity, ease: 'easeInOut', delay: i * 0.18 }, scale: { duration: 0.2 } }
							}
							whileHover={reduce ? undefined : { scale: 1.18, y: -4 }}
							whileTap={{ scale: 0.9 }}
						>
							{active && (
								<>
									<span aria-hidden className="pointer-events-none absolute -inset-[3px] rounded-full" style={{ boxShadow: `0 0 0 2px ${l.ball[1]}, 0 0 14px ${l.ball[1]}aa` }} />
									{!reduce && (
										<motion.span
											key={pop}
											aria-hidden
											className="pointer-events-none absolute inset-0 rounded-full"
											style={{ boxShadow: '0 0 0 2px rgba(255,255,255,0.9)' }}
											initial={{ opacity: 0.9, scale: 1 }}
											animate={{ opacity: 0, scale: 2.1 }}
											transition={{ duration: 0.6 }}
										/>
									)}
								</>
							)}
						</motion.button>
					);
				})}
				{open && <motion.button
					type="button"
					onClick={surprise}
					aria-label="Surprise me"
					title="Surprise me"
					className="ml-1 flex size-8 items-center justify-center rounded-full text-white"
					style={{
						background: 'radial-gradient(circle at 34% 28%, rgba(255,255,255,0.9) 0 6%, transparent 30%), conic-gradient(from 0deg, #f97316, #eab308, #22c55e, #06b6d4, #6366f1, #d946ef, #f97316)',
						boxShadow: 'inset -4px -6px 10px rgba(0,0,0,0.25), inset 3px 4px 8px rgba(255,255,255,0.4), 0 6px 14px -4px rgba(99,102,241,0.6)',
					}}
					whileHover={reduce ? undefined : { rotate: 180, scale: 1.15 }}
					whileTap={{ scale: 0.9 }}
				>
					<Shuffle className="size-3.5 drop-shadow" style={{ color: '#ffffff' }} />
				</motion.button>}
			</motion.div>
		</div>
	);
}
