import { getMaxLiveSites } from './purchasedCredits';

/** Thrown when an action needs a plan. The API turns it into a 402 so the app opens the upgrade window. */
export class UpgradeRequiredError extends Error {
	constructor(message = 'Upgrade to launch your website') {
		super(message);
		this.name = 'UpgradeRequiredError';
	}
}

/** Going public or connecting a domain needs a plan that includes a live website, within the plan's site limit. */
export async function assertCanLaunch(env: Env, userId: string, appId: string): Promise<void> {
	const max = await getMaxLiveSites(env, userId);
	if (max <= 0) throw new UpgradeRequiredError();
	const row = await env.DB
		.prepare("SELECT COUNT(*) AS n FROM apps WHERE user_id = ?1 AND visibility = 'public' AND id != ?2")
		.bind(userId, appId)
		.first<{ n: number }>();
	if ((row?.n ?? 0) >= max) throw new UpgradeRequiredError(`Your plan includes ${max} live website${max === 1 ? '' : 's'}. Upgrade to launch another.`);
}

const FREE_CACHE = new Map<string, { free: boolean; until: number }>();

/** True when the website's owner has no plan with a live website, so the AlwaysBro watermark is shown. */
export async function isWatermarked(env: Env, appId: string): Promise<boolean> {
	const hit = FREE_CACHE.get(appId);
	const now = Date.now();
	if (hit && hit.until > now) return hit.free;
	let free = true;
	try {
		const owner = await env.DB.prepare('SELECT user_id AS id FROM apps WHERE id = ?1').bind(appId).first<{ id: string }>();
		free = owner ? (await getMaxLiveSites(env, owner.id)) <= 0 : true;
	} catch (error) {
		console.error('watermark check failed', error);
	}
	FREE_CACHE.set(appId, { free, until: now + 60_000 });
	return free;
}
