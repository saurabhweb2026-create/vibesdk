import { BaseController } from '../baseController';
import { ownedVideoUrl, readOwnedVideo } from '../../../services/troop/videoLibrary';
import { RouteContext } from '../../types/route-context';
import { ApiResponse, ControllerResponse } from '../types';
import { createLogger } from '../../../logger';
import { canUseTroop, getOwnedSite } from '../../../services/troop/troopStore';
import { canAffordMedia, chargeMedia } from '../../../services/credits/purchasedCredits';
import {
	MetaPostRow,
	MetaStatus,
	MetaTarget,
	cancelPost,
	connectUrl,
	createPost,
	disconnect,
	getStatus,
} from '../../../services/meta/metaService';
import type { ConnectMode } from '../../../services/meta/metaService';
import { AdRow, launchAd, listAds } from '../../../services/meta/metaAds';

interface PostBody {
	appId?: string;
	message?: string;
	image?: string;
	video?: string;
	/** A video from John's library, posted instead of an uploaded one. */
	videoId?: string;
	target?: string;
	scheduleAt?: number;
}

interface AdBody {
	appId: string;
	message: string;
	image: string;
	dailyBudget: number;
	days: number;
	whatsappNumber: string;
	ageMin: number;
	ageMax: number;
	/** A video from John's library; the picture becomes its cover. */
	videoId?: string;
}

const TARGETS: MetaTarget[] = ['facebook', 'instagram', 'both'];

function toBase64(bytes: Uint8Array): string {
	let binary = '';
	const step = 0x8000;
	for (let i = 0; i < bytes.length; i += step) binary += String.fromCharCode(...bytes.subarray(i, i + step));
	return btoa(binary);
}

export class MetaController extends BaseController {
	static logger = createLogger('MetaController');

	private static async handle<T>(run: () => Promise<T>, failure: string): Promise<ControllerResponse<ApiResponse<T>>> {
		try {
			return MetaController.createSuccessResponse(await run());
		} catch (error) {
			this.logger.error(failure, error);
			return MetaController.createErrorResponse<T>(error instanceof Error ? error.message : failure, 400);
		}
	}

	static async status(_request: Request, env: Env, _ctx: ExecutionContext, context: RouteContext): Promise<ControllerResponse<ApiResponse<MetaStatus>>> {
		return this.handle(() => getStatus(env, context.user!.id), 'Could not load your Meta connection');
	}

	static async connect(request: Request, env: Env, _ctx: ExecutionContext, context: RouteContext): Promise<ControllerResponse<ApiResponse<{ url: string }>>> {
		const flag = new URL(request.url).searchParams.get('ads');
		const mode: ConnectMode = flag === 'wa' ? 'wa' : flag === '1' ? 'ads' : 'post';
		return this.handle(async () => ({ url: await connectUrl(env, context.user!.id, mode) }), 'Could not start the Meta sign-in');
	}

	static async remove(_request: Request, env: Env, _ctx: ExecutionContext, context: RouteContext): Promise<ControllerResponse<ApiResponse<{ ok: boolean }>>> {
		return this.handle(async () => {
			await disconnect(env, context.user!.id);
			return { ok: true };
		}, 'Could not disconnect Meta');
	}

	static async post(request: Request, env: Env, _ctx: ExecutionContext, context: RouteContext): Promise<ControllerResponse<ApiResponse<{ post: MetaPostRow }>>> {
		return this.handle(async () => {
			const user = context.user!;
			if (!(await canUseTroop(env, user.id, 'louie'))) throw new Error('John is part of the John or Pro plan');
			const body = (await request.json()) as PostBody;
			const appId = String(body.appId ?? '');
			if (!(await getOwnedSite(env, user.id, appId))) throw new Error('Website not found');
			const target = TARGETS.find((t) => t === body.target);
			if (!target) throw new Error('Choose where to post');
			if (typeof body.videoId === 'string' && body.videoId) {
				const stored = await readOwnedVideo(env, user.id, body.videoId);
				if (!stored) throw new Error('That video was not found');
				if (stored.type !== 'video/mp4') throw new Error('Facebook and Instagram take MP4. Let John edit this video first; his edits are saved as MP4.');
				if (stored.bytes.byteLength > 18 * 1024 * 1024) throw new Error('This video is over 18 MB. Let John trim it first.');
				body.video = `data:video/mp4;base64,${toBase64(stored.bytes)}`;
			}
			const kind = typeof body.video === 'string' && body.video ? 'reel' : typeof body.image === 'string' && body.image ? 'picture' : null;
			if (kind && !(await canAffordMedia(env, user.id, kind))) {
				throw new Error(`Your monthly ${kind}s are used up. Top up credits to post another.`);
			}
			const post = await createPost(env, user.id, {
				appId,
				message: String(body.message ?? ''),
				image: typeof body.image === 'string' ? body.image : undefined,
				video: typeof body.video === 'string' ? body.video : undefined,
				target,
				scheduleAt: typeof body.scheduleAt === 'number' ? body.scheduleAt : undefined,
			});
			if (kind) await chargeMedia(env, user.id, kind);
			return { post };
		}, 'Could not post to Meta');
	}

	static async cancel(_request: Request, env: Env, _ctx: ExecutionContext, context: RouteContext): Promise<ControllerResponse<ApiResponse<{ ok: boolean }>>> {
		return this.handle(async () => {
			await cancelPost(env, context.user!.id, context.pathParams?.id ?? '');
			return { ok: true };
		}, 'Could not cancel the post');
	}

	static async ads(_request: Request, env: Env, _ctx: ExecutionContext, context: RouteContext): Promise<ControllerResponse<ApiResponse<{ ads: AdRow[] }>>> {
		return this.handle(async () => ({ ads: await listAds(env, context.user!.id) }), 'Could not load your ads');
	}

	static async launch(request: Request, env: Env, _ctx: ExecutionContext, context: RouteContext): Promise<ControllerResponse<ApiResponse<{ ad: AdRow }>>> {
		return this.handle(async () => {
			const user = context.user!;
			if (!(await canUseTroop(env, user.id, 'louie'))) throw new Error('John is part of the John or Pro plan');
			const body = (await request.json()) as Partial<AdBody>;
			const appId = String(body.appId ?? '');
			if (!(await getOwnedSite(env, user.id, appId))) throw new Error('Website not found');
			const videoUrl = typeof body.videoId === 'string' && body.videoId ? await ownedVideoUrl(env, user.id, body.videoId) : undefined;
			if (body.videoId && !videoUrl) throw new Error('That video was not found, or is not an MP4. Let John edit it first.');
			const ad = await launchAd(env, user.id, {
				videoUrl: videoUrl ?? undefined,
				appId,
				message: String(body.message ?? ''),
				image: String(body.image ?? ''),
				dailyBudget: Number(body.dailyBudget),
				days: Number(body.days),
				whatsappNumber: String(body.whatsappNumber ?? '').replace(/\D/g, ''),
				ageMin: typeof body.ageMin === 'number' ? body.ageMin : undefined,
				ageMax: typeof body.ageMax === 'number' ? body.ageMax : undefined,
			});
			return { ad };
		}, 'Could not launch the ad');
	}
}
