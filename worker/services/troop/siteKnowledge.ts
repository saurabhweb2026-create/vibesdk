// What Maria knows about a website: she reads every page Jack built (or the owner's own site), keeps the
// facts a visitor asks about, and writes her greeting, her bubble and the questions she offers.
import { BROWSER_UA, pageMeta } from './plan';
import { readSiteSource } from './siteSource';
import { parseJsonObject, troopComplete } from './troopLlm';
import type { SiteInfo } from './troopStore';

export interface SiteKnowledge {
	appId: string;
	/** Facts written out for Maria, quoted exactly from the site. */
	knowledge: string;
	/** Counts shown to the owner so they can see what Maria learned. */
	stats: { offerings: number; faqs: number; hasHours: boolean; hasContact: boolean };
	greeting: string;
	subline: string;
	/** The one line in the bubble above Maria's button. */
	teaser: string;
	suggestions: string[];
	learnedAt: number;
}

interface KnowledgeRow {
	app_id: string;
	source_hash: string;
	knowledge: string;
	stats: string;
	greeting: string;
	subline: string;
	teaser: string;
	suggestions: string;
	learned_at: number;
	checked_at: number;
}

const SOURCE_CHARS = 28_000;
/** How often a chat may look for changes to the site. */
const CHECK_EVERY_MS = 30 * 60 * 1000;

let ready = false;

async function ensureTable(env: Env): Promise<void> {
	if (ready) return;
	await env.DB.prepare(
		'CREATE TABLE IF NOT EXISTS site_knowledge (app_id TEXT PRIMARY KEY, source_hash TEXT NOT NULL, knowledge TEXT NOT NULL, stats TEXT NOT NULL, greeting TEXT NOT NULL, subline TEXT NOT NULL, teaser TEXT NOT NULL, suggestions TEXT NOT NULL, learned_at INTEGER NOT NULL, checked_at INTEGER NOT NULL)',
	).run();
	ready = true;
}

async function sha(text: string): Promise<string> {
	const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
	return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 32);
}

async function linkText(url: string): Promise<string> {
	const res = await fetch(url, { headers: { 'user-agent': BROWSER_UA, accept: 'text/html' }, redirect: 'follow', signal: AbortSignal.timeout(10_000) });
	if (!res.ok) return '';
	const html = (await res.text()).slice(0, 500_000);
	const body = html
		.replace(/<(script|style|noscript|svg)[\s\S]*?<\/\1>/gi, ' ')
		.replace(/<[^>]+>/g, ' ')
		.replace(/&[a-z#0-9]+;/gi, ' ')
		.replace(/\s+/g, ' ')
		.trim();
	return `${pageMeta(html)} ${body}`.slice(0, SOURCE_CHARS);
}

/** The words on the website: from the project files for sites built here, from the page for the owner's own site. */
async function siteText(env: Env, site: SiteInfo): Promise<string> {
	if (site.url) return linkText(site.url).catch(() => '');
	return (await readSiteSource(env, site.id, SOURCE_CHARS)).text;
}

const str = (v: unknown, max: number): string => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');
const list = (v: unknown): Array<Record<string, unknown>> => (Array.isArray(v) ? v.filter((x): x is Record<string, unknown> => !!x && typeof x === 'object') : []);

const PROMPT = `You prepare the knowledge of a website's chat assistant. Read the WEBSITE TEXT and answer with ONE JSON object only:
{"summary": "2 sentences: what the business is, where, for whom",
 "offerings": [{"category": "", "name": "", "price": "exactly as written, or empty", "details": "size, variants, what is included, under 25 words"}],
 "hours": "opening days and times exactly as written, or empty",
 "location": "address or area exactly as written, or empty",
 "contact": {"phone": "", "whatsapp": "", "email": "", "instagram": ""},
 "ordering": "how to order, book or buy, delivery areas and charges, payment methods, exactly as written, or empty",
 "policies": ["returns, refunds, cancellations, advance booking rules, as written"],
 "faqs": [{"q": "", "a": ""}],
 "greeting": "Maria's first line to a visitor, under 14 words, warm, specific to this business, e.g. Hi! I'm Maria from Priya's Bakes. Looking for a cake?",
 "subline": "under 12 words: what the visitor can ask about",
 "teaser": "under 9 words for a small bubble beside the chat button, inviting, specific",
 "suggestions": ["4 short questions a real visitor would tap, under 6 words each, answerable from the text"]}
Rules: copy names, prices, timings and contact details exactly as the text gives them. Never invent a price, offer, timing or policy. Include every product or service the text lists (up to 60). Leave a field empty when the text does not say it.`;

function toKnowledge(raw: Record<string, unknown>): { knowledge: string; stats: SiteKnowledge['stats'] } {
	const offerings = list(raw.offerings).slice(0, 60);
	const faqs = list(raw.faqs).slice(0, 20);
	const contact = raw.contact && typeof raw.contact === 'object' ? (raw.contact as Record<string, unknown>) : {};
	const contactLine = ['phone', 'whatsapp', 'email', 'instagram']
		.map((k) => (str(contact[k], 80) ? `${k}: ${str(contact[k], 80)}` : ''))
		.filter(Boolean)
		.join(', ');
	const byCategory = new Map<string, string[]>();
	for (const o of offerings) {
		const name = str(o.name, 100);
		if (!name) continue;
		const category = str(o.category, 60) || 'Offerings';
		const line = [name, str(o.price, 40), str(o.details, 160)].filter(Boolean).join(' | ');
		byCategory.set(category, [...(byCategory.get(category) ?? []), line]);
	}
	const policies = Array.isArray(raw.policies) ? raw.policies.map((p) => str(p, 240)).filter(Boolean) : [];
	const parts = [
		str(raw.summary, 400) ? `ABOUT: ${str(raw.summary, 400)}` : '',
		...[...byCategory.entries()].map(([cat, lines]) => `${cat.toUpperCase()}:\n${lines.map((l) => `- ${l}`).join('\n')}`),
		str(raw.hours, 300) ? `HOURS: ${str(raw.hours, 300)}` : '',
		str(raw.location, 300) ? `LOCATION: ${str(raw.location, 300)}` : '',
		contactLine ? `CONTACT: ${contactLine}` : '',
		str(raw.ordering, 600) ? `ORDERING AND DELIVERY: ${str(raw.ordering, 600)}` : '',
		policies.length ? `POLICIES:\n${policies.map((p) => `- ${p}`).join('\n')}` : '',
		faqs.length ? `FAQ:\n${faqs.map((f) => `Q: ${str(f.q, 200)}\nA: ${str(f.a, 400)}`).join('\n')}` : '',
	];
	return {
		knowledge: parts.filter(Boolean).join('\n\n'),
		stats: { offerings: offerings.length, faqs: faqs.length, hasHours: !!str(raw.hours, 10), hasContact: !!contactLine },
	};
}

function fromRow(r: KnowledgeRow): SiteKnowledge {
	return {
		appId: r.app_id,
		knowledge: r.knowledge,
		stats: JSON.parse(r.stats) as SiteKnowledge['stats'],
		greeting: r.greeting,
		subline: r.subline,
		teaser: r.teaser,
		suggestions: JSON.parse(r.suggestions) as string[],
		learnedAt: r.learned_at,
	};
}

export async function getSiteKnowledge(env: Env, appId: string): Promise<SiteKnowledge | null> {
	await ensureTable(env);
	const row = await env.DB.prepare('SELECT * FROM site_knowledge WHERE app_id = ?1').bind(appId).first<KnowledgeRow>();
	return row ? fromRow(row) : null;
}

/**
 * Reads the site and, when its words changed (or `force`), learns it again.
 * Returns what Maria knows now; null when the site has no words yet.
 */
export async function learnSite(env: Env, site: SiteInfo, businessName: string, force = false): Promise<SiteKnowledge | null> {
	await ensureTable(env);
	const text = await siteText(env, site);
	const existing = await env.DB.prepare('SELECT * FROM site_knowledge WHERE app_id = ?1').bind(site.id).first<KnowledgeRow>();
	if (text.trim().length < 40) return existing ? fromRow(existing) : null;
	const hash = await sha(text);
	const now = Date.now();
	if (existing && existing.source_hash === hash && !force) {
		await env.DB.prepare('UPDATE site_knowledge SET checked_at = ?1 WHERE app_id = ?2').bind(now, site.id).run();
		return fromRow(existing);
	}
	const answer = await troopComplete(
		env,
		[
			{ role: 'system', content: PROMPT },
			{ role: 'user', content: `Business name: ${businessName || site.title}\n\nWEBSITE TEXT:\n${text}` },
		],
		{ maxTokens: 4000, temperature: 0.1 },
	);
	const raw = parseJsonObject(answer);
	if (!raw) return existing ? fromRow(existing) : null;
	const { knowledge, stats } = toKnowledge(raw);
	const name = businessName || site.title || 'our team';
	const greeting = str(raw.greeting, 120) || `Hi! I'm Maria from ${name}. How can I help you today?`;
	const subline = str(raw.subline, 100) || 'Ask me about our products, prices, timings or orders.';
	const teaser = str(raw.teaser, 60) || 'Hi! Can I help you?';
	const suggestions = (Array.isArray(raw.suggestions) ? raw.suggestions : [])
		.map((s) => str(s, 48))
		.filter(Boolean)
		.slice(0, 4);
	const finalSuggestions = suggestions.length >= 2 ? suggestions : ['What do you offer?', 'What are your prices?', 'Where are you located?', 'How do I order?'];
	await env.DB.prepare(
		`INSERT INTO site_knowledge (app_id, source_hash, knowledge, stats, greeting, subline, teaser, suggestions, learned_at, checked_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?9)
		 ON CONFLICT(app_id) DO UPDATE SET source_hash = ?2, knowledge = ?3, stats = ?4, greeting = ?5, subline = ?6, teaser = ?7, suggestions = ?8, learned_at = ?9, checked_at = ?9`,
	)
		.bind(site.id, hash, knowledge, JSON.stringify(stats), greeting, subline, teaser, JSON.stringify(finalSuggestions), now)
		.run();
	return { appId: site.id, knowledge, stats, greeting, subline, teaser, suggestions: finalSuggestions, learnedAt: now };
}

/** Whether a chat should look for changes to the site now (at most every half hour per site). */
export async function dueForCheck(env: Env, appId: string): Promise<boolean> {
	await ensureTable(env);
	const row = await env.DB.prepare('SELECT checked_at FROM site_knowledge WHERE app_id = ?1').bind(appId).first<{ checked_at: number }>();
	if (!row) return true;
	if (Date.now() - row.checked_at < CHECK_EVERY_MS) return false;
	// Claim the check so many chats at once do not all re-read the site.
	const claimed = await env.DB.prepare('UPDATE site_knowledge SET checked_at = ?1 WHERE app_id = ?2 AND checked_at = ?3').bind(Date.now(), appId, row.checked_at).run();
	return (claimed.meta.changes ?? 0) > 0;
}
