import { useEffect, useState } from 'react';
import { apiClient } from '@/lib/api-client';

interface FeedItem {
	at: number;
	text: string;
	color: string;
}

const MINT = '#8bf0c4';

function ago(at: number): string {
	const mins = Math.max(0, Math.round((Date.now() - at) / 60000));
	if (mins < 1) return 'just now';
	if (mins < 60) return `${mins} min ago`;
	const hours = Math.round(mins / 60);
	if (hours < 24) return `${hours} h ago`;
	return `${Math.round(hours / 24)} d ago`;
}

/** Recent happenings from the team: websites built and credits used or added. */
export function ActivityFeed() {
	const [items, setItems] = useState<FeedItem[] | null>(null);

	useEffect(() => {
		let alive = true;
		Promise.all([apiClient.getUserApps().catch(() => null), apiClient.getBillingStatus().catch(() => null)]).then(([apps, billing]) => {
			if (!alive) return;
			const feed: FeedItem[] = [];
			for (const app of apps?.data?.apps ?? []) {
				if (app.createdAt) feed.push({ at: new Date(app.createdAt).getTime(), text: `Jack started the website "${app.title.length > 40 ? `${app.title.slice(0, 38).trim()}...` : app.title}"`, color: '#3b82f6' });
			}
			for (const row of billing?.data?.ledger ?? []) {
				feed.push({ at: row.at, text: `${row.reason} (${row.delta > 0 ? '+' : ''}${row.delta} credits)`, color: row.delta > 0 ? MINT : '#facc15' });
			}
			setItems(feed.sort((a, b) => b.at - a.at).slice(0, 8));
		});
		return () => {
			alive = false;
		};
	}, []);

	if (items === null) return null;
	return (
		<section className="mt-8 rounded-2xl border border-white/10 bg-white/[0.03] p-5">
			<div className="font-label text-[11px] tracking-[0.18em] text-white/50">LATEST ACTIVITY</div>
			{items.length === 0 ? (
				<p className="mt-3 text-sm text-white/55">Nothing yet. Ask Jack to build your first website and it will show up here.</p>
			) : (
				<ol className="mt-3 space-y-2.5">
					{items.map((item, i) => (
						<li key={`${item.at}-${i}`} className="flex items-start gap-3 text-sm text-white/80">
							<span className="mt-1.5 size-2 shrink-0 rounded-full" style={{ background: item.color }} />
							<span className="min-w-0 flex-1">{item.text}</span>
							<span className="shrink-0 text-xs text-white/40">{ago(item.at)}</span>
						</li>
					))}
				</ol>
			)}
		</section>
	);
}
