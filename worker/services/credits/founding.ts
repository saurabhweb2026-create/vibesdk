// Founding members: the first FOUNDING_LIMIT sign-ups get every teammate free while prices are hidden.
// Set FOUNDING_LIMIT=0 in the Cloudflare variables to end the offer.

export const DEFAULT_FOUNDING_LIMIT = 1000;

export interface FoundingStatus {
	limit: number;
	taken: number;
	left: number;
}

const vars = (env: Env) => env as unknown as Record<string, string | undefined>;

export function foundingLimit(env: Env): number {
	const raw = Number(vars(env).FOUNDING_LIMIT);
	return Number.isFinite(raw) && raw >= 0 ? Math.floor(raw) : DEFAULT_FOUNDING_LIMIT;
}

let statusCache: { value: FoundingStatus; until: number } | null = null;

/** How many founding places are taken and left, counted from real accounts. */
export async function getFoundingStatus(env: Env): Promise<FoundingStatus> {
	const now = Date.now();
	if (statusCache && statusCache.until > now) return statusCache.value;
	const limit = foundingLimit(env);
	const row = await env.DB.prepare('SELECT COUNT(*) AS n FROM users WHERE deleted_at IS NULL').first<{ n: number }>();
	const taken = Math.min(limit, row?.n ?? 0);
	const value = { limit, taken, left: Math.max(0, limit - taken) };
	statusCache = { value, until: now + 60_000 };
	return value;
}

const memberCache = new Map<string, boolean>();

/** True when the account is among the first FOUNDING_LIMIT sign-ups. A founding place, once held, is kept. */
export async function isFoundingMember(env: Env, userId: string): Promise<boolean> {
	const limit = foundingLimit(env);
	if (limit <= 0) return false;
	const cached = memberCache.get(userId);
	if (cached !== undefined) return cached;
	try {
		const row = await env.DB
			.prepare(
				'SELECT (SELECT COUNT(*) FROM users o WHERE o.created_at < u.created_at OR (o.created_at = u.created_at AND o.id < u.id)) AS ahead FROM users u WHERE u.id = ?1 AND u.deleted_at IS NULL',
			)
			.bind(userId)
			.first<{ ahead: number }>();
		const member = !!row && row.ahead < limit;
		memberCache.set(userId, member);
		return member;
	} catch (error) {
		console.error('founding check failed', error);
		return false;
	}
}
