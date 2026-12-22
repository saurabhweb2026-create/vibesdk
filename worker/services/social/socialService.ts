// John posts beyond Facebook and Instagram: LinkedIn, Threads, YouTube Shorts and Google Business Profile.
// Each owner connects their own account once; tokens are stored sealed, like the Meta page token.
import { seal, sign, unseal } from '../meta/metaGraph';

export type SocialPlatform = 'linkedin' | 'threads' | 'youtube' | 'gbp';
export const SOCIAL_PLATFORMS: readonly SocialPlatform[] = ['linkedin', 'threads', 'youtube', 'gbp'];

export interface SocialAccount {
	platform: SocialPlatform;
	/** Who or where posts go: the LinkedIn member, Threads profile, YouTube channel or Google listing. */
	name: string;
	connectedAt: number;
}

export interface SocialStatus {
	/** Platforms the platform owner has set up keys for, so owners can connect them. */
	available: SocialPlatform[];
	accounts: SocialAccount[];
}

export interface SocialPostInput {
	platform: SocialPlatform;
	text: string;
	/** Public address of the picture. */
	imageUrl?: string;
	/** Public address of the video, and a way to read its bytes for platforms that take uploads. */
	videoUrl?: string;
	video?: () => Promise<{ body: ReadableStream; size: number; type: string } | null>;
	/** Title for YouTube. */
	title?: string;
	/** Link for the button on Google posts. */
	link?: string;
}

export interface SocialPostRow {
	id: string;
	platform: SocialPlatform;
	status: 'posted' | 'failed';
	url: string | null;
	error: string | null;
	createdAt: number;
}

interface Secrets {
	LINKEDIN_CLIENT_ID?: string;
	LINKEDIN_CLIENT_SECRET?: string;
	THREADS_APP_ID?: string;
	THREADS_APP_SECRET?: string;
	GOOGLE_CLIENT_ID?: string;
	GOOGLE_CLIENT_SECRET?: string;
}

const secrets = (env: Env): Secrets => env as unknown as Secrets;

function configured(env: Env, platform: SocialPlatform): boolean {
	const s = secrets(env);
	if (platform === 'linkedin') return Boolean(s.LINKEDIN_CLIENT_ID && s.LINKEDIN_CLIENT_SECRET);
	if (platform === 'threads') return Boolean(s.THREADS_APP_ID && s.THREADS_APP_SECRET);
	return Boolean(s.GOOGLE_CLIENT_ID && s.GOOGLE_CLIENT_SECRET);
}

let tablesReady = false;

async function ensureTables(env: Env): Promise<void> {
	if (tablesReady) return;
	await env.DB.batch([
		env.DB.prepare(
			'CREATE TABLE IF NOT EXISTS social_accounts (user_id TEXT NOT NULL, platform TEXT NOT NULL, account_id TEXT NOT NULL, name TEXT NOT NULL, token TEXT NOT NULL, refresh TEXT, expires_at INTEGER, target TEXT, connected_at INTEGER NOT NULL, PRIMARY KEY (user_id, platform))',
		),
		env.DB.prepare(
			'CREATE TABLE IF NOT EXISTS social_posts (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, app_id TEXT NOT NULL, platform TEXT NOT NULL, status TEXT NOT NULL, url TEXT, error TEXT, created_at INTEGER NOT NULL)',
		),
		env.DB.prepare('CREATE INDEX IF NOT EXISTS social_posts_user ON social_posts (user_id, created_at)'),
	]);
	tablesReady = true;
}

const callback = (env: Env, platform: SocialPlatform): string => `https://${env.CUSTOM_DOMAIN}/api/social/callback/${platform === 'youtube' || platform === 'gbp' ? 'google' : platform}`;

const GOOGLE_SCOPES: Record<'youtube' | 'gbp', string[]> = {
	youtube: ['https://www.googleapis.com/auth/youtube.upload', 'https://www.googleapis.com/auth/youtube.readonly'],
	gbp: ['https://www.googleapis.com/auth/business.manage'],
};

/** The page an owner is sent to so they can allow AlwaysBro to post for them. */
export async function connectUrl(env: Env, userId: string, platform: SocialPlatform): Promise<string> {
	if (!configured(env, platform)) throw new Error('This platform is not set up on AlwaysBro yet');
	const stamp = `${userId}.${Date.now()}.${platform}`;
	const state = `${stamp}.${await sign(env, stamp)}`;
	const s = secrets(env);
	if (platform === 'linkedin') {
		const url = new URL('https://www.linkedin.com/oauth/v2/authorization');
		url.searchParams.set('response_type', 'code');
		url.searchParams.set('client_id', s.LINKEDIN_CLIENT_ID as string);
		url.searchParams.set('redirect_uri', callback(env, platform));
		url.searchParams.set('state', state);
		url.searchParams.set('scope', 'openid profile w_member_social');
		return url.toString();
	}
	if (platform === 'threads') {
		const url = new URL('https://threads.net/oauth/authorize');
		url.searchParams.set('client_id', s.THREADS_APP_ID as string);
		url.searchParams.set('redirect_uri', callback(env, platform));
		url.searchParams.set('scope', 'threads_basic,threads_content_publish');
		url.searchParams.set('response_type', 'code');
		url.searchParams.set('state', state);
		return url.toString();
	}
	const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
	url.searchParams.set('client_id', s.GOOGLE_CLIENT_ID as string);
	url.searchParams.set('redirect_uri', callback(env, platform));
	url.searchParams.set('response_type', 'code');
	url.searchParams.set('scope', GOOGLE_SCOPES[platform].join(' '));
	url.searchParams.set('access_type', 'offline');
	url.searchParams.set('prompt', 'consent');
	url.searchParams.set('include_granted_scopes', 'true');
	url.searchParams.set('state', state);
	return url.toString();
}

async function json<T>(res: Response, who: string): Promise<T> {
	const text = await res.text();
	let body: unknown = null;
	try {
		body = JSON.parse(text);
	} catch {
		// non-JSON answers are reported by status below
	}
	if (!res.ok) {
		const b = body as { message?: string; error_description?: string; error?: { message?: string } | string } | null;
		const reason = b?.message ?? b?.error_description ?? (typeof b?.error === 'string' ? b.error : b?.error?.message) ?? `${res.status}`;
		throw new Error(`${who}: ${String(reason).slice(0, 200)}`);
	}
	return body as T;
}

interface Saved {
	accountId: string;
	name: string;
	token: string;
	refresh?: string;
	expiresIn?: number;
	target?: string;
}

async function save(env: Env, userId: string, platform: SocialPlatform, s: Saved): Promise<void> {
	await ensureTables(env);
	await env.DB.prepare(
		`INSERT INTO social_accounts (user_id, platform, account_id, name, token, refresh, expires_at, target, connected_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)
		 ON CONFLICT (user_id, platform) DO UPDATE SET account_id = ?3, name = ?4, token = ?5, refresh = COALESCE(?6, social_accounts.refresh), expires_at = ?7, target = ?8, connected_at = ?9`,
	)
		.bind(userId, platform, s.accountId, s.name.slice(0, 120), await seal(env, s.token), s.refresh ? await seal(env, s.refresh) : null, s.expiresIn ? Date.now() + s.expiresIn * 1000 : null, s.target ?? null, Date.now())
		.run();
}

async function googleToken(env: Env, body: Record<string, string>): Promise<{ access_token: string; refresh_token?: string; expires_in: number }> {
	const s = secrets(env);
	const res = await fetch('https://oauth2.googleapis.com/token', {
		method: 'POST',
		headers: { 'content-type': 'application/x-www-form-urlencoded' },
		body: new URLSearchParams({ client_id: s.GOOGLE_CLIENT_ID as string, client_secret: s.GOOGLE_CLIENT_SECRET as string, ...body }),
	});
	return json(res, 'Google');
}

/** Finishes a sign-in from the platform's redirect. Returns the platform that was connected. */
export async function completeConnect(env: Env, route: string, code: string, state: string): Promise<SocialPlatform> {
	const parts = state.split('.');
	if (parts.length !== 4) throw new Error('Invalid sign-in state');
	const [userId, issued, platformRaw, signature] = parts;
	if (signature !== (await sign(env, `${userId}.${issued}.${platformRaw}`))) throw new Error('Invalid sign-in state');
	if (Date.now() - Number(issued) > 15 * 60 * 1000) throw new Error('The sign-in took too long. Please try again.');
	const platform = SOCIAL_PLATFORMS.find((p) => p === platformRaw);
	if (!platform) throw new Error('Unknown platform');
	if ((route === 'google') !== (platform === 'youtube' || platform === 'gbp')) throw new Error('Invalid sign-in state');
	const s = secrets(env);

	if (platform === 'linkedin') {
		const token = await json<{ access_token: string; expires_in: number; refresh_token?: string }>(
			await fetch('https://www.linkedin.com/oauth/v2/accessToken', {
				method: 'POST',
				headers: { 'content-type': 'application/x-www-form-urlencoded' },
				body: new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: callback(env, platform), client_id: s.LINKEDIN_CLIENT_ID as string, client_secret: s.LINKEDIN_CLIENT_SECRET as string }),
			}),
			'LinkedIn',
		);
		const me = await json<{ sub: string; name?: string }>(await fetch('https://api.linkedin.com/v2/userinfo', { headers: { authorization: `Bearer ${token.access_token}` } }), 'LinkedIn');
		await save(env, userId, platform, { accountId: me.sub, name: me.name ?? 'LinkedIn profile', token: token.access_token, refresh: token.refresh_token, expiresIn: token.expires_in });
		return platform;
	}

	if (platform === 'threads') {
		const short = await json<{ access_token: string; user_id: string | number }>(
			await fetch('https://graph.threads.net/oauth/access_token', {
				method: 'POST',
				headers: { 'content-type': 'application/x-www-form-urlencoded' },
				body: new URLSearchParams({ client_id: s.THREADS_APP_ID as string, client_secret: s.THREADS_APP_SECRET as string, grant_type: 'authorization_code', redirect_uri: callback(env, platform), code }),
			}),
			'Threads',
		);
		const longUrl = new URL('https://graph.threads.net/access_token');
		longUrl.searchParams.set('grant_type', 'th_exchange_token');
		longUrl.searchParams.set('client_secret', s.THREADS_APP_SECRET as string);
		longUrl.searchParams.set('access_token', short.access_token);
		const long = await json<{ access_token: string; expires_in: number }>(await fetch(longUrl), 'Threads');
		const me = await json<{ id: string; username?: string }>(await fetch(`https://graph.threads.net/v1.0/me?fields=id,username&access_token=${encodeURIComponent(long.access_token)}`), 'Threads');
		await save(env, userId, platform, { accountId: me.id, name: me.username ? `@${me.username}` : 'Threads profile', token: long.access_token, expiresIn: long.expires_in });
		return platform;
	}

	const token = await googleToken(env, { grant_type: 'authorization_code', code, redirect_uri: callback(env, platform) });
	const auth = { authorization: `Bearer ${token.access_token}` };
	if (platform === 'youtube') {
		const channels = await json<{ items?: Array<{ id: string; snippet?: { title?: string } }> }>(await fetch('https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true', { headers: auth }), 'YouTube');
		const channel = channels.items?.[0];
		if (!channel) throw new Error('This Google account has no YouTube channel yet. Create one on YouTube, then connect again.');
		await save(env, userId, platform, { accountId: channel.id, name: channel.snippet?.title ?? 'YouTube channel', token: token.access_token, refresh: token.refresh_token, expiresIn: token.expires_in });
		return platform;
	}
	const accounts = await json<{ accounts?: Array<{ name: string; accountName?: string }> }>(await fetch('https://mybusinessaccountmanagement.googleapis.com/v1/accounts', { headers: auth }), 'Google Business Profile');
	for (const account of accounts.accounts ?? []) {
		const locations = await json<{ locations?: Array<{ name: string; title?: string }> }>(
			await fetch(`https://mybusinessbusinessinformation.googleapis.com/v1/${account.name}/locations?readMask=name,title&pageSize=20`, { headers: auth }),
			'Google Business Profile',
		);
		const location = locations.locations?.[0];
		if (location) {
			await save(env, userId, platform, {
				accountId: account.name,
				name: location.title ?? account.accountName ?? 'Google listing',
				token: token.access_token,
				refresh: token.refresh_token,
				expiresIn: token.expires_in,
				target: `${account.name}/${location.name}`,
			});
			return platform;
		}
	}
	throw new Error('This Google account has no business listing. Add your business on Google Maps, then connect again.');
}

export async function getSocialStatus(env: Env, userId: string): Promise<SocialStatus> {
	await ensureTables(env);
	const rows = await env.DB.prepare('SELECT platform, name, connected_at FROM social_accounts WHERE user_id = ?1').bind(userId).all<{ platform: SocialPlatform; name: string; connected_at: number }>();
	return {
		available: SOCIAL_PLATFORMS.filter((p) => configured(env, p)),
		accounts: rows.results.map((r) => ({ platform: r.platform, name: r.name, connectedAt: r.connected_at })),
	};
}

export async function disconnectSocial(env: Env, userId: string, platform: SocialPlatform): Promise<void> {
	await ensureTables(env);
	await env.DB.prepare('DELETE FROM social_accounts WHERE user_id = ?1 AND platform = ?2').bind(userId, platform).run();
}

interface AccountRow {
	account_id: string;
	token: string;
	refresh: string | null;
	expires_at: number | null;
	target: string | null;
}

/** A working token for the account, refreshed when it is about to run out. */
async function access(env: Env, userId: string, platform: SocialPlatform): Promise<{ token: string; account: string; target: string }> {
	await ensureTables(env);
	const row = await env.DB.prepare('SELECT account_id, token, refresh, expires_at, target FROM social_accounts WHERE user_id = ?1 AND platform = ?2').bind(userId, platform).first<AccountRow>();
	if (!row) throw new Error('Connect this account first');
	let token = await unseal(env, row.token);
	const soon = row.expires_at !== null && row.expires_at < Date.now() + 5 * 60 * 1000;
	if (soon) {
		if (platform === 'youtube' || platform === 'gbp') {
			if (!row.refresh) throw new Error('Google sign-in ran out. Connect again.');
			const fresh = await googleToken(env, { grant_type: 'refresh_token', refresh_token: await unseal(env, row.refresh) });
			token = fresh.access_token;
			await env.DB.prepare('UPDATE social_accounts SET token = ?3, expires_at = ?4 WHERE user_id = ?1 AND platform = ?2').bind(userId, platform, await seal(env, token), Date.now() + fresh.expires_in * 1000).run();
		} else if (platform === 'threads') {
			const fresh = await json<{ access_token: string; expires_in: number }>(
				await fetch(`https://graph.threads.net/refresh_access_token?grant_type=th_refresh_token&access_token=${encodeURIComponent(token)}`),
				'Threads',
			).catch(() => null);
			if (!fresh) throw new Error('Threads sign-in ran out. Connect again.');
			token = fresh.access_token;
			await env.DB.prepare('UPDATE social_accounts SET token = ?3, expires_at = ?4 WHERE user_id = ?1 AND platform = ?2').bind(userId, platform, await seal(env, token), Date.now() + fresh.expires_in * 1000).run();
		} else {
			throw new Error('LinkedIn sign-in ran out after 60 days. Connect again.');
		}
	}
	return { token, account: row.account_id, target: row.target ?? '' };
}

/** LinkedIn's API version: a month that is out and still supported. */
function linkedinVersion(): string {
	const d = new Date();
	d.setUTCMonth(d.getUTCMonth() - 2);
	return `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

/** LinkedIn treats these characters as formatting, so they are escaped to show as written. */
const linkedinText = (text: string): string => text.replace(/[\\|{}@[\]()<>#*_~]/g, (c) => `\\${c}`).slice(0, 2900);

async function postLinkedIn(token: string, person: string, input: SocialPostInput): Promise<string> {
	const author = `urn:li:person:${person}`;
	const headers = { authorization: `Bearer ${token}`, 'LinkedIn-Version': linkedinVersion(), 'X-Restli-Protocol-Version': '2.0.0', 'content-type': 'application/json' };
	let media: string | null = null;
	if (input.video) {
		const file = await input.video();
		if (!file) throw new Error('The video could not be read');
		const init = await json<{ value: { video: string; uploadToken: string; uploadInstructions: Array<{ uploadUrl: string; firstByte: number; lastByte: number }> } }>(
			await fetch('https://api.linkedin.com/rest/videos?action=initializeUpload', {
				method: 'POST',
				headers,
				body: JSON.stringify({ initializeUploadRequest: { owner: author, fileSizeBytes: file.size, uploadCaptions: false, uploadThumbnail: false } }),
			}),
			'LinkedIn',
		);
		const bytes = new Uint8Array(await new Response(file.body).arrayBuffer());
		const parts: string[] = [];
		for (const part of init.value.uploadInstructions) {
			const res = await fetch(part.uploadUrl, { method: 'PUT', headers: { 'content-type': 'application/octet-stream' }, body: bytes.subarray(part.firstByte, part.lastByte + 1) });
			if (!res.ok) throw new Error(`LinkedIn: video upload failed (${res.status})`);
			parts.push(res.headers.get('etag') ?? '');
		}
		await json(
			await fetch('https://api.linkedin.com/rest/videos?action=finalizeUpload', {
				method: 'POST',
				headers,
				body: JSON.stringify({ finalizeUploadRequest: { video: init.value.video, uploadToken: init.value.uploadToken ?? '', uploadedPartIds: parts } }),
			}),
			'LinkedIn',
		);
		media = init.value.video;
	} else if (input.imageUrl) {
		const image = await fetch(input.imageUrl);
		if (!image.ok) throw new Error('The picture could not be read');
		const init = await json<{ value: { uploadUrl: string; image: string } }>(
			await fetch('https://api.linkedin.com/rest/images?action=initializeUpload', { method: 'POST', headers, body: JSON.stringify({ initializeUploadRequest: { owner: author } }) }),
			'LinkedIn',
		);
		const put = await fetch(init.value.uploadUrl, { method: 'PUT', headers: { authorization: `Bearer ${token}` }, body: await image.arrayBuffer() });
		if (!put.ok) throw new Error(`LinkedIn: picture upload failed (${put.status})`);
		media = init.value.image;
	}
	const res = await fetch('https://api.linkedin.com/rest/posts', {
		method: 'POST',
		headers,
		body: JSON.stringify({
			author,
			commentary: linkedinText(input.text),
			visibility: 'PUBLIC',
			distribution: { feedDistribution: 'MAIN_FEED', targetEntities: [], thirdPartyDistributionChannels: [] },
			lifecycleState: 'PUBLISHED',
			isReshareDisabledByAuthor: false,
			...(media ? { content: { media: { id: media } } } : {}),
		}),
	});
	if (!res.ok) await json(res, 'LinkedIn');
	const id = res.headers.get('x-restli-id') ?? '';
	return id ? `https://www.linkedin.com/feed/update/${id}` : 'https://www.linkedin.com/feed/';
}

async function postThreads(token: string, input: SocialPostInput): Promise<string> {
	const base = 'https://graph.threads.net/v1.0/me';
	const params = new URLSearchParams({ text: input.text.slice(0, 500), access_token: token });
	if (input.videoUrl) {
		params.set('media_type', 'VIDEO');
		params.set('video_url', input.videoUrl);
	} else if (input.imageUrl) {
		params.set('media_type', 'IMAGE');
		params.set('image_url', input.imageUrl);
	} else params.set('media_type', 'TEXT');
	const container = await json<{ id: string }>(await fetch(`${base}/threads`, { method: 'POST', body: params }), 'Threads');
	// Threads asks to wait until the media is processed before publishing.
	for (let i = 0; i < 20; i++) {
		const state = await json<{ status?: string; error_message?: string }>(await fetch(`https://graph.threads.net/v1.0/${container.id}?fields=status,error_message&access_token=${encodeURIComponent(token)}`), 'Threads');
		if (state.status === 'FINISHED' || !state.status) break;
		if (state.status === 'ERROR' || state.status === 'EXPIRED') throw new Error(`Threads: ${state.error_message ?? 'could not process the media'}`);
		await new Promise((r) => setTimeout(r, input.videoUrl ? 3000 : 1000));
	}
	const done = await json<{ id: string }>(await fetch(`${base}/threads_publish`, { method: 'POST', body: new URLSearchParams({ creation_id: container.id, access_token: token }) }), 'Threads');
	const link = await json<{ permalink?: string }>(await fetch(`https://graph.threads.net/v1.0/${done.id}?fields=permalink&access_token=${encodeURIComponent(token)}`), 'Threads').catch(() => null);
	return link?.permalink ?? 'https://www.threads.net/';
}

async function postYouTube(token: string, input: SocialPostInput): Promise<string> {
	if (!input.video) throw new Error('YouTube needs a video');
	const file = await input.video();
	if (!file) throw new Error('The video could not be read');
	const title = (input.title || input.text.split('\n')[0] || 'New video').replace(/[<>]/g, '').slice(0, 90);
	const description = input.text.includes('#Shorts') ? input.text : `${input.text}\n\n#Shorts`;
	const start = await fetch('https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status', {
		method: 'POST',
		headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json', 'X-Upload-Content-Type': file.type, 'X-Upload-Content-Length': String(file.size) },
		body: JSON.stringify({ snippet: { title: title.includes('#Shorts') ? title : `${title.slice(0, 90)} #Shorts`, description: description.slice(0, 4900), categoryId: '22' }, status: { privacyStatus: 'public', selfDeclaredMadeForKids: false } }),
	});
	if (!start.ok) await json(start, 'YouTube');
	const uploadUrl = start.headers.get('location');
	if (!uploadUrl) throw new Error('YouTube did not accept the upload');
	const done = await json<{ id: string }>(
		await fetch(uploadUrl, { method: 'PUT', headers: { 'content-type': file.type, 'content-length': String(file.size) }, body: file.body }),
		'YouTube',
	);
	return `https://youtube.com/shorts/${done.id}`;
}

async function postGoogle(token: string, target: string, input: SocialPostInput): Promise<string> {
	if (!target) throw new Error('No Google listing is linked. Connect again.');
	const body: Record<string, unknown> = { languageCode: 'en', topicType: 'STANDARD', summary: input.text.slice(0, 1500) };
	if (input.imageUrl) body.media = [{ mediaFormat: 'PHOTO', sourceUrl: input.imageUrl }];
	if (input.link) body.callToAction = { actionType: 'LEARN_MORE', url: input.link };
	const post = await json<{ searchUrl?: string }>(
		await fetch(`https://mybusiness.googleapis.com/v4/${target}/localPosts`, { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify(body) }),
		'Google Business Profile',
	);
	return post.searchUrl ?? 'https://business.google.com/';
}

/** Posts to one connected platform and records how it went. */
export async function publishSocial(env: Env, userId: string, appId: string, input: SocialPostInput): Promise<SocialPostRow> {
	await ensureTables(env);
	const row: SocialPostRow = { id: crypto.randomUUID(), platform: input.platform, status: 'posted', url: null, error: null, createdAt: Date.now() };
	try {
		if (input.platform === 'youtube' && !input.video) throw new Error('YouTube Shorts needs a video');
		const { token, account, target } = await access(env, userId, input.platform);
		row.url =
			input.platform === 'linkedin'
				? await postLinkedIn(token, account, input)
				: input.platform === 'threads'
					? await postThreads(token, input)
					: input.platform === 'youtube'
						? await postYouTube(token, input)
						: await postGoogle(token, target, input);
	} catch (error) {
		row.status = 'failed';
		row.error = error instanceof Error ? error.message.slice(0, 300) : 'Could not post';
	}
	await env.DB.prepare('INSERT INTO social_posts (id, user_id, app_id, platform, status, url, error, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)')
		.bind(row.id, userId, appId, row.platform, row.status, row.url, row.error, row.createdAt)
		.run();
	return row;
}

/** Reads Meta's signed_request, checking it was signed with the Threads app secret. Returns the Threads user id. */
async function threadsUserFrom(env: Env, signedRequest: string): Promise<string | null> {
	const secret = secrets(env).THREADS_APP_SECRET;
	const [sig, payload] = signedRequest.split('.');
	if (!secret || !sig || !payload) return null;
	const fromUrl = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(s.length / 4) * 4, '=')), (c) => c.charCodeAt(0));
	const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
	if (!(await crypto.subtle.verify('HMAC', key, fromUrl(sig), new TextEncoder().encode(payload)))) return null;
	const data = JSON.parse(new TextDecoder().decode(fromUrl(payload))) as { user_id?: string | number };
	return data.user_id ? String(data.user_id) : null;
}

/** Threads tells us someone removed AlwaysBro, or asked for their data to be deleted: forget their Threads connection. */
export async function forgetThreadsUser(env: Env, signedRequest: string): Promise<string | null> {
	const threadsId = await threadsUserFrom(env, signedRequest);
	if (!threadsId) return null;
	await ensureTables(env);
	await env.DB.prepare("DELETE FROM social_accounts WHERE platform = 'threads' AND account_id = ?1").bind(threadsId).run();
	return threadsId;
}
