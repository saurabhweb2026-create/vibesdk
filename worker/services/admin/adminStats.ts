// Owner-only numbers for the admin dashboard. Everything is read-only; nothing here changes a user.

import { buildSpacePreviewPath, getPreviewDomain, isSeparatePreviewDomain } from '../../utils/urls';
import { signSpacePreviewToken } from '../../utils/spacePreviewToken';

const DEFAULT_ADMINS = 'coolsaurabhjha@gmail.com,saurabhjhacs@gmail.com';

const DAY = 86_400;
const nowSec = (): number => Math.floor(Date.now() / 1000);

export async function isAdmin(env: Env, userId: string): Promise<boolean> {
	const allowed = ((env as unknown as Record<string, string | undefined>).ADMIN_EMAILS || DEFAULT_ADMINS)
		.split(',')
		.map((e) => e.trim().toLowerCase())
		.filter(Boolean);
	const row = await env.DB.prepare('SELECT email, email_verified AS verified, is_suspended AS suspended FROM users WHERE id = ?1').bind(userId).first<{ email: string; verified: number; suspended: number }>();
	return !!row && row.verified === 1 && row.suspended !== 1 && allowed.includes(row.email.toLowerCase());
}

const DEFAULT_TEST_TEAM = 'testteam@alwaysbro.com';
let fullAccessReady = false;

/** The shared testing-team login: every teammate and no limits, but no admin panel. */
export async function isTestAccount(env: Env, userId: string): Promise<boolean> {
	const allowed = ((env as unknown as Record<string, string | undefined>).TEST_TEAM_EMAILS || DEFAULT_TEST_TEAM)
		.split(',')
		.map((e) => e.trim().toLowerCase())
		.filter(Boolean);
	const row = await env.DB.prepare('SELECT email, email_verified AS verified, is_suspended AS suspended FROM users WHERE id = ?1').bind(userId).first<{ email: string; verified: number; suspended: number }>();
	if (!row || row.verified !== 1 || row.suspended === 1) return false;
	if (allowed.includes(row.email.toLowerCase())) return true;
	// Accounts the owner grants full access to by id, kept in the database so no address sits in the code.
	if (!fullAccessReady) {
		await env.DB.batch([
			env.DB.prepare('CREATE TABLE IF NOT EXISTS full_access_accounts (user_id TEXT PRIMARY KEY)'),
			env.DB.prepare('CREATE TABLE IF NOT EXISTS full_access_emails (email TEXT PRIMARY KEY)'),
		]);
		fullAccessReady = true;
	}
	// An address can be granted before its owner has signed in; it applies once the email is verified.
	return !!(await env.DB
		.prepare('SELECT 1 AS ok WHERE EXISTS (SELECT 1 FROM full_access_accounts WHERE user_id = ?1) OR EXISTS (SELECT 1 FROM full_access_emails WHERE email = ?2)')
		.bind(userId, row.email.toLowerCase())
		.first());
}

export interface AdminOverview {
	users: { total: number; today: number; week: number; active24h: number; active7d: number };
	plans: Array<{ plan: string; count: number }>;
	revenue: { subscriptionsInr: number; topUpsInr: number };
	sites: { total: number; public: number };
	meta: { connected: number };
	creditsUsed: number;
	/** Of the accounts old enough, how many were active again at least this many days after signing up. */
	returns: Array<{ day: number; eligible: number; returned: number }>;
}

const RETURN_DAYS = [1, 7, 30];

async function count(env: Env, sql: string, ...binds: unknown[]): Promise<number> {
	const row = await env.DB.prepare(sql).bind(...binds).first<{ n: number }>();
	return row?.n ?? 0;
}

export async function getOverview(env: Env): Promise<AdminOverview> {
	const now = nowSec();
	const safe = async (run: () => Promise<number>): Promise<number> => {
		try {
			return await run();
		} catch {
			return 0; // a table that has not been created yet simply counts as zero
		}
	};
	const [total, today, week, active24h, active7d, sitesTotal, sitesPublic, metaConnected, sub, top, used] = await Promise.all([
		count(env, 'SELECT COUNT(*) AS n FROM users WHERE deleted_at IS NULL'),
		count(env, 'SELECT COUNT(*) AS n FROM users WHERE created_at >= ?1', now - DAY),
		count(env, 'SELECT COUNT(*) AS n FROM users WHERE created_at >= ?1', now - 7 * DAY),
		count(env, 'SELECT COUNT(*) AS n FROM users WHERE last_active_at >= ?1', now - DAY),
		count(env, 'SELECT COUNT(*) AS n FROM users WHERE last_active_at >= ?1', now - 7 * DAY),
		count(env, 'SELECT COUNT(*) AS n FROM apps'),
		count(env, "SELECT COUNT(*) AS n FROM apps WHERE visibility = 'public'"),
		safe(() => count(env, 'SELECT COUNT(*) AS n FROM meta_connections')),
		safe(() => count(env, "SELECT COALESCE(SUM(amount_paise),0) AS n FROM credit_payments WHERE pack_id LIKE 'plan:%'")),
		safe(() => count(env, "SELECT COALESCE(SUM(amount_paise),0) AS n FROM credit_payments WHERE pack_id NOT LIKE 'plan:%'")),
		safe(() => count(env, 'SELECT COALESCE(-SUM(delta),0) AS n FROM credit_ledger WHERE delta < 0')),
	]);
	const returns = await Promise.all(
		RETURN_DAYS.map(async (day) => ({
			day,
			eligible: await count(env, 'SELECT COUNT(*) AS n FROM users WHERE deleted_at IS NULL AND created_at <= ?1', now - day * DAY),
			returned: await count(env, 'SELECT COUNT(*) AS n FROM users WHERE deleted_at IS NULL AND created_at <= ?1 AND last_active_at >= created_at + ?2', now - day * DAY, day * DAY),
		})),
	);
	let plans: Array<{ plan: string; count: number }> = [];
	try {
		const { results } = await env.DB.prepare("SELECT plan, COUNT(*) AS count FROM user_subs WHERE status IN ('active','cancelling') GROUP BY plan").all<{ plan: string; count: number }>();
		plans = results;
	} catch {
		plans = [];
	}
	return {
		users: { total, today, week, active24h, active7d },
		plans,
		revenue: { subscriptionsInr: Math.round(sub / 100), topUpsInr: Math.round(top / 100) },
		sites: { total: sitesTotal, public: sitesPublic },
		meta: { connected: metaConnected },
		creditsUsed: used,
		returns,
	};
}

export interface AdminUserRow {
	id: string;
	email: string;
	name: string;
	provider: string;
	verified: boolean;
	createdAt: number;
	lastActiveAt: number | null;
	sites: number;
	plans: string[];
	credits: number;
}

export async function listUsers(env: Env, query: string, offset: number): Promise<{ users: AdminUserRow[]; total: number }> {
	const like = `%${query.replace(/[%_]/g, '').trim().toLowerCase()}%`;
	const where = query.trim() ? "WHERE deleted_at IS NULL AND (lower(email) LIKE ?1 OR lower(display_name) LIKE ?1)" : 'WHERE deleted_at IS NULL AND ?1 IS NOT NULL';
	const bind = query.trim() ? like : '1';
	const total = await count(env, `SELECT COUNT(*) AS n FROM users ${where}`, bind);
	const { results } = await env.DB
		.prepare(
			`SELECT id, email, display_name AS name, provider, email_verified AS verified, created_at AS createdAt, COALESCE((SELECT MAX(last_activity) FROM sessions s WHERE s.user_id = users.id), last_active_at) AS lastActiveAt,
				(SELECT COUNT(*) FROM apps a WHERE a.user_id = users.id) AS sites
			 FROM users ${where} ORDER BY COALESCE(last_active_at, created_at) DESC LIMIT 50 OFFSET ?2`,
		)
		.bind(bind, offset)
		.all<{ id: string; email: string; name: string; provider: string; verified: number; createdAt: number; lastActiveAt: number | null; sites: number }>();

	const ids = results.map((r) => r.id);
	const plans = new Map<string, string[]>();
	const credits = new Map<string, number>();
	if (ids.length > 0) {
		const marks = ids.map((_, i) => `?${i + 1}`).join(',');
		try {
			const subs = await env.DB.prepare(`SELECT user_id, plan FROM user_subs WHERE status IN ('active','cancelling') AND user_id IN (${marks})`).bind(...ids).all<{ user_id: string; plan: string }>();
			for (const s of subs.results) plans.set(s.user_id, [...(plans.get(s.user_id) ?? []), s.plan]);
			const bal = await env.DB.prepare(`SELECT user_id, balance FROM credit_balances WHERE user_id IN (${marks})`).bind(...ids).all<{ user_id: string; balance: number }>();
			for (const b of bal.results) credits.set(b.user_id, b.balance);
		} catch {
			// billing tables appear with the first payment; until then everyone is on the free plan
		}
	}
	return {
		total,
		users: results.map((r) => ({
			id: r.id,
			email: r.email,
			name: r.name,
			provider: r.provider,
			verified: r.verified === 1,
			createdAt: r.createdAt,
			lastActiveAt: r.lastActiveAt,
			sites: r.sites,
			plans: plans.get(r.id) ?? [],
			credits: credits.get(r.id) ?? 0,
		})),
	};
}

export interface AdminUserDetail {
	user: AdminUserRow;
	apps: Array<{ id: string; title: string; visibility: string; createdAt: number }>;
	logins: Array<{ at: number; device: string; lastSeen: number | null }>;
	ledger: Array<{ delta: number; reason: string; at: number }>;
	posts: number;
	chats: number;
}

export async function getUserDetail(env: Env, userId: string): Promise<AdminUserDetail | null> {
	const base = await findUser(env, userId);
	if (!base) return null;
	try {
		const subs = await env.DB.prepare("SELECT plan FROM user_subs WHERE user_id = ?1 AND status IN ('active','cancelling')").bind(userId).all<{ plan: string }>();
		base.plans = subs.results.map((r) => r.plan);
		base.credits = (await env.DB.prepare('SELECT balance FROM credit_balances WHERE user_id = ?1').bind(userId).first<{ balance: number }>())?.balance ?? 0;
	} catch {
		// billing tables appear with the first payment
	}
	const [apps, logins] = await Promise.all([
		env.DB.prepare('SELECT id, title, visibility, created_at AS createdAt FROM apps WHERE user_id = ?1 ORDER BY created_at DESC LIMIT 30').bind(userId).all<{ id: string; title: string; visibility: string; createdAt: number }>(),
		env.DB.prepare('SELECT created_at AS at, user_agent AS device, last_activity AS lastSeen FROM sessions WHERE user_id = ?1 ORDER BY created_at DESC LIMIT 15').bind(userId).all<{ at: number; device: string | null; lastSeen: number | null }>(),
	]);
	let ledger: AdminUserDetail['ledger'] = [];
	let posts = 0;
	let chats = 0;
	try {
		ledger = (await env.DB.prepare('SELECT delta, reason, created_at AS at FROM credit_ledger WHERE user_id = ?1 ORDER BY id DESC LIMIT 30').bind(userId).all<{ delta: number; reason: string; at: number }>()).results;
	} catch {
		ledger = [];
	}
	try {
		posts = await count(env, 'SELECT COUNT(*) AS n FROM meta_posts WHERE user_id = ?1', userId);
	} catch {
		posts = 0;
	}
	try {
		chats = await count(env, 'SELECT COUNT(*) AS n FROM wa_chats WHERE user_id = ?1', userId);
	} catch {
		chats = 0;
	}
	return {
		user: base,
		apps: apps.results,
		logins: logins.results.map((l) => ({ at: l.at, device: shortDevice(l.device), lastSeen: l.lastSeen })),
		ledger,
		posts,
		chats,
	};
}

async function findUser(env: Env, userId: string): Promise<AdminUserRow | null> {
	const row = await env.DB
		.prepare('SELECT id, email, display_name AS name, provider, email_verified AS verified, created_at AS createdAt, last_active_at AS lastActiveAt, (SELECT COUNT(*) FROM apps a WHERE a.user_id = users.id) AS sites FROM users WHERE id = ?1')
		.bind(userId)
		.first<{ id: string; email: string; name: string; provider: string; verified: number; createdAt: number; lastActiveAt: number | null; sites: number }>();
	if (!row) return null;
	return { ...row, verified: row.verified === 1, plans: [], credits: 0 };
}

function shortDevice(agent: string | null): string {
	if (!agent) return 'Unknown device';
	const os = /iPhone|iPad/.test(agent) ? 'iPhone' : /Android/.test(agent) ? 'Android' : /Mac OS X/.test(agent) ? 'Mac' : /Windows/.test(agent) ? 'Windows' : /Linux/.test(agent) ? 'Linux' : 'Other';
	const browser = /Edg\//.test(agent) ? 'Edge' : /Chrome\//.test(agent) ? 'Chrome' : /Safari\//.test(agent) ? 'Safari' : /Firefox\//.test(agent) ? 'Firefox' : 'Browser';
	return `${browser} on ${os}`;
}

export interface RecentLogin {
	at: number;
	email: string;
	name: string;
	device: string;
}

export async function recentLogins(env: Env): Promise<RecentLogin[]> {
	const { results } = await env.DB
		.prepare('SELECT s.created_at AS at, u.email AS email, u.display_name AS name, s.user_agent AS device FROM sessions s JOIN users u ON u.id = s.user_id ORDER BY s.created_at DESC LIMIT 40')
		.all<{ at: number; email: string; name: string; device: string | null }>();
	return results.map((r) => ({ at: r.at, email: r.email, name: r.name, device: shortDevice(r.device) }));
}

/** Short-lived link that lets an admin view any website's preview; the token expires with the standard preview lifetime. */
export async function buildAdminPreviewUrl(env: Env, requestOrigin: string, appId: string): Promise<string | null> {
	const row = await env.DB.prepare('SELECT id, user_id AS userId, preview_version AS previewVersion FROM apps WHERE id = ?1').bind(appId).first<{ id: string; userId: string; previewVersion: number }>();
	if (!row) return null;
	const origin = isSeparatePreviewDomain(env) ? `https://${getPreviewDomain(env)}` : requestOrigin;
	const token = await signSpacePreviewToken(env, { spaceName: row.id, branch: 'main', userId: row.userId, previewVersion: row.previewVersion ?? 0 });
	return `${origin}${buildSpacePreviewPath(row.id, 'main')}?t=${encodeURIComponent(token)}`;
}
