import { BaseController } from '../baseController';
import { RouteContext } from '../../types/route-context';
import { ApiResponse, ControllerResponse } from '../types';
import { createLogger } from '../../../logger';
import { canUseTroop, getOwnedSite, takeUsage } from '../../../services/troop/troopStore';
import { MAX_CAPTION_AUDIO_BYTES, transcribeWords, type CaptionWord } from '../../../services/troop/stt';
import { LANGUAGES } from '../../../services/troop/voice';
import {
	addVideo,
	approveVideo,
	deleteVideo,
	listVideos,
	renameVideo,
	VIDEO_LIMITS,
	VIDEO_TYPES,
	type ApprovedFor,
	type VideoRow,
} from '../../../services/troop/videoLibrary';

export interface VideoLibraryData {
	videos: VideoRow[];
	limits: { rawMb: number; editedMb: number; maxSeconds: number; videos: number; totalMb: number };
}

interface VideoMeta {
	stage?: string;
	title?: string;
	seconds?: number;
	width?: number;
	height?: number;
	parentId?: string | null;
}

const APPROVALS: ApprovedFor[] = ['post', 'ad', 'both'];

const limitsView = () => ({
	rawMb: VIDEO_LIMITS.rawBytes / (1024 * 1024),
	editedMb: VIDEO_LIMITS.editedBytes / (1024 * 1024),
	maxSeconds: VIDEO_LIMITS.rawSeconds,
	videos: VIDEO_LIMITS.videosPerUser,
	totalMb: VIDEO_LIMITS.bytesPerUser / (1024 * 1024),
});

const num = (v: unknown, fallback = 0): number => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : fallback);

export class VideosController extends BaseController {
	static logger = createLogger('VideosController');

	private static async handle<T>(env: Env, context: RouteContext, run: (userId: string) => Promise<T>, failure: string): Promise<ControllerResponse<ApiResponse<T>>> {
		try {
			const userId = context.user!.id;
			if (!(await canUseTroop(env, userId, 'louie'))) throw new Error('John is part of the John or Pro plan');
			return VideosController.createSuccessResponse(await run(userId));
		} catch (error) {
			this.logger.error(failure, error);
			return VideosController.createErrorResponse<T>(error instanceof Error ? error.message : failure, 400);
		}
	}

	static async list(_request: Request, env: Env, _ctx: ExecutionContext, context: RouteContext): Promise<ControllerResponse<ApiResponse<VideoLibraryData>>> {
		return this.handle(env, context, async (userId) => {
			const appId = context.pathParams?.appId ?? '';
			if (!(await getOwnedSite(env, userId, appId))) throw new Error('Website not found');
			return { videos: await listVideos(env, userId, appId), limits: limitsView() };
		}, 'Could not load your videos');
	}

	/** A raw clip from the owner, or a version John edited from one. The body is the file itself. */
	static async upload(request: Request, env: Env, _ctx: ExecutionContext, context: RouteContext): Promise<ControllerResponse<ApiResponse<{ video: VideoRow }>>> {
		return this.handle(env, context, async (userId) => {
			const appId = context.pathParams?.appId ?? '';
			if (!(await getOwnedSite(env, userId, appId))) throw new Error('Website not found');
			const mime = (request.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase();
			if (!VIDEO_TYPES.has(mime)) throw new Error('Upload an MP4 or MOV video');
			const bytes = Number(request.headers.get('content-length') ?? 0);
			let meta: VideoMeta = {};
			try {
				meta = JSON.parse(decodeURIComponent(request.headers.get('x-video-meta') ?? '{}')) as VideoMeta;
			} catch {
				throw new Error('The video details could not be read');
			}
			const stage = meta.stage === 'edited' ? 'edited' : 'raw';
			const limitKey = stage === 'raw' ? `video-upload:${userId}` : `video-edit:${userId}`;
			if (!(await takeUsage(env, limitKey, stage === 'raw' ? VIDEO_LIMITS.uploadsPerDay : VIDEO_LIMITS.editsPerDay))) {
				throw new Error(stage === 'raw' ? 'You have added enough videos for today. Please try again tomorrow.' : 'John has saved enough edits for today. Please try again tomorrow.');
			}
			if (!request.body) throw new Error('The video is empty');
			// R2 needs the length up front to stream; without it the file is read into memory first.
			const body = bytes > 0 ? request.body : await request.arrayBuffer();
			const size = bytes > 0 ? bytes : (body as ArrayBuffer).byteLength;
			const video = await addVideo(
				env,
				userId,
				{
					appId,
					stage,
					title: typeof meta.title === 'string' ? meta.title : 'Video',
					seconds: num(meta.seconds),
					width: Math.round(num(meta.width)),
					height: Math.round(num(meta.height)),
					parentId: typeof meta.parentId === 'string' ? meta.parentId : null,
					mime,
				},
				bytes > 0 ? (body as ReadableStream).pipeThrough(new FixedLengthStream(size)) : (body as ArrayBuffer),
				size,
			);
			return { video };
		}, 'Could not save the video');
	}

	static async approve(request: Request, env: Env, _ctx: ExecutionContext, context: RouteContext): Promise<ControllerResponse<ApiResponse<{ ok: boolean }>>> {
		return this.handle(env, context, async (userId) => {
			const body = (await request.json()) as { for?: string | null; title?: string };
			const id = context.pathParams?.id ?? '';
			if (typeof body.title === 'string') await renameVideo(env, userId, id, body.title);
			if (body.for !== undefined) {
				const approvedFor = body.for === null ? null : (APPROVALS.find((a) => a === body.for) ?? null);
				if (body.for !== null && !approvedFor) throw new Error('Approve it for posts, ads or both');
				await approveVideo(env, userId, id, approvedFor);
			}
			return { ok: true };
		}, 'Could not update the video');
	}

	static async remove(_request: Request, env: Env, _ctx: ExecutionContext, context: RouteContext): Promise<ControllerResponse<ApiResponse<{ ok: boolean }>>> {
		return this.handle(env, context, async (userId) => {
			await deleteVideo(env, userId, context.pathParams?.id ?? '');
			return { ok: true };
		}, 'Could not delete the video');
	}

	/** Every spoken word of a video with its timing, for captions John burns into the edit. The body is 16 kHz WAV. */
	static async captions(request: Request, env: Env, _ctx: ExecutionContext, context: RouteContext): Promise<ControllerResponse<ApiResponse<{ words: CaptionWord[] }>>> {
		return this.handle(env, context, async (userId) => {
			if (!(await takeUsage(env, `video-captions:${userId}`, VIDEO_LIMITS.captionsPerDay))) throw new Error('John has captioned enough videos for today. Please try again tomorrow.');
			const audio = new Uint8Array(await request.arrayBuffer());
			if (audio.byteLength < 1000) throw new Error('This video has no sound to caption');
			if (audio.byteLength > MAX_CAPTION_AUDIO_BYTES) throw new Error('Captions work on up to two minutes of sound. Trim the video first.');
			const raw = new URL(request.url).searchParams.get('lang');
			const lang = LANGUAGES.find((l) => l === raw) ?? null;
			return { words: await transcribeWords(env, audio, lang) };
		}, 'Could not caption the video');
	}
}
