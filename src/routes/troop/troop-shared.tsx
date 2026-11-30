import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { apiClient, type AgentId, type TroopSitesData } from '@/lib/api-client';
import { GlyphMatrix } from '@/components/brand/glyph-matrix';
import { useOutfit, type TroopPerson } from '@/lib/outfits';

export const PANEL = 'rounded-2xl border border-white/10 bg-white/[0.03] p-5';
export const INPUT =
	'w-full rounded-xl border border-white/15 bg-black/30 px-3 py-2 text-sm text-white placeholder:text-white/35 outline-none focus:border-white/40';

export function useTroopSites() {
	const [data, setData] = useState<TroopSitesData | null>(null);
	const [error, setError] = useState('');
	const [params, setParams] = useSearchParams();

	useEffect(() => {
		let alive = true;
		apiClient
			.getTroopSites()
			.then((res) => {
				if (!alive) return;
				if (res.data) setData(res.data);
				else setError('Could not load your websites');
			})
			.catch((e: unknown) => {
				if (alive) setError(e instanceof Error ? e.message : 'Could not load your websites');
			});
		return () => {
			alive = false;
		};
	}, []);

	const wanted = params.get('site') ?? '';
	const sites = data?.sites ?? [];
	const selectedId = sites.some((s) => s.id === wanted) ? wanted : (sites[0]?.id ?? '');
	const select = (id: string) => setParams({ site: id }, { replace: true });

	return { data, error, sites, selectedId, select };
}

export async function copyText(text: string, label = 'Copied') {
	try {
		await navigator.clipboard.writeText(text);
		toast.success(label);
	} catch {
		toast.error('Could not copy. Please select the text and copy it.');
	}
}

export function CopyButton({ text, label }: { text: string; label?: string }) {
	return (
		<button
			type="button"
			onClick={() => copyText(text, label)}
			className="shrink-0 rounded-lg border border-white/15 px-2.5 py-1 text-xs text-white/80 hover:bg-white/10"
		>
			Copy
		</button>
	);
}

export function TroopHeader({ person, name, color, role, line }: { person: TroopPerson; name: string; color: string; role: string; line: string }) {
	const { faceSrc } = useOutfit();
	return (
		<div className="relative mb-8 overflow-hidden rounded-3xl border border-white/10 bg-white/[0.03] px-6 py-7 sm:px-8">
			<GlyphMatrix className="opacity-50" />
			<div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_20%_50%,#0b0b0d_20%,transparent_80%)]" />
			<div className="relative flex items-center gap-5">
				<img
					src={faceSrc(person)}
					alt={name}
					className="size-20 shrink-0 rounded-full bg-[#120c0a] object-cover ring-1 ring-white/20"
					style={{ boxShadow: `0 0 40px ${color}40` }}
					draggable={false}
				/>
				<div className="min-w-0">
					<div className="font-label text-[11px]" style={{ color }}>
						{name} / {role}
					</div>
					<div className="mt-1.5 text-2xl font-medium leading-tight tracking-[-0.03em] text-white sm:text-3xl">{line}</div>
				</div>
			</div>
		</div>
	);
}

export function SitePicker({
	sites,
	selectedId,
	onSelect,
}: {
	sites: Array<{ id: string; title: string }>;
	selectedId: string;
	onSelect: (id: string) => void;
}) {
	if (sites.length === 0) {
		return (
			<div className={PANEL}>
				<div className="text-white">You have no websites yet.</div>
				<a href="/" className="mt-2 inline-block text-sm text-[#8bf0c4] underline">
					Ask Jack to build your first website
				</a>
			</div>
		);
	}
	return (
		<label className="mb-5 block">
			<span className="mb-1.5 block text-xs tracking-wide text-white/50">Website</span>
			<select value={selectedId} onChange={(e) => onSelect(e.target.value)} className={INPUT}>
				{sites.map((s) => (
					<option key={s.id} value={s.id} className="bg-neutral-900">
						{s.title}
					</option>
				))}
			</select>
		</label>
	);
}

const AGENT_ID: Record<'John' | 'Maria' | 'Anni', AgentId> = { John: 'louie', Maria: 'jack', Anni: 'anni' };

/** Shown when a teammate is not on the user's team yet, with a free week to try them. */
export function LockedNotice({ agent }: { agent: 'John' | 'Maria' | 'Anni' }) {
	const [busy, setBusy] = useState(false);
	const tryFree = async () => {
		setBusy(true);
		try {
			await apiClient.startTrial(AGENT_ID[agent]);
			window.location.reload();
		} catch {
			// the API client already shows the reason
			setBusy(false);
		}
	};
	return (
		<div className={PANEL}>
			<div className="font-semibold text-white">{agent} is not on your team yet</div>
			<p className="mt-1 text-sm text-white/65">You picked your team when you joined. Try {agent} free for 7 days, then keep {agent === 'John' ? 'him' : 'her'} with a plan from the Upgrade button at the top right.</p>
			<button type="button" disabled={busy} onClick={() => void tryFree()} className="mt-3 rounded-full bg-white px-5 py-2 text-sm font-semibold text-black disabled:opacity-50">
				{busy ? 'Starting…' : `Try ${agent} free for 7 days`}
			</button>
		</div>
	);
}
