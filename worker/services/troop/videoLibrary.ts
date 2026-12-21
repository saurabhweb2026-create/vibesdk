// John's video library: the owner's raw clips, the versions John edits from them, and the ones the owner
// approves for posts and ads. Files live in R2; rows in D1. Each file has an unguessable address so Meta
// can fetch it when John posts it.

export type VideoStage = 'raw' | 'edited' | 'approved';
export type ApprovedFor = 'post' | 'ad' | 'both';

export interface VideoRow {
	id: string;
	appId: string;
	stage: VideoStage;
	title: string;
	bytes: number;
	seconds: number;
	width: number;
	height: number;
	parentId: string | null;
	approvedFor: ApprovedFor | null;
	url: string;
	createdAt: number;
}

interface VideoRecord {
	id: string;
	user_id: string;
	app_id: string;
	stage: VideoStage;
	title: string;
	r2_key: string;
	token: string;
	bytes: number;
	seconds: number;
	width: number;
	height: number;
	parent_id: string | null;
	approved_for: ApprovedFor | null;
	created_at: number;
}

/** Free-plan room, sized so phone clips fit and storage stays predictable at scale. */
export const VIDEO_LIMITS = {
	rawBytes: 60 * 1024 * 1024,
	editedBytes: 18 * 1024 * 1024,
	rawSeconds: 180,
	videosPerUser: 30,
	bytesPerUser: 600 * 1024 * 1024,
	uploadsPerDay: 15,
	editsPerDay: 25,
	captionsPerDay: 30,
} as const;

export const VIDEO_TYPES = new Set(['video/mp4', 'video/quicktime', 'video/webm']);

let ready = false;

async function ensureTables(env: Env): Promise<void> {
	if (ready) return;
	await env.DB.batch([
		env.DB.prepare(
			'CREATE TABLE IF NOT EXISTS owner_videos (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, app_id TEXT NOT NULL, stage TEXT NOT NULL, title TEXT NOT NULL, r2_key TEXT NOT NULL, token TEXT NOT NULL, bytes INTEGER NOT NULL, seconds REAL NOT NULL, width INTEGER NOT NULL, height INTEGER NOT NULL, parent_id TEXT, approved_for TEXT, created_at INTEGER NOT NULL)',
		),
		env.DB.prepare('CREATE INDEX IF NOT EXISTS owner_videos_user_app ON owner_videos (user_id, app_id, created_at)'),
	]);
	ready = true;
}

const fileUrl = (env: Env, id: string, token: string): string => `https://${env.CUSTOM_DOMAIN}/api/video-files/${id}/${token}`;

const toRow = (env: Env, r: VideoRecord): VideoRow => ({
	id: r.id,
	appId: r.app_id,
	stage: r.stage,
	title: r.title,
	bytes: r.bytes,
	seconds: r.seconds,
	width: r.width,
	height: r.height,
	parentId: r.parent_id,
	approvedFor: r.approved_for,
	url: fileUrl(env, r.id, r.token),
	createdAt: r.created_at,
});

export async function listVideos(env: Env, userId: string, appId: string): Promise<VideoRow[]> {
	await ensureTables(env);
	const rows = await env.DB.prepare('SELECT * FROM owner_videos WHERE user_id = ?1 AND app_id = ?2 ORDER BY created_at DESC LIMIT 100').bind(userId, appId).all<VideoRecord>();
	return rows.results.map((r) => toRow(env, r));
}

export interface NewVideo {
	appId: string;
	stage: 'raw' | 'edited';
	title: string;
	seconds: number;
	width: number;
	height: number;
	parentId: string | null;
	mime: string;
}

export async function addVideo(env: Env, userId: string, input: NewVideo, body: ReadableStream | ArrayBuffer, bytes: number): Promise<VideoRow> {
	await ensureTables(env);
	const max = input.stage === 'raw' ? VIDEO_LIMITS.rawBytes : VIDEO_LIMITS.editedBytes;
	if (!(bytes > 0)) throw new Error('The video is empty');
	if (bytes > max) throw new Error(`Videos can be up to ${Math.round(max / (1024 * 1024))} MB here. Trim it on your phone first.`);
	if (input.seconds > VIDEO_LIMITS.rawSeconds) throw new Error('Videos can be up to 3 minutes long');
	const used = await env.DB.prepare('SELECT COUNT(*) AS n, COALESCE(SUM(bytes), 0) AS total FROM owner_videos WHERE user_id = ?1').bind(userId).first<{ n: number; total: number }>();
	if ((used?.n ?? 0) >= VIDEO_LIMITS.videosPerUser) throw new Error(`Your library holds ${VIDEO_LIMITS.videosPerUser} videos. Delete an old one to add another.`);
	if ((used?.total ?? 0) + bytes > VIDEO_LIMITS.bytesPerUser) throw new Error('Your video library is full. Delete an old video to make room.');
	if (input.parentId) {
		const parent = await env.DB.prepare('SELECT id FROM owner_videos WHERE id = ?1 AND user_id = ?2').bind(input.parentId, userId).first();
		if (!parent) throw new Error('The original video was not found');
	}
	const id = crypto.randomUUID();
	const token = crypto.randomUUID().replace(/-/g, '');
	const ext = input.mime === 'video/quicktime' ? 'mov' : input.mime === 'video/webm' ? 'webm' : 'mp4';
	const r2Key = `owner-videos/${userId}/${id}.${ext}`;
	await env.TEMPLATES_BUCKET.put(r2Key, body, { httpMetadata: { contentType: input.mime } });
	const now = Date.now();
	await env.DB.prepare(
		'INSERT INTO owner_videos (id, user_id, app_id, stage, title, r2_key, token, bytes, seconds, width, height, parent_id, approved_for, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, NULL, ?13)',
	)
		.bind(id, userId, input.appId, input.stage, input.title.slice(0, 80) || 'Video', r2Key, token, bytes, input.seconds, input.width, input.height, input.parentId, now)
		.run();
	const row = await env.DB.prepare('SELECT * FROM owner_videos WHERE id = ?1').bind(id).first<VideoRecord>();
	return toRow(env, row as VideoRecord);
}

/** Approves an edited (or raw) video for posts, ads or both; null takes the approval back. */
export async function approveVideo(env: Env, userId: string, id: string, approvedFor: ApprovedFor | null): Promise<void> {
	await ensureTables(env);
	const row = await env.DB.prepare('SELECT stage, parent_id FROM owner_videos WHERE id = ?1 AND user_id = ?2').bind(id, userId).first<{ stage: VideoStage; parent_id: string | null }>();
	if (!row) throw new Error('Video not found');
	const stage: VideoStage = approvedFor ? 'approved' : row.parent_id ? 'edited' : 'raw';
	await env.DB.prepare('UPDATE owner_videos SET stage = ?1, approved_for = ?2 WHERE id = ?3 AND user_id = ?4').bind(stage, approvedFor, id, userId).run();
}

export async function renameVideo(env: Env, userId: string, id: string, title: string): Promise<void> {
	await ensureTables(env);
	await env.DB.prepare('UPDATE owner_videos SET title = ?1 WHERE id = ?2 AND user_id = ?3').bind(title.trim().slice(0, 80) || 'Video', id, userId).run();
}

export async function deleteVideo(env: Env, userId: string, id: string): Promise<void> {
	await ensureTables(env);
	const row = await env.DB.prepare('SELECT r2_key FROM owner_videos WHERE id = ?1 AND user_id = ?2').bind(id, userId).first<{ r2_key: string }>();
	if (!row) return;
	await env.TEMPLATES_BUCKET.delete(row.r2_key);
	await env.DB.prepare('DELETE FROM owner_videos WHERE id = ?1 AND user_id = ?2').bind(id, userId).run();
	await env.DB.prepare('UPDATE owner_videos SET parent_id = NULL WHERE parent_id = ?1 AND user_id = ?2').bind(id, userId).run();
}

/** The bytes of one of the owner's videos, for posting. Only MP4 under the posting limit can go to Meta. */
export async function readOwnedVideo(env: Env, userId: string, id: string): Promise<{ bytes: Uint8Array; type: string } | null> {
	await ensureTables(env);
	const row = await env.DB.prepare('SELECT r2_key FROM owner_videos WHERE id = ?1 AND user_id = ?2').bind(id, userId).first<{ r2_key: string }>();
	if (!row) return null;
	const obj = await env.TEMPLATES_BUCKET.get(row.r2_key);
	if (!obj) return null;
	return { bytes: new Uint8Array(await obj.arrayBuffer()), type: obj.httpMetadata?.contentType ?? 'video/mp4' };
}

/** The public address of one of the owner's MP4 videos, for an ad. */
export async function ownedVideoUrl(env: Env, userId: string, id: string): Promise<string | null> {
	await ensureTables(env);
	const row = await env.DB.prepare('SELECT token, r2_key FROM owner_videos WHERE id = ?1 AND user_id = ?2').bind(id, userId).first<{ token: string; r2_key: string }>();
	if (!row || !row.r2_key.endsWith('.mp4')) return null;
	return fileUrl(env, id, row.token);
}

/** Streams a video to whoever holds its address, with byte ranges so phones can seek. */
export async function serveVideo(env: Env, id: string, token: string, request: Request): Promise<Response> {
	if (!/^[0-9a-f-]{36}$/.test(id) || !/^[0-9a-f]{32}$/.test(token)) return new Response('Not found', { status: 404 });
	await ensureTables(env);
	const row = await env.DB.prepare('SELECT r2_key, token FROM owner_videos WHERE id = ?1').bind(id).first<{ r2_key: string; token: string }>();
	if (!row || row.token !== token) return new Response('Not found', { status: 404 });
	const range = request.headers.get('range');
	const obj = await env.TEMPLATES_BUCKET.get(row.r2_key, range ? { range: request.headers } : undefined);
	if (!obj) return new Response('Not found', { status: 404 });
	const headers = new Headers();
	obj.writeHttpMetadata(headers);
	headers.set('accept-ranges', 'bytes');
	headers.set('cache-control', 'private, max-age=3600');
	headers.set('access-control-allow-origin', '*');
	const body = 'body' in obj ? (obj as R2ObjectBody).body : null;
	if (range && obj.range && 'offset' in obj.range) {
		const offset = obj.range.offset ?? 0;
		const length = obj.range.length ?? obj.size - offset;
		headers.set('content-range', `bytes ${offset}-${offset + length - 1}/${obj.size}`);
		headers.set('content-length', String(length));
		return new Response(body, { status: 206, headers });
	}
	headers.set('content-length', String(obj.size));
	return new Response(body, { status: 200, headers });
}
