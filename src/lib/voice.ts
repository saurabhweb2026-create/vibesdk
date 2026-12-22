import { useCallback, useRef, useState } from 'react';
import { apiClient } from '@/lib/api-client';
import { routeToSpeaker } from '@/lib/audio-devices';
import { ListenFailure, listenOnce, canRecord, type Heard, type Listening, type ListenOptions } from '@/lib/voice-input';

export const canListen = (): boolean => canRecord();
export const canSpeak = () => typeof window !== 'undefined' && 'speechSynthesis' in window;

const FEMALE = /female|woman|zira|heera|veena|neerja|swara|kalpana|lekha|samantha|aria|jenny|susan|karen/i;
const NEURAL = /natural|neural|online|google/i;

function loadVoices(): Promise<SpeechSynthesisVoice[]> {
	const now = window.speechSynthesis.getVoices();
	if (now.length) return Promise.resolve(now);
	return new Promise((resolve) => {
		const done = () => resolve(window.speechSynthesis.getVoices());
		window.speechSynthesis.addEventListener('voiceschanged', done, { once: true });
		setTimeout(done, 1000);
	});
}

export type VoiceWho = 'bob' | 'jack' | 'john' | 'maria' | 'anni' | 'leo' | 'rita' | 'zoya' | 'arjun';

/** The device voice used when the studio voice is unavailable: the women get female voices, everyone differs in pitch and in which voice they take. */
const STYLE: Record<VoiceWho, { female: boolean; pitch: number; rate: number; rank: number }> = {
	bob: { female: false, pitch: 0.95, rate: 0.98, rank: 0 },
	jack: { female: false, pitch: 1.12, rate: 1.04, rank: 1 },
	john: { female: false, pitch: 0.8, rate: 0.94, rank: 2 },
	maria: { female: true, pitch: 1.05, rate: 1, rank: 0 },
	anni: { female: true, pitch: 1.15, rate: 1.06, rank: 1 },
	leo: { female: false, pitch: 1.05, rate: 1.06, rank: 3 },
	rita: { female: true, pitch: 1.1, rate: 1, rank: 2 },
	zoya: { female: true, pitch: 1, rate: 1.02, rank: 3 },
	arjun: { female: false, pitch: 0.9, rate: 0.98, rank: 4 },
};

/** The most human voice the device has for a language and speaker: neural and Indian first. */
function pickVoice(voices: SpeechSynthesisVoice[], lang: string, who: VoiceWho): SpeechSynthesisVoice | undefined {
	const base = lang.split('-')[0].toLowerCase();
	const same = voices.filter((v) => v.lang.toLowerCase().replace('_', '-').startsWith(base));
	const exact = same.filter((v) => v.lang.toLowerCase().replace('_', '-') === lang.toLowerCase());
	const pool = exact.length ? exact : same;
	const style = STYLE[who];
	const score = (v: SpeechSynthesisVoice) => (FEMALE.test(v.name) === style.female ? 2 : 0) + (NEURAL.test(v.name) ? 1 : 0);
	const ranked = [...pool].sort((a, b) => score(b) - score(a));
	const best = score(ranked[0]);
	const equals = ranked.filter((v) => score(v) === best);
	return equals[style.rank % equals.length];
}

let speakToken = 0;

/** One audio element is reused so the browser keeps allowing playback after the first tap. */
let player: HTMLAudioElement | null = null;
const SILENT_WAV = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=';

/** Browsers only allow audio after a tap, so the shared element is unlocked on the first one. */
function unlockPlayer(): void {
	if (player) return;
	player = new Audio(SILENT_WAV);
	void player.play().then(() => player?.pause()).catch(() => { player = null; });
}

if (typeof document !== 'undefined') {
	for (const type of ['pointerdown', 'touchend', 'keydown'] as const) {
		document.addEventListener(type, unlockPlayer, { once: true, passive: true });
	}
}
/** When the studio voice failed, the device voice is used until this time. */
let studioRetryAt = 0;
const STUDIO_RETRY_MS = 5 * 60 * 1000;

async function speakStudio(text: string, lang: string, who: VoiceWho, token: number): Promise<boolean> {
	if (Date.now() < studioRetryAt) return false;
	const audio = await apiClient.speakAudio(text, lang, who);
	if (!audio) {
		studioRetryAt = Date.now() + STUDIO_RETRY_MS;
		return false;
	}
	if (token !== speakToken) return true;
	player ??= new Audio();
	const url = URL.createObjectURL(audio);
	const el = player;
	await routeToSpeaker(el);
	let started = false;
	try {
		await new Promise<void>((resolve, reject) => {
			el.onended = () => resolve();
			el.onpause = () => resolve();
			el.onerror = () => reject(new Error('playback'));
			el.src = url;
			el.play().then(() => { started = true; }, reject);
		});
	} catch {
		// a blocked start falls back to the device voice; a mid-sentence error is not repeated
	} finally {
		URL.revokeObjectURL(url);
	}
	return started;
}

/** Speaks as the given teammate: a studio Indian voice when it is set up, the device voice otherwise. */
export async function speak(text: string, lang = 'en-IN', who: VoiceWho = 'bob'): Promise<void> {
	const token = ++speakToken;
	if (canSpeak()) window.speechSynthesis.cancel();
	player?.pause();
	if (await speakStudio(text, lang, who, token)) return;
	if (!canSpeak() || token !== speakToken) return;
	const voice = pickVoice(await loadVoices(), lang, who);
	if (token !== speakToken) return;
	await new Promise<void>((resolve) => {
		const utterance = new SpeechSynthesisUtterance(text);
		utterance.voice = voice ?? null;
		utterance.lang = voice?.lang ?? lang;
		utterance.rate = STYLE[who].rate;
		utterance.pitch = STYLE[who].pitch;
		utterance.onend = () => resolve();
		utterance.onerror = () => resolve();
		window.speechSynthesis.speak(utterance);
	});
}

export function stopSpeaking(): void {
	speakToken++;
	player?.pause();
	if (canSpeak()) window.speechSynthesis.cancel();
}

export type ListenPhase = 'idle' | 'waiting' | 'hearing' | 'working';

/**
 * Listens to one request at a time. It waits for the person to begin, lets them pause, and ends after a real
 * silence or when finish() is called. Rejects with the reason (not-allowed, no-speech, aborted, failed).
 */
export function useListen() {
	const [phase, setPhase] = useState<ListenPhase>('idle');
	const [level, setLevel] = useState(0);
	const active = useRef<Listening | null>(null);

	const listenFull = useCallback((lang = '', options: Omit<ListenOptions, 'lang' | 'onLevel' | 'onSpeech' | 'onTranscribing'> = {}): Promise<Heard> => {
		active.current?.cancel();
		setPhase('waiting');
		const session = listenOnce({
			...options,
			lang,
			onLevel: setLevel,
			onSpeech: () => setPhase('hearing'),
			onTranscribing: () => setPhase('working'),
		});
		active.current = session;
		return session.result
			.catch((error: unknown) => {
				throw new Error(error instanceof ListenFailure ? error.reason : 'failed');
			})
			.finally(() => {
				if (active.current === session) {
					active.current = null;
					setPhase('idle');
					setLevel(0);
				}
			});
	}, []);

	const listen = useCallback((lang = '', options: Omit<ListenOptions, 'lang' | 'onLevel' | 'onSpeech' | 'onTranscribing'> = {}) => listenFull(lang, options).then((heard) => heard.text), [listenFull]);

	const finish = useCallback(() => active.current?.finish(), []);
	const cancel = useCallback(() => active.current?.cancel(), []);

	return { listening: phase !== 'idle', phase, level, listen, listenFull, finish, cancel };
}
