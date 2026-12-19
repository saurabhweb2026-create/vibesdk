import { BaseController } from '../baseController';
import { RouteContext } from '../../types/route-context';
import { ApiResponse, ControllerResponse } from '../types';
import { createLogger } from '../../../logger';
import { getOwnerWhatsApp, removeOwnerWhatsApp, saveOwnerWhatsApp, type OwnerWhatsApp } from '../../../services/troop/ownerWhatsApp';

export class OwnerWhatsAppController extends BaseController {
	static logger = createLogger('OwnerWhatsAppController');

	static async get(_request: Request, env: Env, _ctx: ExecutionContext, context: RouteContext): Promise<ControllerResponse<ApiResponse<OwnerWhatsApp>>> {
		try {
			return OwnerWhatsAppController.createSuccessResponse(await getOwnerWhatsApp(env, context.user!.id));
		} catch (error) {
			this.logger.error('Could not load the WhatsApp number', error);
			return OwnerWhatsAppController.createErrorResponse<OwnerWhatsApp>('Could not load your WhatsApp number', 500);
		}
	}

	static async save(request: Request, env: Env, _ctx: ExecutionContext, context: RouteContext): Promise<ControllerResponse<ApiResponse<OwnerWhatsApp>>> {
		const body = (await request.json().catch(() => ({}))) as { number?: string };
		try {
			return OwnerWhatsAppController.createSuccessResponse(await saveOwnerWhatsApp(env, context.user!.id, String(body.number ?? '')));
		} catch (error) {
			return OwnerWhatsAppController.createErrorResponse<OwnerWhatsApp>(error instanceof Error ? error.message : 'Could not save the number', 400);
		}
	}

	static async remove(_request: Request, env: Env, _ctx: ExecutionContext, context: RouteContext): Promise<ControllerResponse<ApiResponse<OwnerWhatsApp>>> {
		try {
			await removeOwnerWhatsApp(env, context.user!.id);
			return OwnerWhatsAppController.createSuccessResponse(await getOwnerWhatsApp(env, context.user!.id));
		} catch (error) {
			this.logger.error('Could not remove the WhatsApp number', error);
			return OwnerWhatsAppController.createErrorResponse<OwnerWhatsApp>('Could not remove the number', 500);
		}
	}
}
