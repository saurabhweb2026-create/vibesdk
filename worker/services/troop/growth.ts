// Leo finds where a business's next customers are; Rita looks after its reputation.
// Both work from the shared business profile and never invent facts about the business.

import { brandFacts, type Brand } from './plan';
import { parseJsonObject, troopComplete } from './troopLlm';
import { searchWeb } from './trends';
import { inventsContact, inventsOffer, inventsPrice, makesPromise, wordCount } from './claimGuards';
import type { SiteInfo } from './troopStore';

export interface LeoPlan {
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

export interface RitaWatch {
	notes: string;
	ideas: string[];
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

export async function planCustomers(env: Env, site: SiteInfo, brand: Brand | null, area: string): Promise<LeoPlan> {
	const brief = businessBrief(site, brand);
	const place = area.trim() || 'the city named in the profile, or India if none';
	const research = await searchWeb(
		env,
		`Search the web for where customers of this small Indian business can be found near ${place}: local communities, events in the next 6 weeks, Instagram and Facebook groups, marketplaces, directories and businesses that serve the same customers. Name real places and groups you found, as short bullet lines, at most 12. Plain text.\n\n${brief}`,
	);
	const raw = await askJson(
		env,
		`You are Leo, the customer finder of the AlwaysBro AI team, working for a small business in India. Use only facts from the brief and the research notes. Never invent prices, offers, results or names of real people. Messages must be polite, short, and sent only to people who would expect to hear from a local business (no spam, no bulk cold messages). Write in plain, simple English.
Answer with ONE JSON object only, no markdown:
{"idealCustomer": {"who": "one sentence", "problems": ["3 problems this customer has that the business solves"], "whereTheyAre": ["4 places, online or offline, where they spend time"]},
 "channels": [{"name": "channel", "why": "one sentence", "firstStep": "one concrete action for this week"}],
 "searches": ["5 Google or Instagram searches the owner can type to find these customers or the businesses that serve them"],
 "partners": [{"type": "kind of local business to partner with", "pitch": "one-line offer to them"}],
 "messages": [{"channel": "WhatsApp | Instagram DM | Email", "text": "a ready-to-send message of 25 to 60 words"}]}
channels: 4 items. partners: 3 items. messages: 3 items, one per channel.
Every message: a friendly greeting, the business name, one specific service from the brief (with its price only if the brief gives one), and one clear next step such as "reply to book" or "call us". Never mention a discount, a free item, an offer or a price that the brief does not state. Example of the shape (not the content): "Hi! This is Asha from Lotus Tailors in Jayanagar. We stitch blouses in 5 days, from Rs 650. If you have a wedding coming up, reply here and we will book a fitting time that suits you."`,
		`${brief}\nArea: ${place}${research ? `\n\nResearch notes from the web:\n${research}` : ''}`,
		2200,
		'Leo',
		(r) =>
			objList(r.channels, 5).length >= 3 &&
			strList(r.searches, 6, 120).length >= 3 &&
			objList(r.messages, 4).filter((m) => usableMessage(str(m.text, 600), brief)).length >= 2,
	);
	const ideal = (raw.idealCustomer ?? {}) as Record<string, unknown>;
	return {
		idealCustomer: { who: str(ideal.who, 300), problems: strList(ideal.problems, 4, 200), whereTheyAre: strList(ideal.whereTheyAre, 6, 200) },
		channels: objList(raw.channels, 5).map((c) => ({ name: str(c.name, 60), why: str(c.why, 240), firstStep: str(c.firstStep, 240) })),
		searches: strList(raw.searches, 6, 120),
		partners: objList(raw.partners, 4).map((p) => ({ type: str(p.type, 80), pitch: str(p.pitch, 240) })),
		messages: objList(raw.messages, 4)
			.map((m) => ({ channel: str(m.channel, 40), text: str(m.text, 600) }))
			.filter((m) => usableMessage(m.text, brief)),
		research,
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
	const names = competitors.map((c) => c.trim()).filter(Boolean).slice(0, 3);
	if (names.length === 0) throw new Error('Add at least one competitor name or website.');
	const notes = await searchWeb(
		env,
		`Search the web for what these businesses have done in the last 30 days: new offers, prices, new products, ads, social posts that did well, and what their customers say in reviews. Report only what you found, with the business name at the start of each short line, at most 15 lines. If you find nothing for one, say so. Plain text.\n\nCompetitors: ${names.join('; ')}\nFor context, the business we work for: ${site.title}.`,
		2400,
	);
	if (!notes) throw new Error('Rita could not search the web right now. Please try again later.');
	const raw = await askJson(
		env,
		'You are Rita. From the research notes about competitors, suggest what the business should do this week. Use only facts from the notes and the brief; never invent. Answer with ONE JSON object only, no markdown: {"ideas": ["3 short, concrete actions"]}',
		`${businessBrief(site, brand)}\n\nResearch notes:\n${notes}`,
		600,
		'Rita',
	);
	return { notes, ideas: strList(raw.ideas, 4, 240) };
}
