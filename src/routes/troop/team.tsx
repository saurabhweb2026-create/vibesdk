import { WavingCharacter, type TroopPerson } from '@/components/brand/waving-character';
import { Link } from 'react-router';
import { AnimatePresence, motion } from 'framer-motion';
import { useCallback, useEffect, useState } from 'react';
import { apiClient, type AgentId, type TeamData, type TeamMember, type TeamMemberId } from '@/lib/api-client';
import { syncWorn } from '@/lib/outfits';
import { ActivityFeed } from '@/components/activity-feed';
import { INPUT, PANEL } from './troop-shared';

const FACE: Record<TeamMemberId, TroopPerson> = { caesar: 'jack', louie: 'john', jack: 'maria', anni: 'anni', leo: 'leo', rita: 'rita', zoya: 'zoya', arjun: 'arjun' };
const COLOR: Record<TeamMemberId, string> = {
	caesar: '#3b82f6',
	louie: '#ec4899',
	jack: '#14b8a6',
	anni: '#22c55e',
	leo: '#f59e0b',
	rita: '#a78bfa',
	zoya: '#fb923c',
	arjun: '#38bdf8',
};

const NEXT_STEPS: Array<{ id: AgentId; title: string; text: string; to: string }> = [
	{ id: 'caesar', title: 'Build a website', text: 'Tell Jack about your business and watch the page appear.', to: '/' },
	{ id: 'louie', title: 'Plan this month\'s posts', text: 'John drafts pictures and reels you can approve in one tap.', to: '/john' },
	{ id: 'jack', title: 'Put Maria on your site', text: 'A chat bubble that answers customers and saves every lead.', to: '/jack' },
	{ id: 'anni', title: 'Connect WhatsApp', text: 'Anni replies to your ad customers in seconds.', to: '/anni' },
];

/** Dots that burst from a teammate when a bonus lands. */
function Burst({ color, on }: { color: string; on: number }) {
	return (
		<AnimatePresence>
			{on > 0 &&
				Array.from({ length: 10 }, (_, i) => {
					const angle = (i / 10) * Math.PI * 2;
					return (
						<motion.span
							key={`${on}-${i}`}
							aria-hidden
							className="pointer-events-none absolute left-1/2 top-1/2 size-2 rounded-full"
							style={{ background: color }}
							initial={{ x: 0, y: 0, opacity: 1, scale: 1 }}
							animate={{ x: Math.cos(angle) * 90, y: Math.sin(angle) * 90, opacity: 0, scale: 0.4 }}
							transition={{ duration: 0.9, ease: 'easeOut' }}
						/>
					);
				})}
		</AnimatePresence>
	);
}

function Bar({ value, color }: { value: number; color: string }) {
	return (
		<div className="h-1.5 overflow-hidden rounded-full bg-white/10">
			<div className="h-full rounded-full transition-all" style={{ width: `${Math.max(0, Math.min(100, value))}%`, background: color }} />
		</div>
	);
}

function MemberCard({ m, data, reload }: { m: TeamMember; data: TeamData; reload: () => void }) {
	const [name, setName] = useState(m.name);
	const [busy, setBusy] = useState(false);
	const [reply, setReply] = useState('');
	const [bursts, setBursts] = useState(0);
	const color = COLOR[m.id];
	const ringColor = color;
	const xpBase = m.nextLevelXp ? m.xp / m.nextLevelXp : 1;

	useEffect(() => setName(m.name), [m.name]);

	const run = async (action: () => Promise<void>) => {
		setBusy(true);
		try {
			await action();
			reload();
		} catch {
			// the API client already shows the reason
		}
		setBusy(false);
	};

	return (
		<div className={PANEL}>
			<div className="flex items-start gap-4">
				<div
					className="relative shrink-0 overflow-hidden rounded-2xl bg-white/[0.04] px-2"
					style={{ boxShadow: `0 0 0 3px ${ringColor}, 0 0 24px ${ringColor}66` }}
				>
					<motion.div whileHover={{ scale: 1.06, rotate: -1.5 }} transition={{ type: 'spring', stiffness: 300, damping: 18 }}>
						<WavingCharacter person={FACE[m.id]} color={ringColor} className="h-40" />
					</motion.div>
					<Burst color={color} on={bursts} />
				</div>
				<div className="min-w-0 flex-1">
					<div className="text-base font-semibold text-white">{m.name}</div>
					<div className="text-sm text-white/60">{m.role}</div>
					<div className="mt-3 text-[13px] text-white/60">Level {m.level}</div>
					<Bar value={xpBase * 100} color={color} />
					<div className="mt-3 text-[13px] text-white/60">Morale {m.morale}%</div>
					<Bar value={m.morale} color="#facc15" />
				</div>
			</div>

			{data.canCustomize ? (
				<div className="mt-4 flex gap-2">
					<input className={INPUT} value={name} maxLength={20} onChange={(e) => setName(e.target.value)} aria-label={`Name for ${m.name}`} />
					<button
						type="button"
						disabled={busy || name.trim() === m.name}
						onClick={() => run(async () => void (await apiClient.renameTeamMember(m.id, name)))}
						className="shrink-0 rounded-xl border border-white/15 px-4 text-sm text-white hover:bg-white/10 disabled:opacity-50"
					>
						Rename
					</button>
				</div>
			) : (
				<p className="mt-4 text-[13px] text-white/50">Renaming and outfits are part of the Pro plan.</p>
			)}

			<div className="mt-4 text-[13px] text-white/60">Give a bonus for good work</div>
			<div className="mt-2 flex flex-wrap gap-2">
				{data.bonusAmounts.map((amount) => (
					<button
						key={amount}
						type="button"
						disabled={busy || data.balance < amount}
						onClick={() =>
							run(async () => {
								const res = await apiClient.giveBonus(m.id, amount);
								if (res.data) {
									setReply(res.data.reply);
									setBursts((n) => n + 1);
								}
							})
						}
						className="rounded-full border px-3.5 py-1.5 text-sm font-medium disabled:cursor-not-allowed"
						style={
							busy || data.balance < amount
								? { borderColor: `${color}99`, color, background: 'transparent' }
								: { borderColor: color, color: '#0b0b0d', background: color }
						}
					>
						{amount} credits
					</button>
				))}
			</div>
			{reply && <p className="mt-3 rounded-xl bg-white/5 p-3 text-sm italic text-white/80">{m.name}: {reply}</p>}

			<div className="mt-5 text-[13px] text-white/60">Story</div>
			<ol className="mt-2 space-y-2 border-l border-white/15 pl-4">
				{m.story.map((line, i) => (
					<li key={i} className="text-sm text-white/85">
						<span className="mr-2 text-[13px] text-white/45">Chapter {i + 1}</span>
						{line}
					</li>
				))}
			</ol>

		</div>
	);
}

export default function TeamPage() {
	const [data, setData] = useState<TeamData | null>(null);
	const [error, setError] = useState('');

	const reload = useCallback(() => {
		apiClient
			.getTeam()
			.then((res) => {
				if (res.data) {
					setData(res.data);
					syncWorn(res.data.members, res.data.items);
				} else setError('Could not load your team');
			})
			.catch((e: unknown) => setError(e instanceof Error ? e.message : 'Could not load your team'));
	}, []);

	useEffect(reload, [reload]);

	return (
		<div data-mode="dark" className="mx-3 my-5 max-w-5xl rounded-[2rem] bg-[#0b0b0d] px-5 py-10 text-white sm:mx-auto sm:my-8 sm:px-10">
			<title>Your team - AlwaysBro</title>
			<h1 className="text-future-bright text-4xl font-medium tracking-[-0.02em]">Your team</h1>
			<Link to="/wardrobe" className="font-label mt-4 inline-block rounded-full border border-[#8bf0c4]/50 px-4 py-1.5 text-[11px] text-[#8bf0c4] hover:bg-[#8bf0c4]/10">Open wardrobe</Link>
			<p className="mt-1 text-sm text-white/60">
				Your whole team grows as they work for you. Reward good work with a bonus and watch their story unfold.
			</p>
			{error && <div className={`${PANEL} mt-4`}>{error}</div>}
			{data && (
				<>
					<div className="mt-4 text-sm text-white/70">Your credits: <span className="font-semibold text-white">{data.balance}</span></div>
					<div className="mt-6 text-[13px] tracking-widest text-white/45">NEXT STEPS</div>
					<div className="mt-2 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
						{NEXT_STEPS.map((step) => (
							<motion.div key={step.id} whileHover={{ y: -4 }} transition={{ type: 'spring', stiffness: 300, damping: 20 }}>
								<Link to={step.to} className="block h-full rounded-2xl border bg-white/[0.03] p-4 transition-colors hover:bg-white/[0.07]" style={{ borderColor: `${COLOR[step.id]}55` }}>
									<div className="text-sm font-medium text-white">{step.title}</div>
									<p className="mt-1 text-[13px] leading-relaxed text-white/60">{step.text}</p>
								</Link>
							</motion.div>
						))}
					</div>
					<div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
						{data.members.map((m) => (
							<MemberCard key={m.id} m={m} data={data} reload={reload} />
						))}
					</div>
					<ActivityFeed />
				</>
			)}
		</div>
	);
}
