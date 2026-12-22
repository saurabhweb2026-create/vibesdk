import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { PLAN_SPECS, formatRupees, type PaidPlanId } from 'shared/pricing';
import { apiClient, type TroopSitesData } from '@/lib/api-client';
import { openUpgrade } from '@/lib/upgrade';
import { SilkField } from '@/components/brand/silk-field';
import { GuestCharacter, WavingCharacter, type GuestPerson, type TroopPerson } from '@/components/brand/waving-character';

export const PANEL = 'rounded-[1.75rem] border border-white/10 bg-gradient-to-b from-white/[0.05] to-white/[0.02] p-6 shadow-[0_24px_60px_-40px_rgba(0,0,0,0.9)]';
export const INPUT =
	'w-full rounded-2xl border border-white/12 bg-black/35 px-4 py-2.5 text-[15px] text-white placeholder:text-white/35 outline-none transition-colors focus:border-[#8bf0c4]/60';
export const FIELD_LABEL = 'mb-1.5 block text-[13px] text-white/60';
export const BTN_PRIMARY = 'rounded-full bg-white px-6 py-2.5 text-sm font-medium text-black transition-colors hover:bg-white/85 disabled:opacity-50';
export const BTN_GHOST = 'rounded-full border border-white/20 px-5 py-2.5 text-sm text-white transition-colors hover:bg-white/10 disabled:opacity-50';

/** Small mono label above a panel's heading, in the teammate's colour. */
export function PanelEyebrow({ color, children, face }: { color: string; children: string; face?: string }) {
	return (
		<div className="font-label mb-3 flex items-center gap-2 text-[11px]" style={{ color }}>
			{face ? (
				<img src={`/troop/${face}-face.webp`} alt="" draggable={false} className="size-7 rounded-full bg-[#1a1b20] object-cover" style={{ boxShadow: `0 0 0 1px ${color}66` }} />
			) : (
				<span className="size-1.5 rounded-full" style={{ background: color }} />
			)}
			{children}
		</div>
	);
}

/**
 * The tool a page opens on, and words to start it with, so Bob can send the owner straight to
 * "Arjun, new bill for Ramesh" or "Zoya, a Diwali flyer". Reads ?tool= and ?say= once.
 */
export function useStartTool<T extends string>(tools: readonly T[], fallback: T): { tool: T; setTool: (tool: T) => void; said: string } {
	const [params] = useSearchParams();
	const wanted = params.get('tool') ?? '';
	const [tool, setTool] = useState<T>(() => tools.find((t) => t === wanted) ?? fallback);
	const [said] = useState(() => params.get('say') ?? '');
	useEffect(() => {
		const next = tools.find((t) => t === wanted);
		if (next) setTool(next);
		// eslint-disable-next-line react-hooks/exhaustive-deps -- follows the address only
	}, [wanted]);
	return { tool, setTool, said };
}

export function useTroopSites(includeBusinesses = false) {
	const [data, setData] = useState<TroopSitesData | null>(null);
	const [error, setError] = useState('');
	const [params, setParams] = useSearchParams();
	const [version, setVersion] = useState(0);

	useEffect(() => {
		let alive = true;
		apiClient
			.getTroopSites(includeBusinesses)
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
	}, [includeBusinesses, version]);

	const wanted = params.get('site') ?? '';
	const sites = data?.sites ?? [];
	const selectedId = sites.some((s) => s.id === wanted) ? wanted : (sites[0]?.id ?? '');
	const select = (id: string) => setParams({ site: id }, { replace: true });
	const reload = () => setVersion((v) => v + 1);

	return { data, error, sites, selectedId, select, reload };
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
			className="shrink-0 rounded-full border border-white/15 px-3 py-1 text-[13px] text-white/80 transition-colors hover:bg-white/10"
		>
			Copy
		</button>
	);
}

/** Teammate colours used across the troop pages. */
export const TEAM_COLOR = { jack: '#3b82f6', john: '#ec4899', maria: '#14b8a6', anni: '#22c55e', leo: '#f59e0b', rita: '#a78bfa', zoya: '#fb923c', arjun: '#38bdf8' } as const;

/** The teammate's colour as a filled button, the way John's and Maria's pages show their main action. */
export const accentButton = (color: string) => ({ background: color });
export const BTN_ACCENT = 'rounded-full px-6 py-2.5 text-sm font-medium text-black transition-opacity hover:opacity-90 disabled:opacity-50';

/** The header every teammate page opens with. Teammates without artwork yet show only the words. */
export function TroopHeader({
	person,
	guests,
	name,
	color,
	role,
	line,
}: {
	person?: TroopPerson;
	/** Teammates without a wardrobe, shown side by side. */
	guests?: GuestPerson[];
	name: string;
	color: string;
	role: string;
	line: string;
}) {
	return (
		<div className="relative mb-8 overflow-hidden rounded-[2rem] border border-white/10 bg-[#0e0f12] px-6 pt-8 sm:px-10">
			<SilkField intensity={0.9} />
			<div className="pointer-events-none absolute inset-0" style={{ background: `radial-gradient(ellipse at 88% 70%, ${color}38, transparent 62%)` }} />
			<div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_12%_45%,#0b0b0d_22%,transparent_78%)]" />
			<div className="relative flex items-end justify-between gap-6">
				<div className="min-w-0 max-w-xl pb-8">
					<div className="font-label inline-flex items-center gap-2 rounded-full border px-3 py-1 text-[11px]" style={{ color, borderColor: `${color}55`, background: `${color}14` }}>
						<span className="size-1.5 rounded-full" style={{ background: color }} />
						{name} / {role}
					</div>
					<h1 className="mt-4 text-3xl font-medium leading-[1.08] tracking-[-0.025em] text-white sm:text-4xl">{line}</h1>
				</div>
				{person && (
					<div className="hidden shrink-0 sm:block">
						<WavingCharacter person={person} color={color} className="h-52" />
					</div>
				)}
				{guests && guests.length > 0 && (
					<div className="hidden shrink-0 items-end gap-1 sm:flex">
						{guests.map((g, i) => (
							<GuestCharacter key={g} person={g} color={TEAM_COLOR[g]} className="h-52" delay={i * 0.6} />
						))}
					</div>
				)}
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
			<span className={FIELD_LABEL}>Website</span>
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

const PLAN_FOR: Record<'John' | 'Maria' | 'Anni', PaidPlanId> = { John: 'louie', Maria: 'jack', Anni: 'anni' };

/** Shown when a teammate is not on the user's team yet, with a way to add them from the upgrade window. */
export function LockedNotice({ agent }: { agent: 'John' | 'Maria' | 'Anni' }) {
	const plan = PLAN_FOR[agent];
	return (
		<div className={PANEL}>
			<div className="text-lg font-medium tracking-[-0.02em] text-white">{agent} is not on your team yet</div>
			<p className="mt-1.5 text-[15px] leading-relaxed text-white/65">Add {agent} with a plan from {formatRupees(PLAN_SPECS.find((spec) => spec.id === plan)?.priceInr ?? 0)} a month. Your credits and website stay as they are.</p>
			<button type="button" onClick={() => openUpgrade({ reason: 'plans', plan })} className={`mt-4 ${BTN_PRIMARY}`}>
				Add {agent}
			</button>
		</div>
	);
}
