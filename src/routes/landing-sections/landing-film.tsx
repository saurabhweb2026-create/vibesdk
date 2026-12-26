import { useEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from 'react';
import { motion, useMotionValue, useMotionValueEvent, useScroll, useTransform, type MotionValue } from 'framer-motion';
import { Check, Globe, Heart, Lock, MapPin, MessageCircle, Moon, PenLine, Star, Sun, Users } from 'lucide-react';
import { ShareRow } from './share-row';

/*
 * Scroll-scrubbed film: the section pins a full-screen stage and the scroll position is the play head.
 * Scrolling down builds Priya's business; scrolling up takes it apart again.
 */

type Face = 'jack' | 'john' | 'maria' | 'anni' | 'leo' | 'rita' | 'zoya' | 'arjun' | 'bob';
/** Who leads a chapter on the day track: a teammate, or Priya, the domain or the whole team. */
type Lead = Face | 'priya' | 'domain' | 'team';

interface Chapter {
	time: string;
	title: string;
	accent: string;
	text: string;
	color: string;
	/** The same colour, deep enough to read on the light theme. */
	ink: string;
	lead: Lead;
	/** The sky at that hour, washed over the stage. */
	sky: string;
	/** Short clock label for the day track. */
	clock: string;
}

const CHAPTERS: Chapter[] = [
	{ time: '7:00 am', title: 'One line.', accent: 'That is the brief.', text: 'Priya bakes in Pune. She has no time for websites, so she types one line about her bakery.', color: '#8bf0c4', ink: '#047857', lead: 'priya', sky: '#fb923c', clock: '7 am' },
	{ time: '7:05 am · Jack', title: 'Jack builds', accent: 'the website.', text: 'Menu, prices, photos and an order button, in her words, live in minutes.', color: '#3b82f6', ink: '#1d4ed8', lead: 'jack', sky: '#fbbf24', clock: '7:05' },
	{ time: '7:10 am · Domain', title: 'A real', accent: 'address.', text: 'priyasbakes.com, registered in her name and connected by itself. First year free.', color: '#8bf0c4', ink: '#047857', lead: 'domain', sky: '#facc15', clock: '7:10' },
	{ time: '9:00 am · John', title: 'John tells', accent: 'the city.', text: 'A reel of the morning bake goes out on Instagram, Facebook and YouTube, with an ad for people nearby.', color: '#ec4899', ink: '#be185d', lead: 'john', sky: '#38bdf8', clock: '9 am' },
	{ time: '11:30 am · Maria and Anni', title: 'Customers', accent: 'start talking.', text: 'Maria answers on the website, Anni on WhatsApp. Prices from her profile, payment by UPI.', color: '#14b8a6', ink: '#0f766e', lead: 'maria', sky: '#22d3ee', clock: '11:30' },
	{ time: '3:00 pm · Leo', title: 'Leo finds', accent: 'the next ones.', text: 'Offices nearby order cakes on Fridays. Leo lists them and writes the first message.', color: '#f59e0b', ink: '#b45309', lead: 'leo', sky: '#f59e0b', clock: '3 pm' },
	{ time: '6:00 pm · Rita', title: 'Rita guards', accent: 'her name.', text: 'A new review arrives. Rita writes a warm reply and notes what other bakeries offer.', color: '#a78bfa', ink: '#6d28d9', lead: 'rita', sky: '#a855f7', clock: '6 pm' },
	{ time: 'Next morning', title: 'Her team worked', accent: 'while she baked.', text: 'One email: orders, leads and money in. Nine teammates, one day, zero hiring.', color: '#8bf0c4', ink: '#047857', lead: 'team', sky: '#fb7185', clock: 'Next day' },
];
const N = CHAPTERS.length;

const unsplash = (id: string, w: number) => `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=${w}&q=70`;
const BAKERY_PHOTOS = { hero: unsplash('1579005007697-75b2fe2c88e7', 640) };
const BAKERY_ITEMS = [
	{ name: 'Chocolate cake', price: '₹850', photo: unsplash('1605807646983-377bc5a76493', 240) },
	{ name: 'Croissants', price: '₹60', photo: unsplash('1692742249337-3bf05e2b1ed7', 240) },
	{ name: 'Cookies', price: '₹220', photo: unsplash('1589431683447-2c0abd8d99e2', 240) },
];
/** A teammate colour made readable on the page: darkened in the light theme, as is in the dark one. */
/** Start of chapter i on the 0..1 play head. */
const at = (i: number, within = 0) => (i + within) / N;

const GLOW: Record<Face, string> = { jack: '#3b82f6', john: '#ec4899', maria: '#14b8a6', anni: '#22c55e', leo: '#f59e0b', rita: '#a78bfa', zoya: '#fb923c', arjun: '#38bdf8', bob: '#cbd5e1' };
const PROMPT = 'A website for my home bakery in Pune. Cakes, cookies, orders on WhatsApp.';
const STAGE_W = 640;
const STAGE_H = 560;

/** Fades and lifts an element in over [a, b] and out over [c, d]; omit c/d to keep it. */
function useShow(p: MotionValue<number>, a: number, b: number, c?: number, d?: number) {
	const keys = c === undefined || d === undefined ? [a, b] : [a, b, c, d];
	const opacity = useTransform(p, keys, c === undefined ? [0, 1] : [0, 1, 1, 0]);
	const y = useTransform(p, keys, c === undefined ? [24, 0] : [24, 0, 0, -16]);
	return { opacity, y };
}

function Count({ p, from, to, value, prefix = '' }: { p: MotionValue<number>; from: number; to: number; value: number; prefix?: string }) {
	const n = useTransform(p, [from, to], [0, value]);
	const text = useTransform(n, (v) => `${prefix}${Math.round(v).toLocaleString('en-IN')}`);
	return <motion.span>{text}</motion.span>;
}

function Panel({ children, className, style, color }: { children: ReactNode; className: string; style: { opacity: MotionValue<number>; y?: MotionValue<number>; x?: MotionValue<string> }; color: string }) {
	return (
		<motion.div
			style={{ ...style, borderColor: `${color}66`, boxShadow: `0 0 34px ${color}26` }}
			className={`absolute rounded-2xl border bg-[#0d0f16]/95 p-3 backdrop-blur ${className}`}
		>
			{children}
		</motion.div>
	);
}

function Character({ p, face, keys, className }: { p: MotionValue<number>; face: Face; keys: [number, number, number, number]; className: string }) {
	const opacity = useTransform(p, keys, [0, 1, 1, 0]);
	const y = useTransform(p, keys, [80, 0, 0, 40]);
	return (
		<motion.img
			src={`/troop/md/${face}-wave.webp`}
			alt={face}
			draggable={false}
			style={{ opacity, y, filter: `drop-shadow(0 0 20px ${GLOW[face]}99)` }}
			className={`absolute bottom-0 w-auto ${className}`}
		/>
	);
}

/** The fixed-size scene; the wrapper scales it to fit any screen. */
function Scene({ p }: { p: MotionValue<number> }) {
	// 0 · the prompt, typed by the scroll, then pulled into the browser
	const typed = useTransform(p, [0.01, at(0, 0.7)], [0, PROMPT.length]);
	const promptText = useTransform(typed, (v) => PROMPT.slice(0, Math.round(v)));
	const promptOpacity = useTransform(p, [0, 0.01, at(1, 0.05), at(1, 0.25)], [0, 1, 1, 0]);
	const promptScale = useTransform(p, [at(1, 0.05), at(1, 0.3)], [1, 0.4]);
	const promptY = useTransform(p, [at(1, 0.05), at(1, 0.3)], [0, -170]);

	// 1 · the website assembles
	const site = useShow(p, at(1, 0.1), at(1, 0.35));
	const heroBar = useTransform(p, [at(1, 0.3), at(1, 0.55)], [0, 1]);
	const subBar = useTransform(p, [at(1, 0.4), at(1, 0.65)], [0, 1]);
	const tile0 = useShow(p, at(1, 0.5), at(1, 0.65));
	const tile1 = useShow(p, at(1, 0.6), at(1, 0.75));
	const tile2 = useShow(p, at(1, 0.7), at(1, 0.85));
	const orderBtn = useShow(p, at(1, 0.8), at(1, 0.95));
	const camera = useTransform(p, [at(1), at(2, 0.5), at(7), 1], [1.18, 1, 1, 0.94]);

	// 2 · the domain lands in the address bar
	const preview = useTransform(p, [at(2, 0.2), at(2, 0.4)], [1, 0]);
	const domain = useTransform(p, [at(2, 0.3), at(2, 0.5)], [0, 1]);
	const domainCard = useShow(p, at(2, 0.35), at(2, 0.6), at(3, 0.05), at(3, 0.2));

	// 3 · John's reel slides in and the likes climb
	const reelOpacity = useTransform(p, [at(3, 0.1), at(3, 0.35)], [0, 1]);
	const reelX = useTransform(p, [at(3, 0.1), at(3, 0.45)], ['140%', '0%']);

	// 4 · Maria and Anni
	const maria = useShow(p, at(4, 0.05), at(4, 0.25), at(5, 0.0), at(5, 0.12));
	const mariaReply = useShow(p, at(4, 0.25), at(4, 0.4));
	const anni = useShow(p, at(4, 0.4), at(4, 0.6), at(5, 0.0), at(5, 0.12));
	const paid = useShow(p, at(4, 0.65), at(4, 0.8));

	// 5 · Leo drops pins
	const leo = useShow(p, at(5, 0.1), at(5, 0.3), at(6, 0.0), at(6, 0.12));
	const pins = [0.3, 0.42, 0.54, 0.66, 0.78].map((w) => at(5, w));

	// 6 · Rita and the review
	const rita = useShow(p, at(6, 0.1), at(6, 0.3), at(7, 0.0), at(7, 0.12));
	const ritaReply = useShow(p, at(6, 0.6), at(6, 0.8));

	// 7 · the morning report
	const report = useShow(p, at(7, 0.1), at(7, 0.3));

	return (
		<div className="lp-dark relative overflow-hidden rounded-[1.75rem] shadow-2xl border border-white/10 bg-[radial-gradient(ellipse_at_50%_0%,#141826,#07080c_70%)]" style={{ width: STAGE_W, height: STAGE_H }}>
			<div className="pointer-events-none absolute inset-0 opacity-[0.06]" style={{ backgroundImage: 'linear-gradient(rgba(255,255,255,1) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,1) 1px, transparent 1px)', backgroundSize: '32px 32px' }} />

			<motion.div style={{ scale: camera }} className="absolute inset-0 origin-[40%_35%]">
				{/* prompt */}
				<motion.div style={{ opacity: promptOpacity, scale: promptScale, y: promptY }} className="absolute left-[12%] top-[34%] w-[76%] rounded-2xl border border-[#8bf0c4]/50 bg-[#0d0f16] p-4 shadow-[0_0_40px_rgba(139,240,196,0.18)]">
					<div className="font-label text-[10px] text-white/45">Priya types</div>
					<p className="mt-2 min-h-[3.2rem] text-lg leading-snug text-white">
						<motion.span>{promptText}</motion.span>
						<span className="ml-0.5 inline-block h-[1em] w-px animate-pulse bg-[#8bf0c4] align-[-2px]" />
					</p>
					<div className="mt-3 flex justify-end"><span className="rounded-full bg-white px-4 py-1.5 text-xs font-medium text-black">Build it</span></div>
				</motion.div>

				{/* website */}
				<motion.div style={site} className="absolute left-[5%] top-[6%] w-[62%] overflow-hidden rounded-xl border border-white/10 bg-[#fbf7f1] text-[#2a1d12] shadow-2xl">
					<div className="flex items-center gap-1.5 border-b border-black/10 bg-[#efe8dd] px-2.5 py-1.5">
						{['#f87171', '#fbbf24', '#34d399'].map((c) => <span key={c} className="size-2 rounded-full" style={{ background: c }} />)}
						<div className="relative ml-2 h-[18px] flex-1 rounded-md bg-white text-[10px]">
							<motion.span style={{ opacity: preview }} className="absolute inset-0 flex items-center px-2 text-black/55">preview.alwaysbro.com/priya-bakes</motion.span>
							<motion.span style={{ opacity: domain }} className="absolute inset-0 flex items-center gap-1 px-2 font-medium text-black"><Lock className="size-2.5 text-emerald-600" />priyasbakes.com</motion.span>
						</div>
					</div>
					<div className="flex items-center justify-between px-3 py-1.5 text-[9px]">
						<span className="font-serif text-[12px] font-semibold italic text-[#7c2d12]">Priya's Bakes</span>
						<span className="flex gap-2.5 text-[#2a1d12]/60"><span>Menu</span><span>About</span><span>Order</span></span>
					</div>
					<motion.div style={{ opacity: heroBar }} className="relative mx-2 h-[92px] overflow-hidden rounded-lg">
						<img src={BAKERY_PHOTOS.hero} alt="" className="absolute inset-0 size-full object-cover" draggable={false} />
						<div className="absolute inset-0 bg-gradient-to-r from-black/70 via-black/35 to-transparent" />
						<motion.div style={{ opacity: subBar }} className="relative p-2.5 text-white">
							<div className="font-serif text-[15px] font-semibold leading-tight">Baked fresh<br />every morning</div>
							<div className="mt-0.5 text-[8px] text-white/80">Eggless cakes and cookies · Kothrud, Pune</div>
						</motion.div>
					</motion.div>
					<div className="grid grid-cols-3 gap-1.5 px-2 pt-2">
						{BAKERY_ITEMS.map((item, i) => (
							<motion.div key={item.name} style={[tile0, tile1, tile2][i]} className="overflow-hidden rounded-md bg-white shadow-sm ring-1 ring-black/5">
								<img src={item.photo} alt={item.name} className="aspect-[4/3] w-full object-cover" draggable={false} />
								<div className="flex items-center justify-between px-1.5 py-1 text-[8.5px]">
									<span className="font-medium">{item.name}</span>
									<span className="text-[#7c2d12]">{item.price}</span>
								</div>
							</motion.div>
						))}
					</div>
					<div className="px-2 pb-2.5">
						<motion.div style={orderBtn} className="mt-2 inline-block rounded-full bg-[#7c2d12] px-3 py-1 text-[10px] text-white">Order on WhatsApp</motion.div>
					</div>
				</motion.div>

				<Panel style={domainCard} className="left-[36%] top-[52%] w-52" color="#8bf0c4">
					<div className="flex items-center gap-1.5 text-xs text-[#8bf0c4]"><Check className="size-3.5" strokeWidth={3} /> Domain registered</div>
					<div className="mt-1 text-sm font-medium text-white">priyasbakes.com</div>
					<div className="text-[11px] text-white/50">In Priya's name · first year free</div>
				</Panel>

				{/* John's reel */}
				<Panel style={{ opacity: reelOpacity, x: reelX }} className="right-[4%] top-[5%] w-36" color="#ec4899">
					<div className="relative aspect-[4/5] overflow-hidden rounded-lg">
						<img src={BAKERY_ITEMS[1].photo.replace('w=240', 'w=320')} alt="" className="absolute inset-0 size-full object-cover" draggable={false} />
						<div className="absolute inset-0 bg-gradient-to-b from-black/40 via-transparent to-black/70" />
						<div className="font-label relative p-2 text-[8px] text-white/85">Reel · Instagram</div>
						<div className="absolute inset-x-2 bottom-2 text-xs font-medium leading-tight text-white">4 am. The ovens are on.</div>
					</div>
					<div className="mt-2 flex items-center gap-3 text-[11px] text-white/75">
						<span className="flex items-center gap-1"><Heart className="size-3 fill-[#ec4899] text-[#ec4899]" /><Count p={p} from={at(3, 0.3)} to={at(5)} value={1260} /></span>
						<span className="flex items-center gap-1"><MessageCircle className="size-3" /><Count p={p} from={at(3, 0.3)} to={at(5)} value={96} /></span>
					</div>
				</Panel>

				{/* Maria and Anni */}
				<Panel style={maria} className="left-[30%] top-[41%] w-48" color="#14b8a6">
					<div className="font-label text-[9px] text-[#5eead4]">Website chat · Maria</div>
					<div className="mt-1.5 rounded-xl rounded-br-sm bg-white/10 px-2.5 py-1.5 text-[11px] text-white/85">Do you have eggless chocolate cake?</div>
					<motion.div style={mariaReply} className="mt-1.5 rounded-xl rounded-bl-sm bg-[#14b8a6]/25 px-2.5 py-1.5 text-[11px] text-white">Yes! 1 kg is ₹850. Book for Saturday?</motion.div>
				</Panel>
				<Panel style={anni} className="right-[3%] top-[62%] w-48" color="#22c55e">
					<div className="font-label text-[9px] text-[#86efac]">WhatsApp · Anni</div>
					<div className="mt-1.5 rounded-xl bg-[#22c55e]/20 px-2.5 py-1.5 text-[11px] text-white">Here is your UPI link. Saturday is confirmed.</div>
					<motion.div style={paid} className="mt-2 flex items-center gap-1.5 rounded-lg bg-white/10 px-2 py-1 text-[11px] text-[#86efac]"><Check className="size-3" strokeWidth={3} /> Paid ₹850 by UPI</motion.div>
				</Panel>

				{/* Leo */}
				<Panel style={leo} className="right-[4%] top-[50%] w-56" color="#f59e0b">
					<div className="font-label text-[9px] text-[#fbbf24]">Leo · customers nearby</div>
					<div className="relative mt-2 h-20 overflow-hidden rounded-lg bg-[#1a1407]">
						<div className="absolute inset-0 opacity-30" style={{ backgroundImage: 'linear-gradient(#f59e0b33 1px, transparent 1px), linear-gradient(90deg, #f59e0b33 1px, transparent 1px)', backgroundSize: '14px 14px' }} />
						{[[18, 30], [52, 20], [70, 58], [34, 64], [84, 26]].map(([x, y], i) => (
							<Pin key={i} p={p} at={pins[i]} x={x} y={y} />
						))}
					</div>
					<div className="mt-2 text-[11px] text-white/75"><Count p={p} from={pins[0]} to={pins[4]} value={5} /> offices order cakes on Fridays. Message ready.</div>
				</Panel>

				{/* Rita */}
				<Panel style={rita} className="right-[4%] top-[50%] w-56" color="#a78bfa">
					<div className="flex items-center justify-between">
						<span className="text-[11px] text-white/80">Ananya on Google</span>
						<span className="flex">{[0, 1, 2, 3, 4].map((i) => <RevealStar key={i} p={p} at={at(6, 0.25 + i * 0.06)} />)}</span>
					</div>
					<div className="mt-1 text-[11px] text-white/55">Best eggless cake in Kothrud!</div>
					<motion.div style={ritaReply} className="mt-2 rounded-lg bg-[#a78bfa]/20 px-2.5 py-1.5 text-[11px] text-white">Thank you Ananya! See you for the next birthday.</motion.div>
				</Panel>

				{/* report */}
				<Panel style={report} className="left-[18%] top-[38%] w-[64%]" color="#8bf0c4">
					<div className="font-label text-[10px] text-[#8bf0c4]">Good morning, Priya</div>
					<div className="mt-2 grid grid-cols-3 gap-2 text-center">
						{[
							{ label: 'Orders', value: 9 },
							{ label: 'New leads', value: 14 },
							{ label: 'Paid by UPI', value: 7650, prefix: '₹' },
						].map((s) => (
							<div key={s.label} className="rounded-lg bg-white/[0.05] px-1 py-2">
								<div className="text-lg font-medium text-white"><Count p={p} from={at(7, 0.2)} to={at(7, 0.7)} value={s.value} prefix={s.prefix} /></div>
								<div className="text-[10px] text-white/50">{s.label}</div>
							</div>
						))}
					</div>
				</Panel>
			</motion.div>

			{/* cast: each teammate walks on for their part of the day */}
			<Character p={p} face="jack" keys={[at(1, 0.05), at(1, 0.3), at(3, 0.0), at(3, 0.15)]} className="left-[4%] h-48" />
			<Character p={p} face="john" keys={[at(3, 0.05), at(3, 0.3), at(4, 0.0), at(4, 0.15)]} className="left-[4%] h-48" />
			<Character p={p} face="maria" keys={[at(4, 0.05), at(4, 0.3), at(5, 0.0), at(5, 0.15)]} className="left-[3%] h-44" />
			<Character p={p} face="anni" keys={[at(4, 0.3), at(4, 0.5), at(5, 0.0), at(5, 0.15)]} className="left-[15%] h-44" />
			<Character p={p} face="leo" keys={[at(5, 0.05), at(5, 0.3), at(6, 0.0), at(6, 0.15)]} className="left-[4%] h-48" />
			<Character p={p} face="rita" keys={[at(6, 0.05), at(6, 0.3), at(7, 0.0), at(7, 0.15)]} className="left-[4%] h-48" />
			<FinalLineUp p={p} />
		</div>
	);
}

function Pin({ p, at: start, x, y }: { p: MotionValue<number>; at: number; x: number; y: number }) {
	const scale = useTransform(p, [start, start + 0.012], [0, 1]);
	return (
		<motion.span style={{ scale, left: `${x}%`, top: `${y}%` }} className="absolute origin-bottom">
			<MapPin className="size-4 fill-[#f59e0b] text-[#1a1407]" />
		</motion.span>
	);
}

function RevealStar({ p, at: start }: { p: MotionValue<number>; at: number }) {
	const opacity = useTransform(p, [start, start + 0.008], [0.15, 1]);
	const scale = useTransform(p, [start, start + 0.008], [0.6, 1]);
	return (
		<motion.span style={{ opacity, scale }}>
			<Star className="size-3 fill-[#fbbf24] text-[#fbbf24]" />
		</motion.span>
	);
}

function FinalLineUp({ p }: { p: MotionValue<number> }) {
	const faces: Face[] = ['jack', 'john', 'maria', 'anni', 'leo', 'rita', 'zoya', 'arjun', 'bob'];
	return (
		<div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-center gap-1">
			{faces.map((f, i) => (
				<LineUpMember key={f} p={p} face={f} start={at(7, 0.2 + i * 0.05)} />
			))}
		</div>
	);
}

function LineUpMember({ p, face, start }: { p: MotionValue<number>; face: Face; start: number }) {
	const opacity = useTransform(p, [start, start + 0.02], [0, 1]);
	const y = useTransform(p, [start, start + 0.025], [70, 0]);
	return <motion.img src={`/troop/sm/${face}-wave.webp`} alt={face} draggable={false} style={{ opacity, y, filter: `drop-shadow(0 0 16px ${GLOW[face]}88)` }} className="h-28 w-auto" />;
}

/** Scales the fixed-size scene to whatever width it is given. */
function useFitScale(box: RefObject<HTMLDivElement | null>) {
	const [scale, setScale] = useState(1);
	useEffect(() => {
		const el = box.current;
		if (!el) return;
		const ro = new ResizeObserver(([entry]) => {
			const { width, height } = entry.contentRect;
			setScale(Math.max(0.3, Math.min(width / STAGE_W, height / STAGE_H, 1.2)));
		});
		ro.observe(el);
		return () => ro.disconnect();
	}, [box]);
	return scale;
}

/** A glossy bubble for a chapter's lead on the day track. */
function LeadBubble({ lead, color, size }: { lead: Lead; color: string; size: number }) {
	const gloss = 'radial-gradient(circle at 32% 26%, rgba(255,255,255,0.8) 0 7%, rgba(255,255,255,0.25) 14%, transparent 38%)';
	const shade = `inset -3px -5px 9px rgba(0,0,0,0.4), inset 2px 3px 6px rgba(255,255,255,0.3), 0 6px 14px -4px ${color}aa`;
	if (lead === 'priya' || lead === 'domain' || lead === 'team') {
		const Icon = lead === 'priya' ? PenLine : lead === 'domain' ? Globe : Users;
		return (
			<span className="flex items-center justify-center rounded-full" style={{ width: size, height: size, background: `${gloss}, linear-gradient(145deg, ${color}, #0b0d14 140%)`, boxShadow: shade, color: '#ffffff' }}>
				<Icon style={{ width: size * 0.45, height: size * 0.45 }} />
			</span>
		);
	}
	return (
		<span className="relative block overflow-hidden rounded-full" style={{ width: size, height: size, boxShadow: `${shade}, 0 0 0 2px ${color}` }}>
			<img src={`/troop/${lead}-face.webp`} alt="" draggable={false} className="size-full bg-[#11131b] object-cover" />
			<span aria-hidden className="absolute inset-0 rounded-full" style={{ background: gloss }} />
		</span>
	);
}

/** The day as a straight track in a glass bar: a bubble per chapter on the line, and the sun (then moon) riding above. */
function DayTrack({ p, chapter, onJump }: { p: MotionValue<number>; chapter: number; onJump: (i: number) => void }) {
	const fill = useTransform(p, [0, 1], [0, 1]);
	const sunLeft = useTransform(p, [0, 1], ['0%', '100%']);
	const night = chapter >= 6;
	return (
		<div className="mx-auto w-full max-w-4xl px-4">
			<div
				className="relative rounded-[1.75rem] px-5 pb-3 pt-7 sm:px-8"
				style={{
					background: 'linear-gradient(180deg, rgba(255,255,255,0.28), rgba(255,255,255,0.06)), color-mix(in oklab, var(--lp-surface) 70%, transparent)',
					border: '1px solid rgba(255,255,255,0.35)',
					boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.7), 0 18px 40px -22px rgba(15,23,42,0.45)',
					backdropFilter: 'blur(14px)',
				}}
			>
				<div className="relative">
					{/* the line, through the middle of the bubbles */}
					<div aria-hidden className="absolute inset-x-4 top-[22px] h-[3px] rounded-full bg-white/10" />
					<motion.div
						aria-hidden
						className="absolute inset-x-4 top-[22px] h-[3px] origin-left rounded-full"
						style={{ scaleX: fill, background: `linear-gradient(90deg, ${CHAPTERS.map((c) => c.sky).join(', ')})` }}
					/>
					{/* the sun or moon, riding above the line */}
					<div aria-hidden className="pointer-events-none absolute inset-x-4 -top-6 h-0">
						<motion.span className="absolute -translate-x-1/2" style={{ left: sunLeft }}>
							<span
								className="flex size-7 items-center justify-center rounded-full"
								style={{
									background: night ? 'radial-gradient(circle at 35% 30%, #ffffff, #c7d2fe 55%, #818cf8)' : 'radial-gradient(circle at 35% 30%, #fffbe6, #fcd34d 50%, #f59e0b)',
									boxShadow: night ? '0 0 18px 4px rgba(165,180,252,0.6)' : '0 0 20px 5px rgba(252,211,77,0.7)',
									color: night ? '#312e81' : '#92400e',
								}}
							>
								{night ? <Moon className="size-3.5" /> : <Sun className="size-3.5" />}
							</span>
						</motion.span>
					</div>
					<ol className="relative flex justify-between">
						{CHAPTERS.map((ch, i) => {
							const active = i === chapter;
							return (
								<li key={ch.time} className="flex w-11 flex-col items-center">
									<span className="flex h-11 items-center justify-center">
										<button
											type="button"
											onClick={() => onJump(i)}
											aria-label={`${ch.clock}: ${ch.title} ${ch.accent}`}
											className={`rounded-full transition-all duration-300 hover:scale-110 ${i > chapter ? 'opacity-60 saturate-50' : ''}`}
										>
											<LeadBubble lead={ch.lead} color={ch.color} size={active ? 42 : 32} />
										</button>
									</span>
									<span className={`font-label mt-1.5 hidden whitespace-nowrap text-[10px] transition-colors sm:block ${active ? 'font-medium text-white' : 'text-white/50'}`}>{ch.clock}</span>
								</li>
							);
						})}
					</ol>
				</div>
			</div>
		</div>
	);
}

export function LandingFilm({ scrollRoot, onEnter }: { scrollRoot: RefObject<HTMLElement | null>; onEnter: () => void }) {
	const track = useRef<HTMLDivElement>(null);
	const box = useRef<HTMLDivElement>(null);
	const { scrollYProgress } = useScroll({ target: track, container: scrollRoot, offset: ['start start', 'end end'] });
	// A plain copy of the scroll progress: the browser's scroll-linked shortcut mis-maps
	// effects whose keyframes start part-way through, so every effect reads from this instead.
	const p = useMotionValue(0);
	const [chapter, setChapter] = useState(0);
	useMotionValueEvent(scrollYProgress, 'change', (v) => {
		p.set(v);
		setChapter(Math.min(N - 1, Math.max(0, Math.floor(v * N))));
	});
	const scale = useFitScale(box);
	const mids = CHAPTERS.map((_, i) => at(i, 0.5));
	const glow = useTransform(p, mids, CHAPTERS.map((c) => c.color));
	const sky = useTransform(p, mids, CHAPTERS.map((c) => c.sky));
const ring = useTransform(glow, (c) => `0 0 0 1px ${c}66, 0 24px 70px -24px ${c}88, 0 40px 90px -50px rgba(15,23,42,0.6)`);

	const jump = (i: number) => {
		const root = scrollRoot.current;
		const el = track.current;
		if (!root || !el) return;
		const start = root.scrollTop + el.getBoundingClientRect().top - root.getBoundingClientRect().top;
		const span = el.offsetHeight - root.clientHeight;
		root.scrollTo({ top: start + span * ((i + 0.55) / N), behavior: 'smooth' });
	};
	const ch = CHAPTERS[chapter];

	return (
		<>
			<div ref={track} className="relative" style={{ height: `${N * 95}vh` }}>
				<div className="sticky top-0 flex h-[100dvh] flex-col overflow-hidden">
					{/* the sky at this hour */}
					<motion.div
						aria-hidden
						style={{ backgroundColor: sky }}
						className="pointer-events-none absolute inset-x-0 top-0 h-[70%] opacity-[0.22] [mask-image:radial-gradient(ellipse_at_50%_0%,black,transparent_70%)]"
					/>
					<motion.div style={{ backgroundColor: glow }} className="pointer-events-none absolute right-[15%] top-[30%] size-[28rem] rounded-full opacity-[0.18] blur-[120px]" />

					<div className="relative z-10 pt-20 lg:pt-24">
						<DayTrack p={p} chapter={chapter} onJump={jump} />
					</div>

					<div className="relative z-10 flex min-h-0 flex-1 flex-col lg:flex-row lg:items-center">
						{/* words, on a glass card in the chapter's colour */}
						<div className="relative z-10 shrink-0 px-5 pt-2 lg:w-[42%] lg:pl-[6vw] lg:pt-0">
							<div className="relative h-[12.5rem] lg:h-[22rem]">
								{CHAPTERS.map((c, i) => (
									<div key={c.time} aria-hidden={i !== chapter} className={`absolute inset-x-0 top-0 lg:top-1/2 lg:-translate-y-1/2 ${i === chapter ? '' : 'pointer-events-none'}`}>
										<div
											className={`transition-all ease-out ${i === chapter ? 'opacity-100 delay-100 duration-500' : 'opacity-0 duration-150'}`}
											style={{ translate: i === chapter ? '0 0' : i < chapter ? '0 -28px' : '0 28px', scale: i === chapter ? '1' : '0.96' }}
										>
										<div
											className="relative overflow-hidden rounded-[1.75rem] p-5 lg:p-8"
											style={{
												background: `linear-gradient(160deg, ${c.color}26, transparent 55%), linear-gradient(180deg, rgba(255,255,255,0.10), rgba(255,255,255,0.02)), color-mix(in oklab, var(--lp-card) 80%, transparent)`,
												border: `1px solid ${c.color}55`,
												boxShadow: `inset 0 1px 0 rgba(255,255,255,0.35), 0 24px 60px -24px ${c.color}66`,
												backdropFilter: 'blur(14px)',
											}}
										>
											<span
												aria-hidden
												className="lp-ink-ghost pointer-events-none absolute right-5 top-4 select-none text-[4rem] font-semibold leading-none text-transparent lg:right-7 lg:top-6 lg:text-[6rem]"
												style={{ WebkitTextStroke: '1.5px color-mix(in srgb, var(--ink) 40%, transparent)', '--ink-d': c.color, '--ink-l': c.ink } as CSSProperties}
											>
												{String(i + 1).padStart(2, '0')}
											</span>
											<div className="relative flex items-center gap-3">
												<LeadBubble lead={c.lead} color={c.color} size={40} />
												<span className="lp-ink font-label rounded-full px-2.5 py-1 text-[10px]" style={{ '--ink-d': c.color, '--ink-l': c.ink, background: `${c.color}1f`, border: `1px solid ${c.color}55` } as CSSProperties}>
													{c.time}
												</span>
											</div>
											<h3 className="relative mt-4 text-[1.75rem] font-medium leading-[1.04] tracking-[-0.03em] text-white lg:text-[2.8rem]">
												{c.title}
												<br />
												<span className="lp-ink" style={{ '--ink-d': c.color, '--ink-l': c.ink } as CSSProperties}>
													{c.accent}
												</span>
											</h3>
											<p className="relative mt-3 max-w-md text-sm leading-relaxed text-white/65 lg:mt-4 lg:text-base">{c.text}</p>
										</div>
										</div>
									</div>
								))}
							</div>
						</div>

						{/* scene, tilted in 3D and lit in the chapter's colour */}
						<div ref={box} className="relative z-10 flex min-h-0 min-w-0 flex-1 items-center justify-center px-4 pb-12 lg:h-[66vh] lg:pr-[6vw]">
							<motion.div style={{ width: STAGE_W * scale, height: STAGE_H * scale, boxShadow: ring, borderRadius: 28 * scale }}>
								<div style={{ transform: `scale(${scale})`, transformOrigin: 'top left', width: STAGE_W, height: STAGE_H }}>
									<Scene p={p} />
								</div>
							</motion.div>
						</div>
					</div>

					<div className="font-label absolute bottom-4 left-1/2 z-10 -translate-x-1/2 rounded-full border border-white/10 bg-[color-mix(in_oklab,var(--lp-surface)_70%,transparent)] px-3 py-1 text-[10px] text-white/70 backdrop-blur">
						{chapter === 0 ? 'Scroll to play the day, or tap a bubble' : `${ch.clock} · ${chapter + 1} of ${N}`}
					</div>
				</div>
			</div>

			<div className="relative z-10 flex flex-col items-center gap-5 px-5 pb-10 pt-6 text-center">
				<button type="button" onClick={onEnter} className="rounded-full bg-white px-7 py-3 text-sm font-medium text-black shadow-[0_0_30px_color-mix(in_oklab,var(--lp-accent)_45%,transparent)] transition-transform hover:scale-[1.03]">
					Give me this team
				</button>
				<ShareRow />
			</div>
		</>
	);
}
