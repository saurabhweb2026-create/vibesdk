import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { apiClient } from '@/lib/api-client';
import type { AdminLogin, AdminOverviewData, AdminUserDetail, AdminUserRow } from '@/lib/api-client';
import { formatRupees } from 'shared/pricing';

const stamp = (sec: number | null): string =>
	sec ? new Date(sec * 1000).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'Never';

const ago = (sec: number | null): string => {
	if (!sec) return 'Never';
	const diff = Math.max(0, Date.now() / 1000 - sec);
	if (diff < 90) return 'Just now';
	if (diff < 3600) return `${Math.floor(diff / 60)} min ago`;
	if (diff < 86_400) return `${Math.floor(diff / 3600)} h ago`;
	return `${Math.floor(diff / 86_400)} d ago`;
};

function Card({ label, value, note }: { label: string; value: string | number; note?: string }) {
	return (
		<div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4">
			<div className="text-xs uppercase tracking-wide text-white/50">{label}</div>
			<div className="mt-1 text-3xl font-semibold">{value}</div>
			{note && <div className="mt-1 text-xs text-white/45">{note}</div>}
		</div>
	);
}

export default function Admin() {
	const [overview, setOverview] = useState<AdminOverviewData | null>(null);
	const [logins, setLogins] = useState<AdminLogin[]>([]);
	const [users, setUsers] = useState<AdminUserRow[]>([]);
	const [total, setTotal] = useState(0);
	const [query, setQuery] = useState('');
	const [offset, setOffset] = useState(0);
	const [detail, setDetail] = useState<AdminUserDetail | null>(null);
	const [denied, setDenied] = useState(false);
	const [loading, setLoading] = useState(true);

	const loadUsers = useCallback(async (q: string, from: number) => {
		try {
			const res = await apiClient.getAdminUsers(q, from);
			if (res.data) {
				setUsers(res.data.users);
				setTotal(res.data.total);
			}
		} catch {
			setDenied(true);
		}
	}, []);

	useEffect(() => {
		void (async () => {
			try {
				const res = await apiClient.getAdminOverview();
				if (res.data) {
					setOverview(res.data.overview);
					setLogins(res.data.logins);
				}
				await loadUsers('', 0);
			} catch {
				setDenied(true);
			}
			setLoading(false);
		})();
	}, [loadUsers]);

	const search = (value: string) => {
		setQuery(value);
		setOffset(0);
		void loadUsers(value, 0);
	};

	const page = (next: number) => {
		setOffset(next);
		void loadUsers(query, next);
	};

	// The tab opens first so the browser does not treat it as a blocked popup, then points at the preview link.
	const openSite = async (appId: string) => {
		const tab = window.open('about:blank', '_blank');
		try {
			const res = await apiClient.getAdminAppPreview(appId);
			if (res.data && tab) tab.location.href = res.data.url;
			else tab?.close();
		} catch {
			tab?.close();
		}
	};

	const rebuildSite = async (appId: string) => {
		try {
			const res = await apiClient.rebuildAdminAppPreview(appId);
			toast[res.data?.built ? 'success' : 'error'](res.data?.built ? 'Preview built. Press Open.' : 'Nothing to build yet for this website.');
		} catch {
			// the API client already shows the reason
		}
	};

	const open = async (id: string) => {
		try {
			const res = await apiClient.getAdminUser(id);
			if (res.data) setDetail(res.data.detail);
		} catch {
			setDetail(null);
		}
	};

	if (loading) return <div className="p-10 text-white/60">Loading...</div>;
	if (denied || !overview) return <div className="p-10 text-white/60">Page not found.</div>;

	return (
		<div className="mx-auto max-w-7xl px-4 py-8 text-white sm:px-6">
			<h1 className="font-display text-3xl font-bold">Admin</h1>
			<p className="mt-1 text-sm text-white/50">Everyone who has signed up and what they are doing. Only you can see this page.</p>

			<div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-4">
				<Card label="Users" value={overview.users.total} note={`${overview.users.today} today, ${overview.users.week} this week`} />
				<Card label="Active" value={overview.users.active24h} note={`last 24 hours, ${overview.users.active7d} in 7 days`} />
				<Card label="Websites" value={overview.sites.total} note={`${overview.sites.public} public`} />
				<Card label="Meta connected" value={overview.meta.connected} />
				<Card label="Plan revenue" value={formatRupees(overview.revenue.subscriptionsInr)} note="total received" />
				<Card label="Top-ups" value={formatRupees(overview.revenue.topUpsInr)} note="total received" />
				<Card label="Credits used" value={overview.creditsUsed.toLocaleString('en-IN')} note="paid credits" />
				{overview.returns.map((r) => (
					<Card
						key={r.day}
						label={`Came back after day ${r.day}`}
						value={r.eligible > 0 ? `${Math.round((r.returned / r.eligible) * 100)}%` : 'n/a'}
						note={`${r.returned} of ${r.eligible} accounts`}
					/>
				))}
				<Card label="Paying plans" value={overview.plans.reduce((n, p) => n + p.count, 0)} note={overview.plans.map((p) => `${p.plan} ${p.count}`).join(', ') || 'none yet'} />
			</div>

			<div className="mt-8 grid gap-6 lg:grid-cols-[2fr_1fr]">
				<section className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
					<div className="flex flex-wrap items-center justify-between gap-3">
						<h2 className="font-display text-xl font-semibold">Users ({total})</h2>
						<input
							value={query}
							onChange={(e) => search(e.target.value)}
							placeholder="Search name or email"
							className="w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-sm outline-none focus:border-white/40 sm:w-64"
						/>
					</div>
					<div className="mt-3 overflow-x-auto">
						<table className="w-full text-left text-sm">
							<thead className="text-xs uppercase text-white/45">
								<tr><th className="py-2 pr-3">User</th><th className="pr-3">Joined</th><th className="pr-3">Last seen</th><th className="pr-3">Sites</th><th className="pr-3">Plan</th><th>Credits</th></tr>
							</thead>
							<tbody>
								{users.map((u) => (
									<tr key={u.id} onClick={() => void open(u.id)} className="cursor-pointer border-t border-white/5 hover:bg-white/5">
										<td className="py-2 pr-3"><div className="font-medium">{u.name}</div><div className="text-xs text-white/50">{u.email}</div></td>
										<td className="pr-3 text-white/70">{stamp(u.createdAt)}</td>
										<td className="pr-3 text-white/70">{ago(u.lastActiveAt)}</td>
										<td className="pr-3">{u.sites}</td>
										<td className="pr-3">{u.plans.length > 0 ? u.plans.join(', ') : 'free'}</td>
										<td>{u.credits}</td>
									</tr>
								))}
							</tbody>
						</table>
					</div>
					<div className="mt-3 flex items-center justify-between text-sm text-white/60">
						<span>{total === 0 ? 'No users' : `${offset + 1} to ${Math.min(offset + 50, total)} of ${total}`}</span>
						<span className="flex gap-2">
							<button type="button" disabled={offset === 0} onClick={() => page(Math.max(0, offset - 50))} className="rounded-lg bg-white/10 px-3 py-1 disabled:opacity-40">Previous</button>
							<button type="button" disabled={offset + 50 >= total} onClick={() => page(offset + 50)} className="rounded-lg bg-white/10 px-3 py-1 disabled:opacity-40">Next</button>
						</span>
					</div>
				</section>

				<section className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
					<h2 className="font-display text-xl font-semibold">Recent logins</h2>
					<div className="mt-2 max-h-[560px] divide-y divide-white/5 overflow-y-auto text-sm">
						{logins.map((l, i) => (
							<div key={`${l.at}-${i}`} className="py-2">
								<div className="font-medium">{l.name}</div>
								<div className="text-xs text-white/50">{l.email}</div>
								<div className="text-xs text-white/40">{stamp(l.at)} · {l.device}</div>
							</div>
						))}
					</div>
				</section>
			</div>

			{detail && (
				<div className="fixed inset-0 z-50 flex justify-end bg-black/60" onClick={() => setDetail(null)}>
					<div className="h-full w-full max-w-md overflow-y-auto border-l border-white/10 bg-[#0b0b14] p-5" onClick={(e) => e.stopPropagation()}>
						<div className="flex items-start justify-between gap-3">
							<div>
								<div className="font-display text-xl font-bold">{detail.user.name}</div>
								<div className="text-sm text-white/55">{detail.user.email}</div>
							</div>
							<button type="button" onClick={() => setDetail(null)} className="rounded-full bg-white/10 px-3 py-1 text-sm">Close</button>
						</div>
						<div className="mt-4 grid grid-cols-2 gap-2 text-sm">
							<Card label="Plan" value={detail.user.plans.join(', ') || 'Free'} />
							<Card label="Credits" value={detail.user.credits} />
							<Card label="Posts" value={detail.posts} />
							<Card label="WhatsApp chats" value={detail.chats} />
						</div>
						<h3 className="mt-5 font-semibold">Websites</h3>
						<div className="mt-1 divide-y divide-white/5 text-sm">
							{detail.apps.length === 0 && <div className="py-2 text-white/50">None yet</div>}
							{detail.apps.map((a) => (
								<div key={a.id} className="flex items-center justify-between gap-3 py-1.5">
									<div className="min-w-0"><div className="truncate">{a.title}</div><div className="text-xs text-white/45">{a.visibility} · {stamp(a.createdAt)}</div></div>
									<button type="button" onClick={() => void openSite(a.id)} className="shrink-0 rounded-lg border border-[#8bf0c4]/50 px-3 py-1 text-xs text-[#8bf0c4] hover:bg-[#8bf0c4] hover:text-black">Open</button>
									<button type="button" onClick={() => void rebuildSite(a.id)} className="shrink-0 rounded-lg border border-white/25 px-3 py-1 text-xs text-white/80 hover:bg-white/10">Rebuild</button>
								</div>
							))}
						</div>
						<h3 className="mt-5 font-semibold">Logins</h3>
						<div className="mt-1 divide-y divide-white/5 text-sm">
							{detail.logins.map((l, i) => (
								<div key={`${l.at}-${i}`} className="flex justify-between gap-3 py-1.5"><span>{l.device}</span><span className="text-white/45">{stamp(l.at)}</span></div>
							))}
						</div>
						<h3 className="mt-5 font-semibold">Credits history</h3>
						<div className="mt-1 divide-y divide-white/5 text-sm">
							{detail.ledger.length === 0 && <div className="py-2 text-white/50">No credit activity</div>}
							{detail.ledger.map((r, i) => (
								<div key={`${r.at}-${i}`} className="flex justify-between gap-3 py-1.5"><span>{r.reason}</span><span className={r.delta > 0 ? 'text-emerald-300' : 'text-white/70'}>{r.delta > 0 ? '+' : ''}{r.delta}</span></div>
							))}
						</div>
					</div>
				</div>
			)}
		</div>
	);
}
