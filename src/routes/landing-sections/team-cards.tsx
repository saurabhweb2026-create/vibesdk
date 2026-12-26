import { useCallback, useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useMotionTemplate, useMotionValue, useReducedMotion, useSpring, useTransform } from 'framer-motion';
import { ChevronLeft, ChevronRight, Play, Volume2, VolumeX, X } from 'lucide-react';
import { LoopCharacter } from '@/components/brand/loop-character';
import { INTRO_VERSION, TEAM_INTROS, type IntroSpeaker } from 'shared/team-intros';

interface Teammate {
	id: string;
	name: string;
	job: string;
	/** Ink for dark looks, then for light looks. */
	dark: string;
	light: string;
does: string[];
}

const TEAM: Array<Teammate & { id: IntroSpeaker }> = [
	{
		id: 'jack',
		name: 'Jack',
		job: 'Your website',
		dark: '#7aa2ff',
		light: '#1d4ed8',
		does: ['Builds it from one line or your old site', 'Menu, prices, photos and order button', 'Changes anything you ask, any time'],
	},
	{
		id: 'john',
		name: 'John',
		job: 'Posts and ads',
		dark: '#f472b6',
		light: '#be185d',
		does: ['Makes pictures, reels and videos', 'Posts on Instagram, Facebook, LinkedIn and YouTube', 'Runs ads on Facebook, Instagram, Google and YouTube'],
	},
	{
		id: 'maria',
		name: 'Maria',
		job: 'Website chat',
		dark: '#2dd4bf',
		light: '#0f766e',
		does: ['Answers visitors day and night', 'Knows your prices and timings', 'Takes bookings and sends a UPI link'],
	},
	{
		id: 'anni',
		name: 'Anni',
		job: 'WhatsApp',
		dark: '#4ade80',
		light: '#15803d',
		does: ['Replies to customers on WhatsApp', 'Shares your menu and confirms orders', 'Follows up so no one is missed'],
	},
	{
		id: 'leo',
		name: 'Leo',
		job: 'New customers',
		dark: '#fbbf24',
		light: '#b45309',
		does: ['Finds people and places near you who need you', 'A weekly plan of who to contact', 'First message written for you'],
	},
	{
		id: 'rita',
		name: 'Rita',
		job: 'Reviews',
		dark: '#c4b5fd',
		light: '#6d28d9',
		does: ['Writes replies to your Google reviews', 'Watches what nearby competitors offer', 'Tells you what to improve'],
	},
	{
		id: 'zoya',
		name: 'Zoya',
		job: 'Logo and designs',
		dark: '#fdba74',
		light: '#c2410c',
		does: ['Your logo and brand colours', 'Flyers, menus and visiting cards', 'Ready to print or post'],
	},
	{
		id: 'arjun',
		name: 'Arjun',
		job: 'Bills and money',
		dark: '#7dd3fc',
		light: '#0369a1',
		does: ['Makes GST bills in seconds', 'Shows who still owes you', 'Sends polite payment reminders'],
	},
	{
		id: 'bob',
		name: 'Bob',
		job: 'Voice assistant',
		dark: '#e2e8f0',
		light: '#334155',
		does: ['Talk instead of typing', '"Make a bill for Suresh, 3,000"', 'Gets the right teammate to do it'],
	},
];

/** The teammate's standing picture in the look's outfit. Bob always wears his own clothes. */
function wave(id: string, outfit: string): string {
	return `/troop/${id}${outfit && id !== 'bob' ? `-${outfit}` : ''}-wave.webp`;
}

function inkStyle(t: Teammate): CSSProperties {
	return { '--ink-d': t.dark, '--ink-l': t.light } as CSSProperties;
}

/** A still card that tilts in 3D under the pointer, with the teammate standing out of its frame. */
function TeamCard({ t, index, outfit, onOpen }: { t: Teammate; index: number; outfit: string; onOpen: () => void }) {
	const reduce = useReducedMotion();
	const px = useMotionValue(0.5);
	const py = useMotionValue(0.5);
	const rx = useSpring(useTransform(py, [0, 1], [10, -10]), { stiffness: 180, damping: 18 });
	const ry = useSpring(useTransform(px, [0, 1], [-12, 12]), { stiffness: 180, damping: 18 });
	const shineX = useTransform(px, [0, 1], ['0%', '100%']);
	const shineY = useTransform(py, [0, 1], ['0%', '100%']);
	const shine = useMotionTemplate`radial-gradient(circle at ${shineX} ${shineY}, rgba(255,255,255,0.28), transparent 45%)`;

	const move = (e: PointerEvent<HTMLButtonElement>) => {
		if (reduce || e.pointerType !== 'mouse') return;
		const r = e.currentTarget.getBoundingClientRect();
		px.set((e.clientX - r.left) / r.width);
		py.set((e.clientY - r.top) / r.height);
	};
	const leave = () => {
		px.set(0.5);
		py.set(0.5);
	};

	return (
		<motion.div
			initial={reduce ? false : { opacity: 0, y: 30 }}
			whileInView={{ opacity: 1, y: 0 }}
			viewport={{ once: true, amount: 0.25 }}
			transition={{ duration: 0.5, delay: (index % 3) * 0.08 }}
			className="pt-8"
			style={{ perspective: '1100px' }}
		>
			<motion.button
				type="button"
				onClick={onOpen}
				onPointerMove={move}
				onPointerLeave={leave}
				aria-label={`Meet ${t.name}, ${t.job}`}
				className="lp-ink group relative block h-[20rem] w-full rounded-[1.75rem] text-left outline-none focus-visible:ring-2 focus-visible:ring-[var(--ink)] sm:h-[22rem]"
				style={{ ...inkStyle(t), rotateX: rx, rotateY: ry, transformStyle: 'preserve-3d' }}
				whileTap={{ scale: 0.97 }}
			>
				{/* Card body */}
				<span
					className="lp-card-shadow absolute inset-0 overflow-hidden rounded-[1.75rem] border border-white/10"
					style={{ background: 'radial-gradient(120% 80% at 50% 100%, color-mix(in oklab, var(--ink) 34%, var(--lp-card)), var(--lp-card) 70%)' }}
				>
					<span aria-hidden className="absolute -right-4 top-3 select-none text-[6.5rem] font-semibold leading-none tracking-[-0.06em] opacity-[0.07]" style={{ color: 'var(--ink)' }}>
						{t.name}
					</span>
					<span aria-hidden className="absolute inset-x-0 bottom-0 h-1/2 opacity-30" style={{ backgroundImage: 'linear-gradient(color-mix(in oklab, var(--ink) 30%, transparent) 1px, transparent 1px), linear-gradient(90deg, color-mix(in oklab, var(--ink) 30%, transparent) 1px, transparent 1px)', backgroundSize: '22px 22px', maskImage: 'linear-gradient(to top, black, transparent)', transform: 'perspective(300px) rotateX(55deg)', transformOrigin: 'bottom' }} />
					<motion.span aria-hidden className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300 group-hover:opacity-100" style={{ background: shine }} />
				</span>

				{/* Glowing pedestal */}
				<span aria-hidden className="absolute bottom-[5.2rem] left-1/2 h-6 w-40 rounded-[50%] blur-md" style={{ background: 'var(--ink)', opacity: 0.45, transform: 'translateX(-50%) translateZ(20px)' }} />

				{/* The teammate stands out of the frame */}
				<img
					key={outfit}
					src={wave(t.id, outfit)}
					alt=""
					draggable={false}
					className="pointer-events-none absolute bottom-[5.5rem] left-1/2 h-[16.5rem] w-auto max-w-none transition-transform duration-500 group-hover:scale-[1.04] sm:h-[18.5rem]"
					style={{ transform: 'translateX(-50%) translateZ(60px)', transformOrigin: '50% 100%', filter: 'drop-shadow(0 18px 18px rgba(0,0,0,0.35))' }}
				/>

				{/* Name plate */}
				<span className="absolute inset-x-3 bottom-3 flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[var(--lp-surface)]/85 px-4 py-3 backdrop-blur-md" style={{ transform: 'translateZ(40px)' }}>
					<span className="min-w-0">
						<span className="block text-lg font-medium leading-tight text-white">{t.name}</span>
						<span className="font-label block truncate text-[11px]" style={{ color: 'var(--ink)' }}>
							{t.job}
						</span>
					</span>
					<span className="flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-transform group-hover:scale-105" style={{ background: 'var(--ink)', color: 'var(--lp-surface)' }}>
						<Play className="size-3 fill-current" /> Meet
					</span>
				</span>
			</motion.button>
		</motion.div>
	);
}

const FEMALE_VOICE = /female|woman|zira|samantha|veena|heera|swara|kalpana|lekha|aditi|raveena|priya|neerja|karen|moira|tessa|fiona|victoria|susan|serena|google हिन्दी/i;
const MALE_VOICE = /\bmale|\bman\b|ravi|hemant|prabhat|madhur|rishi|daniel|alex|fred|david|mark|george|thomas|aaron|rahul/i;

/** The device's own voice, matched to the teammate's gender, for when the studio voice is not available. */
function speakWithDevice(intro: (typeof TEAM_INTROS)[IntroSpeaker]): () => void {
	try {
		const synth = window.speechSynthesis;
		if (!synth) return () => undefined;
		synth.cancel();
		const voices = synth.getVoices();
		const hindi = voices.filter((v) => v.lang.replace('_', '-').startsWith('hi'));
		const indianEnglish = voices.filter((v) => v.lang.replace('_', '-') === 'en-IN');
		const english = voices.filter((v) => v.lang.startsWith('en'));
		const matches = (v: SpeechSynthesisVoice) => (intro.gender === 'f' ? FEMALE_VOICE.test(v.name) : MALE_VOICE.test(v.name) || !FEMALE_VOICE.test(v.name));
		const pickFrom = (pool: SpeechSynthesisVoice[]) => pool.find(matches);
		const hindiVoice = pickFrom(hindi);
		const voice = hindiVoice ?? pickFrom(indianEnglish) ?? pickFrom(english) ?? null;
		// Hindi voices read the Devanagari line; English voices read the Roman one.
		const u = new SpeechSynthesisUtterance(hindiVoice ? intro.speech : intro.text);
		if (voice) {
			u.voice = voice;
			u.lang = voice.lang;
		}
		u.rate = 1;
		// Where no voice of the right gender exists, pitch moves the default voice towards it.
		const exact = voice && (intro.gender === 'f' ? FEMALE_VOICE.test(voice.name) : MALE_VOICE.test(voice.name));
		u.pitch = exact ? 1 : intro.gender === 'f' ? 1.3 : 0.7;
		synth.speak(u);
		return () => synth.cancel();
	} catch {
		return () => undefined;
	}
}

/**
 * Plays the teammate's studio voice (a real male or female Indian voice speaking Hinglish).
 * Falls back to the device voice if the clip cannot load. Reports the clip length so the words can keep pace.
 */
function speakIntro(id: IntroSpeaker, onDuration: (seconds: number) => void): () => void {
	const audio = new Audio(`/api/voice/intro/${id}?v=${INTRO_VERSION}`);
	let stopDevice: (() => void) | null = null;
	let stopped = false;
	const fallback = () => {
		if (stopped || stopDevice) return;
		stopDevice = speakWithDevice(TEAM_INTROS[id]);
	};
	audio.addEventListener('loadedmetadata', () => {
		if (Number.isFinite(audio.duration)) onDuration(audio.duration);
	});
	audio.addEventListener('error', fallback);
	audio.play().catch(fallback);
	return () => {
		stopped = true;
		audio.pause();
		audio.src = '';
		stopDevice?.();
	};
}

/** The teammate rises onto a stage and introduces themself, word by word and out loud. */
function MeetTeammate({ index, outfit, onClose, onMove }: { index: number; outfit: string; onClose: () => void; onMove: (step: number) => void }) {
	const t = TEAM[index];
	const reduce = useReducedMotion();
	const [muted, setMuted] = useState(false);
	const [shown, setShown] = useState(0);
	const [pace, setPace] = useState(85);
	const intro = TEAM_INTROS[t.id];
	const words = intro.text.split(' ');

	useEffect(() => {
		setShown(reduce ? words.length : 0);
		setPace(85);
	}, [index, reduce, words.length]);

	useEffect(() => {
		if (reduce) return;
		const timer = window.setInterval(() => setShown((n) => (n >= words.length ? n : n + 1)), pace);
		return () => window.clearInterval(timer);
	}, [index, pace, reduce, words.length]);

	useEffect(() => {
		if (muted) return;
		return speakIntro(t.id, (seconds) => setPace(Math.max(60, Math.min(220, (seconds * 1000) / words.length))));
	}, [index, muted, t.id, words.length]);

	useEffect(() => {
		const key = (e: KeyboardEvent) => {
			if (e.key === 'Escape') onClose();
			if (e.key === 'ArrowRight') onMove(1);
			if (e.key === 'ArrowLeft') onMove(-1);
		};
		window.addEventListener('keydown', key);
		const scroller = document.querySelector<HTMLElement>('.lp') ?? document.body;
		const overflow = scroller.style.overflowY;
		scroller.style.overflowY = 'hidden';
		return () => {
			window.removeEventListener('keydown', key);
			scroller.style.overflowY = overflow;
		};
	}, [onClose, onMove]);

	const done = shown >= words.length;

	return (
		<motion.div className="fixed inset-0 z-[60] flex items-end justify-center p-3 sm:items-center sm:p-6" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
			<button type="button" aria-label="Close" onClick={onClose} className="absolute inset-0 bg-black/55 backdrop-blur-sm" />
			<motion.div
				role="dialog"
				aria-modal="true"
				aria-label={`${t.name}, ${t.job}`}
				className="lp-ink relative w-full max-w-4xl overflow-hidden rounded-[2rem] border border-white/10 bg-[var(--lp-surface)] shadow-2xl"
				style={inkStyle(t)}
				initial={reduce ? false : { y: 60, scale: 0.94, rotateX: 12 }}
				animate={{ y: 0, scale: 1, rotateX: 0 }}
				exit={{ y: 40, scale: 0.96, opacity: 0 }}
				transition={{ type: 'spring', stiffness: 220, damping: 24 }}
			>
				<div aria-hidden className="pointer-events-none absolute inset-0" style={{ background: 'radial-gradient(70% 90% at 22% 100%, color-mix(in oklab, var(--ink) 38%, transparent), transparent 70%)' }} />
				<button type="button" onClick={onClose} aria-label="Close" className="absolute right-4 top-4 z-10 flex size-9 items-center justify-center rounded-full border border-white/15 bg-[var(--lp-card)] text-white/80 transition-colors hover:text-white">
					<X className="size-4" />
				</button>

				<div className="relative grid items-end gap-2 sm:grid-cols-[0.9fr_1.1fr]">
					{/* Stage */}
					<div className="relative flex h-[15rem] items-end justify-center sm:h-[28rem]">
						<span aria-hidden className="absolute bottom-6 h-10 w-56 rounded-[50%] blur-lg" style={{ background: 'var(--ink)', opacity: 0.55 }} />
						<span aria-hidden className="absolute bottom-7 h-4 w-48 rounded-[50%] border-2" style={{ borderColor: 'var(--ink)' }} />
						<AnimatePresence mode="wait">
							<motion.div
								key={t.id}
								className="relative"
								initial={reduce ? false : { y: 200, opacity: 0, scale: 0.85 }}
								animate={{ y: 0, opacity: 1, scale: 1 }}
								exit={{ y: 120, opacity: 0 }}
								transition={{ type: 'spring', stiffness: 160, damping: 18 }}
							>
								<motion.div animate={reduce ? undefined : { y: [0, -6, 0] }} transition={{ duration: 2.6, repeat: Infinity, ease: 'easeInOut' }} style={{ filter: 'drop-shadow(0 0 28px color-mix(in oklab, var(--ink) 60%, transparent))' }}>
									<LoopCharacter person={outfit ? `${t.id}-${outfit}` : t.id} still={wave(t.id, outfit)} className="mb-8 h-[13rem] w-auto sm:h-[25rem]" />
								</motion.div>
							</motion.div>
						</AnimatePresence>
					</div>

					{/* What they say */}
					<div className="relative px-5 pb-6 sm:py-10 sm:pr-10">
						<div className="font-label text-[11px]" style={{ color: 'var(--ink)' }}>
							{index + 1} of {TEAM.length} · {t.job}
						</div>
						<h3 className="mt-1 text-3xl font-medium tracking-[-0.02em] text-white sm:text-4xl">{t.name}</h3>
						<div className="relative mt-4 rounded-3xl rounded-tl-md border border-white/10 bg-[var(--lp-card)] p-4 text-[15px] leading-relaxed text-white/85 sm:text-base">
							<span aria-hidden className="absolute -left-2 top-0 size-4 rotate-45 border-b border-l border-white/10 bg-[var(--lp-card)]" />
							<span className="sr-only">{intro.text}</span>
							<span aria-hidden>
								{words.slice(0, shown).join(' ')}
								{!done && <span className="ml-0.5 inline-block h-4 w-[2px] translate-y-0.5 animate-pulse" style={{ background: 'var(--ink)' }} />}
							</span>
						</div>
						<ul className="mt-4 flex flex-wrap gap-2">
							{t.does.map((d, i) => (
								<motion.li
									key={`${t.id}-${d}`}
									initial={reduce ? false : { opacity: 0, y: 8 }}
									animate={done ? { opacity: 1, y: 0 } : { opacity: 0, y: 8 }}
									transition={{ delay: i * 0.12 }}
									className="rounded-full border px-3 py-1 text-xs text-white/80"
									style={{ borderColor: 'color-mix(in oklab, var(--ink) 45%, transparent)', background: 'color-mix(in oklab, var(--ink) 12%, transparent)' }}
								>
									{d}
								</motion.li>
							))}
						</ul>
						<div className="mt-6 flex items-center justify-between gap-3">
							<button type="button" onClick={() => setMuted((m) => !m)} className="flex items-center gap-2 rounded-full border border-white/15 px-3.5 py-2 text-xs text-white/75 transition-colors hover:text-white">
								{muted ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />}
								{muted ? 'Sound off' : 'Sound on'}
							</button>
							<div className="flex items-center gap-2">
								<button type="button" onClick={() => onMove(-1)} aria-label="Previous teammate" className="flex size-10 items-center justify-center rounded-full border border-white/15 text-white/80 transition-colors hover:text-white">
									<ChevronLeft className="size-5" />
								</button>
								<button type="button" onClick={() => onMove(1)} className="flex items-center gap-1.5 rounded-full px-4 py-2.5 text-sm font-medium" style={{ background: 'var(--ink)', color: 'var(--lp-surface)' }}>
									Meet {TEAM[(index + 1) % TEAM.length].name} <ChevronRight className="size-4" />
								</button>
							</div>
						</div>
					</div>
				</div>
			</motion.div>
		</motion.div>
	);
}

/** All nine teammates as 3D cards; tapping one brings them on stage to introduce themself. */
export function TeamGrid({ outfit = '' }: { outfit?: string }) {
	const root = useRef<HTMLDivElement>(null);
	const [open, setOpen] = useState<number | null>(null);
	const [host, setHost] = useState<HTMLElement | null>(null);

	useEffect(() => setHost((root.current?.closest('.lp') as HTMLElement | null) ?? document.body), []);
	const close = useCallback(() => setOpen(null), []);
	const move = useCallback((step: number) => setOpen((i) => (i === null ? i : (i + step + TEAM.length) % TEAM.length)), []);

	return (
		<div ref={root} className="mx-auto max-w-6xl px-5">
			<div className="grid grid-cols-1 gap-x-5 gap-y-4 min-[480px]:grid-cols-2 lg:grid-cols-3">
				{TEAM.map((t, i) => (
					<TeamCard key={t.id} t={t} index={i} outfit={outfit} onOpen={() => setOpen(i)} />
				))}
			</div>
			<p className="font-label mt-6 text-center text-[11px] text-white/50">Tap a card to hear each teammate</p>
			{host && createPortal(<AnimatePresence>{open !== null && <MeetTeammate key="meet" index={open} outfit={outfit} onClose={close} onMove={move} />}</AnimatePresence>, host)}
		</div>
	);
}
