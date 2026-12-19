import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { AnimatePresence, MotionConfig, motion, useInView } from 'framer-motion';
import { Check, Heart, Lock, MapPin, MessageCircle, Star } from 'lucide-react';
import { ShareRow } from './share-row';

/* One small business, one day, six teammates. Each chapter adds to the same scene. */

type Face = 'jack' | 'john' | 'maria' | 'anni' | 'leo' | 'rita';

interface Chapter {
	kicker: string;
	title: string;
	text: string;
	cast: Face[];
	color: string;
}

const CHAPTERS: Chapter[] = [
	{ kicker: '7:00 am · The idea', title: 'Priya bakes. She has no time for websites.', text: 'She types one line about her home bakery in Pune. That is all the brief her team needs.', cast: [], color: '#8bf0c4' },
	{ kicker: '7:05 am · Jack', title: 'Jack builds the website.', text: 'Menu, prices, photos and an order form, written in her words and live in minutes.', cast: ['jack'], color: '#3b82f6' },
	{ kicker: '7:10 am · Your domain', title: 'It gets a real address.', text: 'priyasbakes.com, registered in her name, secure, connected by itself. The first year is free.', cast: ['jack'], color: '#8bf0c4' },
	{ kicker: '9:00 am · John', title: 'John tells the city.', text: 'A reel of the morning bake goes out on Instagram and Facebook, with an ad for people nearby.', cast: ['john'], color: '#ec4899' },
	{ kicker: '11:30 am · Maria and Anni', title: 'Customers start talking.', text: 'Maria answers on the website, Anni on WhatsApp. Prices from her profile, payment by UPI.', cast: ['maria', 'anni'], color: '#14b8a6' },
	{ kicker: '3:00 pm · Leo', title: 'Leo finds the next customers.', text: 'Offices nearby order cakes every Friday. Leo lists them and writes the first message.', cast: ['leo'], color: '#f59e0b' },
	{ kicker: '6:00 pm · Rita', title: 'Rita looks after her name.', text: 'A new review comes in. Rita writes a warm reply and notes what other bakeries are offering.', cast: ['rita'], color: '#a78bfa' },
	{ kicker: 'Next morning', title: 'Priya wakes up to a report.', text: 'One email: orders, leads, posts and reviews. Her team worked while she baked.', cast: ['jack', 'john', 'maria', 'anni', 'leo', 'rita'], color: '#8bf0c4' },
];

const GLOW: Record<Face, string> = { jack: '#3b82f6', john: '#ec4899', maria: '#14b8a6', anni: '#22c55e', leo: '#f59e0b', rita: '#a78bfa' };

const pop = { initial: { opacity: 0, y: 16, scale: 0.96 }, animate: { opacity: 1, y: 0, scale: 1 }, exit: { opacity: 0, y: 10, scale: 0.98 }, transition: { type: 'spring', stiffness: 260, damping: 24 } } as const;

function CountUp({ to, prefix = '' }: { to: number; prefix?: string }) {
	const [n, setN] = useState(0);
	useEffect(() => {
		setN(0);
		const step = Math.max(1, Math.round(to / 24));
		const t = window.setInterval(() => setN((v) => (v + step >= to ? (window.clearInterval(t), to) : v + step)), 40);
		return () => window.clearInterval(t);
	}, [to]);
	return <>{prefix}{n.toLocaleString('en-IN')}</>;
}

function Typed({ text }: { text: string }) {
	const [n, setN] = useState(0);
	useEffect(() => {
		setN(0);
		const t = window.setInterval(() => setN((v) => (v >= text.length ? (window.clearInterval(t), v) : v + 1)), 28);
		return () => window.clearInterval(t);
	}, [text]);
	return (
		<>
			{text.slice(0, n)}
			<span className="ml-0.5 inline-block h-[1em] w-px animate-pulse bg-[#8bf0c4] align-[-2px]" />
		</>
	);
}

function Card({ children, className = '', color }: { children: ReactNode; className?: string; color?: string }) {
	return (
		<motion.div
			{...pop}
			className={`absolute rounded-2xl border bg-[#0d0f16]/95 p-3 shadow-2xl backdrop-blur ${className}`}
			style={{ borderColor: color ? `${color}66` : 'rgba(255,255,255,0.12)', boxShadow: color ? `0 0 30px ${color}22` : undefined }}
		>
			{children}
		</motion.div>
	);
}

/** The shared scene. Everything up to the current chapter stays on screen, so the story builds. */
function Stage({ step }: { step: number }) {
	const cast = CHAPTERS[step].cast;
	const built = step >= 1;
	return (
		<div className="relative h-full w-full overflow-hidden rounded-[1.75rem] border border-white/10 bg-[radial-gradient(ellipse_at_50%_0%,#141826,#07080c_70%)]">
			<div
				className="pointer-events-none absolute inset-0 opacity-[0.06]"
				style={{ backgroundImage: 'linear-gradient(rgba(255,255,255,1) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,1) 1px, transparent 1px)', backgroundSize: '32px 32px' }}
			/>
			<motion.div className="pointer-events-none absolute -top-24 left-1/2 size-80 -translate-x-1/2 rounded-full blur-[90px]" animate={{ backgroundColor: CHAPTERS[step].color, opacity: 0.22 }} transition={{ duration: 0.8 }} />

			{/* the prompt, before anything exists */}
			<AnimatePresence>
				{step === 0 && (
					<Card className="left-1/2 top-1/2 w-[86%] max-w-md -translate-x-1/2 -translate-y-1/2" color="#8bf0c4">
						<div className="font-label text-[10px] text-white/45">Priya types</div>
						<p className="mt-2 min-h-[3rem] text-base text-white"><Typed text="A website for my home bakery in Pune. Cakes, cookies, orders on WhatsApp." /></p>
						<div className="mt-3 flex justify-end"><span className="rounded-full bg-white px-4 py-1.5 text-xs font-medium text-black">Build it</span></div>
					</Card>
				)}
			</AnimatePresence>

			{/* the website, assembling */}
			<AnimatePresence>
				{built && (
					<motion.div {...pop} className="absolute left-[6%] top-[7%] w-[62%] overflow-hidden rounded-xl border border-white/10 bg-[#fbf7f1] text-[#2a1d12] shadow-2xl">
						<div className="flex items-center gap-1.5 border-b border-black/10 bg-[#efe8dd] px-2.5 py-1.5">
							{['#f87171', '#fbbf24', '#34d399'].map((c) => <span key={c} className="size-2 rounded-full" style={{ background: c }} />)}
							<div className="ml-2 flex min-w-0 flex-1 items-center gap-1 rounded-md bg-white px-2 py-0.5 text-[10px] text-black/60">
								{step >= 2 ? (
									<>
										<Lock className="size-2.5 text-emerald-600" />
										<motion.span key="dom" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="truncate font-medium text-black">priyasbakes.com</motion.span>
									</>
								) : (
									<span className="truncate">preview.alwaysbro.com/priya-bakes</span>
								)}
							</div>
						</div>
						<div className="p-3">
							<motion.div initial={{ width: 0 }} animate={{ width: '62%' }} transition={{ delay: 0.2, duration: 0.5 }} className="h-3 rounded bg-[#c2410c]" />
							<motion.div initial={{ width: 0 }} animate={{ width: '44%' }} transition={{ delay: 0.35, duration: 0.5 }} className="mt-1.5 h-2 rounded bg-black/15" />
							<div className="mt-3 grid grid-cols-3 gap-1.5">
								{['#fda4af', '#fcd34d', '#c4b5fd'].map((c, i) => (
									<motion.div key={c} initial={{ opacity: 0, scale: 0.7 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.5 + i * 0.12 }} className="aspect-[4/3] rounded-md" style={{ background: `linear-gradient(140deg, ${c}, #fff)` }} />
								))}
							</div>
							<motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.9 }} className="mt-2.5 inline-block rounded-full bg-[#2a1d12] px-3 py-1 text-[10px] text-white">Order now</motion.div>
						</div>
					</motion.div>
				)}
			</AnimatePresence>

			<AnimatePresence>
				{step === 2 && (
					<Card className="left-[34%] top-[50%] w-52" color="#8bf0c4">
						<div className="flex items-center gap-1.5 text-xs text-[#8bf0c4]"><Check className="size-3.5" strokeWidth={3} /> Domain registered</div>
						<div className="mt-1 text-sm font-medium text-white">priyasbakes.com</div>
						<div className="text-[11px] text-white/50">In Priya's name · first year free</div>
					</Card>
				)}
			</AnimatePresence>

			{/* John's reel */}
			<AnimatePresence>
				{step >= 3 && (
					<Card className="right-[5%] top-[6%] w-36" color="#ec4899">
						<div className="aspect-[4/5] rounded-lg bg-[linear-gradient(160deg,#f472b6,#7c3aed)] p-2">
							<div className="font-label text-[8px] text-white/80">Reel · Instagram</div>
							<div className="mt-10 text-xs font-medium leading-tight text-white">4 am. The ovens are on.</div>
						</div>
						<div className="mt-2 flex items-center gap-3 text-[11px] text-white/70">
							<span className="flex items-center gap-1"><Heart className="size-3 fill-[#ec4899] text-[#ec4899]" /><CountUp to={step === 3 ? 482 : 1260} /></span>
							<span className="flex items-center gap-1"><MessageCircle className="size-3" /><CountUp to={step === 3 ? 37 : 96} /></span>
						</div>
					</Card>
				)}
			</AnimatePresence>

			{/* Maria and Anni */}
			<AnimatePresence>
				{step === 4 && (
					<Card className="left-[30%] top-[42%] w-48" color="#14b8a6">
						<div className="font-label text-[9px] text-[#5eead4]">Website chat · Maria</div>
						<div className="mt-1.5 rounded-xl rounded-br-sm bg-white/10 px-2.5 py-1.5 text-[11px] text-white/85">Do you have eggless chocolate cake?</div>
						<div className="mt-1.5 rounded-xl rounded-bl-sm bg-[#14b8a6]/25 px-2.5 py-1.5 text-[11px] text-white">Yes! 1 kg is ₹850. Want me to book Saturday?</div>
					</Card>
				)}
			</AnimatePresence>
			<AnimatePresence>
				{step === 4 && (
					<Card className="right-[3%] top-[62%] w-48" color="#22c55e">
						<div className="font-label text-[9px] text-[#86efac]">WhatsApp · Anni</div>
						<div className="mt-1.5 rounded-xl bg-[#22c55e]/20 px-2.5 py-1.5 text-[11px] text-white">Here is your UPI link. Order confirmed for Saturday.</div>
						<motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.8 }} className="mt-2 flex items-center gap-1.5 rounded-lg bg-white/10 px-2 py-1 text-[11px] text-[#86efac]">
							<Check className="size-3" strokeWidth={3} /> Paid ₹850 by UPI
						</motion.div>
					</Card>
				)}
			</AnimatePresence>

			{/* Leo's map */}
			<AnimatePresence>
				{step === 5 && (
					<Card className="right-[4%] top-[50%] w-56" color="#f59e0b">
						<div className="font-label text-[9px] text-[#fbbf24]">Leo · customers nearby</div>
						<div className="relative mt-2 h-20 overflow-hidden rounded-lg bg-[#1a1407]">
							<div className="absolute inset-0 opacity-30" style={{ backgroundImage: 'linear-gradient(#f59e0b33 1px, transparent 1px), linear-gradient(90deg, #f59e0b33 1px, transparent 1px)', backgroundSize: '14px 14px' }} />
							{[[18, 30], [52, 20], [70, 58], [34, 64], [84, 26]].map(([x, y], i) => (
								<motion.span key={i} initial={{ scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: 0.2 + i * 0.15, type: 'spring' }} className="absolute" style={{ left: `${x}%`, top: `${y}%` }}>
									<MapPin className="size-4 fill-[#f59e0b] text-[#1a1407]" />
								</motion.span>
							))}
						</div>
						<div className="mt-2 text-[11px] text-white/75">5 offices order cakes on Fridays. Message ready.</div>
					</Card>
				)}
			</AnimatePresence>

			{/* Rita */}
			<AnimatePresence>
				{step === 6 && (
					<Card className="right-[4%] top-[50%] w-56" color="#a78bfa">
						<div className="flex items-center justify-between">
							<span className="text-[11px] text-white/80">Ananya on Google</span>
							<span className="flex">{[0, 1, 2, 3, 4].map((i) => <Star key={i} className="size-3 fill-[#fbbf24] text-[#fbbf24]" />)}</span>
						</div>
						<div className="mt-1 text-[11px] text-white/55">Best eggless cake in Kothrud!</div>
						<motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.7 }} className="mt-2 rounded-lg bg-[#a78bfa]/20 px-2.5 py-1.5 text-[11px] text-white">
							Thank you Ananya! See you for the next birthday.
						</motion.div>
					</Card>
				)}
			</AnimatePresence>

			{/* the morning report */}
			<AnimatePresence>
				{step === 7 && (
					<Card className="left-1/2 top-[40%] w-[80%] max-w-sm -translate-x-1/2" color="#8bf0c4">
						<div className="font-label text-[10px] text-[#8bf0c4]">Good morning, Priya</div>
						<div className="mt-2 grid grid-cols-3 gap-2 text-center">
							{[
								{ label: 'Orders', value: 9 },
								{ label: 'New leads', value: 14 },
								{ label: 'Paid by UPI', value: 7650, prefix: '₹' },
							].map((s) => (
								<div key={s.label} className="rounded-lg bg-white/[0.05] px-1 py-2">
									<div className="text-lg font-medium text-white"><CountUp to={s.value} prefix={s.prefix} /></div>
									<div className="text-[10px] text-white/50">{s.label}</div>
								</div>
							))}
						</div>
					</Card>
				)}
			</AnimatePresence>

			{/* whoever is on stage */}
			<div className={`pointer-events-none absolute inset-x-0 bottom-0 flex items-end gap-1 ${cast.length > 2 ? 'justify-center' : 'justify-start pl-[5%]'}`}>
				<AnimatePresence mode="popLayout">
					{cast.map((p, i) => (
						<motion.img
							key={`${p}-${step === 7 ? 'all' : 'one'}`}
							src={`/troop/${p}-wave.webp`}
							alt={p}
							draggable={false}
							initial={{ opacity: 0, y: 60 }}
							animate={{ opacity: 1, y: 0, rotate: [-1.5, 1.5, -1.5] }}
							exit={{ opacity: 0, y: 40 }}
							transition={{ opacity: { duration: 0.4, delay: i * 0.08 }, y: { type: 'spring', stiffness: 180, damping: 18, delay: i * 0.08 }, rotate: { duration: 3.2, repeat: Infinity, ease: 'easeInOut' } }}
							className={`w-auto ${cast.length > 2 ? 'h-28 sm:h-36' : 'h-36 sm:h-48'}`}
							style={{ transformOrigin: '50% 100%', filter: `drop-shadow(0 0 18px ${GLOW[p]}88)` }}
						/>
					))}
				</AnimatePresence>
			</div>
		</div>
	);
}

function ChapterText({ chapter, index, root, onActive }: { chapter: Chapter; index: number; root: RefObject<HTMLElement | null>; onActive: (i: number) => void }) {
	const ref = useRef<HTMLDivElement>(null);
	const inView = useInView(ref, { root, amount: 0.6 });
	useEffect(() => {
		if (inView) onActive(index);
	}, [inView, index, onActive]);
	return (
		<div ref={ref} className="flex min-h-[70vh] flex-col justify-center py-10 lg:min-h-[85vh]">
			<motion.div animate={{ opacity: inView ? 1 : 0.25, x: inView ? 0 : -8 }} transition={{ duration: 0.4 }}>
				<div className="font-label text-[11px]" style={{ color: chapter.color }}>{chapter.kicker}</div>
				<h3 className="mt-3 text-[1.9rem] font-medium leading-[1.1] tracking-[-0.025em] text-white sm:text-[2.4rem]">{chapter.title}</h3>
				<p className="mt-4 max-w-md text-base leading-relaxed text-white/60">{chapter.text}</p>
			</motion.div>
			{/* small screens get the scene under each chapter */}
			<div className="mt-6 h-[26rem] lg:hidden">{inView && <Stage step={index} />}</div>
		</div>
	);
}

/** Scroll-told story: the text scrolls, the scene stays and grows chapter by chapter. */
export function LandingStory({ scrollRoot, onEnter }: { scrollRoot: RefObject<HTMLElement | null>; onEnter: () => void }) {
	const [active, setActive] = useState(0);
	return (
		<MotionConfig reducedMotion="user">
			<div className="mx-auto grid max-w-6xl gap-10 px-5 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
				<div>
					{CHAPTERS.map((c, i) => (
						<ChapterText key={c.kicker} chapter={c} index={i} root={scrollRoot} onActive={setActive} />
					))}
					<div className="flex flex-col items-start gap-4 pb-10">
						<button type="button" onClick={onEnter} className="rounded-full bg-white px-6 py-3 text-sm font-medium text-black shadow-[0_0_30px_rgba(139,240,196,0.4)] transition-colors hover:bg-white/85">
							Give me this team
						</button>
						<ShareRow className="!justify-start" />
					</div>
				</div>
				<div className="hidden lg:block">
					<div className="sticky top-24 h-[34rem]">
						<Stage step={active} />
						<div className="mt-4 flex justify-center gap-1.5">
							{CHAPTERS.map((c, i) => (
								<span key={c.kicker} className="h-1 rounded-full transition-all duration-500" style={{ width: i === active ? 28 : 8, background: i <= active ? c.color : 'rgba(255,255,255,0.15)' }} />
							))}
						</div>
					</div>
				</div>
			</div>
		</MotionConfig>
	);
}
