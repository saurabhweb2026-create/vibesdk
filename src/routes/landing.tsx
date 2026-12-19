import { useEffect, useRef, useState, type FormEvent } from 'react';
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
import { FutureBackdrop } from './landing-sections/future-backdrop';
import { LandingFilm } from './landing-sections/landing-film';
import { HeroCast } from './landing-sections/hero-cast';
import { ShareRow } from './landing-sections/share-row';
import { PLAN_PICK_KEY } from '@/lib/upgrade';
import { PricingTeam } from './landing-sections/pricing-team';

const ACCENT = '#8bf0c4';
const TEAM_FACES = ['jack', 'john', 'maria', 'anni', 'leo', 'rita'];
const NAV: Array<[string, string]> = [
	['#how', 'The story'],
	['#team', 'Your team'],
	['#new', 'What is new'],
	['#plans', 'Pricing'],
	['#faq', 'FAQ'],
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

/** Section heading: a glowing mono kicker over a tight headline with a gradient accent. */
function SectionHead({ label, before, accent, after = '', text }: { label: string; before: string; accent: string; after?: string; text: string }) {
	return (
		<div className="mx-auto mb-12 max-w-3xl px-5 text-center">
			<p className="font-label mb-4 inline-flex items-center gap-2 rounded-full border border-[#8bf0c4]/25 bg-[#8bf0c4]/[0.06] px-3 py-1 text-[11px] text-[#8bf0c4]">
				<span className="size-1.5 rounded-full bg-[#8bf0c4] shadow-[0_0_8px_#8bf0c4]" />
				{label}
			</p>
			<h2 className="text-[2.1rem] font-medium leading-[1.08] tracking-[-0.025em] text-white [text-wrap:balance] sm:text-[3rem]">
				{before} <span className="text-future">{accent}</span>
				{after}
			</h2>
			{text && <p className="mx-auto mt-5 max-w-xl text-[15px] leading-relaxed text-white/55 sm:text-base">{text}</p>}
		</div>
	);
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
	const scrollRef = useRef<HTMLDivElement>(null);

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
		<div ref={scrollRef} data-mode="dark" className="fixed inset-0 z-[60] overflow-y-auto scroll-smooth bg-[#05060a] text-white">
			<FutureBackdrop />
			<a href="#new" className="relative z-30 block border-b border-white/[0.06] bg-gradient-to-r from-[#3b82f6]/20 via-[#8bf0c4]/20 to-[#a78bfa]/20 px-4 py-2 text-center text-xs text-white/85 transition-colors hover:text-white sm:text-sm">
				<span className="font-label mr-2 rounded-full bg-[#8bf0c4] px-2 py-0.5 text-[9px] text-black">NEW</span>
				Get your own domain, free for the first year, plus two new teammates <span aria-hidden>→</span>
			</a>
			<header className="sticky top-0 z-20 border-b border-white/[0.06] bg-[#05060a]/70 backdrop-blur-xl">
				<div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-3 py-3 sm:px-5">
					<div className="flex items-center gap-2.5">
						<BrandLogo className="size-8 sm:size-9" />
						<BrandName className="text-base sm:text-lg" />
					</div>
					<nav className="hidden items-center gap-8 text-sm text-white/60 md:flex">
						{NAV.map(([href, label]) => (
							<a key={href} href={href} className="transition-colors hover:text-white">{label}</a>
						))}
					</nav>
					<div className="flex items-center gap-2">
						<button type="button" onClick={signIn} className="rounded-full px-2.5 py-2 text-sm text-white/70 transition-colors hover:text-white sm:px-4">Sign in</button>
						<button type="button" onClick={onEnter} className="whitespace-nowrap rounded-full bg-white px-4 py-2 text-sm font-medium text-black shadow-[0_0_24px_rgba(139,240,196,0.35)] transition-colors hover:bg-white/85 sm:px-5">Get started</button>
					</div>
				</div>
			</header>

			<section className="relative overflow-hidden">
				<div className="pointer-events-none absolute inset-0 opacity-70">
					<SilkField />
				</div>
				<div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_42%,rgba(5,6,10,0.8)_18%,transparent_68%)]" />
				<motion.div
					initial={reduce ? false : { opacity: 0, y: 20 }}
					animate={{ opacity: 1, y: 0 }}
					transition={{ duration: 0.6 }}
					className="relative mx-auto max-w-3xl px-4 pb-16 pt-14 text-center sm:px-5 sm:pb-20 sm:pt-24"
				>
					<div className="mb-7 inline-flex items-center gap-3 rounded-full border border-white/10 bg-white/[0.04] py-1.5 pl-1.5 pr-4 backdrop-blur">
						<span className="flex -space-x-2">
							{TEAM_FACES.map((f) => (
								<img key={f} src={`/troop/${f}-face.webp`} alt="" draggable={false} className="size-7 rounded-full bg-[#0d0e14] object-cover ring-2 ring-[#05060a]" />
							))}
						</span>
						<span className="flex items-center gap-1.5 text-xs text-white/70">
							<span className="size-1.5 animate-pulse rounded-full bg-[#8bf0c4]" />
							6 AI teammates, ready now
						</span>
					</div>
					<h1 className="text-future text-[clamp(2.4rem,6.5vw,4.6rem)] font-medium leading-[1.05] tracking-[-0.02em]">
						Describe your idea.
						<br />
						Your AI team <span style={{ color: ACCENT }}>runs the rest.</span>
					</h1>
					<p className="mx-auto mt-6 max-w-xl text-base leading-relaxed text-white/60 sm:text-lg">
						Website, domain, ads, customer chat and new customers. One team that builds your business online and keeps it growing.
					</p>
					<form onSubmit={submit} className="relative mx-auto mt-10 max-w-2xl rounded-3xl bg-gradient-to-r from-[#3b82f6]/60 via-[#8bf0c4]/60 to-[#a78bfa]/60 p-px text-left shadow-[0_0_80px_rgba(139,240,196,0.12)]">
						<div className="rounded-[calc(1.5rem-1px)] bg-[#0a0b11]/95 p-3 backdrop-blur">
							<textarea
								value={prompt}
								onChange={(e) => setPrompt(e.target.value)}
								rows={3}
								placeholder="A website for my home bakery in Pune with online orders..."
								className="w-full resize-none bg-transparent px-3 py-2 text-base text-white outline-none placeholder:text-white/35"
							/>
							<div className="flex items-center justify-between px-1 pt-1">
								<span className="font-label px-2 text-[11px] text-white/35">Free to start · no card</span>
								<span className="flex items-center gap-2">
									<MicButton onText={(t) => setPrompt((p) => `${p} ${t}`.trim())} />
									<button type="submit" className="rounded-full bg-white px-5 py-2 text-sm font-medium text-black transition-colors hover:bg-white/85">Build it</button>
								</span>
							</div>
						</div>
					</form>
					<div className="mt-6 flex flex-wrap justify-center gap-2 text-xs text-white/50">
						{['D2C brands', 'Salons and studios', 'Solopreneurs', 'Creators'].map((t) => (
							<span key={t} className="rounded-full border border-white/10 px-3 py-1">{t}</span>
						))}
					</div>
				</motion.div>
				<HeroCast />
			</section>

			<section id="how" className="relative z-10 pt-16">
				<SectionHead label="A day with your team" before="One bakery. Six teammates." accent="One day." text="Scroll slowly. You are the play head: Priya's business builds as you go down and comes apart as you go up." />
				<LandingFilm scrollRoot={scrollRef} onEnter={onEnter} />
			</section>

			<section id="team" className="relative z-10 py-24">
				<SectionHead label="Meet your team" before="Tap a teammate." accent="Watch them work." text="Every demo below is live. Pick anyone to see what they do for a real business." />
				<LandingCrew />
			</section>

			<section id="new" className="relative z-10 py-24">
				<SectionHead label="What is new" before="New this month:" accent="your own domain" text="Plus Leo and Rita, and the tools that make every teammate smarter about your business." />
				<LandingNew onEnter={onEnter} />
			</section>

			<section id="templates" className="relative z-10 py-24">
				<SectionHead label="Templates" before="Start from a look" accent="you like" text="Pick one and Jack builds your site on it, with your words and pictures." />
				<LandingShowcase onPick={pickTheme} />
			</section>

			<section id="plans" className="relative z-10 py-24">
				<div className="relative mx-auto max-w-6xl px-5">
					<SectionHead label="Pricing" before="Start free. Pay for" accent="the teammates you need" text="Point at a teammate to see what they cost and what you get." />
					<PricingTeam onChoose={(plan) => { stash(PLAN_PICK_KEY, plan.id); onEnter(); }} />
				</div>
			</section>

			<section id="faq" className="relative z-10 px-5 py-24">
				<div className="mx-auto max-w-3xl">
					<SectionHead label="Questions" before="Curious about AlwaysBro?" accent="We got you." text="" />
					<div className="rounded-3xl border border-white/10 bg-white/[0.02] px-5 backdrop-blur sm:px-7">
						{FAQ.map((f, i) => (
							<div key={f.q} className="border-t border-white/10 first:border-t-0">
								<button type="button" onClick={() => setOpen(open === i ? null : i)} className="flex w-full items-center justify-between gap-4 py-5 text-left">
									<span className={`text-lg transition-colors ${open === i ? 'text-[#8bf0c4]' : 'text-white'}`}>{f.q}</span>
									<span className="text-2xl text-white/40">{open === i ? '−' : '+'}</span>
								</button>
								{open === i && <p className="pb-6 pr-8 text-white/60">{f.a}</p>}
							</div>
						))}
					</div>
				</div>
			</section>

			<section className="relative z-10 px-5 pb-24 pt-4">
				<div className="relative mx-auto max-w-5xl overflow-hidden rounded-[1.5rem] border border-white/10 bg-[#0a0b11] py-24 text-center shadow-[0_0_120px_rgba(139,240,196,0.10)]">
					<SilkField intensity={1.25} />
					<div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_50%,#0a0b11_30%,transparent_80%)]" />
					<div className="relative px-5">
						<div className="mb-6 flex justify-center -space-x-2">
							{TEAM_FACES.map((f) => (
								<img key={f} src={`/troop/${f}-face.webp`} alt="" draggable={false} className="size-10 rounded-full bg-[#0d0e14] object-cover ring-2 ring-[#0a0b11]" />
							))}
						</div>
						<h2 className="text-[2.4rem] font-medium leading-[1.05] tracking-[-0.025em] text-white sm:text-[3.4rem]">
							Your team is ready.
							<br />
							<span className="text-future">Are you?</span>
						</h2>
						<button type="button" onClick={onEnter} className="mt-9 rounded-full bg-white px-7 py-3 text-sm font-medium text-black shadow-[0_0_30px_rgba(139,240,196,0.4)] transition-colors hover:bg-white/85">Get started free</button>
						<ShareRow className="mt-8" />
					</div>
				</div>
			</section>

			<footer className="relative z-10 overflow-hidden bg-[#f6f0e4] text-[#14110d]">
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
								<a href="#how" className="hover:text-black">The story</a>
								<a href="#team" className="hover:text-black">Your team</a>
								<a href="#new" className="hover:text-black">What is new</a>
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
