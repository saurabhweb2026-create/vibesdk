import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { ReelPlayer } from '@/components/reel-player';
import { apiClient, type MetaStatus, type MetaTarget } from '@/lib/api-client';
import { INPUT, PANEL } from './troop-shared';

const PINK = '#ec4899';
const MAX_VIDEO_MB = 18;
const OUT_WIDTH = 1080;

type Shape = 'square' | 'portrait' | 'story';
type Look = 'original' | 'bright' | 'warm' | 'cool' | 'mono' | 'vivid';

const SHAPES: Record<Shape, { label: string; ratio: number }> = {
	square: { label: 'Square', ratio: 1 },
	portrait: { label: 'Portrait', ratio: 4 / 5 },
	story: { label: 'Story', ratio: 9 / 16 },
};
const LOOKS: Record<Look, { label: string; filter: string }> = {
	original: { label: 'Original', filter: 'none' },
	bright: { label: 'Bright', filter: 'brightness(1.12) contrast(1.05)' },
	warm: { label: 'Warm', filter: 'sepia(0.25) saturate(1.2) brightness(1.04)' },
	cool: { label: 'Cool', filter: 'saturate(1.1) hue-rotate(-10deg) brightness(1.03)' },
	mono: { label: 'Mono', filter: 'grayscale(1) contrast(1.1)' },
	vivid: { label: 'Vivid', filter: 'saturate(1.5) contrast(1.08)' },
};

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

/** Draws the owner's picture cropped to the chosen shape, with a look, headline and call to action. */
function paint(canvas: HTMLCanvasElement, img: HTMLImageElement, opts: { shape: Shape; look: Look; headline: string; cta: string; brand: string }): void {
	const { ratio } = SHAPES[opts.shape];
	const w = OUT_WIDTH;
	const h = Math.round(w / ratio);
	canvas.width = w;
	canvas.height = h;
	const ctx = canvas.getContext('2d');
	if (!ctx) return;
	const scale = Math.max(w / img.width, h / img.height);
	const dw = img.width * scale;
	const dh = img.height * scale;
	ctx.filter = LOOKS[opts.look].filter;
	ctx.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);
	ctx.filter = 'none';

	if (opts.headline.trim()) {
		const shade = ctx.createLinearGradient(0, h * 0.55, 0, h);
		shade.addColorStop(0, 'rgba(0,0,0,0)');
		shade.addColorStop(1, 'rgba(0,0,0,0.78)');
		ctx.fillStyle = shade;
		ctx.fillRect(0, h * 0.55, w, h * 0.45);
		ctx.fillStyle = '#fff';
		ctx.textBaseline = 'alphabetic';
		let size = Math.round(w * 0.085);
		ctx.font = `800 ${size}px system-ui, -apple-system, sans-serif`;
		while (ctx.measureText(opts.headline).width > w * 0.86 && size > 28) {
			size -= 4;
			ctx.font = `800 ${size}px system-ui, -apple-system, sans-serif`;
		}
		const baseline = opts.cta.trim() ? h - w * 0.2 : h - w * 0.08;
		ctx.fillText(opts.headline.trim(), w * 0.07, baseline);
	}
	if (opts.cta.trim()) {
		ctx.font = `700 ${Math.round(w * 0.04)}px system-ui, -apple-system, sans-serif`;
		const label = opts.cta.trim();
		const padX = w * 0.04;
		const bw = ctx.measureText(label).width + padX * 2;
		const bh = w * 0.085;
		const by = h - w * 0.15;
		ctx.fillStyle = opts.brand;
		ctx.beginPath();
		ctx.roundRect(w * 0.07, by, bw, bh, bh / 2);
		ctx.fill();
		ctx.fillStyle = '#000';
		ctx.fillText(label, w * 0.07 + padX, by + bh * 0.66);
	}
}

/** The owner brings their own photo or video; John edits the picture, writes the caption and posts or schedules it. */
export function UploadStudio({ appId, brand, meta, onPosted }: Props) {
	const canvas = useRef<HTMLCanvasElement>(null);
	const [kind, setKind] = useState<'image' | 'video' | null>(null);
	const [img, setImg] = useState<HTMLImageElement | null>(null);
	const [videoUrl, setVideoUrl] = useState('');
	const [videoData, setVideoData] = useState('');
	const [shape, setShape] = useState<Shape>('portrait');
	const [look, setLook] = useState<Look>('original');
	const [headline, setHeadline] = useState('');
	const [cta, setCta] = useState('');
	const [caption, setCaption] = useState('');
	const [note, setNote] = useState('');
	const [target, setTarget] = useState<MetaTarget>('facebook');
	const [when, setWhen] = useState('');
	const [busy, setBusy] = useState('');

	const accent = brand || PINK;

	useEffect(() => {
		if (img && canvas.current) paint(canvas.current, img, { shape, look, headline, cta, brand: accent });
	}, [img, shape, look, headline, cta, accent]);
	useEffect(() => () => videoUrl && URL.revokeObjectURL(videoUrl), [videoUrl]);
	useEffect(() => setTarget(meta?.instagramName ? 'both' : 'facebook'), [meta?.instagramName]);

	const choose = useCallback(async (file: File | undefined) => {
		if (!file) return;
		setImg(null);
		setVideoUrl('');
		setVideoData('');
		if (file.type.startsWith('image/')) {
			const url = URL.createObjectURL(file);
			try {
				setImg(await loadImage(url));
				setKind('image');
			} catch (error) {
				toast.error(error instanceof Error ? error.message : 'That picture could not be opened');
			}
			URL.revokeObjectURL(url);
		} else if (file.type === 'video/mp4') {
			if (file.size > MAX_VIDEO_MB * 1024 * 1024) return toast.error(`Videos can be up to ${MAX_VIDEO_MB} MB. Trim or compress it and try again.`);
			setVideoUrl(URL.createObjectURL(file));
			setVideoData(await new Promise<string>((resolve) => {
				const reader = new FileReader();
				reader.onload = () => resolve(String(reader.result));
				reader.readAsDataURL(file);
			}));
			setKind('video');
		} else {
			toast.error('Upload a picture (JPG, PNG, WebP) or an MP4 video.');
		}
	}, []);

	const write = async () => {
		setBusy('write');
		try {
			const res = await apiClient.writeCaption(appId, note);
			if (res.data) {
				setCaption(res.data.caption);
				if (kind === 'image') {
					setHeadline(res.data.headline);
					setCta(res.data.cta);
				}
			}
		} catch {
			// the API client already shows the reason
		}
		setBusy('');
	};

	const publish = async () => {
		const scheduleAt = when ? new Date(when).getTime() : undefined;
		if (scheduleAt !== undefined && !(scheduleAt > Date.now())) return toast.error('Choose a time in the future.');
		setBusy('post');
		try {
			const image = kind === 'image' && canvas.current ? canvas.current.toDataURL('image/jpeg', 0.9) : undefined;
			await apiClient.postToMeta({ appId, message: caption, target, image, video: kind === 'video' ? videoData : undefined, scheduleAt });
			toast.success(scheduleAt ? 'Scheduled. John will post it at that time.' : 'Posted.');
			onPosted();
			setKind(null);
			setImg(null);
			setVideoUrl('');
			setVideoData('');
			setCaption('');
			setHeadline('');
			setCta('');
			setWhen('');
		} catch {
			// the API client already shows the reason
		}
		setBusy('');
	};

	return (
		<div className={`${PANEL} mt-4`}>
			<div className="text-sm font-medium text-white">Post your own photo or video</div>
			<div className="mt-1 text-xs text-white/55">Upload it, let John polish the picture and write the caption, then post now or schedule.</div>
			<label className="mt-3 flex cursor-pointer items-center justify-center rounded-2xl border border-dashed border-white/25 px-4 py-6 text-sm text-white/70 transition-colors hover:bg-white/5" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); void choose(e.dataTransfer.files[0]); }}>
				<input type="file" accept="image/*,video/mp4" className="sr-only" onChange={(e) => void choose(e.target.files?.[0])} />
				{kind ? 'Choose a different file' : 'Tap to upload, or drop a picture or MP4 here'}
			</label>

			{kind && (
				<div className="mt-4 grid gap-4 sm:grid-cols-[220px_1fr]">
					<div>
						{kind === 'image' ? <canvas ref={canvas} className="w-full rounded-xl border border-white/10" /> : <ReelPlayer src={videoUrl} className="max-h-96" />}
					</div>
					<div className="space-y-3">
						{kind === 'image' && (
							<>
								<div className="flex flex-wrap gap-1.5">
									{(Object.keys(SHAPES) as Shape[]).map((s) => (
										<button key={s} type="button" onClick={() => setShape(s)} className={`rounded-full border px-3 py-1 text-xs ${shape === s ? 'border-white bg-white text-black' : 'border-white/20 text-white/70'}`}>{SHAPES[s].label}</button>
									))}
								</div>
								<div className="flex flex-wrap gap-1.5">
									{(Object.keys(LOOKS) as Look[]).map((l) => (
										<button key={l} type="button" onClick={() => setLook(l)} className={`rounded-full border px-3 py-1 text-xs ${look === l ? 'border-white bg-white text-black' : 'border-white/20 text-white/70'}`}>{LOOKS[l].label}</button>
									))}
								</div>
								<input value={headline} onChange={(e) => setHeadline(e.target.value)} maxLength={60} placeholder="Headline on the picture (optional)" className={INPUT} />
								<input value={cta} onChange={(e) => setCta(e.target.value)} maxLength={30} placeholder="Button text, e.g. Order now (optional)" className={INPUT} />
							</>
						)}
						<input value={note} onChange={(e) => setNote(e.target.value)} maxLength={400} placeholder="Tell John what this is (optional)" className={INPUT} />
						<button type="button" disabled={busy !== ''} onClick={() => void write()} className="rounded-full px-4 py-1.5 text-sm font-semibold text-black disabled:opacity-50" style={{ background: PINK }}>
							{busy === 'write' ? 'John is writing…' : caption ? 'Write another caption' : 'Let John write the caption'}
						</button>
						<textarea value={caption} onChange={(e) => setCaption(e.target.value)} rows={4} maxLength={2200} placeholder="Caption" className={INPUT} />
						<div className="grid gap-2 text-xs text-white/60 sm:grid-cols-2">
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
						<button type="button" onClick={() => void publish()} disabled={busy !== '' || !meta?.connected || caption.trim().length < 2} className="rounded-full bg-white px-5 py-2 text-sm font-semibold text-black disabled:opacity-40">
							{busy === 'post' ? 'Sending…' : when ? 'Schedule' : 'Post now'}
						</button>
						{!meta?.connected && <p className="text-xs text-white/50">Connect your Facebook Page above to post.</p>}
					</div>
				</div>
			)}
		</div>
	);
}
