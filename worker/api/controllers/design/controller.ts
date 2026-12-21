import { BaseController } from '../baseController';
import { RouteContext } from '../../types/route-context';
import { ApiResponse, ControllerResponse } from '../types';
import { createLogger } from '../../../logger';
import { getOwnedSite, takeUsage } from '../../../services/troop/troopStore';
import { getBrand } from '../../../services/troop/plan';
import { DESIGN_KINDS, LOGO_STYLES, makeBackground, makeBrandKit, makeLogoIdeas, refineLogo, writeDesign, type BrandKit, type DesignCopy, type DesignKind, type LogoStyle } from '../../../services/troop/design';

const KITS_PER_DAY = 10;
const LOGO_ROUNDS_PER_DAY = 6;
const DESIGNS_PER_DAY = 60;
const REFINES_PER_DAY = 12;
const BACKGROUNDS_PER_DAY = 15;
const MAX_LOGO_BYTES = 3 * 1024 * 1024;
const HEX = /^#[0-9a-f]{6}$/i;

const colourList = (v: unknown): string[] => (Array.isArray(v) ? v.filter((c): c is string => typeof c === 'string' && HEX.test(c)).slice(0, 4) : []);

/** A picture sent as a data URL, checked for type and size. */
function pictureFrom(dataUrl: unknown): { bytes: Uint8Array; mime: string } {
	const match = typeof dataUrl === 'string' ? /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl) : null;
	if (!match) throw new Error('Send the logo as a PNG, JPG or WebP picture.');
	const binary = atob(match[2]);
	if (binary.length > MAX_LOGO_BYTES) throw new Error('The logo picture is too large.');
	const bytes = new Uint8Array(binary.length);
	for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
	return { bytes, mime: match[1] };
}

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

	static async kit(request: Request, env: Env, _ctx: ExecutionContext, context: RouteContext): Promise<ControllerResponse<ApiResponse<BrandKit>>> {
		return this.handle(context, async (userId) => {
			const { site, brand } = await this.site(env, userId, context.pathParams?.appId ?? '');
			const body = (await request.json().catch(() => ({}))) as { logoColours?: unknown };
			if (!(await takeUsage(env, `kit:${userId}`, KITS_PER_DAY))) throw new Error('Zoya has made enough brand kits for today.');
			return makeBrandKit(env, site, brand, colourList(body.logoColours));
		}, 'Zoya could not make the brand kit');
	}

	static async logos(request: Request, env: Env, _ctx: ExecutionContext, context: RouteContext): Promise<ControllerResponse<ApiResponse<{ images: string[] }>>> {
		return this.handle(context, async (userId) => {
			const { site, brand } = await this.site(env, userId, context.pathParams?.appId ?? '');
			const body = (await request.json().catch(() => ({}))) as { style?: string; wish?: string; mode?: string; colours?: unknown };
			const style: LogoStyle = (LOGO_STYLES as readonly string[]).includes(String(body.style)) ? (body.style as LogoStyle) : 'modern';
			if (!(await takeUsage(env, `logos:${userId}`, LOGO_ROUNDS_PER_DAY))) throw new Error(`Zoya can draw logo ideas ${LOGO_ROUNDS_PER_DAY} times a day. Please try again tomorrow.`);
			return { images: await makeLogoIdeas(env, site, brand, style, String(body.wish ?? '').trim(), body.mode === 'full' ? 'full' : 'symbol', colourList(body.colours)) };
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

	static async refine(request: Request, env: Env, _ctx: ExecutionContext, context: RouteContext): Promise<ControllerResponse<ApiResponse<{ image: string }>>> {
		return this.handle(context, async (userId) => {
			await this.site(env, userId, context.pathParams?.appId ?? '');
			const body = (await request.json().catch(() => ({}))) as { image?: unknown; instruction?: unknown };
			const instruction = String(body.instruction ?? '').trim();
			if (instruction.length < 3) throw new Error('Tell Zoya what to change.');
			const picture = pictureFrom(body.image);
			if (!(await takeUsage(env, `logo-refine:${userId}`, REFINES_PER_DAY))) throw new Error('Zoya has changed enough logos for today.');
			return { image: await refineLogo(env, picture, instruction) };
		}, 'Zoya could not change the logo');
	}

	static async background(request: Request, env: Env, _ctx: ExecutionContext, context: RouteContext): Promise<ControllerResponse<ApiResponse<{ image: string }>>> {
		return this.handle(context, async (userId) => {
			const { site, brand } = await this.site(env, userId, context.pathParams?.appId ?? '');
			const body = (await request.json().catch(() => ({}))) as { wish?: unknown; width?: unknown; height?: unknown; colours?: unknown };
			const width = Math.min(2000, Math.max(256, Number(body.width) || 1024));
			const height = Math.min(2000, Math.max(256, Number(body.height) || 1024));
			if (!(await takeUsage(env, `design-bg:${userId}`, BACKGROUNDS_PER_DAY))) throw new Error('Zoya has made enough photos for today.');
			return { image: await makeBackground(env, site, brand, String(body.wish ?? '').slice(0, 300), width, height, colourList(body.colours)) };
		}, 'Zoya could not make the photo');
	}
}
