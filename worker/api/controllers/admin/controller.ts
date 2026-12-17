import { BaseController } from '../baseController';
import { RouteContext } from '../../types/route-context';
import { ApiResponse, ControllerResponse } from '../types';
import { getAgentStub } from '../../../agents';
import { createLogger } from '../../../logger';
import { AdminOverview, AdminUserDetail, AdminUserRow, getOverview, buildAdminPreviewUrl, getUserDetail, isAdmin, listUsers, recentLogins, RecentLogin } from '../../../services/admin/adminStats';

const NOT_FOUND = 'Not found';

export class AdminController extends BaseController {
	static logger = createLogger('AdminController');

	// A non-admin gets the same answer as an unknown page, so the dashboard's existence is not revealed.
	private static async guard<T>(env: Env, context: RouteContext, run: () => Promise<T>, failure: string): Promise<ControllerResponse<ApiResponse<T>>> {
		try {
			if (!(await isAdmin(env, context.user!.id))) return AdminController.createErrorResponse<T>(NOT_FOUND, 404);
			return AdminController.createSuccessResponse(await run());
		} catch (error) {
			this.logger.error(failure, error);
			return AdminController.createErrorResponse<T>(failure, 500);
		}
	}

	static async overview(_request: Request, env: Env, _ctx: ExecutionContext, context: RouteContext): Promise<ControllerResponse<ApiResponse<{ overview: AdminOverview; logins: RecentLogin[] }>>> {
		return this.guard(env, context, async () => ({ overview: await getOverview(env), logins: await recentLogins(env) }), 'Could not load the overview');
	}

	static async users(request: Request, env: Env, _ctx: ExecutionContext, context: RouteContext): Promise<ControllerResponse<ApiResponse<{ users: AdminUserRow[]; total: number }>>> {
		const url = new URL(request.url);
		const query = (url.searchParams.get('q') ?? '').slice(0, 80);
		const offset = Math.max(0, Math.min(100_000, Number(url.searchParams.get('offset')) || 0));
		return this.guard(env, context, () => listUsers(env, query, offset), 'Could not load users');
	}

	static async user(_request: Request, env: Env, _ctx: ExecutionContext, context: RouteContext): Promise<ControllerResponse<ApiResponse<{ detail: AdminUserDetail }>>> {
		const id = context.pathParams?.id ?? '';
		return this.guard(
			env,
			context,
			async () => {
				const detail = await getUserDetail(env, id);
				if (!detail) throw new Error(NOT_FOUND);
				return { detail };
			},
			'Could not load the user',
		);
	}

	static async preview(request: Request, env: Env, _ctx: ExecutionContext, context: RouteContext): Promise<ControllerResponse<ApiResponse<{ url: string }>>> {
		const appId = context.pathParams?.id ?? '';
		return this.guard(
			env,
			context,
			async () => {
				const url = await buildAdminPreviewUrl(env, new URL(request.url).origin, appId);
				if (!url) throw new Error(NOT_FOUND);
				return { url };
			},
			'Could not open the website',
		);
	}

	/** Builds the preview for a website that never got one, from the files already in its workspace. */
	static async rebuildPreview(_request: Request, env: Env, _ctx: ExecutionContext, context: RouteContext): Promise<ControllerResponse<ApiResponse<{ built: boolean }>>> {
		const appId = context.pathParams?.id ?? '';
		return this.guard(
			env,
			context,
			async () => {
				const exists = await env.DB.prepare('SELECT 1 AS ok FROM apps WHERE id = ?1').bind(appId).first();
				if (!exists) throw new Error(NOT_FOUND);
				const stub = await getAgentStub(env, appId);
				return { built: !!(await stub.deployToSandbox()) };
			},
			'Could not build the preview',
		);
	}
}
