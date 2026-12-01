import { useEffect, useState, type FormEvent } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';

interface Kind {
	id: string;
	label: string;
	tagline: string;
	offers: [string, string, string];
	cta: string;
	color: string;
}

const KINDS: Kind[] = [
	{ id: 'bakery', label: 'Bakery', tagline: 'Fresh from the oven, every morning', offers: ['Sourdough loaves', 'Custom cakes', 'Morning pastries'], cta: 'Order now', color: '#f59e0b' },
	{ id: 'salon', label: 'Salon', tagline: 'Look good, feel even better', offers: ['Haircuts and styling', 'Facials', 'Bridal makeup'], cta: 'Book a slot', color: '#ec4899' },
	{ id: 'shop', label: 'Clothing shop', tagline: 'Fresh styles, delivered to your door', offers: ['New arrivals', 'Festive wear', 'Easy returns'], cta: 'Shop now', color: '#3b82f6' },
	{ id: 'tutor', label: 'Tutor', tagline: 'Learn with someone who cares', offers: ['One-to-one classes', 'Exam preparation', 'Free demo class'], cta: 'Book a demo', color: '#22c55e' },
];

const STEPS = ['Reading your business', 'Choosing a look', 'Writing your words', 'Placing your sections', 'Ready'];
const STEP_MS = 900;

function Sketch({ name, kind }: { name: string; kind: Kind }) {
	return (
		<div className="overflow-hidden rounded-xl border border-white/10 bg-[#0b0e12]">
			<div className="flex items-center gap-1.5 border-b border-white/10 px-3 py-2">
				<span className="size-2 rounded-full bg-white/20" />
				<span className="size-2 rounded-full bg-white/20" />
				<span className="size-2 rounded-full bg-white/20" />
				<span className="font-label ml-3 truncate text-[10px] text-white/40">{name.toLowerCase().replace(/[^a-z0-9]+/g, '') || 'yourname'}.com</span>
			</div>
			<motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="px-5 py-6" style={{ background: `linear-gradient(180deg, ${kind.color}22, transparent)` }}>
				<div className="text-xl font-semibold text-white">{name}</div>
				<p className="mt-1 text-sm text-white/65">{kind.tagline}</p>
				<span className="mt-3 inline-block rounded-full px-4 py-1.5 text-xs font-semibold text-black" style={{ background: kind.color }}>{kind.cta}</span>
			</motion.div>
			<div className="grid grid-cols-3 gap-2 px-5 pb-5">
				{kind.offers.map((offer, i) => (
					<motion.div key={offer} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 + i * 0.12 }} className="rounded-lg border border-white/10 bg-white/[0.04] p-3">
						<div className="mb-2 h-10 rounded-md" style={{ background: `${kind.color}33` }} />
						<div className="text-[11px] leading-snug text-white/80">{offer}</div>
					</motion.div>
				))}
			</div>
		</div>
	);
}

/** A no-signup preview: the visitor names a business and watches a sketch of their page come together. */
export function LandingDemo({ onBuild }: { onBuild: (prompt: string) => void }) {
	const reduce = useReducedMotion();
	const [name, setName] = useState('');
	const [kindId, setKindId] = useState(KINDS[0].id);
	const [started, setStarted] = useState<{ name: string; kind: Kind } | null>(null);
	const [step, setStep] = useState(0);

	useEffect(() => {
		if (!started) return;
		if (reduce) {
			setStep(STEPS.length - 1);
			return;
		}
		setStep(0);
		const t = window.setInterval(() => setStep((n) => Math.min(n + 1, STEPS.length - 1)), STEP_MS);
		return () => window.clearInterval(t);
	}, [started, reduce]);

	const start = (e: FormEvent) => {
		e.preventDefault();
		const kind = KINDS.find((k) => k.id === kindId) ?? KINDS[0];
		setStarted({ name: name.trim() || `My ${kind.label}`, kind });
	};
	const done = step === STEPS.length - 1;

	return (
		<div className="mx-auto grid max-w-6xl gap-8 px-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
			<form onSubmit={start} className="flex flex-col justify-center gap-5">
				<label className="block">
					<span className="font-label mb-2 block text-[11px] text-white/45">YOUR BUSINESS NAME</span>
					<input value={name} maxLength={40} onChange={(e) => setName(e.target.value)} placeholder="Sharma Sweets" className="w-full rounded-xl border border-white/15 bg-black/30 px-4 py-3 text-base text-white outline-none placeholder:text-white/30 focus:border-[#8bf0c4]/60" />
				</label>
				<div>
					<span className="font-label mb-2 block text-[11px] text-white/45">WHAT DO YOU DO?</span>
					<div className="flex flex-wrap gap-2">
						{KINDS.map((k) => (
							<button key={k.id} type="button" onClick={() => setKindId(k.id)} className="rounded-full border px-4 py-1.5 text-sm transition-colors" style={{ borderColor: kindId === k.id ? k.color : 'rgba(255,255,255,0.15)', background: kindId === k.id ? `${k.color}26` : 'transparent', color: kindId === k.id ? '#fff' : 'rgba(255,255,255,0.6)' }}>
								{k.label}
							</button>
						))}
					</div>
				</div>
				<button type="submit" className="self-start rounded-full bg-[#8bf0c4] px-6 py-3 text-sm font-semibold text-black transition-transform hover:scale-[1.03]">
					Show me a sketch
				</button>
				<p className="text-xs text-white/40">A quick preview, no signup. The real site is built from your own words and pictures.</p>
			</form>

			<div className="min-h-[22rem] rounded-3xl border border-white/10 bg-white/[0.03] p-4">
				{!started ? (
					<div className="flex h-full min-h-[20rem] items-center justify-center text-center text-sm text-white/40">Your page sketch appears here.</div>
				) : (
					<div className="space-y-4">
						<div className="flex flex-wrap gap-2">
							{STEPS.map((label, i) => (
								<span key={label} className="font-label rounded-full px-3 py-1 text-[10px] transition-colors" style={{ background: i <= step ? '#8bf0c426' : 'rgba(255,255,255,0.05)', color: i <= step ? '#8bf0c4' : 'rgba(255,255,255,0.35)' }}>{label}</span>
							))}
						</div>
						<AnimatePresence>{step >= 3 && <Sketch name={started.name} kind={started.kind} />}</AnimatePresence>
						{done && (
							<motion.button initial={{ opacity: 0 }} animate={{ opacity: 1 }} type="button" onClick={() => onBuild(`A website for ${started.name}, a ${started.kind.label.toLowerCase()}`)} className="rounded-full bg-white px-6 py-2.5 text-sm font-semibold text-black hover:bg-white/85">
								Build the real one with Jack
							</motion.button>
						)}
					</div>
				)}
			</div>
		</div>
	);
}
