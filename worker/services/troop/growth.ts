// Leo finds where a business's next customers are; Rita looks after its reputation.
// Both work from the shared business profile and never invent facts about the business.

import { brandFacts, type Brand } from './plan';
import { parseJsonObject, troopComplete } from './troopLlm';
import { searchWebWithSources, type WebSource } from './trends';
import { inventsContact, inventsOffer, inventsPrice, makesPromise, wordCount } from './claimGuards';
import type { SiteInfo } from './troopStore';

export type LeoReach = 'nearby' | 'city' | 'india' | 'online';
export type LeoGoal = 'walk-ins' | 'orders' | 'bulk' | 'repeat' | 'corporate';
export type LeoBudget = 'free' | 'small';

export interface LeoFilters {
	area: string;
	reach: LeoReach;
	goal: LeoGoal;
	budget: LeoBudget;
}

export type LeoLeadKind = 'group' | 'event' | 'marketplace' | 'partner' | 'directory' | 'community' | 'influencer';

/** One real place, group, event or business where customers can be found, scored for fit. */
export interface LeoLead {
	name: string;
	kind: LeoLeadKind;
	where: string;
	when: string;
	why: string;
	action: string;
	/** 1 to 5: how well it fits this business and goal. */
	fit: number;
	link: string;
}

export interface LeoPlan {
	filters: LeoFilters;
	leads: LeoLead[];
	sources: WebSource[];
	idealCustomer: { who: string; problems: string[]; whereTheyAre: string[] };
	channels: Array<{ name: string; why: string; firstStep: string }>;
	searches: string[];
	partners: Array<{ type: string; pitch: string }>;
	messages: Array<{ channel: string; text: string }>;
	/** What Leo found on the web this time; empty when the search was not available. */
	research: string;
}

export interface RitaReply {
	reply: string;
	sentiment: 'positive' | 'mixed' | 'negative';
	ownerNote: string;
}

export interface RitaCompetitor {
	name: string;
	priceLevel: string;
	offers: string[];
	strengths: string[];
	weaknesses: string[];
	customersSay: string;
}

export interface RitaWatch {
	notes: string;
	competitors: RitaCompetitor[];
	ourEdge: string[];
	ideas: string[];
	sources: WebSource[];
}

export interface RitaReviewReply {
	excerpt: string;
	sentiment: 'positive' | 'mixed' | 'negative';
	/** 1 answers first: complaints and anything urgent. */
	priority: 1 | 2 | 3;
	reply: string;
	ownerNote: string;
}

export interface RitaReviewReport {
	counts: { positive: number; mixed: number; negative: number };
	praise: string[];
	complaints: string[];
	fixes: string[];
	replies: RitaReviewReply[];
}

const str = (v: unknown, max: number): string => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const strList = (v: unknown, items: number, max: number): string[] =>
	Array.isArray(v) ? v.map((x) => str(x, max)).filter(Boolean).slice(0, items) : [];
const objList = (v: unknown, items: number): Array<Record<string, unknown>> =>
	Array.isArray(v) ? v.filter((x): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x)).slice(0, items) : [];

/** A ready-to-send message is usable when it is long enough to say something and adds no offer or price. */
function usableMessage(text: string, brief: string): boolean {
	return wordCount(text) >= 15 && !inventsOffer(text, brief) && !inventsPrice(text, brief) && !inventsContact(text, brief);
}

function businessBrief(site: SiteInfo, brand: Brand | null): string {
	return [`Business: ${site.title}`, brandFacts(brand, site.title) || (site.description ? `About: ${site.description}` : ''), `What the owner told us: ${site.originalPrompt.slice(0, 500)}`]
		.filter(Boolean)
		.join('\n');
}

async function askJson(env: Env, system: string, user: string, maxTokens: number, who: string, complete: (raw: Record<string, unknown>) => boolean = () => true): Promise<Record<string, unknown>> {
	let partial: Record<string, unknown> | null = null;
	for (let attempt = 0; attempt < 3; attempt += 1) {
		const text = await troopComplete(
			env,
			[
				{ role: 'system', content: system },
				{ role: 'user', content: user },
			],
			{ maxTokens, temperature: attempt === 0 ? 0.6 : 0.3 },
		).catch(() => '');
		const raw = parseJsonObject(text);
		if (raw && complete(raw)) return raw;
		if (raw) partial = raw;
	}
	if (partial) return partial;
	throw new Error(`${who} could not finish this time. Please try again.`);
}

const REACH_TEXT: Record<LeoReach, string> = {
	nearby: 'within about 3 km of the area',
	city: 'anywhere in the city of the area',
	india: 'anywhere in India, including other cities',
	online: 'online only: Instagram, Facebook, WhatsApp communities, marketplaces and forums',
};

const GOAL_TEXT: Record<LeoGoal, string> = {
	'walk-ins': 'more people visiting the shop in person',
	orders: 'more online or phone orders',
	bulk: 'bulk and event orders (weddings, parties, offices, festivals)',
	repeat: 'past customers coming back more often',
	corporate: 'business and office clients',
};

const KINDS: LeoLeadKind[] = ['group', 'event', 'marketplace', 'partner', 'directory', 'community', 'influencer'];

const safeLink = (v: unknown): string => {
	const raw = str(v, 300);
	try {
		const url = new URL(raw);
		return url.protocol === 'https:' || url.protocol === 'http:' ? url.toString() : '';
	} catch {
		return '';
	}
};

const norm = (name: string): string => name.toLowerCase().replace(/[^a-z0-9]+/g, '');

/** Keeps the useful leads: named, actionable, fitting, without duplicates, best first. */
function filterLeads(raw: unknown): LeoLead[] {
	const seen = new Set<string>();
	return objList(raw, 30)
		.map((l) => ({
			name: str(l.name, 100),
			kind: KINDS.find((k) => k === l.kind) ?? 'community',
			where: str(l.where, 160),
			when: str(l.when, 80),
			why: str(l.why, 220),
			action: str(l.action, 240),
			fit: Math.max(1, Math.min(5, Math.round(Number(l.fit) || 0))),
			link: safeLink(l.link),
		}))
		.filter((l) => {
			const key = norm(l.name);
			if (!l.name || !l.action || l.fit < 3 || seen.has(key) || /^(local|nearby|various|any)\b/i.test(l.name)) return false;
			seen.add(key);
			return true;
		})
		.sort((x, y) => y.fit - x.fit)
		.slice(0, 14);
}

export async function planCustomers(env: Env, site: SiteInfo, brand: Brand | null, filters: LeoFilters): Promise<LeoPlan> {
	const brief = businessBrief(site, brand);
	const place = filters.area.trim() || 'the city named in the profile, or India if none';
	const scope = `Area: ${place}. Reach: ${REACH_TEXT[filters.reach]}. Goal: ${GOAL_TEXT[filters.goal]}. Budget: ${filters.budget === 'free' ? 'free actions only' : 'free actions plus small paid ones under Rs 2,000'}.`;
	const research = await searchWebWithSources(
		env,
		`Find real, named places where customers of this small Indian business can be reached. ${scope}
Look for: active local WhatsApp, Facebook and Telegram groups and Instagram pages for the area; events, fairs, exhibitions and festivals in the next 6 weeks with dates; marketplaces and directories (Justdial, Google Business, Swiggy, Zomato, IndiaMART, Urban Company and similar) that fit; nearby businesses that serve the same customers and could partner; residential societies, colleges, offices and clubs; local creators with a real local following.
Today is ${new Date().toISOString().slice(0, 10)}. Report only what you actually found, one per line, as: NAME | KIND | WHERE | WHEN | WHY IT FITS | LINK. At most 18 lines. Skip anything generic.

${brief}`,
		3200,
	);
	const raw = await askJson(
		env,
		`You are Leo, the customer finder of the AlwaysBro AI team, working for a small business in India. Use only facts from the brief and the research notes. Never invent prices, offers, results, links or names of real people or places. Messages must be polite, short, and sent only to people who would expect to hear from a local business (no spam, no bulk cold messages). Write in plain, simple English.
Answer with ONE JSON object only, no markdown:
{"leads": [{"name": "real name from the research", "kind": one of ${KINDS.map((k) => `"${k}"`).join(', ')}, "where": "area, platform or address", "when": "date or timing if an event, else empty", "why": "one line: why these people fit", "action": "the exact first thing the owner does, today or this week", "fit": 1-5, "link": "only a link that appears in the research, else empty"}],
 "idealCustomer": {"who": "one sentence", "problems": ["3 problems this customer has that the business solves"], "whereTheyAre": ["4 places, online or offline, where they spend time"]},
 "channels": [{"name": "channel", "why": "one sentence", "firstStep": "one concrete action for this week"}],
 "searches": ["5 Google or Instagram searches the owner can type to find more of these customers"],
 "partners": [{"type": "kind of local business to partner with", "pitch": "one-line offer to them"}],
 "messages": [{"channel": "WhatsApp | Instagram DM | Email", "text": "a ready-to-send message of 25 to 60 words"}]}
leads: only real, named entries from the research that fit the reach, goal and budget; score fit honestly (5 = exactly these customers, close by, ready now; 3 = worth a try); leave out anything below 3. If the research is empty, return leads as an empty list.
channels: 4 items. partners: 3 items. messages: 3 items, one per channel.
Every message: a friendly greeting, the business name, one specific service from the brief (with its price only if the brief gives one), and one clear next step such as "reply to book" or "call us". Never mention a discount, a free item, an offer or a price that the brief does not state.`,
		`${brief}\n${scope}${research.text ? `\n\nResearch notes from the web:\n${research.text}` : '\n\nNo web research was available this time.'}`,
		3200,
		'Leo',
		(r) =>
			objList(r.channels, 5).length >= 3 &&
			strList(r.searches, 6, 120).length >= 3 &&
			objList(r.messages, 4).filter((m) => usableMessage(str(m.text, 600), brief)).length >= 2,
	);
	const ideal = (raw.idealCustomer ?? {}) as Record<string, unknown>;
	// A lead's link must come from what Google actually returned, never from the model's memory.
	const known = `${research.text} ${research.sources.map((s) => s.url).join(' ')}`;
	const leads = filterLeads(raw.leads).map((l) => (l.link && !known.includes(new URL(l.link).hostname) ? { ...l, link: '' } : l));
	return {
		filters,
		leads,
		sources: research.sources,
		idealCustomer: { who: str(ideal.who, 300), problems: strList(ideal.problems, 4, 200), whereTheyAre: strList(ideal.whereTheyAre, 6, 200) },
		channels: objList(raw.channels, 5).map((c) => ({ name: str(c.name, 60), why: str(c.why, 240), firstStep: str(c.firstStep, 240) })),
		searches: strList(raw.searches, 6, 120),
		partners: objList(raw.partners, 4).map((p) => ({ type: str(p.type, 80), pitch: str(p.pitch, 240) })),
		messages: objList(raw.messages, 4)
			.map((m) => ({ channel: str(m.channel, 40), text: str(m.text, 600) }))
			.filter((m) => usableMessage(m.text, brief)),
		research: research.text,
	};
}

export async function replyToReview(env: Env, site: SiteInfo, brand: Brand | null, review: string, rating: number | null): Promise<RitaReply> {
	const raw = await askJson(
		env,
		`You are Rita, who looks after the reputation of a small business in India. Write the owner's public reply to a customer review.
Rules: thank the customer by what they actually said; for a complaint, acknowledge the specific problem in one line, apologise once, and invite them to continue privately: use an email, phone or website only if the brief gives one, otherwise say "please message us"; never argue, never blame the customer, never promise refunds, discounts or outcomes, never reveal private details, and never invent facts. Write 30 to 80 words, in the brand's voice from the brief, in the language of the review. Sign off with the business name. Example of the shape (not the content): "Thank you, Meena, for telling us about the wait. Keeping you 40 minutes past your time is not okay, and we are sorry. We are glad the cut itself worked for you. Please message us on WhatsApp so the manager can make your next visit right. Team Lotus Tailors"
Answer with ONE JSON object only, no markdown: {"reply": "the public reply", "sentiment": "positive" | "mixed" | "negative", "ownerNote": "one line for the owner: what to fix or follow up, or empty"}`,
		`${businessBrief(site, brand)}\n\nStars: ${rating ?? 'not given'}\nReview:\n${review.trim().slice(0, 2000)}`,
		700,
		'Rita',
		(r) => {
			const text = str(r.reply, 800);
			const known = businessBrief(site, brand);
			return wordCount(text) >= 15 && !makesPromise(text) && !inventsPrice(text, known) && !inventsContact(text, known);
		},
	);
	const sentiment = raw.sentiment === 'positive' || raw.sentiment === 'negative' ? raw.sentiment : 'mixed';
	const reply = str(raw.reply, 800);
	if (!reply || makesPromise(reply) || inventsContact(reply, businessBrief(site, brand))) throw new Error('Rita could not write a safe reply this time. Please try again.');
	return { reply, sentiment, ownerNote: str(raw.ownerNote, 300) };
}

export async function watchCompetitors(env: Env, site: SiteInfo, brand: Brand | null, competitors: string[]): Promise<RitaWatch> {
	const names = competitors.map((c) => c.trim()).filter(Boolean).slice(0, 4);
	if (names.length === 0) throw new Error('Add at least one competitor name or website.');
	const research = await searchWebWithSources(
		env,
		`Search the web for each of these businesses: their prices and price range, current offers, best-selling products or services, what they posted or advertised in the last 30 days, and what customers praise and complain about in reviews (Google, Justdial, Zomato, Instagram comments). Report only what you found, each line starting with the business name, at most 24 lines. If you find nothing for one, say so. Plain text.\n\nCompetitors: ${names.join('; ')}\nFor context, the business we work for: ${site.title}.`,
		3600,
	);
	if (!research.text) throw new Error('Rita could not search the web right now. Please try again later.');
	const raw = await askJson(
		env,
		`You are Rita. Compare the competitors with the business, using only facts from the research notes and the brief; never invent. Answer with ONE JSON object only, no markdown:
{"competitors": [{"name": "", "priceLevel": "budget | similar | premium, with any prices found", "offers": ["current offers found"], "strengths": ["what customers like"], "weaknesses": ["what customers complain about"], "customersSay": "one line summary of reviews"}],
 "ourEdge": ["2 to 4 ways the business can stand out against them, based on their weaknesses and the brief"],
 "ideas": ["3 short, concrete actions for this week"]}
Leave a list empty when the notes say nothing about it.`,
		`${businessBrief(site, brand)}\n\nResearch notes:\n${research.text}`,
		1600,
		'Rita',
		(r) => objList(r.competitors, 4).length > 0,
	);
	return {
		notes: research.text,
		competitors: objList(raw.competitors, 4).map((c) => ({
			name: str(c.name, 100),
			priceLevel: str(c.priceLevel, 140),
			offers: strList(c.offers, 4, 160),
			strengths: strList(c.strengths, 4, 160),
			weaknesses: strList(c.weaknesses, 4, 160),
			customersSay: str(c.customersSay, 240),
		})),
		ourEdge: strList(raw.ourEdge, 4, 220),
		ideas: strList(raw.ideas, 4, 240),
		sources: research.sources,
	};
}

/** Splits pasted reviews: one per blank-line block, or one per line when there are no blank lines. */
export function splitReviews(text: string): string[] {
	const blocks = text.split(/\n\s*\n/).map((b) => b.trim()).filter((b) => b.length > 3);
	const parts = blocks.length > 1 ? blocks : text.split(/\n/).map((b) => b.trim()).filter((b) => b.length > 3);
	return parts.slice(0, 15).map((p) => p.slice(0, 900));
}

/** Reads many reviews at once: what people love, what they complain about, what to fix, and a reply for each, complaints first. */
export async function analyzeReviews(env: Env, site: SiteInfo, brand: Brand | null, reviews: string[], tone: 'warm' | 'formal' | 'short'): Promise<RitaReviewReport> {
	if (reviews.length === 0) throw new Error('Paste the reviews you want Rita to answer.');
	const known = businessBrief(site, brand);
	const toneText = tone === 'formal' ? 'polite and professional' : tone === 'short' ? 'brief, 20 to 40 words' : 'warm and personal';
	const raw = await askJson(
		env,
		`You are Rita, who looks after the reputation of a small business in India. You get several customer reviews, numbered. Answer with ONE JSON object only, no markdown:
{"praise": ["up to 4 things customers love, in their words"], "complaints": ["up to 4 recurring problems"], "fixes": ["up to 3 concrete changes the owner should make"],
 "replies": [{"n": review number, "sentiment": "positive" | "mixed" | "negative", "priority": 1 | 2 | 3, "reply": "the public reply", "ownerNote": "one line for the owner, or empty"}]}
Reply rules: one reply per review; tone ${toneText}; in the language of the review; thank the customer for what they actually said; for a complaint acknowledge the specific problem in one line, apologise once, and invite them to continue privately (use an email, phone or website only if the brief gives one, otherwise "please message us"); never argue, never blame, never promise refunds, discounts or outcomes, never invent facts; sign off with the business name. Priority 1 = negative or urgent, 2 = mixed, 3 = positive.`,
		`${known}\n\nReviews:\n${reviews.map((r, i) => `${i + 1}. ${r}`).join('\n\n')}`,
		Math.min(4000, 400 + reviews.length * 220),
		'Rita',
		(r) => objList(r.replies, 20).length >= Math.min(reviews.length, 2),
	);
	const replies: RitaReviewReply[] = objList(raw.replies, 20)
		.map((r) => {
			const n = Math.round(Number(r.n));
			const reply = str(r.reply, 800);
			const sentiment: RitaReviewReply['sentiment'] = r.sentiment === 'positive' || r.sentiment === 'negative' ? r.sentiment : 'mixed';
			const priority = (sentiment === 'negative' ? 1 : sentiment === 'mixed' ? 2 : 3) as RitaReviewReply['priority'];
			return { excerpt: (reviews[n - 1] ?? '').slice(0, 220), sentiment, priority, reply, ownerNote: str(r.ownerNote, 300) };
		})
		.filter((r) => r.excerpt && wordCount(r.reply) >= 8 && !makesPromise(r.reply) && !inventsPrice(r.reply, known) && !inventsContact(r.reply, known))
		.sort((a, b) => a.priority - b.priority);
	const counts = { positive: 0, mixed: 0, negative: 0 };
	for (const r of replies) counts[r.sentiment] += 1;
	return { counts, praise: strList(raw.praise, 4, 200), complaints: strList(raw.complaints, 4, 200), fixes: strList(raw.fixes, 3, 220), replies };
}
