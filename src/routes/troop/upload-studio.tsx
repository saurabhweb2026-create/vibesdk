import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { ReelPlayer } from '@/components/reel-player';
import { apiClient, type EditMethodId, type EditPlan, type MetaStatus, type MetaTarget } from '@/lib/api-client';
import { LOOKS, SHAPES, paint, type Look, type Shape } from '@/lib/media-edit';
import { canEditVideo, editVideo, MAX_EDIT_SECONDS } from '@/lib/video-edit';
import { INPUT, PANEL } from './troop-shared';

const PINK = '#ec4899';
const MAX_VIDEO_MB = 18;
const VIDEO_EDITS: readonly EditMethodId[] = ['reshape', 'look', 'text', 'trim', 'mute'];

interface Props {
	appId: string;
	brand: string;
	meta: MetaStatus | null;
	onPosted: () => void;
}

function loadImage(url: string): Promise<HTMLImageElement> {
	return new Promise((resolve, reject) => {
		const img = new Image();
		img.onload = () => resolve(img);
		img.onerror = () => reject(new Error('That picture could not be opened'));
		img.src = url;
	});
}

function loadVideoInfo(url: string): Promise<{ width: number; height: number; seconds: number }> {
	return new Promise((resolve, reject) => {
		const video = document.createElement('video');
		video.preload = 'metadata';
		video.onloadedmetadata = () => resolve({ width: video.videoWidth, height: video.videoHeight, seconds: video.duration });
		video.onerror = () => reject(new Error('That video could not be opened'));
		video.src = url;
	});
}

function toDataUrl(blob: Blob): Promise<string> {
	return new Promise((resolve, reject) => {
		const reader = new FileReader();
		reader.onload = () => resolve(String(reader.result));
		reader.onerror = () => reject(new Error('That file could not be read'));
		reader.readAsDataURL(blob);
	});
}

const chip = (on: boolean) => `rounded-full border px-3 py-1 text-[13px] ${on ? 'border-white bg-white text-black' : 'border-white/20 text-white/70'}`;

/** The owner brings their own photo or video. John offers the edits that suit it, does the ones they pick, writes the caption and posts or schedules it. */
export function UploadStudio({ appId, brand, meta, onPosted }: Props) {
	const canvas = useRef<HTMLCanvasElement>(null);
	const [kind, setKind] = useState<'image' | 'video' | null>(null);
	const [img, setImg] = useState<HTMLImageElement | null>(null);
	const [videoUrl, setVideoUrl] = useState('');
	const [duration, setDuration] = useState(0);
	const [plan, setPlan] = useState<EditPlan | null>(null);
	const [picked, setPicked] = useState<Set<EditMethodId>>(new Set());
	const [shape, setShape] = useState<Shape>('portrait');
	const [look, setLook] = useState<Look>('original');
	const [headline, setHeadline] = useState('');
	const [cta, setCta] = useState('');
	const [trim, setTrim] = useState<[number, number]>([0, 0]);
	const [edited, setEdited] = useState<{ url: string; data: string } | null>(null);
	const [progress, setProgress] = useState(0);
	const [caption, setCaption] = useState('');
	const [note, setNote] = useState('');
	const [target, setTarget] = useState<MetaTarget>('facebook');
	const [when, setWhen] = useState('');
	const [busy, setBusy] = useState('');

	const accent = brand || PINK;
	const videoEditable = canEditVideo();
	const overlay = useMemo(
		() => ({
			shape: picked.has('reshape') ? shape : ('original' as const),
			look: picked.has('look') ? look : ('original' as const),
			headline: picked.has('text') ? headline : '',
			cta: picked.has('text') ? cta : '',
			brand: accent,
		}),
		[picked, shape, look, headline, cta, accent],
	);
	const videoEdits = kind === 'video' && videoEditable && VIDEO_EDITS.some((id) => picked.has(id));
	const options = plan?.options.filter((o) => kind !== 'video' || videoEditable || !VIDEO_EDITS.includes(o.id)) ?? [];

	useEffect(() => {
		if (img && canvas.current) paint(canvas.current, img, overlay);
	}, [img, overlay]);
	useEffect(() => () => videoUrl && URL.revokeObjectURL(videoUrl), [videoUrl]);
	useEffect(() => () => edited && URL.revokeObjectURL(edited.url), [edited]);
	useEffect(() => setTarget(meta?.instagramName ? 'both' : 'facebook'), [meta?.instagramName]);
	useEffect(() => setEdited(null), [overlay, trim, picked]);

	const askJohn = useCallback(
		async (facts: { kind: 'image' | 'video'; width: number; height: number; seconds: number }, about: string) => {
			setBusy('plan');
			try {
				const res = await apiClient.suggestEdits(appId, { ...facts, note: about });
				if (res.data) {
					setPlan(res.data);
					setPicked(new Set(res.data.options.filter((o) => o.recommended).map((o) => o.id)));
				}
			} catch {
				// the API client already shows the reason
			}
			setBusy('');
		},
		[appId],
	);

	const choose = useCallback(
		async (file: File | undefined) => {
			if (!file) return;
			setImg(null);
			setVideoUrl('');
			setEdited(null);
			setPlan(null);
			setPicked(new Set());
			if (file.type.startsWith('image/')) {
				const url = URL.createObjectURL(file);
				try {
					const loaded = await loadImage(url);
					setImg(loaded);
					setKind('image');
					void askJohn({ kind: 'image', width: loaded.width, height: loaded.height, seconds: 0 }, note);
				} catch (error) {
					toast.error(error instanceof Error ? error.message : 'That picture could not be opened');
				}
				URL.revokeObjectURL(url);
			} else if (file.type === 'video/mp4') {
				if (file.size > MAX_VIDEO_MB * 1024 * 1024) return toast.error(`Videos can be up to ${MAX_VIDEO_MB} MB. Trim or compress it and try again.`);
				const url = URL.createObjectURL(file);
				try {
					const info = await loadVideoInfo(url);
					setVideoUrl(url);
					setDuration(info.seconds);
					setTrim([0, Math.min(info.seconds, MAX_EDIT_SECONDS)]);
					setKind('video');
					void askJohn({ kind: 'video', width: info.width, height: info.height, seconds: info.seconds }, note);
				} catch (error) {
					URL.revokeObjectURL(url);
					toast.error(error instanceof Error ? error.message : 'That video could not be opened');
				}
			} else {
				toast.error('Upload a picture (JPG, PNG, WebP) or an MP4 video.');
			}
		},
		[askJohn, note],
	);

	const toggle = (id: EditMethodId) =>
		setPicked((current) => {
			const next = new Set(current);
			if (!next.delete(id)) next.add(id);
			return next;
		});

	const write = async () => {
		setBusy('write');
		try {
			const res = await apiClient.writeCaption(appId, note);
			if (res.data) {
				setCaption(res.data.caption);
				if (picked.has('text')) {
					setHeadline((current) => current || res.data?.headline || '');
					setCta((current) => current || res.data?.cta || '');
				}
			}
		} catch {
			// the API client already shows the reason
		}
		setBusy('');
	};

	const render = async () => {
		setBusy('render');
		setProgress(0);
		try {
			const blob = await editVideo(videoUrl, { overlay, start: picked.has('trim') ? trim[0] : 0, end: picked.has('trim') ? trim[1] : Math.min(duration, MAX_EDIT_SECONDS), mute: picked.has('mute') }, setProgress);
			if (blob.size > MAX_VIDEO_MB * 1024 * 1024) throw new Error(`The edited video is over ${MAX_VIDEO_MB} MB. Trim it a little and try again.`);
			const next = { url: URL.createObjectURL(blob), data: await toDataUrl(blob) };
			setEdited(next);
		} catch (error) {
			toast.error(error instanceof Error ? error.message : 'John could not edit that video');
		}
		setBusy('');
	};

	const reset = () => {
		setKind(null);
		setImg(null);
		setVideoUrl('');
		setEdited(null);
		setPlan(null);
		setPicked(new Set());
		setCaption('');
		setHeadline('');
		setCta('');
		setWhen('');
	};

	const publish = async () => {
		const scheduleAt = when ? new Date(when).getTime() : undefined;
		if (scheduleAt !== undefined && !(scheduleAt > Date.now())) return toast.error('Choose a time in the future.');
		setBusy('post');
		try {
			// An empty caption is written by John instead of leaving the button dead.
			let message = caption.trim();
			if (message.length < 2) {
				const written = await apiClient.writeCaption(appId, note);
				message = written.data?.caption?.trim() ?? '';
				if (message.length < 2) {
					toast.error('John could not write the caption. Please type one.');
					setBusy('');
					return;
				}
				setCaption(message);
			}
			const image = kind === 'image' && canvas.current ? canvas.current.toDataURL('image/jpeg', 0.9) : undefined;
			const video = kind === 'video' ? (edited ? edited.data : videoEdits ? undefined : await toDataUrl(await (await fetch(videoUrl)).blob())) : undefined;
			await apiClient.postToMeta({ appId, message, target, image, video, scheduleAt });
			toast.success(scheduleAt ? 'Scheduled. John will post it at that time.' : 'Posted.');
			onPosted();
			reset();
		} catch {
			// the API client already shows the reason
		}
		setBusy('');
	};

	const waitingForEdit = videoEdits && !edited;

	return (
		<div className={`${PANEL} mt-4`}>
			<div className="text-sm font-medium text-white">Post your own photo or video</div>
			<div className="mt-1 text-[13px] text-white/55">Upload it and John will suggest how to edit it. Pick what you like, then post now or schedule.</div>
			<label className="mt-3 flex cursor-pointer items-center justify-center rounded-2xl border border-dashed border-white/25 px-4 py-6 text-sm text-white/70 transition-colors hover:bg-white/5" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); void choose(e.dataTransfer.files[0]); }}>
				<input type="file" accept="image/*,video/mp4" className="sr-only" onChange={(e) => void choose(e.target.files?.[0])} />
				{kind ? 'Choose a different file' : 'Tap to upload, or drop a picture or MP4 here'}
			</label>

			{kind && (
				<div className="mt-4 grid gap-4 sm:grid-cols-[220px_1fr]">
					<div>
						{kind === 'image' ? <canvas ref={canvas} className="w-full rounded-xl border border-white/10" /> : <ReelPlayer src={edited?.url ?? videoUrl} className="max-h-96" />}
					</div>
					<div className="space-y-3">
						<div className="rounded-2xl border border-white/10 bg-white/[0.03] p-3">
							<div className="text-sm text-white/85">{busy === 'plan' ? 'John is looking at it…' : (plan?.greeting ?? 'Tell John what this is and he will suggest edits.')}</div>
							<div className="mt-2 flex gap-2">
								<input value={note} onChange={(e) => setNote(e.target.value)} maxLength={400} placeholder="What is this? (optional)" className={INPUT} />
								<button type="button" disabled={busy !== ''} onClick={() => void askJohn({ kind, width: img?.width ?? 0, height: img?.height ?? 0, seconds: duration }, note)} className="shrink-0 rounded-full border border-white/25 px-3 text-[13px] text-white/80 disabled:opacity-50">
									Ask John
								</button>
							</div>
							{kind === 'video' && !videoEditable && <p className="mt-2 text-[13px] text-amber-300/80">This browser cannot save edited videos as MP4, so John can only write the caption. Open this page in Chrome or Safari to edit the video itself.</p>}
							<div className="mt-3 grid gap-2">
								{options.map((o) => (
									<button key={o.id} type="button" onClick={() => toggle(o.id)} className={`rounded-xl border px-3 py-2 text-left transition-colors ${picked.has(o.id) ? 'border-white/60 bg-white/10' : 'border-white/15'}`}>
										<div className="flex items-center justify-between gap-2 text-sm text-white">
											<span>{o.label}</span>
											{o.recommended && <span className="rounded-full px-2 text-[10px] font-semibold text-black" style={{ background: PINK }}>John suggests</span>}
										</div>
										<div className="text-[13px] text-white/55">{o.why}</div>
									</button>
								))}
							</div>
						</div>

						{picked.has('reshape') && (
							<div className="flex flex-wrap gap-1.5">
								{(Object.keys(SHAPES) as Shape[]).map((s) => (
									<button key={s} type="button" onClick={() => setShape(s)} className={chip(shape === s)}>{SHAPES[s].label}</button>
								))}
							</div>
						)}
						{picked.has('look') && (
							<div className="flex flex-wrap gap-1.5">
								{(Object.keys(LOOKS) as Look[]).map((l) => (
									<button key={l} type="button" onClick={() => setLook(l)} className={chip(look === l)}>{LOOKS[l].label}</button>
								))}
							</div>
						)}
						{picked.has('text') && (
							<>
								<input value={headline} onChange={(e) => setHeadline(e.target.value)} maxLength={60} placeholder="Headline on it" className={INPUT} />
								<input value={cta} onChange={(e) => setCta(e.target.value)} maxLength={30} placeholder="Button text, e.g. Order now" className={INPUT} />
							</>
						)}
						{kind === 'video' && picked.has('trim') && videoEditable && (
							<div className="space-y-1 text-[13px] text-white/60">
								<label className="block">Start at {trim[0].toFixed(1)}s<input type="range" min={0} max={Math.max(0, trim[1] - 1)} step={0.1} value={trim[0]} onChange={(e) => setTrim([Number(e.target.value), trim[1]])} className="w-full" /></label>
								<label className="block">End at {trim[1].toFixed(1)}s<input type="range" min={Math.min(duration, trim[0] + 1)} max={Math.min(duration, trim[0] + MAX_EDIT_SECONDS)} step={0.1} value={trim[1]} onChange={(e) => setTrim([trim[0], Number(e.target.value)])} className="w-full" /></label>
							</div>
						)}
						{videoEdits && (
							<button type="button" disabled={busy !== ''} onClick={() => void render()} className="rounded-full border border-white/30 px-4 py-1.5 text-sm font-medium text-white disabled:opacity-50">
								{busy === 'render' ? `John is editing… ${Math.round(progress * 100)}%` : edited ? 'Edited. Make it again' : 'Make the edited video'}
							</button>
						)}

						{picked.has('caption') && (
							<button type="button" disabled={busy !== ''} onClick={() => void write()} className="rounded-full px-4 py-1.5 text-sm font-medium text-black disabled:opacity-50" style={{ background: PINK }}>
								{busy === 'write' ? 'John is writing…' : caption ? 'Write another caption' : 'Let John write the caption'}
							</button>
						)}
						<textarea value={caption} onChange={(e) => setCaption(e.target.value)} rows={4} maxLength={2200} placeholder="Caption" className={INPUT} />
						<div className="grid gap-2 text-[13px] text-white/60 sm:grid-cols-2">
							<label>
								Post to
								<select value={target} onChange={(e) => setTarget(e.target.value as MetaTarget)} className={INPUT}>
									<option value="facebook" className="bg-neutral-900">Facebook</option>
									{meta?.instagramName && <option value="instagram" className="bg-neutral-900">Instagram</option>}
									{meta?.instagramName && <option value="both" className="bg-neutral-900">Both</option>}
								</select>
							</label>
							<label>
								When (leave empty to post now)
								<input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} className={INPUT} />
							</label>
						</div>
						<button type="button" onClick={() => void publish()} disabled={busy !== '' || waitingForEdit || !meta?.connected} className="rounded-full bg-white px-5 py-2 text-sm font-medium text-black disabled:opacity-40">
							{busy === 'post' ? 'Sending…' : when ? 'Schedule' : 'Post now'}
						</button>
						{caption.trim().length < 2 && !waitingForEdit && <p className="text-[13px] text-white/50">No caption yet. John will write one when you post.</p>}
						{waitingForEdit && <p className="text-[13px] text-white/50">Press "Make the edited video" first so John applies your edits.</p>}
						{!meta?.connected && <p className="text-[13px] text-white/50">Connect your Facebook Page above to post.</p>}
					</div>
				</div>
			)}
		</div>
	);
}
