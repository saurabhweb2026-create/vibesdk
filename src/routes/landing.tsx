import { useEffect, useRef, useState, type FormEvent } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Globe } from 'lucide-react';
import { BrandLogo, BrandName } from '@/components/brand/brand-mark';
import { IndiaScene } from '@/components/brand/india-scene';
import { SilkField } from '@/components/brand/silk-field';
import { Bunting } from '@/components/brand/indian-skyline';
import { MicButton } from '@/components/mic-button';
import { useAuthModal } from '@/components/auth/AuthModalProvider';
import { AUTO_RUN_KEY, PROMPT_STORAGE_KEY, THEME_STORAGE_KEY } from '@/lib/themes';
import { LandingShowcase } from './landing-sections/landing-showcase';
import { LandingDomain, LandingNew } from './landing-sections/landing-new';
import { FutureBackdrop } from './landing-sections/future-backdrop';
import { LandingFilm } from './landing-sections/landing-film';
import { HeroCast } from './landing-sections/hero-cast';
import { ShareRow } from './landing-sections/share-row';
import { PLAN_PICK_KEY } from '@/lib/upgrade';
import { PricingTeam } from './landing-sections/pricing-team';
import { HowSteps, TeamGrid } from './landing-sections/how-and-team';
import { LookPicker } from './landing-sections/look-picker';
import { useLandingLook } from '@/lib/landing-looks';

const TEAM_FACES = ['jack', 'john', 'maria', 'anni', 'leo', 'rita', 'zoya', 'arjun', 'bob'];
const NAV: Array<[string, string]> = [
	['#how', 'How it works'],
	['#team', 'Your team'],
	['#domain', 'Free domain'],
	['#plans', 'Pricing'],
	['#faq', 'FAQ'],
];



const FAQ = [
	{ q: 'What is AlwaysBro?', a: 'An AI team for your business. Jack makes your website, John makes posts and runs ads, Maria replies on your website, Anni replies on WhatsApp, Leo finds new customers, Rita answers your reviews, Zoya designs your logo and flyers, and Arjun makes your GST bills. Bob is the voice assistant: just talk, and he gets the right teammate to do it.' },
	{ q: 'How does it work?', a: 'Tell us about your business in one line, by typing or talking. Jack puts your website live in minutes, and the rest of the team starts on posts, replies and new customers. You check their work and say yes before anything goes out.' },
	{ q: 'Will anything go out without my OK?', a: 'No. Posts, ads, bills and messages wait for you to approve them, and you can change any of them first. Ads never spend more than the daily budget you set.' },
	{ q: 'Do I need any tech skills?', a: 'No. Write or speak about your business in your own words. To change something later, just ask in the chat or tell Bob.' },
	{ q: 'Where can John post and run ads?', a: 'John posts on Instagram, Facebook, LinkedIn and YouTube Shorts, and gives you one-tap sharing to WhatsApp, X, Pinterest and Telegram. He runs ads on Facebook, Instagram, Google Search and YouTube. You connect each account once, and ads are paid from your own ad account.' },
	{ q: 'What is a domain, and is it really free?', a: 'A domain is your address on the internet, like priyasbakes.com. You see the price in rupees before you pay, and on a paid plan your first .com is free for one year. Renewal is yearly, and we remind you before it is due.' },
	{ q: 'How do I get my domain?', a: 'Open your website, press Domain and search for a name. Pay in rupees and it is registered in your name and connected for you. Already own one? Choose "I already have one" and follow the steps shown.' },
	{ q: 'What are credits?', a: 'Credits are what the team uses to do work, like making a change or a post. You get free credits every day and can top up any time.' },
	{ q: 'What does free for the first 1,000 users mean?', a: 'The first 1,000 people to sign up get the whole team at no cost, with no card needed. Prices are revealed once those places are gone, and you always see a price before you pay.' },
	{ q: 'Who owns my website and my customers?', a: 'You do. Your website, domain, content and customer list are yours. We never message your customers unless they have agreed to hear from you.' },
];

/** Section heading: a glowing mono kicker over a tight headline with a gradient accent. */
function SectionHead({ label, before, accent, after = '', text }: { label: string; before: string; accent: string; after?: string; text: string }) {
	return (
		<div className="mx-auto mb-12 max-w-3xl px-5 text-center">
			<p className="font-label mb-4 inline-flex items-center gap-2 rounded-full border border-[color-mix(in_oklab,var(--lp-accent)_40%,transparent)] bg-[color-mix(in_oklab,var(--lp-accent)_8%,transparent)] px-3 py-1 text-[11px] text-[var(--lp-accent)]">
				<span className="size-1.5 rounded-full bg-[var(--lp-accent)] shadow-[0_0_8px_var(--lp-accent)]" />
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
	const look = useLandingLook();
	const reduce = useReducedMotion();
	const { showAuthModal } = useAuthModal();
	const [prompt, setPrompt] = useState('');
	const [open, setOpen] = useState<number | null>(0);
	const scrollRef = useRef<HTMLDivElement>(null);
	const heroRef = useRef<HTMLElement>(null);
	// The look picker sits in the hero; once the hero scrolls away it floats in the corner.
	const [pastHero, setPastHero] = useState(false);
	useEffect(() => {
		const hero = heroRef.current;
		if (!hero) return;
		const io = new IntersectionObserver(([entry]) => setPastHero(!entry.isIntersecting), { root: scrollRef.current, threshold: 0.05 });
		io.observe(hero);
		return () => io.disconnect();
	}, []);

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
		<div ref={scrollRef} data-mode={look.mode} data-look={look.id} className="lp fixed inset-0 z-[60] overflow-y-auto scroll-smooth bg-[var(--lp-bg)] text-white">
			<FutureBackdrop />
			{pastHero && <LookPicker look={look} />}
			<a
				href="#domain"
				className="relative z-30 block border-b border-white/[0.06] px-4 py-2 text-center text-xs font-medium text-white/85 transition-colors hover:text-white sm:text-sm"
				style={{ background: 'linear-gradient(90deg, color-mix(in oklab, var(--lp-glow-a) 22%, transparent), color-mix(in oklab, var(--lp-accent) 28%, transparent), color-mix(in oklab, var(--lp-glow-b) 22%, transparent))' }}
			>
				<span className="font-label mr-2 rounded-full bg-[var(--lp-accent)] px-2 py-0.5 text-[9px] text-[var(--lp-on-accent)]">NEW</span>
				Get your own .com website address, set up for you <span aria-hidden>→</span>
			</a>
			<header className="sticky top-0 z-20 border-b border-white/[0.06] bg-[color-mix(in_oklab,var(--lp-bg)_78%,transparent)] backdrop-blur-xl">
				<div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-3 py-3 sm:px-5">
					<div className="flex items-center gap-2.5">
						<BrandLogo className="size-8 sm:size-9" />
						<BrandName className="text-base sm:text-lg" />
					</div>
					<nav className="hidden items-center gap-8 text-sm text-white/60 md:flex">
						{NAV.map(([href, label]) =>
							href === '#domain' ? (
								<a key={href} href={href} className="relative flex items-center gap-1.5 font-medium text-white transition-colors">
									{label}
									<span className="font-label rounded-full px-1.5 py-0.5 text-[9px]" style={{ background: 'var(--lp-accent)', color: 'var(--lp-on-accent)', boxShadow: '0 0 12px color-mix(in oklab, var(--lp-accent) 60%, transparent)' }}>.com</span>
								</a>
							) : (
								<a key={href} href={href} className="transition-colors hover:text-white">{label}</a>
							),
						)}
					</nav>
					<div className="flex items-center gap-1 sm:gap-2">
						<button type="button" onClick={signIn} className="rounded-full px-2.5 py-2 text-sm text-white/70 transition-colors hover:text-white sm:px-4">Sign in</button>
						<button type="button" onClick={onEnter} className="whitespace-nowrap rounded-full bg-white px-4 py-2 text-sm font-medium text-black shadow-[0_0_24px_color-mix(in_oklab,var(--lp-accent)_35%,transparent)] transition-colors hover:bg-white/85 sm:px-5">Get started</button>
					</div>
				</div>
			</header>

			<section ref={heroRef} className="relative overflow-hidden">
				<div className="pointer-events-none absolute inset-0" style={{ opacity: 'var(--lp-silk)' }}>
					<SilkField colors={look.silk} />
				</div>
				<div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_42%,color-mix(in_oklab,var(--lp-bg)_85%,transparent)_18%,transparent_68%)]" />
				<motion.div
					initial={reduce ? false : { opacity: 0, y: 20 }}
					animate={{ opacity: 1, y: 0 }}
					transition={{ duration: 0.6 }}
					className="relative mx-auto max-w-4xl px-4 pb-16 pt-14 text-center sm:px-5 sm:pb-20 sm:pt-24"
				>
					<div className="mb-7 inline-flex items-center gap-3 rounded-full border border-white/10 bg-white/[0.04] py-1.5 pl-1.5 pr-4 backdrop-blur">
						<span className="flex -space-x-2">
							{TEAM_FACES.map((f) => (
								<img key={f} src={`/troop/${f}-face.webp`} alt="" draggable={false} className="size-7 rounded-full bg-[var(--lp-surface)] object-cover ring-2 ring-[var(--lp-bg)]" />
							))}
						</span>
						<span className="flex items-center gap-1.5 text-xs text-white/70">
							<span className="size-1.5 animate-pulse rounded-full bg-[var(--lp-accent)]" />
							Free for the first 1,000 users
						</span>
					</div>
					<h1 className="text-[clamp(2rem,4.6vw,3.6rem)] font-semibold leading-[1.08] tracking-[-0.025em] text-white">
						Tell us about your business.
						<br />
						Your AI team <span className="text-future">does the rest.</span>
					</h1>
					<p className="mx-auto mt-6 max-w-xl text-base leading-relaxed text-white/60 sm:text-lg">
						Your website, your own .com, posts and ads, replies to customers on chat and WhatsApp, GST bills and new customers. Type it or just talk. No tech skills needed.
					</p>
					<form
											onSubmit={submit}
											className="relative mx-auto mt-10 max-w-2xl rounded-3xl p-px text-left shadow-[0_0_80px_color-mix(in_oklab,var(--lp-accent)_14%,transparent)]"
											style={{ background: 'linear-gradient(90deg, color-mix(in oklab, var(--lp-glow-a) 65%, transparent), color-mix(in oklab, var(--lp-accent) 65%, transparent), color-mix(in oklab, var(--lp-glow-b) 65%, transparent))' }}
										>
						<div className="rounded-[calc(1.5rem-1px)] bg-[var(--lp-surface)] p-3">
							<textarea
								value={prompt}
								onChange={(e) => setPrompt(e.target.value)}
								rows={3}
								placeholder="A website for my home bakery in Pune with online orders..."
								className="w-full resize-none bg-transparent px-3 py-2 text-base text-white outline-none placeholder:text-white/35"
							/>
							<div className="flex items-center justify-between px-1 pt-1">
								<span className="font-label px-2 text-[11px] text-white/60">Whole team free · no card needed</span>
								<span className="flex items-center gap-2">
									<MicButton onText={(t) => setPrompt((p) => `${p} ${t}`.trim())} />
									<button type="submit" className="rounded-full bg-white px-5 py-2 text-sm font-medium text-black transition-colors hover:bg-white/85">Build it</button>
								</span>
							</div>
						</div>
					</form>
					<motion.a
						href="#domain"
						initial={reduce ? false : { opacity: 0, y: 8 }}
						animate={{ opacity: 1, y: 0 }}
						transition={{ delay: 0.9 }}
						whileHover={{ scale: 1.04, y: -2 }}
						className="group relative mx-auto mt-6 flex w-fit items-center gap-2.5 rounded-full p-[1.5px] text-left"
						style={{ background: 'linear-gradient(110deg, var(--lp-glow-a), var(--lp-accent), var(--lp-glow-b))', boxShadow: '0 0 34px -6px color-mix(in oklab, var(--lp-accent) 70%, transparent)' }}
					>
						<span className="flex items-center gap-2.5 rounded-full bg-[var(--lp-surface)] py-1.5 pl-1.5 pr-4">
							<span className="flex size-8 items-center justify-center rounded-full text-[13px]" style={{ background: 'radial-gradient(circle at 32% 26%, rgba(255,255,255,0.85) 0 7%, transparent 36%), var(--lp-accent)', color: 'var(--lp-on-accent)', boxShadow: 'inset -3px -4px 8px rgba(0,0,0,0.3)' }}>
								<Globe className="size-4" />
							</span>
							<span className="text-sm text-white">
								<span className="font-semibold">Your own .com, free for a year</span>
								<span className="hidden text-white/60 sm:inline"> · set up for you</span>
							</span>
							<span aria-hidden className="text-[var(--lp-accent)] transition-transform group-hover:translate-x-0.5">→</span>
						</span>
					</motion.a>
					<div className="mt-5 flex flex-wrap justify-center gap-2 text-xs text-white/50">
						{['Shops', 'Salons', 'Home bakers', 'Freelancers', 'Creators'].map((t) => (
							<span key={t} className="rounded-full border border-white/10 px-3 py-1">{t}</span>
						))}
					</div>
					<div className="mt-8">
						<LookPicker look={look} inline />
					</div>
				</motion.div>
				<HeroCast outfit={look.outfit} />
			</section>

			<section id="how" className="relative z-10 scroll-mt-20 py-20">
				<SectionHead label="How it works" before="Three steps." accent="That is all." text="You talk about your business. Your team does the work. You check it and say yes." />
				<HowSteps onEnter={onEnter} />
			</section>

			<section id="team" className="relative z-10 scroll-mt-20 py-20">
				<SectionHead label="Your team" before="Nine teammates," accent="one for every job" text="Each one does a real job for your business, and they work together. Talk to Bob and he passes the work to the right one." />
				<TeamGrid />
			</section>

			<section id="domain" className="relative z-10 scroll-mt-20 overflow-hidden py-24">
				<div aria-hidden className="pointer-events-none absolute inset-0" style={{ background: 'linear-gradient(180deg, transparent, color-mix(in oklab, var(--lp-accent) 9%, transparent) 30%, color-mix(in oklab, var(--lp-glow-b) 9%, transparent) 70%, transparent)' }} />
				<span aria-hidden className="pointer-events-none absolute left-1/2 top-6 -translate-x-1/2 select-none whitespace-nowrap text-[18vw] font-semibold leading-none tracking-[-0.05em] text-transparent opacity-40 sm:text-[12rem]" style={{ WebkitTextStroke: '1px color-mix(in oklab, var(--lp-accent) 45%, transparent)' }}>
					.com
				</span>
				<div className="relative">
					<SectionHead label="Free .com · Set up for you" before="Your own" accent="website address" text="Like priyasbakes.com. Search a name, we register it in your name and connect it to your website. Nothing technical to do." />
					<LandingDomain onEnter={onEnter} />
				</div>
			</section>

			<section id="day" className="relative z-10 scroll-mt-20 pt-12">
				<SectionHead label="See it happen" before="A day in Priya's bakery," accent="run by her AI team" text="Scroll down slowly and watch each teammate do their part." />
				<LandingFilm scrollRoot={scrollRef} onEnter={onEnter} />
			</section>


			<section id="new" className="relative z-10 py-24">
				<SectionHead label="Also new" before="Small things that" accent="save you time" text="Made for busy owners who answer customers between other work." />
				<LandingNew />
			</section>

			<section id="templates" className="relative z-10 py-24">
				<SectionHead label="Designs" before="Pick a look" accent="you like" text="Jack fills it with your words, prices and photos." />
				<LandingShowcase onPick={pickTheme} />
			</section>

			<section id="plans" className="relative z-10 py-24">
				<div className="relative mx-auto max-w-6xl px-5">
					<SectionHead label="Prices" before="Free for the first" accent="1,000 users." text="One plan with the whole team. Free for early users, price revealed soon." />
					<PricingTeam onChoose={() => { stash(PLAN_PICK_KEY, 'pro'); onEnter(); }} onClaim={onEnter} />
				</div>
			</section>

			<section id="faq" className="relative z-10 px-5 py-24">
				<div className="mx-auto max-w-3xl">
					<SectionHead label="Questions" before="Simple answers" accent="to common questions" text="" />
					<div className="rounded-3xl border border-white/10 bg-white/[0.02] px-5 backdrop-blur sm:px-7">
						{FAQ.map((f, i) => (
							<div key={f.q} className="border-t border-white/10 first:border-t-0">
								<button type="button" onClick={() => setOpen(open === i ? null : i)} className="flex w-full items-center justify-between gap-4 py-5 text-left">
									<span className={`text-lg transition-colors ${open === i ? 'text-[var(--lp-accent)]' : 'text-white'}`}>{f.q}</span>
									<span className="text-2xl text-white/40">{open === i ? '−' : '+'}</span>
								</button>
								{open === i && <p className="pb-6 pr-8 text-white/60">{f.a}</p>}
							</div>
						))}
					</div>
				</div>
			</section>

			<section className="relative z-10 px-5 pb-24 pt-4">
				<div data-mode="dark" className="lp-dark relative mx-auto max-w-5xl overflow-hidden rounded-[1.5rem] border border-white/10 bg-[#0a0b11] py-24 text-center shadow-[0_0_120px_rgba(139,240,196,0.10)]">
					<SilkField intensity={1.25} colors={look.mode === 'dark' ? look.silk : undefined} />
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
							<span className="text-future">Start free today.</span>
						</h2>
						<button type="button" onClick={onEnter} className="mt-9 rounded-full bg-white px-7 py-3 text-sm font-medium text-black shadow-[0_0_30px_rgba(139,240,196,0.4)] transition-colors hover:bg-white/85">Get started free</button>
						<ShareRow className="mt-8" />
					</div>
				</div>
			</section>

			<footer className="lp-keep relative z-10 overflow-hidden bg-[#f6f0e4] text-[#14110d]">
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
								<a href="#domain" className="hover:text-black">Free domain</a>
								<a href="#how" className="hover:text-black">How it works</a>
								<a href="#team" className="hover:text-black">Your team</a>
								<a href="#day" className="hover:text-black">A day with the team</a>
								<a href="#new" className="hover:text-black">Also new</a>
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
