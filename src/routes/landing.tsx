import { useEffect, useState, type FormEvent } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { BrandLogo, BrandName } from '@/components/brand/brand-mark';
import { IndiaScene } from '@/components/brand/india-scene';
import { SilkField } from '@/components/brand/silk-field';
import { Bunting } from '@/components/brand/indian-skyline';
import { MicButton } from '@/components/mic-button';
import { useAuthModal } from '@/components/auth/AuthModalProvider';
import { AUTO_RUN_KEY, PROMPT_STORAGE_KEY, THEME_STORAGE_KEY } from '@/lib/themes';
import { LandingCrew } from './landing-sections/landing-crew';
import { LandingShowcase } from './landing-sections/landing-showcase';
import { LandingNew } from './landing-sections/landing-new';
import { PLAN_PICK_KEY } from '@/lib/upgrade';
import { PricingTeam } from './landing-sections/pricing-team';

const ACCENT = '#8bf0c4';


const STEPS = [
	{ n: '01', title: 'Describe your idea', text: 'Say what your business does, in your own words. Jack asks what he needs, nothing is guessed.' },
	{ n: '02', title: 'Watch it get built', text: 'Your website appears live. Change anything by chatting, and get your own domain in a few taps.' },
	{ n: '03', title: 'Get customers', text: 'John posts and runs your ads on Meta. Maria chats with visitors on your site and Anni with customers on WhatsApp, and both keep the leads.' },
];

const FAQ = [
	{ q: 'What is AlwaysBro?', a: 'AlwaysBro is an AI team provider. We build your AI team for what your business needs and help it grow. Jack builds your website, John creates and runs your ads and social content, Maria answers customers on your site, Anni chats with the customers who come from your Meta ads on WhatsApp, and Leo and Rita help you find new customers and look after your reviews.' },
	{ q: 'Do I need to know how to code?', a: 'No. You describe what you want in plain words and Jack builds it. You can keep editing by chatting.' },
	{ q: 'Can I get a domain for my website?', a: 'Yes. Open your website, press Domain and search for a name. Pay in rupees and it is registered in your name and connected to your site, with nothing to set up. On any paid plan your first domain is free for the first year. Already own one? Choose "I already have one" and add the records shown.' },
	{ q: 'What do Leo and Rita do?', a: 'Leo finds where your next customers are, online and nearby, and gives you a weekly plan with messages ready to send. Rita writes honest replies to your reviews and tells you what nearby competitors are offering.' },
	{ q: 'How does John post on Meta?', a: 'You connect your Facebook Page and Instagram account once. John writes the post or ad, shows you a preview, and posts it or schedules it for the time you pick.' },
	{ q: 'How do credits work?', a: 'Every account gets free credits each day. Paid plans add monthly credits, and you can top up any time. Credits also unlock looks and moods for the app.' },
	{ q: 'Who owns my website?', a: 'You do. Your content and your domain are yours.' },
];

/** Emergent-style heading: a blue kicker over a tight grotesque headline, centred on white. */
function SectionHead({ label, before, accent, after = '', text }: { label: string; before: string; accent: string; after?: string; text: string }) {
	return (
		<div className="mx-auto mb-14 max-w-3xl px-5 text-center">
			<p className="mb-3 text-lg font-medium tracking-[-0.02em] text-[#2f5bea] sm:text-xl">{label}</p>
			<h2 className="text-[2.2rem] font-medium leading-[1.08] tracking-[-0.025em] text-black [text-wrap:balance] sm:text-[3.2rem]">
				{before} <span className="text-[#2f5bea]">{accent}</span>
				{after}
			</h2>
			<p className="mx-auto mt-5 max-w-xl text-[15px] leading-relaxed text-[#6b6b6b] sm:text-base">{text}</p>
		</div>
	);
}

function Label({ children, light = false }: { children: string; light?: boolean }) {
	return <p className={`font-label mb-4 text-xs ${light ? 'text-[#8a5a12]' : 'text-white/50'}`}>{children}</p>;
}

/** Tells the app-wide backdrop to rest while the landing page covers it. */
function useCoverFlag() {
	useEffect(() => {
		document.documentElement.dataset.cover = '1';
		return () => {
			delete document.documentElement.dataset.cover;
		};
	}, []);
}

export default function Landing({ onEnter }: { onEnter: () => void }) {
	useCoverFlag();
	const reduce = useReducedMotion();
	const { showAuthModal } = useAuthModal();
	const [prompt, setPrompt] = useState('');
	const [open, setOpen] = useState<number | null>(0);

	const stash = (key: string, value: string) => {
		try {
			sessionStorage.setItem(key, value);
		} catch {
			// without storage the builder simply opens empty
		}
	};
	const pickTheme = (id: string) => {
		stash(THEME_STORAGE_KEY, id);
		onEnter();
	};
	const submit = (e: FormEvent) => {
		e.preventDefault();
		if (prompt.trim()) {
			stash(PROMPT_STORAGE_KEY, prompt.trim());
			stash(AUTO_RUN_KEY, '1');
		}
		onEnter();
	};
	const signIn = () => showAuthModal('Sign in to meet your team', onEnter);

	return (
		<div data-mode="dark" className="fixed inset-0 z-[60] overflow-y-auto scroll-smooth bg-[#0b0b0d] text-white">
			<header className="sticky top-0 z-20 border-b border-white/[0.06] bg-[#0b0b0d]/80 backdrop-blur-xl">
				<div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-3 py-3 sm:px-5">
					<div className="flex items-center gap-2.5">
						<BrandLogo className="size-8 sm:size-9" />
						<BrandName className="text-base sm:text-lg" />
					</div>
					<nav className="hidden items-center gap-8 text-sm text-white/60 md:flex">
						<a href="#team" className="transition-colors hover:text-white">Your team</a>
						<a href="#templates" className="transition-colors hover:text-white">Templates</a>
						<a href="#new" className="transition-colors hover:text-white">What is new</a>
						<a href="#plans" className="transition-colors hover:text-white">Pricing</a>
						<a href="#faq" className="transition-colors hover:text-white">FAQ</a>
					</nav>
					<div className="flex items-center gap-2">
						<button type="button" onClick={signIn} className="rounded-full px-2.5 py-2 text-sm text-white/70 sm:px-4 transition-colors hover:text-white">Sign in</button>
						<button type="button" onClick={onEnter} className="whitespace-nowrap rounded-full bg-white px-4 py-2 text-sm font-medium text-black transition-colors hover:bg-white/85 sm:px-5">Get started</button>
					</div>
				</div>
			</header>

			<section className="relative overflow-hidden">
				<div className="pointer-events-none absolute inset-0">
					<SilkField />
				</div>
				<div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_42%,rgba(11,11,13,0.75)_18%,transparent_68%)]" />
				<motion.div
					initial={reduce ? false : { opacity: 0, y: 20 }}
					animate={{ opacity: 1, y: 0 }}
					transition={{ duration: 0.6 }}
					className="relative mx-auto max-w-3xl px-4 pb-20 pt-16 text-center sm:px-5 sm:pb-24 sm:pt-32"
				>
					<h1 className="text-future text-[clamp(2.4rem,6.5vw,4.6rem)] font-medium leading-[1.05] tracking-[-0.02em]">
						Describe your idea.
						<br />
						Your AI team <span style={{ color: ACCENT }}>runs the rest.</span>
					</h1>
					<p className="mx-auto mt-6 max-w-xl text-base leading-relaxed text-white/60 sm:text-lg">
						AlwaysBro builds an AI team for your business and helps it grow. Jack builds your website, John runs your ads, Maria and Anni answer your customers, and Leo and Rita bring in new ones.
					</p>
					<form onSubmit={submit} className="mx-auto mt-10 max-w-2xl rounded-3xl border border-white/10 bg-white/[0.05] p-3 text-left shadow-[0_0_80px_rgba(139,240,196,0.06)] backdrop-blur">
						<textarea
							value={prompt}
							onChange={(e) => setPrompt(e.target.value)}
							rows={3}
							placeholder="A website for my home bakery in Pune with online orders..."
							className="w-full resize-none bg-transparent px-3 py-2 text-base text-white outline-none placeholder:text-white/35"
						/>
						<div className="flex items-center justify-between px-1 pt-1">
							<span className="font-label px-2 text-[11px] text-white/35">Free to start</span>
							<span className="flex items-center gap-2">
							<MicButton onText={(t) => setPrompt((p) => `${p} ${t}`.trim())} />
							<button type="submit" className="rounded-full bg-white px-5 py-2 text-sm font-medium text-black transition-colors hover:bg-white/85">Build it</button>
							</span>
						</div>
					</form>
					<div className="mt-6 flex flex-wrap justify-center gap-2 text-xs text-white/50">
						{['D2C brands', 'Solopreneurs', 'Students', 'Creators'].map((t) => (
							<span key={t} className="rounded-full border border-white/10 px-3 py-1">{t}</span>
						))}
					</div>
				</motion.div>
			</section>

			<section id="team" className="relative bg-white py-24 text-black">
				<SectionHead label="Meet your team" before="What can your team do" accent="for you?" text="From the first idea to the first customer, six specialists hand the work to each other. Tap anything, it is live." />
				<LandingCrew />
			</section>

			<section id="templates" className="bg-[#0b0b0d] py-24">
				<div className="mx-auto mb-10 max-w-4xl px-5 text-center">
					<Label>TEMPLATES</Label>
					<h2 className="text-[2.2rem] font-medium leading-[1.08] tracking-[-0.025em] [text-wrap:balance] sm:text-[3.2rem]">Start from a look you like</h2>
					<p className="mt-4 text-white/55">Pick one and Jack builds your site on it, with your words and pictures.</p>
				</div>
				<LandingShowcase onPick={pickTheme} />
			</section>

			<section className="bg-white py-24 text-black">
				<div className="mx-auto max-w-6xl px-5">
					<SectionHead label="How it works" before="From idea to customers in" accent="three steps" text="No setup calls and no jargon. You talk, your team does the work." />
					<div className="grid gap-4 md:grid-cols-3">
						{STEPS.map((s) => (
							<div key={s.n} className="rounded-2xl bg-[#f7f7f7] px-6 py-8">
								<div className="font-label text-xs text-[#2f5bea]">{s.n}</div>
								<h3 className="mt-6 text-[1.4rem] font-medium leading-tight tracking-[-0.025em] text-black">{s.title}</h3>
								<p className="mt-3 text-[15px] leading-relaxed text-[#6b6b6b]">{s.text}</p>
							</div>
						))}
					</div>
				</div>
			</section>

			<section id="new" className="bg-[#0b0b0d] py-24">
				<div className="mx-auto mb-10 max-w-4xl px-5 text-center">
					<Label>WHAT IS NEW</Label>
					<h2 className="text-[2.2rem] font-medium leading-[1.08] tracking-[-0.025em] [text-wrap:balance] sm:text-[3.2rem]">
						New this month: <span style={{ color: ACCENT }}>your own domain</span>
					</h2>
					<p className="mt-4 text-white/55">Plus two new teammates and the tools that make every one of them smarter about your business.</p>
				</div>
				<LandingNew onEnter={onEnter} />
			</section>

			<section id="plans" className="relative overflow-hidden bg-white py-24 text-black">
				<div className="relative mx-auto max-w-6xl px-5">
					<SectionHead label="Pricing" before="Simple pricing for" accent="every builder" text="Start free. Point at a teammate to see what they cost and what you get." />
					<PricingTeam onChoose={(plan) => { stash(PLAN_PICK_KEY, plan.id); onEnter(); }} />
				</div>
			</section>

			<section id="faq" className="bg-[#0b0b0d] px-5 py-24">
				<div className="mx-auto max-w-3xl">
					<div className="mb-10">
						<Label>FREQUENTLY ASKED QUESTIONS</Label>
						<h2 className="text-[2rem] font-medium leading-[1.1] tracking-[-0.025em] [text-wrap:balance] sm:text-[3rem]">Curious about AlwaysBro? We got you.</h2>
					</div>
					{FAQ.map((f, i) => (
						<div key={f.q} className="border-t border-white/10 last:border-b">
							<button type="button" onClick={() => setOpen(open === i ? null : i)} className="flex w-full items-center justify-between py-5 text-left">
								<span className={`text-lg transition-colors ${open === i ? 'text-[#8bf0c4]' : 'text-white'}`}>{f.q}</span>
								<span className="text-2xl text-white/40">{open === i ? '−' : '+'}</span>
							</button>
							{open === i && <p className="pb-6 pr-8 text-white/60">{f.a}</p>}
						</div>
					))}
				</div>
			</section>

			<section className="bg-white px-5 pb-24 pt-4">
				<div className="relative mx-auto max-w-5xl overflow-hidden rounded-[1.25rem] bg-[#0b0b0d] py-24 text-center">
					<SilkField intensity={1.25} />
					<div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_50%,#0b0b0d_30%,transparent_80%)]" />
					<div className="relative px-5">
						<h2 className="text-[2.4rem] font-medium leading-[1.05] tracking-[-0.025em] text-white sm:text-[3.4rem]">
							Start building
							<br />
							<span style={{ color: ACCENT }}>with AlwaysBro today.</span>
						</h2>
						<button type="button" onClick={onEnter} className="mt-9 rounded-full bg-white px-7 py-3 text-sm font-medium text-black transition-colors hover:bg-white/85">Get started free</button>
					</div>
				</div>
			</section>

			<footer className="relative overflow-hidden bg-[#f6f0e4] text-[#14110d]">
				<Bunting className="pointer-events-none absolute inset-x-0 top-0 h-16 w-full" />
				<div className="relative mx-auto max-w-6xl px-5 pb-10 pt-28 sm:pb-12">
					<div className="grid items-center gap-12 md:grid-cols-[1fr_auto_1fr]">
						<div className="max-w-xs">
							<div className="flex items-center gap-2.5"><BrandLogo className="size-8" /><span className="text-base font-medium">always<span className="text-[#2f6bff]">bro</span></span></div>
							<p className="mt-3 text-sm text-[#5b5447]">Your AI team for building, promoting and growing your business.</p>
						</div>
						<div className="order-first text-center md:order-none">
							<p lang="hi" className="text-sm tracking-[0.2em] text-[#8a5a12]">नमस्ते</p>
							<p className="mt-2 text-[2.4rem] font-medium leading-[1.04] tracking-[-0.025em] sm:text-[3.4rem]">
								Cooked up in India.
								<br />
								<span className="relative inline-block">
									Built different.
									<svg viewBox="0 0 300 14" preserveAspectRatio="none" aria-hidden className="absolute -bottom-1.5 left-0 h-3 w-full">
										<path d="M2 9 C60 1 120 13 180 5 S270 9 298 4" stroke="#f59e0b" strokeWidth="4" strokeLinecap="round" fill="none" />
									</svg>
								</span>
							</p>
						</div>
						<div className="flex gap-12 text-sm sm:gap-16 md:justify-self-end">
							<div className="flex flex-col gap-2.5 text-[#4a443a]">
								<span className="font-label text-xs text-[#8a5a12]">PRODUCT</span>
								<a href="#team" className="hover:text-black">Your team</a>
								<a href="#templates" className="hover:text-black">Templates</a>
								<a href="#plans" className="hover:text-black">Pricing</a>
							</div>
							<div className="flex flex-col gap-2.5 text-[#4a443a]">
								<span className="font-label text-xs text-[#8a5a12]">HIRE</span>
								<a href="/ai-website-builder" className="hover:text-black">AI website builder</a>
								<a href="/ai-social-media-manager" className="hover:text-black">AI social media manager</a>
								<a href="/ai-customer-support" className="hover:text-black">AI customer support</a>
								<a href="/whatsapp-ai-agent" className="hover:text-black">WhatsApp AI agent</a>
							</div>
							<div className="flex flex-col gap-2.5 text-[#4a443a]">
								<span className="font-label text-xs text-[#8a5a12]">HELP</span>
								<a href="#faq" className="hover:text-black">FAQ</a>
								<a href="/privacy" className="hover:text-black">Privacy</a>
								<a href="/terms" className="hover:text-black">Terms</a>
								<button type="button" onClick={signIn} className="text-left hover:text-black">Sign in</button>
							</div>
						</div>
					</div>
				</div>
				<IndiaScene />
				<p className="font-label flex h-10 items-center justify-center bg-[#1b1410] text-xs text-[#f6d9a8]">© 2026 AlwaysBro</p>
			</footer>
		</div>
	);
}
