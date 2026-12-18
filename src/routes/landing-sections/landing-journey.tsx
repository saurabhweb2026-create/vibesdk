import { motion, useReducedMotion } from 'framer-motion';

interface Stop {
	face: string;
	color: string;
	step: string;
	title: string;
	text: string;
}

const STOPS: Stop[] = [
	{ face: 'jack', color: '#3b82f6', step: 'Build', title: 'Website live', text: 'Jack builds and publishes it from your words.' },
	{ face: 'jack', color: '#8bf0c4', step: 'Get found', title: 'Your own domain', text: 'yourname.com in your name, first year free.' },
	{ face: 'john', color: '#ec4899', step: 'Promote', title: 'Ads and posts', text: 'John posts and runs ads on Instagram and Facebook.' },
	{ face: 'maria', color: '#14b8a6', step: 'Answer', title: 'Site and WhatsApp chat', text: 'Maria and Anni reply in seconds and take UPI payments.' },
	{ face: 'leo', color: '#f59e0b', step: 'Grow', title: 'New customers', text: 'Leo finds where they are and writes the first message.' },
	{ face: 'rita', color: '#a78bfa', step: 'Protect', title: 'Your reputation', text: 'Rita answers reviews and watches competitors.' },
];

/** The whole journey at a glance: one teammate per stage, joined by a glowing line. */
export function LandingJourney() {
	const reduce = useReducedMotion();
	return (
		<div className="relative mx-auto max-w-6xl px-5">
			<div className="pointer-events-none absolute left-10 right-10 top-[3.25rem] hidden h-px bg-gradient-to-r from-[#3b82f6] via-[#ec4899] to-[#a78bfa] opacity-40 lg:block" />
			{!reduce && (
				<motion.div
					className="pointer-events-none absolute top-[3.1rem] hidden size-2 rounded-full bg-white shadow-[0_0_16px_4px_rgba(139,240,196,0.7)] lg:block"
					initial={{ left: '2.5rem' }}
					animate={{ left: ['2.5rem', 'calc(100% - 2.5rem)'] }}
					transition={{ duration: 6, repeat: Infinity, ease: 'easeInOut' }}
				/>
			)}
			<ol className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
				{STOPS.map((s, i) => (
					<motion.li
						key={s.step}
						initial={{ opacity: 0, y: 14 }}
						animate={{ opacity: 1, y: 0 }}
						transition={{ delay: 0.15 + i * 0.08 }}
						className="relative flex flex-col items-center rounded-2xl border border-white/10 bg-white/[0.03] px-3 pb-5 pt-4 text-center backdrop-blur"
					>
						<span className="font-label text-[10px]" style={{ color: s.color }}>{String(i + 1).padStart(2, '0')} · {s.step}</span>
						<img
							src={`/troop/${s.face}-face.webp`}
							alt=""
							draggable={false}
							className="relative z-10 mt-2.5 size-12 rounded-full bg-[#0d0e14] object-cover"
							style={{ boxShadow: `0 0 0 2px ${s.color}, 0 0 22px ${s.color}66` }}
						/>
						<span className="mt-3 text-sm font-medium text-white">{s.title}</span>
						<span className="mt-1 text-xs leading-relaxed text-white/50">{s.text}</span>
					</motion.li>
				))}
			</ol>
		</div>
	);
}

/** Fixed futuristic backdrop: a faint perspective grid and slow colour glows. */
export function FutureBackdrop() {
	return (
		<div className="pointer-events-none fixed inset-0 -z-0 overflow-hidden" aria-hidden>
			<div
				className="absolute inset-0 opacity-[0.07]"
				style={{
					backgroundImage: 'linear-gradient(rgba(255,255,255,0.9) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.9) 1px, transparent 1px)',
					backgroundSize: '56px 56px',
					maskImage: 'radial-gradient(ellipse at 50% 30%, black 20%, transparent 75%)',
					WebkitMaskImage: 'radial-gradient(ellipse at 50% 30%, black 20%, transparent 75%)',
				}}
			/>
			<div className="absolute -left-40 top-[10%] size-[36rem] rounded-full bg-[#3b82f6] opacity-[0.12] blur-[120px]" />
			<div className="absolute -right-40 top-[45%] size-[34rem] rounded-full bg-[#a78bfa] opacity-[0.10] blur-[120px]" />
			<div className="absolute bottom-[-10%] left-[30%] size-[30rem] rounded-full bg-[#8bf0c4] opacity-[0.08] blur-[120px]" />
		</div>
	);
}
