// Owners talk to their AlwaysBro team on WhatsApp. The owner adds their number, sends the link message
// from that number once, and from then on Bob reads every text or voice note and puts the team to work.
import { getAgentStub } from '../../agents';
import { checkUsageAndBalance } from '../rate-limit/usageChecker';
import { GRAPH, graph } from '../meta/metaGraph';
import { transcribe } from './stt';
import { voiceTurn, type VoiceHistoryTurn } from './voice';

interface PlatformLine {
	phoneId: string;
	token: string;
	/** The number owners message, digits only with country code. */
	number: string;
}

type Vars = Record<string, string | undefined>;
const vars = (env: Env) => env as unknown as Vars;

/** AlwaysBro's own WhatsApp Business number, set with ALWAYSBRO_WA_PHONE_ID, ALWAYSBRO_WA_NUMBER and ALWAYSBRO_WA_TOKEN. */
export function platformLine(env: Env): PlatformLine | null {
	const v = vars(env);
	const phoneId = v.ALWAYSBRO_WA_PHONE_ID?.trim();
	const token = v.ALWAYSBRO_WA_TOKEN?.trim();
	const number = (v.ALWAYSBRO_WA_NUMBER ?? '').replace(/\D/g, '');
	return phoneId && token && number ? { phoneId, token, number } : null;
}

export interface OwnerWhatsApp {
	/** Digits with country code, or null when none is saved. */
	number: string | null;
	verified: boolean;
	/** False until AlwaysBro's own WhatsApp number is set up. */
	available: boolean;
	/** Opens WhatsApp with the link message ready to send. */
	chatLink: string | null;
	/** AlwaysBro's number in a readable form. */
	teamNumber: string | null;
}

let ready = false;
async function ensureTables(env: Env): Promise<void> {
	if (ready) return;
	await env.DB.batch([
		env.DB.prepare('CREATE TABLE IF NOT EXISTS owner_whatsapp (user_id TEXT PRIMARY KEY, number TEXT NOT NULL, code TEXT NOT NULL, verified INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL)'),
		env.DB.prepare('CREATE INDEX IF NOT EXISTS owner_whatsapp_number ON owner_whatsapp (number)'),
		env.DB.prepare('CREATE TABLE IF NOT EXISTS owner_wa_messages (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, role TEXT NOT NULL, body TEXT NOT NULL, at INTEGER NOT NULL)'),
		env.DB.prepare('CREATE INDEX IF NOT EXISTS owner_wa_messages_user ON owner_wa_messages (user_id, at)'),
	]);
	ready = true;
}

/** Indian mobile numbers may be typed with or without +91; other countries need their code. */
export function normalizeNumber(raw: string): string {
	const digits = raw.replace(/\D/g, '').replace(/^00/, '');
	if (/^[6-9]\d{9}$/.test(digits)) return `91${digits}`;
	if (/^0[6-9]\d{9}$/.test(digits)) return `91${digits.slice(1)}`;
	if (/^\d{10,15}$/.test(digits)) return digits;
	throw new Error('Enter a WhatsApp number with 10 digits, or with your country code');
}

const pretty = (digits: string): string => (digits.startsWith('91') && digits.length === 12 ? `+91 ${digits.slice(2, 7)} ${digits.slice(7)}` : `+${digits}`);

const newCode = (): string => {
	const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
	const bytes = crypto.getRandomValues(new Uint8Array(6));
	return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
};

const linkMessage = (code: string): string => `Hi AlwaysBro! Link my account. Code: ${code}`;

function view(env: Env, row: { number: string; code: string; verified: number } | null): OwnerWhatsApp {
	const line = platformLine(env);
	const text = row ? (row.verified === 1 ? 'Hi team!' : linkMessage(row.code)) : 'Hi team!';
	return {
		number: row?.number ?? null,
		verified: row?.verified === 1,
		available: Boolean(line),
		chatLink: line && row ? `https://wa.me/${line.number}?text=${encodeURIComponent(text)}` : null,
		teamNumber: line ? pretty(line.number) : null,
	};
}

export async function getOwnerWhatsApp(env: Env, userId: string): Promise<OwnerWhatsApp> {
	await ensureTables(env);
	const row = await env.DB.prepare('SELECT number, code, verified FROM owner_whatsapp WHERE user_id = ?1').bind(userId).first<{ number: string; code: string; verified: number }>();
	return view(env, row ?? null);
}

/** Saves the owner's number. It is linked once they send the link message from it. */
export async function saveOwnerWhatsApp(env: Env, userId: string, raw: string): Promise<OwnerWhatsApp> {
	await ensureTables(env);
	const number = normalizeNumber(raw);
	const current = await env.DB.prepare('SELECT number, code, verified FROM owner_whatsapp WHERE user_id = ?1').bind(userId).first<{ number: string; code: string; verified: number }>();
	if (current?.number === number) return view(env, current);
	const code = newCode();
	const now = Date.now();
	await env.DB.prepare(
		'INSERT INTO owner_whatsapp (user_id, number, code, verified, created_at, updated_at) VALUES (?1, ?2, ?3, 0, ?4, ?4) ON CONFLICT(user_id) DO UPDATE SET number = ?2, code = ?3, verified = 0, updated_at = ?4',
	)
		.bind(userId, number, code, now)
		.run();
	return view(env, { number, code, verified: 0 });
}

export async function removeOwnerWhatsApp(env: Env, userId: string): Promise<void> {
	await ensureTables(env);
	await env.DB.prepare('DELETE FROM owner_whatsapp WHERE user_id = ?1').bind(userId).run();
}

/* ===================== messages from owners ===================== */

export interface OwnerIncoming {
	id: string;
	from: string;
	type?: string;
	text?: { body?: string };
	audio?: { id?: string; mime_type?: string };
}

async function send(env: Env, line: PlatformLine, to: string, body: string): Promise<void> {
	await graph(`${GRAPH}/${line.phoneId}/messages`, {
		method: 'POST',
		headers: { authorization: `Bearer ${line.token}`, 'content-type': 'application/json' },
		body: JSON.stringify({ messaging_product: 'whatsapp', to, type: 'text', text: { body: body.slice(0, 4000) } }),
	});
}

/** Downloads a voice note and writes down what was said. */
async function voiceNoteText(env: Env, line: PlatformLine, mediaId: string): Promise<string> {
	const meta = await graph<{ url?: string }>(`${GRAPH}/${mediaId}`, { headers: { authorization: `Bearer ${line.token}` } });
	if (!meta.url) return '';
	const res = await fetch(meta.url, { headers: { authorization: `Bearer ${line.token}` } });
	if (!res.ok) return '';
	const audio = new Uint8Array(await res.arrayBuffer());
	if (audio.length > 5_000_000) return '';
	return (await transcribe(env, audio, null)).text;
}

async function remember(env: Env, userId: string, role: 'user' | 'assistant', body: string, id: string = crypto.randomUUID()): Promise<boolean> {
	const done = await env.DB.prepare('INSERT OR IGNORE INTO owner_wa_messages (id, user_id, role, body, at) VALUES (?1, ?2, ?3, ?4, ?5)').bind(id, userId, role, body.slice(0, 1000), Date.now()).run();
	return done.meta.changes > 0;
}

async function recentTurns(env: Env, userId: string): Promise<VoiceHistoryTurn[]> {
	const rows = await env.DB.prepare('SELECT role, body FROM owner_wa_messages WHERE user_id = ?1 ORDER BY at DESC LIMIT 8').bind(userId).all<{ role: string; body: string }>();
	return rows.results.reverse().map((r) => ({ role: r.role === 'user' ? 'user' : 'assistant', content: r.body }));
}

async function latestSite(env: Env, userId: string, hint: string): Promise<{ id: string; title: string } | null> {
	const rows = await env.DB.prepare('SELECT id, title FROM apps WHERE user_id = ?1 AND (is_archived IS NULL OR is_archived = 0) ORDER BY updated_at DESC LIMIT 20').bind(userId).all<{ id: string; title: string }>();
	const wanted = hint.trim().toLowerCase();
	return (wanted && rows.results.find((a) => a.title.toLowerCase().includes(wanted))) || rows.results[0] || null;
}

const site = (env: Env, path: string): string => `https://${env.CUSTOM_DOMAIN}${path}`;

/** Carries out what Bob decided, and returns the line to add to his reply. */
async function carryOut(env: Env, userId: string, type: string, task: string): Promise<string> {
	switch (type) {
		case 'edit': {
			const app = await latestSite(env, userId, '');
			if (!app) return `You have no website yet. Start one here: ${site(env, '/')}`;
			const usage = await checkUsageAndBalance(env, userId);
			if (!usage.allowed) return `I could not start the change: ${usage.reason ?? 'your limit is reached for now'}. Open ${site(env, `/chat/${app.id}`)} to see your options.`;
			const agent = await getAgentStub(env, app.id);
			await agent.handleUserInput(task);
			return `Jack is working on "${app.title}" now. Watch it here: ${site(env, `/chat/${app.id}`)}`;
		}
		case 'open': {
			const app = await latestSite(env, userId, task);
			return app ? `Here it is: ${site(env, `/chat/${app.id}`)}` : `You have no website yet. Start one here: ${site(env, '/')}`;
		}
		case 'build':
			return `Tap to start, Jack builds it from your words: ${site(env, `/?build=${encodeURIComponent(task)}`)}`;
		case 'ads':
			return `John is ready with your ad: ${site(env, `/john?say=${encodeURIComponent(task)}`)}`;
		case 'support':
			return `See how Maria answers it: ${site(env, `/jack?say=${encodeURIComponent(task)}`)}`;
		case 'whatsapp':
			return `Your customer chats: ${site(env, '/anni')}`;
		case 'wardrobe':
			return `The wardrobe: ${site(env, '/wardrobe')}`;
		default:
			return '';
	}
}

/** Handles one message sent to AlwaysBro's own WhatsApp number. */
export async function handleOwnerMessage(env: Env, message: OwnerIncoming): Promise<void> {
	const line = platformLine(env);
	if (!line || !message.id || !message.from) return;
	await ensureTables(env);
	const from = message.from.replace(/\D/g, '');

	let text = message.type === 'text' ? (message.text?.body ?? '').trim() : '';
	if (message.type === 'audio' && message.audio?.id) {
		try {
			text = await voiceNoteText(env, line, message.audio.id);
		} catch (error) {
			console.error('Voice note failed', error instanceof Error ? error.message : error);
		}
		if (!text) {
			await send(env, line, from, 'Sorry, I could not hear that voice note. Please send it again or type your message.');
			return;
		}
	}

	const owner = await env.DB.prepare('SELECT user_id, code, verified FROM owner_whatsapp WHERE number = ?1 ORDER BY verified DESC, updated_at DESC LIMIT 1').bind(from).first<{ user_id: string; code: string; verified: number }>();
	const code = /code[:\s]*([A-Z0-9]{6})/i.exec(text)?.[1]?.toUpperCase();

	if (owner && owner.verified !== 1 && code === owner.code) {
		// The same number can only be linked to one account at a time.
		await env.DB.prepare('UPDATE owner_whatsapp SET verified = 0 WHERE number = ?1 AND user_id != ?2').bind(from, owner.user_id).run();
		await env.DB.prepare('UPDATE owner_whatsapp SET verified = 1, updated_at = ?2 WHERE user_id = ?1').bind(owner.user_id, Date.now()).run();
		await send(env, line, from, 'You are linked! This is your AlwaysBro team on WhatsApp. Just tell me what you need, by text or voice note. For example: "change my website heading to Fresh cakes daily" or "make a post for Diwali offers".');
		return;
	}
	if (!owner || owner.verified !== 1) {
		await send(env, line, from, `Hi! This number is not linked to an AlwaysBro account yet. Open ${site(env, '/settings')} and add this WhatsApp number, then tap "Chat on WhatsApp" to link it.`);
		return;
	}
	if (!text) {
		await send(env, line, from, 'I can read text and voice notes. Please type or record what you need.');
		return;
	}
	if (!(await remember(env, owner.user_id, 'user', text, `wamid:${message.id}`))) return;

	try {
		const turn = await voiceTurn(env, { text, history: await recentTurns(env, owner.user_id), speaker: 'bob', lang: '', page: 'WhatsApp chat' });
		let extra = '';
		try {
			extra = await carryOut(env, owner.user_id, turn.action.type, turn.action.task);
		} catch (error) {
			console.error('WhatsApp action failed', error instanceof Error ? error.message : error);
			extra = `I could not start that from here. Please open ${site(env, '/')} and try again.`;
		}
		const reply = [turn.reply, extra].filter(Boolean).join('\n\n');
		await send(env, line, from, reply);
		await remember(env, owner.user_id, 'assistant', turn.reply);
	} catch (error) {
		console.error('Owner WhatsApp turn failed', error instanceof Error ? error.message : error);
		await send(env, line, from, 'Sorry, I could not get that done just now. Please try again in a minute.');
	}
}
