import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { toast } from 'sonner';
import {
	CalendarBlankIcon,
	LightbulbIcon,
	MegaphoneIcon,
	PencilSimpleLineIcon,
	UploadSimpleIcon,
	FilmSlateIcon,
} from '@phosphor-icons/react';
import { apiClient, type MetaPostRow, type MetaStatus, type VideoRow } from '@/lib/api-client';
import { VideoStudio } from './video-studio';
import { canListen, useListen } from '@/lib/voice';
import { useMetaStatus } from '@/components/meta-post-dialog';
import { MarketingCouncil } from './marketing-council';
import { ContentCalendar } from './content-calendar';
import { QuickCampaign } from './quick-campaign';
import { AdLauncher } from './ad-launcher';
import { NetworkAds } from './network-ads';
import { UploadStudio } from './upload-studio';
import { BusinessPanel } from './business-panel';
import { INPUT, LockedNotice, PANEL, TroopHeader, useStartTool, useTroopSites } from './troop-shared';
import { SocialAccounts } from '@/components/more-places';
import { BusinessSelect, Dark, InkButton, LIGHT_CARD, StepCard, TEAM_INK, ToolPicker, TroopPage, type ToolChoice } from './troop-layout';

const PINK = '#ec4899';
const PINK_INK = TEAM_INK.john;

type Tool = 'make' | 'videos' | 'upload' | 'plan' | 'ad' | 'ideas';

const TOOLS: Array<ToolChoice<Tool>> = [
	{ id: 'make', label: 'Make a post', line: 'Tell John what you need', Icon: PencilSimpleLineIcon },
	{ id: 'videos', label: 'Video studio', line: 'Raw clips to finished reels', Icon: FilmSlateIcon },
	{ id: 'upload', label: 'Post my photo', line: 'Upload a picture or video', Icon: UploadSimpleIcon },
	{ id: 'plan', label: 'Plan my month', line: 'A month of posts to approve', Icon: CalendarBlankIcon },
	{ id: 'ad', label: 'Run an ad', line: 'Customers message you on WhatsApp', Icon: MegaphoneIcon },
	{ id: 'ideas', label: 'Get advice', line: 'Ask experts a business question', Icon: LightbulbIcon },
];
const TOOL_IDS = TOOLS.map((t) => t.id);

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
	const line = !status
		? 'Checking…'
		: !status.configured
			? 'Posting is being set up on AlwaysBro.'
			: connected
				? `Connected to ${status.pageName}${status.instagramName ? ` and @${status.instagramName}` : ''}`
				: 'Connect once, then John posts for you.';
	return (
		<StepCard n={2} done={connected} title="Facebook and Instagram" line={line} ink={PINK_INK}>
			{status?.configured && (
				<div className="flex flex-wrap items-center gap-2">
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
						<InkButton ink={PINK_INK} disabled={busy} onClick={() => void connect()}>
							{busy ? 'Opening Meta…' : 'Connect Facebook and Instagram'}
						</InkButton>
					)}
				</div>
			)}
			<SocialAccounts />
		</StepCard>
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
		<div className={`${LIGHT_CARD} mt-6`}>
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
	const { tool, setTool } = useStartTool(TOOL_IDS, 'make');
	const [adVideo, setAdVideo] = useState<VideoRow | null>(null);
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
		<TroopPage title="John - AlwaysBro">
			<Dark>
				<TroopHeader person="john" name="John" color={PINK} role="Ads and posts" line="I make your posts and ads, and post them for you." />
			</Dark>
			{error && <div className={LIGHT_CARD}>{error}</div>}
			{data && !ready && (
				<Dark framed>
					<LockedNotice agent="John" />
				</Dark>
			)}
			{data && ready && (
				<>
					<div className="grid gap-4 md:grid-cols-2">
						<StepCard n={1} done={sites.length > 0} title="Your business" line="John learns what you sell from your website." ink={PINK_INK}>
							{sites.length > 0 && <BusinessSelect sites={sites} selectedId={selectedId} onSelect={select} />}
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
						</StepCard>
						<MetaStep status={meta} refresh={refreshMeta} />
					</div>

					{selectedId && (
						<>
							<ToolPicker heading="What should John do?" tools={TOOLS} value={tool} onChange={setTool} ink={PINK_INK} />

							<Dark framed className="mt-5">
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
								{tool === 'videos' && (
									<VideoStudio
										key={`vid-${selectedId}`}
										appId={selectedId}
										brand={brand}
										meta={meta}
										onPosted={() => void refreshMeta()}
										onUseInAd={(video) => {
											setAdVideo(video);
											setTool('ad');
										}}
									/>
								)}
								{tool === 'upload' && <UploadStudio key={`up-${selectedId}`} appId={selectedId} brand={brand} meta={meta} onPosted={() => void refreshMeta()} />}
								{tool === 'plan' && <ContentCalendar key={`plan-${selectedId}`} appId={selectedId} brand={brand} meta={meta} onPosted={() => void refreshMeta()} />}
								{tool === 'ad' && (
									<>
										{meta?.connected ? (
											<AdLauncher key={`ads-${selectedId}`} appId={selectedId} brand={brand} meta={meta} video={adVideo?.appId === selectedId ? adVideo : null} onClearVideo={() => setAdVideo(null)} />
										) : (
											<div className={PANEL}>
												<div className="text-lg font-medium tracking-[-0.02em] text-white">Facebook and Instagram ads</div>
												<p className="mt-1 text-[14px] text-white/60">Connect your Facebook page in step 2 above to run ads there. Customers who tap your ad open WhatsApp, and Anni answers them.</p>
											</div>
										)}
										<NetworkAds key={`network-ads-${selectedId}`} appId={selectedId} brand={brand} />
									</>
								)}
								{tool === 'ideas' && <MarketingCouncil appId={selectedId} />}
							</Dark>

							<PostQueue status={meta} refresh={refreshMeta} />
						</>
					)}
				</>
			)}
		</TroopPage>
	);
}
