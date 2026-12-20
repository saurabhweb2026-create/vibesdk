import { useEffect, useState, type ComponentType } from 'react';
import { useSearchParams } from 'react-router';
import { toast } from 'sonner';
import {
	CalendarBlankIcon,
	CheckCircleIcon,
	LightbulbIcon,
	MegaphoneIcon,
	PencilSimpleLineIcon,
	UploadSimpleIcon,
	type IconProps,
} from '@phosphor-icons/react';
import { apiClient, type MetaPostRow, type MetaStatus } from '@/lib/api-client';
import { canListen, useListen } from '@/lib/voice';
import { useMetaStatus } from '@/components/meta-post-dialog';
import { MarketingCouncil } from './marketing-council';
import { ContentCalendar } from './content-calendar';
import { QuickCampaign } from './quick-campaign';
import { AdLauncher } from './ad-launcher';
import { UploadStudio } from './upload-studio';
import { BusinessPanel } from './business-panel';
import { INPUT, LockedNotice, PANEL, TroopHeader, useTroopSites } from './troop-shared';

const PINK = '#ec4899';
/** John's pink, deepened so it reads on the light page. */
const PINK_INK = '#be185d';

/** A light card on the light page. */
const CARD = 'lp-card-shadow rounded-3xl border border-white/10 bg-black p-5';
const STEP = 'flex size-7 shrink-0 items-center justify-center rounded-full text-[13px] font-semibold';

type Tool = 'make' | 'upload' | 'plan' | 'ad' | 'ideas';

const TOOLS: Array<{ id: Tool; label: string; line: string; Icon: ComponentType<IconProps> }> = [
	{ id: 'make', label: 'Make a post', line: 'Tell John what you need', Icon: PencilSimpleLineIcon },
	{ id: 'upload', label: 'Post my photo', line: 'Upload a picture or video', Icon: UploadSimpleIcon },
	{ id: 'plan', label: 'Plan my month', line: 'A month of posts to approve', Icon: CalendarBlankIcon },
	{ id: 'ad', label: 'Run an ad', line: 'Customers message you on WhatsApp', Icon: MegaphoneIcon },
	{ id: 'ideas', label: 'Get advice', line: 'Ask experts a business question', Icon: LightbulbIcon },
];

function StepBadge({ n, done }: { n: number; done: boolean }) {
	if (done) return <CheckCircleIcon className="size-7 shrink-0" weight="fill" style={{ color: '#0b8a5e' }} />;
	return (
		<span className={STEP} style={{ background: `${PINK}1f`, color: PINK_INK }}>
			{n}
		</span>
	);
}

/** Step two: Facebook and Instagram, with what John has posted lately. */
function MetaStep({ status, refresh }: { status: MetaStatus | null; refresh: () => Promise<void> }) {
	const [busy, setBusy] = useState(false);

	useEffect(() => {
		const url = new URL(window.location.href);
		const result = url.searchParams.get('meta');
		if (!result) return;
		if (result === 'connected') toast.success('Meta connected. John can post for you now.');
		else toast.error(`Could not connect Meta. ${url.searchParams.get('reason') ?? 'Please try again.'}`);
		url.searchParams.delete('meta');
		url.searchParams.delete('reason');
		window.history.replaceState(null, '', url.toString());
		void refresh();
	}, [refresh]);

	const connect = async (mode: 'post' | 'ads' = 'post') => {
		setBusy(true);
		try {
			const res = await apiClient.getMetaConnectUrl(mode);
			if (res.data?.url) {
				window.location.href = res.data.url;
				return;
			}
		} catch {
			// the API client already shows the reason
		}
		setBusy(false);
	};

	const unlink = async () => {
		setBusy(true);
		try {
			await apiClient.disconnectMeta();
			await refresh();
		} catch {
			// the API client already shows the reason
		}
		setBusy(false);
	};

	const connected = !!status?.connected;
	return (
		<div className={CARD}>
			<div className="flex items-start gap-3">
				<StepBadge n={2} done={connected} />
				<div className="min-w-0 flex-1">
					<div className="text-[15px] font-semibold text-white">Facebook and Instagram</div>
					<div className="mt-0.5 text-[13px] leading-relaxed text-white/60">
						{!status
							? 'Checking…'
							: !status.configured
								? 'Posting is being set up on AlwaysBro.'
								: connected
									? `Connected to ${status.pageName}${status.instagramName ? ` and @${status.instagramName}` : ''}`
									: 'Connect once, then John posts for you.'}
					</div>
				</div>
			</div>
			{status?.configured && (
				<div className="mt-4 flex flex-wrap items-center gap-2">
					{connected ? (
						<>
							{!status.adsReady && (
								<button type="button" disabled={busy} onClick={() => void connect('ads')} className="rounded-full border border-white/20 px-4 py-1.5 text-[13px] font-medium text-white disabled:opacity-50">
									Allow ads too
								</button>
							)}
							<button type="button" disabled={busy} onClick={() => void unlink()} className="text-[13px] text-white/55 underline">
								Disconnect
							</button>
						</>
					) : (
						<button type="button" disabled={busy} onClick={() => void connect()} className="rounded-full px-5 py-2 text-sm font-semibold text-black disabled:opacity-50" style={{ background: PINK_INK }}>
							{busy ? 'Opening Meta…' : 'Connect Facebook and Instagram'}
						</button>
					)}
				</div>
			)}
		</div>
	);
}

/** Recent and scheduled posts, shown once Meta is connected. */
function PostQueue({ status, refresh }: { status: MetaStatus | null; refresh: () => Promise<void> }) {
	if (!status?.connected) return null;
	const queue = status.posts.filter((p) => p.status === 'scheduled' || p.status === 'failed' || p.status === 'posted').slice(0, 6);
	if (queue.length === 0) return null;

	const cancel = async (id: string) => {
		try {
			await apiClient.cancelMetaPost(id);
			await refresh();
		} catch {
			// the API client already shows the reason
		}
	};

	return (
		<div className={`${CARD} mt-6`}>
			<div className="text-[15px] font-semibold text-white">Your posts</div>
			<div className="mt-3 divide-y divide-white/10">
				{queue.map((p) => (
					<div key={p.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
						<span className="line-clamp-1 text-white/80">{p.message}</span>
						<span className="flex shrink-0 items-center gap-2 text-[13px] text-white/55">
							{p.status === 'scheduled' && p.scheduledAt
								? `Scheduled ${new Date(p.scheduledAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}`
								: p.status === 'failed'
									? `Failed: ${p.error ?? 'unknown'}`
									: resultsLine(p)}
							{p.status === 'scheduled' && (
								<button type="button" onClick={() => void cancel(p.id)} className="underline">
									Cancel
								</button>
							)}
						</span>
					</div>
				))}
			</div>
		</div>
	);
}

/** Posted, with how many people reacted once Meta has answered. */
function resultsLine(p: MetaPostRow): string {
	if (p.likes === null && p.comments === null) return 'Posted';
	const parts = [`${p.likes ?? 0} likes`, `${p.comments ?? 0} comments`];
	if (p.shares) parts.push(`${p.shares} shares`);
	return `Posted · ${parts.join(' · ')}`;
}

export default function LouiePage() {
	const { data, error, sites, selectedId, select, reload } = useTroopSites(true);
	const { status: meta, refresh: refreshMeta } = useMetaStatus();
	// A spoken request from Bob arrives as ?say= and is made straight away.
	const [params] = useSearchParams();
	const [ask, setAsk] = useState(params.get('say') ?? '');
	const [typed, setTyped] = useState('');
	const [tool, setTool] = useState<Tool>('make');
	const { listen, listening } = useListen();
	const brand = sites.find((x) => x.id === selectedId)?.title ?? 'AlwaysBro';
	const ready = !!data?.access.louie;

	const askJohn = (text: string) => {
		const request = text.trim();
		if (request.length < 3) return;
		setAsk(request);
		setTyped('');
	};

	const askByVoice = () => {
		listen()
			.then(askJohn)
			.catch(() => toast.error('John could not hear you. Please type it instead.'));
	};

	return (
		<div data-mode="light" className="lp mx-3 my-5 max-w-5xl rounded-[2rem] bg-[var(--lp-bg)] px-4 py-6 text-white sm:mx-auto sm:my-8 sm:px-8 sm:py-8">
			<title>John - AlwaysBro</title>
			<div className="lp-dark">
				<TroopHeader person="john" name="John" color={PINK} role="Ads and posts" line="I make your posts and ads, and post them for you." />
			</div>
			{error && <div className={CARD}>{error}</div>}
			{data && !ready && (
				<div className="lp-dark rounded-[2rem] bg-[#0b0b0d] p-3">
					<LockedNotice agent="John" />
				</div>
			)}
			{data && ready && (
				<>
					<div className="grid gap-4 md:grid-cols-2">
						<div className={CARD}>
							<div className="flex items-start gap-3">
								<StepBadge n={1} done={sites.length > 0} />
								<div className="min-w-0 flex-1">
									<div className="text-[15px] font-semibold text-white">Your business</div>
									<div className="mt-0.5 text-[13px] leading-relaxed text-white/60">John learns what you sell from your website.</div>
								</div>
							</div>
							{sites.length > 0 && (
								<select value={selectedId} onChange={(e) => select(e.target.value)} aria-label="Business" className={`${INPUT} mt-4`}>
									{sites.map((s) => (
										<option key={s.id} value={s.id}>
											{s.title}
										</option>
									))}
								</select>
							)}
							<div className="mt-3">
								<BusinessPanel
									color={PINK_INK}
									empty={sites.length === 0}
									onAdded={(id) => {
										select(id);
										reload();
									}}
								/>
							</div>
						</div>
						<MetaStep status={meta} refresh={refreshMeta} />
					</div>

					{selectedId && (
						<>
							<h2 className="mt-9 text-xl font-semibold tracking-[-0.02em] text-white">What should John do?</h2>
							<div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
								{TOOLS.map(({ id, label, line, Icon }) => {
									const on = tool === id;
									return (
										<button
											key={id}
											type="button"
											onClick={() => setTool(id)}
											aria-pressed={on}
											className={`lp-card-shadow flex flex-col items-start gap-3 rounded-2xl border bg-black p-4 text-left transition-colors ${on ? '' : 'border-white/10 hover:border-white/25'}`}
											style={on ? { borderColor: PINK_INK, boxShadow: `0 0 0 1px ${PINK_INK}` } : undefined}
										>
											<span className="flex size-10 items-center justify-center rounded-full" style={{ background: on ? PINK_INK : `${PINK}1a` }}>
												<Icon className="size-5" weight="duotone" style={{ color: on ? '#fff' : PINK_INK }} />
											</span>
											<span>
												<span className="block text-[15px] font-semibold text-white">{label}</span>
												<span className="mt-0.5 block text-[12.5px] leading-snug text-white/55">{line}</span>
											</span>
										</button>
									);
								})}
							</div>

							<div className="lp-dark mt-5 flex flex-col gap-4 rounded-[2rem] bg-[#0b0b0d] p-3 sm:p-4 [&>*]:mt-0!">
								{tool === 'make' && (
									<>
										<form
											className={PANEL}
											onSubmit={(e) => {
												e.preventDefault();
												askJohn(typed);
											}}
										>
											<div className="text-lg font-medium tracking-[-0.02em] text-white">What should the post be about?</div>
											<p className="mt-1 text-[14px] text-white/60">Type or speak it. John writes the words and makes the picture for {brand}.</p>
											<div className="mt-4 flex flex-col gap-2 sm:flex-row">
												<input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Diwali offer, new arrivals, weekend discount…" className={`${INPUT} min-w-0 flex-1`} data-voice="off" />
												<div className="flex gap-2">
													{canListen() && (
														<button type="button" onClick={askByVoice} disabled={listening} className="rounded-full border border-white/20 px-4 py-2 text-sm text-white disabled:opacity-60">
															{listening ? 'Listening…' : 'Speak'}
														</button>
													)}
													<button type="submit" className="flex-1 rounded-full px-6 py-2 text-sm font-semibold text-black sm:flex-none" style={{ background: PINK }}>
														Make it
													</button>
												</div>
											</div>
											<div className="mt-3 flex flex-wrap gap-2">
												{['Festival offer post', 'Show our best product', 'Customer review post', 'Opening hours reminder'].map((idea) => (
													<button key={idea} type="button" onClick={() => askJohn(idea)} className="rounded-full border border-white/15 px-3 py-1 text-[13px] text-white/75 hover:bg-white/10">
														{idea}
													</button>
												))}
											</div>
										</form>
										{ask && <QuickCampaign key={`${selectedId}-${ask}`} appId={selectedId} brand={brand} request={ask} meta={meta} onPosted={() => void refreshMeta()} />}
									</>
								)}
								{tool === 'upload' && <UploadStudio key={`up-${selectedId}`} appId={selectedId} brand={brand} meta={meta} onPosted={() => void refreshMeta()} />}
								{tool === 'plan' && <ContentCalendar key={`plan-${selectedId}`} appId={selectedId} brand={brand} meta={meta} onPosted={() => void refreshMeta()} />}
								{tool === 'ad' &&
									(meta?.connected ? (
										<AdLauncher key={`ads-${selectedId}`} appId={selectedId} brand={brand} meta={meta} />
									) : (
										<div className={PANEL}>
											<div className="text-lg font-medium tracking-[-0.02em] text-white">Connect Facebook and Instagram first</div>
											<p className="mt-1 text-[14px] text-white/60">Ads run on your Facebook page. Use step 2 above, then come back here. Customers who tap your ad open WhatsApp, and Anni answers them.</p>
										</div>
									))}
								{tool === 'ideas' && <MarketingCouncil appId={selectedId} />}
							</div>

							<PostQueue status={meta} refresh={refreshMeta} />
						</>
					)}
				</>
			)}
		</div>
	);
}
