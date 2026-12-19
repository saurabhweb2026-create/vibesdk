import { useEffect, useState, type ComponentType } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { THEMES } from '@/lib/themes';
import { AnniScene, JohnScene, LeoScene, MariaScene, RitaScene } from './landing-scenes';

interface Member {
	id: 'jack' | 'john' | 'maria' | 'anni' | 'leo' | 'rita';
	isNew?: boolean;
	name: string;
	role: string;
	color: string;
	text: string;
}

const CREW: Member[] = [
	{ id: 'jack', name: 'Jack', role: 'Builds your website', color: '#3b82f6', text: 'Describe your business. Jack asks the right questions, then builds, edits and publishes a real website, with your own domain when you are ready.' },
	{ id: 'john', name: 'John', role: 'Runs your ads and posts', color: '#ec4899', text: 'John reads your finished site and writes ads, posts and short videos for Google, Facebook and Instagram, then schedules and posts them through Meta.' },
	{ id: 'maria', name: 'Maria', role: 'Answers your customers', color: '#14b8a6', text: 'A chat bubble on your site that answers from your real facts, 24 hours a day, and saves every lead who leaves their details.' },
	{ id: 'anni', name: 'Anni', role: 'Chats with your ad customers on WhatsApp', color: '#22c55e', text: 'When someone taps your Facebook or Instagram ad, Anni greets them on WhatsApp, answers from your facts, and hands the hot leads to you.' },
	{ id: 'leo', name: 'Leo', role: 'Finds your next customers', color: '#f59e0b', isNew: true, text: 'Tell Leo your area. He researches where your best customers spend time online and nearby, and gives you a weekly plan with messages ready to send.' },
	{ id: 'rita', name: 'Rita', role: 'Looks after your name online', color: '#a78bfa', isNew: true, text: 'Paste any Google, Instagram or Facebook review and Rita writes a calm, honest reply. She also keeps an eye on what nearby competitors are offering.' },
];

const ROTATE_MS = 16000;

function JackVisual() {
	const [i, setI] = useState(0);
	useEffect(() => {
		const t = window.setInterval(() => setI((n) => (n + 1) % THEMES.length), 1800);
		return () => window.clearInterval(t);
	}, []);
	const theme = THEMES[i];
	return (
		<div className="relative h-full w-full overflow-hidden rounded-2xl bg-[radial-gradient(ellipse_at_50%_40%,#1b1d24,#0b0b0d)]">
			<AnimatePresence mode="wait">
				<motion.img
					key={theme.id}
					src={`/themes/thumbs/${theme.id}.webp`}
					alt={`${theme.name} website made by Jack`}
					initial={{ opacity: 0, scale: 1.04 }}
					animate={{ opacity: 1, scale: 1 }}
					exit={{ opacity: 0 }}
					transition={{ duration: 0.5 }}
					className="h-full w-full object-contain p-3"
				/>
			</AnimatePresence>
			<div className="font-label absolute bottom-3 left-3 rounded-full bg-black/70 px-3 py-1 text-[11px] text-white/80">{theme.name} · {theme.bestFor}</div>
		</div>
	);
}

const VISUAL: Record<Member['id'], ComponentType<{ onInteract: () => void }>> = { jack: JackVisual, john: JohnScene, maria: MariaScene, anni: AnniScene, leo: LeoScene, rita: RitaScene };

export function LandingCrew() {
	const reduce = useReducedMotion();
	const [active, setActive] = useState(0);
	const [paused, setPaused] = useState(false);
	const [taken, setTaken] = useState(false);

	useEffect(() => {
		if (reduce || paused || taken) return;
		const t = window.setTimeout(() => setActive((n) => (n + 1) % CREW.length), ROTATE_MS);
		return () => window.clearTimeout(t);
	}, [active, paused, taken, reduce]);

	const Visual = VISUAL[CREW[active].id];

	return (
		<div className="mx-auto grid max-w-5xl gap-6 px-4 sm:px-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
			<div className="flex flex-col">
				{CREW.map((m, i) => {
					const on = i === active;
					return (
						<button key={m.id} type="button" onClick={() => {
							setActive(i);
							setTaken(false);
						}} className="w-full border-0 border-t border-solid border-white/10 bg-transparent py-3 text-left outline-none last:border-b focus:outline-none focus-visible:outline-none">
							<div className="flex items-end gap-4" aria-label={`${m.name}, ${m.role}`}>
								<motion.img
									whileHover={{ scale: 1.05, y: -4 }}
									transition={{ type: 'spring', stiffness: 300, damping: 18 }}
									src={`/troop/${m.id}-wave.webp`}
									alt={m.name}
									loading="lazy"
									className={`w-auto shrink-0 object-contain object-bottom transition-[height,opacity] duration-300 ${on ? 'h-32 sm:h-40' : 'h-16 opacity-80'}`}
									style={on ? { filter: `drop-shadow(0 0 18px ${m.color}66)` } : undefined}
								/>
								<span className="flex flex-col gap-1 pb-2">
									<span className="flex items-center gap-2">
										<span className="size-2.5 rounded-full" style={{ background: m.color, opacity: on ? 1 : 0.4 }} />
										<span className={`text-[1.6rem] font-medium leading-none tracking-[-0.025em] transition-colors ${on ? 'text-white' : 'text-white/40'}`}>{m.name}</span>
										{m.isNew && <span className="font-label rounded-full px-2 py-0.5 text-[9px] text-[#04120c]" style={{ background: m.color }}>NEW</span>}
									</span>
									<span className={`text-sm transition-colors sm:text-base ${on ? 'text-white/65' : 'text-white/35'}`}>{m.role}</span>
								</span>
							</div>
							<AnimatePresence initial={false}>
								{on && (
									<motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.3 }} className="overflow-hidden">
										<p className="pt-3 text-sm leading-relaxed text-white/60">{m.text}</p>
										<div className="mt-4 h-px w-full bg-white/10">
											{!reduce && !paused && !taken && (
												<motion.div key={active} className="h-px" style={{ background: m.color }} initial={{ width: 0 }} animate={{ width: '100%' }} transition={{ duration: ROTATE_MS / 1000, ease: 'linear' }} />
											)}
										</div>
									</motion.div>
								)}
							</AnimatePresence>
						</button>
					);
				})}
			</div>
			<div className="h-[30rem] w-full min-w-0 overflow-hidden lp-dark rounded-2xl border border-white/10 bg-[#07080c] p-1.5 shadow-[0_0_60px_rgba(139,240,196,0.06)]">
				<AnimatePresence mode="wait">
					<motion.div key={CREW[active].id} className="h-full w-full" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.35 }}>
						<Visual onInteract={() => setTaken(true)} />
					</motion.div>
				</AnimatePresence>
			</div>
		</div>
	);
}
