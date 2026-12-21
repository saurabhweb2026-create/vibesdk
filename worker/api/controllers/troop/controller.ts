import { BaseController } from '../baseController';
import { getSiteKnowledge, learnSite, type SiteKnowledge } from '../../../services/troop/siteKnowledge';
import { RouteContext } from '../../types/route-context';
import { ApiResponse, ControllerResponse } from '../types';
import { createLogger } from '../../../logger';
import { canAffordAdPack, chargeAdPack, type AgentId } from '../../../services/credits/purchasedCredits';
import { AdPack, generateAdPack } from '../../../services/troop/louie';
import { CouncilResult, holdCouncil } from '../../../services/troop/council';
import { defaultGreeting } from '../../../services/troop/jack';
import { buildImagePrompt, generateCreativeImage } from '../../../services/troop/louieImage';
import { addXp } from '../../../services/troop/team';
import { getAchievements, getToday, type Achievement, type TodayData } from '../../../services/troop/today';
import { getBrand, learnBrand, pickSitePicture, safeUrl } from '../../../services/troop/plan';
import {
	InboxConversation,
	InboxLead,
	OwnerLead,
	SavedAdPack,
	SiteInfo,
	addBusiness,
	canUseTroop,
	getBot,
	getOwnedSite,
	listAdPacks,
	listOwnerLeads,
	listSites,
	loadInbox,
	saveAdPack,
	saveBot,
	takeUsage,
} from '../../../services/troop/troopStore';

interface SitesData {
	access: Record<AgentId, boolean>;
	required: boolean;
	sites: SiteInfo[];
}

interface JackSetupData {
	appId: string;
	businessName: string;
	knowledge: string;
	tone: string;
	greeting: string;
	enabled: boolean;
	embedSnippet: string;
	conversations: InboxConversation[];
	leads: InboxLead[];
	/** What Maria learned by reading the website; null until she has read it. */
	learned: LearnedView | null;
}

interface LearnedView {
	stats: SiteKnowledge['stats'];
	learnedAt: number;
	greeting: string;
	teaser: string;
	suggestions: string[];
	/** The start of what she knows, so the owner can check it. */
	preview: string;
}

const learnedView = (k: SiteKnowledge | null): LearnedView | null =>
	k ? { stats: k.stats, learnedAt: k.learnedAt, greeting: k.greeting, teaser: k.teaser, suggestions: k.suggestions, preview: k.knowledge.slice(0, 2500) } : null;


const LOUIE_DAILY_LIMIT = 20;
const NOT_ALLOWED_LOUIE = 'Subscribe to John, or to Pro, to use this';
const NOT_ALLOWED_JACK = 'Subscribe to Maria, or to Pro, to use this';
const TONES = ['friendly', 'formal', 'short'];

function appIdFrom(request: Request): string {
	return new URL(request.url).searchParams.get('appId') ?? '';
}

export class TroopController extends BaseController {
	static logger = createLogger('TroopController');

	static async today(_request: Request, env: Env, _ctx: ExecutionContext, context: RouteContext): Promise<ControllerResponse<ApiResponse<TodayData>>> {
		try {
			return TroopController.createSuccessResponse(await getToday(env, context.user!.id));
		} catch (error) {
			this.logger.error('Error building the Today card:', error);
			return TroopController.createErrorResponse<TodayData>('Could not load your day', 500);
		}
	}

	static async leads(_request: Request, env: Env, _ctx: ExecutionContext, context: RouteContext): Promise<ControllerResponse<ApiResponse<{ leads: OwnerLead[] }>>> {
		try {
			return TroopController.createSuccessResponse({ leads: await listOwnerLeads(env, context.user!.id) });
		} catch (error) {
			this.logger.error('Error loading leads:', error);
			return TroopController.createErrorResponse<{ leads: OwnerLead[] }>('Could not load your leads', 500);
		}
	}

	static async achievements(_request: Request, env: Env, _ctx: ExecutionContext, context: RouteContext): Promise<ControllerResponse<ApiResponse<Achievement[]>>> {
		try {
			return TroopController.createSuccessResponse(await getAchievements(env, context.user!.id));
		} catch (error) {
			this.logger.error('Error loading achievements:', error);
			return TroopController.createErrorResponse<Achievement[]>('Could not load achievements', 500);
		}
	}

	static async listSites(request: Request, env: Env, _ctx: ExecutionContext, context: RouteContext): Promise<ControllerResponse<ApiResponse<SitesData>>> {
		try {
			const user = context.user!;
			const includeBusinesses = new URL(request.url).searchParams.get('businesses') === '1';
			const [louie, jack, anni, sites] = await Promise.all([
				canUseTroop(env, user.id, 'louie'),
				canUseTroop(env, user.id, 'jack'),
				canUseTroop(env, user.id, 'anni'),
				listSites(env, user.id, includeBusinesses),
			]);
			const required = (env as unknown as Record<string, string | undefined>).TROOP_REQUIRE_PLAN === 'true';
			return TroopController.createSuccessResponse({ access: { caesar: true, louie, jack, anni }, required, sites });
		} catch (error) {
			this.logger.error('Error listing websites:', error);
			return TroopController.createErrorResponse<SitesData>('Failed to load your websites', 500);
		}
	}

	static async addBusiness(request: Request, env: Env, _ctx: ExecutionContext, context: RouteContext): Promise<ControllerResponse<ApiResponse<SiteInfo>>> {
		try {
			const user = context.user!;
			if (!(await canUseTroop(env, user.id, 'louie'))) return TroopController.createErrorResponse<SiteInfo>(NOT_ALLOWED_LOUIE, 403);
			const body = (await request.json()) as { name?: string; url?: string; about?: string };
			let url: URL;
			try {
				url = safeUrl(String(body.url ?? '').trim());
			} catch (error) {
				return TroopController.createErrorResponse<SiteInfo>(error instanceof Error ? error.message : 'Paste a public website link', 400);
			}
			const name = String(body.name ?? '').trim().slice(0, 80) || url.hostname.replace(/^www\./, '');
			const business = await addBusiness(env, user.id, name, url.toString());
			// John reads the website straight away; if the page cannot be read the business is still saved and he can retry from the calendar.
			const learned = await learnBrand(env, user.id, business, url.toString(), String(body.about ?? '').trim().slice(0, 1500)).catch((error: unknown) => {
				this.logger.warn('Could not learn business website', error);
				return null;
			});
			return TroopController.createSuccessResponse({ ...business, description: learned?.about ?? null });
		} catch (error) {
			this.logger.error('Adding business failed', error);
			return TroopController.createErrorResponse<SiteInfo>('Could not save your business. Please try again.', 500);
		}
	}

	static async askCouncil(request: Request, env: Env, _ctx: ExecutionContext, context: RouteContext): Promise<ControllerResponse<ApiResponse<CouncilResult>>> {
		try {
			const user = context.user!;
			if (!(await canUseTroop(env, user.id, 'louie'))) return TroopController.createErrorResponse<CouncilResult>(NOT_ALLOWED_LOUIE, 403);
			const body = (await request.json()) as { appId?: string; question?: string };
			const question = String(body.question ?? '').trim().slice(0, 400);
			if (question.length < 8) return TroopController.createErrorResponse<CouncilResult>('Tell the council what you want to decide', 400);
			const site = await getOwnedSite(env, user.id, String(body.appId ?? ''));
			if (!site) return TroopController.createErrorResponse<CouncilResult>('Website not found', 404);
			if (!(await takeUsage(env, `louie-user:${user.id}`, LOUIE_DAILY_LIMIT))) {
				return TroopController.createErrorResponse<CouncilResult>('John has reached today\'s limit. Please try again tomorrow.', 429);
			}
			return TroopController.createSuccessResponse(await holdCouncil(env, site, question));
		} catch (error) {
			this.logger.error('Council failed', error);
			const message = error instanceof Error ? error.message : 'The council could not meet';
			return TroopController.createErrorResponse<CouncilResult>(message, 500);
		}
	}

	static async generateAds(request: Request, env: Env, _ctx: ExecutionContext, context: RouteContext): Promise<ControllerResponse<ApiResponse<SavedAdPack>>> {
		try {
			const user = context.user!;
			if (!(await canUseTroop(env, user.id, 'louie'))) return TroopController.createErrorResponse<SavedAdPack>(NOT_ALLOWED_LOUIE, 403);

			const body = (await request.json()) as { appId?: string; goal?: string; budgetInr?: number; audience?: string; location?: string; tone?: string; offer?: string; formats?: string[] };
			const site = await getOwnedSite(env, user.id, String(body.appId ?? ''));
			if (!site) return TroopController.createErrorResponse<SavedAdPack>('Website not found', 404);

			const goal = String(body.goal ?? '').trim().slice(0, 200) || 'Get more customers';
			const budgetInr = Math.max(500, Math.min(10_000_000, Math.round(Number(body.budgetInr) || 10_000)));

			if (!(await takeUsage(env, `louie-user:${user.id}`, LOUIE_DAILY_LIMIT))) {
				return TroopController.createErrorResponse<SavedAdPack>('John has reached today\'s limit. Please try again tomorrow.', 429);
			}

			if (!(await canAffordAdPack(env, user.id))) {
				return TroopController.createErrorResponse<SavedAdPack>('John needs 15 credits to write an ad pack. Top up to continue.', 402);
			}

			const pack: AdPack = await generateAdPack(env, site, await getBrand(env, user.id, site.id), {
				goal,
				budgetInr,
				audience: String(body.audience ?? '').trim().slice(0, 200),
				location: String(body.location ?? '').trim().slice(0, 100),
				tone: String(body.tone ?? '').trim().slice(0, 60),
				offer: String(body.offer ?? '').trim().slice(0, 200),
				formats: Array.isArray(body.formats) ? body.formats.map((f) => String(f).slice(0, 40)).slice(0, 6) : [],
			});
			const saved = await saveAdPack(env, { userId: user.id, appId: site.id, goal, budgetInr, content: pack });
			await chargeAdPack(env, user.id);
			try {
				await addXp(env, user.id, 'louie', 25);
			} catch (xpError) {
				// Team progress is a bonus; it must never block the ads the user asked for.
				this.logger.error('Could not add John XP:', xpError);
			}
			return TroopController.createSuccessResponse(saved);
		} catch (error) {
			this.logger.error('Error generating ads:', error);
			const message = error instanceof Error && error.message.startsWith('John') ? error.message : 'John could not write the ads. Please try again.';
			return TroopController.createErrorResponse<SavedAdPack>(message, 500);
		}
	}

	static async generateImage(request: Request, env: Env, _ctx: ExecutionContext, context: RouteContext): Promise<ControllerResponse<ApiResponse<{ image: string; logo?: string }>>> {
		try {
			const user = context.user!;
			if (!(await canUseTroop(env, user.id, 'louie'))) return TroopController.createErrorResponse<{ image: string }>(NOT_ALLOWED_LOUIE, 403);
			const body = (await request.json()) as { appId?: string; prompt?: string; style?: string; pick?: number };
			const site = await getOwnedSite(env, user.id, String(body.appId ?? ''));
			if (!site) return TroopController.createErrorResponse<{ image: string }>('Website not found', 404);
			// A business with its own website gets posts built from that website's pictures, not invented ones.
			const own = await pickSitePicture(env, user.id, site, typeof body.pick === 'number' ? body.pick : undefined);
			if (own.image) return TroopController.createSuccessResponse({ image: own.image, ...(own.logo ? { logo: own.logo } : {}) });
			const idea = String(body.prompt ?? '').trim();
			if (idea.length < 5) return TroopController.createErrorResponse<{ image: string }>('Tell John what the picture should show', 400);
			if (!(await takeUsage(env, `louie-img:${user.id}`, 60))) {
				return TroopController.createErrorResponse<{ image: string }>('John has drawn enough pictures for today. Please try again tomorrow.', 429);
			}
			const image = await generateCreativeImage(env, buildImagePrompt(idea, site.title, String(body.style ?? 'photo')));
			return TroopController.createSuccessResponse({ image });
		} catch (error) {
			this.logger.error('Error drawing creative:', error);
			return TroopController.createErrorResponse<{ image: string }>('John could not draw that picture. Please try again.', 500);
		}
	}

	static async listAds(request: Request, env: Env, _ctx: ExecutionContext, context: RouteContext): Promise<ControllerResponse<ApiResponse<{ packs: SavedAdPack[] }>>> {
		try {
			const user = context.user!;
			const packs = await listAdPacks(env, user.id, appIdFrom(request));
			return TroopController.createSuccessResponse({ packs });
		} catch (error) {
			this.logger.error('Error listing ad packs:', error);
			return TroopController.createErrorResponse<{ packs: SavedAdPack[] }>('Failed to load ads', 500);
		}
	}

	static async getJack(request: Request, env: Env, _ctx: ExecutionContext, context: RouteContext): Promise<ControllerResponse<ApiResponse<JackSetupData>>> {
		try {
			const user = context.user!;
			const site = await getOwnedSite(env, user.id, appIdFrom(request));
			if (!site) return TroopController.createErrorResponse<JackSetupData>('Website not found', 404);

			const [bot, inbox, learned] = await Promise.all([getBot(env, site.id), loadInbox(env, site.id), getSiteKnowledge(env, site.id)]);
			const businessName = bot?.businessName || site.title;
			const origin = new URL(request.url).origin;
			return TroopController.createSuccessResponse({
				appId: site.id,
				businessName,
				knowledge: bot?.knowledge ?? '',
				tone: bot?.tone ?? 'friendly',
				greeting: bot?.greeting && bot.greeting !== defaultGreeting(businessName) ? bot.greeting : '',
				enabled: bot?.enabled ?? false,
				embedSnippet: `<script src="${origin}/api/jack/widget.js?bot=${site.id}" async></script>`,
				conversations: inbox.conversations,
				leads: inbox.leads,
				learned: learnedView(learned),
			});
		} catch (error) {
			this.logger.error('Error loading Maria:', error);
			return TroopController.createErrorResponse<JackSetupData>('Failed to load Maria', 500);
		}
	}

	/** Maria reads the website again now and says what she learned. */
	static async learnJack(request: Request, env: Env, _ctx: ExecutionContext, context: RouteContext): Promise<ControllerResponse<ApiResponse<{ learned: LearnedView | null }>>> {
		try {
			const user = context.user!;
			const body = (await request.json()) as { appId?: string };
			const site = await getOwnedSite(env, user.id, String(body.appId ?? ''));
			if (!site) return TroopController.createErrorResponse<{ learned: LearnedView | null }>('Website not found', 404);
			if (!(await takeUsage(env, `maria-learn:${user.id}`, 20))) return TroopController.createErrorResponse<{ learned: LearnedView | null }>('Maria has read your website enough times today. She checks it for changes on her own.', 429);
			const bot = await getBot(env, site.id);
			const learned = await learnSite(env, site, bot?.businessName || site.title, true);
			if (!learned) return TroopController.createErrorResponse<{ learned: LearnedView | null }>('Maria could not find words on the website yet. Ask Jack to add your products and details, then try again.', 400);
			return TroopController.createSuccessResponse({ learned: learnedView(learned) });
		} catch (error) {
			this.logger.error('Error teaching Maria the site:', error);
			return TroopController.createErrorResponse<{ learned: LearnedView | null }>('Maria could not read the website right now. Please try again.', 500);
		}
	}

	static async saveJack(request: Request, env: Env, _ctx: ExecutionContext, context: RouteContext): Promise<ControllerResponse<ApiResponse<{ saved: boolean }>>> {
		try {
			const user = context.user!;
			if (!(await canUseTroop(env, user.id, 'jack'))) return TroopController.createErrorResponse<{ saved: boolean }>(NOT_ALLOWED_JACK, 403);

			const body = (await request.json()) as { appId?: string; businessName?: string; knowledge?: string; tone?: string; greeting?: string; enabled?: boolean };
			const site = await getOwnedSite(env, user.id, String(body.appId ?? ''));
			if (!site) return TroopController.createErrorResponse<{ saved: boolean }>('Website not found', 404);

			const tone = TONES.includes(String(body.tone)) ? String(body.tone) : 'friendly';
			await saveBot(env, {
				appId: site.id,
				userId: user.id,
				businessName: String(body.businessName ?? '').trim().slice(0, 80),
				knowledge: String(body.knowledge ?? '').trim().slice(0, 6000),
				tone,
				greeting: String(body.greeting ?? '').trim().slice(0, 200),
				enabled: body.enabled === true,
			});
			return TroopController.createSuccessResponse({ saved: true });
		} catch (error) {
			this.logger.error('Error saving Maria:', error);
			return TroopController.createErrorResponse<{ saved: boolean }>('Failed to save Maria', 500);
		}
	}
}
