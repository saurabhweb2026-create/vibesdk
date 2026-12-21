import { teamAccess } from './teamChoice';
import { sendLeadAlert } from './leadAlert';

// John (ads) and Maria (support) data. Tables are created on first use, so no migration step is needed.

let tablesReady = false;

async function ensureTables(env: Env): Promise<void> {
	if (tablesReady) return;
	await env.DB.batch([
		env.DB.prepare(
			'CREATE TABLE IF NOT EXISTS troop_ad_packs (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, app_id TEXT NOT NULL, goal TEXT, budget_inr INTEGER, content TEXT NOT NULL, created_at INTEGER NOT NULL)',
		),
		env.DB.prepare('CREATE INDEX IF NOT EXISTS troop_ad_packs_app ON troop_ad_packs (user_id, app_id, created_at)'),
		env.DB.prepare(
			'CREATE TABLE IF NOT EXISTS jack_bots (app_id TEXT PRIMARY KEY, user_id TEXT NOT NULL, business_name TEXT, knowledge TEXT, tone TEXT, greeting TEXT, enabled INTEGER NOT NULL DEFAULT 0, updated_at INTEGER NOT NULL)',
		),
		env.DB.prepare(
			'CREATE TABLE IF NOT EXISTS jack_messages (id INTEGER PRIMARY KEY AUTOINCREMENT, app_id TEXT NOT NULL, visitor_id TEXT NOT NULL, role TEXT NOT NULL, content TEXT NOT NULL, needs_human INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL)',
		),
		env.DB.prepare('CREATE INDEX IF NOT EXISTS jack_messages_visitor ON jack_messages (app_id, visitor_id, id)'),
		env.DB.prepare(
			'CREATE TABLE IF NOT EXISTS jack_leads (id INTEGER PRIMARY KEY AUTOINCREMENT, app_id TEXT NOT NULL, visitor_id TEXT NOT NULL, contact TEXT NOT NULL, note TEXT, created_at INTEGER NOT NULL)',
		),
		env.DB.prepare('CREATE TABLE IF NOT EXISTS troop_usage (key TEXT PRIMARY KEY, count INTEGER NOT NULL)'),
		env.DB.prepare(
			'CREATE TABLE IF NOT EXISTS troop_businesses (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, name TEXT NOT NULL, url TEXT NOT NULL, about TEXT, created_at INTEGER NOT NULL)',
		),
		env.DB.prepare('CREATE INDEX IF NOT EXISTS troop_businesses_user ON troop_businesses (user_id, created_at)'),
	]);
	tablesReady = true;
}

/* ===================== access and limits ===================== */

// A user opens the teammates they picked at sign-up, any running free trial and any plan they pay for.
// Until they answer the sign-up questions everything stays open, unless TROOP_REQUIRE_PLAN=true.
export async function canUseTroop(env: Env, userId: string, agent: 'louie' | 'jack' | 'anni'): Promise<boolean> {
	return (await teamAccess(env, userId))[agent];
}

function today(): string {
	return new Date().toISOString().slice(0, 10);
}

/** Daily counters older than three days are no longer read; clearing them keeps the table small. Runs once a day. */
export async function clearOldUsage(env: Env): Promise<void> {
	const now = new Date();
	if (now.getUTCHours() !== 21 || now.getUTCMinutes() >= 5) return;
	await ensureTables(env);
	const cutoff = new Date(now.getTime() - 3 * 86400000).toISOString().slice(0, 10);
	await env.DB.prepare('DELETE FROM troop_usage WHERE substr(key, -10) < ?1').bind(cutoff).run();
}

// Counts one use against a daily budget. Returns false when the budget is already spent.
export async function takeUsage(env: Env, scope: string, limit: number): Promise<boolean> {
	await ensureTables(env);
	const row = await env.DB
		.prepare('INSERT INTO troop_usage (key, count) VALUES (?1, 1) ON CONFLICT(key) DO UPDATE SET count = count + 1 RETURNING count')
		.bind(`${scope}:${today()}`)
		.first<{ count: number }>();
	return (row?.count ?? 1) <= limit;
}

/* ===================== the user's websites ===================== */

export interface SiteInfo {
	id: string;
	title: string;
	description: string | null;
	originalPrompt: string;
	status: string;
	/** Address of a business website the user already owns; null for websites built here. */
	url: string | null;
}

interface BusinessRow {
	id: string;
	name: string;
	url: string;
	about: string | null;
}

const BUSINESS_PREFIX = 'biz-';

/** Businesses the user added by link, for people whose website was not built here. */
export const isBusinessId = (id: string): boolean => id.startsWith(BUSINESS_PREFIX);

const toBusinessSite = (r: BusinessRow): SiteInfo => ({
	id: r.id,
	title: r.name,
	description: r.about,
	originalPrompt: `${r.name} already has its own website at ${r.url}.`,
	status: 'external',
	url: r.url,
});

interface SiteRow {
	id: string;
	title: string;
	description: string | null;
	original_prompt: string;
	status: string;
}

const toSite = (r: SiteRow): SiteInfo => ({
	id: r.id,
	title: r.title,
	description: r.description,
	originalPrompt: r.original_prompt,
	status: r.status,
	url: null,
});

export async function listSites(env: Env, userId: string, includeBusinesses = false): Promise<SiteInfo[]> {
	const { results } = await env.DB
		.prepare('SELECT id, title, description, original_prompt, status FROM apps WHERE user_id = ?1 AND COALESCE(is_archived, 0) = 0 ORDER BY updated_at DESC LIMIT 100')
		.bind(userId)
		.all<SiteRow>();
	const built = results.map(toSite);
	if (!includeBusinesses) return built;
	await ensureTables(env);
	const businesses = await env.DB
		.prepare('SELECT id, name, url, about FROM troop_businesses WHERE user_id = ?1 ORDER BY created_at DESC LIMIT 20')
		.bind(userId)
		.all<BusinessRow>();
	return [...businesses.results.map(toBusinessSite), ...built];
}

async function findBusiness(env: Env, appId: string, userId?: string): Promise<SiteInfo | null> {
	await ensureTables(env);
	const row = userId
		? await env.DB.prepare('SELECT id, name, url, about FROM troop_businesses WHERE id = ?1 AND user_id = ?2').bind(appId, userId).first<BusinessRow>()
		: await env.DB.prepare('SELECT id, name, url, about FROM troop_businesses WHERE id = ?1').bind(appId).first<BusinessRow>();
	return row ? toBusinessSite(row) : null;
}

export async function addBusiness(env: Env, userId: string, name: string, url: string): Promise<SiteInfo> {
	await ensureTables(env);
	const id = `${BUSINESS_PREFIX}${crypto.randomUUID()}`;
	await env.DB.prepare('INSERT INTO troop_businesses (id, user_id, name, url, created_at) VALUES (?1, ?2, ?3, ?4, ?5)').bind(id, userId, name, url, Date.now()).run();
	return toBusinessSite({ id, name, url, about: null });
}

export async function setBusinessAbout(env: Env, appId: string, about: string): Promise<void> {
	await env.DB.prepare('UPDATE troop_businesses SET about = ?2 WHERE id = ?1').bind(appId, about).run();
}

export async function getOwnedSite(env: Env, userId: string, appId: string): Promise<SiteInfo | null> {
	if (isBusinessId(appId)) return findBusiness(env, appId, userId);
	const row = await env.DB
		.prepare('SELECT id, title, description, original_prompt, status FROM apps WHERE id = ?1 AND user_id = ?2')
		.bind(appId, userId)
		.first<SiteRow>();
	return row ? toSite(row) : null;
}

export async function getSiteById(env: Env, appId: string): Promise<SiteInfo | null> {
	if (isBusinessId(appId)) return findBusiness(env, appId);
	const row = await env.DB
		.prepare('SELECT id, title, description, original_prompt, status FROM apps WHERE id = ?1')
		.bind(appId)
		.first<SiteRow>();
	return row ? toSite(row) : null;
}

/* ===================== John: saved ad packs ===================== */

export interface SavedAdPack {
	id: string;
	appId: string;
	goal: string | null;
	budgetInr: number | null;
	createdAt: number;
	content: unknown;
}

export async function saveAdPack(
	env: Env,
	p: { userId: string; appId: string; goal: string; budgetInr: number; content: unknown },
): Promise<SavedAdPack> {
	await ensureTables(env);
	const id = crypto.randomUUID();
	const createdAt = Date.now();
	await env.DB
		.prepare('INSERT INTO troop_ad_packs (id, user_id, app_id, goal, budget_inr, content, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)')
		.bind(id, p.userId, p.appId, p.goal, p.budgetInr, JSON.stringify(p.content), createdAt)
		.run();
	return { id, appId: p.appId, goal: p.goal, budgetInr: p.budgetInr, createdAt, content: p.content };
}

export async function listAdPacks(env: Env, userId: string, appId: string): Promise<SavedAdPack[]> {
	await ensureTables(env);
	const { results } = await env.DB
		.prepare('SELECT id, app_id, goal, budget_inr, content, created_at FROM troop_ad_packs WHERE user_id = ?1 AND app_id = ?2 ORDER BY created_at DESC LIMIT 10')
		.bind(userId, appId)
		.all<{ id: string; app_id: string; goal: string | null; budget_inr: number | null; content: string; created_at: number }>();
	return results.map((r) => ({
		id: r.id,
		appId: r.app_id,
		goal: r.goal,
		budgetInr: r.budget_inr,
		createdAt: r.created_at,
		content: JSON.parse(r.content) as unknown,
	}));
}

/* ===================== Maria: bot, chats, leads ===================== */

export interface JackBot {
	appId: string;
	userId: string;
	businessName: string;
	knowledge: string;
	tone: string;
	greeting: string;
	enabled: boolean;
}

interface BotRow {
	app_id: string;
	user_id: string;
	business_name: string | null;
	knowledge: string | null;
	tone: string | null;
	greeting: string | null;
	enabled: number;
}

const toBot = (r: BotRow): JackBot => ({
	appId: r.app_id,
	userId: r.user_id,
	businessName: r.business_name ?? '',
	knowledge: r.knowledge ?? '',
	tone: r.tone ?? 'friendly',
	greeting: r.greeting ?? '',
	enabled: r.enabled === 1,
});

export async function getBot(env: Env, appId: string): Promise<JackBot | null> {
	await ensureTables(env);
	const row = await env.DB
		.prepare('SELECT app_id, user_id, business_name, knowledge, tone, greeting, enabled FROM jack_bots WHERE app_id = ?1')
		.bind(appId)
		.first<BotRow>();
	return row ? toBot(row) : null;
}

export async function saveBot(env: Env, bot: JackBot): Promise<void> {
	await ensureTables(env);
	await env.DB
		.prepare(
			'INSERT INTO jack_bots (app_id, user_id, business_name, knowledge, tone, greeting, enabled, updated_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8) ' +
				'ON CONFLICT(app_id) DO UPDATE SET business_name = ?3, knowledge = ?4, tone = ?5, greeting = ?6, enabled = ?7, updated_at = ?8',
		)
		.bind(bot.appId, bot.userId, bot.businessName, bot.knowledge, bot.tone, bot.greeting, bot.enabled ? 1 : 0, Date.now())
		.run();
}

export interface ChatTurn {
	role: 'user' | 'assistant';
	content: string;
}

export async function recentTurns(env: Env, appId: string, visitorId: string, limit = 10): Promise<ChatTurn[]> {
	await ensureTables(env);
	const { results } = await env.DB
		.prepare('SELECT role, content FROM jack_messages WHERE app_id = ?1 AND visitor_id = ?2 ORDER BY id DESC LIMIT ?3')
		.bind(appId, visitorId, limit)
		.all<{ role: string; content: string }>();
	return results
		.reverse()
		.map((r) => ({ role: r.role === 'assistant' ? ('assistant' as const) : ('user' as const), content: r.content }));
}

export async function saveTurn(
	env: Env,
	p: { appId: string; visitorId: string; role: 'user' | 'assistant'; content: string; needsHuman?: boolean },
): Promise<void> {
	await ensureTables(env);
	await env.DB
		.prepare('INSERT INTO jack_messages (app_id, visitor_id, role, content, needs_human, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)')
		.bind(p.appId, p.visitorId, p.role, p.content, p.needsHuman ? 1 : 0, Date.now())
		.run();
}

export async function saveLead(env: Env, p: { appId: string; visitorId: string; contact: string; note: string }): Promise<void> {
	await ensureTables(env);
	await env.DB
		.prepare('INSERT INTO jack_leads (app_id, visitor_id, contact, note, created_at) VALUES (?1, ?2, ?3, ?4, ?5)')
		.bind(p.appId, p.visitorId, p.contact, p.note, Date.now())
		.run();
	await sendLeadAlert(env, p.appId, p);
}

export interface InboxConversation {
	visitorId: string;
	lastAt: number;
	needsHuman: boolean;
	turns: ChatTurn[];
}

export interface InboxLead {
	visitorId: string;
	contact: string;
	note: string;
	createdAt: number;
}

export async function loadInbox(env: Env, appId: string): Promise<{ conversations: InboxConversation[]; leads: InboxLead[] }> {
	await ensureTables(env);
	const { results: visitors } = await env.DB
		.prepare(
			'SELECT visitor_id AS visitorId, MAX(created_at) AS lastAt, MAX(needs_human) AS needsHuman FROM jack_messages WHERE app_id = ?1 GROUP BY visitor_id ORDER BY lastAt DESC LIMIT 20',
		)
		.bind(appId)
		.all<{ visitorId: string; lastAt: number; needsHuman: number }>();

	const conversations: InboxConversation[] = [];
	for (const v of visitors) {
		conversations.push({
			visitorId: v.visitorId,
			lastAt: v.lastAt,
			needsHuman: v.needsHuman === 1,
			turns: await recentTurns(env, appId, v.visitorId, 20),
		});
	}

	const { results: leadRows } = await env.DB
		.prepare('SELECT visitor_id, contact, note, created_at FROM jack_leads WHERE app_id = ?1 ORDER BY id DESC LIMIT 50')
		.bind(appId)
		.all<{ visitor_id: string; contact: string; note: string | null; created_at: number }>();

	return {
		conversations,
		leads: leadRows.map((l) => ({ visitorId: l.visitor_id, contact: l.contact, note: l.note ?? '', createdAt: l.created_at })),
	};
}

export interface OwnerLead {
	siteId: string;
	siteTitle: string;
	contact: string;
	note: string;
	/** Where the lead came from: the website chat (Maria), an enquiry form, or WhatsApp (Anni). */
	source: 'chat' | 'form' | 'whatsapp';
	createdAt: number;
}

/** Every lead across the owner's websites and businesses, newest first. */
export async function listOwnerLeads(env: Env, userId: string, limit = 300): Promise<OwnerLead[]> {
	await ensureTables(env);
	const { results } = await env.DB
		.prepare(
			`SELECT l.app_id AS siteId, COALESCE(a.title, b.name, '') AS siteTitle, l.visitor_id AS visitorId, l.contact AS contact, COALESCE(l.note, '') AS note, l.created_at AS createdAt
			 FROM jack_leads l
			 LEFT JOIN apps a ON a.id = l.app_id AND a.user_id = ?1
			 LEFT JOIN troop_businesses b ON b.id = l.app_id AND b.user_id = ?1
			 WHERE a.id IS NOT NULL OR b.id IS NOT NULL
			 ORDER BY l.created_at DESC LIMIT ?2`,
		)
		.bind(userId, limit)
		.all<{ siteId: string; siteTitle: string; visitorId: string; contact: string; note: string; createdAt: number }>();
	return results.map((r) => ({
		siteId: r.siteId,
		siteTitle: r.siteTitle,
		contact: r.contact,
		note: r.note,
		source: r.visitorId.startsWith('wa-') ? 'whatsapp' : r.visitorId.startsWith('form-') ? 'form' : 'chat',
		createdAt: r.createdAt,
	}));
}
