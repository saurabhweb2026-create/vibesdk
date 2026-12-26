import { TEAM_INTROS, type IntroSpeaker } from 'shared/team-intros';
import { speakAs, ttsConfigured } from './tts';

/** Clear English studio voices on Workers AI, one per teammate and matched to their gender. */
const AURA_VOICE: Record<IntroSpeaker, string> = {
	jack: 'orion',
	john: 'arcas',
	maria: 'asteria',
	anni: 'luna',
	leo: 'apollo',
	rita: 'athena',
	zoya: 'thalia',
	arjun: 'zeus',
	bob: 'hermes',
};

export interface IntroClip {
	audio: ArrayBuffer;
	contentType: string;
	lang: 'hinglish' | 'english';
}

type AiRunner = { run(model: string, input: Record<string, unknown>, options?: Record<string, unknown>): Promise<unknown> };

async function toBuffer(result: unknown): Promise<ArrayBuffer> {
	if (result instanceof Response) return result.arrayBuffer();
	if (result instanceof ReadableStream) return new Response(result).arrayBuffer();
	if (result instanceof ArrayBuffer) return result;
	if (result instanceof Uint8Array) return result.slice().buffer as ArrayBuffer;
	const audio = (result as { audio?: string } | null)?.audio;
	if (typeof audio === 'string') return Uint8Array.from(atob(audio), (ch) => ch.charCodeAt(0)).buffer;
	throw new Error('No audio in the voice reply');
}

/**
 * The teammate's landing-page intro. Hinglish in their Sarvam voice when that is set up,
 * otherwise plain English in a clear Workers AI voice of the same gender.
 */
export async function introClip(env: Env, id: IntroSpeaker): Promise<IntroClip> {
	const intro = TEAM_INTROS[id];
	if (ttsConfigured(env)) {
		try {
			const wav = await speakAs(env, intro.speech, 'hi-IN', id);
			return { audio: wav.slice().buffer as ArrayBuffer, contentType: 'audio/wav', lang: 'hinglish' };
		} catch {
			// The English voice below still answers.
		}
	}
	const ai = env.AI as unknown as AiRunner;
	const result = await ai.run('@cf/deepgram/aura-2-en', { text: intro.english, speaker: AURA_VOICE[id], encoding: 'mp3' }, { returnRawResponse: true });
	const audio = await toBuffer(result);
	if (audio.byteLength < 1000) throw new Error('The voice reply was empty');
	return { audio, contentType: 'audio/mpeg', lang: 'english' };
}
