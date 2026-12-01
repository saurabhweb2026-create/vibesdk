import { useEffect, useState, type FormEvent } from 'react';
import { motion, useReducedMotion } from 'framer-motion';

type GlyphId = 'cake' | 'scissors' | 'shirt' | 'book';

interface Kind {
	id: string;
	label: string;
	tagline: string;
	offers: [string, string, string];
	cta: string;
	color: string;
	paper: string;
	ink: string;
	serif: boolean;
	glyph: GlyphId;
	theme: { id: string; name: string };
	nav: [string, string, string];
}

const KINDS: Kind[] = [
	{ id: 'bakery', label: 'Bakery', tagline: 'Fresh from the oven, every morning', offers: ['Sourdough loaves', 'Custom cakes', 'Morning pastries'], cta: 'Order now', color: '#d97706', paper: '#fff7ed', ink: '#451a03', serif: true, glyph: 'cake', theme: { id: 'creative', name: 'Creative' }, nav: ['Menu', 'About', 'Visit'] },
	{ id: 'salon', label: 'Salon', tagline: 'Look good, feel even better', offers: ['Haircuts and styling', 'Facials', 'Bridal makeup'], cta: 'Book a slot', color: '#db2777', paper: '#fdf2f8', ink: '#500724', serif: true, glyph: 'scissors', theme: { id: 'one-page-wonder', name: 'One Page Wonder' }, nav: ['Services', 'Gallery', 'Book'] },
	{ id: 'shop', label: 'Clothing shop', tagline: 'Fresh styles, delivered to your door', offers: ['New arrivals', 'Festive wear', 'Easy returns'], cta: 'Shop now', color: '#2563eb', paper: '#eff6ff', ink: '#172554', serif: false, glyph: 'shirt', theme: { id: 'agency', name: 'Agency' }, nav: ['Shop', 'Offers', 'Contact'] },
	{ id: 'tutor', label: 'Tutor', tagline: 'Learn with someone who cares', offers: ['One-to-one classes', 'Exam preparation', 'Free demo class'], cta: 'Book a demo', color: '#16a34a', paper: '#f0fdf4', ink: '#052e16', serif: false, glyph: 'book', theme: { id: 'landing-page', name: 'Lead page' }, nav: ['Classes', 'Results', 'Demo'] },
];

const STEPS = ['Reading your business', 'Choosing a look', 'Writing your words', 'Placing your sections', 'Ready'];
const STEP_MS = 1100;

/** Simple flat illustrations, drawn in the business colour. */
function Glyph({ id, color, className }: { id: GlyphId; color: string; className?: string }) {
	const common = { viewBox: '0 0 64 64', fill: 'none', className, 'aria-hidden': true } as const;
	if (id === 'cake')
		return (
			<svg {...common}>
				<rect x="10" y="34" width="44" height="18" rx="4" fill={color} />
				<rect x="14" y="24" width="36" height="12" rx="4" fill={color} opacity="0.7" />
				<path d="M14 34c4 6 8-2 12 4s8-4 12 2 8-4 12 0v-6H14z" fill="#fff" opacity="0.85" />
				<rect x="30" y="10" width="4" height="14" rx="2" fill={color} />
				<path d="M32 4c3 3 3 6 0 7-3-1-3-4 0-7z" fill="#f59e0b" />
			</svg>
		);
	if (id === 'scissors')
		return (
			<svg {...common}>
				<circle cx="18" cy="48" r="8" stroke={color} strokeWidth="4" />
				<circle cx="46" cy="48" r="8" stroke={color} strokeWidth="4" />
				<path d="M23 42L44 8M41 42L20 8" stroke={color} strokeWidth="4" strokeLinecap="round" />
			</svg>
		);
	if (id === 'shirt')
		return (
			<svg {...common}>
				<path d="M22 8l-14 10 7 10 7-4v32h24V24l7 4 7-10L42 8c-2 5-5 8-10 8s-8-3-10-8z" fill={color} />
				<path d="M22 8c2 5 5 8 10 8s8-3 10-8" stroke="#fff" strokeWidth="2" opacity="0.6" />
			</svg>
		);
	return (
		<svg {...common}>
			<path d="M32 16c-6-5-16-5-24-2v36c8-3 18-3 24 2z" fill={color} />
			<path d="M32 16c6-5 16-5 24-2v36c-8-3-18-3-24 2z" fill={color} opacity="0.65" />
			<path d="M32 16v36" stroke="#fff" strokeWidth="2" opacity="0.7" />
		</svg>
	);
}

function Sketch({ name, kind, step }: { name: string; kind: Kind; step: number }) {
	const domain = `${name.toLowerCase().replace(/[^a-z0-9]+/g, '') || 'yourname'}.com`;
	return (
		<div className="overflow-hidden rounded-xl border border-white/10" style={{ background: kind.paper, color: kind.ink }}>
			<div className="flex items-center gap-1.5 border-b px-3 py-2" style={{ borderColor: `${kind.ink}1a`, background: `${kind.ink}08` }}>
				<span className="size-2 rounded-full" style={{ background: `${kind.ink}33` }} />
				<span className="size-2 rounded-full" style={{ background: `${kind.ink}33` }} />
				<span className="size-2 rounded-full" style={{ background: `${kind.ink}33` }} />
				<span className="font-label ml-3 truncate text-[10px]" style={{ color: `${kind.ink}99` }}>{domain}</span>
			</div>

			<motion.div initial={{ opacity: 0 }} animate={{ opacity: step >= 1 ? 1 : 0.2 }} className="flex items-center justify-between px-5 py-3 text-xs">
				<span className={`text-sm font-semibold ${kind.serif ? 'font-serif' : ''}`}>{name}</span>
				<span className="flex gap-4" style={{ color: `${kind.ink}aa` }}>{kind.nav.map((item) => <span key={item}>{item}</span>)}</span>
			</motion.div>

			<motion.div initial={{ opacity: 0 }} animate={{ opacity: step >= 2 ? 1 : 0 }} className="relative mx-4 overflow-hidden rounded-xl">
				<img src={`/themes/thumbs/${kind.theme.id}.webp`} alt="" aria-hidden className="absolute inset-0 size-full scale-125 object-cover blur-[5px]" />
				<div className="absolute inset-0" style={{ background: `linear-gradient(90deg, ${kind.ink}f2, ${kind.ink}99)` }} />
				<div className="relative flex items-center gap-4 px-5 py-7 text-white">
					<div className="min-w-0 flex-1">
						<div className={`text-2xl font-semibold leading-tight ${kind.serif ? 'font-serif' : ''}`}>{name}</div>
						<p className="mt-1.5 text-sm text-white/80">{kind.tagline}</p>
						<span className="mt-4 inline-block rounded-full px-5 py-2 text-xs font-semibold text-white" style={{ background: kind.color }}>{kind.cta}</span>
					</div>
					<div className="flex size-24 shrink-0 items-center justify-center rounded-3xl bg-white/90">
						<Glyph id={kind.glyph} color={kind.color} className="size-16" />
					</div>
				</div>
			</motion.div>

			<div className="h-4" />

			<div className="grid grid-cols-3 gap-2 px-5 pb-4">
				{kind.offers.map((offer, i) => (
					<motion.div key={offer} initial={{ opacity: 0, y: 10 }} animate={{ opacity: step >= 3 ? 1 : 0, y: step >= 3 ? 0 : 10 }} transition={{ delay: i * 0.12 }} className="rounded-lg p-3" style={{ background: '#ffffffb3', border: `1px solid ${kind.ink}14` }}>
						<div className="mb-2 flex h-12 items-center justify-center rounded-md" style={{ background: `${kind.color}22` }}>
							<Glyph id={kind.glyph} color={kind.color} className="size-8" />
						</div>
						<div className="text-[11px] font-medium leading-snug">{offer}</div>
					</motion.div>
				))}
			</div>

			<motion.div initial={{ opacity: 0 }} animate={{ opacity: step >= 4 ? 1 : 0 }} className="flex items-center justify-between px-5 py-3 text-[11px] text-white" style={{ background: kind.ink }}>
				<span>Open daily · call or message us</span>
				<span className="rounded-full px-3 py-1 font-semibold" style={{ background: kind.color }}>{kind.cta}</span>
			</motion.div>
		</div>
	);
}

/** A no-signup preview: the visitor names a business and watches a sketch of their page come together. */
export function LandingDemo({ onBuild }: { onBuild: (prompt: string) => void }) {
	const reduce = useReducedMotion();
	const [name, setName] = useState('');
	const [kindId, setKindId] = useState(KINDS[0].id);
	const [started, setStarted] = useState(false);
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

	const kind = KINDS.find((k) => k.id === kindId) ?? KINDS[0];
	const shownName = name.trim() || `My ${kind.label}`;
	const start = (e: FormEvent) => {
		e.preventDefault();
		setStep(0);
		setStarted(true);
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
						<div className="flex items-center gap-3 rounded-xl border border-white/10 bg-black/30 p-2 pr-4">
							<img src={`/themes/thumbs/${kind.theme.id}.webp`} alt="" className="h-12 w-[4.5rem] rounded-md object-cover object-top" />
							<div className="text-xs text-white/70">{step >= 1 ? <>Jack picked the <span className="text-white">{kind.theme.name}</span> look for a {kind.label.toLowerCase()}</> : 'Looking through the looks...'}</div>
						</div>
						<Sketch name={shownName} kind={kind} step={step} />
						{done && (
							<motion.button initial={{ opacity: 0 }} animate={{ opacity: 1 }} type="button" onClick={() => onBuild(`A website for ${shownName}, a ${kind.label.toLowerCase()}`)} className="rounded-full bg-white px-6 py-2.5 text-sm font-semibold text-black hover:bg-white/85">
								Build the real one with Jack
							</motion.button>
						)}
					</div>
				)}
			</div>
		</div>
	);
}
