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

export { TeamGrid } from './team-cards';
