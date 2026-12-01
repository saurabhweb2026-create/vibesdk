import { BaseController } from '../baseController';
import type { ControllerResponse, ApiResponse } from '../types';
import type { RouteContext } from '../../types/route-context';
import { readSiteImage } from '../../../services/siteImages';

export class SiteImagesController extends BaseController {
	/** Public: pictures drawn for customer websites, referenced by published sites. */
	static async serve(_request: Request, env: Env, _ctx: ExecutionContext, context: RouteContext): Promise<ControllerResponse<ApiResponse<never>>> {
		const object = await readSiteImage(env, context.pathParams?.file ?? '');
		if (!object) return SiteImagesController.createErrorResponse('Image not found', 404);
		return new Response(object.body, {
			headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff' },
		}) as unknown as ControllerResponse<ApiResponse<never>>;
	}
}
