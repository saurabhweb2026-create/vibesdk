// The team's morning standup: one short email a day, each teammate reporting only what needs the owner.

import { hashCode } from '../auth/emailCode';

const IST_OFFSET_MS = 5.5 * 3_600_000;
const SEND_HOUR_IST = 8;
const ACTIVE_WINDOW_SEC = 30 * 86_400;
const BATCH_SIZE = 40;
const LEAD_WINDOW_MS = 24 * 3_600_000;
const ORIGIN = 'https://alwaysbro.com';

interface Candidate {
	id: string;
	email: string;
	name: string | null;
}

const escapeHtml = (s: string): string => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? c);

let tablesReady = false;

async function ensureTables(env: Env): Promise<void> {
	if (tablesReady) return;
	await env.DB.batch([
		env.DB.prepare('CREATE TABLE IF NOT EXISTS troop_morning_sent (user_id TEXT NOT NULL, day TEXT NOT NULL, PRIMARY KEY (user_id, day))'),
		env.DB.prepare('CREATE TABLE IF NOT EXISTS troop_morning_off (user_id TEXT PRIMARY KEY)'),
	]);
	tablesReady = true;
}

const unsubscribeToken = (env: Env, userId: string): Promise<string> => hashCode(env.JWT_SECRET, userId, 'morning-off');

export async function stopMorningNotes(env: Env, userId: string, token: string): Promise<boolean> {
	if (token !== (await unsubscribeToken(env, userId))) return false;
	await ensureTables(env);
	await env.DB.prepare('INSERT OR IGNORE INTO troop_morning_off (user_id) VALUES (?1)').bind(userId).run();
	return true;
}

async function count(env: Env, sql: string, ...binds: unknown[]): Promise<number> {
	try {
		return (await env.DB.prepare(sql).bind(...binds).first<{ n: number }>())?.n ?? 0;
	} catch {
		return 0;
	}
}

export async function sendMorningNotes(env: Env): Promise<void> {
	const ist = new Date(Date.now() + IST_OFFSET_MS);
	if (ist.getUTCHours() !== SEND_HOUR_IST) return;
	const day = ist.toISOString().slice(0, 10);
	try {
		await ensureTables(env);
		const nowSec = Math.floor(Date.now() / 1000);
		const { results } = await env.DB
			.prepare(
				`SELECT u.id AS id, u.email AS email, u.display_name AS name FROM users u
				 WHERE u.deleted_at IS NULL AND u.email IS NOT NULL AND u.last_active_at >= ?1
				   AND u.id NOT IN (SELECT user_id FROM troop_morning_off)
				   AND u.id NOT IN (SELECT user_id FROM troop_morning_sent WHERE day = ?2)
				   AND EXISTS (SELECT 1 FROM apps a WHERE a.user_id = u.id)
				 LIMIT ?3`,
			)
			.bind(nowSec - ACTIVE_WINDOW_SEC, day, BATCH_SIZE)
			.all<Candidate>();
		for (const user of results) {
			await env.DB.prepare('INSERT OR IGNORE INTO troop_morning_sent (user_id, day) VALUES (?1, ?2)').bind(user.id, day).run();
			await sendOne(env, user);
		}
	} catch (error) {
		console.error('Morning notes failed', error);
	}
}

const OWNED_SITES = 'SELECT id FROM apps WHERE user_id = ?1 UNION SELECT id FROM troop_businesses WHERE user_id = ?1';

async function sendOne(env: Env, user: Candidate): Promise<void> {
	const since = Date.now() - LEAD_WINDOW_MS;
	const [waiting, leads, scheduled, siteChatsWaiting, whatsappWaiting, adsRunning] = await Promise.all([
		count(env, "SELECT COUNT(*) AS n FROM troop_plan WHERE user_id = ?1 AND status = 'draft'", user.id),
		count(env, `SELECT COUNT(*) AS n FROM jack_leads WHERE created_at > ?2 AND app_id IN (${OWNED_SITES})`, user.id, since),
		count(env, "SELECT COUNT(*) AS n FROM meta_posts WHERE user_id = ?1 AND status = 'scheduled'", user.id),
		count(env, `SELECT COUNT(DISTINCT visitor_id) AS n FROM jack_messages WHERE needs_human = 1 AND created_at > ?2 AND app_id IN (${OWNED_SITES})`, user.id, since),
		count(env, 'SELECT COUNT(*) AS n FROM wa_chats WHERE user_id = ?1 AND needs_human = 1', user.id),
		count(env, "SELECT COUNT(*) AS n FROM meta_ads WHERE user_id = ?1 AND status = 'active'", user.id),
	]);
	const lines: string[] = [];
	if (waiting > 0) lines.push(`John: ${waiting} ${waiting === 1 ? 'post is' : 'posts are'} ready for you to approve.`);
	else if (scheduled === 0) lines.push('John: nothing is scheduled to go out. A quick post today keeps your name in front of people.');
	if (adsRunning > 0) lines.push(`John: ${adsRunning} ${adsRunning === 1 ? 'ad is' : 'ads are'} running.`);
	if (leads > 0) lines.push(`Maria and Anni: ${leads} new ${leads === 1 ? 'contact' : 'contacts'} came in since yesterday.`);
	if (siteChatsWaiting > 0) lines.push(`Maria: ${siteChatsWaiting} website ${siteChatsWaiting === 1 ? 'visitor is' : 'visitors are'} waiting for a person to reply.`);
	if (whatsappWaiting > 0) lines.push(`Anni: ${whatsappWaiting} WhatsApp ${whatsappWaiting === 1 ? 'chat needs' : 'chats need'} you.`);
	const needsOwner = waiting + leads + siteChatsWaiting + whatsappWaiting;
	if (lines.length === 0) return;

	const first = (user.name ?? '').trim().split(/\s+/)[0] || 'there';
	const stop = `${ORIGIN}/api/troop/morning-off?u=${encodeURIComponent(user.id)}&t=${await unsubscribeToken(env, user.id)}`;
	const subject = needsOwner > 0 ? `Team standup: ${needsOwner} ${needsOwner === 1 ? 'thing needs' : 'things need'} you today` : 'Team standup from your AlwaysBro team';
	try {
		await env.EMAIL.send({
			to: user.email,
			from: { email: 'noreply@alwaysbro.com', name: 'Your AlwaysBro team' },
			subject,
			text: `Good morning ${first}, here is today's standup.\n\n${lines.join('\n')}\n\nOpen AlwaysBro: ${ORIGIN}\n\nStop these emails: ${stop}`,
			html: `<p>Good morning ${escapeHtml(first)}, here is today's standup.</p>${lines.map((l) => `<p>${escapeHtml(l)}</p>`).join('')}<p><a href="${ORIGIN}">Open AlwaysBro</a></p><p style="color:#888;font-size:12px"><a href="${stop}">Stop these emails</a></p>`,
		});
	} catch (error) {
		console.error('Morning standup failed for one user', error);
	}
}
