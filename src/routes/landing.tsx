import { useEffect, useState, type FormEvent } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { BrandLogo, BrandName } from '@/components/brand/brand-mark';
import { MandalaField } from '@/components/brand/mandala-field';
import { Bunting, IndianSkyline } from '@/components/brand/indian-skyline';
import { FutureBackdrop } from '@/components/brand/future-backdrop';
import { MicButton } from '@/components/mic-button';
import { useAuthModal } from '@/components/auth/AuthModalProvider';
import { PROMPT_STORAGE_KEY, THEME_STORAGE_KEY } from '@/lib/themes';
import { LandingCrew } from './landing-sections/landing-crew';
import { LandingTour } from './landing-sections/landing-tour';
import { LandingShowcase } from './landing-sections/landing-showcase';
import { PLAN_PICK_KEY } from '@/lib/upgrade';
import { PricingTeam } from './landing-sections/pricing-team';

const ACCENT = '#8bf0c4';


const STEPS = [
	{ n: '01', title: 'Describe your idea', text: 'Say what your business does, in your own words. Jack asks what he needs, nothing is guessed.' },
	{ n: '02', title: 'Watch it get built', text: 'Your website appears live. Change anything by chatting, and connect your own domain.' },
	{ n: '03', title: 'Get customers', text: 'John posts and runs your ads on Meta. Maria chats with visitors on your site and Anni with customers on WhatsApp, and both keep the leads.' },
];

const FAQ = [
	{ q: 'What is AlwaysBro?', a: 'AlwaysBro is an AI team provider. We build your AI team for what your business needs and help it grow. Jack builds your website, John creates and runs your ads and social content, Maria answers customers on your site, and Anni chats with the customers who come from your Meta ads on WhatsApp.' },
	{ q: 'Do I need to know how to code?', a: 'No. You describe what you want in plain words and Jack builds it. You can keep editing by chatting.' },
	{ q: 'Can I use my own domain?', a: 'Yes. Open your website, press Domain, enter your address and add the records shown. It goes live with a secure certificate.' },
	{ q: 'How does John post on Meta?', a: 'You connect your Facebook Page and Instagram account once. John writes the post or ad, shows you a preview, and posts it or schedules it for the time you pick.' },
	{ q: 'How do credits work?', a: 'Every account gets free credits each day. Paid plans add monthly credits, and you can top up any time. Credits also unlock looks and moods for the app.' },
	{ q: 'Who owns my website?', a: 'You do. Your content and your domain are yours.' },
];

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
		if (prompt.trim()) stash(PROMPT_STORAGE_KEY, prompt.trim());
		onEnter();
	};
	const signIn = () => showAuthModal('Sign in to meet your team', onEnter);

	return (
		<div data-mode="dark" className="fixed inset-0 z-[60] overflow-y-auto scroll-smooth bg-[#0b0b0d] text-white">
			<header className="sticky top-0 z-20 border-b border-white/[0.06] bg-[#0b0b0d]/80 backdrop-blur-xl">
				<div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-3">
					<div className="flex items-center gap-2.5">
						<BrandLogo className="size-9" />
						<BrandName className="text-lg" />
					</div>
					<nav className="hidden items-center gap-8 text-sm text-white/60 md:flex">
						<a href="#team" className="transition-colors hover:text-white">Your team</a>
						<a href="#tour" className="transition-colors hover:text-white">See it work</a>
						<a href="#templates" className="transition-colors hover:text-white">Templates</a>
						<a href="#plans" className="transition-colors hover:text-white">Pricing</a>
						<a href="#faq" className="transition-colors hover:text-white">FAQ</a>
					</nav>
					<div className="flex items-center gap-2">
						<button type="button" onClick={signIn} className="rounded-full px-4 py-2 text-sm text-white/70 transition-colors hover:text-white">Sign in</button>
						<button type="button" onClick={onEnter} className="rounded-full bg-white px-5 py-2 text-sm font-medium text-black transition-colors hover:bg-white/85">Get started</button>
					</div>
				</div>
			</header>

			<section className="relative overflow-hidden">
				<div className="pointer-events-none absolute inset-0">
					<FutureBackdrop intensity={0.7} />
					<MandalaField anchor={0.46} />
				</div>
				<div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_42%,rgba(11,11,13,0.75)_18%,transparent_68%)]" />
				<motion.div
					initial={reduce ? false : { opacity: 0, y: 20 }}
					animate={{ opacity: 1, y: 0 }}
					transition={{ duration: 0.6 }}
					className="relative mx-auto max-w-3xl px-5 pb-24 pt-24 text-center sm:pt-32"
				>
					<h1 className="text-future text-[clamp(2.4rem,6.5vw,4.6rem)] font-medium leading-[1.05] tracking-[-0.03em]">
						Describe your idea.
						<br />
						Your AI team <span style={{ color: ACCENT }}>runs the rest.</span>
					</h1>
					<p className="mx-auto mt-6 max-w-xl text-base leading-relaxed text-white/60 sm:text-lg">
						AlwaysBro builds an AI team for your business and helps it grow. Jack builds your website, John runs your ads, Maria and Anni answer your customers.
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

			<section id="team" className="relative bg-[#0b0b0d] py-24">
				<div className="mx-auto mb-12 max-w-3xl px-5 text-center">
					<Label>MEET YOUR TEAM</Label>
					<h2 className="text-3xl font-medium tracking-[-0.02em] sm:text-5xl">What can your team do for you?</h2>
					<p className="mt-4 text-white/55">From the first idea to the first customer, four specialists hand the work to each other. Tap anything, it is live.</p>
				</div>
				<LandingCrew />
			</section>

			<section id="tour" className="relative bg-[#f6f0e4] py-24 text-[#14110d]">
				<div className="mx-auto mb-12 max-w-3xl px-5 text-center">
					<Label light>SEE IT WORK</Label>
					<h2 className="text-3xl font-medium tracking-[-0.02em] sm:text-5xl">A quick look at the real thing</h2>
					<p className="mt-4 text-[#6b6459]">Thirty seconds, one glimpse of each teammate, recorded from the app itself.</p>
				</div>
				<LandingTour />
			</section>

			<section id="templates" className="bg-[#0b0b0d] py-24">
				<div className="mx-auto mb-10 max-w-3xl px-5 text-center">
					<Label>TEMPLATES</Label>
					<h2 className="text-3xl font-medium tracking-[-0.02em] sm:text-5xl">Start from a look you like</h2>
					<p className="mt-4 text-white/55">Pick one and Jack builds your site on it, with your words and pictures.</p>
				</div>
				<LandingShowcase onPick={pickTheme} />
			</section>

			<section className="bg-[#fbf8f2] py-24 text-[#14110d]">
				<div className="mx-auto max-w-6xl px-5">
					<div className="mb-12 text-center">
						<Label light>HOW IT WORKS</Label>
						<h2 className="text-3xl font-medium tracking-[-0.02em] sm:text-5xl">From idea to customers in three steps</h2>
					</div>
					<div className="grid gap-4 md:grid-cols-3">
						{STEPS.map((s) => (
							<div key={s.n} className="group relative overflow-hidden rounded-[1.75rem] border border-[#14110d]/10 bg-white p-7 shadow-[0_20px_50px_-35px_rgba(20,17,13,0.5)] transition-transform duration-500 hover:-translate-y-1.5">
								<div className="absolute -right-10 -top-10 size-40 rounded-full bg-[#fbbf24]/25 transition-transform duration-700 group-hover:scale-150" aria-hidden />
								<div className="relative text-7xl font-medium leading-none tracking-[-0.05em] text-transparent [-webkit-text-stroke:1.5px_#14110d] transition-colors duration-500 group-hover:text-[#fbbf24]">{s.n}</div>
								<h3 className="relative mt-8 text-xl font-medium">{s.title}</h3>
								<p className="relative mt-2 text-sm leading-relaxed text-[#6b6459]">{s.text}</p>
							</div>
						))}
					</div>
				</div>
			</section>

			<section id="plans" className="relative overflow-hidden bg-[#f3ead8] py-24 text-[#14110d]">
				<div className="pointer-events-none absolute inset-0 opacity-[0.5] [background-image:radial-gradient(#14110d22_1px,transparent_1px)] [background-size:22px_22px]" aria-hidden />
				<div className="relative mx-auto max-w-6xl px-5">
					<div className="mb-12 text-center">
						<Label light>PRICING</Label>
						<h2 className="text-3xl font-medium tracking-[-0.02em] sm:text-5xl">Simple pricing for every builder</h2>
						<p className="mt-4 text-[#6b6459]">Start free. Point at a teammate to see what they cost and what you get.</p>
					</div>
					<PricingTeam onChoose={(plan) => { stash(PLAN_PICK_KEY, plan.id); onEnter(); }} />
				</div>
			</section>

			<section id="faq" className="bg-[#0b0b0d] px-5 py-24">
				<div className="mx-auto max-w-3xl">
					<div className="mb-10">
						<Label>FREQUENTLY ASKED QUESTIONS</Label>
						<h2 className="text-3xl font-medium tracking-[-0.02em] sm:text-4xl">Curious about AlwaysBro? We got you.</h2>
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

			<section className="relative overflow-hidden border-t border-white/[0.06] bg-[#0b0b0d] py-32 text-center">
				<MandalaField anchor={0.5} intensity={1.25} />
				<div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_50%,#0b0b0d_26%,transparent_78%)]" />
				<div className="relative px-5">
					<h2 className="text-4xl font-medium leading-tight tracking-[-0.03em] sm:text-6xl">
						Start building
						<br />
						<span style={{ color: ACCENT }}>with AlwaysBro today.</span>
					</h2>
					<button type="button" onClick={onEnter} className="mt-10 rounded-full bg-white px-8 py-3.5 text-base font-medium text-black transition-colors hover:bg-white/85">Get started free</button>
				</div>
			</section>

			<footer className="relative overflow-hidden bg-gradient-to-b from-[#f6f0e4] via-[#fbe6c2] to-[#f7c283] text-[#14110d]">
				<Bunting className="pointer-events-none absolute inset-x-0 top-0 h-16 w-full" />
				<div className="relative mx-auto max-w-6xl px-5 pb-72 pt-28 sm:pb-80">
					<div className="grid items-center gap-12 md:grid-cols-[1fr_auto_1fr]">
						<div className="max-w-xs">
							<div className="flex items-center gap-2.5"><BrandLogo className="size-8" /><span className="text-base font-medium">Always<span className="text-[#0b7a5c]">Bro</span></span></div>
							<p className="mt-3 text-sm text-[#5b5447]">Your AI team for building, promoting and growing your business.</p>
						</div>
						<div className="order-first text-center md:order-none">
							<p lang="hi" className="text-sm tracking-[0.2em] text-[#8a5a12]">नमस्ते</p>
							<p className="mt-2 text-4xl font-medium leading-[1.05] tracking-[-0.04em] sm:text-5xl">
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
						<div className="flex gap-16 text-sm md:justify-self-end">
							<div className="flex flex-col gap-2.5 text-[#4a443a]">
								<span className="font-label text-xs text-[#8a5a12]">PRODUCT</span>
								<a href="#team" className="hover:text-black">Your team</a>
								<a href="#templates" className="hover:text-black">Templates</a>
								<a href="#plans" className="hover:text-black">Pricing</a>
							</div>
							<div className="flex flex-col gap-2.5 text-[#4a443a]">
								<span className="font-label text-xs text-[#8a5a12]">HELP</span>
								<a href="#faq" className="hover:text-black">FAQ</a>
								<button type="button" onClick={signIn} className="text-left hover:text-black">Sign in</button>
							</div>
						</div>
					</div>
				</div>
				<IndianSkyline className="pointer-events-none absolute inset-x-0 bottom-0 h-[20rem] w-full" />
				<p className="font-label absolute inset-x-0 bottom-1.5 z-10 text-center text-[10px] text-[#f6d9a8]/80">© 2026 AlwaysBro · made with chai in India</p>
			</footer>
		</div>
	);
}
