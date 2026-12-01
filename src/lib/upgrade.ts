import type { PaidPlanId } from 'shared/pricing';

export type UpgradeReason = 'launch' | 'domain' | 'credits' | 'plans';

export interface UpgradeRequest {
	reason: UpgradeReason;
	plan?: PaidPlanId;
}

const EVENT = 'alwaysbro:upgrade';

/** Opens the upgrade window from anywhere in the app. */
export function openUpgrade(request: UpgradeRequest): void {
	window.dispatchEvent(new CustomEvent<UpgradeRequest>(EVENT, { detail: request }));
}

export function onUpgrade(handler: (request: UpgradeRequest) => void): () => void {
	const listener = (event: Event) => handler((event as CustomEvent<UpgradeRequest>).detail);
	window.addEventListener(EVENT, listener);
	return () => window.removeEventListener(EVENT, listener);
}

/** The plan a visitor chose on the landing page; the upgrade window opens on it after sign-in. */
export const PLAN_PICK_KEY = 'alwaysbro:plan-pick';
