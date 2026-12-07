import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { motion } from 'framer-motion';
import { apiClient, type TroopToday } from '@/lib/api-client';
import { useAuth } from '@/contexts/auth-context';

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

interface Item {
	key: string;
	to: string;
	color: string;
	title: string;
	text: string;
}

function itemsFor(t: TroopToday): Item[] {
	const items: Item[] = [];
	if (t.festival) {
		const when = t.festival.inDays === 0 ? 'is today' : t.festival.inDays === 1 ? 'is tomorrow' : `is in ${t.festival.inDays} days`;
		items.push({ key: 'festival', to: '/john', color: '#a855f7', title: `${t.festival.name} ${when}`, text: 'Ask John for a festival post and offer.' });
	}
	if (t.waitingPosts > 0) {
		items.push({ key: 'approve', to: '/john', color: '#ec4899', title: `${plural(t.waitingPosts, 'post')} waiting for you`, text: 'John has them ready. Approve them in one tap.' });
	}
	if (t.newLeads > 0) {
		items.push({ key: 'leads', to: '/jack', color: '#14b8a6', title: `${plural(t.newLeads, 'new lead')} this week`, text: 'Maria collected these contacts from your website.' });
	}
	if (t.lastPost && (t.lastPost.likes !== null || t.lastPost.comments !== null)) {
		items.push({
			key: 'result',
			to: '/john',
			color: '#3b82f6',
			title: `Your last post: ${plural(t.lastPost.likes ?? 0, 'like')}, ${plural(t.lastPost.comments ?? 0, 'comment')}`,
			text: t.lastPost.message.length > 70 ? `${t.lastPost.message.slice(0, 68).trim()}...` : t.lastPost.message,
		});
	}
	if (t.nextPostAt) {
		const when = new Date(t.nextPostAt).toLocaleString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
		items.push({ key: 'next', to: '/john', color: '#f59e0b', title: `Next post goes out ${when}`, text: `${plural(t.scheduledPosts, 'post')} scheduled.` });
	}
	return items;
}

/** What needs the user today, with the visit streak. Shown only when there is something to say. */
export function TodayCard() {
	const { user } = useAuth();
	const [today, setToday] = useState<TroopToday | null>(null);

	useEffect(() => {
		if (!user) return undefined;
		let alive = true;
		apiClient
			.getTroopToday()
			.then((res) => {
				if (alive && res.data) setToday(res.data);
			})
			.catch(() => undefined);
		return () => {
			alive = false;
		};
	}, [user]);

	if (!today) return null;
	const items = itemsFor(today);
	if (items.length === 0 && today.streak < 2 && !today.teamMissedYou) return null;

	return (
		<section className="mx-auto mt-10 w-full max-w-6xl px-5 sm:px-6">
			<div className="flex flex-wrap items-center justify-between gap-2">
				<h2 className="font-display text-2xl font-semibold text-kumo-strong">Today</h2>
				{today.streak >= 2 && <span className="rounded-full border border-kumo-line px-3 py-1 text-sm font-medium text-kumo-strong">{today.streak} day streak</span>}
			</div>
			{today.teamMissedYou && <p className="mt-2 text-sm text-kumo-subtle">Your team missed you. They are glad you are back.</p>}
			<div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
				{items.map((item, i) => (
					<motion.div key={item.key} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.06 }} whileHover={{ y: -3 }}>
						<Link to={item.to} className="block h-full rounded-2xl border p-4" style={{ borderColor: `${item.color}66`, background: `${item.color}12` }}>
							<div className="text-sm font-semibold text-kumo-strong">{item.title}</div>
							<p className="mt-1 text-[13px] text-kumo-subtle">{item.text}</p>
						</Link>
					</motion.div>
				))}
			</div>
		</section>
	);
}
