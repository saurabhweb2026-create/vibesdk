// Credits, credit packs and subscription plans (Razorpay).
// Tables are created on first use, so no migration step is needed.
import { CREDIT_COSTS, CREDIT_PACKS, FIRST_SITE_FREE_STEPS, PLAN_SPECS, type AgentId, type PaidPlanId, type PlanSpec } from 'shared/pricing';
import { isAdmin, isTestAccount } from '../admin/adminStats';
import { isFoundingMember } from './founding';

/** Admins and the shared testing-team login get every teammate with no limits. */
async function hasFullAccess(env: Env, userId: string): Promise<boolean> {
	return (await isAdmin(env, userId)) || (await isTestAccount(env, userId));
}

const ADMIN_MAX_LIVE_SITES = 1000;

type Vars = Record<string, string | undefined>;
const vars = (env: Env) => env as unknown as Vars;

/* ===================== credit packs (one-time top-ups) ===================== */

export interface CreditPack {
	id: string;
	label: string;
	credits: number;
	priceInr: number;
}

// The standard packs live in shared/pricing.ts. CREDIT_PACKS (JSON) in the Cloudflare variables overrides them.
export function getPacks(env: Env): CreditPack[] {
	try {
		const raw = vars(env).CREDIT_PACKS;
		if (!raw) return CREDIT_PACKS.map((p) => ({ ...p }));
		const list = JSON.parse(raw) as Array<{ id: string; label?: string; credits: number; price_inr: number }>;
		return list
			.filter((p) => p.id && p.credits > 0 && p.price_inr > 0)
			.map((p) => ({ id: p.id, label: p.label ?? p.id, credits: Math.floor(p.credits), priceInr: p.price_inr }));
	} catch {
		return CREDIT_PACKS.map((p) => ({ ...p }));
	}
}

/* ===================== subscription plans ===================== */

export type { AgentId, PaidPlanId };
export type PlanId = 'free' | PaidPlanId;

export interface PlanInfo extends PlanSpec {
	available: boolean; // true once the payment keys are set
}

function num(v: string | undefined, fallback: number): number {
	const n = Number(v);
	return v !== undefined && v !== '' && Number.isFinite(n) && n >= 0 ? Math.floor(n) : fallback;
}

// Prices and allowances are defined in shared/pricing.ts so the site and the charge always agree.
export function getPaidPlans(env: Env): PlanInfo[] {
	const v = vars(env);
	const ready = !!v.RAZORPAY_KEY_ID && !!v.RAZORPAY_KEY_SECRET;
	return PLAN_SPECS.map((spec) => ({ ...spec, available: ready }));
}

function planById(env: Env, id: string): PlanInfo | undefined {
	return getPaidPlans(env).find((p) => p.id === id);
}

/* ===================== storage ===================== */

let tablesReady = false;
async function ensureTables(env: Env): Promise<void> {
	if (tablesReady) return;
	await env.DB.batch([
		env.DB.prepare('CREATE TABLE IF NOT EXISTS credit_balances (user_id TEXT PRIMARY KEY, balance INTEGER NOT NULL DEFAULT 0, updated_at INTEGER NOT NULL)'),
		env.DB.prepare('CREATE TABLE IF NOT EXISTS credit_payments (razorpay_payment_id TEXT PRIMARY KEY, razorpay_order_id TEXT NOT NULL, user_id TEXT NOT NULL, pack_id TEXT NOT NULL, credits INTEGER NOT NULL, amount_paise INTEGER NOT NULL, created_at INTEGER NOT NULL)'),
		env.DB.prepare('CREATE TABLE IF NOT EXISTS user_plans (user_id TEXT PRIMARY KEY, plan TEXT NOT NULL, status TEXT NOT NULL, razorpay_subscription_id TEXT, current_period_end INTEGER, updated_at INTEGER NOT NULL)'),
		env.DB.prepare('CREATE TABLE IF NOT EXISTS user_subs (user_id TEXT NOT NULL, plan TEXT NOT NULL, status TEXT NOT NULL, razorpay_subscription_id TEXT, current_period_end INTEGER, updated_at INTEGER NOT NULL, PRIMARY KEY (user_id, plan))'),
		env.DB.prepare('CREATE TABLE IF NOT EXISTS credit_ledger (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT NOT NULL, delta INTEGER NOT NULL, reason TEXT NOT NULL, created_at INTEGER NOT NULL)'),
		env.DB.prepare('CREATE INDEX IF NOT EXISTS credit_ledger_user ON credit_ledger (user_id, created_at)'),
		env.DB.prepare('CREATE TABLE IF NOT EXISTS razorpay_plans (plan_key TEXT PRIMARY KEY, razorpay_plan_id TEXT NOT NULL, created_at INTEGER NOT NULL)'),
		env.DB.prepare('CREATE TABLE IF NOT EXISTS first_site_steps (user_id TEXT PRIMARY KEY, steps INTEGER NOT NULL DEFAULT 0)'),
		env.DB.prepare('CREATE TABLE IF NOT EXISTS media_usage (user_id TEXT NOT NULL, period TEXT NOT NULL, pictures INTEGER NOT NULL DEFAULT 0, reels INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (user_id, period))'),
		env.DB.prepare('INSERT OR IGNORE INTO user_subs (user_id, plan, status, razorpay_subscription_id, current_period_end, updated_at) SELECT user_id, plan, status, razorpay_subscription_id, current_period_end, updated_at FROM user_plans'),
	]);
	tablesReady = true;
}

export async function getPurchasedBalance(env: Env, userId: string): Promise<number> {
	try {
		await ensureTables(env);
		const row = await env.DB.prepare('SELECT balance FROM credit_balances WHERE user_id = ?1').bind(userId).first<{ balance: number }>();
		return row?.balance ?? 0;
	} catch (e) {
		console.error('getPurchasedBalance failed', e);
		return 0;
	}
}

// Spends paid credits atomically. Returns true only if the full amount was available.
export async function trySpendPurchased(env: Env, userId: string, amount: number, reason = 'Credits used'): Promise<boolean> {
	try {
		await ensureTables(env);
		const cost = Math.ceil(amount);
		const now = Date.now();
		const res = await env.DB
			.prepare('UPDATE credit_balances SET balance = balance - ?1, updated_at = ?2 WHERE user_id = ?3 AND balance >= ?1')
			.bind(cost, now, userId)
			.run();
		const spent = (res.meta?.changes ?? 0) === 1;
		if (spent) {
			await env.DB.prepare('INSERT INTO credit_ledger (user_id, delta, reason, created_at) VALUES (?1, ?2, ?3, ?4)').bind(userId, -cost, reason, now).run();
		}
		return spent;
	} catch (e) {
		console.error('trySpendPurchased failed', e);
		return false;
	}
}

export interface LedgerEntry {
	delta: number;
	reason: string;
	at: number;
}

export async function getLedger(env: Env, userId: string, limit = 20): Promise<LedgerEntry[]> {
	try {
		await ensureTables(env);
		const { results } = await env.DB
			.prepare('SELECT delta, reason, created_at AS at FROM credit_ledger WHERE user_id = ?1 ORDER BY id DESC LIMIT ?2')
			.bind(userId, limit)
			.all<LedgerEntry>();
		return results;
	} catch (e) {
		console.error('getLedger failed', e);
		return [];
	}
}

// Adds credits once per payment id. A repeated webhook for the same payment adds nothing.
async function addCredits(
	env: Env,
	p: { paymentId: string; orderId: string; userId: string; packId: string; credits: number; amountPaise: number },
): Promise<'added' | 'duplicate'> {
	await ensureTables(env);
	const now = Date.now();
	try {
		await env.DB.batch([
			env.DB
				.prepare('INSERT INTO credit_payments (razorpay_payment_id, razorpay_order_id, user_id, pack_id, credits, amount_paise, created_at) VALUES (?1,?2,?3,?4,?5,?6,?7)')
				.bind(p.paymentId, p.orderId, p.userId, p.packId, p.credits, p.amountPaise, now),
			env.DB
				.prepare('INSERT INTO credit_balances (user_id, balance, updated_at) VALUES (?1, ?2, ?3) ON CONFLICT(user_id) DO UPDATE SET balance = balance + ?2, updated_at = ?3')
				.bind(p.userId, p.credits, now),
			env.DB
				.prepare('INSERT INTO credit_ledger (user_id, delta, reason, created_at) VALUES (?1, ?2, ?3, ?4)')
				.bind(p.userId, p.credits, p.packId.startsWith('plan:') ? 'Monthly plan credits' : 'Credit top-up', now),
		]);
		return 'added';
	} catch (e) {
		if (/UNIQUE|constraint/i.test(e instanceof Error ? e.message : '')) return 'duplicate';
		throw e;
	}
}

export interface UserSub {
	plan: PaidPlanId;
	status: 'active' | 'cancelling';
	subscriptionId: string | null;
	periodEnd: number | null;
}

export interface UserPlan {
	plan: PlanId; // the biggest plan the user has, for labels
	status: 'none' | 'active' | 'cancelling';
	subscriptionId: string | null;
	periodEnd: number | null;
}

const PLAN_RANK: PaidPlanId[] = ['pro', 'basic', 'louie', 'jack', 'anni'];

// Every plan the user pays for. John and Maria can be taken on their own, so there can be several.
export async function getUserSubs(env: Env, userId: string): Promise<UserSub[]> {
	try {
		await ensureTables(env);
		const { results } = await env.DB
			.prepare("SELECT plan, status, razorpay_subscription_id AS sid, current_period_end AS pe FROM user_subs WHERE user_id = ?1 AND status IN ('active', 'cancelling')")
			.bind(userId)
			.all<{ plan: string; status: string; sid: string | null; pe: number | null }>();
		const subs: UserSub[] = [];
		for (const r of results) {
			const plan = PLAN_RANK.find((id) => id === r.plan);
			if (plan && (r.status === 'active' || r.status === 'cancelling')) {
				subs.push({ plan, status: r.status, subscriptionId: r.sid, periodEnd: r.pe });
			}
		}
		return subs.sort((x, y) => PLAN_RANK.indexOf(x.plan) - PLAN_RANK.indexOf(y.plan));
	} catch (e) {
		console.error('getUserSubs failed', e);
		return [];
	}
}

export async function getUserPlan(env: Env, userId: string): Promise<UserPlan> {
	const top = (await getUserSubs(env, userId))[0];
	if (!top) return { plan: 'free', status: 'none', subscriptionId: null, periodEnd: null };
	return { plan: top.plan, status: top.status, subscriptionId: top.subscriptionId, periodEnd: top.periodEnd };
}

// Admins and paying users get the strong models first; everyone else starts on the free-allowance models.
export async function getUserTier(env: Env, userId: string): Promise<'free' | 'paid' | 'admin'> {
	if (await hasFullAccess(env, userId)) return 'admin';
	return (await getUserSubs(env, userId)).length > 0 ? 'paid' : 'free';
}

/** Uses one of the free first-website steps. False once they are all used. */
export async function takeFirstSiteStep(env: Env, userId: string): Promise<boolean> {
	try {
		await ensureTables(env);
		const row = await env.DB
			.prepare('INSERT INTO first_site_steps (user_id, steps) VALUES (?1, 1) ON CONFLICT(user_id) DO UPDATE SET steps = steps + 1 WHERE steps < ?2 RETURNING steps')
			.bind(userId, FIRST_SITE_FREE_STEPS)
			.first<{ steps: number }>();
		return !!row;
	} catch (e) {
		console.error('takeFirstSiteStep failed', e);
		return false;
	}
}

/** Dynamic websites (stored data, logins, admin) come with Jack or All in one; admins always have them. */
export async function canBuildDynamicSites(env: Env, userId: string): Promise<boolean> {
	if (await hasFullAccess(env, userId)) return true;
	return (await getAgentAccess(env, userId)).caesar;
}

// Which of the troop the user has paid for (Jack also works on free daily credits).
export async function getAgentAccess(env: Env, userId: string): Promise<Record<AgentId, boolean>> {
	if ((await hasFullAccess(env, userId)) || (await isFoundingMember(env, userId))) return { caesar: true, louie: true, jack: true, anni: true };
	const access: Record<AgentId, boolean> = { caesar: false, louie: false, jack: false, anni: false };
	for (const sub of await getUserSubs(env, userId)) {
		for (const agent of planById(env, sub.plan)?.agents ?? []) access[agent] = true;
	}
	return access;
}

// How many websites this user may keep live (0 on the free plan).
export async function getMaxLiveSites(env: Env, userId: string): Promise<number> {
	if (await hasFullAccess(env, userId)) return ADMIN_MAX_LIVE_SITES;
	let best = num(vars(env).PLAN_SITES_FREE, 0);
	if (await isFoundingMember(env, userId)) best = Math.max(best, planById(env, 'pro')?.maxLiveSites ?? 1);
	for (const sub of await getUserSubs(env, userId)) {
		best = Math.max(best, planById(env, sub.plan)?.maxLiveSites ?? 0);
	}
	return best;
}

async function saveActivePlan(env: Env, p: { userId: string; plan: PaidPlanId; subscriptionId: string; periodEnd: number | null }): Promise<void> {
	await ensureTables(env);
	await env.DB
		.prepare(
			"INSERT INTO user_subs (user_id, plan, status, razorpay_subscription_id, current_period_end, updated_at) VALUES (?1, ?2, 'active', ?3, ?4, ?5) " +
				"ON CONFLICT(user_id, plan) DO UPDATE SET status = CASE WHEN razorpay_subscription_id = ?3 AND status = 'cancelling' THEN 'cancelling' ELSE 'active' END, razorpay_subscription_id = ?3, current_period_end = ?4, updated_at = ?5",
		)
		.bind(p.userId, p.plan, p.subscriptionId, p.periodEnd, Date.now())
		.run();
}

async function endPlanBySubscription(env: Env, subscriptionId: string): Promise<void> {
	await ensureTables(env);
	await env.DB
		.prepare("UPDATE user_subs SET status = 'inactive', updated_at = ?2 WHERE razorpay_subscription_id = ?1")
		.bind(subscriptionId, Date.now())
		.run();
}

/* ===================== Razorpay calls ===================== */

function authHeader(env: Env): { header: string; keyId: string } {
	// Pasted keys often carry a stray space or newline, which Razorpay rejects as bad credentials.
	const keyId = vars(env).RAZORPAY_KEY_ID?.trim();
	const secret = vars(env).RAZORPAY_KEY_SECRET?.trim();
	if (!keyId || !secret) throw new Error('Payments are not configured');
	return { header: 'Basic ' + btoa(`${keyId}:${secret}`), keyId };
}

/** A one-time Razorpay order for any amount; the notes come back on the payment and in the webhook. */
export async function createOneTimeOrder(env: Env, input: { amountInr: number; receipt: string; notes: Record<string, string> }) {
	const { header, keyId } = authHeader(env);
	const res = await fetch('https://api.razorpay.com/v1/orders', {
		method: 'POST',
		headers: { 'Content-Type': 'application/json', Authorization: header },
		body: JSON.stringify({ amount: Math.round(input.amountInr * 100), currency: 'INR', receipt: input.receipt, notes: input.notes }),
	});
	if (!res.ok) throw new Error(`Razorpay order failed (${res.status})`);
	const order = (await res.json()) as { id: string; amount: number; currency: string };
	return { orderId: order.id, amount: order.amount, currency: order.currency, keyId };
}

export async function createRazorpayOrder(env: Env, userId: string, pack: CreditPack) {
	return createOneTimeOrder(env, {
		amountInr: pack.priceInr,
		receipt: `cr_${Date.now()}`,
		notes: { user_id: userId, pack_id: pack.id, credits: String(pack.credits) },
	});
}

export interface PaidOrder {
	id: string;
	status: string;
	amount: number;
	amount_paid: number;
	notes?: Record<string, string | undefined>;
}

/** Checks the signature from the Razorpay window, then reads the order back from Razorpay. */
export async function verifyOrderPayment(env: Env, input: { paymentId: string; orderId: string; signature: string }): Promise<PaidOrder> {
	const secret = vars(env).RAZORPAY_KEY_SECRET;
	if (!secret) throw new Error('Payments are not configured');
	const expected = await hmacHex(secret.trim(), `${input.orderId}|${input.paymentId}`);
	if (!safeEqual(expected, input.signature)) throw new Error('Payment could not be verified');
	const { header } = authHeader(env);
	const res = await fetch(`https://api.razorpay.com/v1/orders/${encodeURIComponent(input.orderId)}`, { headers: { Authorization: header } });
	if (!res.ok) throw new Error('Payment could not be verified');
	return (await res.json()) as PaidOrder;
}

/** Gives the money back for a payment that could not be turned into what was bought. */
export async function refundPayment(env: Env, paymentId: string, notes: Record<string, string>): Promise<boolean> {
	try {
		const { header } = authHeader(env);
		const res = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}/refund`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json', Authorization: header },
			body: JSON.stringify({ speed: 'normal', notes }),
		});
		if (!res.ok) console.error('Refund failed', paymentId, res.status);
		return res.ok;
	} catch (e) {
		console.error('Refund failed', paymentId, e);
		return false;
	}
}

// Razorpay explains refusals in the response body; keep that text so the cause is visible instead of a bare status.
async function razorpayFailure(label: string, res: Response): Promise<Error> {
	let detail = '';
	try {
		const body = (await res.json()) as { error?: { description?: string } };
		detail = body.error?.description ?? '';
	} catch {
		detail = '';
	}
	console.error(`${label} failed`, res.status, detail);
	return new Error(`Razorpay: ${detail || `${label} failed (${res.status})`}`);
}

// Razorpay needs a plan object for every price. The plan is created once from the price in shared/pricing.ts
// and remembered, so the amount charged is always the amount shown.
async function ensureRazorpayPlan(env: Env, plan: PlanInfo): Promise<string> {
	await ensureTables(env);
	const key = `${plan.id}:${plan.priceInr}`;
	const known = await env.DB.prepare('SELECT razorpay_plan_id AS id FROM razorpay_plans WHERE plan_key = ?1').bind(key).first<{ id: string }>();
	if (known) return known.id;
	const { header } = authHeader(env);
	const res = await fetch('https://api.razorpay.com/v1/plans', {
		method: 'POST',
		headers: { 'Content-Type': 'application/json', Authorization: header },
		body: JSON.stringify({
			period: 'monthly',
			interval: 1,
			item: { name: `AlwaysBro ${plan.name}`, amount: Math.round(plan.priceInr * 100), currency: 'INR', description: plan.headline },
			notes: { plan: plan.id },
		}),
	});
	if (!res.ok) throw await razorpayFailure('Plan creation', res);
	const created = (await res.json()) as { id: string };
	await env.DB.prepare('INSERT OR IGNORE INTO razorpay_plans (plan_key, razorpay_plan_id, created_at) VALUES (?1, ?2, ?3)').bind(key, created.id, Date.now()).run();
	return created.id;
}

export async function createRazorpaySubscription(env: Env, userId: string, planId: string): Promise<{ subscriptionId: string; keyId: string; plan: PaidPlanId }> {
	const plan = planById(env, planId);
	if (!plan) throw new Error('Unknown plan');
	if (!plan.available) throw new Error('This plan is not available yet');
	const subs = await getUserSubs(env, userId);
	if (subs.some((x) => x.plan === plan.id)) throw new Error('You are already on this plan');
	const covered = subs.some((x) => plan.agents.every((a) => planById(env, x.plan)?.agents.includes(a)));
	if (covered) throw new Error('You already have this with another plan');
	const rzpPlan = await ensureRazorpayPlan(env, plan);
	const { header, keyId } = authHeader(env);
	const res = await fetch('https://api.razorpay.com/v1/subscriptions', {
		method: 'POST',
		headers: { 'Content-Type': 'application/json', Authorization: header },
		body: JSON.stringify({
			plan_id: rzpPlan,
			total_count: 120, // up to 10 years of monthly billing; the user can cancel any time
			quantity: 1,
			customer_notify: 1,
			notes: { user_id: userId, plan: plan.id },
		}),
	});
	if (!res.ok) throw await razorpayFailure('Subscription creation', res);
	const sub = (await res.json()) as { id: string };
	return { subscriptionId: sub.id, keyId, plan: plan.id };
}

async function hmacHex(secret: string, text: string): Promise<string> {
	const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
	const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(text));
	return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function safeEqual(a: string, b: string): boolean {
	if (a.length !== b.length) return false;
	let diff = 0;
	for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
	return diff === 0;
}

/**
 * Called by the browser right after the Razorpay window reports success. The signature proves Razorpay
 * (not the browser) vouches for the payment, and the subscription is read back from Razorpay to confirm it
 * belongs to this user. The plan switches on at once; the webhook later repeats the same steps harmlessly.
 */
export async function confirmSubscriptionPayment(
	env: Env,
	userId: string,
	input: { paymentId: string; subscriptionId: string; signature: string },
): Promise<PaidPlanId> {
	const v = vars(env);
	if (!v.RAZORPAY_KEY_SECRET) throw new Error('Payments are not configured');
	const expected = await hmacHex(v.RAZORPAY_KEY_SECRET.trim(), `${input.paymentId}|${input.subscriptionId}`);
	if (!safeEqual(expected, input.signature)) throw new Error('Payment could not be verified');

	const { header } = authHeader(env);
	const res = await fetch(`https://api.razorpay.com/v1/subscriptions/${encodeURIComponent(input.subscriptionId)}`, { headers: { Authorization: header } });
	if (!res.ok) throw new Error('Payment could not be verified');
	const sub = (await res.json()) as { id: string; status: string; current_end?: number; notes?: { user_id?: string; plan?: string } };
	const plan = planById(env, String(sub.notes?.plan ?? ''));
	if (!plan || sub.notes?.user_id !== userId) throw new Error('Payment could not be verified');
	if (!['active', 'authenticated'].includes(sub.status)) throw new Error('Payment is still being processed');

	const periodEnd = Number(sub.current_end) > 0 ? Number(sub.current_end) * 1000 : null;
	await saveActivePlan(env, { userId, plan: plan.id, subscriptionId: sub.id, periodEnd });
	if (plan.monthlyCredits > 0) {
		await addCredits(env, { paymentId: input.paymentId, orderId: sub.id, userId, packId: 'plan:' + plan.id, credits: plan.monthlyCredits, amountPaise: Math.round(plan.priceInr * 100) });
	}
	return plan.id;
}

/** Confirms a one-time credit pack the same way: signature first, then the order is read back from Razorpay. */
export async function confirmPackPayment(
	env: Env,
	userId: string,
	input: { paymentId: string; orderId: string; signature: string },
): Promise<number> {
	const order = await verifyOrderPayment(env, input);
	const pack = getPacks(env).find((p) => p.id === order.notes?.pack_id);
	if (!pack || order.notes?.user_id !== userId) throw new Error('Payment could not be verified');
	if (order.status !== 'paid' || order.amount_paid < Math.round(pack.priceInr * 100)) throw new Error('Payment is still being processed');
	await addCredits(env, { paymentId: input.paymentId, orderId: order.id, userId, packId: pack.id, credits: pack.credits, amountPaise: order.amount_paid });
	return pack.credits;
}

// Stops renewals of one plan at the end of the period the user already paid for.
export async function cancelUserSubscription(env: Env, userId: string, planId: string): Promise<'cancelling' | 'nothing'> {
	const sub = (await getUserSubs(env, userId)).find((x) => x.plan === planId);
	if (!sub || !sub.subscriptionId) return 'nothing';
	const { header } = authHeader(env);
	const res = await fetch(`https://api.razorpay.com/v1/subscriptions/${encodeURIComponent(sub.subscriptionId)}/cancel`, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json', Authorization: header },
		body: JSON.stringify({ cancel_at_cycle_end: 1 }),
	});
	if (!res.ok) throw new Error(`Razorpay cancel failed (${res.status})`);
	await ensureTables(env);
	await env.DB.prepare("UPDATE user_subs SET status = 'cancelling', updated_at = ?3 WHERE user_id = ?1 AND plan = ?2").bind(userId, sub.plan, Date.now()).run();
	return 'cancelling';
}

export interface BillingStatus {
	plan: PlanId;
	status: UserPlan['status'];
	periodEnd: number | null;
	subscriptions: UserSub[];
	access: Record<AgentId, boolean>;
	balance: number;
	plans: PlanInfo[];
	packs: CreditPack[];
	media: MediaStatus;
	ledger: LedgerEntry[];
	canLaunch: boolean;
	/** Among the first sign-ups who get every teammate free. */
	founding: boolean;
}

export async function getBillingStatus(env: Env, userId: string): Promise<BillingStatus> {
	const [subs, balance, media, ledger, maxSites, access, founding] = await Promise.all([
		getUserSubs(env, userId),
		getPurchasedBalance(env, userId),
		getMediaStatus(env, userId),
		getLedger(env, userId, 15),
		getMaxLiveSites(env, userId),
		getAgentAccess(env, userId),
		isFoundingMember(env, userId),
	]);
	const top = subs[0];
	return {
		plan: top?.plan ?? 'free',
		status: top?.status ?? 'none',
		periodEnd: top?.periodEnd ?? null,
		subscriptions: subs,
		access,
		balance,
		plans: getPaidPlans(env),
		packs: getPacks(env),
		media,
		ledger,
		canLaunch: maxSites > 0,
		founding,
	};
}

/* ===================== monthly pictures and reels, and per-action credits ===================== */

export interface MediaStatus {
	picturesLeft: number;
	reelsLeft: number;
	picturesIncluded: number;
	reelsIncluded: number;
}

const currentPeriod = (): string => new Date().toISOString().slice(0, 7);

async function mediaAllowance(env: Env, userId: string): Promise<{ pictures: number; reels: number }> {
	let pictures = 0;
	let reels = 0;
	for (const sub of await getUserSubs(env, userId)) {
		const spec = planById(env, sub.plan);
		pictures = Math.max(pictures, spec?.pictures ?? 0);
		reels = Math.max(reels, spec?.reels ?? 0);
	}
	return { pictures, reels };
}

export async function getMediaStatus(env: Env, userId: string): Promise<MediaStatus> {
	await ensureTables(env);
	const [allowed, used] = await Promise.all([
		mediaAllowance(env, userId),
		env.DB.prepare('SELECT pictures, reels FROM media_usage WHERE user_id = ?1 AND period = ?2').bind(userId, currentPeriod()).first<{ pictures: number; reels: number }>(),
	]);
	return {
		picturesIncluded: allowed.pictures,
		reelsIncluded: allowed.reels,
		picturesLeft: Math.max(0, allowed.pictures - (used?.pictures ?? 0)),
		reelsLeft: Math.max(0, allowed.reels - (used?.reels ?? 0)),
	};
}

/** True when the month's allowance or the credit balance covers one more picture or reel. */
export async function canAffordMedia(env: Env, userId: string, kind: 'picture' | 'reel'): Promise<boolean> {
	if (await hasFullAccess(env, userId)) return true;
	const status = await getMediaStatus(env, userId);
	if ((kind === 'picture' ? status.picturesLeft : status.reelsLeft) > 0) return true;
	return (await getPurchasedBalance(env, userId)) >= (kind === 'picture' ? 10 : 40);
}

/**
 * Takes one picture or reel from the month's allowance; once it is used up the credit price applies instead.
 * Throws a message the person can read when neither is left.
 */
export async function chargeMedia(env: Env, userId: string, kind: 'picture' | 'reel'): Promise<'included' | 'credits'> {
	if (await hasFullAccess(env, userId)) return 'included';
	const status = await getMediaStatus(env, userId);
	const left = kind === 'picture' ? status.picturesLeft : status.reelsLeft;
	if (left > 0) {
		const column = kind === 'picture' ? 'pictures' : 'reels';
		await env.DB
			.prepare(`INSERT INTO media_usage (user_id, period, ${column}) VALUES (?1, ?2, 1) ON CONFLICT(user_id, period) DO UPDATE SET ${column} = ${column} + 1`)
			.bind(userId, currentPeriod())
			.run();
		return 'included';
	}
	const cost = kind === 'picture' ? 10 : 40;
	if (!(await trySpendPurchased(env, userId, cost, kind === 'picture' ? 'Extra picture posted' : 'Extra reel posted'))) {
		throw new Error(`Your monthly ${kind}s are used up and you need ${cost} credits for another. Top up to continue.`);
	}
	return 'credits';
}

const AD_PACK_COST = CREDIT_COSTS.find((c) => c.id === 'john-ads')?.credits ?? 15;

/** True when the balance covers one ad pack. */
export async function canAffordAdPack(env: Env, userId: string): Promise<boolean> {
	if (await hasFullAccess(env, userId)) return true;
	return (await getPurchasedBalance(env, userId)) >= AD_PACK_COST;
}

/** Takes the price of one ad pack once it has been written. */
export async function chargeAdPack(env: Env, userId: string): Promise<void> {
	if (await hasFullAccess(env, userId)) return;
	if (!(await trySpendPurchased(env, userId, AD_PACK_COST, 'John wrote an ad pack'))) {
		throw new Error(`John needs ${AD_PACK_COST} credits to write an ad pack. Top up to continue.`);
	}
}

/** One credit for one customer reply. Returns false when the owner has no credits left. */
export async function chargeReply(env: Env, ownerId: string, who: 'Maria' | 'Anni'): Promise<boolean> {
	if (await hasFullAccess(env, ownerId)) return true;
	return trySpendPurchased(env, ownerId, 1, `${who} answered a customer`);
}

/* ===================== webhook ===================== */

async function signatureValid(body: string, signature: string, secret: string): Promise<boolean> {
	const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
	const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(body));
	const expected = [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('');
	if (expected.length !== signature.length) return false;
	let diff = 0;
	for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ signature.charCodeAt(i);
	return diff === 0;
}

const ENDING_EVENTS = ['subscription.cancelled', 'subscription.halted', 'subscription.completed', 'subscription.expired'];

// Razorpay calls this after payments and subscription changes. It must run before the app's CSRF check.
export async function handleRazorpayWebhook(env: Env, request: Request): Promise<Response> {
	const secret = vars(env).RAZORPAY_WEBHOOK_SECRET;
	if (!secret) return new Response('not configured', { status: 503 });

	const body = await request.text();
	const signature = request.headers.get('x-razorpay-signature') || '';
	if (!(await signatureValid(body, signature, secret))) return new Response('bad signature', { status: 400 });

	try {
		const event = JSON.parse(body);
		const type: string = event.event;

		// one-time credit packs
		if (type === 'payment.captured') {
			const pay = event.payload?.payment?.entity;
			// a domain bought from the website builder: finish the registration if the browser did not
			if (pay?.notes?.kind === 'domain' && pay?.order_id && pay?.id) {
				const { completePaidDomain } = await import('../domains/registrar');
				await completePaidDomain(env, { orderId: String(pay.order_id), paymentId: String(pay.id), amountPaise: Number(pay.amount) || 0 });
				return new Response('ok', { status: 200 });
			}
			const credits = Number(pay?.notes?.credits);
			if (!pay?.id || !pay?.notes?.user_id || !Number.isInteger(credits) || credits <= 0 || credits > 100000) {
				return new Response('ignored', { status: 200 }); // e.g. a subscription payment: handled below
			}
			await addCredits(env, {
				paymentId: pay.id,
				orderId: pay.order_id ?? '',
				userId: pay.notes.user_id,
				packId: String(pay.notes.pack_id ?? ''),
				credits,
				amountPaise: Number(pay.amount) || 0,
			});
			return new Response('ok', { status: 200 });
		}

		// subscriptions: switch the plan on, and add the month's credits once per payment
		if (type === 'subscription.activated' || type === 'subscription.charged') {
			const sub = event.payload?.subscription?.entity;
			const userId = sub?.notes?.user_id;
			const planId = sub?.notes?.plan;
			const plan = planById(env, String(planId));
			if (!sub?.id || !userId || !plan) return new Response('ignored', { status: 200 });
			const periodEnd = Number(sub.current_end) > 0 ? Number(sub.current_end) * 1000 : null;
			await saveActivePlan(env, { userId, plan: plan.id, subscriptionId: sub.id, periodEnd });
			if (type === 'subscription.charged') {
				const pay = event.payload?.payment?.entity;
				if (pay?.id && plan.monthlyCredits > 0) {
					await addCredits(env, {
						paymentId: pay.id,
						orderId: sub.id,
						userId,
						packId: 'plan:' + plan.id,
						credits: plan.monthlyCredits,
						amountPaise: Number(pay.amount) || 0,
					});
				}
			}
			return new Response('ok', { status: 200 });
		}

		// subscriptions ending: back to the free plan (credits already paid for stay)
		if (ENDING_EVENTS.includes(type)) {
			const sub = event.payload?.subscription?.entity;
			if (sub?.id) await endPlanBySubscription(env, sub.id);
			return new Response('ok', { status: 200 });
		}

		return new Response('ignored', { status: 200 });
	} catch (e) {
		console.error('razorpay webhook failed', e);
		return new Response('error', { status: 500 }); // Razorpay will retry
	}
}
