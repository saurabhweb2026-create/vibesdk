import { useState } from 'react';
import { motion } from 'framer-motion';
import { Check, CreditCard, Globe, Inbox, QrCode, ScanSearch, Search, Sun } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

/* ------------------------------ domain ------------------------------ */

const ENDINGS = [
	{ end: '.com', note: 'Free for 1 year on a paid plan', free: true },
	{ end: '.shop', note: 'Price shown in rupees before you pay', free: false },
	{ end: '.online', note: 'Price shown in rupees before you pay', free: false },
	{ end: '.in', note: 'Coming soon', free: false, soon: true },
];

const STEPS: Array<{ Icon: LucideIcon; title: string; text: string }> = [
	{ Icon: Search, title: 'Search a name', text: 'Type your shop or brand name and pick one that is free.' },
	{ Icon: CreditCard, title: 'Pay in rupees', text: 'You see the price before you pay. On a paid plan your first .com is free for a year.' },
	{ Icon: Globe, title: 'You are live', text: 'We register it in your name and connect it to your website.' },
];

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 30) || 'yourbusiness';

/** The domain offer: a try-it search, three steps and a plain explanation of what a domain is. */
export function LandingDomain({ onEnter }: { onEnter: () => void }) {
	const [name, setName] = useState('');
	const base = slug(name || 'priyasbakes');
	return (
		<div className="mx-auto grid max-w-6xl items-start gap-6 px-5 lg:grid-cols-[1.15fr_1fr]">
			<div className="relative overflow-hidden rounded-3xl border border-white/10 bg-[var(--lp-card)] p-5 lp-card-shadow sm:p-7">
				<div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_90%_0%,rgba(139,240,196,0.18),transparent_60%)]" />
				<div className="relative">
					<label htmlFor="domain-try" className="text-sm font-medium text-white">Try your name</label>
					<div className="mt-2 flex items-center gap-2 rounded-2xl border border-white/15 bg-white/[0.03] px-4 py-3 focus-within:border-[var(--lp-accent)]">
						<Search className="size-4 shrink-0 text-white/40" />
						<span className="text-base text-white/40">www.</span>
						<input
							id="domain-try"
							value={name}
							onChange={(e) => setName(e.target.value)}
							placeholder="priyasbakes"
							className="min-w-0 flex-1 bg-transparent text-base text-white outline-none placeholder:text-white/30"
						/>
					</div>
					<div className="mt-3 space-y-2">
						{ENDINGS.map((d, i) => (
							<motion.div
								key={`${d.end}-${base}`}
								initial={{ opacity: 0, y: 6 }}
								animate={{ opacity: 1, y: 0 }}
								transition={{ delay: i * 0.06 }}
								className={`flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 ${d.free ? 'border-[color-mix(in_oklab,var(--lp-accent)_55%,transparent)] bg-[color-mix(in_oklab,var(--lp-accent)_8%,transparent)]' : 'border-white/10 bg-white/[0.02]'}`}
							>
								<div className="min-w-0">
									<div className={`truncate text-base font-medium ${d.soon ? 'text-white/55' : 'text-white'}`}>{base}{d.end}</div>
									<div className={`text-sm ${d.free ? 'font-medium text-[var(--lp-accent)]' : 'text-white/50'}`}>{d.note}</div>
								</div>
								{!d.soon && (
									<button type="button" onClick={onEnter} className={`shrink-0 rounded-full px-4 py-2 text-sm font-semibold ${d.free ? 'bg-[var(--lp-accent)] text-[var(--lp-on-accent)]' : 'border border-white/15 text-white hover:bg-white/5'}`}>
										{d.free ? 'Get it' : 'Choose'}
									</button>
								)}
							</motion.div>
						))}
					</div>
					<p className="mt-3 text-xs text-white/40">This is a preview. We check if the name is free once you sign in.</p>
				</div>
			</div>

			<div className="space-y-4">
				<ol className="space-y-3">
					{STEPS.map((s, i) => (
						<li key={s.title} className="flex gap-4 rounded-2xl border border-white/10 bg-[var(--lp-card)] p-4 lp-card-shadow">
							<span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[color-mix(in_oklab,var(--lp-accent)_15%,transparent)] text-[var(--lp-accent)]">
								<s.Icon className="size-5" />
							</span>
							<div>
								<div className="text-base font-medium text-white">{i + 1}. {s.title}</div>
								<div className="mt-0.5 text-sm leading-relaxed text-white/60">{s.text}</div>
							</div>
						</li>
					))}
				</ol>
				<div className="rounded-2xl border border-dashed border-white/15 p-4">
					<div className="text-sm font-medium text-white">What is a domain?</div>
					<p className="mt-1 text-sm leading-relaxed text-white/60">
						It is your shop's address on the internet, like priyasbakes.com. Customers remember it, trust it, and find you on Google.
					</p>
				</div>
				<ul className="grid gap-2 text-sm text-white/70 sm:grid-cols-3 lg:grid-cols-1">
					{['Registered in your own name', 'Money back if it cannot be registered', 'We remind you before it renews'].map((t) => (
						<li key={t} className="flex items-start gap-2"><Check className="mt-0.5 size-4 shrink-0 text-[var(--lp-accent)]" strokeWidth={3} />{t}</li>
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
