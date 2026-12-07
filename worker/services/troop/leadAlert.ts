// Tells the business owner by email when Maria or Anni collects a new contact.

const MAX_ALERTS_PER_HOUR = 10;
const HOUR_MS = 3_600_000;
const escapeHtml = (s: string): string => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? c);

export async function sendLeadAlert(env: Env, appId: string, lead: { contact: string; note: string }): Promise<void> {
	try {
		const owner = await env.DB
			.prepare('SELECT u.email AS email, a.title AS title FROM apps a JOIN users u ON u.id = a.user_id WHERE a.id = ?1')
			.bind(appId)
			.first<{ email: string | null; title: string | null }>();
		if (!owner?.email) return;
		const recent = await env.DB
			.prepare('SELECT COUNT(*) AS n FROM jack_leads WHERE app_id = ?1 AND created_at > ?2')
			.bind(appId, Date.now() - HOUR_MS)
			.first<{ n: number }>();
		if ((recent?.n ?? 0) > MAX_ALERTS_PER_HOUR) return;
		const site = owner.title || 'your website';
		await env.EMAIL.send({
			to: owner.email,
			from: { email: 'noreply@alwaysbro.com', name: 'AlwaysBro' },
			subject: `New lead for ${site}`,
			text: `Maria collected a new contact for ${site}.\n\nContact: ${lead.contact}\nThey said: ${lead.note}\n\nOpen https://alwaysbro.com/jack to see the full chat.`,
			html: `<p>Maria collected a new contact for <b>${escapeHtml(site)}</b>.</p><p><b>Contact:</b> ${escapeHtml(lead.contact)}<br><b>They said:</b> ${escapeHtml(lead.note)}</p><p><a href="https://alwaysbro.com/jack">Open the full chat</a></p>`,
		});
	} catch (error) {
		console.error('Lead alert failed', error);
	}
}
