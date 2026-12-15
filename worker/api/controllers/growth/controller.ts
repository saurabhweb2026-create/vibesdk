import { BaseController } from '../baseController';
import { RouteContext } from '../../types/route-context';
import { ApiResponse, ControllerResponse } from '../types';
import { createLogger } from '../../../logger';
import { getOwnedSite, takeUsage } from '../../../services/troop/troopStore';
import { getBrand } from '../../../services/troop/plan';
import { planCustomers, replyToReview, watchCompetitors, type LeoPlan, type RitaReply, type RitaWatch } from '../../../services/troop/growth';

const LEO_PER_DAY = 6;
const RITA_REPLIES_PER_DAY = 40;
const RITA_WATCH_PER_DAY = 4;

export class GrowthController extends BaseController {
	static logger = createLogger('GrowthController');

	private static async handle<T>(context: RouteContext, run: (userId: string) => Promise<T>, failure: string): Promise<ControllerResponse<ApiResponse<T>>> {
		try {
			return GrowthController.createSuccessResponse(await run(context.user!.id));
		} catch (error) {
			this.logger.error(failure, error);
			return GrowthController.createErrorResponse<T>(error instanceof Error ? error.message : failure, 400);
		}
	}

	private static async site(env: Env, userId: string, appId: string) {
		const site = await getOwnedSite(env, userId, appId);
		if (!site) throw new Error('Website not found');
		return { site, brand: await getBrand(env, userId, site.id) };
	}

	static async leo(request: Request, env: Env, _ctx: ExecutionContext, context: RouteContext): Promise<ControllerResponse<ApiResponse<LeoPlan>>> {
		return this.handle(context, async (userId) => {
			const { site, brand } = await this.site(env, userId, context.pathParams?.appId ?? '');
			if (!(await takeUsage(env, `leo:${userId}`, LEO_PER_DAY))) throw new Error('Leo has made enough plans for today. Please try again tomorrow.');
			const body = (await request.json().catch(() => ({}))) as { area?: unknown };
			return planCustomers(env, site, brand, String(body.area ?? '').slice(0, 120));
		}, 'Leo could not make a plan');
	}

	static async ritaReply(request: Request, env: Env, _ctx: ExecutionContext, context: RouteContext): Promise<ControllerResponse<ApiResponse<RitaReply>>> {
		return this.handle(context, async (userId) => {
			const { site, brand } = await this.site(env, userId, context.pathParams?.appId ?? '');
			const body = (await request.json().catch(() => ({}))) as { review?: unknown; rating?: unknown };
			const review = String(body.review ?? '').trim();
			if (review.length < 3) throw new Error('Paste the review you want to answer.');
			if (!(await takeUsage(env, `rita-reply:${userId}`, RITA_REPLIES_PER_DAY))) throw new Error('Rita has written enough replies for today.');
			const stars = Number(body.rating);
			return replyToReview(env, site, brand, review, Number.isInteger(stars) && stars >= 1 && stars <= 5 ? stars : null);
		}, 'Rita could not write the reply');
	}

	static async ritaWatch(request: Request, env: Env, _ctx: ExecutionContext, context: RouteContext): Promise<ControllerResponse<ApiResponse<RitaWatch>>> {
		return this.handle(context, async (userId) => {
			const { site, brand } = await this.site(env, userId, context.pathParams?.appId ?? '');
			if (!(await takeUsage(env, `rita-watch:${userId}`, RITA_WATCH_PER_DAY))) throw new Error('Rita has checked competitors enough for today.');
			const body = (await request.json().catch(() => ({}))) as { competitors?: unknown };
			const competitors = Array.isArray(body.competitors) ? body.competitors.map((c) => String(c).slice(0, 120)) : [];
			return watchCompetitors(env, site, brand, competitors);
		}, 'Rita could not check competitors');
	}
}
