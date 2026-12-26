// Human-sounding Indian voices from Sarvam AI: Bulbul v4 Flash first, Bulbul v3 if a v4 voice is refused.
// Without a key the browser falls back to the device voice.
import type { Speaker, VoiceLang } from './voice';

const ENDPOINT = 'https://api.sarvam.ai/text-to-speech';
const MODEL = 'bulbul:v4-flash';
const FALLBACK_MODEL = 'bulbul:v3';

/**
 * One distinct Bulbul v4 Flash persona per teammate. Leo, Rita, Zoya and Arjun use Bulbul v3 voices.
 * English-Hindi personas switch naturally between the two, which is how most owners talk.
 */
const SPEAKER_VOICE: Partial<Record<Speaker, string>> = {
	bob: 'shubh_enhi_companion',
	jack: 'sunny_en_social',
	john: 'rohan_en_recovery',
	maria: 'aparna_en_companion',
	anni: 'ishita_enhi_companion',
};
/** The same teammate on Bulbul v3, used when a v4 persona is unavailable. */
const V3_VOICE: Record<Speaker, string> = { bob: 'shubh', jack: 'ratan', john: 'ashutosh', maria: 'priya', anni: 'ishita', leo: 'kabir', rita: 'simran', zoya: 'kavya', arjun: 'aditya' };
const PACE: Record<Speaker, number> = { bob: 1, jack: 1.04, john: 0.97, maria: 0.98, anni: 1.05, leo: 1.05, rita: 1, zoya: 1.02, arjun: 0.98 };

interface SarvamSecret {
	SARVAM_API_KEY?: string;
}

export const sarvamKey = (env: Env): string | undefined => (env as unknown as SarvamSecret).SARVAM_API_KEY?.trim() || undefined;
export const ttsConfigured = (env: Env): boolean => Boolean(sarvamKey(env));

function fromBase64(text: string): Uint8Array {
	const binary = atob(text);
	const bytes = new Uint8Array(binary.length);
	for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
	return bytes;
}

async function request(key: string, body: Record<string, unknown>): Promise<Response> {
	return fetch(ENDPOINT, {
		method: 'POST',
		headers: { 'api-subscription-key': key, 'content-type': 'application/json' },
		body: JSON.stringify(body),
	});
}

/** Returns WAV audio for the sentence in the teammate's voice. */
export async function speakAs(env: Env, text: string, lang: VoiceLang, who: Speaker): Promise<Uint8Array> {
	const key = sarvamKey(env);
	if (!key) throw new Error('Voice is not configured');
	const base = { text: text.slice(0, 600), target_language_code: lang, pace: PACE[who], speech_sample_rate: 24000 };
	// English-only personas sound foreign in Hindi; there the teammate's Bulbul v3 voice speaks instead.
	const persona = SPEAKER_VOICE[who];
	const usePersona = persona && (lang === 'en-IN' || persona.includes('_enhi_'));
	let res = usePersona ? await request(key, { ...base, model: MODEL, speaker: persona }) : null;
	if (!res || res.status === 400 || res.status === 404) res = await request(key, { ...base, model: FALLBACK_MODEL, speaker: V3_VOICE[who] });
	if (!res.ok) throw new Error(`Voice service answered ${res.status}`);
	const data = (await res.json()) as { audios?: string[] };
	const audio = data.audios?.[0];
	if (!audio) throw new Error('Voice service sent no audio');
	return fromBase64(audio);
}
