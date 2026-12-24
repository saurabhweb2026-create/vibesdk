import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Check, CreditCard, Globe, Inbox, Lock, QrCode, ScanSearch, Search, Sun } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

/* ------------------------------ domain ------------------------------ */

const ENDINGS = [
	{ end: '.com', note: 'Free for the first year on a paid plan', free: true },
	{ end: '.shop', note: 'Price in rupees before you pay', free: false },
	{ end: '.online', note: 'Price in rupees before you pay', free: false },
];

const STEPS: Array<{ Icon: LucideIcon; title: string; text: string }> = [
	{ Icon: Search, title: 'Search a name', text: 'Your shop or brand name. Pick one that is free.' },
	{ Icon: CreditCard, title: 'Pay in rupees', text: 'Price shown first. Your first .com is free for a year on a paid plan.' },
	{ Icon: Globe, title: 'You are live', text: 'Registered in your name and connected to your website.' },
];

const EXAMPLES = ['priyasbakes', 'sharmasalon', 'ravitutors', 'meerastudio', 'kapoorkitchen'];

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 30);

/** Types example shop names into the address bar, one after another, while the visitor has not typed. */
function useExampleTyping(active: boolean): string {
	const [text, setText] = useState('');
	useEffect(() => {
		if (!active) return;
		if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
			setText(EXAMPLES[0]);
			return;
		}
		let word = 0;
		let chars = 0;
		let hold = 0;
		const timer = window.setInterval(() => {
			const target = EXAMPLES[word];
			if (chars < target.length) {
				chars += 1;
				setText(target.slice(0, chars));
			} else if (hold < 18) {
				hold += 1;
			} else {
				word = (word + 1) % EXAMPLES.length;
				chars = 0;
				hold = 0;
				setText('');
			}
		}, 90);
		return () => window.clearInterval(timer);
	}, [active]);
	return text;
}

/** Glossy number bubble, the same glass as the look picker. */
const BUBBLE = {
	background: 'radial-gradient(circle at 32% 26%, rgba(255,255,255,0.85) 0 7%, rgba(255,255,255,0.3) 14%, transparent 36%), linear-gradient(145deg, var(--lp-glow-a), var(--lp-accent) 55%, var(--lp-glow-b))',
	boxShadow: 'inset -4px -6px 10px rgba(0,0,0,0.3), inset 3px 4px 8px rgba(255,255,255,0.35), 0 10px 18px -8px rgba(0,0,0,0.5)',
	color: '#ffffff',
} as const;

/** The domain offer: a 3D browser address bar to try a name in, the results as tickets, and three steps. */
export function LandingDomain({ onEnter }: { onEnter: () => void }) {
	const [name, setName] = useState('');
	const typed = slug(name);
	const example = useExampleTyping(!typed);
	const base = typed || example || EXAMPLES[0];

	return (
		<div className="mx-auto max-w-5xl px-5">
			{/* the address bar, tilted in 3D and glowing */}
			<div className="relative" style={{ perspective: '1400px' }}>
				<div aria-hidden className="pointer-events-none absolute -inset-x-10 -inset-y-8 rounded-[3rem] opacity-60 blur-3xl" style={{ background: 'radial-gradient(ellipse at 30% 50%, color-mix(in oklab, var(--lp-glow-a) 45%, transparent), transparent 60%), radial-gradient(ellipse at 75% 50%, color-mix(in oklab, var(--lp-glow-b) 45%, transparent), transparent 60%)' }} />
				<motion.div
					initial={{ rotateX: 22, y: 40, opacity: 0.2 }}
					whileInView={{ rotateX: 8, y: 0, opacity: 1 }}
					viewport={{ once: true, amount: 0.1 }}
					transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
					className="relative rounded-[2rem] p-[1.5px]"
					style={{ background: 'linear-gradient(120deg, var(--lp-glow-a), var(--lp-accent), var(--lp-glow-b))', boxShadow: '0 40px 80px -30px rgba(0,0,0,0.55), 0 0 60px -10px color-mix(in oklab, var(--lp-accent) 40%, transparent)', transformStyle: 'preserve-3d' }}
				>
					<div className="rounded-[calc(2rem-1.5px)] bg-[var(--lp-card)] p-4 sm:p-6">
						<div className="mb-3 flex items-center gap-1.5 pl-1" aria-hidden>
							<span className="size-3 rounded-full" style={{ background: '#ff5f57' }} />
							<span className="size-3 rounded-full" style={{ background: '#febc2e' }} />
							<span className="size-3 rounded-full" style={{ background: '#28c840' }} />
							<span className="font-label ml-3 rounded-full px-2.5 py-0.5 text-[10px]" style={{ background: 'var(--lp-accent)', color: 'var(--lp-on-accent)' }}>
								Free .com for a year
							</span>
						</div>
						<label htmlFor="domain-try" className="sr-only">Try your shop name</label>
						<div className="flex items-center gap-2 rounded-2xl border border-white/15 bg-white/[0.04] px-4 py-3.5 transition-colors focus-within:border-[var(--lp-accent)] sm:gap-3 sm:px-5 sm:py-4">
							<Lock className="size-4 shrink-0 text-[var(--lp-accent)] sm:size-5" />
							<span className="text-lg text-white/45 sm:text-2xl">www.</span>
							<div className="relative min-w-0 flex-1">
								<input
									id="domain-try"
									value={name}
									onChange={(e) => setName(e.target.value)}
									placeholder=""
									autoComplete="off"
									className="w-full bg-transparent text-lg font-medium text-white outline-none sm:text-2xl"
								/>
								{!typed && (
									<span aria-hidden className="pointer-events-none absolute inset-y-0 left-0 flex items-center text-lg font-medium text-white/80 sm:text-2xl">
										{example}
										<span className="text-[var(--lp-accent)]">.com</span>
										<span className="ml-0.5 inline-block h-6 w-[2px] animate-pulse bg-[var(--lp-accent)] sm:h-7" />
									</span>
								)}
							</div>
							{typed && <span className="text-lg font-medium text-[var(--lp-accent)] sm:text-2xl">.com</span>}
							<button type="button" onClick={onEnter} className="shrink-0 rounded-xl bg-white px-4 py-2 text-sm font-semibold text-black transition-transform hover:scale-[1.03] active:scale-95 sm:px-5 sm:py-2.5">
								Check
							</button>
						</div>
						<p className="mt-2 pl-1 text-xs text-white/45">Type your shop name. We check if it is free once you sign in.</p>

						{/* results as tickets */}
						<div className="mt-5 grid gap-3 sm:grid-cols-3">
							{ENDINGS.map((d, i) => (
								<motion.div
									key={`${d.end}-${base}`}
									initial={{ opacity: 0, y: 10 }}
									animate={{ opacity: 1, y: 0 }}
									transition={{ delay: i * 0.06 }}
									whileHover={{ y: -4 }}
									className={`relative overflow-hidden rounded-2xl border p-4 ${d.free ? 'border-transparent' : 'border-white/10 bg-white/[0.03]'}`}
									style={d.free ? { background: 'linear-gradient(var(--lp-card), var(--lp-card)) padding-box, linear-gradient(120deg, var(--lp-glow-a), var(--lp-accent), var(--lp-glow-b)) border-box', border: '1.5px solid transparent' } : undefined}
								>
									{d.free && (
										<span className="font-label absolute right-3 top-3 rounded-full px-2 py-0.5 text-[9px]" style={{ background: 'var(--lp-accent)', color: 'var(--lp-on-accent)' }}>
											Best pick
										</span>
									)}
									<div className="truncate pr-16 text-base font-semibold text-white sm:text-lg">
										{base}
										<span className={d.free ? 'text-[var(--lp-accent)]' : 'text-white/60'}>{d.end}</span>
									</div>
									<div className={`mt-1 text-[13px] ${d.free ? 'font-medium text-[var(--lp-accent)]' : 'text-white/55'}`}>{d.note}</div>
									<div className="mt-3 border-t border-dashed border-white/15 pt-3">
										<button
											type="button"
											onClick={onEnter}
											className={`w-full rounded-full py-2 text-sm font-semibold transition-transform active:scale-95 ${d.free ? 'bg-[var(--lp-accent)] text-[var(--lp-on-accent)] hover:scale-[1.02]' : 'border border-white/15 text-white hover:bg-white/5'}`}
										>
											{d.free ? 'Get it free' : 'Choose'}
										</button>
									</div>
								</motion.div>
							))}
						</div>
						<p className="mt-3 text-center text-xs text-white/45">.in addresses are coming soon.</p>
					</div>
				</motion.div>
			</div>

			{/* three steps on one track */}
			<div className="relative mt-14">
				<div aria-hidden className="absolute left-[16%] right-[16%] top-6 hidden h-[3px] rounded-full sm:block" style={{ background: 'linear-gradient(90deg, var(--lp-glow-a), var(--lp-accent), var(--lp-glow-b))', opacity: 0.6 }} />
				<ol className="relative grid gap-6 sm:grid-cols-3">
					{STEPS.map((s, i) => (
						<motion.li
							key={s.title}
							initial={{ opacity: 0, y: 16 }}
							whileInView={{ opacity: 1, y: 0 }}
							viewport={{ once: true, amount: 0.5 }}
							transition={{ delay: i * 0.12 }}
							className="flex flex-col items-center text-center"
						>
							<span className="flex size-12 items-center justify-center rounded-full text-base font-semibold" style={BUBBLE}>
								<s.Icon className="size-5" />
							</span>
							<div className="mt-3 text-base font-medium text-white">
								{i + 1}. {s.title}
							</div>
							<div className="mt-1 max-w-[16rem] text-sm leading-relaxed text-white/60">{s.text}</div>
						</motion.li>
					))}
				</ol>
			</div>

			<div className="mt-10 flex flex-col items-center gap-4 rounded-3xl border border-dashed border-white/15 px-5 py-5 text-center sm:flex-row sm:text-left">
				<Globe className="size-8 shrink-0 text-[var(--lp-accent)]" />
				<p className="text-sm leading-relaxed text-white/65">
					<span className="font-medium text-white">What is a domain?</span> It is your shop's address on the internet, like priyasbakes.com. Customers remember it, trust it, and find you on Google.
				</p>
				<ul className="flex shrink-0 flex-col gap-1.5 text-[13px] text-white/70">
					{['Registered in your own name', 'Money back if it cannot be registered', 'Reminder before it renews'].map((t) => (
						<li key={t} className="flex items-center gap-1.5">
							<Check className="size-3.5 shrink-0 text-[var(--lp-accent)]" strokeWidth={3} />
							{t}
						</li>
					))}
				</ul>
			</div>
		</div>
	);
}

/* ------------------------------ other new things ------------------------------ */

interface Feature {
	Icon: LucideIcon;
	color: string;
	title: string;
	text: string;
}

const FEATURES: Feature[] = [
	{ Icon: ScanSearch, color: '#f59e0b', title: 'Already have a website?', text: 'Paste its link. In one minute your team learns your prices, services and colours.' },
	{ Icon: QrCode, color: '#14b8a6', title: 'Take payments on chat', text: 'Add your UPI ID once. Maria and Anni send a pay link when a customer wants to buy.' },
	{ Icon: Inbox, color: '#3b82f6', title: 'All your leads in one list', text: 'Every name and number from your website, forms and WhatsApp, in one place you can download.' },
	{ Icon: Sun, color: '#ec4899', title: 'A short morning update', text: 'Each morning one email tells you what your team did and who is waiting for a reply.' },
];

export function LandingNew() {
	return (
		<div className="mx-auto grid max-w-6xl gap-4 px-5 sm:grid-cols-2 lg:grid-cols-4">
			{FEATURES.map((f, i) => (
				<motion.div
					key={f.title}
					initial={{ opacity: 0, y: 12 }}
					animate={{ opacity: 1, y: 0 }}
					transition={{ delay: i * 0.06 }}
					className="rounded-3xl border border-white/10 bg-[var(--lp-card)] p-6 lp-card-shadow"
				>
					<span className="flex size-10 items-center justify-center rounded-xl" style={{ background: `${f.color}22` }}>
						<f.Icon className="size-5" style={{ color: f.color }} />
					</span>
					<h3 className="mt-5 text-lg font-medium tracking-[-0.02em] text-white">{f.title}</h3>
					<p className="mt-2 text-sm leading-relaxed text-white/60">{f.text}</p>
				</motion.div>
			))}
		</div>
	);
}
