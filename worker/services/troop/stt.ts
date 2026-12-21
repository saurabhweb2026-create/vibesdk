// Speech to text for every microphone in AlwaysBro. Sarvam Saaras v4 understands Indian languages and
// mixed Hindi-English best; without a Sarvam key, Whisper large v3 turbo on Workers AI is used.
import { sarvamKey } from './tts';
import { LANGUAGES, type VoiceLang } from './voice';

const SARVAM_STT = 'https://api.sarvam.ai/speech-to-text';
const SARVAM_MODEL = 'saaras:v4';
const WHISPER: string = '@cf/openai/whisper-large-v3-turbo';

/** About 30 seconds of 16 kHz mono 16-bit WAV, with room for the header. */
export const MAX_AUDIO_BYTES = 1_100_000;

export interface Transcript {
	text: string;
	/** The language heard, when the service could tell. */
	lang: VoiceLang | null;
}

const asLang = (code: unknown): VoiceLang | null => LANGUAGES.find((l) => l === code) ?? null;

function toBase64(bytes: Uint8Array): string {
	let binary = '';
	const step = 0x8000;
	for (let i = 0; i < bytes.length; i += step) binary += String.fromCharCode(...bytes.subarray(i, i + step));
	return btoa(binary);
}

async function viaSarvam(key: string, audio: Uint8Array, lang: VoiceLang | null): Promise<Transcript> {
	const form = new FormData();
	form.append('file', new Blob([audio], { type: 'audio/wav' }), 'speech.wav');
	form.append('model', SARVAM_MODEL);
	form.append('mode', 'transcribe');
	form.append('language_code', lang ?? 'unknown');
	const res = await fetch(SARVAM_STT, { method: 'POST', headers: { 'api-subscription-key': key }, body: form });
	if (!res.ok) throw new Error(`Speech service answered ${res.status}`);
	const data = (await res.json()) as { transcript?: string; language_code?: string | null };
	return { text: (data.transcript ?? '').trim(), lang: asLang(data.language_code) };
}

async function viaWhisper(env: Env, audio: Uint8Array, lang: VoiceLang | null): Promise<Transcript> {
	const out = (await env.AI.run(WHISPER, {
		audio: toBase64(audio),
		task: 'transcribe',
		vad_filter: true,
		...(lang ? { language: lang.split('-')[0] } : {}),
	})) as { text?: string; transcription_info?: { language?: string } };
	const heard = out.transcription_info?.language;
	return { text: (out.text ?? '').trim(), lang: heard ? (LANGUAGES.find((l) => l.startsWith(`${heard}-`)) ?? null) : null };
}

/** Turns one spoken request (WAV) into text. A chosen language helps; without one it is detected. */
export async function transcribe(env: Env, audio: Uint8Array, lang: VoiceLang | null): Promise<Transcript> {
	const key = sarvamKey(env);
	if (key) {
		try {
			return await viaSarvam(key, audio, lang);
		} catch (error) {
			console.error('Sarvam transcription failed, using Whisper', error instanceof Error ? error.message : error);
		}
	}
	return viaWhisper(env, audio, lang);
}

/** About two minutes of 16 kHz mono 16-bit WAV, for captioning a video. */
export const MAX_CAPTION_AUDIO_BYTES = 4_000_000;

export interface CaptionWord {
	word: string;
	start: number;
	end: number;
}

interface WhisperTimed {
	text?: string;
	segments?: Array<{ start?: number; end?: number; text?: string; words?: Array<{ word?: string; start?: number; end?: number }> }>;
}

/** Every spoken word of a video's sound with its start and end time, for burned-in captions. */
export async function transcribeWords(env: Env, audio: Uint8Array, lang: VoiceLang | null): Promise<CaptionWord[]> {
	const out = (await env.AI.run(WHISPER, {
		audio: toBase64(audio),
		task: 'transcribe',
		vad_filter: true,
		...(lang ? { language: lang.split('-')[0] } : {}),
	})) as WhisperTimed;
	const words: CaptionWord[] = [];
	for (const segment of out.segments ?? []) {
		if (segment.words && segment.words.length > 0) {
			for (const w of segment.words) {
				const word = (w.word ?? '').trim();
				if (word && typeof w.start === 'number' && typeof w.end === 'number') words.push({ word, start: w.start, end: w.end });
			}
		} else if (segment.text && typeof segment.start === 'number' && typeof segment.end === 'number') {
			// Without word times, spread the segment's words evenly over it.
			const parts = segment.text.trim().split(/\s+/).filter(Boolean);
			const step = (segment.end - segment.start) / Math.max(1, parts.length);
			parts.forEach((word, i) => words.push({ word, start: (segment.start as number) + i * step, end: (segment.start as number) + (i + 1) * step }));
		}
	}
	return words;
}
