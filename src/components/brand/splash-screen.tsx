import { memo, useEffect, useState } from 'react';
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
const STORAGE_KEY = 'alwaysbro-splash-seen';
const TYPE_MS = 55;
const BRAND_HOLD_MS = 1400;

function alreadySeen(): boolean {
	try {
		return sessionStorage.getItem(STORAGE_KEY) === '1';
	} catch {
		return false;
	}
}

/** The plain splash in index.html shows while the app loads; it fades out once this one is on screen. */
function dismissBootSplash(): void {
	const boot = document.getElementById('boot-splash');
	if (!boot) return;
	boot.style.opacity = '0';
	window.setTimeout(() => boot.remove(), 400);
}

/** Pictures the brand moment needs, fetched while the question types so nothing pops in late. */
function preload(sources: string[]): void {
	for (const src of sources) {
		const img = new Image();
		img.decoding = 'async';
		img.src = src;
	}
}

const Mandala = memo(MandalaField);

/**
 * Types a line without moving it: the whole line is laid out from the start and the untyped part stays
 * invisible, so the text never shifts and a gradient keeps its colours from the first letter to the last.
 */
function TypedLine({ text, count, className, cursor }: { text: string; count: number; className?: string; cursor?: boolean }) {
	return (
		<span className={className}>
			{text.slice(0, count)}
			{cursor && <span aria-hidden className="mx-[1px] inline-block h-[0.9em] w-[2px] translate-y-[0.08em] animate-pulse bg-[var(--lp-accent)]" />}
			<span className="invisible">{text.slice(count)}</span>
		</span>
	);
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
	// Text appears once the fonts are in, so letters never change shape or width mid-line.
	const [fontsReady, setFontsReady] = useState(() => typeof document === 'undefined' || !document.fonts || document.fonts.status === 'loaded');
	const typingDone = typed >= QUESTION.length;

	useEffect(() => {
		if (fontsReady) return;
		let done = false;
		const ready = () => {
			if (done) return;
			done = true;
			setFontsReady(true);
		};
		document.fonts.ready.then(ready, ready);
		const cap = window.setTimeout(ready, 900);
		return () => window.clearTimeout(cap);
	}, [fontsReady]);

	useEffect(() => {
		dismissBootSplash();
		if (!visible) return;
		preload(['/favicon.svg', ...SPLASH_TEAM.map((m) => `/troop/sm/${m.id}${look.outfit && m.id !== 'bob' ? `-${look.outfit}` : ''}-wave.webp`)]);
		// Preloading follows the look chosen when the splash opened.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, []);

	useEffect(() => {
		if (!visible || typingDone || !fontsReady) return;
		// The lead line is already on screen; the question starts after a short beat.
		let typer = 0;
		const start = window.setTimeout(() => {
			typer = window.setInterval(() => setTyped((n) => Math.min(n + 1, QUESTION.length)), reduceMotion ? 10 : TYPE_MS);
		}, 350);
		return () => {
			window.clearTimeout(start);
			window.clearInterval(typer);
		};
	}, [visible, typingDone, reduceMotion, fontsReady]);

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
					<div aria-hidden className="pointer-events-none absolute -left-32 top-[8%] size-[30rem] transform-gpu rounded-full opacity-30 blur-[110px]" style={{ background: 'var(--lp-glow-a)' }} />
					<div aria-hidden className="pointer-events-none absolute -right-32 bottom-[6%] size-[30rem] transform-gpu rounded-full opacity-30 blur-[110px]" style={{ background: 'var(--lp-glow-b)' }} />
					<Mandala anchor={0.5} intensity={1.5} spin={2.5} tone={dark ? 'dark' : 'light'} />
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
								initial={{ opacity: 0 }}
								animate={{ opacity: fontsReady ? 1 : 0 }}
								exit={{ opacity: 0, y: -10 }}
								transition={{ duration: 0.3 }}
							>
								<p className="text-center text-4xl font-medium tracking-[-0.025em] sm:text-7xl" aria-label={`${LEAD} ${QUESTION}`}>
									<motion.span
										className="font-label mb-5 block text-xs font-normal text-[var(--lp-accent)] sm:text-sm"
										initial={reduceMotion ? false : { opacity: 0, y: 6 }}
										animate={{ opacity: 1, y: 0 }}
										transition={{ duration: 0.35 }}
									>
										{LEAD}
									</motion.span>
									<TypedLine text={QUESTION} count={typed} className="text-future" cursor />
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
											src={`/troop/sm/${m.id}${look.outfit && m.id !== 'bob' ? `-${look.outfit}` : ''}-wave.webp`}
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
