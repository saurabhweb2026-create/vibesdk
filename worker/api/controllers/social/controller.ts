import { BaseController } from '../baseController';
import { RouteContext } from '../../types/route-context';
import { ApiResponse, ControllerResponse } from '../types';
import { createLogger } from '../../../logger';
import { canUseTroop, getOwnedSite, takeUsage } from '../../../services/troop/troopStore';
import { getBrand, siteLink } from '../../../services/troop/plan';
import { ownedVideoUrl, readOwnedVideo } from '../../../services/troop/videoLibrary';
import { ownerFileUrl, storeOwnerFile } from '../../../services/troop/ownerMedia';
import { fromB64 } from '../../../services/meta/metaGraph';
import { writePlatformCaptions, type PlatformCaptions } from '../../../services/social/captions';
import {
	AD_KINDS,
	channelVideos,
	launchNetworkAd,
	listNetworkAds,
	networkAdResults,
	setNetworkAdRunning,
	writeAdCopy,
	type AdCopy,
	type AdKind,
	type AdResults,
	type ChannelVideo,
	type NetworkAdRow,
} from '../../../services/social/adsService';
import {
	CONNECT_PLATFORMS,
	SOCIAL_PLATFORMS,
	connectUrl,
	disconnectSocial,
	getSocialStatus,
	publishSocial,
	type ConnectPlatform,
	type SocialPlatform,
	type SocialPostRow,
	type SocialStatus,
} from '../../../services/social/socialService';

const IMAGE_DATA_URL = /^data:(image\/jpeg|image\/png);base64,([A-Za-z0-9+/=]+)$/;
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const DAILY_POSTS = 40;
const DAILY_CAPTIONS = 60;
const DAILY_MEDIA = 60;
const DAILY_AD_COPY = 40;
const DAILY_AD_LAUNCHES = 10;
const LOGO_DATA_URL = /^data:image\/(png|jpeg);base64,([A-Za-z0-9+/=]+)$/;

interface PostBody {
	appId?: string;
	platforms?: string[];
	/** The caption for each platform, so each reads right where it goes. */
	texts?: Record<string, string>;
	image?: string;
	videoId?: string;
	title?: string;
}

const isPlatform = (value: string): value is SocialPlatform => SOCIAL_PLATFORMS.some((p) => p === value);
const isConnectable = (value: string): value is ConnectPlatform => CONNECT_PLATFORMS.some((p) => p === value);
const isAdKind = (value: string): value is AdKind => AD_KINDS.some((k) => k === value);
const textList = (value: unknown): string[] => (Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string').map((v) => v.trim()).filter(Boolean) : []);

interface AdLaunchBody {
	appId?: string;
	kind?: string;
	copy?: Partial<Record<keyof AdCopy, unknown>>;
	dailyBudget?: number;
	days?: number;
	youtubeVideoId?: string;
	logo?: string;
}

/** Keeps the picture at a lasting public address, which share buttons and Threads and Google need. */
async function storeImage(env: Env, dataUrl: string): Promise<string> {
	const match = IMAGE_DATA_URL.exec(dataUrl);
	if (!match) throw new Error('The picture could not be read');
	const bytes = fromB64(match[2]);
	if (bytes.byteLength > MAX_IMAGE_BYTES) throw new Error('The picture is over 8 MB');
	return ownerFileUrl(env, await storeOwnerFile(env, bytes, match[1]));
}

export class SocialController extends BaseController {
	static logger = createLogger('SocialController');

	private static async handle<T>(run: () => Promise<T>, failure: string): Promise<ControllerResponse<ApiResponse<T>>> {
		try {
			return SocialController.createSuccessResponse(await run());
		} catch (error) {
			const message = error instanceof Error ? error.message : failure;
			this.logger.error(failure, error);
			return SocialController.createErrorResponse<T>(message, 400);
		}
	}

	static async status(_request: Request, env: Env, _ctx: ExecutionContext, context: RouteContext): Promise<ControllerResponse<ApiResponse<SocialStatus>>> {
		return this.handle(() => getSocialStatus(env, context.user!.id), 'Could not load your accounts');
	}

	static async connect(_request: Request, env: Env, _ctx: ExecutionContext, context: RouteContext): Promise<ControllerResponse<ApiResponse<{ url: string }>>> {
		return this.handle(async () => {
			const platform = String(context.pathParams?.platform ?? '');
			if (!isConnectable(platform)) throw new Error('Unknown platform');
			return { url: await connectUrl(env, context.user!.id, platform) };
		}, 'Could not start the sign-in');
	}

	static async remove(_request: Request, env: Env, _ctx: ExecutionContext, context: RouteContext): Promise<ControllerResponse<ApiResponse<{ ok: boolean }>>> {
		return this.handle(async () => {
			const platform = String(context.pathParams?.platform ?? '');
			if (!isConnectable(platform)) throw new Error('Unknown platform');
			await disconnectSocial(env, context.user!.id, platform);
			return { ok: true };
		}, 'Could not disconnect');
	}

	static async captions(request: Request, env: Env, _ctx: ExecutionContext, context: RouteContext): Promise<ControllerResponse<ApiResponse<PlatformCaptions>>> {
		return this.handle(async () => {
			const user = context.user!;
			const body = (await request.json()) as { appId?: string; text?: string; video?: boolean };
			const site = await getOwnedSite(env, user.id, String(body.appId ?? ''));
			if (!site) throw new Error('Website not found');
			const text = String(body.text ?? '').trim();
			if (text.length < 2) throw new Error('Write the caption first');
			if (!(await takeUsage(env, `social-captions:${user.id}`, DAILY_CAPTIONS))) throw new Error('John has written a lot of captions today. Try again tomorrow.');
			return writePlatformCaptions(env, site, await getBrand(env, user.id, site.id), text, body.video === true);
		}, 'Could not write the captions');
	}

	/** A lasting public address for a picture or video, for share buttons. */
	static async media(request: Request, env: Env, _ctx: ExecutionContext, context: RouteContext): Promise<ControllerResponse<ApiResponse<{ url: string; link: string }>>> {
		return this.handle(async () => {
			const user = context.user!;
			const body = (await request.json()) as { appId?: string; image?: string; videoId?: string };
			const appId = String(body.appId ?? '');
			if (!(await getOwnedSite(env, user.id, appId))) throw new Error('Website not found');
			if (!(await takeUsage(env, `social-media:${user.id}`, DAILY_MEDIA))) throw new Error('Too many shares today. Try again tomorrow.');
			const link = await siteLink(env, user.id, appId).catch(() => '');
			if (typeof body.videoId === 'string' && body.videoId) {
				const url = await ownedVideoUrl(env, user.id, body.videoId);
				if (!url) throw new Error('Share MP4 videos. Let John edit this one first; his edits are saved as MP4.');
				return { url, link };
			}
			if (typeof body.image !== 'string') throw new Error('Nothing to share');
			return { url: await storeImage(env, body.image), link };
		}, 'Could not prepare the share');
	}

	static async post(request: Request, env: Env, _ctx: ExecutionContext, context: RouteContext): Promise<ControllerResponse<ApiResponse<{ posts: SocialPostRow[] }>>> {
		return this.handle(async () => {
			const user = context.user!;
			if (!(await canUseTroop(env, user.id, 'louie'))) throw new Error('John is part of the John or Pro plan');
			const body = (await request.json()) as PostBody;
			const appId = String(body.appId ?? '');
			if (!(await getOwnedSite(env, user.id, appId))) throw new Error('Website not found');
			const platforms = [...new Set((body.platforms ?? []).filter(isPlatform))];
			if (platforms.length === 0) throw new Error('Choose where to post');
			if (!(await takeUsage(env, `social-posts:${user.id}`, DAILY_POSTS))) throw new Error('You have posted a lot today. Try again tomorrow.');

			const videoId = typeof body.videoId === 'string' ? body.videoId : '';
			const videoUrl = videoId ? await ownedVideoUrl(env, user.id, videoId) : null;
			if (videoId && !videoUrl) throw new Error('Post MP4 videos. Let John edit this one first; his edits are saved as MP4.');
			const imageUrl = !videoId && typeof body.image === 'string' && body.image ? await storeImage(env, body.image) : undefined;
			const video = videoId
				? async () => {
						const stored = await readOwnedVideo(env, user.id, videoId);
						return stored ? { body: new Response(stored.bytes).body as ReadableStream, size: stored.bytes.byteLength, type: stored.type } : null;
					}
				: undefined;
			const link = await siteLink(env, user.id, appId).catch(() => '');
			const texts = body.texts ?? {};
			const fallback = Object.values(texts).find((t) => typeof t === 'string' && t.trim()) ?? '';

			const posts = await Promise.all(
				platforms.map((platform) =>
					publishSocial(env, user.id, appId, {
						platform,
						text: String(texts[platform] ?? fallback).trim(),
						imageUrl,
						videoUrl: videoUrl ?? undefined,
						video,
						title: typeof body.title === 'string' ? body.title : undefined,
						link: link || undefined,
					}),
				),
			);
			return { posts };
		}, 'Could not post');
	}

	static async ads(_request: Request, env: Env, _ctx: ExecutionContext, context: RouteContext): Promise<ControllerResponse<ApiResponse<{ ads: NetworkAdRow[] }>>> {
		return this.handle(async () => ({ ads: await listNetworkAds(env, context.user!.id) }), 'Could not load your ads');
	}

	static async youtubeVideos(_request: Request, env: Env, _ctx: ExecutionContext, context: RouteContext): Promise<ControllerResponse<ApiResponse<{ videos: ChannelVideo[] }>>> {
		return this.handle(async () => ({ videos: await channelVideos(env, context.user!.id) }), 'Could not load your YouTube videos');
	}

	static async writeAd(request: Request, env: Env, _ctx: ExecutionContext, context: RouteContext): Promise<ControllerResponse<ApiResponse<{ copy: AdCopy; link: string }>>> {
		return this.handle(async () => {
			const user = context.user!;
			const body = (await request.json()) as { appId?: string; kind?: string; goal?: string };
			const site = await getOwnedSite(env, user.id, String(body.appId ?? ''));
			if (!site) throw new Error('Website not found');
			const kind = String(body.kind ?? '');
			if (!isAdKind(kind)) throw new Error('Unknown kind of ad');
			if (!(await takeUsage(env, `ad-copy:${user.id}`, DAILY_AD_COPY))) throw new Error('John has written a lot of ads today. Try again tomorrow.');
			const [copy, link] = await Promise.all([writeAdCopy(env, site, await getBrand(env, user.id, site.id), kind, String(body.goal ?? '')), siteLink(env, user.id, site.id).catch(() => '')]);
			return { copy, link };
		}, 'Could not write the ad');
	}

	static async launchAd(request: Request, env: Env, _ctx: ExecutionContext, context: RouteContext): Promise<ControllerResponse<ApiResponse<{ ad: NetworkAdRow }>>> {
		return this.handle(async () => {
			const user = context.user!;
			if (!(await canUseTroop(env, user.id, 'louie'))) throw new Error('John is part of the John or Pro plan');
			const body = (await request.json()) as AdLaunchBody;
			const appId = String(body.appId ?? '');
			const site = await getOwnedSite(env, user.id, appId);
			if (!site) throw new Error('Website not found');
			const kind = String(body.kind ?? '');
			if (!isAdKind(kind)) throw new Error('Unknown kind of ad');
			if (!(await takeUsage(env, `ad-launch:${user.id}`, DAILY_AD_LAUNCHES))) throw new Error('You have started a lot of ads today. Try again tomorrow.');
			const finalUrl = await siteLink(env, user.id, appId);
			const logo = typeof body.logo === 'string' ? LOGO_DATA_URL.exec(body.logo) : null;
			const ad = await launchNetworkAd(env, user.id, {
				kind,
				appId,
				finalUrl,
				copy: {
					headlines: textList(body.copy?.headlines),
					longHeadline: typeof body.copy?.longHeadline === 'string' ? body.copy.longHeadline.trim() : '',
					descriptions: textList(body.copy?.descriptions),
					keywords: textList(body.copy?.keywords),
				},
				dailyBudget: Number(body.dailyBudget),
				days: Number(body.days),
				youtubeVideoId: typeof body.youtubeVideoId === 'string' ? body.youtubeVideoId : undefined,
				logoBase64: logo ? logo[2] : undefined,
				businessName: site.title,
			});
			return { ad };
		}, 'Could not start the ad');
	}

	static async setAdRunning(request: Request, env: Env, _ctx: ExecutionContext, context: RouteContext): Promise<ControllerResponse<ApiResponse<{ ad: NetworkAdRow }>>> {
		return this.handle(async () => {
			const body = (await request.json()) as { running?: boolean };
			return { ad: await setNetworkAdRunning(env, context.user!.id, String(context.pathParams?.id ?? ''), body.running === true) };
		}, 'Could not change the ad');
	}

	static async adResults(_request: Request, env: Env, _ctx: ExecutionContext, context: RouteContext): Promise<ControllerResponse<ApiResponse<AdResults>>> {
		return this.handle(() => networkAdResults(env, context.user!.id, String(context.pathParams?.id ?? '')), 'Could not load the results');
	}
}
