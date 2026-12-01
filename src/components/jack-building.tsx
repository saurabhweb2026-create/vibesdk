import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { WavingCharacter } from '@/components/brand/waving-character';

const THOUGHTS = [
	'Reading what you asked for...',
	'Picking colours and fonts...',
	'Writing your page...',
	'Adding the finishing touches...',
	'Almost there, checking it works...',
];
const THOUGHT_MS = 3200;
const COLOR = '#3b82f6';

function Laptop() {
	return (
		<svg viewBox="0 0 120 84" aria-hidden className="w-full">
			<rect x="14" y="4" width="92" height="60" rx="6" fill="#1f2937" stroke="#374151" strokeWidth="2" />
			<circle cx="60" cy="34" r="9" fill={COLOR} opacity="0.9" />
			<path d="M56 34l3 3 6-7" stroke="#fff" strokeWidth="2.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
			<path d="M4 68h112l-8 12H12z" fill="#374151" />
			<rect x="46" y="68" width="28" height="3" rx="1.5" fill="#4b5563" />
		</svg>
	);
}

/** Shown in the preview area while Jack builds, until the live preview is ready. */
export function JackBuilding() {
	const reduce = useReducedMotion();
	const [thought, setThought] = useState(0);

	useEffect(() => {
		const t = window.setInterval(() => setThought((n) => (n + 1) % THOUGHTS.length), THOUGHT_MS);
		return () => window.clearInterval(t);
	}, []);

	return (
		<div className="flex h-full w-full flex-col items-center justify-center gap-6 px-6 text-center">
			<div className="relative">
				<div className="absolute -top-16 left-1/2 w-60 -translate-x-1/2">
					<AnimatePresence mode="wait">
						<motion.div
							key={thought}
							initial={{ opacity: 0, y: 6 }}
							animate={{ opacity: 1, y: 0 }}
							exit={{ opacity: 0, y: -6 }}
							transition={{ duration: 0.3 }}
							className="relative rounded-2xl border border-white/15 bg-white/[0.07] px-4 py-2.5 text-sm text-white shadow-lg"
						>
							{THOUGHTS[thought]}
							<span className="absolute -bottom-1.5 left-1/2 size-3 -translate-x-1/2 rotate-45 border-b border-r border-white/15 bg-[#14171c]" />
						</motion.div>
					</AnimatePresence>
				</div>
				<motion.div animate={reduce ? undefined : { y: [0, -4, 0] }} transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut' }} className="relative mt-4">
					<WavingCharacter person="jack" color={COLOR} className="h-72" />
					<motion.div
						className="absolute bottom-[24%] left-1/2 w-[78%] -translate-x-1/2"
						animate={reduce ? undefined : { rotate: [-1.5, 1.5, -1.5] }}
						transition={{ duration: 1.6, repeat: Infinity, ease: 'easeInOut' }}
					>
						<Laptop />
					</motion.div>
				</motion.div>
			</div>
			<div className="flex items-center gap-1.5" aria-hidden>
				{[0, 1, 2].map((i) => (
					<motion.span key={i} className="size-2 rounded-full" style={{ background: COLOR }} animate={reduce ? undefined : { opacity: [0.25, 1, 0.25] }} transition={{ duration: 1.2, repeat: Infinity, delay: i * 0.2 }} />
				))}
			</div>
			<div>
				<div className="text-base font-medium text-white">Jack is building your website</div>
				<p className="mt-1 text-sm text-white/55">Your live preview appears here as soon as it is ready.</p>
			</div>
		</div>
	);
}
