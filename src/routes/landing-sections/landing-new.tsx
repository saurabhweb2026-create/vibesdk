import { useState } from 'react';
import { motion } from 'framer-motion';
import { Check, Globe, Inbox, QrCode, ScanSearch, Sun } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

interface Feature {
	Icon: LucideIcon;
	color: string;
	title: string;
	text: string;
}

const FEATURES: Feature[] = [
	{ Icon: ScanSearch, color: '#f59e0b', title: 'Bro Scan', text: 'Paste the website you already have. In a minute your team knows your services, prices, colours and tone, and works from them.' },
	{ Icon: QrCode, color: '#14b8a6', title: 'Business profile and UPI', text: 'Write your prices and details once. Maria and Anni answer from them and send a UPI pay link when a customer is ready to pay.' },
	{ Icon: Inbox, color: '#3b82f6', title: 'Every lead in one place', text: 'Website chat, enquiry forms and WhatsApp leads land in one list. Search them, filter by source, download them as a spreadsheet.' },
	{ Icon: Sun, color: '#ec4899', title: 'Morning standup', text: 'Each morning your team emails one short update: posts ready, ads running, new leads and chats waiting for you.' },
];

const ENDINGS = [
	{ end: '.com', note: 'Free for the first year on the Jack plan', free: true },
	{ end: '.shop', note: 'Price in rupees, shown before you pay', free: false },
	{ end: '.online', note: 'Price in rupees, shown before you pay', free: false },
	{ end: '.in', note: 'Coming soon', free: false, soon: true },
];

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 30) || 'yourbusiness';

function DomainCard({ onEnter }: { onEnter: () => void }) {
	const [name, setName] = useState('glowstudio');
	const base = slug(name);
	return (
		<div className="relative overflow-hidden rounded-3xl border border-white/10 bg-[#101114] p-6 sm:p-8 lg:col-span-2 lg:row-span-2">
			<div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_90%_0%,rgba(139,240,196,0.14),transparent_60%)]" />
			<div className="relative">
				<div className="flex items-center gap-2">
					<span className="flex size-9 items-center justify-center rounded-xl bg-[#8bf0c4]/15"><Globe className="size-5 text-[#8bf0c4]" /></span>
					<span className="font-label rounded-full bg-[#8bf0c4] px-2 py-0.5 text-[9px] text-black">NEW</span>
				</div>
				<h3 className="mt-5 text-[1.7rem] font-medium leading-tight tracking-[-0.025em] text-white sm:text-[2rem]">Your own domain, in your own name</h3>
				<p className="mt-3 max-w-lg text-[15px] leading-relaxed text-white/60">
					Search, pay in rupees and you are live. The domain is registered to you, it points at your website by itself, and there is nothing to set up.
				</p>

				<div className="mt-6 rounded-2xl border border-white/10 bg-black/40 p-3">
					<div className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2">
						<span className="text-sm text-white/40">www.</span>
						<input
							value={name}
							onChange={(e) => setName(e.target.value)}
							aria-label="Business name"
							className="min-w-0 flex-1 bg-transparent text-sm text-white outline-none"
						/>
					</div>
					<div className="mt-2 space-y-1.5">
						{ENDINGS.map((d, i) => (
							<motion.div
								key={d.end}
								initial={{ opacity: 0, y: 6 }}
								whileInView={{ opacity: 1, y: 0 }}
								viewport={{ once: true }}
								transition={{ delay: i * 0.08 }}
								className="flex items-center justify-between gap-3 rounded-xl bg-white/[0.03] px-3 py-2.5"
							>
								<div className="min-w-0">
									<div className={`truncate text-sm font-medium ${d.soon ? 'text-white/35' : 'text-white'}`}>{base}{d.end}</div>
									<div className={`text-xs ${d.free ? 'text-[#8bf0c4]' : 'text-white/45'}`}>{d.note}</div>
								</div>
								{!d.soon && (
									<button type="button" onClick={onEnter} className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold ${d.free ? 'bg-[#8bf0c4] text-black' : 'bg-white/10 text-white hover:bg-white/20'}`}>
										{d.free ? 'Get free' : 'Choose'}
									</button>
								)}
							</motion.div>
						))}
					</div>
					<p className="mt-2 px-1 text-[11px] text-white/35">Example only. Availability and prices are checked live once you sign in.</p>
				</div>

				<ul className="mt-5 grid gap-2 text-sm text-white/70 sm:grid-cols-3">
					{['Pay before anything is booked', 'Full refund if it cannot be registered', 'Reminder before renewal'].map((t) => (
						<li key={t} className="flex items-start gap-2"><Check className="mt-0.5 size-4 shrink-0 text-[#8bf0c4]" strokeWidth={3} />{t}</li>
					))}
				</ul>
			</div>
		</div>
	);
}

/** What changed recently, with the domain shop as the lead feature. */
export function LandingNew({ onEnter }: { onEnter: () => void }) {
	return (
		<div className="mx-auto grid max-w-6xl gap-4 px-5 lg:grid-cols-4">
			<DomainCard onEnter={onEnter} />
			{FEATURES.map((f, i) => (
				<motion.div
					key={f.title}
					initial={{ opacity: 0, y: 12 }}
					whileInView={{ opacity: 1, y: 0 }}
					viewport={{ once: true }}
					transition={{ delay: i * 0.06 }}
					className="rounded-3xl border border-white/10 bg-[#101114] p-6"
				>
					<span className="flex size-9 items-center justify-center rounded-xl" style={{ background: `${f.color}22` }}>
						<f.Icon className="size-5" style={{ color: f.color }} />
					</span>
					<h3 className="mt-5 text-lg font-medium tracking-[-0.02em] text-white">{f.title}</h3>
					<p className="mt-2 text-sm leading-relaxed text-white/55">{f.text}</p>
				</motion.div>
			))}
		</div>
	);
}
