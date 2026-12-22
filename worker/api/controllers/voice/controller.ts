import { BaseController } from '../baseController';
import { RouteContext } from '../../types/route-context';
import { ApiResponse, ControllerResponse } from '../types';
import { createLogger } from '../../../logger';
import { LANGUAGES, isSpeaker, voiceTurn, type Speaker, type VoiceHistoryTurn, type VoiceTurn } from '../../../services/troop/voice';
import { MAX_AUDIO_BYTES, transcribe, type Transcript } from '../../../services/troop/stt';
import { takeUsage } from '../../../services/troop/troopStore';
import { DONE_NOW, doNow } from '../../../services/troop/voiceActions';
import { getOwnerWhatsApp } from '../../../services/troop/ownerWhatsApp';
import { authMiddleware } from '../../../middleware/auth/auth';

/** Spoken requests a day: signed-in owners talk a lot, visitors only try the landing page. */
const DAILY_TRANSCRIPTS_USER = 600;
const DAILY_TRANSCRIPTS_GUEST = 40;

interface TurnBody {
	text?: string;
	history?: VoiceHistoryTurn[];
	page?: string;
	speaker?: string;
	lang?: string;
}

export class VoiceController extends BaseController {
	static logger = createLogger('VoiceController');

	static async turn(request: Request, env: Env, _ctx: ExecutionContext, context: RouteContext): Promise<ControllerResponse<ApiResponse<VoiceTurn>>> {
		const body = (await request.json()) as TurnBody;
		const text = String(body.text ?? '').trim();
		if (!text) return VoiceController.createErrorResponse<VoiceTurn>('Say something first', 400);
		try {
			const history = Array.isArray(body.history) ? body.history.filter((t) => (t.role === 'user' || t.role === 'assistant') && typeof t.content === 'string').map((t) => ({ ...t, speaker: isSpeaker(String(t.speaker)) ? t.speaker : undefined })) : [];
			const turn = await voiceTurn(env, {
				text,
				history,
				page: body.page,
				speaker: isSpeaker(String(body.speaker)) ? (body.speaker as Speaker) : 'bob',
				lang: LANGUAGES.some((l) => l === body.lang) ? String(body.lang) : '',
			});
			const userId = context.user?.id;
			if (userId && DONE_NOW.has(turn.action.type)) {
				const number = turn.action.type === 'remind' ? await getOwnerWhatsApp(env, userId).then((o) => (o.verified ? (o.number ?? '') : '')).catch(() => '') : '';
				turn.result = await doNow(env, userId, turn.action, number).catch((error: unknown) => {
					this.logger.error('Voice job failed', error);
					return 'I could not finish that just now. Please try again in a minute.';
				});
			}
			return VoiceController.createSuccessResponse(turn);
		} catch (error) {
			this.logger.error('Voice turn failed', error);
			return VoiceController.createErrorResponse<VoiceTurn>('The team could not hear you. Please try again.', 500);
		}
	}

	/** Turns one spoken request (16 kHz WAV in the body) into text. */
	static async transcribe(request: Request, env: Env, _ctx: ExecutionContext, context: RouteContext): Promise<ControllerResponse<ApiResponse<Transcript>>> {
		// The route is open to landing-page visitors, so a signed-in owner is recognised here.
		const userId = context.user?.id ?? (await authMiddleware(request, env).catch(() => null))?.user.id;
		const who = userId ? `user:${userId}` : `ip:${request.headers.get('cf-connecting-ip') ?? 'unknown'}`;
		if (!(await takeUsage(env, `stt:${who}`, userId ? DAILY_TRANSCRIPTS_USER : DAILY_TRANSCRIPTS_GUEST))) {
			return VoiceController.createErrorResponse<Transcript>(userId ? 'You have used voice a lot today. Please type for now.' : 'Sign in to keep using your voice.', 429);
		}
		const audio = new Uint8Array(await request.arrayBuffer());
		if (audio.length < 1000) return VoiceController.createErrorResponse<Transcript>('We did not hear anything', 400);
		if (audio.length > MAX_AUDIO_BYTES) return VoiceController.createErrorResponse<Transcript>('Please keep it under 30 seconds', 413);
		const raw = new URL(request.url).searchParams.get('lang');
		const lang = LANGUAGES.find((l) => l === raw) ?? null;
		try {
			return VoiceController.createSuccessResponse(await transcribe(env, audio, lang));
		} catch (error) {
			this.logger.error('Transcription failed', error);
			return VoiceController.createErrorResponse<Transcript>('We could not hear that clearly. Please try again.', 502);
		}
	}
}
