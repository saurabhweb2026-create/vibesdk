/**
 * `find_images` - draws photographs for website image slots with an image model, stores them once,
 * and returns permanent URLs on the platform domain. Nothing depends on a third-party photo library or its quota.
 */
import { tool, type Tool } from 'ai';
import { z } from 'zod';
import { createLogger } from '../../logger';
import { takeUsage } from '../../services/troop/troopStore';
import { buildSitePhotoPrompt, ensureSiteImage, siteImageUrl, type ImageOrientation } from '../../services/siteImages';

const DESCRIPTION = [
	'Get photographs for the image slots of a website (hero, product cards, gallery, team, blog). Each call returns several different photographs of the same kind of subject, ready to use.',
	'',
	'Use few calls: one for the hero and one per product group or section, with `count` large enough for every slot in it (up to 6). Write a specific subject and setting in English, for example "gold chain necklace on linen" or "barber trimming a beard in a small shop". Name what is actually in the picture; do not describe text or logos.',
	'',
	'Each result has a permanent `url` and `alt` text. Use only the URLs returned here and never invent image addresses. Every image slot on a customer website must be filled with a real photograph.',
].join('\n');

const MAX_COUNT = 6;
const IMAGES_PER_SITE_PER_DAY = 60;

export function createFindImagesTool(opts: { env: Env; scope: string }): Tool {
	const { env, scope } = opts;
	const logger = createLogger('ThinkFindImages');
	return tool({
		description: DESCRIPTION,
		inputSchema: z.object({
			query: z.string().min(2).describe('Specific subject and setting, in English.'),
			count: z.number().int().min(1).max(MAX_COUNT).optional().describe('How many different photographs, default 3.'),
			orientation: z.enum(['landscape', 'portrait', 'square']).optional().describe('landscape for heroes and banners, portrait or square for products and people. Default landscape.'),
		}),
		execute: async (args: { query: string; count?: number; orientation?: ImageOrientation }) => {
			const count = args.count ?? 3;
			const orientation = args.orientation ?? 'landscape';
			const results = await Promise.all(
				Array.from({ length: count }, async (_, variant) => {
					try {
						const prompt = buildSitePhotoPrompt(args.query, orientation, variant);
						const { file, fresh } = await ensureSiteImage(env, prompt);
						// Only newly drawn pictures count against the daily budget of the site.
						if (fresh && !(await takeUsage(env, `site-images:${scope}`, IMAGES_PER_SITE_PER_DAY))) return null;
						return { url: siteImageUrl(env, file), alt: args.query.slice(0, 140), width: 1024, height: 1024 };
					} catch (error) {
						logger.warn('Could not draw a site photograph', error);
						return null;
					}
				}),
			);
			const images = results.filter((r): r is NonNullable<typeof r> => r !== null);
			if (images.length === 0) {
				return JSON.stringify({ images: [], error: 'No photographs could be made right now. Try again with a simpler subject, and mention the limit to the user if it keeps failing.' });
			}
			return JSON.stringify({ images });
		},
	});
}
