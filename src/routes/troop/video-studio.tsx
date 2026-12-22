import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { CheckCircleIcon, FilmSlateIcon, MagicWandIcon, MegaphoneIcon, PaperPlaneTiltIcon, PlayIcon, TrashIcon, UploadSimpleIcon } from '@phosphor-icons/react';
import { apiClient, type MetaStatus, type MetaTarget, type VideoLibraryData, type VideoRow, type VideoStage } from '@/lib/api-client';
import { UploadSourceRow } from '@/components/upload-sources';
import { MorePlaces } from '@/components/more-places';
import { SHAPES, type ShapeChoice } from '@/lib/media-edit';
import {
	drawStudioFrame,
	GRADES,
	MAX_STUDIO_SECONDS,
	outputSeconds,
	renderStudio,
	SPEEDS,
	studioMp4Type,
	videoSoundAsWav,
	type CaptionStyle,
	type Grade,
	type StudioEdit,
} from '@/lib/video-studio';
import { INPUT, PANEL } from './troop-shared';

const PINK = '#ec4899';
const VIDEO_RULES = { accept: ['video/mp4', 'video/quicktime', 'video/webm'], maxBytes: 60 * 1024 * 1024, multiple: true } as const;

const STAGES: Array<{ id: VideoStage; label: string; empty: string }> = [
	{ id: 'raw', label: 'Raw', empty: 'Add the clips you shot. John keeps the originals here.' },
	{ id: 'edited', label: 'Edited', empty: 'Open a raw clip and let John edit it. Every version lands here.' },
	{ id: 'approved', label: 'Approved', empty: 'Approve an edited video for posts or ads, and it is ready to go.' },
];

const CAPTION_STYLES: Array<{ id: CaptionStyle; label: string }> = [
	{ id: 'pop', label: 'Bold pop' },
	{ id: 'boxed', label: 'Boxed' },
	{ id: 'clean', label: 'Clean subtitle' },
];

const SHAPE_CHOICES: Array<{ id: ShapeChoice; label: string }> = [
	{ id: 'story', label: 'Reel 9:16' },
	{ id: 'portrait', label: 'Feed 4:5' },
	{ id: 'square', label: 'Square' },
	{ id: 'original', label: 'As shot' },
];

const mbText = (bytes: number): string => `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
const timeText = (seconds: number): string => `${Math.floor(seconds / 60)}:${String(Math.round(seconds % 60)).padStart(2, '0')}`;

function videoInfo(url: string): Promise<{ width: number; height: number; seconds: number }> {
	return new Promise((resolve, reject) => {
		const v = document.createElement('video');
		v.preload = 'metadata';
		v.onloadedmetadata = () => resolve({ width: v.videoWidth, height: v.videoHeight, seconds: v.duration });
		v.onerror = () => reject(new Error('That video could not be opened'));
		v.src = url;
	});
}

function loadLogo(siteId: string): Promise<HTMLImageElement | null> {
	let src: string | null = null;
	try {
		src = localStorage.getItem(`alwaysbro-logo:${siteId}`);
	} catch {
		src = null;
	}
	if (!src) return Promise.resolve(null);
	return new Promise((resolve) => {
		const img = new Image();
		img.crossOrigin = 'anonymous';
		img.onload = () => resolve(img);
		img.onerror = () => resolve(null);
		img.src = src as string;
	});
}

function brandColour(siteId: string): string {
	try {
		const kit = JSON.parse(localStorage.getItem(`alwaysbro-kit:${siteId}`) ?? 'null') as { palette?: Array<{ hex?: string }> } | null;
		const hex = kit?.palette?.find((c) => typeof c.hex === 'string' && /^#[0-9a-f]{6}$/i.test(c.hex))?.hex;
		return hex ?? PINK;
	} catch {
		return PINK;
	}
}

interface Props {
	appId: string;
	brand: string;
	meta: MetaStatus | null;
	onPosted: () => void;
	onUseInAd: (video: VideoRow) => void;
}

/** John's video studio: raw clips in, finished reels out, approved for posts and ads. */
export function VideoStudio({ appId, brand, meta, onPosted, onUseInAd }: Props) {
	const [library, setLibrary] = useState<VideoLibraryData | null>(null);
	const [stage, setStage] = useState<VideoStage>('raw');
	const [uploads, setUploads] = useState<Array<{ name: string; done: number }>>([]);
	const [editing, setEditing] = useState<VideoRow | null>(null);
	const [posting, setPosting] = useState<VideoRow | null>(null);

	const reload = useCallback(async () => {
		try {
			const res = await apiClient.getVideos(appId);
			if (res.data) setLibrary(res.data);
		} catch {
			// the API client already shows the reason
		}
	}, [appId]);

	useEffect(() => void reload(), [reload]);

	const addClips = async (files: File[]) => {
		setStage('raw');
		for (const file of files) {
			const url = URL.createObjectURL(file);
			try {
				const info = await videoInfo(url);
				if (library && info.seconds > library.limits.maxSeconds) throw new Error(`${file.name} is longer than ${library.limits.maxSeconds / 60} minutes. Trim it on your phone first.`);
				setUploads((u) => [...u, { name: file.name, done: 0 }]);
				await apiClient.uploadVideo(
					appId,
					file,
					{ stage: 'raw', title: file.name.replace(/\.[a-z0-9]+$/i, ''), seconds: info.seconds, width: info.width, height: info.height, parentId: null },
					(done) => setUploads((u) => u.map((x) => (x.name === file.name ? { ...x, done } : x))),
				);
				toast.success(`${file.name} is in your library`);
			} catch (error) {
				toast.error(error instanceof Error ? error.message : 'The video could not be saved');
			} finally {
				URL.revokeObjectURL(url);
				setUploads((u) => u.filter((x) => x.name !== file.name));
			}
		}
		await reload();
	};

	const approve = async (video: VideoRow, approvedFor: 'post' | 'ad' | 'both' | null) => {
		try {
			await apiClient.updateVideo(video.id, { for: approvedFor });
			toast.success(approvedFor ? 'Approved. It is ready to post.' : 'Moved back for more edits');
			if (approvedFor) setStage('approved');
			await reload();
		} catch {
			// the API client already shows the reason
		}
	};

	const remove = async (video: VideoRow) => {
		if (!window.confirm(`Delete "${video.title}"? This cannot be undone.`)) return;
		try {
			await apiClient.deleteVideo(video.id);
			await reload();
		} catch {
			// the API client already shows the reason
		}
	};

	const counts = useMemo(() => {
		const c: Record<VideoStage, number> = { raw: 0, edited: 0, approved: 0 };
		for (const v of library?.videos ?? []) c[v.stage] += 1;
		return c;
	}, [library]);
	const shown = (library?.videos ?? []).filter((v) => v.stage === stage);
	const used = (library?.videos ?? []).reduce((sum, v) => sum + v.bytes, 0);

	if (editing) {
		return (
			<StudioEditor
				appId={appId}
				brand={brand}
				source={editing}
				onClose={() => setEditing(null)}
				onSaved={async () => {
					setEditing(null);
					setStage('edited');
					await reload();
				}}
			/>
		);
	}

	return (
		<div className={PANEL}>
			<div className="flex flex-wrap items-start justify-between gap-3">
				<div>
					<div className="text-lg font-medium tracking-[-0.02em] text-white">Video studio</div>
					<p className="mt-1 max-w-xl text-[14px] text-white/60">Upload what you shot. John cuts it into reels with captions, a hook and your logo. You approve, and he posts it or runs it as an ad.</p>
				</div>
				{library && (
					<div className="text-right text-[12px] text-white/50">
						<div>
							{library.videos.length} of {library.limits.videos} videos · {mbText(used)} of {library.limits.totalMb} MB
						</div>
						<div className="mt-1 h-1.5 w-40 overflow-hidden rounded-full bg-white/10">
							<div className="h-full rounded-full" style={{ width: `${Math.min(100, (used / (library.limits.totalMb * 1024 * 1024)) * 100)}%`, background: PINK }} />
						</div>
					</div>
				)}
			</div>

			<div className="mt-5 rounded-2xl border border-dashed border-white/20 p-5 text-center">
				<div className="mb-3 text-sm text-white/75">Add raw videos from your phone, camera or Google Drive</div>
				<UploadSourceRow rules={VIDEO_RULES} onFiles={(files) => void addClips(files)} disabled={uploads.length > 0} />
				<div className="mt-2 text-[12px] text-white/45">MP4 or MOV, up to {library?.limits.rawMb ?? 60} MB and {(library?.limits.maxSeconds ?? 180) / 60} minutes each</div>
				{uploads.map((u) => (
					<div key={u.name} className="mx-auto mt-3 max-w-sm text-left text-[12px] text-white/70">
						<div className="flex justify-between">
							<span className="truncate">{u.name}</span>
							<span>{Math.round(u.done * 100)}%</span>
						</div>
						<div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/10">
							<div className="h-full rounded-full transition-[width]" style={{ width: `${u.done * 100}%`, background: PINK }} />
						</div>
					</div>
				))}
			</div>

			<div className="mt-6 flex gap-1 rounded-full border border-white/10 bg-white/[0.03] p-1" role="tablist">
				{STAGES.map((s) => (
					<button
						key={s.id}
						type="button"
						role="tab"
						aria-selected={stage === s.id}
						onClick={() => setStage(s.id)}
						className={`flex-1 rounded-full px-3 py-2 text-[13px] font-medium transition-colors ${stage === s.id ? 'bg-white text-black' : 'text-white/70 hover:text-white'}`}
					>
						{s.label} <span className={stage === s.id ? 'text-black/50' : 'text-white/40'}>{counts[s.id]}</span>
					</button>
				))}
			</div>

			{!library ? (
				<div className="mt-6 text-sm text-white/50">Loading your videos…</div>
			) : shown.length === 0 ? (
				<div className="mt-6 rounded-2xl bg-white/[0.03] p-6 text-center text-[14px] text-white/55">{STAGES.find((s) => s.id === stage)?.empty}</div>
			) : (
				<div className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-3">
					{shown.map((v) => (
						<VideoCard key={v.id} video={v}>
							{v.stage === 'raw' && (
								<CardButton primary onClick={() => setEditing(v)} Icon={MagicWandIcon}>
									Edit with John
								</CardButton>
							)}
							{v.stage === 'edited' && (
								<>
									<CardButton primary onClick={() => void approve(v, 'both')} Icon={CheckCircleIcon}>
										Approve
									</CardButton>
									<CardButton onClick={() => setEditing(v)} Icon={MagicWandIcon}>
										Edit again
									</CardButton>
								</>
							)}
							{v.stage === 'approved' && (
								<>
									<CardButton primary onClick={() => setPosting(v)} Icon={PaperPlaneTiltIcon}>
										Post
									</CardButton>
									<CardButton onClick={() => onUseInAd(v)} Icon={MegaphoneIcon}>
										Run as ad
									</CardButton>
									<CardButton onClick={() => void approve(v, null)} Icon={MagicWandIcon}>
										Unapprove
									</CardButton>
								</>
							)}
							<CardButton onClick={() => void remove(v)} Icon={TrashIcon} danger>
								Delete
							</CardButton>
						</VideoCard>
					))}
				</div>
			)}

			{posting && <PostVideo appId={appId} video={posting} meta={meta} onClose={() => setPosting(null)} onPosted={onPosted} />}
		</div>
	);
}

function CardButton({ children, onClick, Icon, primary = false, danger = false }: { children: string; onClick: () => void; Icon: typeof PlayIcon; primary?: boolean; danger?: boolean }) {
	return (
		<button
			type="button"
			onClick={onClick}
			className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[12px] font-medium transition-colors ${primary ? 'text-black' : danger ? 'text-white/45 hover:text-red-300' : 'border border-white/15 text-white/80 hover:bg-white/10'}`}
			style={primary ? { background: PINK } : undefined}
		>
			<Icon className="size-3.5" weight="bold" />
			{children}
		</button>
	);
}

function VideoCard({ video, children }: { video: VideoRow; children: React.ReactNode }) {
	const [playing, setPlaying] = useState(false);
	const portrait = video.height > video.width;
	return (
		<div className="overflow-hidden rounded-2xl border border-white/10 bg-black/30">
			<div className={`relative bg-black ${portrait ? 'aspect-[9/14]' : 'aspect-video'}`}>
				<video src={`${video.url}#t=0.5`} className="size-full object-cover" preload="metadata" muted={!playing} controls={playing} playsInline crossOrigin="anonymous" />
				{!playing && (
					<button type="button" onClick={() => setPlaying(true)} className="absolute inset-0 flex items-center justify-center bg-black/20 transition-colors hover:bg-black/35" aria-label={`Play ${video.title}`}>
						<span className="flex size-11 items-center justify-center rounded-full bg-white/90 text-black">
							<PlayIcon className="size-5" weight="fill" />
						</span>
					</button>
				)}
				{video.approvedFor && <span className="absolute left-2 top-2 rounded-full bg-emerald-400 px-2 py-0.5 text-[10px] font-semibold text-black">Approved</span>}
			</div>
			<div className="p-3">
				<div className="truncate text-[13px] font-medium text-white">{video.title}</div>
				<div className="mt-0.5 text-[11px] text-white/45">
					{timeText(video.seconds)} · {mbText(video.bytes)} · {video.width}×{video.height}
				</div>
				<div className="mt-2.5 flex flex-wrap gap-1.5">{children}</div>
			</div>
		</div>
	);
}

/** Posts an approved video to Facebook and Instagram now or later, with a caption John writes. */
function PostVideo({ appId, video, meta, onClose, onPosted }: { appId: string; video: VideoRow; meta: MetaStatus | null; onClose: () => void; onPosted: () => void }) {
	const [text, setText] = useState('');
	const [target, setTarget] = useState<MetaTarget>('both');
	const [when, setWhen] = useState('');
	const [busy, setBusy] = useState('');

	const write = async () => {
		setBusy('write');
		try {
			const res = await apiClient.writeCaption(appId, `A short video: ${video.title}`);
			if (res.data) setText(res.data.caption);
		} catch {
			// the API client already shows the reason
		}
		setBusy('');
	};

	const send = async () => {
		setBusy('post');
		try {
			const scheduleAt = when ? new Date(when).getTime() : undefined;
			await apiClient.postToMeta({ appId, message: text, target, videoId: video.id, scheduleAt });
			toast.success(scheduleAt ? 'Scheduled. John will post it then.' : 'Posted');
			onPosted();
			onClose();
		} catch {
			// the API client already shows the reason
		}
		setBusy('');
	};

	if (!meta?.connected) {
		return (
			<div className="mt-5 rounded-2xl border border-white/10 bg-white/[0.04] p-4 text-[14px] text-white/70">
				Connect Facebook and Instagram in step 2 above to post there. You can post and share everywhere else right here.
				<button type="button" onClick={onClose} className="ml-2 underline">
					Close
				</button>
				<textarea value={text} onChange={(e) => setText(e.target.value)} rows={4} placeholder="Caption for the post" className={`${INPUT} mt-3 w-full`} />
				<button type="button" onClick={() => void write()} disabled={busy !== ''} className="mt-2 rounded-full border border-white/20 px-3 py-1.5 text-[13px] text-white disabled:opacity-50">
					{busy === 'write' ? 'Writing…' : 'Let John write it'}
				</button>
				<MorePlaces appId={appId} text={text} videoId={video.id} />
			</div>
		);
	}
	return (
		<div className="mt-5 rounded-2xl border border-white/15 bg-white/[0.05] p-4">
			<div className="flex items-center justify-between">
				<div className="text-sm font-medium text-white">Post "{video.title}"</div>
				<button type="button" onClick={onClose} className="text-[13px] text-white/55 hover:text-white">
					Close
				</button>
			</div>
			<textarea value={text} onChange={(e) => setText(e.target.value)} rows={4} placeholder="Caption for the post" className={`${INPUT} mt-3 w-full`} />
			<div className="mt-3 flex flex-wrap items-center gap-2">
				<button type="button" onClick={() => void write()} disabled={busy !== ''} className="rounded-full border border-white/20 px-3 py-1.5 text-[13px] text-white disabled:opacity-50">
					{busy === 'write' ? 'Writing…' : 'Let John write it'}
				</button>
				<select value={target} onChange={(e) => setTarget(e.target.value as MetaTarget)} className={`${INPUT} w-auto py-1.5`}>
					<option value="both">Facebook and Instagram</option>
					<option value="facebook">Facebook only</option>
					<option value="instagram">Instagram only</option>
				</select>
				<input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} className={`${INPUT} w-auto py-1.5`} aria-label="Post later at" />
				<button type="button" onClick={() => void send()} disabled={busy !== '' || text.trim().length < 2} className="ml-auto rounded-full px-5 py-2 text-sm font-semibold text-black disabled:opacity-50" style={{ background: PINK }}>
					{busy === 'post' ? 'Posting…' : when ? 'Schedule' : 'Post now'}
				</button>
			</div>
			<MorePlaces appId={appId} text={text} videoId={video.id} />
		</div>
	);
}

const toggle = (on: boolean) => `rounded-full border px-3 py-1.5 text-[12px] font-medium transition-colors ${on ? 'border-transparent bg-white text-black' : 'border-white/15 text-white/75 hover:bg-white/10'}`;

/** The editor: John sets things up from a plain request, the owner fine-tunes, and the finished reel is saved as a new version. */
function StudioEditor({ appId, brand, source, onClose, onSaved }: { appId: string; brand: string; source: VideoRow; onClose: () => void; onSaved: () => void }) {
	const preview = useRef<HTMLVideoElement>(null);
	const canvas = useRef<HTMLCanvasElement>(null);
	const [edit, setEdit] = useState<StudioEdit>(() => ({
		shape: 'story',
		grade: 'bright',
		start: 0,
		end: Math.min(source.seconds, 30),
		speed: 1,
		mute: false,
		fade: true,
		hook: '',
		captions: null,
		captionStyle: 'pop',
		endCard: { on: true, title: brand, line: '', button: 'Message us on WhatsApp' },
		brandColor: brandColour(appId),
		logo: null,
	}));
	const [ask, setAsk] = useState('');
	const [busy, setBusy] = useState('');
	const [progress, setProgress] = useState(0);
	const canSave = studioMp4Type() !== '';

	useEffect(() => {
		void loadLogo(appId).then((logo) => logo && setEdit((e) => ({ ...e, logo })));
	}, [appId]);

	// Live preview: the source plays muted and every frame is drawn with the current edits.
	useEffect(() => {
		const video = preview.current;
		const out = canvas.current;
		if (!video || !out) return;
		let frame = 0;
		const draw = () => {
			if (video.currentTime < edit.start || video.currentTime > edit.end) video.currentTime = edit.start;
			drawStudioFrame(out, video, edit, (video.currentTime - edit.start) / edit.speed);
			frame = requestAnimationFrame(draw);
		};
		video.playbackRate = edit.speed;
		frame = requestAnimationFrame(draw);
		return () => cancelAnimationFrame(frame);
	}, [edit]);

	const set = <K extends keyof StudioEdit>(key: K, value: StudioEdit[K]) => setEdit((e) => ({ ...e, [key]: value }));

	const askJohn = async (request: string) => {
		if (!request.trim()) return;
		setBusy('ask');
		try {
			const [plan, copy] = await Promise.all([
				apiClient.requestEdit(appId, { kind: 'video', instruction: request, seconds: source.seconds }),
				apiClient.writeCaption(appId, request),
			]);
			const p = plan.data;
			setEdit((e) => ({
				...e,
				shape: p?.shape ?? e.shape,
				grade: p?.look ?? e.grade,
				start: p?.trim ? Math.max(0, p.trim.start) : e.start,
				end: p?.trim ? Math.min(source.seconds, p.trim.end) : e.end,
				mute: p?.mute ?? e.mute,
				hook: p?.headline || copy.data?.headline || e.hook,
				endCard: { ...e.endCard, button: p?.cta || copy.data?.cta || e.endCard.button },
			}));
			if (p?.reply) toast.success(p.reply);
		} catch {
			// the API client already shows the reason
		}
		setBusy('');
	};

	const caption = async () => {
		setBusy('captions');
		try {
			const wav = await videoSoundAsWav(source.url, edit.start, edit.end);
			const res = await apiClient.captionVideo(wav);
			const words = (res.data?.words ?? []).map((w) => ({ ...w, start: w.start + edit.start, end: w.end + edit.start }));
			if (words.length === 0) toast.message('John did not hear any speech to caption.');
			else toast.success(`Captioned ${words.length} words`);
			set('captions', words.length > 0 ? words : null);
		} catch (error) {
			toast.error(error instanceof Error ? error.message : 'John could not caption this video');
		}
		setBusy('');
	};

	const save = async () => {
		setBusy('render');
		setProgress(0);
		try {
			const blob = await renderStudio(source.url, edit, setProgress);
			const { width, height } = canvas.current ?? { width: 0, height: 0 };
			setBusy('upload');
			await apiClient.uploadVideo(
				appId,
				blob,
				{ stage: 'edited', title: `${source.title.replace(/ · edit \d+$/, '')} · edit`, seconds: outputSeconds(edit), width, height, parentId: source.parentId ?? source.id },
				setProgress,
			);
			toast.success('Saved. Approve it when you like it.');
			onSaved();
		} catch (error) {
			toast.error(error instanceof Error ? error.message : 'John could not finish the video');
		}
		setBusy('');
	};

	const length = outputSeconds(edit);
	const tooLong = length > MAX_STUDIO_SECONDS;

	return (
		<div className={PANEL}>
			<div className="flex items-center justify-between gap-3">
				<div>
					<div className="flex items-center gap-2 text-lg font-medium tracking-[-0.02em] text-white">
						<FilmSlateIcon className="size-5" style={{ color: PINK }} weight="duotone" />
						Editing "{source.title}"
					</div>
					<p className="mt-1 text-[14px] text-white/60">Tell John what you want, then fine-tune. The preview shows the finished video.</p>
				</div>
				<button type="button" onClick={onClose} className="rounded-full border border-white/15 px-3 py-1.5 text-[13px] text-white/75 hover:bg-white/10">
					Back to library
				</button>
			</div>

			<form
				className="mt-4 flex flex-col gap-2 sm:flex-row"
				onSubmit={(e) => {
					e.preventDefault();
					void askJohn(ask);
				}}
			>
				<input value={ask} onChange={(e) => setAsk(e.target.value)} placeholder="Make a 15 second reel for our Diwali offer, punchy and bright" className={`${INPUT} min-w-0 flex-1`} />
				<button type="submit" disabled={busy !== '' || !ask.trim()} className="rounded-full px-5 py-2 text-sm font-semibold text-black disabled:opacity-50" style={{ background: PINK }}>
					{busy === 'ask' ? 'John is planning…' : 'Ask John'}
				</button>
			</form>

			<div className="mt-5 grid gap-6 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
				<div>
					<div className="mx-auto max-w-[20rem] overflow-hidden rounded-2xl border border-white/10 bg-black">
						<canvas ref={canvas} className="block h-auto w-full" />
					</div>
					<video ref={preview} src={source.url} crossOrigin="anonymous" muted autoPlay loop playsInline className="hidden" />
					<div className="mt-2 text-center text-[12px] text-white/50">
						Finished length {timeText(length)} {tooLong && <span className="text-amber-300">· keep it under {MAX_STUDIO_SECONDS} seconds</span>}
					</div>
				</div>

				<div className="space-y-4 text-[13px] text-white/80">
					<Field label="Shape">
						{SHAPE_CHOICES.map((s) => (
							<button key={s.id} type="button" className={toggle(edit.shape === s.id)} onClick={() => set('shape', s.id)} title={s.id !== 'original' ? `${SHAPES[s.id as keyof typeof SHAPES].label}` : undefined}>
								{s.label}
							</button>
						))}
					</Field>

					<Field label={`Keep ${timeText(edit.start)} to ${timeText(edit.end)}`}>
						<div className="grid w-full grid-cols-2 gap-3">
							<input type="range" min={0} max={source.seconds} step={0.1} value={edit.start} onChange={(e) => set('start', Math.min(Number(e.target.value), edit.end - 1))} aria-label="Start" />
							<input type="range" min={0} max={source.seconds} step={0.1} value={edit.end} onChange={(e) => set('end', Math.max(Number(e.target.value), edit.start + 1))} aria-label="End" />
						</div>
					</Field>

					<Field label="Speed">
						{SPEEDS.map((s) => (
							<button key={s} type="button" className={toggle(edit.speed === s)} onClick={() => set('speed', s)}>
								{s}×
							</button>
						))}
					</Field>

					<Field label="Colour">
						{(Object.keys(GRADES) as Grade[]).map((g) => (
							<button key={g} type="button" className={toggle(edit.grade === g)} onClick={() => set('grade', g)}>
								{GRADES[g].label}
							</button>
						))}
					</Field>

					<Field label="Hook (first 3 seconds)">
						<input value={edit.hook} onChange={(e) => set('hook', e.target.value)} maxLength={70} placeholder="50% off this weekend only" className={`${INPUT} w-full`} />
					</Field>

					<Field label="Captions">
						<button type="button" onClick={() => void caption()} disabled={busy !== ''} className="rounded-full border border-white/20 px-3 py-1.5 text-[12px] font-medium text-white disabled:opacity-50">
							{busy === 'captions' ? 'Listening…' : edit.captions ? 'Caption again' : 'Add captions from the speech'}
						</button>
						{edit.captions && (
							<>
								{CAPTION_STYLES.map((c) => (
									<button key={c.id} type="button" className={toggle(edit.captionStyle === c.id)} onClick={() => set('captionStyle', c.id)}>
										{c.label}
									</button>
								))}
								<button type="button" onClick={() => set('captions', null)} className="text-[12px] text-white/50 underline">
									Remove
								</button>
							</>
						)}
					</Field>

					<Field label="Closing card">
						<label className="flex items-center gap-2">
							<input type="checkbox" checked={edit.endCard.on} onChange={(e) => set('endCard', { ...edit.endCard, on: e.target.checked })} />
							Show {edit.logo ? 'logo, ' : ''}name and button at the end
						</label>
						{edit.endCard.on && (
							<div className="grid w-full gap-2 sm:grid-cols-3">
								<input value={edit.endCard.title} onChange={(e) => set('endCard', { ...edit.endCard, title: e.target.value })} placeholder="Business name" className={INPUT} />
								<input value={edit.endCard.line} onChange={(e) => set('endCard', { ...edit.endCard, line: e.target.value })} placeholder="Open daily 10 to 9" className={INPUT} />
								<input value={edit.endCard.button} onChange={(e) => set('endCard', { ...edit.endCard, button: e.target.value })} placeholder="Order now" className={INPUT} />
							</div>
						)}
					</Field>

					<Field label="Finish">
						<button type="button" className={toggle(edit.fade)} onClick={() => set('fade', !edit.fade)}>
							Fade in and out
						</button>
						<button type="button" className={toggle(edit.mute)} onClick={() => set('mute', !edit.mute)}>
							No sound
						</button>
						<label className="inline-flex items-center gap-2 text-[12px]">
							Brand colour
							<input type="color" value={edit.brandColor} onChange={(e) => set('brandColor', e.target.value)} className="h-7 w-9 cursor-pointer rounded border border-white/20 bg-transparent" />
						</label>
					</Field>

					{!canSave && <p className="text-[13px] text-amber-300/85">This browser cannot save MP4 video. Open AlwaysBro in Chrome, Edge or Safari to finish the edit.</p>}
					<button
						type="button"
						onClick={() => void save()}
						disabled={busy !== '' || !canSave || tooLong}
						className="flex w-full items-center justify-center gap-2 rounded-full px-6 py-3 text-sm font-semibold text-black disabled:opacity-50"
						style={{ background: PINK }}
					>
						<UploadSimpleIcon className="size-4" weight="bold" />
						{busy === 'render' ? `John is editing… ${Math.round(progress * 100)}%` : busy === 'upload' ? `Saving… ${Math.round(progress * 100)}%` : 'Make the finished video'}
					</button>
					<p className="text-center text-[12px] text-white/45">Keep this tab open while John edits. It takes about as long as the video.</p>
				</div>
			</div>
		</div>
	);
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
	return (
		<div>
			<div className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-white/45">{label}</div>
			<div className="flex flex-wrap items-center gap-1.5">{children}</div>
		</div>
	);
}
