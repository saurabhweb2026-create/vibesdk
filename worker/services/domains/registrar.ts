// Domains bought inside AlwaysBro. The registration is made in the customer's own name, paid for first
// (or free for the first year on a paid plan), then pointed at their website with no DNS work.
import { getOwnedSite } from '../troop/troopStore';
import { getUserTier, createOneTimeOrder, verifyOrderPayment, refundPayment } from '../credits/purchasedCredits';
import { attachPurchasedDomain, cf } from './customDomains';

type Vars = Record<string, string | undefined>;
const vars = (env: Env) => env as unknown as Vars;

/* ===================== pricing ===================== */

// Endings the domain service cannot register, or that need a local presence we do not offer yet.
const UNSUPPORTED_ENDINGS = ['in', 'co.in', 'net.in', 'org.in', 'firm.in', 'gen.in', 'ind.in'];
const DEFAULT_USD_INR = 90;
const DEFAULT_MARGIN_INR = 350;
const DEFAULT_FREE_MAX_USD = 15;

function numVar(env: Env, name: string, fallback: number): number {
	const n = Number(vars(env)[name]);
	return Number.isFinite(n) && n > 0 ? n : fallback;
}

/** Cost in rupees plus a fixed margin, rounded up to a price ending in 99 (a .com lands near Rs 1,299). */
export function priceInr(env: Env, costUsd: number): number {
	const raw = costUsd * numVar(env, 'DOMAIN_USD_INR', DEFAULT_USD_INR) + numVar(env, 'DOMAIN_MARGIN_INR', DEFAULT_MARGIN_INR);
	return Math.ceil(raw / 100) * 100 - 1;
}

function endingOf(domain: string): string {
	const parts = domain.split('.');
	return parts.length > 2 && parts[parts.length - 2].length <= 3 ? parts.slice(-2).join('.') : parts[parts.length - 1];
}

const DOMAIN_PATTERN = /^(?=.{4,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/;

export function normalizeDomain(input: string): string {
	return input.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/[/?#].*$/, '');
}

/* ===================== practice mode (test copy only) ===================== */

/**
 * DOMAIN_PRACTICE=true lets the whole buying flow be clicked through with made-up availability and no real
 * registration. It only works on a copy that names its own Worker in DOMAIN_WORKER_NAME, so never on the live site.
 */
export function isPracticeMode(env: Env): boolean {
	const v = vars(env);
	return v.DOMAIN_PRACTICE === 'true' && !!v.DOMAIN_WORKER_NAME && v.DOMAIN_WORKER_NAME !== 'monkeytrooprs-v2';
}

// Typical first-year and renewal costs in dollars, so practice prices look like real ones.
const PRACTICE_COSTS: Record<string, [number, number]> = { com: [10.44, 10.44], net: [11.84, 11.84], shop: [1.99, 32.0], online: [0.99, 29.0], store: [1.49, 45.0], in: [8.0, 8.0] };
const PRACTICE_TAKEN = /^(google|amazon|facebook|flipkart|swiggy|zomato|apple|test)$/;

function practiceDomains(names: string[]): ServiceDomain[] {
	return names.map((name): ServiceDomain => {
		const [base, ...rest] = name.split('.');
		const cost = PRACTICE_COSTS[rest.join('.')] ?? [12, 12];
		return { name, registrable: !PRACTICE_TAKEN.test(base), tier: 'standard', pricing: { currency: 'USD', registration_cost: cost[0], renewal_cost: cost[1] } };
	});
}

function practiceSearch(q: string): ServiceDomain[] {
	const base = q.replace(/\.[a-z.]+$/, '').replace(/[^a-z0-9-]/g, '').slice(0, 40) || 'mybusiness';
	return practiceDomains(Object.keys(PRACTICE_COSTS).map((end) => `${base}.${end}`));
}

/* ===================== domain service calls ===================== */

interface ServiceDomain {
	name: string;
	registrable: boolean;
	tier?: 'standard' | 'premium';
	pricing?: { currency: string; registration_cost: string | number; renewal_cost: string | number };
	reason?: string;
}

interface WorkflowStatus {
	completed: boolean;
	state: 'pending' | 'in_progress' | 'action_required' | 'blocked' | 'succeeded' | 'failed';
	error?: { code?: string; message?: string } | null;
	links?: { self?: string };
}

function accountPath(env: Env, path: string): string {
	const account = (env.CLOUDFLARE_ACCOUNT_ID ?? '').trim();
	if (!account || !(env.CLOUDFLARE_API_TOKEN ?? '').trim()) throw new Error('Buying domains is not switched on yet');
	return `/accounts/${account}/registrar${path}`;
}

export interface DomainOffer {
	domain: string;
	available: boolean;
	priceInr: number | null;
	renewalInr: number | null;
	free: boolean;
	note: string;
}

function toOffer(env: Env, d: ServiceDomain, freeEligible: boolean): DomainOffer {
	const domain = d.name.toLowerCase();
	if (UNSUPPORTED_ENDINGS.includes(endingOf(domain))) {
		return { domain, available: false, priceInr: null, renewalInr: null, free: false, note: `.${endingOf(domain)} domains are coming soon` };
	}
	if (!d.registrable) return { domain, available: false, priceInr: null, renewalInr: null, free: false, note: 'Already taken' };
	if (d.tier === 'premium') return { domain, available: false, priceInr: null, renewalInr: null, free: false, note: 'Premium name, not sold here' };
	if (!d.pricing || d.pricing.currency !== 'USD') return { domain, available: false, priceInr: null, renewalInr: null, free: false, note: 'Not available right now' };
	const cost = Number(d.pricing.registration_cost);
	const renewal = Number(d.pricing.renewal_cost);
	if (!Number.isFinite(cost) || !Number.isFinite(renewal)) return { domain, available: false, priceInr: null, renewalInr: null, free: false, note: 'Not available right now' };
	const free = freeEligible && cost <= numVar(env, 'DOMAIN_FREE_MAX_USD', DEFAULT_FREE_MAX_USD);
	return {
		domain,
		available: true,
		priceInr: priceInr(env, cost),
		renewalInr: priceInr(env, renewal),
		free,
		note: free ? 'Free for the first year' : 'Available',
	};
}

/* ===================== storage ===================== */

export type DomainOrderStatus = 'awaiting_payment' | 'registering' | 'succeeded' | 'failed' | 'refunded';

interface DomainRow {
	domain: string;
	user_id: string;
	app_id: string;
	status: DomainOrderStatus;
	free: number;
	price_inr: number;
	renewal_inr: number;
	order_id: string | null;
	payment_id: string | null;
	contact: string;
	status_link: string | null;
	error: string | null;
	expires_at: number | null;
	created_at: number;
}

let tablesReady = false;
async function ensureTables(env: Env): Promise<void> {
	if (tablesReady) return;
	await env.DB.batch([
		env.DB.prepare(
			'CREATE TABLE IF NOT EXISTS user_domains (domain TEXT PRIMARY KEY, user_id TEXT NOT NULL, app_id TEXT NOT NULL, status TEXT NOT NULL, free INTEGER NOT NULL DEFAULT 0, price_inr INTEGER NOT NULL, renewal_inr INTEGER NOT NULL, order_id TEXT, payment_id TEXT, contact TEXT NOT NULL, status_link TEXT, error TEXT, expires_at INTEGER, reminded INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL)',
		),
		env.DB.prepare('CREATE INDEX IF NOT EXISTS user_domains_user ON user_domains (user_id)'),
		env.DB.prepare('CREATE UNIQUE INDEX IF NOT EXISTS user_domains_order ON user_domains (order_id)'),
	]);
	tablesReady = true;
}

export interface OwnedDomain {
	domain: string;
	appId: string;
	status: DomainOrderStatus;
	free: boolean;
	renewalInr: number;
	expiresAt: number | null;
	error: string | null;
}

const toOwned = (r: DomainRow): OwnedDomain => ({
	domain: r.domain,
	appId: r.app_id,
	status: r.status,
	free: r.free === 1,
	renewalInr: r.renewal_inr,
	expiresAt: r.expires_at,
	error: r.error,
});

/** True when the user can still take their one free first-year domain. */
async function freeYearAvailable(env: Env, userId: string): Promise<boolean> {
	const tier = await getUserTier(env, userId);
	if (tier === 'free') return false;
	await ensureTables(env);
	const used = await env.DB
		.prepare("SELECT 1 AS x FROM user_domains WHERE user_id = ?1 AND free = 1 AND status IN ('registering', 'succeeded')")
		.bind(userId)
		.first<{ x: number }>();
	return !used;
}

/* ===================== search and check ===================== */

export async function searchDomains(env: Env, userId: string, query: string): Promise<{ offers: DomainOffer[]; freeYear: boolean; practice: boolean }> {
	const q = query.trim().toLowerCase().replace(/[^a-z0-9.\- ]/g, '').slice(0, 63);
	if (q.length < 2) throw new Error('Type at least two letters of the name you want');
	const freeYear = await freeYearAvailable(env, userId);
	const practice = isPracticeMode(env);
	const found = practice ? { domains: practiceSearch(q) } : await cf<{ domains: ServiceDomain[] }>(env, accountPath(env, `/domain-search?q=${encodeURIComponent(q)}&limit=12`));
	const offers = found.domains.map((d) => toOffer(env, d, freeYear));
	offers.sort((a, b) => Number(b.available) - Number(a.available));
	return { offers, freeYear, practice };
}

async function checkDomain(env: Env, domain: string, freeEligible: boolean): Promise<DomainOffer> {
	if (isPracticeMode(env)) return toOffer(env, practiceDomains([domain])[0], freeEligible);
	const res = await cf<{ domains: ServiceDomain[] }>(env, accountPath(env, '/domain-check'), {
		method: 'POST',
		body: JSON.stringify({ domains: [domain] }),
	});
	const d = res.domains.find((x) => x.name.toLowerCase() === domain);
	if (!d) throw new Error('That domain could not be checked. Please try again.');
	return toOffer(env, d, freeEligible);
}

/* ===================== buying ===================== */

export interface RegistrantContact {
	name: string;
	organization?: string;
	email: string;
	phone: string;
	street: string;
	city: string;
	state: string;
	postalCode: string;
}

/** Checks the owner's details; the domain is registered in this name. */
export function cleanContact(input: Partial<RegistrantContact>): RegistrantContact {
	const s = (v: unknown, max: number) => String(v ?? '').trim().replace(/\s+/g, ' ').slice(0, max);
	const c: RegistrantContact = {
		name: s(input.name, 100),
		organization: s(input.organization, 100) || undefined,
		email: s(input.email, 254).toLowerCase(),
		phone: s(input.phone, 20).replace(/[\s()-]/g, ''),
		street: s(input.street, 200),
		city: s(input.city, 80),
		state: s(input.state, 80),
		postalCode: s(input.postalCode, 6),
	};
	if (c.name.length < 3) throw new Error('Enter the full name the domain should be registered to');
	if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c.email)) throw new Error('Enter a valid email address');
	const digits = c.phone.replace(/^\+?91/, '');
	if (!/^[6-9]\d{9}$/.test(digits)) throw new Error('Enter a 10-digit Indian mobile number');
	c.phone = `+91.${digits}`;
	if (c.street.length < 5) throw new Error('Enter the street address');
	if (c.city.length < 2) throw new Error('Enter the city');
	if (c.state.length < 2) throw new Error('Enter the state');
	if (!/^[1-9]\d{5}$/.test(c.postalCode)) throw new Error('Enter a 6-digit PIN code');
	return c;
}

export type BuyResult =
	| { kind: 'pay'; orderId: string; amount: number; currency: string; keyId: string; domain: string }
	| { kind: 'done'; domain: OwnedDomain };

/** Starts buying a domain for one of the user's websites: a payment window, or the free first year at once. */
export async function startDomainPurchase(
	env: Env,
	userId: string,
	input: { appId: string; domain: string; contact: Partial<RegistrantContact> },
): Promise<BuyResult> {
	const domain = normalizeDomain(input.domain);
	if (!DOMAIN_PATTERN.test(domain)) throw new Error('Choose a domain from the search results');
	if (!(await getOwnedSite(env, userId, input.appId))) throw new Error('Website not found');
	const contact = cleanContact(input.contact);
	await ensureTables(env);

	const existing = await env.DB.prepare('SELECT * FROM user_domains WHERE domain = ?1').bind(domain).first<DomainRow>();
	if (existing && existing.status !== 'failed' && existing.status !== 'refunded') {
		if (existing.user_id !== userId) throw new Error('That domain is no longer available');
		if (existing.status !== 'awaiting_payment') throw new Error('You already own this domain');
	}

	const offer = await checkDomain(env, domain, await freeYearAvailable(env, userId));
	if (!offer.available || offer.priceInr === null || offer.renewalInr === null) throw new Error(`${domain}: ${offer.note}`);

	const now = Date.now();
	const save = (orderId: string | null, status: DomainOrderStatus) =>
		env.DB.prepare(
			'INSERT OR REPLACE INTO user_domains (domain, user_id, app_id, status, free, price_inr, renewal_inr, order_id, payment_id, contact, status_link, error, expires_at, reminded, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, NULL, ?9, NULL, NULL, NULL, 0, ?10, ?10)',
		)
			.bind(domain, userId, input.appId, status, offer.free ? 1 : 0, offer.priceInr, offer.renewalInr, orderId, JSON.stringify(contact), now)
			.run();

	if (offer.free) {
		await save(null, 'registering');
		return { kind: 'done', domain: await registerNow(env, domain) };
	}

	if (isPracticeMode(env) && !(vars(env).RAZORPAY_KEY_ID ?? '').trim().startsWith('rzp_test_')) {
		await save(null, 'registering');
		return { kind: 'done', domain: await registerNow(env, domain) };
	}

	const order = await createOneTimeOrder(env, {
		amountInr: offer.priceInr,
		receipt: `dm_${now}`,
		notes: { kind: 'domain', user_id: userId, domain },
	});
	await save(order.orderId, 'awaiting_payment');
	return { kind: 'pay', orderId: order.orderId, amount: order.amount, currency: order.currency, keyId: order.keyId, domain };
}

/** Called by the browser after the payment window succeeds. */
export async function confirmDomainPayment(
	env: Env,
	userId: string,
	input: { paymentId: string; orderId: string; signature: string },
): Promise<OwnedDomain> {
	const order = await verifyOrderPayment(env, input);
	if (order.notes?.kind !== 'domain' || order.notes?.user_id !== userId) throw new Error('Payment could not be verified');
	if (order.status !== 'paid') throw new Error('Payment is still being processed');
	return completePaidDomain(env, { orderId: order.id, paymentId: input.paymentId, amountPaise: order.amount_paid });
}

/**
 * Registers a paid domain exactly once, whether the browser or the payment webhook arrives first.
 * If the registration fails the payment is refunded, since nothing was bought.
 */
export async function completePaidDomain(env: Env, input: { orderId: string; paymentId: string; amountPaise: number }): Promise<OwnedDomain> {
	await ensureTables(env);
	const row = await env.DB.prepare('SELECT * FROM user_domains WHERE order_id = ?1').bind(input.orderId).first<DomainRow>();
	if (!row) throw new Error('Domain order not found');
	if (row.status !== 'awaiting_payment') return refreshDomain(env, row);
	if (input.amountPaise < row.price_inr * 100) throw new Error('Payment amount does not match the domain price');
	const claimed = await env.DB
		.prepare("UPDATE user_domains SET status = 'registering', payment_id = ?1, updated_at = ?2 WHERE order_id = ?3 AND status = 'awaiting_payment' RETURNING domain")
		.bind(input.paymentId, Date.now(), input.orderId)
		.first<{ domain: string }>();
	if (!claimed) {
		const again = await env.DB.prepare('SELECT * FROM user_domains WHERE order_id = ?1').bind(input.orderId).first<DomainRow>();
		return again ? toOwned(again) : toOwned(row);
	}
	return registerNow(env, row.domain);
}

async function registerNow(env: Env, domain: string): Promise<OwnedDomain> {
	const row = await env.DB.prepare('SELECT * FROM user_domains WHERE domain = ?1').bind(domain).first<DomainRow>();
	if (!row) throw new Error('Domain order not found');
	if (isPracticeMode(env)) {
		const expiresAt = Date.now() + 365 * 86_400_000;
		await attachPurchasedDomain(env, row.user_id, row.app_id, row.domain);
		await env.DB.prepare("UPDATE user_domains SET status = 'succeeded', error = NULL, expires_at = ?1, updated_at = ?2 WHERE domain = ?3").bind(expiresAt, Date.now(), row.domain).run();
		return { ...toOwned(row), status: 'succeeded', error: null, expiresAt };
	}
	const c = JSON.parse(row.contact) as RegistrantContact;
	try {
		const status = await cf<WorkflowStatus>(env, accountPath(env, '/registrations'), {
			method: 'POST',
			headers: { Prefer: 'respond-async' },
			body: JSON.stringify({
				domain_name: domain,
				years: 1,
				auto_renew: false,
				privacy_mode: 'redaction',
				contacts: {
					registrant: {
						email: c.email,
						phone: c.phone,
						postal_info: {
							name: c.name,
							...(c.organization ? { organization: c.organization } : {}),
							address: { street: c.street, city: c.city, state: c.state, postal_code: c.postalCode, country_code: 'IN' },
						},
					},
				},
			}),
		});
		return applyStatus(env, row, status);
	} catch (error) {
		return markFailed(env, row, error instanceof Error ? error.message : 'Registration failed');
	}
}

async function markFailed(env: Env, row: DomainRow, reason: string): Promise<OwnedDomain> {
	console.error('Domain registration failed', row.domain, reason);
	let status: DomainOrderStatus = 'failed';
	if (row.payment_id && (await refundPayment(env, row.payment_id, { domain: row.domain, reason: 'registration failed' }))) status = 'refunded';
	const note = status === 'refunded'
		? 'We could not register this domain, so your payment has been refunded. It reaches your account in 5 to 7 working days.'
		: 'We could not register this domain. Our team has been told and will sort it out.';
	await env.DB.prepare('UPDATE user_domains SET status = ?1, error = ?2, updated_at = ?3 WHERE domain = ?4').bind(status, note, Date.now(), row.domain).run();
	return { ...toOwned(row), status, error: note };
}

async function applyStatus(env: Env, row: DomainRow, status: WorkflowStatus): Promise<OwnedDomain> {
	if (status.state === 'succeeded') {
		await connectToWebsite(env, row);
		const expiresAt = await readExpiry(env, row.domain);
		await env.DB.prepare("UPDATE user_domains SET status = 'succeeded', error = NULL, status_link = NULL, expires_at = ?1, updated_at = ?2 WHERE domain = ?3").bind(expiresAt, Date.now(), row.domain).run();
		return { ...toOwned(row), status: 'succeeded', error: null, expiresAt };
	}
	if (status.state === 'failed' || status.state === 'blocked') return markFailed(env, row, status.error?.message ?? status.state);
	const link = status.links?.self ?? null;
	const note = status.state === 'action_required' ? 'Our team is finishing a check with the domain registry. This can take up to a day.' : null;
	await env.DB.prepare('UPDATE user_domains SET status_link = ?1, error = ?2, updated_at = ?3 WHERE domain = ?4').bind(link, note, Date.now(), row.domain).run();
	return { ...toOwned(row), status: 'registering', error: note };
}

async function readExpiry(env: Env, domain: string): Promise<number | null> {
	try {
		const reg = await cf<{ expires_at?: string }>(env, accountPath(env, `/registrations/${encodeURIComponent(domain)}`));
		const t = reg.expires_at ? Date.parse(reg.expires_at) : NaN;
		return Number.isFinite(t) ? t : Date.now() + 365 * 86_400_000;
	} catch {
		return Date.now() + 365 * 86_400_000;
	}
}

/** Serves the new domain and its www from the website, on the same zone the registration created. */
async function connectToWebsite(env: Env, row: DomainRow): Promise<void> {
	const service = vars(env).DOMAIN_WORKER_NAME || 'monkeytrooprs-v2';
	const zones = await cf<Array<{ id: string }>>(env, `/zones?name=${encodeURIComponent(row.domain)}`);
	const zoneId = zones[0]?.id;
	if (zoneId) {
		for (const hostname of [row.domain, `www.${row.domain}`]) {
			try {
				await cf<unknown>(env, `/accounts/${env.CLOUDFLARE_ACCOUNT_ID}/workers/domains`, {
					method: 'PUT',
					body: JSON.stringify({ hostname, service, zone_id: zoneId, environment: 'production' }),
				});
			} catch (error) {
				console.error('Could not point the domain at the website', hostname, error);
			}
		}
	} else {
		console.error('Zone for the new domain was not found', row.domain);
	}
	await attachPurchasedDomain(env, row.user_id, row.app_id, row.domain);
}

/** Re-reads a registration that was still running. */
async function refreshDomain(env: Env, row: DomainRow): Promise<OwnedDomain> {
	if (row.status !== 'registering' || !row.status_link) return toOwned(row);
	try {
		const path = row.status_link.replace(/^https:\/\/api\.cloudflare\.com\/client\/v4/, '');
		return applyStatus(env, row, await cf<WorkflowStatus>(env, path));
	} catch (error) {
		console.error('Domain status check failed', row.domain, error);
		return toOwned(row);
	}
}

export async function listUserDomains(env: Env, userId: string): Promise<OwnedDomain[]> {
	await ensureTables(env);
	const { results } = await env.DB
		.prepare("SELECT * FROM user_domains WHERE user_id = ?1 AND status != 'awaiting_payment' ORDER BY created_at DESC")
		.bind(userId)
		.all<DomainRow>();
	return Promise.all(results.map((r) => refreshDomain(env, r)));
}

/* ===================== renewal reminders ===================== */

interface MailBinding {
	send(message: { to: string; from: { email: string; name: string }; subject: string; text: string; html: string }): Promise<unknown>;
}

const DAY_MS = 86_400_000;

/** Emails owners 30 and 7 days before a domain expires. Runs from the daily schedule. */
export async function sendDomainRenewalReminders(env: Env): Promise<void> {
	const mail = (env as unknown as { EMAIL?: MailBinding }).EMAIL;
	if (!mail) return;
	try {
		await ensureTables(env);
		const now = Date.now();
		const { results } = await env.DB
			.prepare(
				"SELECT d.domain, d.renewal_inr, d.expires_at, d.reminded, u.email FROM user_domains d JOIN users u ON u.id = d.user_id WHERE d.status = 'succeeded' AND d.expires_at IS NOT NULL AND d.expires_at < ?1",
			)
			.bind(now + 30 * DAY_MS)
			.all<{ domain: string; renewal_inr: number; expires_at: number; reminded: number; email: string | null }>();
		for (const r of results) {
			const daysLeft = Math.ceil((r.expires_at - now) / DAY_MS);
			const stage = daysLeft <= 7 ? 2 : 1;
			if (!r.email || r.reminded >= stage || daysLeft < 0) continue;
			const when = new Date(r.expires_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
			const price = `Rs ${r.renewal_inr.toLocaleString('en-IN')}`;
			await mail.send({
				to: r.email,
				from: { email: 'noreply@alwaysbro.com', name: 'AlwaysBro' },
				subject: `${r.domain} renews on ${when}`,
				text: `Your domain ${r.domain} is paid up to ${when}. Renewing it for another year costs ${price}. Reply to this email or open https://alwaysbro.com to renew, so your website stays online.`,
				html: `<p>Your domain <b>${r.domain}</b> is paid up to <b>${when}</b>.</p><p>Renewing it for another year costs <b>${price}</b>. Reply to this email or open <a href="https://alwaysbro.com">AlwaysBro</a> to renew, so your website stays online.</p>`,
			});
			await env.DB.prepare('UPDATE user_domains SET reminded = ?1 WHERE domain = ?2').bind(stage, r.domain).run();
		}
	} catch (error) {
		console.error('Domain renewal reminders failed', error);
	}
}
