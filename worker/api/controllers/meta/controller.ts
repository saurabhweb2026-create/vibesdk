import { BaseController } from '../baseController';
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
}

const TARGETS: MetaTarget[] = ['facebook', 'instagram', 'both'];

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
			const ad = await launchAd(env, user.id, {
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
