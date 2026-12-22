import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { apiClient, type AdCopy, type AdKind, type AdNetwork, type AdResults, type ChannelVideo, type NetworkAdRow, type SocialStatus } from '@/lib/api-client';
import { INPUT, PANEL } from './troop-shared';

const PINK = '#ec4899';

const KINDS: Array<{ id: AdKind; label: string; network: AdNetwork; networkLabel: string; note: string; minBudget: number; headline: number; headlines: number; description: number; descriptions: number }> = [
	{
		id: 'google_search',
		label: 'Google Search',
		network: 'google_ads',
		networkLabel: 'Google Ads',
		note: 'Shows when people near you search for what you sell. You pay only when someone clicks.',
		minBudget: 100,
		headline: 30,
		headlines: 15,
		description: 90,
		descriptions: 4,
	},
	{
		id: 'youtube',
		label: 'YouTube',
		network: 'google_ads',
		networkLabel: 'Google Ads',
		note: 'Runs one of your YouTube videos on YouTube, in Shorts and before other videos.',
		minBudget: 500,
		headline: 40,
		headlines: 5,
		description: 90,
		descriptions: 5,
	},
	{
		id: 'linkedin',
		label: 'LinkedIn',
		network: 'linkedin_ads',
		networkLabel: 'LinkedIn Ads',
		note: 'A text ad shown to professionals in India. Good for services sold to businesses.',
		minBudget: 850,
		headline: 25,
		headlines: 1,
		description: 75,
		descriptions: 1,
	},
];

interface Draft {
	headlines: string;
	longHeadline: string;
	descriptions: string;
	keywords: string;
}
const EMPTY: Draft = { headlines: '', longHeadline: '', descriptions: '', keywords: '' };
const KIND_LABEL: Record<AdKind, string> = { google_search: 'Google Search', youtube: 'YouTube', linkedin: 'LinkedIn' };

/** A square logo from the business name, which YouTube ads need. */
function drawLogo(name: string): string {
	const canvas = document.createElement('canvas');
	canvas.width = 512;
	canvas.height = 512;
	const ctx = canvas.getContext('2d');
	if (!ctx) return '';
	const gradient = ctx.createLinearGradient(0, 0, 512, 512);
	gradient.addColorStop(0, '#ec4899');
	gradient.addColorStop(1, '#8b5cf6');
	ctx.fillStyle = gradient;
	ctx.fillRect(0, 0, 512, 512);
	ctx.fillStyle = '#ffffff';
	ctx.font = '700 280px system-ui, -apple-system, Segoe UI, sans-serif';
	ctx.textAlign = 'center';
	ctx.textBaseline = 'middle';
	ctx.fillText((name.trim()[0] ?? 'A').toUpperCase(), 256, 276);
	return canvas.toDataURL('image/png');
}

const lines = (text: string): string[] =>
	text
		.split('\n')
		.map((l) => l.trim())
		.filter(Boolean);

interface Props {
	appId: string;
	brand: string;
}

/** Paid ads on Google Search, YouTube and LinkedIn, each in the owner's own ad account. */
export function NetworkAds({ appId, brand }: Props) {
	const [status, setStatus] = useState<SocialStatus | null>(null);
	const [kind, setKind] = useState<AdKind>('google_search');
	const [draft, setDraft] = useState<Draft>(EMPTY);
	const [goal, setGoal] = useState('');
	const [budget, setBudget] = useState(300);
	const [days, setDays] = useState(7);
	const [videos, setVideos] = useState<ChannelVideo[]>([]);
	const [videoId, setVideoId] = useState('');
	const [ads, setAds] = useState<NetworkAdRow[]>([]);
	const [results, setResults] = useState<Record<string, AdResults>>({});
	const [busy, setBusy] = useState('');

	const spec = KINDS.find((k) => k.id === kind) ?? KINDS[0];
	const copy: AdCopy = {
		headlines: lines(draft.headlines).slice(0, spec.headlines),
		longHeadline: draft.longHeadline.trim(),
		descriptions: lines(draft.descriptions).slice(0, spec.descriptions),
		keywords: kind === 'google_search' ? lines(draft.keywords).slice(0, 20) : [],
	};
	const account = status?.accounts.find((a) => a.platform === spec.network);
	const youtube = status?.accounts.find((a) => a.platform === 'youtube');

	const refresh = useCallback(() => {
		apiClient.getSocialStatus().then((r) => r.data && setStatus(r.data)).catch(() => undefined);
		apiClient.getNetworkAds().then((r) => setAds(r.data?.ads.filter((a) => a.appId === appId) ?? [])).catch(() => undefined);
	}, [appId]);

	useEffect(() => {
		refresh();
		// Coming back from the sign-in tab, pick up the new connection.
		const onFocus = () => refresh();
		window.addEventListener('focus', onFocus);
		return () => window.removeEventListener('focus', onFocus);
	}, [refresh]);

	useEffect(() => {
		setDraft(EMPTY);
		setBudget((b) => Math.max(b, spec.minBudget));
	}, [kind, spec.minBudget]);

	useEffect(() => {
		if (kind !== 'youtube' || !youtube) return;
		apiClient
			.getYouTubeVideos()
			.then((r) => {
				const list = r.data?.videos ?? [];
				setVideos(list);
				setVideoId((v) => v || list[0]?.id || '');
			})
			.catch(() => undefined);
	}, [kind, youtube]);

	if (!status) return null;
	const available = status.available.includes(spec.network);

	const connect = async () => {
		// Open the tab first, so the browser does not block it as a popup.
		const tab = window.open('', '_blank');
		try {
			const res = await apiClient.connectSocial(spec.network);
			if (!res.data?.url) throw new Error('Could not start the sign-in');
			if (tab) tab.location.href = res.data.url;
			else window.location.href = res.data.url;
		} catch (error) {
			tab?.close();
			toast.error(error instanceof Error ? error.message : 'Could not start the sign-in');
		}
	};

	const write = async () => {
		setBusy('write');
		try {
			const res = await apiClient.writeNetworkAd(appId, kind, goal);
			const written = res.data?.copy;
			if (written) setDraft({ headlines: written.headlines.join('\n'), longHeadline: written.longHeadline, descriptions: written.descriptions.join('\n'), keywords: written.keywords.join('\n') });
		} catch {
			// the API client already shows the reason
		}
		setBusy('');
	};

	const launch = async () => {
		const total = budget * days;
		if (!window.confirm(`Start this ${spec.label} ad now? ${spec.networkLabel} will charge your ad account up to ${budget} a day for ${days} days (${total} in all).`)) return;
		setBusy('launch');
		try {
			const res = await apiClient.launchNetworkAd({
				appId,
				kind,
				copy,
				dailyBudget: budget,
				days,
				youtubeVideoId: kind === 'youtube' ? videoId : undefined,
				logo: kind === 'youtube' ? drawLogo(brand) : undefined,
			});
			const ad = res.data?.ad;
			if (ad?.status === 'active') toast.success(`Your ${spec.label} ad is live. It may take a few hours to start showing while it is reviewed.`);
			else toast.error(`${spec.networkLabel} did not start the ad: ${ad?.error ?? 'unknown reason'}`);
			if (ad) setAds((list) => [ad, ...list]);
		} catch {
			// the API client already shows the reason
		}
		setBusy('');
	};

	const toggle = async (ad: NetworkAdRow) => {
		setBusy(ad.id);
		try {
			const res = await apiClient.setNetworkAdRunning(ad.id, ad.status !== 'active');
			const updated = res.data?.ad;
			if (updated) setAds((list) => list.map((a) => (a.id === updated.id ? updated : a)));
		} catch {
			// the API client already shows the reason
		}
		setBusy('');
	};

	const loadResults = async (ad: NetworkAdRow) => {
		try {
			const res = await apiClient.getNetworkAdResults(ad.id);
			if (res.data) setResults((r) => ({ ...r, [ad.id]: res.data as AdResults }));
		} catch {
			// the API client already shows the reason
		}
	};

	const ready =
		copy.headlines.length >= (kind === 'google_search' ? 3 : 1) &&
		copy.descriptions.length >= (kind === 'google_search' ? 2 : 1) &&
		(kind !== 'google_search' || copy.keywords.length > 0) &&
		(kind !== 'youtube' || (videoId !== '' && copy.longHeadline !== '')) &&
		budget >= spec.minBudget;

	return (
		<div className={`${PANEL} mt-4`}>
			<div className="text-sm font-medium text-white">Run ads on Google, YouTube and LinkedIn</div>
			<div className="mt-1 text-[13px] text-white/55">John writes the ad. You check it, set the budget and start it. It runs in your own ad account, with your own billing.</div>

			<div className="mt-3 flex flex-wrap gap-2">
				{KINDS.map((k) => (
					<button
						key={k.id}
						type="button"
						onClick={() => setKind(k.id)}
						className={`rounded-full border px-3 py-1 text-[13px] transition-colors ${kind === k.id ? 'border-transparent text-black' : 'border-white/15 text-white/75 hover:bg-white/10'}`}
						style={kind === k.id ? { background: PINK } : undefined}
					>
						{k.label}
					</button>
				))}
			</div>
			<div className="mt-2 text-[13px] text-white/55">{spec.note}</div>

			{!available ? (
				<div className="mt-3 text-[13px] text-white/55">{spec.label} ads are being switched on for AlwaysBro. Check back soon.</div>
			) : !account ? (
				<button type="button" onClick={() => void connect()} className="mt-3 rounded-full bg-white px-4 py-1.5 text-sm font-medium text-black">
					Connect {spec.networkLabel}
				</button>
			) : (
				<>
					<div className="mt-3 text-[13px] text-white/60">
						Ad account: <span className="text-white/85">{account.name}</span>
					</div>
					{kind === 'youtube' && !youtube && <div className="mt-2 text-[13px] text-white/55">Connect your YouTube channel in "John posts for you" above, so John can pick one of your videos.</div>}
					{kind === 'youtube' && youtube && videos.length === 0 && <div className="mt-2 text-[13px] text-white/55">Your channel has no videos yet. Post a Short from the video studio first.</div>}
					{kind === 'youtube' && videos.length > 0 && (
						<div className="mt-3 flex gap-2 overflow-x-auto pb-1">
							{videos.map((v) => (
								<button key={v.id} type="button" onClick={() => setVideoId(v.id)} className={`w-28 shrink-0 rounded-xl border p-1 text-left ${videoId === v.id ? 'border-[#ec4899]' : 'border-white/10'}`}>
									{v.thumbnail && <img src={v.thumbnail} alt="" className="aspect-video w-full rounded-lg object-cover" />}
									<div className="mt-1 line-clamp-2 text-[11px] text-white/70">{v.title}</div>
								</button>
							))}
						</div>
					)}
					<input value={goal} onChange={(e) => setGoal(e.target.value)} placeholder="What should this ad do? e.g. more bookings for bridal makeup in Noida" className={`${INPUT} mt-3`} />
					<button type="button" onClick={() => void write()} disabled={busy !== ''} className="mt-3 rounded-full px-4 py-1.5 text-sm font-medium text-black disabled:opacity-50" style={{ background: PINK }}>
						{busy === 'write' ? 'John is writing…' : draft.headlines ? 'Write another' : 'Let John write the ad'}
					</button>

					{draft.headlines !== '' && (
						<div className="mt-4 space-y-3 text-[13px] text-white/60">
							<label className="block">
								Headlines, one per line ({spec.headline} characters each{spec.headlines > 1 ? `, up to ${spec.headlines}` : ''})
								<textarea
									value={draft.headlines}
									onChange={(e) => setDraft((d) => ({ ...d, headlines: e.target.value }))}
									rows={Math.min(spec.headlines, 6)}
									className={INPUT}
								/>
							</label>
							{copy.headlines.some((h) => h.length > spec.headline) && <div className="text-[#fca5a5]">A headline is longer than {spec.headline} characters.</div>}
							{kind === 'youtube' && (
								<label className="block">
									Long headline (90 characters)
									<input value={draft.longHeadline} maxLength={90} onChange={(e) => setDraft((d) => ({ ...d, longHeadline: e.target.value }))} className={INPUT} />
								</label>
							)}
							<label className="block">
								Descriptions, one per line ({spec.description} characters each)
								<textarea
									value={draft.descriptions}
									onChange={(e) => setDraft((d) => ({ ...d, descriptions: e.target.value }))}
									rows={Math.min(spec.descriptions, 4)}
									className={INPUT}
								/>
							</label>
							{copy.descriptions.some((d) => d.length > spec.description) && <div className="text-[#fca5a5]">A description is longer than {spec.description} characters.</div>}
							{kind === 'google_search' && (
								<label className="block">
									Search phrases, one per line
									<textarea value={draft.keywords} onChange={(e) => setDraft((d) => ({ ...d, keywords: e.target.value }))} rows={5} className={INPUT} />
								</label>
							)}
							<div className="grid grid-cols-2 gap-2">
								<label>
									Per day (minimum {spec.minBudget})
									<input type="number" min={spec.minBudget} max={50000} value={budget} onChange={(e) => setBudget(Number(e.target.value))} className={INPUT} />
								</label>
								<label>
									Days
									<input type="number" min={1} max={30} value={days} onChange={(e) => setDays(Number(e.target.value))} className={INPUT} />
								</label>
							</div>
							<button type="button" onClick={() => void launch()} disabled={busy !== '' || !ready} className="rounded-full bg-white px-5 py-2 text-sm font-medium text-black disabled:opacity-40">
								{busy === 'launch' ? 'Starting…' : `Start ${spec.label} ad (${budget * days} in all at most)`}
							</button>
						</div>
					)}
				</>
			)}

			{ads.length > 0 && (
				<div className="mt-4 space-y-2 border-t border-white/10 pt-3 text-[13px] text-white/60">
					{ads.slice(0, 8).map((a) => (
						<div key={a.id}>
							<div className="flex items-center justify-between gap-3">
								<span className="line-clamp-1">
									{KIND_LABEL[a.kind]}: {a.title}
								</span>
								<span className="flex shrink-0 items-center gap-2">
									{a.status === 'failed' ? (
										<span className="text-[#fca5a5]">Not started</span>
									) : (
										<>
											<span>
												{a.status === 'active' ? 'Live' : 'Paused'}, {a.currency} {a.dailyBudget}/day
											</span>
											<button type="button" onClick={() => void loadResults(a)} className="underline">
												Results
											</button>
											<button type="button" onClick={() => void toggle(a)} disabled={busy !== ''} className="underline disabled:opacity-40">
												{a.status === 'active' ? 'Pause' : 'Restart'}
											</button>
										</>
									)}
								</span>
							</div>
							{a.status === 'failed' && a.error && <div className="mt-0.5 text-[12px] text-white/45">{a.error}</div>}
							{results[a.id] && (
								<div className="mt-0.5 text-[12px] text-white/50">
									{results[a.id].impressions} views, {results[a.id].clicks} clicks, {a.currency} {results[a.id].spent} spent
								</div>
							)}
						</div>
					))}
				</div>
			)}
		</div>
	);
}
