// Anni: the WhatsApp assistant. Customers who tap a Meta ad land here; Anni answers from the
// site's knowledge base (shared with Maria), saves leads, and hands over to the owner when needed.
import { chargeReply } from '../credits/purchasedCredits';
import { GRAPH, graph, seal, sign, unseal } from '../meta/metaGraph';
import { getConnection } from '../meta/metaService';
import { ANNI, askJack } from './jack';
import { getSiteBrand } from './plan';
import { getSiteKnowledge } from './siteKnowledge';
import { getBot, getOwnedSite, getSiteById, saveLead, type ChatTurn, type JackBot } from './troopStore';
import { handleOwnerMessage, platformLine } from './ownerWhatsApp';

export interface AnniChat {
	id: string;
	waId: string;
	name: string;
	source: 'ad' | 'direct';
	adHeadline: string | null;
	needsHuman: boolean;
	lastMessage: string;
	lastAt: number;
	unread: number;
}

export interface AnniMessage {
	id: string;
	from: 'customer' | 'anni' | 'team';
	body: string;
	at: number;
}

export interface AnniStatus {
	connected: boolean;
	displayNumber: string | null;
	appId: string | null;
	autoReply: boolean;
	webhookUrl: string;
	verifyToken: string | null;
	chats: AnniChat[];
}

interface ConnectionRow {
	user_id: string;
	phone_number_id: string;
	token: string;
	verify_token: string;
	display_number: string | null;
	app_id: string;
	auto_reply: number;
}

interface ChatRow {
	id: string;
	wa_id: string;
	name: string | null;
	source: string;
	ad_headline: string | null;
	needs_human: number;
	last_message: string;
	last_at: number;
	unread: number;
}

interface WaMessage {
	id?: string;
	from?: string;
	type?: string;
	text?: { body?: string };
	audio?: { id?: string; mime_type?: string };
	image?: { id?: string; mime_type?: string; caption?: string };
	video?: { id?: string; mime_type?: string; caption?: string };
	document?: { id?: string; mime_type?: string; caption?: string; filename?: string };
	interactive?: { type?: string; list_reply?: { id?: string; title?: string }; button_reply?: { id?: string; title?: string } };
	referral?: { source_type?: string; headline?: string };
}

interface WebhookPayload {
	entry?: Array<{
		changes?: Array<{
			value?: {
				metadata?: { phone_number_id?: string };
				contacts?: Array<{ wa_id?: string; profile?: { name?: string } }>;
				messages?: WaMessage[];
			};
		}>;
	}>;
}

const HISTORY_LIMIT = 10;
const MAX_TEXT = 1000;
const NON_TEXT_REPLY = 'Thanks for your message. I can read text messages only, so please type your question and I will help.';
let ready = false;

async function ensureTables(env: Env): Promise<void> {
	if (ready) return;
	const statements = [
		'CREATE TABLE IF NOT EXISTS wa_connections (user_id TEXT PRIMARY KEY, phone_number_id TEXT NOT NULL UNIQUE, token TEXT NOT NULL, verify_token TEXT NOT NULL UNIQUE, display_number TEXT, app_id TEXT NOT NULL, auto_reply INTEGER NOT NULL DEFAULT 1, created_at INTEGER NOT NULL)',
		'CREATE TABLE IF NOT EXISTS wa_chats (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, wa_id TEXT NOT NULL, name TEXT, source TEXT NOT NULL DEFAULT \'direct\', ad_headline TEXT, needs_human INTEGER NOT NULL DEFAULT 0, last_message TEXT NOT NULL DEFAULT \'\', last_at INTEGER NOT NULL, unread INTEGER NOT NULL DEFAULT 0)',
		'CREATE INDEX IF NOT EXISTS wa_chats_user ON wa_chats (user_id, last_at)',
		'CREATE TABLE IF NOT EXISTS wa_messages (id TEXT PRIMARY KEY, chat_id TEXT NOT NULL, sender TEXT NOT NULL, body TEXT NOT NULL, at INTEGER NOT NULL)',
		'CREATE INDEX IF NOT EXISTS wa_messages_chat ON wa_messages (chat_id, at)',
	];
	for (const sql of statements) await env.DB.prepare(sql).run();
	ready = true;
}

const randomToken = (): string => crypto.randomUUID().replace(/-/g, '');

export async function getAnniStatus(env: Env, userId: string): Promise<AnniStatus> {
	await ensureTables(env);
	const conn = await env.DB.prepare('SELECT * FROM wa_connections WHERE user_id = ?1').bind(userId).first<ConnectionRow>();
	const rows = conn
		? await env.DB.prepare('SELECT * FROM wa_chats WHERE user_id = ?1 ORDER BY last_at DESC LIMIT 50').bind(userId).all<ChatRow>()
		: { results: [] as ChatRow[] };
	return {
		connected: Boolean(conn),
		displayNumber: conn?.display_number ?? null,
		appId: conn?.app_id ?? null,
		autoReply: conn ? conn.auto_reply === 1 : true,
		webhookUrl: `https://${env.CUSTOM_DOMAIN}/api/anni/webhook`,
		verifyToken: conn?.verify_token ?? null,
		chats: rows.results.map((r) => ({
			id: r.id,
			waId: r.wa_id,
			name: r.name || `+${r.wa_id}`,
			source: r.source === 'ad' ? 'ad' : 'direct',
			adHeadline: r.ad_headline,
			needsHuman: r.needs_human === 1,
			lastMessage: r.last_message,
			lastAt: r.last_at,
			unread: r.unread,
		})),
	};
}

export interface ConnectInput {
	phoneNumberId: string;
	accessToken: string;
	appId: string;
}

/** Checks the credentials with WhatsApp before saving them. */
export async function connectAnni(env: Env, userId: string, input: ConnectInput): Promise<void> {
	await ensureTables(env);
	if (!/^\d{8,20}$/.test(input.phoneNumberId)) throw new Error('The phone number ID is digits only');
	if (input.accessToken.trim().length < 20) throw new Error('Paste the permanent access token');
	if (!(await getOwnedSite(env, userId, input.appId))) throw new Error('Choose one of your websites');
	const info = await graph<{ display_phone_number?: string }>(
		`${GRAPH}/${input.phoneNumberId}?fields=display_phone_number&access_token=${encodeURIComponent(input.accessToken.trim())}`,
	);
	const existing = await env.DB.prepare('SELECT verify_token FROM wa_connections WHERE user_id = ?1').bind(userId).first<{ verify_token: string }>();
	await env.DB.prepare(
		`INSERT INTO wa_connections (user_id, phone_number_id, token, verify_token, display_number, app_id, auto_reply, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, 1, ?7)
		 ON CONFLICT(user_id) DO UPDATE SET phone_number_id = ?2, token = ?3, display_number = ?5, app_id = ?6`,
	)
		.bind(userId, input.phoneNumberId, await seal(env, input.accessToken.trim()), existing?.verify_token ?? randomToken(), info.display_phone_number ?? null, input.appId, Date.now())
		.run();
}

export async function disconnectAnni(env: Env, userId: string): Promise<void> {
	await ensureTables(env);
	await env.DB.prepare('DELETE FROM wa_connections WHERE user_id = ?1').bind(userId).run();
}

export async function setAutoReply(env: Env, userId: string, on: boolean): Promise<void> {
	await ensureTables(env);
	await env.DB.prepare('UPDATE wa_connections SET auto_reply = ?2 WHERE user_id = ?1').bind(userId, on ? 1 : 0).run();
}

export async function getMessages(env: Env, userId: string, chatId: string): Promise<AnniMessage[]> {
	await ensureTables(env);
	const chat = await env.DB.prepare('SELECT id FROM wa_chats WHERE id = ?1 AND user_id = ?2').bind(chatId, userId).first();
	if (!chat) throw new Error('Chat not found');
	await env.DB.prepare('UPDATE wa_chats SET unread = 0 WHERE id = ?1').bind(chatId).run();
	const rows = await env.DB.prepare('SELECT id, sender, body, at FROM wa_messages WHERE chat_id = ?1 ORDER BY at ASC LIMIT 200').bind(chatId).all<{ id: string; sender: AnniMessage['from']; body: string; at: number }>();
	return rows.results.map((r) => ({ id: r.id, from: r.sender, body: r.body, at: r.at }));
}

async function sendText(env: Env, conn: ConnectionRow, to: string, body: string): Promise<void> {
	const token = await unseal(env, conn.token);
	await graph(`${GRAPH}/${conn.phone_number_id}/messages`, {
		method: 'POST',
		headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
		body: JSON.stringify({ messaging_product: 'whatsapp', to, type: 'text', text: { body } }),
	});
}

async function record(env: Env, chatId: string, sender: AnniMessage['from'], body: string, id: string = crypto.randomUUID()): Promise<boolean> {
	const now = Date.now();
	const inserted = await env.DB.prepare('INSERT OR IGNORE INTO wa_messages (id, chat_id, sender, body, at) VALUES (?1, ?2, ?3, ?4, ?5)').bind(id, chatId, sender, body, now).run();
	if (inserted.meta.changes === 0) return false;
	await env.DB.prepare('UPDATE wa_chats SET last_message = ?2, last_at = ?3, unread = unread + ?4 WHERE id = ?1').bind(chatId, body.slice(0, 120), now, sender === 'customer' ? 1 : 0).run();
	return true;
}

/** Sends the owner's own reply from the portal and pauses Anni for that customer. */
export async function replyAsTeam(env: Env, userId: string, chatId: string, text: string): Promise<void> {
	await ensureTables(env);
	const body = text.trim();
	if (!body) throw new Error('Write a message first');
	if (body.length > 1500) throw new Error('The message is too long');
	const chat = await env.DB.prepare('SELECT wa_id FROM wa_chats WHERE id = ?1 AND user_id = ?2').bind(chatId, userId).first<{ wa_id: string }>();
	const conn = await env.DB.prepare('SELECT * FROM wa_connections WHERE user_id = ?1').bind(userId).first<ConnectionRow>();
	if (!chat || !conn) throw new Error('Chat not found');
	await sendText(env, conn, chat.wa_id, body);
	await record(env, chatId, 'team', body);
	await env.DB.prepare('UPDATE wa_chats SET needs_human = 0 WHERE id = ?1').bind(chatId).run();
}

/** Answers WhatsApp's one-time webhook check by matching the verify token to an owner. */
export async function verifyWebhook(env: Env, mode: string | null, token: string | null, challenge: string | null): Promise<Response> {
	await ensureTables(env);
	if (mode !== 'subscribe' || !token || !challenge) return new Response('Forbidden', { status: 403 });
	if (token === (await platformVerifyToken(env))) return new Response(challenge, { status: 200 });
	const found = await env.DB.prepare('SELECT user_id FROM wa_connections WHERE verify_token = ?1').bind(token).first();
	return found ? new Response(challenge, { status: 200 }) : new Response('Forbidden', { status: 403 });
}

async function validSignature(env: Env, raw: string, header: string | null): Promise<boolean> {
	const secret = (env as unknown as { META_APP_SECRET?: string }).META_APP_SECRET;
	if (!secret) return false;
	if (!header?.startsWith('sha256=')) return false;
	const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
	const expected = header.slice(7).match(/../g)?.map((h) => parseInt(h, 16));
	if (!expected || expected.length !== 32) return false;
	return crypto.subtle.verify('HMAC', key, new Uint8Array(expected), new TextEncoder().encode(raw));
}

/** Reads a webhook delivery. Returns false when the signature is wrong; the work itself is meant for waitUntil. */
export async function acceptWebhook(env: Env, raw: string, signature: string | null): Promise<{ ok: boolean; work: Promise<void> }> {
	if (!(await validSignature(env, raw, signature))) return { ok: false, work: Promise.resolve() };
	let payload: WebhookPayload;
	try {
		payload = JSON.parse(raw) as WebhookPayload;
	} catch {
		return { ok: true, work: Promise.resolve() };
	}
	return { ok: true, work: processPayload(env, payload).catch((error) => console.error('Anni webhook failed', error instanceof Error ? error.message : error)) };
}

async function processPayload(env: Env, payload: WebhookPayload): Promise<void> {
	await ensureTables(env);
	for (const entry of payload.entry ?? []) {
		for (const change of entry.changes ?? []) {
			const value = change.value;
			const phoneId = value?.metadata?.phone_number_id;
			if (!value || !phoneId) continue;
			// Messages to AlwaysBro's own number come from owners talking to their team.
			if (phoneId === platformLine(env)?.phoneId) {
				for (const message of value.messages ?? []) {
					if (message.id && message.from) await handleOwnerMessage(env, { id: message.id, from: message.from, type: message.type, text: message.text, audio: message.audio, image: message.image, video: message.video, document: message.document, interactive: message.interactive });
				}
				continue;
			}
			const conn = await env.DB.prepare('SELECT * FROM wa_connections WHERE phone_number_id = ?1').bind(phoneId).first<ConnectionRow>();
			if (!conn) continue;
			for (const message of value.messages ?? []) {
				if (!message.id || !message.from) continue;
				const name = value.contacts?.find((c) => c.wa_id === message.from)?.profile?.name ?? null;
				await handleMessage(env, conn, message, name);
			}
		}
	}
}

async function handleMessage(env: Env, conn: ConnectionRow, message: WaMessage, name: string | null): Promise<void> {
	const waId = message.from as string;
	const chatId = `${conn.user_id}:${waId}`;
	const fromAd = message.referral?.source_type === 'ad';
	await env.DB.prepare(
		`INSERT INTO wa_chats (id, user_id, wa_id, name, source, ad_headline, last_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)
		 ON CONFLICT(id) DO UPDATE SET name = COALESCE(?4, name), source = CASE WHEN ?5 = 'ad' THEN 'ad' ELSE source END, ad_headline = COALESCE(?6, ad_headline)`,
	)
		.bind(chatId, conn.user_id, waId, name, fromAd ? 'ad' : 'direct', fromAd ? (message.referral?.headline ?? null) : null, Date.now())
		.run();

	const isText = message.type === 'text' && Boolean(message.text?.body);
	const text = isText ? (message.text?.body as string).slice(0, MAX_TEXT) : '[photo, voice or file]';
	// A repeated delivery of the same message id is ignored.
	if (!(await record(env, chatId, 'customer', text, `wamid:${message.id}`))) return;

	const chat = await env.DB.prepare('SELECT needs_human FROM wa_chats WHERE id = ?1').bind(chatId).first<{ needs_human: number }>();
	if (conn.auto_reply !== 1 || chat?.needs_human === 1) return;

	let reply = NON_TEXT_REPLY;
	let needsHuman = false;
	let contact = '';
	if (isText && !(await chargeReply(env, conn.user_id, 'Anni'))) {
		reply = 'Thanks for your message. Our team will reply to you shortly.';
		needsHuman = true;
	} else if (isText) {
		const [site, stored, brand, learned] = await Promise.all([getSiteById(env, conn.app_id), getBot(env, conn.app_id), getSiteBrand(env, conn.app_id), getSiteKnowledge(env, conn.app_id)]);
		const bot: JackBot = stored ?? { appId: conn.app_id, userId: conn.user_id, businessName: '', knowledge: '', tone: 'friendly', greeting: '', enabled: true };
		const answer = await askJack(env, bot, site, brand, await history(env, chatId, `wamid:${message.id}`), text, ANNI, learned?.knowledge ?? '');
		reply = answer.reply;
		needsHuman = answer.needsHuman;
		contact = answer.contact;
	}
	await sendText(env, conn, waId, reply);
	await record(env, chatId, 'anni', reply);
	if (needsHuman) {
		await env.DB.prepare('UPDATE wa_chats SET needs_human = 1 WHERE id = ?1').bind(chatId).run();
		await saveLead(env, { appId: conn.app_id, visitorId: `wa-${waId}`, contact: contact || `+${waId}`, note: text.slice(0, 300) });
	}
}

async function history(env: Env, chatId: string, excludeId: string): Promise<ChatTurn[]> {
	const rows = await env.DB.prepare('SELECT sender, body FROM wa_messages WHERE chat_id = ?1 AND id != ?2 ORDER BY at DESC LIMIT ?3').bind(chatId, excludeId, HISTORY_LIMIT).all<{ sender: string; body: string }>();
	return rows.results.reverse().map((r) => ({ role: r.sender === 'customer' ? 'user' : 'assistant', content: r.body }));
}

interface GraphList<T> {
	data: T[];
}

const digits = (value: string): string => value.replace(/\D/g, '');

/** The platform-wide verify token Meta checks when the WhatsApp webhook is registered. */
export const platformVerifyToken = (env: Env): Promise<string> => sign(env, 'anni-webhook');

/**
 * Connects WhatsApp from the owner's Meta sign-in and the business number alone:
 * finds the number among their WhatsApp Business accounts, subscribes the app to it and saves the link.
 */
export async function autoConnectAnni(env: Env, userId: string, input: { number: string; appId: string }): Promise<void> {
	await ensureTables(env);
	const wanted = digits(input.number);
	if (wanted.length < 10) throw new Error('Enter your WhatsApp Business number with country code');
	if (!(await getOwnedSite(env, userId, input.appId))) throw new Error('Choose one of your websites');
	const conn = await getConnection(env, userId);
	if (!conn?.user_token) throw new Error('Allow Meta first: press "Allow ads and WhatsApp" and sign in with the Facebook account that owns your WhatsApp Business account.');
	const sealed = conn.user_token;
	const token = await unseal(env, sealed);
	const query = (path: string): string => `${GRAPH}/${path}${path.includes('?') ? '&' : '?'}access_token=${encodeURIComponent(token)}`;

	let found: { phoneId: string; display: string; wabaId: string } | null = null;
	try {
		const businesses = await graph<GraphList<{ id: string }>>(query('me/businesses?fields=id'));
		for (const business of businesses.data) {
			for (const edge of ['owned_whatsapp_business_accounts', 'client_whatsapp_business_accounts']) {
				const wabas = await graph<GraphList<{ id: string }>>(query(`${business.id}/${edge}?fields=id`)).catch(() => ({ data: [] as Array<{ id: string }> }));
				for (const waba of wabas.data) {
					const numbers = await graph<GraphList<{ id: string; display_phone_number?: string }>>(query(`${waba.id}/phone_numbers?fields=id,display_phone_number`)).catch(() => ({ data: [] as Array<{ id: string; display_phone_number?: string }> }));
					const match = numbers.data.find((n) => {
						const d = digits(n.display_phone_number ?? '');
						return d.length >= 10 && (d.endsWith(wanted.slice(-10)) || wanted.endsWith(d.slice(-10)));
					});
					if (match) found = { phoneId: match.id, display: match.display_phone_number ?? `+${wanted}`, wabaId: waba.id };
				}
			}
		}
	} catch (error) {
		const reason = error instanceof Error ? error.message : '';
		throw new Error(`Meta did not let us look up your WhatsApp numbers. Press "Allow ads and WhatsApp" again and tick every permission. ${reason}`.trim());
	}
	if (!found) throw new Error('That number is not in the WhatsApp Business account of this Facebook login. Check the number, or sign in with the account that owns it.');

	// Messages for this number now reach the platform webhook; failure here is reported but does not undo the link.
	await graph(`${GRAPH}/${found.wabaId}/subscribed_apps`, { method: 'POST', headers: { authorization: `Bearer ${token}` } }).catch(() => undefined);
	const appId = (env as unknown as Record<string, string | undefined>).META_APP_ID;
	const secret = (env as unknown as Record<string, string | undefined>).META_APP_SECRET;
	if (appId && secret) {
		const body = new URLSearchParams({
			object: 'whatsapp_business_account',
			callback_url: `https://${env.CUSTOM_DOMAIN}/api/anni/webhook`,
			verify_token: await platformVerifyToken(env),
			fields: 'messages',
			access_token: `${appId}|${secret}`,
		});
		await graph(`${GRAPH}/${appId}/subscriptions`, { method: 'POST', body }).catch((error) => console.error('Anni webhook subscription failed', error instanceof Error ? error.message : error));
	}

	const existing = await env.DB.prepare('SELECT verify_token FROM wa_connections WHERE user_id = ?1').bind(userId).first<{ verify_token: string }>();
	await env.DB.prepare(
		`INSERT INTO wa_connections (user_id, phone_number_id, token, verify_token, display_number, app_id, auto_reply, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, 1, ?7)
		 ON CONFLICT(user_id) DO UPDATE SET phone_number_id = ?2, token = ?3, display_number = ?5, app_id = ?6`,
	)
		.bind(userId, found.phoneId, sealed, existing?.verify_token ?? randomToken(), found.display, input.appId, Date.now())
		.run();
}
