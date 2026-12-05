import { useEffect, useState, type PointerEvent } from 'react';
import { AnimatePresence, motion, useMotionValue, useReducedMotion, useSpring, useTransform } from 'framer-motion';

const THOUGHTS = [
	'Reading what you asked for...',
	'Picking colours and fonts...',
	'Writing your page...',
	'Adding the finishing touches...',
	'Almost there, checking it works...',
];
const THOUGHT_MS = 3200;
const COLOR = '#3b82f6';

/** Shown in the preview area while Jack builds, until the live preview is ready. */
export function JackBuilding() {
	const reduce = useReducedMotion();
	const [thought, setThought] = useState(0);
	const pointerX = useMotionValue(0);
	const pointerY = useMotionValue(0);
	const rotateY = useSpring(useTransform(pointerX, [-1, 1], [-14, 14]), { stiffness: 120, damping: 14 });
	const rotateX = useSpring(useTransform(pointerY, [-1, 1], [10, -10]), { stiffness: 120, damping: 14 });

	const tilt = (e: PointerEvent<HTMLDivElement>) => {
		const box = e.currentTarget.getBoundingClientRect();
		pointerX.set(((e.clientX - box.left) / box.width) * 2 - 1);
		pointerY.set(((e.clientY - box.top) / box.height) * 2 - 1);
	};
	const settle = () => {
		pointerX.set(0);
		pointerY.set(0);
	};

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
							className="relative rounded-2xl border border-slate-300 bg-white px-4 py-2.5 text-sm text-slate-900 shadow-lg dark:border-white/15 dark:bg-white/[0.07] dark:text-white"
						>
							{THOUGHTS[thought]}
							<span className="absolute -bottom-1.5 left-1/2 size-3 -translate-x-1/2 rotate-45 border-b border-r border-slate-300 bg-white dark:border-white/15 dark:bg-[#14171c]" />
						</motion.div>
					</AnimatePresence>
				</div>
				<div onPointerMove={tilt} onPointerLeave={settle} className="relative mt-4 [perspective:900px]">
					<div className="pointer-events-none absolute inset-x-6 bottom-0 h-8 rounded-[50%] bg-black/50 blur-xl" aria-hidden />
					<div className="pointer-events-none absolute left-1/2 top-1/3 size-56 -translate-x-1/2 -translate-y-1/2 rounded-full blur-3xl" style={{ background: `${COLOR}33` }} aria-hidden />
					<motion.div animate={reduce ? undefined : { rotateY: [-7, 7, -7] }} transition={{ duration: 7, repeat: Infinity, ease: 'easeInOut' }} style={{ transformStyle: 'preserve-3d' }}>
					<motion.div
						animate={reduce ? undefined : { y: [0, -6, 0] }}
						transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut' }}
						style={reduce ? undefined : { rotateX, rotateY, transformStyle: 'preserve-3d' }}
					>
						<img src="/troop/jack-coding.webp" alt="Jack at his laptop, building your website" width={719} height={805} className="relative h-64 w-auto drop-shadow-[0_24px_30px_rgba(0,0,0,0.45)] sm:h-72" draggable={false} />
					</motion.div>
					</motion.div>
				</div>
			</div>
			<div className="flex items-center gap-1.5" aria-hidden>
				{[0, 1, 2].map((i) => (
					<motion.span key={i} className="size-2 rounded-full" style={{ background: COLOR }} animate={reduce ? undefined : { opacity: [0.25, 1, 0.25] }} transition={{ duration: 1.2, repeat: Infinity, delay: i * 0.2 }} />
				))}
			</div>
			<div>
				<div className="text-base font-medium text-slate-900 dark:text-white">Jack is building your website</div>
				<p className="mt-1 text-sm text-slate-600 dark:text-white/55">Your live preview appears here as soon as it is ready.</p>
			</div>
		</div>
	);
}
