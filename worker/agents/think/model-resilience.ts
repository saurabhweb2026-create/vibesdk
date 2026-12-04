/**
 * Keeps builds running and spending sensibly. Models are tried in a chain:
 * transient failures (busy, timeouts) are retried with backoff, and a model that
 * is unavailable or out of quota is skipped straight to the next one.
 */

export type UserTier = 'free' | 'paid' | 'admin';

/** Cheap models first. Cloudflare's free daily allowance is spent here before anything dearer. */
export const DEFAULT_FREE_MODELS = ['@cf/zai-org/glm-4.7-flash', '@cf/openai/gpt-oss-120b'];

/** Stronger, costlier models. The configured THINK_MODEL is always tried first in this group. */
export const DEFAULT_PAID_MODELS = ['@cf/zai-org/glm-5.3', '@cf/thinkingmachines/inkling-2-small', '@cf/moonshotai/kimi-k2.7-code'];

const TRANSIENT_STATUS = new Set([408, 425, 429, 500, 502, 503, 504, 529]);
const TRANSIENT_MESSAGE = /capacity|overloaded|temporar|try again|timeout|timed out|rate limit|unavailable|internal error/i;
const SKIP_STATUS = new Set([401, 402, 403, 404]);
const SKIP_MESSAGE = /deprecated|no longer|not found|not available|quota|exhaust|insufficient|credit|paid access required|upgrade/i;

export interface ModelAttempt {
	model: string;
	tries: number;
}

export type Verdict = 'ok' | 'retry' | 'skip' | 'stop';

export function parseModelList(raw: string | undefined, fallback: string[]): string[] {
	const list = raw
		?.split(',')
		.map((m) => m.trim())
		.filter(Boolean);
	return list && list.length > 0 ? list : fallback;
}

/**
 * Free users start on the cheap models and only reach the dearer ones when those fail or run out.
 * Paying users and admins start on the strong models, with the cheap ones as backup.
 */
export function modelChainFor(tier: UserTier, primary: string, freeModels: string[], paidModels: string[]): string[] {
	const paid = [primary, ...paidModels];
	const ordered = tier === 'free' ? [...freeModels, ...paid] : [...paid, ...freeModels];
	return [...new Set(ordered)];
}

export function buildAttempts(chain: string[]): ModelAttempt[] {
	return chain.map((model, i) => ({ model, tries: i === 0 ? 3 : 2 }));
}

export async function classify(res: Response): Promise<Verdict> {
	if (res.ok) return 'ok';
	let text = '';
	try {
		text = (await res.clone().text()).slice(0, 1000);
	} catch {
		// Body unreadable: judge by status alone.
	}
	if (SKIP_STATUS.has(res.status) || SKIP_MESSAGE.test(text)) return 'skip';
	if (TRANSIENT_STATUS.has(res.status) || TRANSIENT_MESSAGE.test(text)) return 'retry';
	return 'stop';
}

export function backoffMs(attemptIndex: number, random: () => number = Math.random): number {
	return Math.round(600 * 2 ** attemptIndex + random() * 400);
}

/**
 * Runs `call` against each model in turn. Real errors (a malformed request, say) are returned
 * as-is so genuine problems are never hidden by the chain.
 */
export async function runWithFallback(
	attempts: ModelAttempt[],
	call: (model: string) => Promise<Response>,
	onFailure: (model: string, res: Response) => Promise<void> | void,
	sleep: (ms: number) => Promise<void> = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
): Promise<Response> {
	let last: Response | undefined;
	for (const { model, tries } of attempts) {
		for (let i = 0; i < tries; i += 1) {
			const res = await call(model);
			const verdict = await classify(res);
			if (verdict === 'ok' || verdict === 'stop') return res;
			await onFailure(model, res.clone());
			last = res;
			if (verdict === 'skip') break;
			if (i < tries - 1) await sleep(backoffMs(i));
		}
	}
	return last as Response;
}
