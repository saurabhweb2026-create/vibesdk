import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { apiClient, type MetaStatus, type MetaTarget, type PlanBrand, type PlanItem } from '@/lib/api-client';
import { ReelPlayer } from '@/components/reel-player';
import { blobToDataUrl, cutReel, drawPicture } from '@/lib/make-media';
import { toJpegDataUrl } from '@/components/meta-post-dialog';
import { INPUT, PANEL } from './troop-shared';

const PINK = '#ec4899';

interface Made {
	picture?: string;
	videoUrl?: string;
	videoBlob?: Blob;
	videoIsMp4?: boolean;
}

const STATUS_LABEL: Record<PlanItem['status'], string> = {
	draft: 'Waiting for you',
	approved: 'Scheduled',
	posted: 'Posted',
	failed: 'Failed',
	skipped: 'Skipped',
};

const dayLabel = (day: string): string => new Date(`${day}T12:00:00`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
const whenLabel = (ms: number): string => new Date(ms).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

interface Props {
	appId: string;
	brand: string;
	meta: MetaStatus | null;
	onPosted: () => void;
}

/**
 * John's month: he learns the business from a link, plans the posts, and makes each one.
 * Nothing goes out until you approve it; approved posts publish on their planned day.
 */
export function ContentCalendar({ appId, brand, meta, onPosted }: Props) {
	const [profile, setProfile] = useState<PlanBrand | null>(null);
	const [items, setItems] = useState<PlanItem[]>([]);
	const [link, setLink] = useState('');
	const [focus, setFocus] = useState('');
	const [busy, setBusy] = useState('');
	const [note, setNote] = useState('');
	const [working, setWorking] = useState<string | null>(null);
	const [made, setMade] = useState<Record<string, Made>>({});
	const [problems, setProblems] = useState<Record<string, string>>({});
	const [remakeNote, setRemakeNote] = useState<Record<string, string>>({});
	const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
	const stopBuilding = useRef(false);

	const load = useCallback(async () => {
		const res = await apiClient.getPlan(appId);
		if (res.data) {
			setProfile(res.data.brand);
			setItems(res.data.items);
			setLink(res.data.brand?.url || res.data.siteLink);
		}
	}, [appId]);

	useEffect(() => {
		setProfile(null);
		setItems([]);
		setMade({});
		setRemakeNote({});
		setLink('');
		stopBuilding.current = true;
		void load().catch(() => undefined);
	}, [load]);

	const target: MetaTarget = meta?.instagramName ? 'both' : 'facebook';
	const connected = Boolean(meta?.connected);

	const learn = async () => {
		setBusy('learn');
		try {
			const res = await apiClient.learnBrand(appId, link);
			if (res.data) setProfile(res.data.brand);
			setNote('');
			toast.success('John learned your business');
		} catch (error) {
			setNote(error instanceof Error ? error.message : 'John could not read that link.');
		}
		setBusy('');
	};

	const plan = async () => {
		setBusy('plan');
		try {
			const res = await apiClient.generatePlan(appId, focus);
			if (res.data) {
				setItems(res.data.items);
				setMade({});
				toast.success('Your month is planned. John is now making every post.');
				setBusy('');
				await buildAll(res.data.items.filter((i) => i.status === 'draft'));
				return;
			}
		} catch {
			// the API client already shows the reason
		}
		setBusy('');
	};

	const patch = (id: string, change: Partial<PlanItem>) => setItems((all) => all.map((i) => (i.id === id ? { ...i, ...change } : i)));

	const brandColor = profile?.colors?.[0];

	const make = async (item: PlanItem, fresh = false, all: PlanItem[] = items): Promise<Made> => {
		const position = all.findIndex((i) => i.id === item.id);
		const existing = made[item.id];
		if (!fresh && (item.kind === 'image' ? existing?.picture : existing?.videoBlob)) return existing as Made;
		const next: Made =
			item.kind === 'image'
				? { picture: await drawPicture(appId, item.imagePrompt || item.idea, item.overlay, brand, PINK, { cta: item.cta, variant: position, brandColor }) }
				: await cutReel(appId, item.shots, item.cta || 'Order now', brand, PINK, brandColor, { mood: item.style?.mood, layout: item.style?.layout, seed: position + 1 }).then(({ blob, isMp4 }) => ({ videoUrl: URL.createObjectURL(blob), videoBlob: blob, videoIsMp4: isMp4 }));
		setMade((m) => ({ ...m, [item.id]: next }));
		return next;
	};

	const preview = async (item: PlanItem) => {
		setWorking(item.id);
		setProblems((p) => ({ ...p, [item.id]: '' }));
		try {
			await make(item, true);
		} catch (e) {
			const reason = e instanceof Error ? e.message : 'John could not make this one';
			setProblems((p) => ({ ...p, [item.id]: reason }));
			toast.error(reason);
		}
		setWorking(null);
	};

	/** Makes the picture or reel for each post in turn, so the cards fill up after planning. Stops when the owner leaves or a post fails. */
	const buildAll = async (queue: PlanItem[]) => {
		stopBuilding.current = false;
		let done = 0;
		setProgress({ done, total: queue.length });
		for (const item of queue) {
			if (stopBuilding.current) break;
			setWorking(item.id);
			try {
				await make(item, true, queue);
			} catch (e) {
				const reason = e instanceof Error ? e.message : 'John could not make this one';
				setProblems((p) => ({ ...p, [item.id]: reason }));
				setNote(`John paused after ${done} of ${queue.length}: ${reason} You can make the rest one by one with Preview.`);
				break;
			}
			done += 1;
			setProgress({ done, total: queue.length });
		}
		setWorking(null);
		setProgress(null);
	};

	const remake = async (item: PlanItem) => {
		const instruction = (remakeNote[item.id] ?? '').trim();
		if (!instruction) return;
		setWorking(item.id);
		setProblems((p) => ({ ...p, [item.id]: '' }));
		try {
			const res = await apiClient.remakePlanItem(appId, item.id, instruction);
			if (!res.data) throw new Error('John could not remake that');
			patch(item.id, res.data.item);
			setRemakeNote((n) => ({ ...n, [item.id]: '' }));
			await make(res.data.item, true);
		} catch (e) {
			const reason = e instanceof Error ? e.message : 'John could not remake this one';
			setProblems((p) => ({ ...p, [item.id]: reason }));
			toast.error(reason);
		}
		setWorking(null);
	};

	const approve = async (item: PlanItem): Promise<boolean> => {
		setWorking(item.id);
		try {
			const media = await make(item);
			if (item.kind === 'reel' && !media.videoIsMp4) throw new Error('This browser saved the video as WebM, which Meta does not accept. Use Chrome on a computer.');
			const body = item.kind === 'reel' && media.videoBlob ? { video: await blobToDataUrl(media.videoBlob) } : { image: await toJpegDataUrl(media.picture ?? '') };
			const res = await apiClient.approvePlanItem(item.id, { message: item.caption, target, ...body });
			if (res.data) patch(item.id, res.data.item);
			onPosted();
			setWorking(null);
			return true;
		} catch (e) {
			const reason = e instanceof Error ? e.message : 'Could not schedule the post';
			setProblems((p) => ({ ...p, [item.id]: reason }));
			toast.error(reason);
			setWorking(null);
			return false;
		}
	};

	const approveAll = async () => {
		setBusy('all');
		let done = 0;
		for (const item of items.filter((i) => i.status === 'draft')) {
			if (!(await approve(item))) break;
			done += 1;
		}
		if (done) toast.success(`${done} posts scheduled`);
		setBusy('');
	};

	const skip = async (item: PlanItem, value: boolean) => {
		patch(item.id, { status: value ? 'skipped' : 'draft' });
		await apiClient.editPlanItem(item.id, { skip: value }).catch(() => undefined);
	};

	const saveCaption = (item: PlanItem) => void apiClient.editPlanItem(item.id, { caption: item.caption }).catch(() => undefined);
	const saveDay = (item: PlanItem, day: string) => {
		patch(item.id, { day });
		void apiClient.editPlanItem(item.id, { day }).catch(() => undefined);
	};

	const drafts = items.filter((i) => i.status === 'draft').length;

	return (
		<div className={PANEL} style={{ borderColor: `${PINK}55` }}>
			<div className="font-label text-[11px]" style={{ color: PINK }}>Your month with John</div>
			<div className="mt-1 text-lg font-medium text-white">Learn, plan, approve, and John posts</div>

			<div className="mt-4 flex flex-wrap gap-2">
				<input value={link} onChange={(e) => setLink(e.target.value)} placeholder="Paste your website, Instagram page or catalog link" className={`${INPUT} min-w-0 flex-1`} />
				<button type="button" disabled={!!busy} onClick={() => void learn()} className="rounded-full border border-white/20 px-5 py-2 text-sm font-medium text-white disabled:opacity-60">
					{busy === 'learn' ? 'Reading…' : profile ? 'Learn again' : 'Let John learn my business'}
				</button>
			</div>

			{note && <p className="mt-2 rounded-xl border border-pink-400/30 bg-pink-500/10 p-3 text-sm text-white/90"><span className="font-semibold" style={{ color: PINK }}>John: </span>{note}</p>}
			<p className="mt-1 text-[13px] text-white/45">Filled from the website you selected. John reads your project directly, so it does not need to be public. Paste another link to teach him from a different page.</p>

			{profile && (
				<div className="mt-3 rounded-xl border border-white/10 bg-black/30 p-3 text-sm text-white/80">
					<p>{profile.about}</p>
					<p className="mt-1 text-[13px] text-white/50">
						Voice: {profile.tone}
						{profile.audience ? ` · For: ${profile.audience}` : ''}
						{profile.products.length ? ` · ${profile.products.length} products noticed` : ''}
					</p>
				</div>
			)}

			{profile && (
				<div className="mt-4 flex flex-wrap gap-2">
					<input value={focus} onChange={(e) => setFocus(e.target.value)} placeholder="Anything to focus on this month? (festival, new product, offer)" className={`${INPUT} min-w-0 flex-1`} />
					<button type="button" disabled={!!busy} onClick={() => void plan()} className="rounded-full px-6 py-2.5 text-sm font-medium text-black transition-opacity hover:opacity-90 disabled:opacity-60" style={{ background: PINK }}>
						{busy === 'plan' ? 'Planning your month…' : items.length ? 'Plan again' : 'Plan my month'}
					</button>
				</div>
			)}

			{items.length > 0 && (
				<>
					{progress && (
						<div className="mt-4 rounded-xl border border-white/10 bg-black/30 p-3">
							<div className="flex items-center justify-between gap-2 text-sm text-white">
								<span>John is making your posts: {progress.done} of {progress.total} done</span>
								<button type="button" onClick={() => { stopBuilding.current = true; }} className="text-[13px] text-white/60 underline">Stop</button>
							</div>
							<div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10">
								<div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${(progress.done / Math.max(1, progress.total)) * 100}%`, background: PINK }} />
							</div>
							<p className="mt-2 text-[13px] text-white/50">Pictures and reels are drawn one after another and use your daily picture allowance. Please keep this tab open.</p>
						</div>
					)}
					<div className="mt-5 flex flex-wrap items-center justify-between gap-2">
						<p className="text-sm text-white/60">
							{drafts} waiting for your approval. Nothing is posted until you approve it.
						</p>
						{drafts > 0 && (
							<button type="button" disabled={!!busy || !connected} onClick={() => void approveAll()} className="rounded-full bg-white px-5 py-2 text-sm font-medium text-black disabled:opacity-50">
								{busy === 'all' ? 'Making and scheduling…' : `Approve all ${drafts}`}
							</button>
						)}
					</div>
					{!connected && <p className="mt-2 text-sm text-amber-300">Connect Meta above to approve posts. You can still preview them.</p>}

					<div className="mt-4 grid gap-4 sm:grid-cols-2">
						{items.map((item) => {
							const m = made[item.id];
							const open = item.status === 'draft' || item.status === 'skipped';
							const isWorking = working === item.id;
							return (
								<div key={item.id} className={`rounded-2xl border border-white/10 bg-black/30 p-3 ${item.status === 'skipped' ? 'opacity-50' : ''}`}>
									<div className="flex items-center justify-between gap-2 text-[13px]">
										{open ? (
											<input type="date" value={item.day} onChange={(e) => saveDay(item, e.target.value)} className="rounded-lg border border-white/10 bg-black/40 px-2 py-1 text-white" />
										) : (
											<span className="text-white/70">{item.scheduledAt ? whenLabel(item.scheduledAt) : dayLabel(item.day)}</span>
										)}
										<span className="flex items-center gap-2">
											<span className="rounded-full border border-white/15 px-2 py-0.5 text-white/70">{item.kind === 'reel' ? 'Reel' : 'Picture'}</span>
											<span style={{ color: item.status === 'failed' ? '#fca5a5' : item.status === 'draft' ? '#fcd34d' : '#8bf0c4' }}>{STATUS_LABEL[item.status]}</span>
										</span>
									</div>
									<p className="mt-2 text-sm text-white">{item.idea}</p>

									{m?.picture && <img src={m.picture} alt={item.idea} className="mt-2 w-full rounded-xl border border-white/10" />}
									{m?.videoUrl && <div className="mt-2"><ReelPlayer src={m.videoUrl} loop className="h-96" /></div>}

									<textarea
										value={item.caption}
										disabled={!open}
										onChange={(e) => patch(item.id, { caption: e.target.value })}
										onBlur={() => open && saveCaption(item)}
										rows={4}
										className="mt-2 w-full resize-none rounded-xl border border-white/10 bg-black/40 p-2 text-[13px] text-white outline-none focus:border-white/30 disabled:opacity-70"
									/>
									{isWorking && <p className="mt-2 text-[13px] text-white/60">{item.kind === 'reel' ? 'Drawing scenes and recording the reel. This takes about 40 seconds, please keep this tab open.' : 'Drawing the picture…'}</p>}
									{(problems[item.id] || item.error) && <p className="mt-1 text-[13px] text-red-300">{problems[item.id] || item.error}</p>}

									{open && item.status === 'draft' && m && (
										<div className="mt-2 flex gap-2">
											<input
												value={remakeNote[item.id] ?? ''}
												onChange={(e) => setRemakeNote((n) => ({ ...n, [item.id]: e.target.value }))}
												onKeyDown={(e) => e.key === 'Enter' && void remake(item)}
												placeholder="How should John remake it? e.g. show the product closer, funnier, festive"
												className={`${INPUT} min-w-0 flex-1 !py-1.5 text-[13px]`}
											/>
											<button type="button" disabled={isWorking || !!busy || !(remakeNote[item.id] ?? '').trim()} onClick={() => void remake(item)} className="rounded-full border border-white/20 px-3 py-1.5 text-[13px] text-white disabled:opacity-40">
												Remake
											</button>
										</div>
									)}
									{open && (
										<div className="mt-2 flex flex-wrap gap-2">
											{item.status === 'draft' ? (
												<>
													<button type="button" disabled={isWorking || !!busy || !connected} onClick={() => void approve(item)} className="rounded-full px-5 py-2 text-[13px] font-medium text-black transition-opacity hover:opacity-90 disabled:opacity-50" style={{ background: PINK }}>
														{isWorking ? 'Making…' : 'Approve'}
													</button>
													<button type="button" disabled={isWorking || !!busy} onClick={() => void preview(item)} className="rounded-full border border-white/20 px-4 py-1.5 text-[13px] text-white disabled:opacity-50">
														{m ? 'Make again' : 'Preview'}
													</button>
													<button type="button" disabled={isWorking} onClick={() => void skip(item, true)} className="rounded-full px-3 py-1.5 text-[13px] text-white/60 underline">
														Skip
													</button>
												</>
											) : (
												<button type="button" onClick={() => void skip(item, false)} className="rounded-full border border-white/20 px-4 py-1.5 text-[13px] text-white">
													Bring it back
												</button>
											)}
										</div>
									)}
								</div>
							);
						})}
					</div>
				</>
			)}
		</div>
	);
}
