// One caption per platform, because what works on LinkedIn reads wrong on X or WhatsApp.
import { parseJsonObject, troopComplete } from '../troop/troopLlm';
import type { Brand } from '../troop/plan';
import type { SiteInfo } from '../troop/troopStore';

export const CAPTION_PLATFORMS = ['linkedin', 'x', 'threads', 'pinterest', 'whatsapp', 'telegram', 'youtube', 'google'] as const;
export type CaptionPlatform = (typeof CAPTION_PLATFORMS)[number];

export interface PlatformCaptions {
	captions: Record<CaptionPlatform, string>;
	/** Title for a YouTube Short. */
	youtubeTitle: string;
}

const RULES = `Write the same message for each platform the way people there like to read it. Plain words, no markdown.
- linkedin: professional and helpful, 3 to 6 short lines, a clear takeaway, at most 3 hashtags at the end.
- x: under 260 characters, punchy, at most 2 hashtags.
- threads: conversational, under 450 characters, at most 1 hashtag.
- pinterest: a keyword-rich description under 450 characters that says what the picture shows and why it is useful.
- whatsapp: friendly, like a message to a customer, 2 to 4 lines, can use 1 or 2 emoji, no hashtags.
- telegram: like whatsapp, can be slightly longer.
- youtube: the description of a YouTube Short, 2 to 3 lines, ends with #Shorts and at most 2 more hashtags.
- google: a Google Maps business post, under 600 characters, local and practical (what, price, where, when), no hashtags.
Also youtubeTitle: under 70 characters, catchy.
Keep every price, date, offer and place the owner gave. Never invent prices or offers.
Reply with JSON only: {"linkedin":"","x":"","threads":"","pinterest":"","whatsapp":"","telegram":"","youtube":"","google":"","youtubeTitle":""}`;

const str = (v: unknown, max: number): string => (typeof v === 'string' ? v.trim().slice(0, max) : '');

export async function writePlatformCaptions(env: Env, site: SiteInfo, brand: Brand | null, base: string, hasVideo: boolean): Promise<PlatformCaptions> {
	const answer = await troopComplete(
		env,
		[
			{ role: 'system', content: `You are John, the social media marketer for a small Indian business.\n${RULES}` },
			{
				role: 'user',
				content: `Business: ${site.title}\nAbout: ${brand?.about ?? site.description ?? ''}\nTone: ${brand?.tone ?? 'friendly'}\nThe post is a ${hasVideo ? 'short video' : 'picture'}.\nThe owner's caption:\n${base.slice(0, 1500)}`,
			},
		],
		{ maxTokens: 1400, temperature: 0.6 },
	);
	const raw = parseJsonObject(answer);
	if (!raw) throw new Error('John could not write those. Please try again.');
	const limits: Record<CaptionPlatform, number> = { linkedin: 2900, x: 280, threads: 500, pinterest: 500, whatsapp: 1000, telegram: 1500, youtube: 4900, google: 1500 };
	const captions = Object.fromEntries(CAPTION_PLATFORMS.map((p) => [p, str(raw[p], limits[p]) || base.slice(0, limits[p])])) as Record<CaptionPlatform, string>;
	return { captions, youtubeTitle: str(raw.youtubeTitle, 90) };
}
