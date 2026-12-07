// John's Meta connection: Facebook Page posts and Instagram publishing through the Graph API.
// Posts can go out now or on a schedule; a cron trigger sends the due ones.
import { GRAPH, fromB64, graph, seal, sign, unseal } from './metaGraph';

const SCOPES = ['pages_show_list', 'pages_manage_posts', 'pages_read_engagement', 'instagram_basic', 'instagram_content_publish'];
/** Extra permissions asked only when the owner turns on ads, so posting keeps working if Meta limits them. */
const ADS_SCOPES = ['ads_management', 'ads_read', 'business_management', 'whatsapp_business_management', 'whatsapp_business_messaging'];
const MEDIA_TTL_SECONDS = 30 * 24 * 60 * 60;
const MAX_SCHEDULE_MS = 28 * 24 * 60 * 60 * 1000;

export type MetaTarget = 'facebook' | 'instagram' | 'both';

export interface MetaStatus {
	configured: boolean;
	connected: boolean;
	pageName: string | null;
	instagramName: string | null;
	/** True when the owner allowed ads and WhatsApp on this sign-in. */
	permissionsGranted: boolean;
	/** True once the owner has allowed ads and an ad account is chosen. */
	adsReady: boolean;
	adAccountName: string | null;
	posts: MetaPostRow[];
}

export interface MetaPostRow {
	id: string;
	appId: string;
	target: MetaTarget;
	message: string;
	hasImage: boolean;
	hasVideo: boolean;
	status: 'scheduled' | 'publishing' | 'posted' | 'failed' | 'cancelled';
	scheduledAt: number | null;
	publishedAt: number | null;
	error: string | null;
	/** Reactions on the live post, summed over Facebook and Instagram; null until Meta has been asked. */
	likes: number | null;
	comments: number | null;
	shares: number | null;
}

export interface ConnectionRow {
	user_id: string;
	page_id: string;
	page_name: string;
	page_token: string;
	ig_id: string | null;
	ig_name: string | null;
	user_token: string | null;
	ad_account_id: string | null;
	ad_account_name: string | null;
}

interface PostRecord {
	id: string;
	user_id: string;
	app_id: string;
	target: MetaTarget;
	message: string;
	media_key: string | null;
	status: MetaPostRow['status'];
	scheduled_at: number | null;
	published_at: number | null;
	error: string | null;
	fb_post_id: string | null;
	ig_media_id: string | null;
	likes: number | null;
	comments: number | null;
	shares: number | null;
	results_at: number | null;
}

interface SecretConfig {
	META_APP_ID?: string;
	META_APP_SECRET?: string;
}

const config = (env: Env): SecretConfig => env as unknown as SecretConfig;
export const metaConfigured = (env: Env): boolean => Boolean(config(env).META_APP_ID && config(env).META_APP_SECRET);

let tablesReady = false;

async function ensureTables(env: Env): Promise<void> {
	if (tablesReady) return;
	await env.DB.prepare(
		'CREATE TABLE IF NOT EXISTS meta_connections (user_id TEXT PRIMARY KEY, page_id TEXT NOT NULL, page_name TEXT NOT NULL, page_token TEXT NOT NULL, ig_id TEXT, ig_name TEXT, connected_at INTEGER NOT NULL)',
	).run();
	await env.DB.prepare(
		'CREATE TABLE IF NOT EXISTS meta_posts (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, app_id TEXT NOT NULL, target TEXT NOT NULL, message TEXT NOT NULL, media_key TEXT, status TEXT NOT NULL, scheduled_at INTEGER, published_at INTEGER, error TEXT, created_at INTEGER NOT NULL)',
	).run();
	await env.DB.prepare('CREATE INDEX IF NOT EXISTS meta_posts_due ON meta_posts (status, scheduled_at)').run();
	for (const column of ['user_token TEXT', 'ad_account_id TEXT', 'ad_account_name TEXT']) {
		// Adding a column that already exists fails; that is the normal case after the first run.
		await env.DB.prepare(`ALTER TABLE meta_connections ADD COLUMN ${column}`).run().catch(() => undefined);
	}
	for (const column of ['fb_post_id TEXT', 'ig_media_id TEXT', 'likes INTEGER', 'comments INTEGER', 'shares INTEGER', 'results_at INTEGER']) {
		await env.DB.prepare(`ALTER TABLE meta_posts ADD COLUMN ${column}`).run().catch(() => undefined);
	}
	tablesReady = true;
}

const redirectUri = (env: Env): string => `https://${env.CUSTOM_DOMAIN}/api/meta/callback`;

export type ConnectMode = 'post' | 'ads' | 'wa';

export async function connectUrl(env: Env, userId: string, mode: ConnectMode = 'post'): Promise<string> {
	if (!metaConfigured(env)) throw new Error('Meta is not set up on this platform yet');
	const stamp = `${userId}.${Date.now()}.${mode}`;
	const state = `${stamp}.${await sign(env, stamp)}`;
	const url = new URL('https://www.facebook.com/v21.0/dialog/oauth');
	url.searchParams.set('client_id', config(env).META_APP_ID as string);
	url.searchParams.set('redirect_uri', redirectUri(env));
	url.searchParams.set('state', state);
	// Asks again for anything declined before, so Facebook shows the Page chooser again.
	url.searchParams.set('auth_type', 'rerequest');
	url.searchParams.set('scope', (mode === 'post' ? SCOPES : [...SCOPES, ...ADS_SCOPES]).join(','));
	return url.toString();
}

interface AccountsResponse {
	data: Array<{ id: string; name: string; access_token: string; instagram_business_account?: { id: string; username?: string } }>;
}

/** Pages the person granted on Facebook's permission screen, read from the token's own grants. */
async function pagesFromGrants(env: Env, userToken: string): Promise<AccountsResponse['data']> {
	try {
		const debug = new URL(`${GRAPH}/debug_token`);
		debug.searchParams.set('input_token', userToken);
		debug.searchParams.set('access_token', `${config(env).META_APP_ID}|${config(env).META_APP_SECRET}`);
		const info = await graph<{ data: { granular_scopes?: Array<{ scope: string; target_ids?: string[] }> } }>(debug.toString());
		const ids = new Set<string>();
		for (const grant of info.data.granular_scopes ?? []) {
			if (grant.scope.startsWith('pages_')) for (const id of grant.target_ids ?? []) ids.add(id);
		}
		const found: AccountsResponse['data'] = [];
		for (const id of [...ids].slice(0, 10)) {
			const page = new URL(`${GRAPH}/${id}`);
			page.searchParams.set('fields', 'id,name,access_token,instagram_business_account{id,username}');
			page.searchParams.set('access_token', userToken);
			const row = await graph<AccountsResponse['data'][number]>(page.toString()).catch(() => null);
			if (row?.access_token) found.push(row);
		}
		return found;
	} catch {
		return [];
	}
}

/** Finishes the sign-in: swaps the code for a long-lived token and saves the first Page (preferring one with Instagram). */
export async function completeConnect(env: Env, code: string, state: string): Promise<ConnectMode> {
	const parts = state.split('.');
	if (parts.length !== 4) throw new Error('Invalid sign-in state');
	const [userId, issued, mode, signature] = parts;
	if (signature !== (await sign(env, `${userId}.${issued}.${mode}`))) throw new Error('Invalid sign-in state');
	if (Date.now() - Number(issued) > 15 * 60 * 1000) throw new Error('The sign-in took too long. Please try again.');

	const base = new URL(`${GRAPH}/oauth/access_token`);
	base.searchParams.set('client_id', config(env).META_APP_ID as string);
	base.searchParams.set('client_secret', config(env).META_APP_SECRET as string);
	base.searchParams.set('redirect_uri', redirectUri(env));
	base.searchParams.set('code', code);
	const short = await graph<{ access_token: string }>(base.toString());

	const long = new URL(`${GRAPH}/oauth/access_token`);
	long.searchParams.set('grant_type', 'fb_exchange_token');
	long.searchParams.set('client_id', config(env).META_APP_ID as string);
	long.searchParams.set('client_secret', config(env).META_APP_SECRET as string);
	long.searchParams.set('fb_exchange_token', short.access_token);
	const user = await graph<{ access_token: string }>(long.toString());

	const accounts = new URL(`${GRAPH}/me/accounts`);
	accounts.searchParams.set('fields', 'id,name,access_token,instagram_business_account{id,username}');
	accounts.searchParams.set('access_token', user.access_token);
	let pages = (await graph<AccountsResponse>(accounts.toString())).data;
	// Pages owned through a Business Portfolio are missing from /me/accounts; the pages the person ticked on Facebook's screen are still listed in the token's grants.
	if (pages.length === 0) pages = await pagesFromGrants(env, user.access_token);
	const page = pages.find((p) => p.instagram_business_account) ?? pages[0];
	if (!page) {
		const me = await graph<{ name?: string }>(`${GRAPH}/me?fields=name&access_token=${encodeURIComponent(user.access_token)}`).catch(() => ({ name: undefined }));
		const who = me.name ? ` for ${me.name}` : '';
		throw new Error(`No Facebook Page was shared${who}. On Facebook's permission screen, tick your Page, or create one at facebook.com/pages/create, then connect again.`);
	}

	await ensureTables(env);
	await env.DB.prepare(
		`INSERT INTO meta_connections (user_id, page_id, page_name, page_token, ig_id, ig_name, connected_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)
		 ON CONFLICT(user_id) DO UPDATE SET page_id = ?2, page_name = ?3, page_token = ?4, ig_id = ?5, ig_name = ?6, connected_at = ?7`,
	)
		.bind(userId, page.id, page.name, await seal(env, page.access_token), page.instagram_business_account?.id ?? null, page.instagram_business_account?.username ?? null, Date.now())
		.run();

	if (mode === 'ads' || mode === 'wa') {
		const adAccounts = new URL(`${GRAPH}/me/adaccounts`);
		adAccounts.searchParams.set('fields', 'id,name,account_status');
		adAccounts.searchParams.set('access_token', user.access_token);
		const list = (await graph<{ data: Array<{ id: string; name: string; account_status: number }> }>(adAccounts.toString())).data;
		// Without an ad account the sign-in still serves WhatsApp, so the token is kept either way.
		const account = list.find((a) => a.account_status === 1) ?? list[0];
		await env.DB.prepare('UPDATE meta_connections SET user_token = ?2, ad_account_id = ?3, ad_account_name = ?4 WHERE user_id = ?1')
			.bind(userId, await seal(env, user.access_token), account?.id ?? null, account?.name ?? null)
			.run();
	}
	return mode === 'wa' ? 'wa' : mode === 'ads' ? 'ads' : 'post';
}

export async function getConnection(env: Env, userId: string): Promise<ConnectionRow | null> {
	await ensureTables(env);
	return env.DB.prepare('SELECT * FROM meta_connections WHERE user_id = ?1').bind(userId).first<ConnectionRow>();
}

export async function disconnect(env: Env, userId: string): Promise<void> {
	await ensureTables(env);
	await env.DB.prepare('DELETE FROM meta_connections WHERE user_id = ?1').bind(userId).run();
}

const toRow = (r: PostRecord): MetaPostRow => ({
	id: r.id,
	appId: r.app_id,
	target: r.target,
	message: r.message,
	hasImage: Boolean(r.media_key) && !r.media_key?.endsWith('.mp4'),
	hasVideo: Boolean(r.media_key?.endsWith('.mp4')),
	status: r.status,
	scheduledAt: r.scheduled_at,
	publishedAt: r.published_at,
	error: r.error,
	likes: r.likes,
	comments: r.comments,
	shares: r.shares,
});

const RESULTS_FRESH_MS = 15 * 60 * 1000;
const RESULTS_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;
const RESULTS_PER_VIEW = 5;
const RESULTS_TIMEOUT_MS = 4000;

interface Reactions {
	likes: number;
	comments: number;
	shares: number;
}

async function facebookReactions(id: string, token: string): Promise<Reactions> {
	const fields = 'likes.summary(true).limit(0),comments.summary(true).limit(0),shares';
	const res = await graph<{ likes?: { summary?: { total_count?: number } }; comments?: { summary?: { total_count?: number } }; shares?: { count?: number } }>(`${GRAPH}/${id}?fields=${fields}&access_token=${encodeURIComponent(token)}`);
	return { likes: res.likes?.summary?.total_count ?? 0, comments: res.comments?.summary?.total_count ?? 0, shares: res.shares?.count ?? 0 };
}

async function instagramReactions(id: string, token: string): Promise<Reactions> {
	const res = await graph<{ like_count?: number; comments_count?: number }>(`${GRAPH}/${id}?fields=like_count,comments_count&access_token=${encodeURIComponent(token)}`);
	return { likes: res.like_count ?? 0, comments: res.comments_count ?? 0, shares: 0 };
}

/** Asks Meta how the newest live posts are doing and stores the answer; a failure leaves the old numbers. */
async function refreshResults(env: Env, userId: string, posts: PostRecord[]): Promise<void> {
	const now = Date.now();
	const stale = posts
		.filter((p) => p.status === 'posted' && (p.fb_post_id || p.ig_media_id) && (p.published_at ?? 0) > now - RESULTS_WINDOW_MS && (p.results_at ?? 0) < now - RESULTS_FRESH_MS)
		.slice(0, RESULTS_PER_VIEW);
	if (stale.length === 0) return;
	const conn = await env.DB.prepare('SELECT page_token FROM meta_connections WHERE user_id = ?1').bind(userId).first<{ page_token: string }>();
	if (!conn) return;
	const token = await unseal(env, conn.page_token);
	const timeout = new Promise<never>((_, reject) => setTimeout(() => reject(new Error('Meta took too long')), RESULTS_TIMEOUT_MS));
	await Promise.all(
		stale.map(async (post) => {
			try {
				const [fb, ig] = await Promise.race([
					Promise.all([post.fb_post_id ? facebookReactions(post.fb_post_id, token).catch(() => null) : null, post.ig_media_id ? instagramReactions(post.ig_media_id, token).catch(() => null) : null]),
					timeout,
				]);
				const found = [fb, ig].filter((r): r is Reactions => r !== null);
				if (found.length === 0) throw new Error('Meta returned nothing');
				const sum = (pick: (r: Reactions) => number) => found.reduce((total, r) => total + pick(r), 0);
				post.likes = sum((r) => r.likes);
				post.comments = sum((r) => r.comments);
				post.shares = sum((r) => r.shares);
				await env.DB.prepare('UPDATE meta_posts SET likes = ?2, comments = ?3, shares = ?4, results_at = ?5 WHERE id = ?1').bind(post.id, post.likes, post.comments, post.shares, now).run();
			} catch {
				// Asking again later is fine; remember the attempt so a view does not retry every time.
				post.results_at = now;
				await env.DB.prepare('UPDATE meta_posts SET results_at = ?2 WHERE id = ?1').bind(post.id, now).run();
			}
		}),
	);
}

export async function getStatus(env: Env, userId: string): Promise<MetaStatus> {
	await ensureTables(env);
	const conn = await env.DB.prepare('SELECT page_name, ig_name, user_token, ad_account_name FROM meta_connections WHERE user_id = ?1').bind(userId).first<{ page_name: string; ig_name: string | null; user_token: string | null; ad_account_name: string | null }>();
	const posts = await env.DB.prepare('SELECT * FROM meta_posts WHERE user_id = ?1 ORDER BY COALESCE(scheduled_at, published_at, created_at) DESC LIMIT 20').bind(userId).all<PostRecord>();
	await refreshResults(env, userId, posts.results).catch(() => undefined);
	return {
		configured: metaConfigured(env),
		connected: Boolean(conn),
		pageName: conn?.page_name ?? null,
		instagramName: conn?.ig_name ?? null,
		permissionsGranted: Boolean(conn?.user_token),
		adsReady: Boolean(conn?.user_token && conn.ad_account_name),
		adAccountName: conn?.ad_account_name ?? null,
		posts: posts.results.map(toRow),
	};
}

const DATA_URL = /^data:(image\/jpeg|image\/png|video\/mp4);base64,([A-Za-z0-9+/=]+)$/;
const MEDIA_EXT: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'video/mp4': 'mp4' };
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const MAX_VIDEO_BYTES = 18 * 1024 * 1024;

export async function storeMedia(env: Env, dataUrl: string): Promise<string> {
	const match = DATA_URL.exec(dataUrl);
	if (!match) throw new Error('The picture or video could not be read');
	const type = match[1];
	const bytes = fromB64(match[2]);
	if (bytes.byteLength > (type === 'video/mp4' ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES)) throw new Error('The file is too large');
	const key = `${crypto.randomUUID()}.${MEDIA_EXT[type]}`;
	await env.VibecoderStore.put(`meta-media:${key}`, bytes, { expirationTtl: MEDIA_TTL_SECONDS, metadata: { type } });
	return key;
}

/** The public address Meta fetches a stored picture or video from. */
export const mediaUrl = (env: Env, key: string): string => `https://${env.CUSTOM_DOMAIN}/api/meta/media/${key}`;

export async function readMedia(env: Env, key: string): Promise<{ body: ArrayBuffer; type: string } | null> {
	if (!/^[0-9a-f-]{36}\.(jpg|png|mp4)$/.test(key)) return null;
	const found = await env.VibecoderStore.getWithMetadata<{ type?: string }>(`meta-media:${key}`, 'arrayBuffer');
	if (!found.value) return null;
	return { body: found.value, type: found.metadata?.type ?? 'image/jpeg' };
}

export interface NewPost {
	appId: string;
	message: string;
	image?: string;
	/** An MP4 data URL; posts as a Facebook video and an Instagram Reel. */
	video?: string;
	target: MetaTarget;
	scheduleAt?: number;
}

export async function createPost(env: Env, userId: string, input: NewPost): Promise<MetaPostRow> {
	await ensureTables(env);
	const conn = await env.DB.prepare('SELECT ig_id FROM meta_connections WHERE user_id = ?1').bind(userId).first<{ ig_id: string | null }>();
	if (!conn) throw new Error('Connect your Facebook Page first');
	const message = input.message.trim();
	if (message.length < 2) throw new Error('Write the post text first');
	if (message.length > 2200) throw new Error('The post is too long');
	if (input.target !== 'facebook' && !input.image && !input.video) throw new Error('Instagram posts need a picture or a video');
	if (input.target !== 'facebook' && !conn.ig_id) throw new Error('No Instagram business account is linked to your Page');
	const now = Date.now();
	if (input.scheduleAt !== undefined) {
		if (input.scheduleAt < now + 5 * 60 * 1000) throw new Error('Pick a time at least 5 minutes from now');
		if (input.scheduleAt > now + MAX_SCHEDULE_MS) throw new Error('You can schedule up to 4 weeks ahead');
	}
	const attachment = input.video ?? input.image;
	const mediaKey = attachment ? await storeMedia(env, attachment) : null;
	const id = crypto.randomUUID();
	const status: MetaPostRow['status'] = input.scheduleAt ? 'scheduled' : 'publishing';
	await env.DB.prepare(
		'INSERT INTO meta_posts (id, user_id, app_id, target, message, media_key, status, scheduled_at, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)',
	)
		.bind(id, userId, input.appId, input.target, message, mediaKey, status, input.scheduleAt ?? null, now)
		.run();
	if (!input.scheduleAt) await publish(env, id);
	const row = await env.DB.prepare('SELECT * FROM meta_posts WHERE id = ?1').bind(id).first<PostRecord>();
	return toRow(row as PostRecord);
}

export async function cancelPost(env: Env, userId: string, id: string): Promise<void> {
	await ensureTables(env);
	await env.DB.prepare("UPDATE meta_posts SET status = 'cancelled' WHERE id = ?1 AND user_id = ?2 AND status = 'scheduled'").bind(id, userId).run();
}

async function publishToFacebook(pageId: string, token: string, message: string, mediaUrl: string | null, isVideo: boolean): Promise<string | null> {
	const body = new URLSearchParams({ access_token: token });
	if (mediaUrl && isVideo) {
		body.set('file_url', mediaUrl);
		body.set('description', message);
		return (await graph<{ id?: string }>(`${GRAPH}/${pageId}/videos`, { method: 'POST', body })).id ?? null;
	} else if (mediaUrl) {
		body.set('url', mediaUrl);
		body.set('caption', message);
		const photo = await graph<{ id?: string; post_id?: string }>(`${GRAPH}/${pageId}/photos`, { method: 'POST', body });
		return photo.post_id ?? photo.id ?? null;
	} else {
		body.set('message', message);
		return (await graph<{ id?: string }>(`${GRAPH}/${pageId}/feed`, { method: 'POST', body })).id ?? null;
	}
}

async function publishToInstagram(igId: string, token: string, message: string, mediaUrl: string, isVideo: boolean): Promise<string | null> {
	const fields = isVideo ? { media_type: 'REELS', video_url: mediaUrl, share_to_feed: 'true' } : { image_url: mediaUrl };
	const create = await graph<{ id: string }>(`${GRAPH}/${igId}/media`, {
		method: 'POST',
		body: new URLSearchParams({ ...fields, caption: message, access_token: token }),
	});
	// Instagram prepares the media first; videos take longer than pictures.
	const attempts = isVideo ? 40 : 10;
	let ready = false;
	for (let i = 0; i < attempts && !ready; i += 1) {
		const state = await graph<{ status_code?: string }>(`${GRAPH}/${create.id}?fields=status_code&access_token=${encodeURIComponent(token)}`);
		if (state.status_code === 'FINISHED') ready = true;
		else if (state.status_code === 'ERROR' || state.status_code === 'EXPIRED') throw new Error('Instagram could not process the media');
		else await new Promise((resolve) => setTimeout(resolve, isVideo ? 3000 : 1500));
	}
	if (!ready && isVideo) throw new Error('Instagram is still processing the video. Try again in a minute.');
	const published = await graph<{ id?: string }>(`${GRAPH}/${igId}/media_publish`, { method: 'POST', body: new URLSearchParams({ creation_id: create.id, access_token: token }) });
	return published.id ?? null;
}

/** Sends one stored post. The status moves to posted or failed; a failure keeps the reason. */
async function publish(env: Env, id: string): Promise<void> {
	const post = await env.DB.prepare('SELECT * FROM meta_posts WHERE id = ?1').bind(id).first<PostRecord>();
	if (!post) return;
	const conn = await env.DB.prepare('SELECT * FROM meta_connections WHERE user_id = ?1').bind(post.user_id).first<ConnectionRow>();
	try {
		if (!conn) throw new Error('Your Facebook Page is not connected any more');
		const token = await unseal(env, conn.page_token);
		const publicUrl = post.media_key ? mediaUrl(env, post.media_key) : null;
		const isVideo = Boolean(post.media_key?.endsWith('.mp4'));
		let fbId: string | null = null;
		let igMediaId: string | null = null;
		if (post.target !== 'instagram') fbId = await publishToFacebook(conn.page_id, token, post.message, publicUrl, isVideo);
		if (post.target !== 'facebook') {
			if (!conn.ig_id || !publicUrl) throw new Error('Instagram needs a linked account and a picture or video');
			igMediaId = await publishToInstagram(conn.ig_id, token, post.message, publicUrl, isVideo);
		}
		await env.DB.prepare("UPDATE meta_posts SET status = 'posted', published_at = ?2, error = NULL, fb_post_id = ?3, ig_media_id = ?4 WHERE id = ?1").bind(id, Date.now(), fbId, igMediaId).run();
	} catch (error) {
		const reason = error instanceof Error ? error.message.slice(0, 300) : 'Meta refused the post';
		await env.DB.prepare("UPDATE meta_posts SET status = 'failed', error = ?2 WHERE id = ?1").bind(id, reason).run();
	}
}

/** Cron entry: claims and sends every scheduled post that is due. */
export async function sendDuePosts(env: Env): Promise<void> {
	await ensureTables(env);
	const due = await env.DB.prepare("SELECT id FROM meta_posts WHERE status = 'scheduled' AND scheduled_at <= ?1 LIMIT 20").bind(Date.now()).all<{ id: string }>();
	for (const { id } of due.results) {
		const claimed = await env.DB.prepare("UPDATE meta_posts SET status = 'publishing' WHERE id = ?1 AND status = 'scheduled'").bind(id).run();
		if (claimed.meta.changes > 0) await publish(env, id);
	}
}
