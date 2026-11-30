import { BaseController } from '../baseController';
import { RouteContext } from '../../types/route-context';
import { ApiResponse, ControllerResponse } from '../types';
import { createLogger } from '../../../logger';
import { getChoice, recommendTeam, saveChoice, startTrial, type TeamChoice } from '../../../services/troop/teamChoice';

export interface OnboardingData extends TeamChoice {
	recommended: string[];
}

export class OnboardingController extends BaseController {
	static logger = createLogger('OnboardingController');

	private static async handle(context: RouteContext, failure: string, run: (userId: string) => Promise<TeamChoice>, goals: string[] = []): Promise<ControllerResponse<ApiResponse<OnboardingData>>> {
		try {
			const choice = await run(context.user!.id);
			return OnboardingController.createSuccessResponse({ ...choice, recommended: recommendTeam(goals) });
		} catch (error) {
			this.logger.error(failure, error);
			return OnboardingController.createErrorResponse<OnboardingData>(error instanceof Error ? error.message : failure, 400);
		}
	}

	static async status(_request: Request, env: Env, _ctx: ExecutionContext, context: RouteContext): Promise<ControllerResponse<ApiResponse<OnboardingData>>> {
		return this.handle(context, 'Could not load your team', (userId) => getChoice(env, userId));
	}

	/** Turns what the user needs into the teammates who can help. */
	static async recommend(request: Request, _env: Env, _ctx: ExecutionContext, context: RouteContext): Promise<ControllerResponse<ApiResponse<{ recommended: string[] }>>> {
		try {
			const body = (await request.json()) as { goals?: string[] };
			return OnboardingController.createSuccessResponse({ recommended: recommendTeam(Array.isArray(body.goals) ? body.goals.map(String) : []) });
		} catch (error) {
			this.logger.error('Could not recommend', error);
			return OnboardingController.createErrorResponse<{ recommended: string[] }>('Could not pick your team', 400);
		}
	}

	static async save(request: Request, env: Env, _ctx: ExecutionContext, context: RouteContext): Promise<ControllerResponse<ApiResponse<OnboardingData>>> {
		const body = (await request.json().catch(() => ({}))) as { need?: string; agents?: string[] };
		return this.handle(context, 'Could not save your team', (userId) => saveChoice(env, userId, String(body.need ?? ''), Array.isArray(body.agents) ? body.agents.map(String) : []));
	}

	static async trial(request: Request, env: Env, _ctx: ExecutionContext, context: RouteContext): Promise<ControllerResponse<ApiResponse<OnboardingData>>> {
		const body = (await request.json().catch(() => ({}))) as { agent?: string };
		return this.handle(context, 'Could not start the free week', (userId) => startTrial(env, userId, String(body.agent ?? '')));
	}
}
