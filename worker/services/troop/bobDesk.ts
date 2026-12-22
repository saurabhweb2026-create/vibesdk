// Bob's front desk on WhatsApp: a menu of the team, quick actions for each teammate, a teammate the
// owner is talking to for the next half hour, and tasks Bob reminds the owner about when they are due.
import { GRAPH, graph } from '../meta/metaGraph';
import { createBill, draftBill, getContact } from './accounts';
import { monthSummary, todayIst } from './books';
import { getBrand } from './plan';
import { getSiteKnowledge } from './siteKnowledge';
import { parseJsonObject, troopComplete } from './troopLlm';
import { getOwnedSite, listSites } from './troopStore';

export interface DeskLine {
	phoneId: string;
	token: string;
}

export type Teammate = 'jack' | 'john' | 'maria' | 'anni' | 'growth' | 'zoya' | 'arjun';
type Awaiting = '' | 'task' | 'bill' | 'edit' | 'post';

interface Focus {
	teammate: Teammate | '';
	awaiting: Awaiting;
}

/** The owner keeps talking to the chosen teammate for this long after the last message. */
const FOCUS_MS = 30 * 60 * 1000;
const MAX_OPEN_TASKS = 50;

const NAMES: Record<Teammate, string> = { jack: 'Jack', john: 'John', maria: 'Maria', anni: 'Anni', growth: 'Leo and Rita', zoya: 'Zoya', arjun: 'Arjun' };
const ROLES: Record<Teammate, string> = {
	jack: 'Website changes and new pages',
	john: 'Posts, reels and ads',
	maria: 'Answers your website visitors',
	anni: 'Replies to WhatsApp customers',
	growth: 'New customers and reviews',
	zoya: 'Logo, flyers and designs',
	arjun: 'Bills, payments and GST',
};

let ready = false;
async function ensureTables(env: Env): Promise<void> {
	if (ready) return;
	await env.DB.batch([
		env.DB.prepare('CREATE TABLE IF NOT EXISTS owner_wa_focus (user_id TEXT PRIMARY KEY, teammate TEXT NOT NULL, awaiting TEXT NOT NULL, until INTEGER NOT NULL)'),
		env.DB.prepare(
			'CREATE TABLE IF NOT EXISTS owner_tasks (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, number TEXT NOT NULL, what TEXT NOT NULL, teammate TEXT NOT NULL, link TEXT NOT NULL, due_at INTEGER NOT NULL, status TEXT NOT NULL, created_at INTEGER NOT NULL, sent_at INTEGER)',
		),
		env.DB.prepare('CREATE INDEX IF NOT EXISTS owner_tasks_due ON owner_tasks (status, due_at)'),
		env.DB.prepare('CREATE INDEX IF NOT EXISTS owner_tasks_user ON owner_tasks (user_id, status, due_at)'),
	]);
	ready = true;
}

/* ===================== sending ===================== */

async function post(line: DeskLine, to: string, payload: Record<string, unknown>): Promise<void> {
	await graph(`${GRAPH}/${line.phoneId}/messages`, {
		method: 'POST',
		headers: { authorization: `Bearer ${line.token}`, 'content-type': 'application/json' },
		body: JSON.stringify({ messaging_product: 'whatsapp', to, ...payload }),
	});
}

export const sendText = (line: DeskLine, to: string, body: string) => post(line, to, { type: 'text', text: { body: body.slice(0, 4000), preview_url: true } });

/** Up to three reply buttons under a message. Titles are at most 20 characters. */
export function sendButtons(line: DeskLine, to: string, body: string, buttons: Array<{ id: string; title: string }>) {
	return post(line, to, {
		type: 'interactive',
		interactive: {
			type: 'button',
			body: { text: body.slice(0, 1024) },
			action: { buttons: buttons.slice(0, 3).map((b) => ({ type: 'reply', reply: { id: b.id.slice(0, 256), title: b.title.slice(0, 20) } })) },
		},
	});
}

/** A list the owner opens and picks from: up to ten rows across sections. */
function sendList(line: DeskLine, to: string, body: string, button: string, sections: Array<{ title: string; rows: Array<{ id: string; title: string; description: string }> }>) {
	return post(line, to, {
		type: 'interactive',
		interactive: {
			type: 'list',
			header: { type: 'text', text: 'AlwaysBro team' },
			body: { text: body.slice(0, 1024) },
			footer: { text: 'Or just type or speak what you need' },
			action: {
				button: button.slice(0, 20),
				sections: sections.map((s) => ({
					title: s.title.slice(0, 24),
					rows: s.rows.map((r) => ({ id: r.id.slice(0, 200), title: r.title.slice(0, 24), description: r.description.slice(0, 72) })),
				})),
			},
		},
	});
}

/* ===================== focus ===================== */

async function getFocus(env: Env, userId: string): Promise<Focus> {
	await ensureTables(env);
	const row = await env.DB.prepare('SELECT teammate, awaiting, until FROM owner_wa_focus WHERE user_id = ?1').bind(userId).first<{ teammate: string; awaiting: string; until: number }>();
	if (!row || row.until < Date.now()) return { teammate: '', awaiting: '' };
	return { teammate: (row.teammate in NAMES ? row.teammate : '') as Teammate | '', awaiting: row.awaiting as Awaiting };
}

async function setFocus(env: Env, userId: string, focus: Focus): Promise<void> {
	await ensureTables(env);
	await env.DB.prepare('INSERT INTO owner_wa_focus (user_id, teammate, awaiting, until) VALUES (?1, ?2, ?3, ?4) ON CONFLICT(user_id) DO UPDATE SET teammate = ?2, awaiting = ?3, until = ?4')
		.bind(userId, focus.teammate, focus.awaiting, Date.now() + FOCUS_MS)
		.run();
}

export async function clearFocus(env: Env, userId: string): Promise<void> {
	await ensureTables(env);
	await env.DB.prepare('DELETE FROM owner_wa_focus WHERE user_id = ?1').bind(userId).run();
}

/** Who the owner is talking to, so Bob can hand free text to that teammate. */
export async function currentTeammate(env: Env, userId: string): Promise<Teammate | ''> {
	return (await getFocus(env, userId)).teammate;
}

/* ===================== the menu ===================== */

const GREETING = /^(hi+|hello+|hey+|hii+|menu|help|start|team|options|namaste|namaskar|hola|bob)[\s!.?]*$/i;
export const isGreeting = (text: string): boolean => GREETING.test(text.trim());

export async function sendMenu(env: Env, line: DeskLine, to: string, userId: string, name: string): Promise<void> {
	await clearFocus(env, userId);
	const teamRows = (Object.keys(NAMES) as Teammate[]).map((t) => ({ id: `team:${t}`, title: NAMES[t], description: ROLES[t] }));
	await sendList(line, to, `Hi${name ? ` ${name}` : ''}! I'm Bob. Who do you need today? Pick a teammate, or ask me to remind you about something later.`, 'Choose', [
		{ title: 'Your team', rows: teamRows },
		{
			title: 'Bob',
			rows: [
				{ id: 'bob:schedule', title: 'Schedule a task', description: 'I remind you, or set it up for the team' },
				{ id: 'bob:tasks', title: 'My tasks', description: 'What is coming up' },
				{ id: 'bob:today', title: "Today's summary", description: 'Money due, chats waiting, what to do' },
			],
		},
	]);
}

const site = (env: Env, path: string): string => `https://${env.CUSTOM_DOMAIN}${path}`;

const ACTIONS: Record<Teammate, Array<{ id: string; title: string }>> = {
	jack: [
		{ id: 'do:jack:edit', title: 'Change my website' },
		{ id: 'do:jack:photos', title: 'Add photos' },
		{ id: 'do:jack:open', title: 'Open my website' },
	],
	john: [
		{ id: 'do:john:post', title: 'Make a post' },
		{ id: 'do:john:plan', title: 'Plan my month' },
		{ id: 'do:john:ad', title: 'Run an ad' },
	],
	maria: [
		{ id: 'do:maria:learned', title: 'What she knows' },
		{ id: 'do:maria:chats', title: 'Recent chats' },
		{ id: 'do:maria:open', title: 'Open Maria' },
	],
	anni: [
		{ id: 'do:anni:chats', title: 'Chats needing me' },
		{ id: 'do:anni:open', title: 'Open Anni' },
		{ id: 'do:anni:ads', title: 'Get more chats' },
	],
	growth: [
		{ id: 'do:growth:customers', title: 'Find customers' },
		{ id: 'do:growth:reviews', title: 'Reply to reviews' },
		{ id: 'do:growth:rivals', title: 'Check competitors' },
	],
	zoya: [
		{ id: 'do:zoya:design', title: 'Make a design' },
		{ id: 'do:zoya:logo', title: 'Logo ideas' },
		{ id: 'do:zoya:kit', title: 'Brand kit' },
	],
	arjun: [
		{ id: 'do:arjun:bill', title: 'Make a bill' },
		{ id: 'do:arjun:due', title: 'Money due' },
		{ id: 'do:arjun:gst', title: "This month's GST" },
	],
};

const LINKS: Record<string, string> = {
	'do:jack:open': '/',
	'do:john:plan': '/john',
	'do:john:ad': '/john',
	'do:maria:open': '/jack',
	'do:maria:chats': '/jack',
	'do:anni:open': '/anni',
	'do:anni:chats': '/anni',
	'do:anni:ads': '/john',
	'do:growth:customers': '/growth',
	'do:growth:reviews': '/growth',
	'do:growth:rivals': '/growth',
	'do:zoya:design': '/zoya',
	'do:zoya:logo': '/zoya',
	'do:zoya:kit': '/zoya',
};

const rupees = (paise: number): string => `₹${(paise / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

/**
 * The business Arjun keeps the books for: the newest website or linked business with billing
 * details saved, else the newest one of either kind.
 */
async function booksBusiness(env: Env, userId: string): Promise<{ id: string; title: string } | null> {
	const sites = (await listSites(env, userId, true)).slice(0, 6);
	for (const site of sites) {
		const contact = await getContact(env, userId, site.id).catch(() => null);
		if (contact?.legalName) return { id: site.id, title: site.title };
	}
	return sites[0] ? { id: sites[0].id, title: sites[0].title } : null;
}

async function latestApp(env: Env, userId: string): Promise<{ id: string; title: string } | null> {
	return env.DB.prepare('SELECT id, title FROM apps WHERE user_id = ?1 AND (is_archived IS NULL OR is_archived = 0) ORDER BY updated_at DESC LIMIT 1').bind(userId).first<{ id: string; title: string }>();
}

/** What a teammate says when the owner picks them, with their three quick actions. */
async function introduce(env: Env, line: DeskLine, to: string, userId: string, teammate: Teammate): Promise<void> {
	await setFocus(env, userId, { teammate, awaiting: '' });
	await sendButtons(line, to, `You're with ${NAMES[teammate]} now (${ROLES[teammate].toLowerCase()}). Tap one, or just type or send a voice note. Say "menu" to see the whole team.`, ACTIONS[teammate]);
}

/** One quick action. Returns text to send, or empty when it already replied. */
async function runAction(env: Env, line: DeskLine, to: string, userId: string, id: string): Promise<string> {
	const [, teammate, action] = id.split(':') as [string, Teammate, string];
	const link = LINKS[id];
	const app = await latestApp(env, userId);
	switch (`${teammate}:${action}`) {
		case 'jack:edit':
			await setFocus(env, userId, { teammate: 'jack', awaiting: 'edit' });
			return 'What should Jack change on your website? For example: "make the heading Fresh cakes daily" or "add a page for wedding cakes".';
		case 'jack:photos':
			await setFocus(env, userId, { teammate: 'jack', awaiting: 'edit' });
			return 'Send the photos here, then tell Jack where to put them. For example: "put these in the gallery".';
		case 'john:post':
			await setFocus(env, userId, { teammate: 'john', awaiting: 'post' });
			return 'What should the post be about? For example: "Diwali offer, 20% off all cakes this week".';
		case 'arjun:bill':
			await setFocus(env, userId, { teammate: 'arjun', awaiting: 'bill' });
			return 'Who is the bill for and what did they buy? For example: "Ramesh, 2 chocolate cakes at 850 each, 1 candle set 120".';
		case 'maria:learned': {
			if (!app) return `You have no website yet. Start one: ${site(env, '/')}`;
			const k = await getSiteKnowledge(env, app.id);
			return k
				? `Maria has read "${app.title}": ${k.stats.offerings} products and services, ${k.stats.faqs} questions answered${k.stats.hasHours ? ', your hours' : ''}${k.stats.hasContact ? ', your contact details' : ''}. Visitors are offered: ${k.suggestions.join(' · ')}.\n\nSee more: ${site(env, '/jack')}`
				: `Maria has not read "${app.title}" yet. Open ${site(env, '/jack')} and she reads it straight away.`;
		}
		case 'arjun:due':
		case 'arjun:gst':
			return moneyText(env, userId, action);
		default:
			return link ? `Here you go: ${site(env, link)}` : '';
	}
}

/* ===================== Arjun on WhatsApp ===================== */

/** Money waiting (due) or this month's sales and GST (gst), with a link to the details. */
export async function moneyText(env: Env, userId: string, what: 'due' | 'gst'): Promise<string> {
	const app = await booksBusiness(env, userId);
	if (!app) return `Make your first bill here: ${site(env, '/arjun')}`;
	const s = await monthSummary(env, userId, app.id, todayIst().slice(0, 7));
	if (what === 'due') {
		const late = s.overdue.slice(0, 5).map((o) => `• ${o.customer}: ${rupees(o.balance)}, ${o.days} days late`).join('\n');
		return `Waiting for payment: ${rupees(s.outstanding)}.${late ? `\nOverdue:\n${late}` : ' Nothing is overdue.'}\n\nSend reminders here: ${site(env, '/arjun?tool=bills')}`;
	}
	const out = s.sales.cgst + s.sales.sgst + s.sales.igst;
	return `This month so far: sales ${rupees(s.sales.total)} from ${s.sales.invoices} bills, GST on sales ${rupees(out)}, input credit ${rupees(s.expenses.itc)}, estimated GST to pay ${rupees(s.gstPayable)}. Money received ${rupees(s.collected)}, expenses ${rupees(s.expenses.amount)}.\n\nDetails: ${site(env, '/arjun?tool=books')}`;
}

/** Makes an invoice from one line and sends its link, ready to forward to the customer. */
export async function billFromText(env: Env, userId: string, said: string): Promise<string> {
	const app = await booksBusiness(env, userId);
	if (!app) return `Make your first bill here: ${site(env, '/arjun')}`;
	const ownedSite = await getOwnedSite(env, userId, app.id);
	if (!ownedSite) return `Open ${site(env, '/arjun')} to make bills.`;
	const contact = await getContact(env, userId, app.id);
	if (!contact.legalName || !contact.state) return `Arjun needs your business name and state once. Add them here, then send the bill again: ${site(env, '/arjun')}`;
	const draft = await draftBill(env, ownedSite, await getBrand(env, userId, app.id), said);
	if (!draft.items.length) return 'Arjun could not find items and prices in that. Try: "Ramesh, 2 cakes at 850 each".';
	const bill = await createBill(env, userId, app.id, {
		kind: draft.kind === 'quote' ? 'quote' : 'invoice',
		customerName: draft.customerName,
		customerPhone: draft.customerPhone,
		customerAddress: '',
		customerGstin: '',
		customerState: draft.customerState,
		items: draft.items,
		notes: draft.notes,
		dueDate: '',
	});
	const link = site(env, `/bill/${bill.shareToken}`);
	const lines = bill.items.map((i) => `• ${i.name} × ${i.qty}: ${rupees(i.taxable + i.tax)}`).join('\n');
	return `${bill.number} for ${bill.customerName} is ready.\n${lines}\nTotal ${rupees(bill.total)}\n\nForward this link to your customer, they can see and pay it: ${link}\n\nTo change it, open ${site(env, '/arjun')}.`;
}

/* ===================== tasks ===================== */

interface TaskRow {
	id: string;
	user_id: string;
	number: string;
	what: string;
	teammate: string;
	link: string;
	due_at: number;
}

const TEAM_LINK: Record<string, string> = { jack: '/', john: '/john', maria: '/jack', anni: '/anni', growth: '/growth', zoya: '/zoya', arjun: '/arjun', bob: '' };

/** Reads "post the Diwali offer on Friday at 6pm" into what, when and who. Times are in India. */
async function readTask(env: Env, said: string): Promise<{ what: string; dueAt: number; teammate: string } | null> {
	const now = new Date(Date.now() + 5.5 * 3600 * 1000);
	const answer = await troopComplete(
		env,
		[
			{
				role: 'system',
				content: `You turn an owner's request into a scheduled task. Now in India (IST) it is ${now.toISOString().slice(0, 16).replace('T', ' ')} (${now.toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' })}).
Answer with ONE JSON object only: {"what": "the task in a short imperative line, in the owner's language", "when": "YYYY-MM-DDTHH:MM in IST", "teammate": "jack" | "john" | "maria" | "anni" | "growth" | "zoya" | "arjun" | "bob"}
teammate: only when a teammate does the work in AlwaysBro (website changes jack, posts and ads john, bills and payments arjun, designs zoya, finding customers and reviews growth, website chat maria, WhatsApp customer replies anni). Anything the owner does themselves, like calling or meeting someone, ordering stock or paying a supplier, is "bob".
If no time is given, use 10:00 the next day. "Morning" is 09:00, "evening" 18:00, "tonight" 20:00.`,
			},
			{ role: 'user', content: said.slice(0, 500) },
		],
		{ maxTokens: 200, temperature: 0 },
	);
	const raw = parseJsonObject(answer);
	const what = typeof raw?.what === 'string' ? raw.what.trim().slice(0, 200) : '';
	const when = typeof raw?.when === 'string' ? raw.when.trim() : '';
	if (!what || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(when)) return null;
	const dueAt = Date.parse(`${when}:00+05:30`);
	if (!Number.isFinite(dueAt)) return null;
	const teammate = typeof raw?.teammate === 'string' && raw.teammate in TEAM_LINK ? raw.teammate : 'bob';
	return { what, dueAt, teammate };
}

const whenText = (ms: number): string => new Date(ms).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

export async function scheduleTask(env: Env, userId: string, number: string, said: string): Promise<{ text: string; id: string }> {
	await ensureTables(env);
	const open = await env.DB.prepare("SELECT COUNT(*) AS n FROM owner_tasks WHERE user_id = ?1 AND status = 'open'").bind(userId).first<{ n: number }>();
	if ((open?.n ?? 0) >= MAX_OPEN_TASKS) return { text: `You have ${MAX_OPEN_TASKS} tasks waiting. Say "my tasks" and cancel a few first.`, id: '' };
	const task = await readTask(env, said);
	if (!task) return { text: 'I could not tell what and when. Try: "remind me to call the supplier tomorrow at 11am".', id: '' };
	if (task.dueAt < Date.now() + 60_000) task.dueAt = Date.now() + 5 * 60_000;
	if (task.dueAt > Date.now() + 90 * 24 * 3600 * 1000) return { text: 'I can schedule up to three months ahead.', id: '' };
	const id = crypto.randomUUID();
	await env.DB.prepare("INSERT INTO owner_tasks (id, user_id, number, what, teammate, link, due_at, status, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, 'open', ?8)")
		.bind(id, userId, number, task.what, task.teammate, TEAM_LINK[task.teammate] ?? '', task.dueAt, Date.now())
		.run();
	const who = task.teammate === 'bob' ? 'I will remind you' : `I will remind you and line it up with ${NAMES[task.teammate as Teammate] ?? 'the team'}`;
	return { text: `Done. "${task.what}" on ${whenText(task.dueAt)}. ${who}.`, id };
}

export async function listTasks(env: Env, userId: string): Promise<string> {
	await ensureTables(env);
	const rows = await env.DB.prepare("SELECT id, what, due_at FROM owner_tasks WHERE user_id = ?1 AND status = 'open' ORDER BY due_at LIMIT 10").bind(userId).all<{ id: string; what: string; due_at: number }>();
	if (rows.results.length === 0) return 'No tasks coming up. Say "schedule" to add one, like "remind me to order flour on Monday at 9".';
	return `Coming up:\n${rows.results.map((r, i) => `${i + 1}. ${r.what} (${whenText(r.due_at)})`).join('\n')}\n\nTo cancel one, say "cancel" and its number.`;
}

export async function cancelTask(env: Env, userId: string, position: number): Promise<string> {
	await ensureTables(env);
	const rows = await env.DB.prepare("SELECT id, what FROM owner_tasks WHERE user_id = ?1 AND status = 'open' ORDER BY due_at LIMIT 10").bind(userId).all<{ id: string; what: string }>();
	const row = rows.results[position - 1];
	if (!row) return 'I could not find that task. Say "my tasks" to see the numbers.';
	await env.DB.prepare("UPDATE owner_tasks SET status = 'cancelled' WHERE id = ?1 AND user_id = ?2").bind(row.id, userId).run();
	return `Cancelled: ${row.what}.`;
}

async function finishTask(env: Env, userId: string, id: string, snoozeMinutes: number): Promise<string> {
	await ensureTables(env);
	if (snoozeMinutes > 0) {
		const until = Date.now() + snoozeMinutes * 60_000;
		await env.DB.prepare("UPDATE owner_tasks SET status = 'open', due_at = ?3, sent_at = NULL WHERE id = ?1 AND user_id = ?2").bind(id, userId, until).run();
		return `Okay, I will remind you again at ${whenText(until)}.`;
	}
	await env.DB.prepare("UPDATE owner_tasks SET status = 'done' WHERE id = ?1 AND user_id = ?2").bind(id, userId).run();
	return 'Marked done. Nice work.';
}

/** Sends reminders that are due. Runs every few minutes from the scheduler; each task is claimed once. */
export async function sendDueTasks(env: Env, line: DeskLine | null): Promise<void> {
	if (!line) return;
	await ensureTables(env);
	const due = await env.DB.prepare("SELECT id, user_id, number, what, teammate, link, due_at FROM owner_tasks WHERE status = 'open' AND due_at <= ?1 ORDER BY due_at LIMIT 300").bind(Date.now()).all<TaskRow>();
	// Ten at a time keeps within WhatsApp's sending rate while a busy minute still clears quickly.
	for (let i = 0; i < due.results.length; i += 10) await Promise.all(due.results.slice(i, i + 10).map((task) => remind(env, line, task)));
}

async function remind(env: Env, line: DeskLine, task: TaskRow): Promise<void> {
	const claimed = await env.DB.prepare("UPDATE owner_tasks SET status = 'sent', sent_at = ?2 WHERE id = ?1 AND status = 'open'").bind(task.id, Date.now()).run();
	if ((claimed.meta.changes ?? 0) === 0) return;
	const who = task.teammate !== 'bob' && NAMES[task.teammate as Teammate] ? ` ${NAMES[task.teammate as Teammate]} is ready: ${site(env, task.link || '/')}` : '';
	try {
		await sendButtons(line, task.number, `Reminder from Bob: ${task.what}.${who}`, [
			{ id: `task:done:${task.id}`, title: 'Done' },
			{ id: `task:snooze:${task.id}`, title: 'Remind in 1 hour' },
		]);
	} catch (error) {
		// WhatsApp only allows free messages within 24 hours of the owner's last message.
		console.error('Task reminder could not be sent', error instanceof Error ? error.message : error);
		await env.DB.prepare("UPDATE owner_tasks SET status = 'missed' WHERE id = ?1").bind(task.id).run();
	}
}

/** A short morning-style summary on request: money due, chats waiting, what is next. */
export async function todaySummary(env: Env, userId: string): Promise<string> {
	const app = await booksBusiness(env, userId);
	const parts: string[] = [];
	if (app) {
		const s = await monthSummary(env, userId, app.id, todayIst().slice(0, 7)).catch(() => null);
		if (s) parts.push(`Money waiting: ${rupees(s.outstanding)}${s.overdue.length ? ` (${s.overdue.length} overdue)` : ''}. This month's sales: ${rupees(s.sales.total)}.`);
		const leads = await env.DB.prepare('SELECT COUNT(*) AS n FROM jack_leads WHERE app_id = ?1 AND created_at > ?2').bind(app.id, Date.now() - 24 * 3600 * 1000).first<{ n: number }>().catch(() => null);
		if (leads && leads.n > 0) parts.push(`${leads.n} new lead${leads.n === 1 ? '' : 's'} from your website in the last day: ${site(env, '/leads')}`);
	}
	await ensureTables(env);
	const next = await env.DB.prepare("SELECT what, due_at FROM owner_tasks WHERE user_id = ?1 AND status = 'open' ORDER BY due_at LIMIT 3").bind(userId).all<{ what: string; due_at: number }>();
	if (next.results.length) parts.push(`Next tasks:\n${next.results.map((t) => `• ${t.what} (${whenText(t.due_at)})`).join('\n')}`);
	return parts.length ? parts.join('\n\n') : `All quiet. Want to grow today? Ask Leo for new customers: ${site(env, '/growth')}`;
}

/* ===================== the desk ===================== */

export interface DeskResult {
	/** True when the desk answered and Bob's general reply is not needed. */
	handled: boolean;
	/** Text to hand to Bob's general reply, prefixed with who the owner is talking to. */
	forward?: string;
	/** A request the desk wants Bob to carry out as this action type (edit, ads). */
	action?: { type: string; task: string };
}

/** Handles menu picks, quick actions, tasks and anything said to a chosen teammate. */
export async function handleDesk(env: Env, line: DeskLine, to: string, userId: string, input: { text: string; replyId: string }): Promise<DeskResult> {
	const { text, replyId } = input;
	if (replyId) {
		if (replyId.startsWith('team:')) {
			const teammate = replyId.slice(5) as Teammate;
			if (teammate in NAMES) {
				await introduce(env, line, to, userId, teammate);
				return { handled: true };
			}
		}
		if (replyId === 'bob:schedule') {
			await setFocus(env, userId, { teammate: '', awaiting: 'task' });
			await sendText(line, to, 'What should I schedule, and when? For example: "remind me to pay rent on the 5th at 10am" or "post our weekend offer on Saturday at 6pm".');
			return { handled: true };
		}
		if (replyId === 'bob:tasks') {
			await sendText(line, to, await listTasks(env, userId));
			return { handled: true };
		}
		if (replyId === 'bob:today') {
			await sendText(line, to, await todaySummary(env, userId));
			return { handled: true };
		}
		if (replyId.startsWith('task:')) {
			const [, kind, id] = replyId.split(':');
			await sendText(line, to, await finishTask(env, userId, id, kind === 'snooze' ? 60 : 0));
			return { handled: true };
		}
		if (replyId.startsWith('do:')) {
			const reply = await runAction(env, line, to, userId, replyId);
			if (reply) await sendText(line, to, reply);
			return { handled: true };
		}
	}

	if (!text) return { handled: false };
	if (/^(my )?tasks\??$/i.test(text.trim())) {
		await sendText(line, to, await listTasks(env, userId));
		return { handled: true };
	}
	const cancel = /^cancel\s+(\d{1,2})$/i.exec(text.trim());
	if (cancel) {
		await sendText(line, to, await cancelTask(env, userId, Number(cancel[1])));
		return { handled: true };
	}
	const focus = await getFocus(env, userId);
	const schedulingWords = /\b(remind me|schedule|reminder|yaad dila|kal|tomorrow|at \d{1,2}(:\d{2})?\s*(am|pm)?)\b/i;
	if (focus.awaiting === 'task' || (/^(remind me|schedule)\b/i.test(text.trim()) && schedulingWords.test(text))) {
		const { text: reply, id } = await scheduleTask(env, userId, to, text);
		await setFocus(env, userId, { teammate: focus.teammate, awaiting: '' });
		if (id) await sendButtons(line, to, reply, [{ id: 'bob:tasks', title: 'My tasks' }, { id: 'bob:schedule', title: 'Schedule another' }]);
		else await sendText(line, to, reply);
		return { handled: true };
	}
	if (focus.awaiting === 'bill' || (focus.teammate === 'arjun' && /\b(bill|invoice|quote)\b/i.test(text))) {
		await setFocus(env, userId, { teammate: 'arjun', awaiting: '' });
		await sendText(line, to, await billFromText(env, userId, text).catch((e) => (e instanceof Error ? e.message : 'Arjun could not make that bill.')));
		return { handled: true };
	}
	if (focus.awaiting === 'edit') {
		await setFocus(env, userId, { teammate: 'jack', awaiting: '' });
		return { handled: false, action: { type: 'edit', task: text } };
	}
	if (focus.awaiting === 'post') {
		await setFocus(env, userId, { teammate: 'john', awaiting: '' });
		return { handled: false, action: { type: 'ads', task: text } };
	}
	if (focus.teammate) {
		await setFocus(env, userId, focus);
		return { handled: false, forward: `(The owner picked ${NAMES[focus.teammate]} from the menu and is talking to ${NAMES[focus.teammate]}.) ${text}` };
	}
	return { handled: false };
}
