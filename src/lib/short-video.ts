import { drawCover, inkOn } from './creative-image';

export type ReelMood = 'chill' | 'upbeat' | 'beat' | 'desi' | 'warm';
export type ReelLayout = 'bold' | 'subtitle' | 'lowerthird' | 'headline';
export type ReelCamera = 'push' | 'pull' | 'left' | 'right';

export interface VideoShot {
	seconds: number;
	text: string;
	image?: HTMLImageElement | null;
	camera?: ReelCamera;
}

export interface ShortVideoOptions {
	shots: VideoShot[];
	/** Adds synthesised music under the video. */
	music?: boolean;
	mood?: ReelMood;
	layout?: ReelLayout;
	/** Varies transitions, camera moves and music so two reels never share the same template. */
	seed?: number;
	cta: string;
	brand: string;
	accent: string;
	/** Records MP4 when the browser can, which Instagram and Facebook accept; WebM otherwise. */
	preferMp4?: boolean;
}

const WIDTH = 720;
const HEIGHT = 1280;
const MIN_SECONDS = 8;
const MAX_SECONDS = 15;
const FADE_SECONDS = 0.4;
const FONT = '"Fira Sans", Inter, system-ui, sans-serif';
const PALETTES: Array<[string, string]> = [
	['#1e1b4b', '#4f46e5'],
	['#500724', '#ec4899'],
	['#042f2e', '#14b8a6'],
	['#1c1917', '#f97316'],
	['#172554', '#3b82f6'],
];
const MOODS: ReelMood[] = ['chill', 'upbeat', 'beat', 'desi', 'warm'];
const LAYOUTS: ReelLayout[] = ['bold', 'subtitle', 'lowerthird', 'headline'];
const CAMERAS: ReelCamera[] = ['push', 'pull', 'left', 'right'];
type Transition = 'fade' | 'slide' | 'flash';
const TRANSITIONS: Transition[] = ['fade', 'slide', 'flash'];

function pickMimeType(preferMp4: boolean): string {
	const mp4 = ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4;codecs=avc1', 'video/mp4'];
	const webm = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
	const options = preferMp4 ? [...mp4, ...webm] : [...webm, ...mp4];
	return options.find((t) => MediaRecorder.isTypeSupported(t)) ?? '';
}

/** Small seeded random generator so one reel always renders the same way. */
function seededRandom(seed: number): () => number {
	let a = (seed * 2654435761) >>> 0 || 1;
	return () => {
		a = (a + 0x6d2b79f5) >>> 0;
		let t = a;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

/** Fit the shots into 8 to 15 seconds. The call to action is laid over the last scene picture, so the video never ends on an empty card. */
export function planShots(shots: VideoShot[], cta: string): VideoShot[] {
	const body = shots.filter((s) => s.text.trim());
	const closing = [...body].reverse().find((s) => s.image)?.image ?? null;
	const all: VideoShot[] = [...body, { seconds: 2.4, text: cta, image: closing, camera: 'pull' }];
	const total = all.reduce((n, s) => n + s.seconds, 0);
	const target = Math.min(MAX_SECONDS, Math.max(MIN_SECONDS, total));
	const scale = target / total;
	return all.map((s) => ({ ...s, seconds: s.seconds * scale }));
}

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
	const lines: string[] = [];
	let line = '';
	for (const word of text.split(/\s+/)) {
		const next = line ? `${line} ${word}` : word;
		if (ctx.measureText(next).width > maxWidth && line) {
			lines.push(line);
			line = word;
		} else {
			line = next;
		}
	}
	if (line) lines.push(line);
	return lines;
}

const ease = (x: number): number => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3);

/** Background of one shot: its picture with a camera move, or a colour wash when no picture could be drawn. */
function drawBackground(ctx: CanvasRenderingContext2D, opts: ShortVideoOptions, shot: VideoShot, index: number, progress: number, last: boolean): void {
	const [from, to] = PALETTES[index % PALETTES.length];
	const grad = ctx.createLinearGradient(0, 0, WIDTH, HEIGHT);
	grad.addColorStop(0, from);
	grad.addColorStop(1, last ? opts.accent : to);
	ctx.fillStyle = grad;
	ctx.fillRect(0, 0, WIDTH, HEIGHT);
	if (shot.image) {
		const camera = shot.camera ?? CAMERAS[index % CAMERAS.length];
		const zoom = camera === 'push' ? 1.06 + progress * 0.18 : camera === 'pull' ? 1.24 - progress * 0.18 : 1.14;
		const pan = camera === 'left' ? (0.5 - progress) * 90 : camera === 'right' ? (progress - 0.5) * 90 : 0;
		ctx.filter = 'saturate(1.15) contrast(1.05)';
		drawCover(ctx, shot.image, WIDTH, HEIGHT, zoom, pan, 0);
		ctx.filter = 'none';
		const shade = ctx.createLinearGradient(0, 0, 0, HEIGHT);
		shade.addColorStop(0, 'rgba(0,0,0,0.45)');
		shade.addColorStop(0.45, last ? 'rgba(0,0,0,0.25)' : 'rgba(0,0,0,0.05)');
		shade.addColorStop(1, last ? 'rgba(0,0,0,0.9)' : 'rgba(0,0,0,0.8)');
		ctx.fillStyle = shade;
		ctx.fillRect(0, 0, WIDTH, HEIGHT);
	} else {
		ctx.globalAlpha = 0.16;
		ctx.fillStyle = '#ffffff';
		ctx.beginPath();
		ctx.arc(WIDTH * (0.85 - progress * 0.3), HEIGHT * (0.2 + progress * 0.1), 260, 0, Math.PI * 2);
		ctx.fill();
		ctx.globalAlpha = 1;
	}
}

/** Bold layout: big centred capitals, one word at a time; the last line sits on an accent bar. */
function drawBoldCaption(ctx: CanvasRenderingContext2D, opts: ShortVideoOptions, text: string, local: number, centreY: number, size: number): void {
	ctx.font = `900 ${size}px ${FONT}`;
	ctx.textBaseline = 'middle';
	const lines = wrapLines(ctx, text.toUpperCase(), WIDTH - 130);
	const lineHeight = size * 1.18;
	const top = centreY - ((lines.length - 1) * lineHeight) / 2;
	let wordIndex = 0;
	lines.forEach((line, li) => {
		const words = line.split(' ');
		const space = ctx.measureText(' ').width;
		const widths = words.map((w) => ctx.measureText(w).width);
		const total = widths.reduce((n, x) => n + x, 0) + space * (words.length - 1);
		const y = top + li * lineHeight;
		const lastLine = li === lines.length - 1 && lines.length > 1;
		if (lastLine) {
			ctx.fillStyle = opts.accent;
			ctx.globalAlpha = ease((local - 0.15) / 0.3);
			ctx.beginPath();
			ctx.roundRect(WIDTH / 2 - total / 2 - 20, y - size * 0.62, total + 40, size * 1.24, 18);
			ctx.fill();
		}
		let x = WIDTH / 2 - total / 2;
		words.forEach((word, wi) => {
			const t = ease((local - wordIndex * 0.1) / 0.28);
			wordIndex += 1;
			ctx.globalAlpha = t;
			ctx.save();
			ctx.translate(x + widths[wi] / 2, y + (1 - t) * 26);
			ctx.scale(0.85 + 0.15 * t, 0.85 + 0.15 * t);
			ctx.shadowColor = 'rgba(0,0,0,0.6)';
			ctx.shadowBlur = lastLine ? 0 : 18;
			ctx.fillStyle = lastLine ? inkOn(opts.accent) : '#ffffff';
			ctx.textAlign = 'center';
			ctx.fillText(word, 0, 0);
			ctx.restore();
			x += widths[wi] + space;
		});
	});
	ctx.globalAlpha = 1;
	ctx.shadowBlur = 0;
}

/** Subtitle layout: a spoken-style line in a soft box near the bottom. */
function drawSubtitle(ctx: CanvasRenderingContext2D, text: string, local: number): void {
	const size = 46;
	ctx.font = `700 ${size}px ${FONT}`;
	ctx.textBaseline = 'middle';
	ctx.textAlign = 'center';
	const lines = wrapLines(ctx, text, WIDTH - 150);
	const lineHeight = size * 1.3;
	const boxH = lines.length * lineHeight + 36;
	const boxW = Math.max(...lines.map((l) => ctx.measureText(l).width)) + 56;
	const t = ease(local / 0.25);
	const centreY = HEIGHT * 0.8 + (1 - t) * 24;
	ctx.globalAlpha = t;
	ctx.fillStyle = 'rgba(0,0,0,0.58)';
	ctx.beginPath();
	ctx.roundRect(WIDTH / 2 - boxW / 2, centreY - boxH / 2, boxW, boxH, 26);
	ctx.fill();
	ctx.fillStyle = '#ffffff';
	lines.forEach((line, i) => ctx.fillText(line, WIDTH / 2, centreY - boxH / 2 + 18 + lineHeight * (i + 0.5)));
	ctx.globalAlpha = 1;
}

/** Lower-third layout: left-aligned line with an accent rule, sliding in from the side. */
function drawLowerThird(ctx: CanvasRenderingContext2D, opts: ShortVideoOptions, text: string, local: number): void {
	const size = 56;
	ctx.font = `800 ${size}px ${FONT}`;
	ctx.textBaseline = 'middle';
	ctx.textAlign = 'left';
	const lines = wrapLines(ctx, text, WIDTH - 170);
	const lineHeight = size * 1.2;
	const top = HEIGHT * 0.7 - ((lines.length - 1) * lineHeight) / 2;
	const t = ease(local / 0.35);
	ctx.globalAlpha = t;
	ctx.fillStyle = opts.accent;
	ctx.fillRect(60, top - size * 0.6, 10, lines.length * lineHeight + 8);
	ctx.shadowColor = 'rgba(0,0,0,0.65)';
	ctx.shadowBlur = 16;
	ctx.fillStyle = '#ffffff';
	lines.forEach((line, i) => ctx.fillText(line, 96 - (1 - t) * 60, top + i * lineHeight));
	ctx.shadowBlur = 0;
	ctx.globalAlpha = 1;
	ctx.textAlign = 'center';
}

/** Headline layout: a title at the top with an accent underline, the picture left clear below. */
function drawHeadline(ctx: CanvasRenderingContext2D, opts: ShortVideoOptions, text: string, local: number): void {
	const size = 60;
	ctx.font = `900 ${size}px ${FONT}`;
	ctx.textBaseline = 'middle';
	ctx.textAlign = 'center';
	const lines = wrapLines(ctx, text, WIDTH - 120);
	const lineHeight = size * 1.15;
	const top = HEIGHT * 0.2;
	const t = ease(local / 0.3);
	ctx.globalAlpha = t;
	ctx.shadowColor = 'rgba(0,0,0,0.6)';
	ctx.shadowBlur = 18;
	ctx.fillStyle = '#ffffff';
	lines.forEach((line, i) => ctx.fillText(line, WIDTH / 2, top + i * lineHeight + (1 - t) * -22));
	ctx.shadowBlur = 0;
	ctx.fillStyle = opts.accent;
	const underline = 220 * t;
	ctx.fillRect(WIDTH / 2 - underline / 2, top + lines.length * lineHeight - 8, underline, 8);
	ctx.globalAlpha = 1;
}

function drawCaption(ctx: CanvasRenderingContext2D, opts: ShortVideoOptions, layout: ReelLayout, text: string, local: number, hasImage: boolean, first: boolean): void {
	if (layout === 'subtitle') drawSubtitle(ctx, text, local);
	else if (layout === 'lowerthird') drawLowerThird(ctx, opts, text, local);
	else if (layout === 'headline') drawHeadline(ctx, opts, text, local);
	else drawBoldCaption(ctx, opts, text, local, hasImage ? HEIGHT * 0.72 : HEIGHT / 2, first ? 74 : 64);
}

function drawFrame(ctx: CanvasRenderingContext2D, opts: ShortVideoOptions, shots: VideoShot[], t: number): void {
	let start = 0;
	let index = 0;
	for (let i = 0; i < shots.length; i += 1) {
		if (t < start + shots[i].seconds || i === shots.length - 1) {
			index = i;
			break;
		}
		start += shots[i].seconds;
	}
	const shot = shots[index];
	const sinceStart = t - start;
	const last = index === shots.length - 1;
	const progress = Math.min(1, sinceStart / shot.seconds);
	const layout = opts.layout ?? LAYOUTS[(opts.seed ?? 0) % LAYOUTS.length];

	if (index > 0 && sinceStart < FADE_SECONDS) {
		const p = sinceStart / FADE_SECONDS;
		const kind = TRANSITIONS[((opts.seed ?? 0) + index) % TRANSITIONS.length];
		drawBackground(ctx, opts, shots[index - 1], index - 1, 1, false);
		if (kind === 'slide') {
			ctx.save();
			ctx.translate((1 - ease(p)) * WIDTH, 0);
			drawBackground(ctx, opts, shot, index, progress, last);
			ctx.restore();
		} else {
			ctx.globalAlpha = kind === 'fade' ? p : 1;
			drawBackground(ctx, opts, shot, index, progress, last);
			ctx.globalAlpha = 1;
			if (kind === 'flash') {
				ctx.fillStyle = `rgba(255,255,255,${(1 - p) * 0.75})`;
				ctx.fillRect(0, 0, WIDTH, HEIGHT);
			}
		}
	} else {
		drawBackground(ctx, opts, shot, index, progress, last);
	}
	ctx.globalAlpha = 1;
	ctx.textAlign = 'center';

	if (last) {
		ctx.font = `900 ${opts.brand.length > 16 ? 56 : 72}px ${FONT}`;
		ctx.fillStyle = '#ffffff';
		ctx.textBaseline = 'middle';
		ctx.shadowColor = 'rgba(0,0,0,0.6)';
		ctx.shadowBlur = 20;
		ctx.globalAlpha = ease(sinceStart / 0.4);
		ctx.fillText(opts.brand.toUpperCase(), WIDTH / 2, HEIGHT * 0.66);
		ctx.shadowBlur = 0;
		ctx.globalAlpha = 1;
		const pulse = 1 + Math.sin(sinceStart * 6) * 0.025;
		ctx.save();
		ctx.translate(WIDTH / 2, HEIGHT * 0.78);
		ctx.scale(pulse, pulse);
		ctx.font = `800 40px ${FONT}`;
		const label = `${shot.text}  →`;
		const bw = ctx.measureText(label).width + 90;
		ctx.fillStyle = opts.accent;
		ctx.beginPath();
		ctx.roundRect(-bw / 2, -48, bw, 96, 48);
		ctx.fill();
		ctx.fillStyle = inkOn(opts.accent);
		ctx.fillText(label, 0, 2);
		ctx.restore();
	} else {
		drawCaption(ctx, opts, layout, shot.text, sinceStart, Boolean(shot.image), index === 0);
	}

	// Story-style bars and the brand chip.
	const gap = 8;
	const barW = (WIDTH - 80 - gap * (shots.length - 1)) / shots.length;
	let at = 0;
	shots.forEach((sh, i) => {
		ctx.fillStyle = 'rgba(255,255,255,0.3)';
		ctx.beginPath();
		ctx.roundRect(40 + i * (barW + gap), 44, barW, 6, 3);
		ctx.fill();
		const fill = Math.max(0, Math.min(1, (t - at) / sh.seconds));
		if (fill > 0) {
			ctx.fillStyle = '#ffffff';
			ctx.beginPath();
			ctx.roundRect(40 + i * (barW + gap), 44, barW * fill, 6, 3);
			ctx.fill();
		}
		at += sh.seconds;
	});
	if (!last) {
		ctx.font = `700 26px ${FONT}`;
		const cw = ctx.measureText(opts.brand).width + 70;
		ctx.fillStyle = 'rgba(0,0,0,0.45)';
		ctx.beginPath();
		ctx.roundRect(40, 74, cw, 52, 26);
		ctx.fill();
		ctx.fillStyle = opts.accent;
		ctx.beginPath();
		ctx.arc(66, 100, 9, 0, Math.PI * 2);
		ctx.fill();
		ctx.fillStyle = '#ffffff';
		ctx.textAlign = 'left';
		ctx.textBaseline = 'middle';
		ctx.fillText(opts.brand, 86, 101);
		ctx.textAlign = 'center';
	}
}

interface MusicStyle {
	bpm: number;
	/** Semitone offsets from the root. */
	scale: number[];
	root: number;
	wave: OscillatorType;
	kick: number[];
	snare: number[];
	hat: number[];
	/** Chance that a free step plays a melody note. */
	melody: number;
	gain: number;
}

/** 16-step patterns, one per mood, so each reel gets a different groove. */
const MUSIC: Record<ReelMood, MusicStyle> = {
	chill: { bpm: 78, scale: [0, 3, 5, 7, 10], root: 196, wave: 'sine', kick: [0, 10], snare: [8], hat: [2, 6, 10, 14], melody: 0.3, gain: 0.26 },
	upbeat: { bpm: 118, scale: [0, 2, 4, 7, 9], root: 261.63, wave: 'triangle', kick: [0, 4, 8, 12], snare: [4, 12], hat: [2, 6, 10, 14], melody: 0.55, gain: 0.22 },
	beat: { bpm: 140, scale: [0, 3, 5, 6, 7, 10], root: 130.81, wave: 'sawtooth', kick: [0, 3, 8, 11], snare: [8], hat: [0, 2, 4, 6, 8, 10, 12, 13, 14, 15], melody: 0.25, gain: 0.2 },
	desi: { bpm: 100, scale: [0, 1, 4, 5, 7, 8, 11], root: 220, wave: 'triangle', kick: [0, 3, 6, 8, 11, 14], snare: [4, 12], hat: [2, 5, 10, 13], melody: 0.45, gain: 0.24 },
	warm: { bpm: 90, scale: [0, 2, 4, 7, 9], root: 220, wave: 'triangle', kick: [0, 8], snare: [12], hat: [4, 12], melody: 0.4, gain: 0.26 },
};

function noiseBuffer(audio: AudioContext, seconds: number): AudioBuffer {
	const buffer = audio.createBuffer(1, Math.floor(audio.sampleRate * seconds), audio.sampleRate);
	const data = buffer.getChannelData(0);
	for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
	return buffer;
}

/**
 * Music made with the Web Audio API, so no audio files are needed. The mood sets tempo, scale and groove;
 * the seed varies the melody, and note timing is nudged slightly so it does not sound machine-perfect.
 * A short whoosh marks every cut.
 */
function startMusic(seconds: number, mood: ReelMood, seed: number, cuts: number[]): { stream: MediaStream; stop: () => void } | null {
	const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
	if (!Ctor) return null;
	const audio = new Ctor();
	const dest = audio.createMediaStreamDestination();
	const master = audio.createGain();
	const style = MUSIC[mood];
	master.gain.value = style.gain;
	master.connect(dest);
	const rand = seededRandom(seed + 7);
	const noise = noiseBuffer(audio, 0.5);
	const step = 60 / style.bpm / 4;
	const now = audio.currentTime + 0.05;

	const hit = (kind: 'kick' | 'snare' | 'hat', at: number, velocity: number) => {
		if (kind === 'kick') {
			const osc = audio.createOscillator();
			const g = audio.createGain();
			osc.frequency.setValueAtTime(mood === 'beat' ? 110 : 140, at);
			osc.frequency.exponentialRampToValueAtTime(mood === 'beat' ? 38 : 45, at + 0.18);
			g.gain.setValueAtTime(0.9 * velocity, at);
			g.gain.exponentialRampToValueAtTime(0.001, at + (mood === 'beat' ? 0.4 : 0.22));
			osc.connect(g).connect(master);
			osc.start(at);
			osc.stop(at + 0.42);
			return;
		}
		const src = audio.createBufferSource();
		const filter = audio.createBiquadFilter();
		const g = audio.createGain();
		src.buffer = noise;
		filter.type = kind === 'hat' ? 'highpass' : 'bandpass';
		filter.frequency.value = kind === 'hat' ? 7000 : 1800;
		const length = kind === 'hat' ? 0.05 : 0.14;
		g.gain.setValueAtTime((kind === 'hat' ? 0.25 : 0.5) * velocity, at);
		g.gain.exponentialRampToValueAtTime(0.001, at + length);
		src.connect(filter).connect(g).connect(master);
		src.start(at);
		src.stop(at + length + 0.02);
	};

	const tone = (freq: number, at: number, length: number, level: number, wave: OscillatorType) => {
		const osc = audio.createOscillator();
		const g = audio.createGain();
		osc.type = wave;
		osc.frequency.value = freq;
		g.gain.setValueAtTime(0.0001, at);
		g.gain.linearRampToValueAtTime(level, at + 0.02);
		g.gain.exponentialRampToValueAtTime(0.001, at + length);
		osc.connect(g).connect(master);
		osc.start(at);
		osc.stop(at + length + 0.02);
	};

	let degree = Math.floor(rand() * style.scale.length);
	for (let n = 0, t = 0; t < seconds; n += 1, t += step) {
		const slot = n % 16;
		// A few milliseconds of drift and uneven velocity make the groove feel played, not programmed.
		const at = now + t + (rand() - 0.5) * 0.012;
		const velocity = 0.75 + rand() * 0.25;
		if (style.kick.includes(slot)) {
			hit('kick', at, velocity);
			tone(style.root / 2, at, step * 3, 0.5, 'sine');
		}
		if (style.snare.includes(slot)) hit('snare', at, velocity);
		if (style.hat.includes(slot)) hit('hat', at, velocity * 0.8);
		if (rand() < style.melody) {
			degree = Math.max(0, Math.min(style.scale.length - 1, degree + Math.floor(rand() * 3) - 1));
			const octave = rand() < 0.2 ? 2 : 1;
			tone(style.root * 2 ** (style.scale[degree] / 12) * octave, at, step * (rand() < 0.5 ? 1.6 : 3), 0.3 * velocity, style.wave);
		}
	}

	for (const cut of cuts) {
		const src = audio.createBufferSource();
		const filter = audio.createBiquadFilter();
		const g = audio.createGain();
		const at = now + Math.max(0, cut - 0.18);
		src.buffer = noise;
		filter.type = 'bandpass';
		filter.frequency.setValueAtTime(400, at);
		filter.frequency.exponentialRampToValueAtTime(4200, at + 0.2);
		g.gain.setValueAtTime(0.0001, at);
		g.gain.linearRampToValueAtTime(0.28, at + 0.12);
		g.gain.exponentialRampToValueAtTime(0.001, at + 0.3);
		src.connect(filter).connect(g).connect(master);
		src.start(at);
		src.stop(at + 0.32);
	}

	master.gain.setValueAtTime(style.gain, now + seconds - 0.6);
	master.gain.linearRampToValueAtTime(0, now + seconds);
	return { stream: dest.stream, stop: () => void audio.close() };
}

/** Renders a vertical 8 to 15 second video in the browser and returns it as a WebM or MP4 blob. */
export async function renderShortVideo(opts: ShortVideoOptions): Promise<{ blob: Blob; seconds: number }> {
	if (typeof MediaRecorder === 'undefined') throw new Error('This browser cannot record video. Try Chrome or Safari 16 or newer.');
	const shots = planShots(opts.shots, opts.cta);
	const total = shots.reduce((n, s) => n + s.seconds, 0);
	const seed = opts.seed ?? 0;
	const cuts = shots.slice(0, -1).map((_, i) => shots.slice(0, i + 1).reduce((n, s) => n + s.seconds, 0));

	const canvas = document.createElement('canvas');
	canvas.width = WIDTH;
	canvas.height = HEIGHT;
	const ctx = canvas.getContext('2d');
	if (!ctx) throw new Error('Could not start the video renderer');

	const stream = canvas.captureStream(30);
	const music = opts.music ? startMusic(total, opts.mood ?? MOODS[seed % MOODS.length], seed, cuts) : null;
	if (music) music.stream.getAudioTracks().forEach((track) => stream.addTrack(track));

	const mimeType = pickMimeType(Boolean(opts.preferMp4));
	const recorder = new MediaRecorder(stream, mimeType ? { mimeType, videoBitsPerSecond: 5_000_000 } : undefined);
	const chunks: Blob[] = [];
	recorder.ondataavailable = (e) => {
		if (e.data.size > 0) chunks.push(e.data);
	};
	const stopped = new Promise<void>((resolve) => {
		recorder.onstop = () => resolve();
	});

	const startedAt = performance.now();
	recorder.start();
	await new Promise<void>((resolve, reject) => {
		let finished = false;
		const tick = () => {
			if (finished) return;
			const t = (performance.now() - startedAt) / 1000;
			try {
				drawFrame(ctx, opts, shots, Math.min(t, total));
			} catch (error) {
				finished = true;
				reject(error instanceof Error ? error : new Error('Could not draw the video'));
				return;
			}
			if (t >= total) {
				finished = true;
				resolve();
				return;
			}
			requestAnimationFrame(tick);
		};
		// A hidden tab pauses animation frames; the timer keeps the recording moving to its end.
		const timer = window.setInterval(() => {
			if (finished) window.clearInterval(timer);
			else tick();
		}, 100);
		tick();
	});
	recorder.stop();
	music?.stop();
	await stopped;
	return { blob: new Blob(chunks, { type: recorder.mimeType || 'video/webm' }), seconds: Math.round(total) };
}
