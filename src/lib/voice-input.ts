import { apiClient } from '@/lib/api-client';
import { openMic } from '@/lib/audio-devices';

/**
 * Records one spoken request and turns it into text. It waits for the person to start, lets them pause
 * to think, and stops only after a real silence, so a request is never cut off half way.
 */

export interface ListenOptions {
	/** A language picked by the person; empty lets the speech service detect it. */
	lang?: string;
	/** How long to wait for the first word. */
	startTimeoutMs?: number;
	/** How long a silence after speaking ends the request. */
	endSilenceMs?: number;
	/** Longest request; the speech service takes about 30 seconds at a time. */
	maxMs?: number;
	/** Loudness from 0 to 1, for a level meter. */
	onLevel?: (level: number) => void;
	/** Called once the person starts speaking. */
	onSpeech?: () => void;
	/** Called when recording ends and the words are being worked out. */
	onTranscribing?: () => void;
}

export interface Heard {
	text: string;
	lang: string | null;
}

/** Reasons a listen ends without words. */
export type ListenError = 'not-allowed' | 'no-speech' | 'aborted' | 'unsupported' | 'failed';

export class ListenFailure extends Error {
	constructor(readonly reason: ListenError, message?: string) {
		super(message ?? reason);
		this.name = 'ListenFailure';
	}
}

type AudioCtor = typeof AudioContext;
const audioCtor = (): AudioCtor | undefined =>
	typeof window === 'undefined' ? undefined : (window.AudioContext ?? (window as unknown as { webkitAudioContext?: AudioCtor }).webkitAudioContext);

export const canRecord = (): boolean => typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia) && Boolean(audioCtor());

const TARGET_RATE = 16000;
const CALIBRATE_MS = 250;
const MIN_SPEECH_MS = 300;

function downsample(chunks: Float32Array[], fromRate: number): Int16Array {
	const length = chunks.reduce((n, c) => n + c.length, 0);
	const ratio = fromRate / TARGET_RATE;
	const out = new Int16Array(Math.floor(length / ratio));
	let chunk = 0;
	let offset = 0;
	let consumed = 0;
	for (let i = 0; i < out.length; i += 1) {
		const end = Math.floor((i + 1) * ratio);
		let sum = 0;
		let count = 0;
		while (consumed < end && chunk < chunks.length) {
			sum += chunks[chunk][offset];
			count += 1;
			consumed += 1;
			offset += 1;
			if (offset >= chunks[chunk].length) {
				chunk += 1;
				offset = 0;
			}
		}
		const sample = Math.max(-1, Math.min(1, count ? sum / count : 0));
		out[i] = sample < 0 ? sample * 0x8000 : sample * 0x7fff;
	}
	return out;
}

function toWav(samples: Int16Array): Blob {
	const buffer = new ArrayBuffer(44 + samples.length * 2);
	const view = new DataView(buffer);
	const text = (at: number, value: string) => {
		for (let i = 0; i < value.length; i += 1) view.setUint8(at + i, value.charCodeAt(i));
	};
	text(0, 'RIFF');
	view.setUint32(4, 36 + samples.length * 2, true);
	text(8, 'WAVE');
	text(12, 'fmt ');
	view.setUint32(16, 16, true);
	view.setUint16(20, 1, true);
	view.setUint16(22, 1, true);
	view.setUint32(24, TARGET_RATE, true);
	view.setUint32(28, TARGET_RATE * 2, true);
	view.setUint16(32, 2, true);
	view.setUint16(34, 16, true);
	text(36, 'data');
	view.setUint32(40, samples.length * 2, true);
	new Int16Array(buffer, 44).set(samples);
	return new Blob([buffer], { type: 'audio/wav' });
}

/** One listening session. Call finish() to end early, or cancel() to throw it away. */
export class Listening {
	readonly result: Promise<Heard>;
	private finishNow: () => void = () => undefined;
	private cancelNow: () => void = () => undefined;

	constructor(options: ListenOptions = {}) {
		this.result = this.run(options);
	}

	/** The person is done talking: stop and work out the words. */
	finish(): void {
		this.finishNow();
	}

	cancel(): void {
		this.cancelNow();
	}

	private async run(o: ListenOptions): Promise<Heard> {
		const Ctor = audioCtor();
		if (!canRecord() || !Ctor) throw new ListenFailure('unsupported');
		const startTimeout = o.startTimeoutMs ?? 8000;
		const endSilence = o.endSilenceMs ?? 1700;
		const maxMs = o.maxMs ?? 28000;

		let stream: MediaStream;
		try {
			stream = await openMic();
		} catch (error) {
			const name = error instanceof DOMException ? error.name : '';
			throw new ListenFailure(name === 'NotAllowedError' || name === 'SecurityError' ? 'not-allowed' : 'failed');
		}
		const ctx = new Ctor();
		if (ctx.state === 'suspended') await ctx.resume().catch(() => undefined);
		const source = ctx.createMediaStreamSource(stream);
		const node = ctx.createScriptProcessor(4096, 1, 1);
		const mute = ctx.createGain();
		mute.gain.value = 0;
		source.connect(node);
		node.connect(mute);
		mute.connect(ctx.destination);

		const chunks: Float32Array[] = [];
		const started = performance.now();
		let noise = 0;
		let noiseSamples = 0;
		let speechMs = 0;
		let silenceMs = 0;
		let speaking = false;

		const outcome = await new Promise<'done' | 'cancel' | 'silent'>((resolve) => {
			let settled = false;
			const settle = (value: 'done' | 'cancel' | 'silent') => {
				if (settled) return;
				settled = true;
				resolve(value);
			};
			this.finishNow = () => settle(speaking || speechMs > 0 ? 'done' : 'silent');
			this.cancelNow = () => settle('cancel');
			node.onaudioprocess = (event) => {
				const data = event.inputBuffer.getChannelData(0);
				const ms = (data.length / ctx.sampleRate) * 1000;
				let sum = 0;
				for (let i = 0; i < data.length; i += 1) sum += data[i] * data[i];
				const rms = Math.sqrt(sum / data.length);
				const elapsed = performance.now() - started;
				o.onLevel?.(Math.min(1, rms * 12));
				if (elapsed < CALIBRATE_MS) {
					noise = (noise * noiseSamples + rms) / (noiseSamples + 1);
					noiseSamples += 1;
					chunks.push(new Float32Array(data));
					return;
				}
				const threshold = Math.max(0.012, Math.min(noise, 0.03) * 2.6);
				const loud = rms > threshold;
				chunks.push(new Float32Array(data));
				if (loud) {
					speechMs += ms;
					silenceMs = 0;
					if (!speaking && speechMs >= MIN_SPEECH_MS / 2) {
						speaking = true;
						o.onSpeech?.();
					}
				} else if (speaking) {
					silenceMs += ms;
					// Slowly follow the room's own noise while the person pauses.
					noise = noise * 0.98 + rms * 0.02;
				}
				if (!speaking && elapsed > startTimeout) settle('silent');
				else if (speaking && speechMs >= MIN_SPEECH_MS && silenceMs >= endSilence) settle('done');
				else if (elapsed >= maxMs) settle(speaking ? 'done' : 'silent');
			};
		});

		node.onaudioprocess = null;
		source.disconnect();
		node.disconnect();
		mute.disconnect();
		stream.getTracks().forEach((t) => t.stop());
		const rate = ctx.sampleRate;
		void ctx.close().catch(() => undefined);
		o.onLevel?.(0);

		if (outcome === 'cancel') throw new ListenFailure('aborted');
		if (outcome === 'silent') throw new ListenFailure('no-speech');

		o.onTranscribing?.();
		const wav = toWav(downsample(chunks, rate));
		let res;
		try {
			res = await apiClient.transcribeSpeech(wav, o.lang ?? '');
		} catch (error) {
			throw new ListenFailure('failed', error instanceof Error ? error.message : undefined);
		}
		const text = res.data?.text?.trim() ?? '';
		if (!text) throw new ListenFailure('no-speech');
		return { text, lang: res.data?.lang ?? null };
	}
}

/** Listens once and returns what was said. */
export function listenOnce(options: ListenOptions = {}): Listening {
	return new Listening(options);
}
