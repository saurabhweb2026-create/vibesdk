// Owners talk to their AlwaysBro team on WhatsApp. The owner adds their number, sends the link message
// from that number once, and from then on Bob reads every text or voice note and puts the team to work.
import { getAgentStub } from '../../agents';
import { checkUsageAndBalance } from '../rate-limit/usageChecker';
import { GRAPH, graph } from '../meta/metaGraph';
import { transcribe } from './stt';
import { FILE_LIMITS, LIMITS_TEXT, mb, ownerFileUrl, readDocument, storeOwnerFile, type FileKind } from './ownerMedia';
import type { ImageAttachment, SupportedImageMimeType } from '../../types/image-attachment';
import { voiceTurn, type VoiceAction, type VoiceHistoryTurn } from './voice';
import { DONE_NOW, doNow } from './voiceActions';
import { handleDesk, isGreeting, sendButtons, sendMenu } from './bobDesk';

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

export interface LineStatus {
	/** Which of the four settings are present. */
	settings: { phoneId: boolean; number: boolean; token: boolean; businessId: boolean; appSecret: boolean };
	/** The number and business name Meta reports for the line, when the token works. */
	displayNumber: string | null;
	verifiedName: string | null;
	/** True once Meta sends this line's messages to this site. */
	connected: boolean;
	webhookUrl: string;
	error: string | null;
}

const webhookUrl = (env: Env): string => `https://${env.CUSTOM_DOMAIN}/api/anni/webhook`;

/** Checks AlwaysBro's WhatsApp line: settings, the token, and where Meta sends its messages. */
export async function lineStatus(env: Env): Promise<LineStatus> {
	const v = vars(env);
	const line = platformLine(env);
	const businessId = v.ALWAYSBRO_WA_BUSINESS_ID?.trim();
	const status: LineStatus = {
		settings: { phoneId: Boolean(v.ALWAYSBRO_WA_PHONE_ID?.trim()), number: Boolean(v.ALWAYSBRO_WA_NUMBER?.trim()), token: Boolean(v.ALWAYSBRO_WA_TOKEN?.trim()), businessId: Boolean(businessId), appSecret: Boolean(v.META_APP_SECRET?.trim()) },
		displayNumber: null,
		verifiedName: null,
		connected: false,
		webhookUrl: webhookUrl(env),
		error: null,
	};
	if (!line) return status;
	try {
		const phone = await graph<{ display_phone_number?: string; verified_name?: string }>(`${GRAPH}/${line.phoneId}?fields=display_phone_number,verified_name`, { headers: { authorization: `Bearer ${line.token}` } });
		status.displayNumber = phone.display_phone_number ?? null;
		status.verifiedName = phone.verified_name ?? null;
		if (businessId) {
			const apps = await graph<{ data?: Array<{ override_callback_uri?: string; whatsapp_business_api_data?: { id?: string } }> }>(`${GRAPH}/${businessId}/subscribed_apps`, { headers: { authorization: `Bearer ${line.token}` } });
			status.connected = (apps.data ?? []).some((a) => a.override_callback_uri === status.webhookUrl);
		}
	} catch (error) {
		status.error = error instanceof Error ? error.message : 'Meta did not answer';
	}
	return status;
}

/**
 * Meta rejects per-account callback overrides until the app has a default WhatsApp webhook.
 * Sets one pointing at this site only when the app has none, so an existing default is never replaced.
 */
async function ensureAppWebhook(env: Env, verifyToken: string): Promise<void> {
	const v = vars(env);
	const appId = v.META_APP_ID?.trim();
	const secret = v.META_APP_SECRET?.trim();
	if (!appId || !secret) throw new Error('Add META_APP_ID and META_APP_SECRET first');
	const appToken = `${appId}|${secret}`;
	const current = await graph<{ data?: Array<{ object?: string; active?: boolean }> }>(`${GRAPH}/${appId}/subscriptions?access_token=${encodeURIComponent(appToken)}`);
	if ((current.data ?? []).some((s) => s.object === 'whatsapp_business_account' && s.active !== false)) return;
	const body = new URLSearchParams({
		object: 'whatsapp_business_account',
		callback_url: webhookUrl(env),
		verify_token: verifyToken,
		fields: 'messages',
		access_token: appToken,
	});
	await graph(`${GRAPH}/${appId}/subscriptions`, { method: 'POST', body });
}

/** Tells Meta to send this line's messages to this site (the live site or the test copy, whichever runs this). */
export async function connectLine(env: Env, verifyToken: string): Promise<LineStatus> {
	const line = platformLine(env);
	const businessId = vars(env).ALWAYSBRO_WA_BUSINESS_ID?.trim();
	if (!line || !businessId) throw new Error('Add the four WhatsApp settings first');
	await ensureAppWebhook(env, verifyToken);
	const url = `${GRAPH}/${businessId}/subscribed_apps`;
	const headers = { authorization: `Bearer ${line.token}`, 'content-type': 'application/json' };
	// Meta only accepts a callback override once the app itself is subscribed to the account.
	await graph(url, { method: 'POST', headers, body: '{}' });
	await graph(url, {
		method: 'POST',
		headers,
		body: JSON.stringify({ override_callback_uri: webhookUrl(env), verify_token: verifyToken }),
	});
	return lineStatus(env);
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
		env.DB.prepare('CREATE TABLE IF NOT EXISTS owner_wa_files (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, kind TEXT NOT NULL, name TEXT NOT NULL, mime TEXT NOT NULL, file_key TEXT NOT NULL, content TEXT NOT NULL DEFAULT \'\', used INTEGER NOT NULL DEFAULT 0, at INTEGER NOT NULL)'),
		env.DB.prepare('CREATE INDEX IF NOT EXISTS owner_wa_files_user ON owner_wa_files (user_id, used, at)'),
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

interface IncomingMedia {
	id?: string;
	mime_type?: string;
	caption?: string;
	filename?: string;
}

export interface OwnerIncoming {
	id: string;
	from: string;
	type?: string;
	text?: { body?: string };
	audio?: IncomingMedia;
	image?: IncomingMedia;
	video?: IncomingMedia;
	document?: IncomingMedia;
	/** A tap on one of Bob's menu rows or buttons. */
	interactive?: { type?: string; list_reply?: { id?: string; title?: string }; button_reply?: { id?: string; title?: string } };
}

/** A file the owner sent, waiting for (or carrying) an instruction. */
interface OwnerFile {
	id: string;
	kind: FileKind;
	name: string;
	mime: string;
	fileKey: string;
	content: string;
}

/** Files sent this long before an instruction still belong to it. */
const FILE_WINDOW_MS = 30 * 60 * 1000;
const MAX_FILES_PER_REQUEST = 5;
const VISION_IMAGE_TYPES: readonly string[] = ['image/png', 'image/jpeg', 'image/webp'];

async function send(env: Env, line: PlatformLine, to: string, body: string): Promise<void> {
	await graph(`${GRAPH}/${line.phoneId}/messages`, {
		method: 'POST',
		headers: { authorization: `Bearer ${line.token}`, 'content-type': 'application/json' },
		body: JSON.stringify({ messaging_product: 'whatsapp', to, type: 'text', text: { body: body.slice(0, 4000) } }),
	});
}

class TooLarge extends Error {
	constructor(readonly size: number, readonly kind: FileKind) {
		super('too large');
	}
}

/** Downloads a file from WhatsApp, refusing anything over the limit for its kind before fetching it. */
async function download(line: PlatformLine, mediaId: string, kind: FileKind): Promise<{ bytes: Uint8Array; mime: string }> {
	const meta = await graph<{ url?: string; mime_type?: string; file_size?: number }>(`${GRAPH}/${mediaId}`, { headers: { authorization: `Bearer ${line.token}` } });
	if (!meta.url) throw new Error('No download address');
	if ((meta.file_size ?? 0) > FILE_LIMITS[kind]) throw new TooLarge(meta.file_size ?? 0, kind);
	const res = await fetch(meta.url, { headers: { authorization: `Bearer ${line.token}` } });
	if (!res.ok) throw new Error(`Download answered ${res.status}`);
	const bytes = new Uint8Array(await res.arrayBuffer());
	if (bytes.length > FILE_LIMITS[kind]) throw new TooLarge(bytes.length, kind);
	return { bytes, mime: meta.mime_type ?? 'application/octet-stream' };
}

const KIND_WORD: Record<FileKind, string> = { image: 'photo', video: 'video', audio: 'audio file', document: 'document' };

/** Keeps a photo, video or document and, for documents, reads what is written in it. */
async function keepFile(env: Env, line: PlatformLine, userId: string, kind: FileKind, media: IncomingMedia): Promise<{ file: OwnerFile; note: string }> {
	const { bytes, mime } = await download(line, media.id as string, kind);
	const name = media.filename?.slice(0, 120) || `${KIND_WORD[kind]}`;
	const fileKey = await storeOwnerFile(env, bytes, mime, name);
	const read = kind === 'document' ? await readDocument(env, bytes, mime, name) : { text: '', note: '' };
	const file: OwnerFile = { id: crypto.randomUUID(), kind, name, mime, fileKey, content: read.text };
	await env.DB.prepare('INSERT INTO owner_wa_files (id, user_id, kind, name, mime, file_key, content, used, at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, 0, ?8)')
		.bind(file.id, userId, kind, name, mime, fileKey, read.text, Date.now())
		.run();
	return { file, note: read.note };
}

/** Files sent in the last half hour that no instruction has used yet. */
async function waitingFiles(env: Env, userId: string): Promise<OwnerFile[]> {
	const rows = await env.DB.prepare('SELECT id, kind, name, mime, file_key, content FROM owner_wa_files WHERE user_id = ?1 AND used = 0 AND at > ?2 ORDER BY at ASC LIMIT ?3')
		.bind(userId, Date.now() - FILE_WINDOW_MS, MAX_FILES_PER_REQUEST)
		.all<{ id: string; kind: FileKind; name: string; mime: string; file_key: string; content: string }>();
	return rows.results.map((r) => ({ id: r.id, kind: r.kind, name: r.name, mime: r.mime, fileKey: r.file_key, content: r.content }));
}

async function markUsed(env: Env, files: OwnerFile[]): Promise<void> {
	if (!files.length) return;
	await env.DB.batch(files.map((f) => env.DB.prepare('UPDATE owner_wa_files SET used = 1 WHERE id = ?1').bind(f.id)));
}

/** How the files are described to the team, with their addresses and any words read from documents. */
function describeFiles(env: Env, files: OwnerFile[]): string {
	return files
		.map((f, i) => {
			const head = `File ${i + 1}: a ${KIND_WORD[f.kind]} "${f.name}" (${f.mime}) at ${ownerFileUrl(env, f.fileKey)}`;
			return f.content ? `${head}\nWhat it says:\n${f.content}` : head;
		})
		.join('\n\n');
}

/** Photos the builder can look at, as well as use by address. */
async function visionImages(env: Env, files: OwnerFile[]): Promise<ImageAttachment[]> {
	const out: ImageAttachment[] = [];
	for (const f of files) {
		if (f.kind !== 'image' || !VISION_IMAGE_TYPES.includes(f.mime)) continue;
		const stored = await env.VibecoderStore.get(`owner-file:${f.fileKey}`, 'arrayBuffer');
		if (!stored) continue;
		const bytes = new Uint8Array(stored);
		let binary = '';
		for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
		out.push({ id: f.id, filename: f.name, mimeType: f.mime as SupportedImageMimeType, base64Data: btoa(binary), size: bytes.length });
	}
	return out;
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
async function carryOut(env: Env, userId: string, action: Pick<VoiceAction, 'task' | 'path'> & { type: string }, files: OwnerFile[]): Promise<string> {
	const { type, task: rawTask, path } = action;
	const attached = files.length ? `\n\nThe owner sent these files on WhatsApp. Use them as asked; photos and videos can be placed on the website using their address.\n${describeFiles(env, files)}` : '';
	const task = rawTask + attached;
	switch (type) {
		case 'edit': {
			const app = await latestSite(env, userId, '');
			if (!app) return `You have no website yet. Start one here: ${site(env, '/')}`;
			const usage = await checkUsageAndBalance(env, userId);
			if (!usage.allowed) return `I could not start the change: ${usage.reason ?? 'your limit is reached for now'}. Open ${site(env, `/chat/${app.id}`)} to see your options.`;
			const agent = await getAgentStub(env, app.id);
			const images = await visionImages(env, files);
			await agent.handleUserInput(task, images.length ? images : undefined);
			await markUsed(env, files);
			return `Jack is working on "${app.title}" now. Watch it here: ${site(env, `/chat/${app.id}`)}`;
		}
		case 'open': {
			const app = await latestSite(env, userId, task);
			return app ? `Here it is: ${site(env, `/chat/${app.id}`)}` : `You have no website yet. Start one here: ${site(env, '/')}`;
		}
		case 'build':
			await markUsed(env, files);
			return `Tap to start, Jack builds it from your words: ${site(env, `/?build=${encodeURIComponent(task.slice(0, 1800))}`)}`;
		case 'ads':
			await markUsed(env, files);
			return `John is ready with your ad: ${site(env, `/john?say=${encodeURIComponent(task.slice(0, 1800))}`)}`;
		case 'support':
			return `See how Maria answers it: ${site(env, `/jack?say=${encodeURIComponent(task)}`)}`;
		case 'whatsapp':
			return `Your customer chats: ${site(env, '/anni')}`;
		case 'go':
		case 'wardrobe':
			await markUsed(env, files);
			return path ? `Here you go: ${site(env, path)}` : '';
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
			const { bytes } = await download(line, message.audio.id, 'audio');
			text = (await transcribe(env, bytes, null)).text;
		} catch (error) {
			if (error instanceof TooLarge) {
				await send(env, line, from, `That voice note is ${mb(error.size)}. Please keep voice notes under ${mb(FILE_LIMITS.audio)}.`);
				return;
			}
			console.error('Voice note failed', error instanceof Error ? error.message : error);
		}
		if (!text) {
			await send(env, line, from, 'Sorry, I could not hear that voice note. Please send it again or type your message.');
			return;
		}
	}

	const code = /code[:\s]*([A-Z0-9]{6})/i.exec(text)?.[1]?.toUpperCase();
	// Several accounts may have saved this number; a link code picks the account it was issued to.
	const claimed = code
		? await env.DB.prepare('SELECT user_id FROM owner_whatsapp WHERE number = ?1 AND code = ?2 LIMIT 1').bind(from, code).first<{ user_id: string }>()
		: null;
	if (claimed) {
		// The same number can only be linked to one account at a time.
		await env.DB.prepare('UPDATE owner_whatsapp SET verified = 0 WHERE number = ?1 AND user_id != ?2').bind(from, claimed.user_id).run();
		await env.DB.prepare('UPDATE owner_whatsapp SET verified = 1, updated_at = ?2 WHERE user_id = ?1').bind(claimed.user_id, Date.now()).run();
		await send(env, line, from, 'You are linked! This is your AlwaysBro team on WhatsApp. Tell me what you need by text or voice note, or pick a teammate from the menu below.');
		await sendMenu(env, line, from, claimed.user_id, '');
		return;
	}
	const owner = await env.DB.prepare('SELECT user_id FROM owner_whatsapp WHERE number = ?1 AND verified = 1 LIMIT 1').bind(from).first<{ user_id: string }>();
	if (!owner) {
		await send(env, line, from, `Hi! This number is not linked to an AlwaysBro account yet. Open ${site(env, '/settings')} and add this WhatsApp number, then tap "Chat on WhatsApp" to link it.`);
		return;
	}
	// Menu rows and buttons Bob sent come back as taps; they are handled before anything else.
	const replyId = message.type === 'interactive' ? (message.interactive?.list_reply?.id ?? message.interactive?.button_reply?.id ?? '') : '';
	if (replyId) {
		if (!(await remember(env, owner.user_id, 'user', `[tapped ${message.interactive?.list_reply?.title ?? message.interactive?.button_reply?.title ?? replyId}]`, `wamid:${message.id}`))) return;
		try {
			await handleDesk(env, line, from, owner.user_id, { text: '', replyId });
		} catch (error) {
			console.error('Bob menu failed', error instanceof Error ? error.message : error);
			await send(env, line, from, 'Sorry, that did not work. Please try again.');
		}
		return;
	}
	if (text && isGreeting(text)) {
		if (!(await remember(env, owner.user_id, 'user', text, `wamid:${message.id}`))) return;
		await sendMenu(env, line, from, owner.user_id, '');
		return;
	}
	const kind: FileKind | null = message.type === 'image' || message.type === 'video' || message.type === 'document' ? message.type : null;
	const media = kind ? message[kind] : undefined;
	if (kind && media?.id) {
		if (!(await remember(env, owner.user_id, 'user', `[sent a ${KIND_WORD[kind]}]`, `wamid:${message.id}`))) return;
		let note = '';
		try {
			note = (await keepFile(env, line, owner.user_id, kind, media)).note;
		} catch (error) {
			if (error instanceof TooLarge) {
				await send(env, line, from, `That ${KIND_WORD[kind]} is ${mb(error.size)}, which is too big for me. Please send ${LIMITS_TEXT}.`);
			} else {
				console.error('File download failed', error instanceof Error ? error.message : error);
				await send(env, line, from, `Sorry, I could not open that ${KIND_WORD[kind]}. Please send it again.`);
			}
			return;
		}
		const caption = media.caption?.trim() ?? '';
		if (!caption) {
			const ask = kind === 'document' ? 'Got your document. What should the team do with it? For example: "update my menu prices from this" or "add this brochure to my website".' : `Got your ${KIND_WORD[kind]}. What should the team do with it? For example: "put it on my homepage" or "make a post with it".`;
			await send(env, line, from, note ? `${note}\n\n${ask}` : ask);
			return;
		}
		text = caption;
		if (note) await send(env, line, from, note);
	} else if (message.type === 'sticker' || message.type === 'location' || message.type === 'contacts') {
		await send(env, line, from, `I can read text, voice notes, ${LIMITS_TEXT}.`);
		return;
	} else {
		if (!text) {
			await send(env, line, from, `I can read text, voice notes, ${LIMITS_TEXT}.`);
			return;
		}
		if (!(await remember(env, owner.user_id, 'user', text, `wamid:${message.id}`))) return;
	}

	const files = await waitingFiles(env, owner.user_id);
	let desk: Awaited<ReturnType<typeof handleDesk>> = { handled: false };
	try {
		desk = await handleDesk(env, line, from, owner.user_id, { text, replyId: '' });
	} catch (error) {
		console.error('Bob desk failed', error instanceof Error ? error.message : error);
	}
	if (desk.handled) return;
	if (desk.action) {
		try {
			const done = await carryOut(env, owner.user_id, { type: desk.action.type, task: desk.action.task, path: '' }, files);
			await sendButtons(line, from, done || 'On it.', [{ id: 'bob:schedule', title: 'Schedule a task' }, { id: 'bob:today', title: "Today's summary" }]);
			await remember(env, owner.user_id, 'assistant', done);
		} catch (error) {
			console.error('WhatsApp action failed', error instanceof Error ? error.message : error);
			await send(env, line, from, `I could not start that from here. Please open ${site(env, '/')} and try again.`);
		}
		return;
	}
	const said = desk.forward ?? text;
	const withFiles = files.length ? `${said}\n\n(The owner also sent ${files.length} file${files.length === 1 ? '' : 's'}: ${files.map((f) => `${KIND_WORD[f.kind]} "${f.name}"`).join(', ')}.)` : said;

	try {
		const turn = await voiceTurn(env, { text: withFiles, history: await recentTurns(env, owner.user_id), speaker: 'bob', lang: '', page: 'WhatsApp chat' });
		let extra = '';
		try {
			extra = DONE_NOW.has(turn.action.type) ? await doNow(env, owner.user_id, turn.action, from) : await carryOut(env, owner.user_id, turn.action, files);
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
