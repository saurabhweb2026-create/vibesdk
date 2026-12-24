import { motion } from 'framer-motion';
import { useNavigate } from 'react-router';
import { WavingCharacter, type TroopPerson } from '@/components/brand/waving-character';
import { THEMES } from '@/lib/themes';

interface Sidekick {
	person: TroopPerson | 'bob';
	name: string;
	job: string;
	line: string;
	color: string;
	path: string;
}

/** The whole team, each with the one job they do, so a new owner knows where to go. */
const SIDEKICKS: Sidekick[] = [
	{ person: 'jack', name: 'Jack', job: 'Website', line: 'Builds your website and changes anything you ask.', color: '#3b82f6', path: '/' },
	{ person: 'john', name: 'John', job: 'Posts and ads', line: 'Pictures, reels and ads on Instagram, Facebook, LinkedIn, YouTube and Google.', color: '#ec4899', path: '/john' },
	{ person: 'maria', name: 'Maria', job: 'Website chat', line: 'Answers visitors on your website, day and night.', color: '#14b8a6', path: '/jack' },
	{ person: 'anni', name: 'Anni', job: 'WhatsApp', line: 'Replies to your customers on WhatsApp in seconds.', color: '#22c55e', path: '/anni' },
	{ person: 'leo', name: 'Leo', job: 'New customers', line: 'Finds people near you who need what you sell.', color: '#f59e0b', path: '/grow' },
	{ person: 'rita', name: 'Rita', job: 'Reviews', line: 'Replies to your reviews and watches competitors.', color: '#a78bfa', path: '/grow' },
	{ person: 'zoya', name: 'Zoya', job: 'Logo and designs', line: 'Logo, flyers, menus and visiting cards.', color: '#fb923c', path: '/zoya' },
	{ person: 'arjun', name: 'Arjun', job: 'Bills and money', line: 'GST bills, who owes you, and payment reminders.', color: '#38bdf8', path: '/arjun' },
	{ person: 'bob', name: 'Bob', job: 'Voice assistant', line: 'Talk instead of typing. Bob gets the right teammate on it.', color: '#94a3b8', path: '' },
];

const CHIP_COLORS = ['#3b82f6', '#ec4899', '#14b8a6', '#f59e0b', '#8b5cf6', '#ef4444'];

export function ThemeChips({ onPick }: { onPick: (id: string) => void }) {
	return (
		<div className="mt-4 flex flex-wrap items-center justify-center gap-2">
			<span className="font-display text-sm text-kumo-subtle">Need a head start?</span>
			{THEMES.map((t, i) => (
				<motion.button
					key={t.id}
					type="button"
					whileHover={{ y: -3, rotate: i % 2 ? 2 : -2 }}
					whileTap={{ scale: 0.95 }}
					onClick={() => onPick(t.id)}
					className="rounded-full border px-3 py-1 font-display text-sm font-medium text-kumo-strong"
					style={{ borderColor: `${CHIP_COLORS[i % CHIP_COLORS.length]}88`, background: `${CHIP_COLORS[i % CHIP_COLORS.length]}18` }}
				>
					{t.name}
				</motion.button>
			))}
		</div>
	);
}

export function SidekickRow() {
	const navigate = useNavigate();
	const open = (s: Sidekick) => {
		if (s.path) navigate(s.path);
		else window.dispatchEvent(new Event('alwaysbro:talk-to-bob'));
	};
	return (
		<section className="mx-auto mt-10 w-full max-w-6xl px-5 sm:px-6">
			<h2 className="text-center font-display text-2xl font-semibold text-kumo-strong sm:text-3xl">Your team</h2>
			<p className="mt-1 text-center text-sm text-kumo-subtle">Tap anyone to open their page and give them work.</p>
			<div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
				{SIDEKICKS.map((s, i) => (
					<motion.button
						key={s.person}
						type="button"
						onClick={() => open(s)}
						initial={{ opacity: 0, y: 24 }}
						whileInView={{ opacity: 1, y: 0 }}
						viewport={{ once: true }}
						transition={{ delay: (i % 5) * 0.06 }}
						whileHover={{ y: -6 }}
						className="group relative flex flex-col items-center overflow-hidden rounded-3xl border p-4 text-center"
						style={{ borderColor: `${s.color}55`, background: `linear-gradient(160deg, ${s.color}26, transparent 70%)` }}
					>
						{s.person === 'bob' ? (
							<img src="/troop/bob-wave.webp" alt="" draggable={false} className="h-28 w-auto object-contain" style={{ filter: `drop-shadow(0 0 12px ${s.color}66)` }} />
						) : (
							<WavingCharacter person={s.person} color={s.color} className="h-28" delay={i * 0.2} />
						)}
						<div className="mt-2 font-display text-lg font-semibold text-kumo-strong">{s.name}</div>
						<div className="font-label text-[10px]" style={{ color: s.color }}>
							{s.job}
						</div>
						<p className="mt-1.5 text-[13px] leading-snug text-kumo-subtle">{s.line}</p>
					</motion.button>
				))}
			</div>
		</section>
	);
}
