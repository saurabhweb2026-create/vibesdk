import { OUT_WIDTH, SHAPES, type ShapeChoice } from './media-edit';

/** Colour grades for video, tuned to stay natural on faces and food. */
export const GRADES = {
	original: { label: 'Original', filter: 'none' },
	bright: { label: 'Bright', filter: 'brightness(1.1) contrast(1.06) saturate(1.06)' },
	warm: { label: 'Warm', filter: 'sepia(0.18) saturate(1.18) brightness(1.04) contrast(1.04)' },
	cool: { label: 'Cool', filter: 'saturate(1.08) hue-rotate(-8deg) brightness(1.03) contrast(1.05)' },
	vivid: { label: 'Vivid', filter: 'saturate(1.4) contrast(1.1)' },
	cinematic: { label: 'Cinematic', filter: 'contrast(1.14) saturate(0.88) brightness(0.96) sepia(0.08)' },
	film: { label: 'Film', filter: 'sepia(0.22) contrast(0.94) saturate(0.92) brightness(1.05)' },
	mono: { label: 'Black and white', filter: 'grayscale(1) contrast(1.15)' },
} as const;
export type Grade = keyof typeof GRADES;

export const SPEEDS = [0.75, 1, 1.25, 1.5, 2] as const;

export interface CaptionWord {
	word: string;
	start: number;
	end: number;
}

export type CaptionStyle = 'pop' | 'clean' | 'boxed';

export interface StudioEdit {
	shape: ShapeChoice;
	grade: Grade;
	/** Seconds of the source to keep. */
	start: number;
	end: number;
	speed: number;
	mute: boolean;
	fade: boolean;
	/** Big words over the first seconds, to stop the scroll. */
	hook: string;
	captions: CaptionWord[] | null;
	captionStyle: CaptionStyle;
	/** A closing card over the last seconds: name, a line and a button. */
	endCard: { on: boolean; title: string; line: string; button: string };
	brandColor: string;
	logo: HTMLImageElement | null;
}

export const MAX_STUDIO_SECONDS = 90;
const BITS_PER_SECOND = 3_000_000;
const MP4_TYPES = ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4;codecs=avc1', 'video/mp4'];
const HOOK_SECONDS = 3;
const END_CARD_SECONDS = 2.8;
const FADE_SECONDS = 0.45;

export function studioMp4Type(): string {
	return typeof MediaRecorder === 'undefined' ? '' : (MP4_TYPES.find((t) => MediaRecorder.isTypeSupported(t)) ?? '');
}

/** Length of the finished video in seconds. */
export const outputSeconds = (edit: Pick<StudioEdit, 'start' | 'end' | 'speed'>): number => Math.max(0, (edit.end - edit.start) / edit.speed);

const FONT = '"Inter", "SF Pro Display", system-ui, -apple-system, "Segoe UI", sans-serif';

function readable(hex: string): string {
	const n = parseInt(hex.replace('#', ''), 16);
	const r = (n >> 16) & 255;
	const g = (n >> 8) & 255;
	const b = n & 255;
	return 0.299 * r + 0.587 * g + 0.114 * b > 160 ? '#111111' : '#ffffff';
}

function fitFont(ctx: CanvasRenderingContext2D, text: string, weight: number, start: number, maxWidth: number, min: number): number {
	let size = start;
	ctx.font = `${weight} ${size}px ${FONT}`;
	while (ctx.measureText(text).width > maxWidth && size > min) {
		size -= 2;
		ctx.font = `${weight} ${size}px ${FONT}`;
	}
	return size;
}

function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
	const words = text.split(/\s+/).filter(Boolean);
	const lines: string[] = [];
	let line = '';
	for (const word of words) {
		const next = line ? `${line} ${word}` : word;
		if (ctx.measureText(next).width > maxWidth && line) {
			lines.push(line);
			line = word;
		} else line = next;
	}
	if (line) lines.push(line);
	return lines;
}

const ease = (x: number): number => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3);

/** The words on screen at a moment: short groups, the way short-form video captions read. */
function captionGroup(words: CaptionWord[], at: number): { group: CaptionWord[]; active: number } | null {
	const index = words.findIndex((w) => at >= w.start - 0.05 && at <= w.end + 0.25);
	if (index === -1) return null;
	const size = 3;
	const first = Math.floor(index / size) * size;
	return { group: words.slice(first, first + size), active: index - first };
}

function drawCaptions(ctx: CanvasRenderingContext2D, w: number, h: number, edit: StudioEdit, sourceTime: number, lift: number): void {
	if (!edit.captions || edit.captions.length === 0) return;
	const found = captionGroup(edit.captions, sourceTime);
	if (!found) return;
	const words = found.group.map((g) => g.word.replace(/^[^\p{L}\p{N}₹$]+|[^\p{L}\p{N}%!?.,₹]+$/gu, ''));
	const y = h * (0.72 - lift);
	ctx.textAlign = 'center';
	ctx.textBaseline = 'middle';
	if (edit.captionStyle === 'clean') {
		const text = words.join(' ');
		const size = fitFont(ctx, text, 600, Math.round(w * 0.052), w * 0.86, 22);
		ctx.lineWidth = size * 0.18;
		ctx.strokeStyle = 'rgba(0,0,0,0.75)';
		ctx.lineJoin = 'round';
		ctx.strokeText(text, w / 2, y);
		ctx.fillStyle = '#fff';
		ctx.fillText(text, w / 2, y);
		return;
	}
	const upper = words.map((wd) => wd.toUpperCase());
	const full = upper.join(' ');
	const size = fitFont(ctx, full, 900, Math.round(w * 0.075), w * 0.88, 26);
	const widths = upper.map((wd) => ctx.measureText(wd).width);
	const space = ctx.measureText(' ').width;
	const total = widths.reduce((a, b) => a + b, 0) + space * (upper.length - 1);
	let x = w / 2 - total / 2;
	if (edit.captionStyle === 'boxed') {
		const pad = size * 0.35;
		ctx.fillStyle = 'rgba(0,0,0,0.62)';
		ctx.beginPath();
		ctx.roundRect(x - pad, y - size * 0.72, total + pad * 2, size * 1.44, size * 0.3);
		ctx.fill();
	}
	upper.forEach((word, i) => {
		const cx = x + widths[i] / 2;
		const active = i === found.active;
		const grow = active && edit.captionStyle === 'pop' ? 1.12 : 1;
		ctx.save();
		ctx.translate(cx, y);
		ctx.scale(grow, grow);
		if (edit.captionStyle === 'pop') {
			ctx.lineWidth = size * 0.2;
			ctx.lineJoin = 'round';
			ctx.strokeStyle = 'rgba(0,0,0,0.9)';
			ctx.strokeText(word, 0, 0);
		}
		ctx.fillStyle = active ? (edit.captionStyle === 'pop' ? edit.brandColor : '#ffe14d') : '#ffffff';
		ctx.fillText(word, 0, 0);
		ctx.restore();
		x += widths[i] + space;
	});
}

function drawHook(ctx: CanvasRenderingContext2D, w: number, h: number, edit: StudioEdit, t: number): void {
	const text = edit.hook.trim();
	if (!text || t > HOOK_SECONDS) return;
	const appear = ease(t / 0.35);
	const leave = t > HOOK_SECONDS - 0.35 ? 1 - ease((t - (HOOK_SECONDS - 0.35)) / 0.35) : 1;
	const alpha = Math.min(appear, leave);
	ctx.save();
	ctx.globalAlpha = alpha;
	ctx.textAlign = 'center';
	ctx.textBaseline = 'middle';
	let size = Math.round(w * 0.09);
	ctx.font = `900 ${size}px ${FONT}`;
	let lines = wrap(ctx, text, w * 0.82);
	while (lines.length > 3 && size > 30) {
		size -= 4;
		ctx.font = `900 ${size}px ${FONT}`;
		lines = wrap(ctx, text, w * 0.82);
	}
	const lineH = size * 1.12;
	const top = h * 0.16 + (1 - appear) * size * 0.6;
	const boxW = Math.max(...lines.map((l) => ctx.measureText(l).width)) + size * 0.9;
	const boxH = lines.length * lineH + size * 0.6;
	ctx.fillStyle = edit.brandColor;
	ctx.beginPath();
	ctx.roundRect(w / 2 - boxW / 2, top - size * 0.3 - lineH / 2, boxW, boxH, size * 0.28);
	ctx.fill();
	ctx.fillStyle = readable(edit.brandColor);
	lines.forEach((line, i) => ctx.fillText(line, w / 2, top + i * lineH));
	ctx.restore();
}

function drawEndCard(ctx: CanvasRenderingContext2D, w: number, h: number, edit: StudioEdit, t: number, total: number): number {
	if (!edit.endCard.on) return 0;
	const into = t - (total - END_CARD_SECONDS);
	if (into < 0) return 0;
	const p = ease(into / 0.5);
	const cardH = Math.min(h * 0.36, w * 0.62);
	const y = h - cardH * p;
	ctx.save();
	const shade = ctx.createLinearGradient(0, y - cardH * 0.4, 0, h);
	shade.addColorStop(0, 'rgba(0,0,0,0)');
	shade.addColorStop(0.35, 'rgba(0,0,0,0.72)');
	shade.addColorStop(1, 'rgba(0,0,0,0.9)');
	ctx.fillStyle = shade;
	ctx.fillRect(0, y - cardH * 0.4, w, cardH * 1.4);
	ctx.textAlign = 'center';
	ctx.textBaseline = 'middle';
	let cursor = y + cardH * 0.2;
	if (edit.logo) {
		const lh = cardH * 0.2;
		const lw = (edit.logo.naturalWidth / Math.max(1, edit.logo.naturalHeight)) * lh;
		ctx.drawImage(edit.logo, w / 2 - lw / 2, cursor - lh / 2, lw, lh);
		cursor += lh * 0.95;
	}
	if (edit.endCard.title.trim()) {
		fitFont(ctx, edit.endCard.title, 800, Math.round(w * 0.075), w * 0.86, 24);
		ctx.fillStyle = '#fff';
		ctx.fillText(edit.endCard.title.trim(), w / 2, cursor);
		cursor += w * 0.075;
	}
	if (edit.endCard.line.trim()) {
		fitFont(ctx, edit.endCard.line, 500, Math.round(w * 0.042), w * 0.86, 18);
		ctx.fillStyle = 'rgba(255,255,255,0.82)';
		ctx.fillText(edit.endCard.line.trim(), w / 2, cursor);
		cursor += w * 0.07;
	}
	if (edit.endCard.button.trim()) {
		const size = fitFont(ctx, edit.endCard.button, 800, Math.round(w * 0.045), w * 0.6, 18);
		const bw = ctx.measureText(edit.endCard.button.trim()).width + size * 2;
		const bh = size * 2.1;
		ctx.fillStyle = edit.brandColor;
		ctx.beginPath();
		ctx.roundRect(w / 2 - bw / 2, cursor - bh / 2, bw, bh, bh / 2);
		ctx.fill();
		ctx.fillStyle = readable(edit.brandColor);
		ctx.fillText(edit.endCard.button.trim(), w / 2, cursor + 1);
	}
	ctx.restore();
	return p * 0.22;
}

/** Output size for a source: 1080 wide (720 for very long landscape sources keeps the file postable). */
export function studioSize(source: { width: number; height: number }, shape: ShapeChoice): { width: number; height: number } {
	const ratio = shape === 'original' ? source.width / Math.max(1, source.height) : SHAPES[shape].ratio;
	const width = ratio > 1 ? 1280 : OUT_WIDTH;
	const height = Math.round(width / ratio / 2) * 2;
	return { width, height };
}

/** One finished frame: the graded, reframed video with hook, captions, logo, end card and fades. `t` is time in the finished video. */
export function drawStudioFrame(canvas: HTMLCanvasElement, video: HTMLVideoElement, edit: StudioEdit, t: number): void {
	const sw = video.videoWidth;
	const sh = video.videoHeight;
	if (!sw || !sh) return;
	const { width: w, height: h } = studioSize({ width: sw, height: sh }, edit.shape);
	if (canvas.width !== w || canvas.height !== h) {
		canvas.width = w;
		canvas.height = h;
	}
	const ctx = canvas.getContext('2d');
	if (!ctx) return;
	const total = outputSeconds(edit);
	const scale = Math.max(w / sw, h / sh);
	const dw = sw * scale;
	const dh = sh * scale;
	ctx.fillStyle = '#000';
	ctx.fillRect(0, 0, w, h);
	ctx.filter = GRADES[edit.grade].filter;
	ctx.drawImage(video, (w - dw) / 2, (h - dh) / 2, dw, dh);
	ctx.filter = 'none';

	if (edit.logo && !(edit.endCard.on && t > total - END_CARD_SECONDS)) {
		const lw = w * 0.16;
		const lh = (edit.logo.naturalHeight / Math.max(1, edit.logo.naturalWidth)) * lw;
		ctx.globalAlpha = 0.9;
		ctx.drawImage(edit.logo, w - lw - w * 0.05, w * 0.05, lw, Math.min(lh, w * 0.16));
		ctx.globalAlpha = 1;
	}
	drawHook(ctx, w, h, edit, t);
	const lift = drawEndCard(ctx, w, h, edit, t, total);
	drawCaptions(ctx, w, h, edit, edit.start + t * edit.speed, lift);

	if (edit.fade) {
		const dark = t < FADE_SECONDS ? 1 - t / FADE_SECONDS : t > total - FADE_SECONDS ? 1 - (total - t) / FADE_SECONDS : 0;
		if (dark > 0) {
			ctx.fillStyle = `rgba(0,0,0,${Math.min(1, dark)})`;
			ctx.fillRect(0, 0, w, h);
		}
	}
}

function openVideo(url: string): Promise<HTMLVideoElement> {
	return new Promise((resolve, reject) => {
		const video = document.createElement('video');
		video.crossOrigin = 'anonymous';
		video.playsInline = true;
		video.preload = 'auto';
		video.onloadeddata = () => resolve(video);
		video.onerror = () => reject(new Error('That video could not be opened'));
		video.src = url;
	});
}

/** Plays the source through the editor and records the finished video. Takes about as long as the video. */
export async function renderStudio(url: string, edit: StudioEdit, onProgress: (done: number) => void): Promise<Blob> {
	const mimeType = studioMp4Type();
	if (!mimeType) throw new Error('This browser cannot save MP4 video. Open this page in Chrome, Edge or Safari.');
	const total = outputSeconds(edit);
	if (!(total > 0.5)) throw new Error('Keep at least a second of the video.');
	if (total > MAX_STUDIO_SECONDS) throw new Error(`Finished videos can be up to ${MAX_STUDIO_SECONDS} seconds. Trim it a little.`);

	const video = await openVideo(url);
	video.currentTime = edit.start;
	await new Promise<void>((resolve) => {
		video.onseeked = () => resolve();
	});
	video.playbackRate = edit.speed;

	const canvas = document.createElement('canvas');
	drawStudioFrame(canvas, video, edit, 0);
	const stream = canvas.captureStream(30);
	let audio: AudioContext | null = null;
	let gain: GainNode | null = null;
	if (!edit.mute) {
		audio = new AudioContext();
		const sink = audio.createMediaStreamDestination();
		gain = audio.createGain();
		audio.createMediaElementSource(video).connect(gain).connect(sink);
		if (edit.fade) {
			gain.gain.setValueAtTime(0, audio.currentTime);
			gain.gain.linearRampToValueAtTime(1, audio.currentTime + FADE_SECONDS);
		}
		sink.stream.getAudioTracks().forEach((track) => stream.addTrack(track));
	}

	const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: BITS_PER_SECOND, audioBitsPerSecond: 128_000 });
	const chunks: Blob[] = [];
	recorder.ondataavailable = (e) => {
		if (e.data.size > 0) chunks.push(e.data);
	};
	const stopped = new Promise<void>((resolve) => {
		recorder.onstop = () => resolve();
	});

	recorder.start(1000);
	await video.play();
	let fadingOut = false;
	await new Promise<void>((resolve) => {
		let finished = false;
		const finish = () => {
			if (finished) return;
			finished = true;
			window.clearInterval(timer);
			resolve();
		};
		const tick = () => {
			if (finished) return;
			const t = (video.currentTime - edit.start) / edit.speed;
			drawStudioFrame(canvas, video, edit, Math.min(t, total));
			onProgress(Math.min(1, t / total));
			if (edit.fade && audio && gain && !fadingOut && t >= total - FADE_SECONDS) {
				fadingOut = true;
				gain.gain.setValueAtTime(gain.gain.value, audio.currentTime);
				gain.gain.linearRampToValueAtTime(0, audio.currentTime + FADE_SECONDS);
			}
			if (t >= total || video.ended) finish();
			else requestAnimationFrame(tick);
		};
		// A hidden tab pauses animation frames; the timer keeps the recording moving to its end.
		const timer = window.setInterval(tick, 100);
		tick();
	});
	video.pause();
	recorder.stop();
	await stopped;
	await audio?.close();
	video.removeAttribute('src');
	video.load();
	return new Blob(chunks, { type: 'video/mp4' });
}

/** The sound of part of a video as 16 kHz mono WAV, which is what the caption reader takes. */
export async function videoSoundAsWav(url: string, start: number, end: number): Promise<Blob> {
	const data = await (await fetch(url)).arrayBuffer();
	const ctx = new AudioContext();
	let decoded: AudioBuffer;
	try {
		decoded = await ctx.decodeAudioData(data);
	} catch {
		throw new Error('This video has no sound John can read');
	} finally {
		await ctx.close();
	}
	const rate = 16000;
	const from = Math.max(0, start);
	const to = Math.min(decoded.duration, end);
	const length = Math.max(1, Math.floor((to - from) * rate));
	const offline = new OfflineAudioContext(1, length, rate);
	const source = offline.createBufferSource();
	source.buffer = decoded;
	source.connect(offline.destination);
	source.start(0, from, to - from);
	const mono = (await offline.startRendering()).getChannelData(0);
	const buffer = new ArrayBuffer(44 + mono.length * 2);
	const view = new DataView(buffer);
	const text = (offset: number, s: string) => [...s].forEach((c, i) => view.setUint8(offset + i, c.charCodeAt(0)));
	text(0, 'RIFF');
	view.setUint32(4, 36 + mono.length * 2, true);
	text(8, 'WAVE');
	text(12, 'fmt ');
	view.setUint32(16, 16, true);
	view.setUint16(20, 1, true);
	view.setUint16(22, 1, true);
	view.setUint32(24, rate, true);
	view.setUint32(28, rate * 2, true);
	view.setUint16(32, 2, true);
	view.setUint16(34, 16, true);
	text(36, 'data');
	view.setUint32(40, mono.length * 2, true);
	for (let i = 0; i < mono.length; i++) view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, mono[i])) * 0x7fff, true);
	return new Blob([buffer], { type: 'audio/wav' });
}

/** The first moment of a video as a JPEG, used as a cover for ads and cards. */
export async function videoCover(url: string, at = 0.4): Promise<string> {
	const video = await openVideo(url);
	video.currentTime = Math.min(at, Math.max(0, video.duration - 0.1));
	await new Promise<void>((resolve) => {
		video.onseeked = () => resolve();
	});
	const canvas = document.createElement('canvas');
	canvas.width = video.videoWidth;
	canvas.height = video.videoHeight;
	canvas.getContext('2d')?.drawImage(video, 0, 0);
	const data = canvas.toDataURL('image/jpeg', 0.88);
	video.removeAttribute('src');
	video.load();
	return data;
}
