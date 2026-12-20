import { BaseController } from '../baseController';
import { RouteContext } from '../../types/route-context';
import { ApiResponse, ControllerResponse } from '../types';
import { createLogger } from '../../../logger';
import { getOwnedSite, takeUsage } from '../../../services/troop/troopStore';
import { getBrand } from '../../../services/troop/plan';
import { DESIGN_KINDS, LOGO_STYLES, makeBrandKit, makeLogoIdeas, writeDesign, type BrandKit, type DesignCopy, type DesignKind, type LogoStyle } from '../../../services/troop/design';

const KITS_PER_DAY = 10;
const LOGO_ROUNDS_PER_DAY = 4;
const DESIGNS_PER_DAY = 60;

export class DesignController extends BaseController {
	static logger = createLogger('DesignController');

	private static async handle<T>(context: RouteContext, run: (userId: string) => Promise<T>, failure: string): Promise<ControllerResponse<ApiResponse<T>>> {
		try {
			return DesignController.createSuccessResponse(await run(context.user!.id));
		} catch (error) {
			this.logger.error(failure, error);
			return DesignController.createErrorResponse<T>(error instanceof Error ? error.message : failure, 400);
		}
	}

	private static async site(env: Env, userId: string, appId: string) {
		const site = await getOwnedSite(env, userId, appId);
		if (!site) throw new Error('Business not found');
		return { site, brand: await getBrand(env, userId, site.id) };
	}

	static async kit(_request: Request, env: Env, _ctx: ExecutionContext, context: RouteContext): Promise<ControllerResponse<ApiResponse<BrandKit>>> {
		return this.handle(context, async (userId) => {
			const { site, brand } = await this.site(env, userId, context.pathParams?.appId ?? '');
			if (!(await takeUsage(env, `kit:${userId}`, KITS_PER_DAY))) throw new Error('Zoya has made enough brand kits for today.');
			return makeBrandKit(env, site, brand);
		}, 'Zoya could not make the brand kit');
	}

	static async logos(request: Request, env: Env, _ctx: ExecutionContext, context: RouteContext): Promise<ControllerResponse<ApiResponse<{ images: string[] }>>> {
		return this.handle(context, async (userId) => {
			const { site, brand } = await this.site(env, userId, context.pathParams?.appId ?? '');
			const body = (await request.json().catch(() => ({}))) as { style?: string; wish?: string };
			const style: LogoStyle = (LOGO_STYLES as readonly string[]).includes(String(body.style)) ? (body.style as LogoStyle) : 'modern';
			if (!(await takeUsage(env, `logos:${userId}`, LOGO_ROUNDS_PER_DAY))) throw new Error(`Zoya can draw logo ideas ${LOGO_ROUNDS_PER_DAY} times a day. Please try again tomorrow.`);
			return { images: await makeLogoIdeas(env, site, brand, style, String(body.wish ?? '').trim()) };
		}, 'Zoya could not draw logos');
	}

	static async write(request: Request, env: Env, _ctx: ExecutionContext, context: RouteContext): Promise<ControllerResponse<ApiResponse<DesignCopy>>> {
		return this.handle(context, async (userId) => {
			const { site, brand } = await this.site(env, userId, context.pathParams?.appId ?? '');
			const body = (await request.json().catch(() => ({}))) as { kind?: string; wish?: string };
			const kind: DesignKind = (DESIGN_KINDS as readonly string[]).includes(String(body.kind)) ? (body.kind as DesignKind) : 'flyer';
			if (!(await takeUsage(env, `design:${userId}`, DESIGNS_PER_DAY))) throw new Error('Zoya has made enough designs for today.');
			return writeDesign(env, site, brand, kind, String(body.wish ?? '').trim());
		}, 'Zoya could not write the design');
	}
}
