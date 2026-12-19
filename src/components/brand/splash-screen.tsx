import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { MandalaField } from './mandala-field';
import { BrandLogo } from './brand-mark';
import { GuestCharacter, WavingCharacter } from './waving-character';

const LEAD = 'When you ask your team,';
const QUESTION = 'Are you available?...';
const FULL_TEXT = `${LEAD}\n${QUESTION}`;
const STORAGE_KEY = 'alwaysbro-splash-seen';
const TYPE_MS = 25;
const BRAND_HOLD_MS = 1400;

/** The splash runs before the theme provider, so it reads the saved theme the same way (light by default). */
function savedMode(): 'light' | 'dark' {
	try {
		const saved = localStorage.getItem('mt-theme-v2');
		if (saved === 'dark') return 'dark';
		if (saved === 'system') return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
	} catch {
		// storage can be unavailable; fall back to the light default
	}
	return 'light';
}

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
	const [visible, setVisible] = useState(() => !alreadySeen());
	const [mode] = useState(savedMode);
	const light = mode === 'light';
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
					data-mode={mode}
					className={`fixed inset-0 z-[100] flex flex-col items-center justify-center ${light ? 'bg-[radial-gradient(ellipse_at_50%_40%,#ffffff_0%,#f4f6fb_55%,#e9edf6_100%)] text-[#0c1018]' : 'bg-[#0b0b0d] text-white'}`}
					initial={{ opacity: 1 }}
					exit={{ opacity: 0 }}
					transition={{ duration: 0.5 }}
				>
					<MandalaField anchor={0.5} intensity={light ? 1.5 : 1.1} spin={2.5} tone={mode} />
					<div className={`pointer-events-none absolute inset-0 ${light ? 'bg-[radial-gradient(ellipse_at_50%_50%,rgba(255,255,255,0.85)_0%,transparent_65%)]' : 'bg-[radial-gradient(ellipse_at_50%_50%,rgba(11,11,13,0.65)_0%,transparent_70%)]'}`} />
					<button type="button" onClick={finish} className={`font-label absolute right-6 top-6 rounded-full border px-3 py-1 text-[11px] transition-colors ${light ? 'border-black/10 text-black/55 hover:text-black' : 'border-white/10 text-white/50 hover:text-white'}`}>Skip</button>
					<AnimatePresence mode="wait">
						{!showBrand ? (
							<motion.div
								key="question"
								className="relative flex flex-col items-center gap-8 px-6"
								exit={{ opacity: 0, y: -10 }}
								transition={{ duration: 0.3 }}
							>
								<p className="min-h-[1.5em] text-center text-4xl font-medium tracking-[-0.025em] sm:text-7xl">
									<span className={`font-label mb-5 block min-h-[1.2em] text-xs font-normal sm:text-sm ${light ? 'text-[#0b8a5e]' : 'text-[#8bf0c4]/80'}`}>{FULL_TEXT.slice(0, Math.min(typed, LEAD.length))}</span>
									{typed > LEAD.length + 1 && FULL_TEXT.slice(LEAD.length + 1, typed)}
									<span className={`ml-0.5 inline-block w-[2px] animate-pulse align-middle ${light ? 'bg-[#0b8a5e]' : 'bg-[#8bf0c4]'}`}>&nbsp;</span>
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
									className="flex size-32 items-center justify-center "
								>
									<BrandLogo className="size-32" />
								</motion.span>
								<span className="text-5xl font-medium tracking-[-0.025em] sm:text-7xl">
									always<span className={light ? 'text-[#2f6bff]' : 'text-[#5b8dff]'}>bro</span>
								</span>
								<div className="mt-2 flex items-end gap-1.5 sm:gap-6">
									<WavingCharacter person="jack" color="#3b82f6" className="h-28 sm:h-56" />
									<WavingCharacter person="john" color="#ec4899" className="h-28 sm:h-56" delay={0.3} />
									<WavingCharacter person="maria" color="#14b8a6" className="h-28 sm:h-56" delay={0.6} />
									<WavingCharacter person="anni" color="#22c55e" className="h-28 sm:h-56" delay={0.9} />
									<GuestCharacter person="leo" color="#f59e0b" className="h-28 sm:h-56" delay={1.2} />
									<GuestCharacter person="rita" color="#a78bfa" className="h-28 sm:h-56" delay={1.5} />
								</div>
							</motion.div>
						)}
					</AnimatePresence>
				</motion.div>
			)}
		</AnimatePresence>
	);
}
