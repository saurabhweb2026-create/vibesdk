import type { CSSProperties } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { BadgeCheck, IndianRupee, KeyRound, MessageSquareText, ShieldCheck, Sparkles, type LucideIcon } from 'lucide-react';

const STEPS: Array<{ n: string; title: string; text: string; Icon: LucideIcon }> = [
	{ n: '1', title: 'Tell us about your business', text: 'Type one line, talk to Bob, or paste the link of the website you already have. Hindi-English mix is fine.', Icon: MessageSquareText },
	{ n: '2', title: 'Your team gets to work', text: 'Jack puts your website live in minutes. The others start on posts, customer replies, bills and new customers.', Icon: Sparkles },
	{ n: '3', title: 'You check and say yes', text: 'Nothing is posted, sent or spent without your OK. Each morning one short email tells you what your team did.', Icon: BadgeCheck },
];

const PROMISES: Array<{ text: string; Icon: LucideIcon }> = [
	{ text: 'Your website and domain are in your name', Icon: KeyRound },
	{ text: 'Customers pay you directly by UPI', Icon: IndianRupee },
	{ text: 'Ads use your own ad account and budget', Icon: ShieldCheck },
];

/** Three plain steps, then what stays in the owner's hands. */
export function HowSteps({ onEnter }: { onEnter: () => void }) {
	const reduce = useReducedMotion();
	return (
		<div className="mx-auto max-w-6xl px-5">
			<div className="grid gap-4 md:grid-cols-3">
				{STEPS.map((s, i) => (
					<motion.div
						key={s.n}
						initial={reduce ? false : { opacity: 0, y: 24 }}
						whileInView={{ opacity: 1, y: 0 }}
						viewport={{ once: true, amount: 0.4 }}
						transition={{ duration: 0.5, delay: i * 0.12 }}
						className="lp-card-shadow relative overflow-hidden rounded-3xl border border-white/10 bg-[var(--lp-card)] p-6"
					>
						<div className="flex items-center gap-3">
							<span className="flex size-10 items-center justify-center rounded-2xl bg-[var(--lp-accent)] text-base font-semibold text-[var(--lp-on-accent)]">{s.n}</span>
							<s.Icon className="size-5 text-[var(--lp-accent)]" />
						</div>
						<h3 className="mt-5 text-xl font-medium tracking-[-0.02em] text-white">{s.title}</h3>
						<p className="mt-2 text-[15px] leading-relaxed text-white/60">{s.text}</p>
					</motion.div>
				))}
			</div>
			<div className="mt-6 flex flex-col items-center justify-between gap-4 rounded-3xl border border-white/10 bg-white/[0.03] px-6 py-4 sm:flex-row">
				<ul className="flex flex-col gap-2.5 text-[14px] text-white/70 sm:flex-row sm:gap-6">
					{PROMISES.map((p) => (
						<li key={p.text} className="flex items-center gap-2">
							<p.Icon className="size-4 shrink-0 text-[var(--lp-accent)]" />
							{p.text}
						</li>
					))}
				</ul>
				<button type="button" onClick={onEnter} className="shrink-0 rounded-full bg-white px-5 py-2.5 text-sm font-medium text-black transition-colors hover:bg-white/85">
					Start free
				</button>
			</div>
		</div>
	);
}

/** Every teammate, in light and dark ink so their colour reads on any look. */
const TEAM: Array<{ id: string; name: string; job: string; dark: string; light: string; does: string[] }> = [
	{ id: 'jack', name: 'Jack', job: 'Your website', dark: '#7aa2ff', light: '#1d4ed8', does: ['Builds it from one line or your old site', 'Menu, prices, photos and order button', 'Changes anything you ask, any time'] },
	{
		id: 'john',
		name: 'John',
		job: 'Posts and ads',
		dark: '#f472b6',
		light: '#be185d',
		does: ['Makes pictures, reels and videos', 'Posts on Instagram, Facebook, LinkedIn and YouTube', 'Runs ads on Facebook, Instagram, Google and YouTube'],
	},
	{ id: 'maria', name: 'Maria', job: 'Website chat', dark: '#2dd4bf', light: '#0f766e', does: ['Answers visitors day and night', 'Knows your prices and timings', 'Takes bookings and sends a UPI link'] },
	{ id: 'anni', name: 'Anni', job: 'WhatsApp', dark: '#4ade80', light: '#15803d', does: ['Replies to customers on WhatsApp', 'Shares your menu and confirms orders', 'Follows up so no one is missed'] },
	{ id: 'leo', name: 'Leo', job: 'New customers', dark: '#fbbf24', light: '#b45309', does: ['Finds people and places near you who need you', 'A weekly plan of who to contact', 'First message written for you'] },
	{ id: 'rita', name: 'Rita', job: 'Reviews', dark: '#c4b5fd', light: '#6d28d9', does: ['Writes replies to your Google reviews', 'Watches what nearby competitors offer', 'Tells you what to improve'] },
	{ id: 'zoya', name: 'Zoya', job: 'Logo and designs', dark: '#fdba74', light: '#c2410c', does: ['Your logo and brand colours', 'Flyers, menus and visiting cards', 'Ready to print or post'] },
	{ id: 'arjun', name: 'Arjun', job: 'Bills and money', dark: '#7dd3fc', light: '#0369a1', does: ['Makes GST bills in seconds', 'Shows who still owes you', 'Sends polite payment reminders'] },
	{ id: 'bob', name: 'Bob', job: 'Voice assistant', dark: '#e2e8f0', light: '#334155', does: ['Talk instead of typing', '"Make a bill for Suresh, 3,000"', 'Gets the right teammate to do it'] },
];

export function TeamGrid() {
	const reduce = useReducedMotion();
	return (
		<div className="mx-auto grid max-w-6xl gap-4 px-5 sm:grid-cols-2 lg:grid-cols-3">
			{TEAM.map((t, i) => (
				<motion.div
					key={t.id}
					initial={reduce ? false : { opacity: 0, y: 20 }}
					whileInView={{ opacity: 1, y: 0 }}
					viewport={{ once: true, amount: 0.3 }}
					transition={{ duration: 0.45, delay: (i % 3) * 0.08 }}
					className="lp-card-shadow lp-ink group relative flex gap-4 overflow-hidden rounded-3xl border border-white/10 bg-[var(--lp-card)] p-5 transition-transform hover:-translate-y-1"
					style={{ '--ink-d': t.dark, '--ink-l': t.light } as CSSProperties}
				>
					<span className="pointer-events-none absolute -right-10 -top-10 size-32 rounded-full opacity-20 blur-2xl transition-opacity group-hover:opacity-35" style={{ background: 'var(--ink)' }} />
					<img src={`/troop/${t.id}-face.webp`} alt="" draggable={false} className="size-16 shrink-0 rounded-2xl bg-[var(--lp-surface)] object-cover" style={{ boxShadow: '0 0 0 2px var(--ink)' }} />
					<div className="relative min-w-0">
						<div className="text-lg font-medium text-white">{t.name}</div>
						<div className="font-label text-[11px]" style={{ color: 'var(--ink)' }}>
							{t.job}
						</div>
						<ul className="mt-2.5 space-y-1 text-[14px] leading-snug text-white/65">
							{t.does.map((d) => (
								<li key={d} className="flex gap-2">
									<span className="mt-[7px] size-1 shrink-0 rounded-full" style={{ background: 'var(--ink)' }} />
									{d}
								</li>
							))}
						</ul>
					</div>
				</motion.div>
			))}
		</div>
	);
}
