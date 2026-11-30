import { BaseController } from '../baseController';
import { RouteContext } from '../../types/route-context';
import { ApiResponse, ControllerResponse } from '../types';
import { createLogger } from '../../../logger';
import { canUseTroop } from '../../../services/troop/troopStore';
import {
	AnniMessage,
	AnniStatus,
	autoConnectAnni,
	connectAnni,
	disconnectAnni,
	getAnniStatus,
	getMessages,
	replyAsTeam,
	setAutoReply,
} from '../../../services/troop/anni';

interface ConnectBody {
	phoneNumberId?: string;
	accessToken?: string;
	appId?: string;
}

export class AnniController extends BaseController {
	static logger = createLogger('AnniController');

	private static async handle<T>(env: Env, context: RouteContext, failure: string, run: (userId: string) => Promise<T>): Promise<ControllerResponse<ApiResponse<T>>> {
		try {
			const userId = context.user!.id;
			if (!(await canUseTroop(env, userId, 'anni'))) throw new Error('Anni is part of the John or Maria plan');
			return AnniController.createSuccessResponse(await run(userId));
		} catch (error) {
			this.logger.error(failure, error);
			return AnniController.createErrorResponse<T>(error instanceof Error ? error.message : failure, 400);
		}
	}

	static async status(_request: Request, env: Env, _ctx: ExecutionContext, context: RouteContext): Promise<ControllerResponse<ApiResponse<AnniStatus>>> {
		return this.handle(env, context, 'Could not load Anni', (userId) => getAnniStatus(env, userId));
	}

	static async connect(request: Request, env: Env, _ctx: ExecutionContext, context: RouteContext): Promise<ControllerResponse<ApiResponse<AnniStatus>>> {
		return this.handle(env, context, 'Could not connect WhatsApp', async (userId) => {
			const body = (await request.json()) as ConnectBody;
			await connectAnni(env, userId, {
				phoneNumberId: String(body.phoneNumberId ?? '').trim(),
				accessToken: String(body.accessToken ?? ''),
				appId: String(body.appId ?? ''),
			});
			return getAnniStatus(env, userId);
		});
	}

	/** Links WhatsApp from the number alone, using the owner's Meta sign-in. */
	static async autoConnect(request: Request, env: Env, _ctx: ExecutionContext, context: RouteContext): Promise<ControllerResponse<ApiResponse<AnniStatus>>> {
		return this.handle(env, context, 'Could not connect WhatsApp', async (userId) => {
			const body = (await request.json()) as { number?: string; appId?: string };
			await autoConnectAnni(env, userId, { number: String(body.number ?? ''), appId: String(body.appId ?? '') });
			return getAnniStatus(env, userId);
		});
	}

	static async remove(_request: Request, env: Env, _ctx: ExecutionContext, context: RouteContext): Promise<ControllerResponse<ApiResponse<{ ok: boolean }>>> {
		return this.handle(env, context, 'Could not disconnect WhatsApp', async (userId) => {
			await disconnectAnni(env, userId);
			return { ok: true };
		});
	}

	static async autoReply(request: Request, env: Env, _ctx: ExecutionContext, context: RouteContext): Promise<ControllerResponse<ApiResponse<{ ok: boolean }>>> {
		return this.handle(env, context, 'Could not change auto-reply', async (userId) => {
			const body = (await request.json()) as { on?: boolean };
			await setAutoReply(env, userId, body.on === true);
			return { ok: true };
		});
	}

	static async messages(_request: Request, env: Env, _ctx: ExecutionContext, context: RouteContext): Promise<ControllerResponse<ApiResponse<{ messages: AnniMessage[] }>>> {
		return this.handle(env, context, 'Could not load the chat', async (userId) => ({
			messages: await getMessages(env, userId, decodeURIComponent(context.pathParams?.id ?? '')),
		}));
	}

	static async reply(request: Request, env: Env, _ctx: ExecutionContext, context: RouteContext): Promise<ControllerResponse<ApiResponse<{ ok: boolean }>>> {
		return this.handle(env, context, 'Could not send the reply', async (userId) => {
			const body = (await request.json()) as { text?: string };
			await replyAsTeam(env, userId, decodeURIComponent(context.pathParams?.id ?? ''), String(body.text ?? ''));
			return { ok: true };
		});
	}
}
