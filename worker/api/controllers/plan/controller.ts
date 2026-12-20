import { BaseController } from '../baseController';
import { RouteContext } from '../../types/route-context';
import { ApiResponse, ControllerResponse } from '../types';
import { createLogger } from '../../../logger';
import { addBusiness, canUseTroop, getOwnedSite, takeUsage } from '../../../services/troop/troopStore';
import type { MetaTarget } from '../../../services/meta/metaService';
import { aiEditPhoto, MAX_EDIT_IMAGE_BYTES, planEditRequest, suggestEdits, type EditPlan, type EditRequestPlan, type MediaKind } from '../../../services/troop/editSkill';
import { approvePlanItem, editPlanItem, getBrand, learnBrand, listPlan, planMonth, remakePlanItem, saveBrandEdits, siteLink, writeCaption, type Brand, type PlanItem, type WrittenCaption } from '../../../services/troop/plan';

export interface PlanData {
	brand: Brand | null;
	items: PlanItem[];
	/** Address of the selected website, offered as the link John learns from. */
	siteLink: string;
}

const TARGETS: MetaTarget[] = ['facebook', 'instagram', 'both'];
const PLANS_PER_DAY = 6;
const REMAKES_PER_DAY = 60;
const PHOTO_EDITS_PER_DAY = 25;

export class PlanController extends BaseController {
	static logger = createLogger('PlanController');

	private static async handle<T>(context: RouteContext, run: (userId: string) => Promise<T>, failure: string): Promise<ControllerResponse<ApiResponse<T>>> {
		try {
			const userId = context.user!.id;
			return PlanController.createSuccessResponse(await run(userId));
		} catch (error) {
			this.logger.error(failure, error);
			return PlanController.createErrorResponse<T>(error instanceof Error ? error.message : failure, 400);
		}
	}

	private static async owned(env: Env, userId: string, appId: string) {
		if (!(await canUseTroop(env, userId, 'louie'))) throw new Error('John is part of the John or Pro plan');
		const site = await getOwnedSite(env, userId, appId);
		if (!site) throw new Error('Website not found');
		return site;
	}

	static async get(_request: Request, env: Env, _ctx: ExecutionContext, context: RouteContext): Promise<ControllerResponse<ApiResponse<PlanData>>> {
		return this.handle(context, async (userId) => {
			const site = await this.owned(env, userId, context.pathParams?.appId ?? '');
			return { brand: await getBrand(env, userId, site.id), items: await listPlan(env, userId, site.id), siteLink: await siteLink(env, userId, site.id) };
		}, 'Could not load the content calendar');
	}

	static async learn(request: Request, env: Env, _ctx: ExecutionContext, context: RouteContext): Promise<ControllerResponse<ApiResponse<{ brand: Brand }>>> {
		return this.handle(context, async (userId) => {
			const site = await this.owned(env, userId, context.pathParams?.appId ?? '');
			const body = (await request.json().catch(() => ({}))) as { link?: string };
			return { brand: await learnBrand(env, userId, site, String(body.link ?? '')) };
		}, 'John could not learn your business');
	}

	/** The owner corrects the shared business profile. Any teammate's owner may do this, so it needs no John plan. */
	static async saveBrand(request: Request, env: Env, _ctx: ExecutionContext, context: RouteContext): Promise<ControllerResponse<ApiResponse<{ brand: Brand }>>> {
		return this.handle(context, async (userId) => {
			const site = await getOwnedSite(env, userId, context.pathParams?.appId ?? '');
			if (!site) throw new Error('Website not found');
			const body = (await request.json().catch(() => ({}))) as { about?: unknown; tone?: unknown; audience?: unknown; products?: unknown; upiId?: unknown };
			const products = Array.isArray(body.products)
				? body.products
						.filter((p): p is Record<string, unknown> => !!p && typeof p === 'object')
						.map((p) => ({ name: String(p.name ?? ''), price: String(p.price ?? '') }))
				: [];
			return {
				brand: await saveBrandEdits(env, userId, site, {
					about: String(body.about ?? ''),
					tone: String(body.tone ?? ''),
					audience: String(body.audience ?? ''),
					products,
					upiId: typeof body.upiId === 'string' ? body.upiId : undefined,
				}),
			};
		}, 'Could not save the business profile');
	}

	/** Keeps a Bro Scan result as a business of the signed-in user, so every teammate starts from it. */
	static async saveScan(request: Request, env: Env, _ctx: ExecutionContext, context: RouteContext): Promise<ControllerResponse<ApiResponse<{ siteId: string; brand: Brand }>>> {
		return this.handle(context, async (userId) => {
			if (!(await takeUsage(env, `scan-save:${userId}`, 10))) throw new Error('You have saved enough scans for today.');
			const body = (await request.json().catch(() => ({}))) as { name?: unknown; url?: unknown; about?: unknown; tone?: unknown; audience?: unknown; products?: unknown; colors?: unknown };
			const url = String(body.url ?? '').trim();
			const name = String(body.name ?? '').trim().slice(0, 80) || new URL(url).hostname;
			const business = await addBusiness(env, userId, name, url);
			const products = Array.isArray(body.products)
				? body.products
						.filter((p): p is Record<string, unknown> => !!p && typeof p === 'object')
						.map((p) => ({ name: String(p.name ?? ''), price: String(p.price ?? '') }))
				: [];
			const colors = Array.isArray(body.colors) ? body.colors.map((c) => String(c)) : [];
			const brand = await saveBrandEdits(env, userId, business, {
				about: String(body.about ?? ''),
				tone: String(body.tone ?? ''),
				audience: String(body.audience ?? ''),
				products,
				url,
				colors,
			});
			return { siteId: business.id, brand };
		}, 'Could not save the scan');
	}

	static async generate(request: Request, env: Env, _ctx: ExecutionContext, context: RouteContext): Promise<ControllerResponse<ApiResponse<PlanData>>> {
		return this.handle(context, async (userId) => {
			const site = await this.owned(env, userId, context.pathParams?.appId ?? '');
			const brand = await getBrand(env, userId, site.id);
			if (!brand) throw new Error('Let John learn your business first');
			if (!(await takeUsage(env, `plan:${userId}`, PLANS_PER_DAY))) throw new Error('John has planned enough for today. Please try again tomorrow.');
			const body = (await request.json().catch(() => ({}))) as { focus?: string };
			return { brand, items: await planMonth(env, userId, site, brand, String(body.focus ?? '').trim().slice(0, 200)), siteLink: await siteLink(env, userId, site.id) };
		}, 'John could not plan the month');
	}

	static async caption(request: Request, env: Env, _ctx: ExecutionContext, context: RouteContext): Promise<ControllerResponse<ApiResponse<WrittenCaption>>> {
		return this.handle(context, async (userId) => {
			const site = await this.owned(env, userId, context.pathParams?.appId ?? '');
			if (!(await takeUsage(env, `caption:${userId}`, 60))) throw new Error('John has written enough captions for today.');
			const body = (await request.json().catch(() => ({}))) as { note?: string };
			return writeCaption(env, site, await getBrand(env, userId, site.id), String(body.note ?? ''));
		}, 'John could not write the caption');
	}

	static async editOptions(request: Request, env: Env, _ctx: ExecutionContext, context: RouteContext): Promise<ControllerResponse<ApiResponse<EditPlan>>> {
		return this.handle(context, async (userId) => {
			const site = await this.owned(env, userId, context.pathParams?.appId ?? '');
			if (!(await takeUsage(env, `edit-options:${userId}`, 60))) throw new Error('John has looked at enough uploads for today.');
			const body = (await request.json().catch(() => ({}))) as { kind?: string; note?: string; width?: number; height?: number; seconds?: number };
			const kind: MediaKind = body.kind === 'video' ? 'video' : 'image';
			const dim = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.round(v)) : 0);
			return suggestEdits(env, site, await getBrand(env, userId, site.id), { kind, note: String(body.note ?? ''), width: dim(body.width), height: dim(body.height), seconds: dim(body.seconds) });
		}, 'John could not look at that upload');
	}

	/** The owner says what to change; John maps it to quick edits and, for photos, makes an AI edit. */
	static async editRequest(request: Request, env: Env, _ctx: ExecutionContext, context: RouteContext): Promise<ControllerResponse<ApiResponse<EditRequestPlan & { image: string | null }>>> {
		return this.handle(context, async (userId) => {
			await this.owned(env, userId, context.pathParams?.appId ?? '');
			const body = (await request.json().catch(() => ({}))) as { kind?: string; instruction?: string; seconds?: number; image?: string; width?: number; height?: number };
			const instruction = String(body.instruction ?? '').trim();
			if (instruction.length < 2) throw new Error('Tell John what to change');
			if (!(await takeUsage(env, `edit-request:${userId}`, 80))) throw new Error('John has made enough changes for today. Please try again tomorrow.');
			const kind: MediaKind = body.kind === 'video' ? 'video' : 'image';
			const plan = await planEditRequest(env, kind, instruction, Number(body.seconds) || 0);
			if (kind !== 'image' || !plan.aiEdit) return { ...plan, image: null };

			const match = /^data:(image\/(?:jpeg|png|webp));base64,(.+)$/.exec(String(body.image ?? ''));
			if (!match) throw new Error('Send the photo again so John can change it');
			const photo = Uint8Array.from(atob(match[2]), (c) => c.charCodeAt(0));
			if (photo.byteLength > MAX_EDIT_IMAGE_BYTES) throw new Error('That photo is too large for John to change. Please use a smaller one.');
			if (!(await takeUsage(env, `photo-edit:${userId}`, PHOTO_EDITS_PER_DAY))) throw new Error(`John can change up to ${PHOTO_EDITS_PER_DAY} photos a day. Quick edits like crop, filters and text still work.`);
			const size = { width: Number(body.width) || 0, height: Number(body.height) || 0 };
			return { ...plan, image: await aiEditPhoto(env, photo, match[1], plan.aiEdit, size) };
		}, 'John could not make that change');
	}

	static async edit(request: Request, env: Env, _ctx: ExecutionContext, context: RouteContext): Promise<ControllerResponse<ApiResponse<{ ok: boolean }>>> {
		return this.handle(context, async (userId) => {
			const body = (await request.json()) as { caption?: string; day?: string; skip?: boolean };
			await editPlanItem(env, userId, context.pathParams?.id ?? '', {
				caption: typeof body.caption === 'string' ? body.caption : undefined,
				day: typeof body.day === 'string' ? body.day : undefined,
				skip: typeof body.skip === 'boolean' ? body.skip : undefined,
			});
			return { ok: true };
		}, 'Could not save the change');
	}

	static async remake(request: Request, env: Env, _ctx: ExecutionContext, context: RouteContext): Promise<ControllerResponse<ApiResponse<{ item: PlanItem }>>> {
		return this.handle(context, async (userId) => {
			const appId = String(context.pathParams?.appId ?? '');
			const site = await this.owned(env, userId, appId);
			const brand = await getBrand(env, userId, site.id);
			if (!brand) throw new Error('Let John learn your business first');
			if (!(await takeUsage(env, `remake:${userId}`, REMAKES_PER_DAY))) throw new Error('John has remade enough posts for today. Please try again tomorrow.');
			const body = (await request.json().catch(() => ({}))) as { instruction?: string };
			return { item: await remakePlanItem(env, userId, site, brand, context.pathParams?.id ?? '', String(body.instruction ?? '')) };
		}, 'John could not remake the post');
	}

	static async approve(request: Request, env: Env, _ctx: ExecutionContext, context: RouteContext): Promise<ControllerResponse<ApiResponse<{ item: PlanItem }>>> {
		return this.handle(context, async (userId) => {
			if (!(await canUseTroop(env, userId, 'louie'))) throw new Error('John is part of the John or Pro plan');
			const body = (await request.json()) as { message?: string; image?: string; video?: string; target?: string };
			const target = TARGETS.find((t) => t === body.target);
			if (!target) throw new Error('Choose where to post');
			const item = await approvePlanItem(env, userId, context.pathParams?.id ?? '', {
				message: String(body.message ?? ''),
				image: typeof body.image === 'string' ? body.image : undefined,
				video: typeof body.video === 'string' ? body.video : undefined,
				target,
			});
			return { item };
		}, 'Could not schedule the post');
	}
}
