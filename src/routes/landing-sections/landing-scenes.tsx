import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, Heart, MessageCircle, Play, Send, Sparkles } from 'lucide-react';
import { useScriptedChat, type ChatStep, type ScriptedChat } from './scripted-chat';

interface SceneProps {
	onInteract: () => void;
}

const stagger = { hidden: { opacity: 0, y: 10 }, show: { opacity: 1, y: 0 } };

function Typing({ color }: { color: string }) {
	return (
		<div className="flex w-fit items-center gap-1 rounded-2xl rounded-bl-sm bg-white/10 px-3.5 py-3">
			{[0, 1, 2].map((i) => (
				<motion.span key={i} className="size-1.5 rounded-full" style={{ background: color }} animate={{ opacity: [0.25, 1, 0.25], y: [0, -2, 0] }} transition={{ duration: 0.9, repeat: Infinity, delay: i * 0.15 }} />
			))}
		</div>
	);
}

function Feed({ chat, color, tint, children }: { chat: ScriptedChat; color: string; tint: string; children?: ReactNode }) {
	const box = useRef<HTMLDivElement>(null);
	useEffect(() => {
		const el = box.current;
		if (el) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
	}, [chat.log.length, chat.typing]);
	return (
		<div ref={box} className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-3 py-3 text-[13px] leading-snug [scrollbar-width:none]">
			{children}
			{chat.log.map((m) => (
				<motion.div
					key={m.id}
					initial={{ opacity: 0, y: 8, scale: 0.97 }}
					animate={{ opacity: 1, y: 0, scale: 1 }}
					transition={{ type: 'spring', stiffness: 380, damping: 28 }}
					className={`max-w-[84%] px-3.5 py-2 ${m.mine ? 'self-end rounded-2xl rounded-br-sm bg-white/12 text-white' : 'self-start rounded-2xl rounded-bl-sm text-white'}`}
					style={m.mine ? undefined : { background: tint }}
				>
					{m.text}
				</motion.div>
			))}
			{chat.typing && <Typing color={color} />}
		</div>
	);
}

function Chips({ chat, steps, color }: { chat: ScriptedChat; steps: Record<string, ChatStep>; color: string }) {
	return (
		<div className="flex min-h-[3.25rem] flex-wrap content-start gap-1.5 border-t border-white/10 px-3 py-2.5">
			<AnimatePresence mode="popLayout">
				{chat.chips.map((id) => (
					<motion.button
						key={id}
						type="button"
						layout
						initial={{ opacity: 0, scale: 0.9 }}
						animate={{ opacity: 1, scale: 1 }}
						exit={{ opacity: 0, scale: 0.9 }}
						whileHover={{ y: -1 }}
						whileTap={{ scale: 0.96 }}
						onClick={() => chat.play(id)}
						className="rounded-full border px-3 py-1.5 text-xs text-white transition-colors hover:bg-white/10"
						style={{ borderColor: `${color}88` }}
					>
						{steps[id].chip}
					</motion.button>
				))}
			</AnimatePresence>
			{chat.chips.length === 0 && chat.done.length > 0 && !chat.typing && (
				<button type="button" onClick={chat.restart} className="font-label rounded-full px-3 py-1.5 text-[10px] text-white/55 transition-colors hover:text-white">Play again</button>
			)}
		</div>
	);
}

function Stat({ label, value, color }: { label: string; value: string; color: string }) {
	return (
		<div className="flex-1 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2.5">
			<div className="font-label text-[9px] text-white/45">{label}</div>
			<motion.div key={value} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="mt-0.5 text-lg font-medium" style={{ color }}>{value}</motion.div>
		</div>
	);
}

/* ---------------------------------- John ---------------------------------- */

interface Post {
	id: number;
	day: string;
	kind: 'Picture' | 'Reel';
	headline: string;
	caption: string;
	alt: string;
	tags: string;
	time: string;
	from: string;
	to: string;
	ink: string;
}

const POSTS: Post[] = [
	{ id: 1, day: 'Mon 02', kind: 'Picture', headline: 'Gone by noon', caption: 'Our fresh kaju katli sells out every day. Come early.', alt: 'Warm jalebi, hot chai. Come before noon, they will not last.', tags: '#mithai #freshsweets', time: 'Fri 7:30 pm', from: '#fbbf24', to: '#d97706', ink: '#1c1006' },
	{ id: 2, day: 'Wed 04', kind: 'Reel', headline: '4 am at the oven', caption: 'Before the city wakes up, the oven is already singing.', alt: 'The quietest hour of the day is our busiest. Watch the first batch.', tags: '#behindthescenes #baker', time: 'Sat 6:00 pm', from: '#7c3aed', to: '#db2777', ink: '#ffffff' },
	{ id: 3, day: 'Fri 06', kind: 'Picture', headline: 'Festival gift box', caption: 'Twelve sweets, one box, zero stress. Order before Thursday.', alt: 'Gifting made easy: a festival box that looks as good as it tastes.', tags: '#festivegifting #mithai', time: 'Sun 11:00 am', from: '#34d399', to: '#0f766e', ink: '#04201c' },
	{ id: 4, day: 'Sat 07', kind: 'Reel', headline: 'Meet the baker', caption: 'Twenty years, one family recipe, still made by hand.', alt: 'Meet the hands behind every loaf, three generations in.', tags: '#smallbusiness #family', time: 'Mon 7:00 pm', from: '#f472b6', to: '#be123c', ink: '#ffffff' },
	{ id: 5, day: 'Mon 09', kind: 'Picture', headline: 'Order by 6 pm', caption: 'Order before 6 pm and it reaches you warm tonight.', alt: 'Tonight, warm at your door. Orders close at 6 pm sharp.', tags: '#homedelivery #freshtonight', time: 'Tue 12:30 pm', from: '#60a5fa', to: '#1d4ed8', ink: '#ffffff' },
	{ id: 6, day: 'Wed 11', kind: 'Reel', headline: 'Fresh to your door', caption: 'From our oven to your doorstep in under an hour.', alt: 'Follow one box from oven to doorstep in under an hour.', tags: '#delivery #local', time: 'Thu 8:00 pm', from: '#fb923c', to: '#c2410c', ink: '#ffffff' },
];

function PostArt({ post, large = false }: { post: Post; large?: boolean }) {
	const reel = post.kind === 'Reel';
	return (
		<div className="relative size-full overflow-hidden" style={{ background: `linear-gradient(145deg, ${post.from}, ${post.to})`, color: post.ink }}>
			<div className="absolute -right-6 -top-6 size-24 rounded-full bg-white/25 blur-[1px]" />
			<div className="absolute -bottom-8 -left-4 size-28 rounded-full bg-black/15" />
			<div className={`absolute inset-0 flex flex-col justify-end ${large ? 'p-5' : 'p-2.5 pr-8'}`}>
				<div className={`font-medium leading-[1.02] tracking-[-0.02em] ${large ? 'text-3xl' : 'text-[15px]'}`}>{post.headline}</div>
				{large && <div className="font-label mt-2 text-[10px] opacity-70">Sharma Sweets, Jaipur</div>}
			</div>
			{reel && (
				<div className={`absolute flex items-center justify-center rounded-full bg-black/45 backdrop-blur ${large ? 'right-4 top-4 size-10' : 'right-2 top-2 size-6'}`}>
					<Play className={large ? 'size-4' : 'size-2.5'} color="#ffffff" fill="#ffffff" />
				</div>
			)}
		</div>
	);
}

const POST_PATH = [0, 1, 2, 3, 4, 5];

export function JohnScene({ onInteract }: SceneProps) {
	const [index, setIndex] = useState(0);
	const [approved, setApproved] = useState<number[]>([]);
	const [variant, setVariant] = useState<Record<number, boolean>>({});
	const [remaking, setRemaking] = useState(false);
	const auto = useRef(true);
	const post = POSTS[index];
	const isApproved = approved.includes(post.id);

	useEffect(() => {
		let step = 0;
		const timer = window.setInterval(() => {
			if (!auto.current) return;
			const i = POST_PATH[step % POST_PATH.length];
			setIndex(i);
			window.setTimeout(() => {
				if (auto.current) setApproved((a) => (a.includes(POSTS[i].id) ? a : [...a, POSTS[i].id]));
			}, 1300);
			step += 1;
			if (step > POST_PATH.length * 2) window.clearInterval(timer);
		}, 2600);
		return () => window.clearInterval(timer);
	}, []);

	const takeOver = () => {
		if (auto.current) {
			auto.current = false;
			onInteract();
		}
	};
	const approve = () => {
		takeOver();
		setApproved((a) => (a.includes(post.id) ? a.filter((x) => x !== post.id) : [...a, post.id]));
	};
	const remake = () => {
		takeOver();
		setRemaking(true);
		window.setTimeout(() => {
			setVariant((v) => ({ ...v, [post.id]: !v[post.id] }));
			setRemaking(false);
		}, 900);
	};
	const caption = variant[post.id] ? post.alt : post.caption;

	return (
		<div className="grid h-full gap-3 p-3 sm:grid-cols-[1.05fr_1fr]">
			<div className="flex min-h-0 flex-col gap-3">
				<div className="flex items-center justify-between px-1">
					<div>
						<div className="font-label whitespace-nowrap text-[10px] text-[#ec4899]">John / Dec plan</div>
						<div className="mt-0.5 text-sm text-white/80">Pick a post to see it</div>
					</div>
					<div className="whitespace-nowrap rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[11px] text-white/75">
						<span className="text-[#f9a8d4]">{approved.length}</span>/{POSTS.length} approved
					</div>
				</div>
				<div className="grid flex-1 grid-cols-3 content-start gap-2 sm:grid-cols-2">
					{POSTS.map((p, i) => {
						const on = i === index;
						const ok = approved.includes(p.id);
						return (
							<motion.button
								key={p.id}
								type="button"
								onClick={() => {
									takeOver();
									setIndex(i);
								}}
								whileHover={{ y: -3 }}
								whileTap={{ scale: 0.97 }}
								className={`relative aspect-[5/4] overflow-hidden rounded-xl border text-left transition-shadow ${on ? 'border-white/70 shadow-[0_0_0_2px_rgba(236,72,153,0.55)]' : 'border-white/10'}`}
								aria-label={`${p.kind} on ${p.day}: ${p.headline}`}
							>
								<PostArt post={p} />
								<span className="font-label absolute left-2 top-2 rounded-full bg-black/55 px-2 py-0.5 text-[9px] text-white">{p.day}</span>
								<AnimatePresence>
									{ok && (
										<motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} className="absolute bottom-2 right-2 flex size-5 items-center justify-center rounded-full bg-[#22c55e]">
											<Check className="size-3" color="#04130a" strokeWidth={3.5} />
										</motion.span>
									)}
								</AnimatePresence>
							</motion.button>
						);
					})}
				</div>
				<div className="hidden gap-2 sm:flex">
					<Stat label="Pictures" value="3" color="#f9a8d4" />
					<Stat label="Reels" value="3" color="#f9a8d4" />
					<Stat label="Ad budget" value="₹300/day" color="#f9a8d4" />
				</div>
			</div>

			<div className="flex min-h-0 flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#101114]">
				<div className="flex items-center gap-2.5 px-3.5 py-3">
					<div className="flex size-8 items-center justify-center rounded-full bg-gradient-to-br from-[#fbbf24] to-[#ec4899] text-xs font-medium text-black">S</div>
					<div className="min-w-0 flex-1 leading-tight">
						<div className="truncate text-[13px] font-medium text-white">sharmasweets.jaipur</div>
						<div className="text-[11px] text-white/45">{isApproved ? `Scheduled ${post.time}` : 'Waiting for you'}</div>
					</div>
					<span className="font-label shrink-0 rounded-full border border-white/15 px-2 py-0.5 text-[9px] text-white/60">{post.kind}</span>
				</div>
				<div className="relative mx-auto aspect-[4/3] w-full">
					<AnimatePresence mode="wait">
						<motion.div key={`${post.id}-${variant[post.id] ? 'b' : 'a'}`} className="absolute inset-0" initial={{ opacity: 0, scale: 1.04 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.3 }}>
							<PostArt post={post} large />
						</motion.div>
					</AnimatePresence>
					{post.kind === 'Reel' && (
						<div className="absolute inset-x-4 bottom-3 h-0.5 overflow-hidden rounded-full bg-white/30">
							<motion.div key={post.id} className="h-full bg-white" initial={{ width: '0%' }} animate={{ width: '100%' }} transition={{ duration: 3.2, ease: 'linear', repeat: Infinity }} />
						</div>
					)}
					<AnimatePresence>
						{remaking && (
							<motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute inset-0 flex items-center justify-center gap-2 bg-black/60 text-sm text-white backdrop-blur-sm">
								<Sparkles className="size-4 text-[#f9a8d4]" /> John is remaking it
							</motion.div>
						)}
					</AnimatePresence>
				</div>
				<div className="flex items-center gap-3 px-3.5 pt-2.5 text-white/70">
					<Heart className="size-4" />
					<MessageCircle className="size-4" />
					<Send className="size-4" />
				</div>
				<div className="min-h-0 flex-1 px-3.5 pb-2 pt-2">
					<p className="text-[13px] leading-snug text-white/90">{caption}</p>
					<p className="mt-1 text-xs text-[#f9a8d4]/80">{post.tags}</p>
				</div>
				<div className="flex gap-2 border-t border-white/10 p-3">
					<motion.button type="button" whileTap={{ scale: 0.96 }} onClick={approve} className={`flex-1 rounded-full py-2 text-sm font-medium transition-colors ${isApproved ? 'bg-[#22c55e] text-[#04130a]' : 'bg-white text-black hover:bg-white/85'}`}>
						{isApproved ? 'Approved, scheduled' : 'Approve'}
					</motion.button>
					<button type="button" onClick={remake} className="rounded-full border border-white/20 px-4 py-2 text-sm text-white transition-colors hover:bg-white/10">Make again</button>
				</div>
			</div>
		</div>
	);
}

/* ---------------------------------- Maria ---------------------------------- */

const MARIA_STEPS: Record<string, ChatStep> = {
	hours: { chip: 'What are your timings?', ask: 'What are your shop timings?', replies: ['We are open 9 am to 9 pm, all seven days, even on festivals.'], next: ['delivery', 'price'] },
	price: { chip: 'Price of kaju katli?', ask: 'How much is the kaju katli?', replies: ['Kaju katli is ₹800 a kg. Mixed boxes start at ₹450.'], next: ['bulk', 'delivery'] },
	delivery: { chip: 'Do you deliver on Sunday?', ask: 'Do you deliver on Sundays?', replies: ['Yes, Sunday delivery runs 8 am to 2 pm within 8 km.', 'Shall I reserve a slot for you?'], next: ['slot'] },
	bulk: { chip: '5 kg for a wedding', ask: 'I need 5 kg of kaju katli for a wedding.', replies: ['Wonderful! 5 kg comes to ₹4,000 and we need a day of notice.', 'Share your number and the owner will confirm today.'], next: ['number'] },
	slot: { chip: 'Yes, reserve Sunday', ask: 'Yes, please reserve Sunday morning.', replies: ['Done. Please share your number so we can confirm the slot.'], next: ['number'] },
	number: { chip: 'Share my number', ask: '98xxxxxx10', replies: ['Saved. The owner will call you within the hour.'], next: [] },
};
const MARIA_PATH = ['delivery', 'slot', 'number'];
const MARIA_START = ['hours', 'price', 'delivery'];
const TEAL = '#14b8a6';

export function MariaScene({ onInteract }: SceneProps) {
	const chat = useScriptedChat({ steps: MARIA_STEPS, start: MARIA_START, autoPath: MARIA_PATH, onInteract });
	const leads = chat.done.includes('number') ? 1 : 0;
	const answered = chat.done.length;
	return (
		<div className="grid h-full gap-3 p-3 sm:grid-cols-[0.8fr_1.2fr]">
			<div className="hidden min-h-0 flex-col gap-3 sm:flex">
				<div className="overflow-hidden rounded-2xl border border-white/10 bg-[#101114]">
					<div className="flex items-center gap-1.5 border-b border-white/10 px-3 py-2">
						{[0, 1, 2].map((i) => <span key={i} className="size-2 rounded-full bg-white/20" />)}
						<span className="font-label ml-2 truncate rounded-full bg-white/[0.06] px-2.5 py-0.5 text-[9px] text-white/50">sharmasweets.in</span>
					</div>
					<div className="space-y-2 p-3">
						<div className="h-3 w-2/3 rounded bg-white/25" />
						<div className="h-2 w-1/2 rounded bg-white/10" />
						<div className="grid grid-cols-3 gap-1.5 pt-1">
							{['#fbbf24', '#fb923c', '#34d399'].map((c) => <div key={c} className="aspect-square rounded-lg" style={{ background: `linear-gradient(145deg, ${c}, #0000)`, opacity: 0.8 }} />)}
						</div>
					</div>
				</div>
				<div className="flex gap-2">
					<Stat label="Answered" value={String(answered)} color="#5eead4" />
					<Stat label="Leads" value={String(leads)} color="#5eead4" />
				</div>
				<div className="min-h-0 flex-1 rounded-2xl border border-white/10 bg-white/[0.03] p-3">
					<div className="font-label text-[10px] text-white/45">Lead book</div>
					<AnimatePresence mode="wait">
						{leads > 0 ? (
							<motion.div key="lead" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="mt-2 rounded-xl border border-[#14b8a6]/40 bg-[#14b8a6]/10 p-3">
								<div className="flex items-center gap-1.5 text-xs text-[#5eead4]"><Check className="size-3.5" strokeWidth={3} /> Lead saved</div>
								<div className="mt-1.5 text-sm text-white">98xxxxxx10</div>
								<div className="text-xs text-white/55">Sunday delivery, asked on your site</div>
							</motion.div>
						) : (
							<motion.p key="empty" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mt-2 text-xs leading-relaxed text-white/45">Every visitor who leaves a number or email lands here, so nobody walks away unheard.</motion.p>
						)}
					</AnimatePresence>
				</div>
			</div>

			<div className="flex min-h-0 flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#0d1012]">
				<div className="flex items-center gap-3 px-4 py-3" style={{ background: `linear-gradient(90deg, ${TEAL}33, transparent)` }}>
					<img src="/troop/maria-face.webp" alt="Maria" className="size-9 rounded-full bg-[#120c0a] object-cover ring-1 ring-white/20" draggable={false} />
					<div className="leading-tight">
						<div className="text-sm font-medium text-white">Maria</div>
						<div className="flex items-center gap-1.5 text-[11px] text-[#5eead4]"><span className="size-1.5 animate-pulse rounded-full bg-[#14b8a6]" /> Online, replies in seconds</div>
					</div>
				</div>
				<Feed chat={chat} color={TEAL} tint="rgba(20,184,166,0.22)">
					<div className="max-w-[84%] self-start rounded-2xl rounded-bl-sm px-3.5 py-2 text-white" style={{ background: 'rgba(20,184,166,0.22)' }}>Hi! I am Maria from Sharma Sweets. How can I help you today?</div>
				</Feed>
				<Chips chat={chat} steps={MARIA_STEPS} color={TEAL} />
			</div>
		</div>
	);
}

/* ---------------------------------- Anni ---------------------------------- */

const ANNI_STEPS: Record<string, ChatStep> = {
	ad: { chip: 'Send message', ask: 'Is the blue kurta available in L?', replies: ['Namaste! Yes, the blue kurta in L is in stock at ₹1,499.', 'Cash on delivery is available. Shall I book it for you?'], next: ['book', 'colours', 'ship'] },
	colours: { chip: 'Other colours?', ask: 'Which other colours do you have?', replies: ['Blue, maroon, mustard and bottle green, sizes S to XXL.'], next: ['book', 'ship'] },
	ship: { chip: 'Delivery time?', ask: 'How soon will it reach Jaipur?', replies: ['Jaipur orders arrive in 2 days, and delivery is free above ₹999.'], next: ['book', 'colours'] },
	book: { chip: 'Book the blue one', ask: 'Yes, book the blue one in L.', replies: ['Booked! Please send your name and address.'], next: ['address'] },
	address: { chip: 'Send my address', ask: 'Riya Sharma, C-12 Vaishali Nagar, Jaipur', replies: ['Thank you Riya. Your order is noted and the owner has been alerted.'], next: [] },
};
const ANNI_PATH = ['ad', 'book', 'address'];
const ANNI_START = ['ad'];
const GREEN = '#22c55e';

export function AnniScene({ onInteract }: SceneProps) {
	const chat = useScriptedChat({ steps: ANNI_STEPS, start: ANNI_START, autoPath: ANNI_PATH, onInteract });
	const started = chat.done.includes('ad');
	const booked = chat.done.includes('book');
	const finished = chat.done.includes('address');
	const rows = useMemo(
		() => [
			{ k: 'Name', v: finished ? 'Riya Sharma' : '' },
			{ k: 'Wants', v: started ? 'Blue kurta, size L' : '' },
			{ k: 'City', v: finished ? 'Jaipur' : '' },
			{ k: 'Status', v: finished ? 'Order noted' : booked ? 'Hot lead' : started ? 'New chat' : '' },
		],
		[started, booked, finished],
	);
	return (
		<div className="grid h-full gap-3 p-3 sm:grid-cols-[0.85fr_1.15fr]">
			<div className="hidden min-h-0 flex-col gap-3 sm:flex">
				<motion.div variants={stagger} initial="hidden" animate="show" className="overflow-hidden rounded-2xl border border-white/10 bg-[#101114]">
					<div className="flex items-center justify-between px-3 py-2.5">
						<span className="font-label text-[10px] text-white/50">Sponsored / Instagram</span>
						<span className="font-label rounded-full bg-[#22c55e]/15 px-2 py-0.5 text-[9px] text-[#86efac]">Click to WhatsApp</span>
					</div>
					<div className="relative aspect-[16/9]" style={{ background: 'linear-gradient(135deg, #1d4ed8, #0ea5e9 60%, #67e8f9)' }}>
						<div className="absolute inset-0 flex flex-col justify-end p-3.5 text-white">
							<div className="text-xl font-medium leading-none tracking-[-0.02em]">Festive kurta sale</div>
							<div className="mt-1 text-xs opacity-85">Blue kurta, from ₹1,499</div>
						</div>
					</div>
				</motion.div>
				<div className="min-h-0 flex-1 rounded-2xl border border-white/10 bg-white/[0.03] p-3">
					<div className="mb-2 flex items-center justify-between">
						<div className="font-label text-[10px] text-white/45">Lead sheet</div>
						<span className="font-label text-[9px] text-[#86efac]">{finished ? 'Saved' : 'Filling in'}</span>
					</div>
					<div className="space-y-1.5">
						{rows.map((r) => (
							<div key={r.k} className="flex items-center justify-between rounded-lg bg-black/25 px-2.5 py-2 text-xs">
								<span className="text-white/45">{r.k}</span>
								<AnimatePresence mode="wait">
									<motion.span key={r.v || 'blank'} initial={{ opacity: 0, x: 8 }} animate={{ opacity: 1, x: 0 }} className={r.v ? 'text-white' : 'text-white/20'}>{r.v || '...'}</motion.span>
								</AnimatePresence>
							</div>
						))}
					</div>
				</div>
				<div className="flex gap-2">
					<Stat label="First reply" value="3 sec" color="#86efac" />
					<Stat label="Replies" value={String(chat.log.filter((m) => !m.mine).length)} color="#86efac" />
				</div>
			</div>

			<div className="mx-auto flex h-full min-h-0 w-full max-w-[22rem] flex-col overflow-hidden rounded-[1.75rem] border border-white/15 bg-[#0b141a] shadow-[0_20px_60px_rgba(0,0,0,0.5)]">
				<div className="flex items-center gap-2.5 bg-[#1f2c34] px-3.5 py-2.5">
					<div className="flex size-8 items-center justify-center rounded-full bg-gradient-to-br from-[#fbbf24] to-[#ec4899] text-xs font-medium text-black">S</div>
					<div className="leading-tight">
						<div className="text-[13px] font-medium text-white">Sharma Fashion</div>
						<div className="text-[10px] text-[#86efac]">Business account, Anni replies</div>
					</div>
				</div>
				<Feed chat={chat} color={GREEN} tint="rgba(34,197,94,0.22)">
					{!started && (
						<motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="self-center rounded-xl bg-white/10 px-3 py-1.5 text-center text-[11px] text-white/65">You tapped an Instagram ad. Say hello to start.</motion.div>
					)}
				</Feed>
				<Chips chat={chat} steps={ANNI_STEPS} color={GREEN} />
			</div>
		</div>
	);
}

/* ------------------------------ Leo and Rita ------------------------------ */

/** Shows one more card every interval, then stops; a tap replays it. */
function useReveal(count: number, everyMs: number) {
	const [shown, setShown] = useState(0);
	const [run, setRun] = useState(0);
	useEffect(() => {
		setShown(0);
		const t = window.setInterval(() => setShown((n) => (n >= count ? n : n + 1)), everyMs);
		return () => window.clearInterval(t);
	}, [count, everyMs, run]);
	return { shown, replay: () => setRun((r) => r + 1) };
}

function SceneHead({ face, name, line, color }: { face: string; name: string; line: string; color: string }) {
	return (
		<div className="flex items-center gap-3 px-4 py-3" style={{ background: `linear-gradient(90deg, ${color}33, transparent)` }}>
			<img src={`/troop/${face}-face.webp`} alt={name} className="size-9 rounded-full bg-[#120c0a] object-cover ring-1 ring-white/20" draggable={false} />
			<div className="leading-tight">
				<div className="text-sm font-medium text-white">{name}</div>
				<div className="text-[11px]" style={{ color }}>{line}</div>
			</div>
		</div>
	);
}

const AMBER = '#f59e0b';
const LEO_CHANNELS = [
	{ where: 'Instagram', what: 'Search #indiranagarbrides and reply to brides planning winter weddings' },
	{ where: 'Google Maps', what: 'Ask happy clients for a review with one photo of their look' },
	{ where: 'Housing societies', what: 'Offer a Sunday bridal trial at Prestige Shantiniketan clubhouse' },
];

export function LeoScene({ onInteract }: SceneProps) {
	const { shown, replay } = useReveal(LEO_CHANNELS.length + 2, 1300);
	return (
		<div className="flex h-full flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#0d0c0a]">
			<SceneHead face="leo" name="Leo" line="Finds your next customers" color={AMBER} />
			<div className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-hidden p-4">
				<div className="flex items-center gap-2">
					<div className="flex-1 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-sm text-white/80">Glow Studio · Indiranagar, Bengaluru</div>
					<button type="button" onClick={() => { onInteract(); replay(); }} className="rounded-xl px-3 py-2 text-xs font-semibold text-black" style={{ background: AMBER }}>Find customers</button>
				</div>
				<AnimatePresence>
					{shown >= 1 && (
						<motion.div variants={stagger} initial="hidden" animate="show" className="rounded-xl border p-3" style={{ borderColor: `${AMBER}55`, background: `${AMBER}12` }}>
							<div className="font-label text-[10px]" style={{ color: AMBER }}>Your best customer</div>
							<div className="mt-1 text-sm text-white">Brides and families in East Bengaluru, planning 2 to 4 months ahead</div>
						</motion.div>
					)}
				</AnimatePresence>
				{LEO_CHANNELS.map((c, i) =>
					shown >= i + 2 ? (
						<motion.div key={c.where} variants={stagger} initial="hidden" animate="show" className="flex gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-3">
							<span className="font-label mt-0.5 shrink-0 text-[10px] text-white/45">{String(i + 1).padStart(2, '0')}</span>
							<div>
								<div className="text-sm font-medium text-white">{c.where}</div>
								<div className="text-xs leading-relaxed text-white/55">{c.what}</div>
							</div>
						</motion.div>
					) : null,
				)}
				{shown >= LEO_CHANNELS.length + 2 && (
					<motion.div variants={stagger} initial="hidden" animate="show" className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
						<div className="flex items-center justify-between">
							<div className="font-label text-[10px] text-white/45">Message ready to send</div>
							<span className="flex items-center gap-1 text-[11px]" style={{ color: AMBER }}><Check className="size-3" strokeWidth={3} /> Copy</span>
						</div>
						<p className="mt-1.5 text-xs leading-relaxed text-white/75">Hi! Planning your wedding look? Glow Studio in Indiranagar does bridal trials on Sundays. Want me to share a few looks we have done?</p>
					</motion.div>
				)}
			</div>
		</div>
	);
}

const VIOLET = '#a78bfa';

export function RitaScene({ onInteract }: SceneProps) {
	const { shown, replay } = useReveal(3, 1500);
	return (
		<div className="flex h-full flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#0d0c12]">
			<SceneHead face="rita" name="Rita" line="Looks after your name online" color={VIOLET} />
			<div className="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden p-4">
				<div className="rounded-xl border border-white/10 bg-white/[0.04] p-3">
					<div className="flex items-center justify-between">
						<span className="text-sm font-medium text-white">Priya K. on Google</span>
						<span className="text-sm tracking-wider text-[#fbbf24]">★<span className="text-white/20">★★★★</span></span>
					</div>
					<p className="mt-1.5 text-xs leading-relaxed text-white/60">Waited 40 minutes even with a booking. The haircut was fine but nobody said sorry.</p>
				</div>
				{shown < 1 ? (
					<div className="self-start"><Typing color={VIOLET} /></div>
				) : (
					<motion.div variants={stagger} initial="hidden" animate="show" className="rounded-xl border p-3" style={{ borderColor: `${VIOLET}55`, background: `${VIOLET}14` }}>
						<div className="font-label text-[10px]" style={{ color: VIOLET }}>Rita's reply, ready to post</div>
						<p className="mt-1.5 text-xs leading-relaxed text-white/80">Hi Priya, you are right, a 40 minute wait on a booking is not okay and we are sorry. We have changed how we space bookings. Please ask for Meena on your next visit so we can make it up to you.</p>
					</motion.div>
				)}
				{shown >= 2 && (
					<motion.div variants={stagger} initial="hidden" animate="show" className="flex gap-2">
						<Stat label="Reviews answered" value="12" color={VIOLET} />
						<Stat label="Competitors watched" value="3" color={VIOLET} />
					</motion.div>
				)}
				{shown >= 3 && (
					<motion.div variants={stagger} initial="hidden" animate="show" className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
						<div className="font-label text-[10px] text-white/45">This week near you</div>
						<p className="mt-1 text-xs leading-relaxed text-white/65">Two salons nearby started a festive hair spa offer. Rita suggests a reply post with your own spa photos.</p>
					</motion.div>
				)}
				<button type="button" onClick={() => { onInteract(); replay(); }} className="mt-auto self-start rounded-full border border-white/15 px-3 py-1.5 text-xs text-white/70 hover:text-white">Show again</button>
			</div>
		</div>
	);
}
