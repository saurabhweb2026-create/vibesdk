import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { MandalaField } from './mandala-field';
import { BrandLogo } from './brand-mark';
import { useLandingLook } from '@/lib/landing-looks';

const SPLASH_TEAM: Array<{ id: string; color: string }> = [
	{ id: 'jack', color: '#3b82f6' },
	{ id: 'john', color: '#ec4899' },
	{ id: 'maria', color: '#14b8a6' },
	{ id: 'anni', color: '#22c55e' },
	{ id: 'leo', color: '#f59e0b' },
	{ id: 'rita', color: '#a78bfa' },
	{ id: 'zoya', color: '#fb923c' },
	{ id: 'arjun', color: '#38bdf8' },
	{ id: 'bob', color: '#cbd5e1' },
];

const LEAD = 'When you ask your team,';
const QUESTION = 'Are you available?...';
const FULL_TEXT = `${LEAD}\n${QUESTION}`;
const STORAGE_KEY = 'alwaysbro-splash-seen';
const TYPE_MS = 25;
const BRAND_HOLD_MS = 1400;

function alreadySeen(): boolean {
	try {
		return sessionStorage.getItem(STORAGE_KEY) === '1';
	} catch {
		return false;
	}
}

function markSeen(): void {
	try {
		sessionStorage.setItem(STORAGE_KEY, '1');
	} catch {
		// storage can be unavailable; the splash then simply shows again next load
	}
}

export function SplashScreen() {
	const reduceMotion = useReducedMotion();
	const look = useLandingLook();
	const dark = look.mode === 'dark';
	const [visible, setVisible] = useState(() => !alreadySeen());
	const [typed, setTyped] = useState(0);
	const [showBrand, setShowBrand] = useState(false);
	const typingDone = typed >= FULL_TEXT.length;

	useEffect(() => {
		if (!visible || typingDone) return;
		const typer = window.setInterval(() => {
			setTyped((n) => Math.min(n + 1, FULL_TEXT.length));
		}, reduceMotion ? 10 : TYPE_MS);
		return () => window.clearInterval(typer);
	}, [visible, typingDone, reduceMotion]);

	useEffect(() => {
		if (!visible || !typingDone || showBrand) return;
		const next = window.setTimeout(() => setShowBrand(true), 400);
		return () => window.clearTimeout(next);
	}, [visible, typingDone, showBrand]);

	useEffect(() => {
		if (!showBrand) return;
		const end = window.setTimeout(() => {
			markSeen();
			setVisible(false);
		}, BRAND_HOLD_MS);
		return () => window.clearTimeout(end);
	}, [showBrand]);

	const finish = () => {
		markSeen();
		setVisible(false);
	};

	return (
		<AnimatePresence>
			{visible && (
				<motion.div
					key="splash"
					role="dialog"
					aria-label="AlwaysBro"
					onClick={showBrand ? finish : undefined}
					data-mode={look.mode}
					data-look={look.id}
					className="lp fixed inset-0 z-[100] flex flex-col items-center justify-center overflow-hidden text-white"
					style={{ background: 'radial-gradient(ellipse at 50% 40%, var(--lp-surface) 0%, var(--lp-bg) 60%, var(--lp-bg) 100%)' }}
					initial={{ opacity: 1 }}
					exit={{ opacity: 0 }}
					transition={{ duration: 0.5 }}
				>
					<div aria-hidden className="pointer-events-none absolute -left-32 top-[8%] size-[30rem] rounded-full opacity-30 blur-[110px]" style={{ background: 'var(--lp-glow-a)' }} />
					<div aria-hidden className="pointer-events-none absolute -right-32 bottom-[6%] size-[30rem] rounded-full opacity-30 blur-[110px]" style={{ background: 'var(--lp-glow-b)' }} />
					<MandalaField anchor={0.5} intensity={1.5} spin={2.5} tone={dark ? 'dark' : 'light'} />
					<div className="pointer-events-none absolute inset-0" style={{ background: 'radial-gradient(ellipse at 50% 50%, color-mix(in oklab, var(--lp-bg) 80%, transparent) 0%, transparent 65%)' }} />
					<button
						type="button"
						onClick={finish}
						className="font-label absolute right-6 top-6 rounded-full px-3.5 py-1.5 text-[11px] text-white/70 transition-colors hover:text-white"
						style={{ background: 'linear-gradient(180deg, rgba(255,255,255,0.25), rgba(255,255,255,0.05))', border: '1px solid rgba(255,255,255,0.3)', boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.6), 0 8px 20px -10px rgba(0,0,0,0.5)' }}
					>
						Skip
					</button>
					<AnimatePresence mode="wait">
						{!showBrand ? (
							<motion.div
								key="question"
								className="relative flex flex-col items-center gap-8 px-6"
								exit={{ opacity: 0, y: -10 }}
								transition={{ duration: 0.3 }}
							>
								<p className="min-h-[1.5em] text-center text-4xl font-medium tracking-[-0.025em] sm:text-7xl">
									<span className="font-label mb-5 block min-h-[1.2em] text-xs font-normal text-[var(--lp-accent)] sm:text-sm">{FULL_TEXT.slice(0, Math.min(typed, LEAD.length))}</span>
									<span className="text-future">{typed > LEAD.length + 1 && FULL_TEXT.slice(LEAD.length + 1, typed)}</span>
									<span className="ml-0.5 inline-block w-[2px] animate-pulse bg-[var(--lp-accent)] align-middle">&nbsp;</span>
								</p>
							</motion.div>
						) : (
							<motion.div
								key="brand"
								className="relative flex cursor-pointer flex-col items-center gap-5"
								initial={{ opacity: 0, scale: 0.85 }}
								animate={{ opacity: 1, scale: 1 }}
								transition={{ duration: 0.5, ease: 'easeOut' }}
							>
								<motion.span
									initial={{ opacity: 0, scale: 0, rotate: -25 }}
									animate={{ opacity: 1, scale: [0, 1.25, 1], rotate: [-25, 10, 0] }}
									transition={{ duration: 0.7 }}
									className="relative flex size-36 items-center justify-center rounded-full"
									style={{
										background: 'radial-gradient(circle at 32% 26%, rgba(255,255,255,0.85) 0 8%, rgba(255,255,255,0.25) 16%, transparent 40%), linear-gradient(145deg, color-mix(in oklab, var(--lp-glow-a) 55%, transparent), color-mix(in oklab, var(--lp-glow-b) 55%, transparent))',
										boxShadow: 'inset -8px -12px 22px rgba(0,0,0,0.35), inset 6px 8px 16px rgba(255,255,255,0.35), 0 24px 50px -16px color-mix(in oklab, var(--lp-accent) 70%, transparent)',
									}}
								>
									<BrandLogo className="size-24" />
								</motion.span>
								<span className="text-5xl font-medium tracking-[-0.025em] sm:text-7xl">
									always<span className="text-future">bro</span>
								</span>
								<span className="font-label -mt-2 text-[11px] text-white/60">Your whole team, ready</span>
								<div className="mt-2 flex items-end gap-0.5 sm:gap-3">
									{SPLASH_TEAM.map((m, i) => (
										<motion.img
											key={m.id}
											src={`/troop/${m.id}${look.outfit && m.id !== 'bob' ? `-${look.outfit}` : ''}-wave.webp`}
											alt=""
											draggable={false}
											className="h-20 w-auto sm:h-44"
											style={{ filter: `drop-shadow(0 0 16px ${m.color}88)`, transformOrigin: '50% 100%' }}
											initial={reduceMotion ? false : { opacity: 0, y: 60 }}
											animate={reduceMotion ? { opacity: 1 } : { opacity: 1, y: [0, -6, 0], rotate: [-1.5, 1.5, -1.5] }}
											transition={
												reduceMotion
													? undefined
													: { opacity: { duration: 0.3, delay: 0.15 + i * 0.07 }, y: { duration: 2.6, repeat: Infinity, ease: 'easeInOut', delay: 0.15 + i * 0.07 }, rotate: { duration: 3, repeat: Infinity, ease: 'easeInOut', delay: i * 0.2 } }
											}
										/>
									))}
								</div>
							</motion.div>
						)}
					</AnimatePresence>
				</motion.div>
			)}
		</AnimatePresence>
	);
}
