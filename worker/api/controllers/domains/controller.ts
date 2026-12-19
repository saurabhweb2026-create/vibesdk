import { BaseController } from '../baseController';
import { RouteContext } from '../../types/route-context';
import { ApiResponse, ControllerResponse } from '../types';
import { createLogger } from '../../../logger';
import { assertCanLaunch, UpgradeRequiredError } from '../../../services/credits/launchGate';
import { connectDomain, getDomain, removeDomain, type DomainState } from '../../../services/domains/customDomains';
import {
	confirmDomainPayment,
	listUserDomains,
	searchDomains,
	startDomainPurchase,
	type BuyResult,
	type DomainOffer,
	type OwnedDomain,
	type RegistrantContact,
} from '../../../services/domains/registrar';
import { takeUsage } from '../../../services/troop/troopStore';

export class DomainController extends BaseController {
	static logger = createLogger('DomainController');

	private static async handle<T>(run: () => Promise<T>, failure: string): Promise<ControllerResponse<ApiResponse<T>>> {
		try {
			return DomainController.createSuccessResponse(await run());
		} catch (error) {
			this.logger.error(failure, error);
			if (error instanceof UpgradeRequiredError) return DomainController.createErrorResponse<T>(error.message, 402);
			return DomainController.createErrorResponse<T>(error instanceof Error ? error.message : failure, 400);
		}
	}

	static async get(_request: Request, env: Env, _ctx: ExecutionContext, context: RouteContext): Promise<ControllerResponse<ApiResponse<{ domain: DomainState | null }>>> {
		const appId = context.pathParams?.appId ?? '';
		return this.handle(async () => ({ domain: await getDomain(env, context.user!.id, appId) }), 'Could not check the domain');
	}

	static async connect(request: Request, env: Env, _ctx: ExecutionContext, context: RouteContext): Promise<ControllerResponse<ApiResponse<{ domain: DomainState }>>> {
		const appId = context.pathParams?.appId ?? '';
		const body = (await request.json()) as { hostname?: string };
		return this.handle(async () => {
			await assertCanLaunch(env, context.user!.id, appId);
			return { domain: await connectDomain(env, context.user!.id, appId, String(body.hostname ?? '')) };
		}, 'Could not connect the domain');
	}

	static async remove(_request: Request, env: Env, _ctx: ExecutionContext, context: RouteContext): Promise<ControllerResponse<ApiResponse<{ ok: boolean }>>> {
		const appId = context.pathParams?.appId ?? '';
		return this.handle(async () => {
			await removeDomain(env, context.user!.id, appId);
			return { ok: true };
		}, 'Could not remove the domain');
	}

	static async search(request: Request, env: Env, _ctx: ExecutionContext, context: RouteContext): Promise<ControllerResponse<ApiResponse<{ offers: DomainOffer[]; freeYear: boolean; practice: boolean }>>> {
		const q = new URL(request.url).searchParams.get('q') ?? '';
		return this.handle(async () => {
			if (!(await takeUsage(env, `domain-search:${context.user!.id}`, 60))) throw new Error('You have searched a lot today. Please try again tomorrow.');
			return searchDomains(env, context.user!.id, q);
		}, 'Could not search domains');
	}

	static async buy(request: Request, env: Env, _ctx: ExecutionContext, context: RouteContext): Promise<ControllerResponse<ApiResponse<BuyResult>>> {
		const body = (await request.json()) as { appId?: string; domain?: string; contact?: Partial<RegistrantContact> };
		return this.handle(async () => {
			const appId = String(body.appId ?? '');
			await assertCanLaunch(env, context.user!.id, appId);
			if (!(await takeUsage(env, `domain-buy:${context.user!.id}`, 10))) throw new Error('Too many domain orders today. Please try again tomorrow.');
			return startDomainPurchase(env, context.user!.id, { appId, domain: String(body.domain ?? ''), contact: body.contact ?? {} });
		}, 'Could not start the domain order');
	}

	static async confirm(request: Request, env: Env, _ctx: ExecutionContext, context: RouteContext): Promise<ControllerResponse<ApiResponse<{ domain: OwnedDomain }>>> {
		const body = (await request.json()) as { paymentId?: string; orderId?: string; signature?: string };
		return this.handle(
			async () => ({
				domain: await confirmDomainPayment(env, context.user!.id, {
					paymentId: String(body.paymentId ?? ''),
					orderId: String(body.orderId ?? ''),
					signature: String(body.signature ?? ''),
				}),
			}),
			'Could not confirm the domain payment',
		);
	}

	static async mine(_request: Request, env: Env, _ctx: ExecutionContext, context: RouteContext): Promise<ControllerResponse<ApiResponse<{ domains: OwnedDomain[] }>>> {
		return this.handle(async () => ({ domains: await listUserDomains(env, context.user!.id) }), 'Could not load your domains');
	}
}
