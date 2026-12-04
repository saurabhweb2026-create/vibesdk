/**
 * Keeps builds running when the model provider is busy: transient failures are
 * retried with backoff, then the call moves to the next model in the chain.
 */

export const DEFAULT_FALLBACK_MODELS = ['@cf/zai-org/glm-4.7-flash', '@cf/thinkingmachines/inkling-2-small'];

const TRANSIENT_STATUS = new Set([408, 425, 429, 500, 502, 503, 504, 529]);
const TRANSIENT_MESSAGE = /capacity|overloaded|temporar|try again|timeout|timed out|rate limit|unavailable|internal error/i;

export interface ModelAttempt {
	model: string;
	tries: number;
}

export function parseFallbackModels(raw: string | undefined): string[] {
	const list = raw
		?.split(',')
		.map((m) => m.trim())
		.filter(Boolean);
	return list && list.length > 0 ? list : DEFAULT_FALLBACK_MODELS;
}

export function buildAttempts(primary: string, fallbacks: string[]): ModelAttempt[] {
	const seen = new Set<string>([primary]);
	const attempts: ModelAttempt[] = [{ model: primary, tries: 3 }];
	for (const model of fallbacks) {
		if (seen.has(model)) continue;
		seen.add(model);
		attempts.push({ model, tries: 2 });
	}
	return attempts;
}

export async function isTransientFailure(res: Response): Promise<boolean> {
	if (res.ok) return false;
	if (TRANSIENT_STATUS.has(res.status)) return true;
	try {
		return TRANSIENT_MESSAGE.test((await res.clone().text()).slice(0, 1000));
	} catch {
		return false;
	}
}

export function backoffMs(attemptIndex: number, random: () => number = Math.random): number {
	return Math.round(600 * 2 ** attemptIndex + random() * 400);
}

/**
 * Runs `call` against each model in turn. Only transient failures move on to
 * another try or model; any other response (success or a real error) is returned
 * as-is so genuine problems are never hidden.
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
			if (!(await isTransientFailure(res))) return res;
			await onFailure(model, res.clone());
			last = res;
			if (i < tries - 1) await sleep(backoffMs(i));
		}
	}
	return last as Response;
}
