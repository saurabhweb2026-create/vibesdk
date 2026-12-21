// John's paid ads: a click-to-WhatsApp campaign built through the Meta Marketing API.
// Chats from these ads land in Anni's WhatsApp inbox.
import { GRAPH, graph, unseal } from './metaGraph';
import { getConnection, mediaUrl, storeMedia } from './metaService';

export interface AdInput {
	appId: string;
	message: string;
	/** A JPEG or PNG data URL. */
	image: string;
	/** Daily budget in rupees. */
	dailyBudget: number;
	days: number;
	/** The WhatsApp Business number customers will message, digits only with country code. */
	whatsappNumber: string;
	ageMin?: number;
	ageMax?: number;
	/** Two-letter country codes; defaults to India. */
	countries?: string[];
	/** A public MP4 address from John's library; the picture then becomes the video's cover. */
	videoUrl?: string;
}

export interface AdRow {
	id: string;
	appId: string;
	message: string;
	dailyBudget: number;
	days: number;
	status: 'active' | 'failed';
	campaignId: string | null;
	error: string | null;
	createdAt: number;
}

interface AdRecord {
	id: string;
	app_id: string;
	message: string;
	daily_budget: number;
	days: number;
	status: AdRow['status'];
	campaign_id: string | null;
	error: string | null;
	created_at: number;
}

const MIN_DAILY_BUDGET = 100;
const MAX_DAILY_BUDGET = 50000;
let ready = false;

async function ensureTable(env: Env): Promise<void> {
	if (ready) return;
	await env.DB.prepare(
		'CREATE TABLE IF NOT EXISTS meta_ads (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, app_id TEXT NOT NULL, message TEXT NOT NULL, daily_budget INTEGER NOT NULL, days INTEGER NOT NULL, status TEXT NOT NULL, campaign_id TEXT, error TEXT, created_at INTEGER NOT NULL)',
	).run();
	ready = true;
}

const toRow = (r: AdRecord): AdRow => ({
	id: r.id,
	appId: r.app_id,
	message: r.message,
	dailyBudget: r.daily_budget,
	days: r.days,
	status: r.status,
	campaignId: r.campaign_id,
	error: r.error,
	createdAt: r.created_at,
});

export async function listAds(env: Env, userId: string): Promise<AdRow[]> {
	await ensureTable(env);
	const rows = await env.DB.prepare('SELECT * FROM meta_ads WHERE user_id = ?1 ORDER BY created_at DESC LIMIT 20').bind(userId).all<AdRecord>();
	return rows.results.map(toRow);
}

function validate(input: AdInput): void {
	if (input.message.trim().length < 5) throw new Error('Write the ad text first');
	if (input.message.length > 500) throw new Error('Keep the ad text under 500 characters');
	if (!Number.isFinite(input.dailyBudget) || input.dailyBudget < MIN_DAILY_BUDGET || input.dailyBudget > MAX_DAILY_BUDGET) {
		throw new Error(`Daily budget must be between ${MIN_DAILY_BUDGET} and ${MAX_DAILY_BUDGET} rupees`);
	}
	if (!Number.isInteger(input.days) || input.days < 1 || input.days > 30) throw new Error('Run the ad for 1 to 30 days');
	if (!/^\d{10,15}$/.test(input.whatsappNumber)) throw new Error('Enter the WhatsApp number with country code, digits only');
}

async function post<T>(path: string, token: string, fields: Record<string, unknown>): Promise<T> {
	const body = new URLSearchParams({ access_token: token });
	for (const [key, value] of Object.entries(fields)) {
		body.set(key, typeof value === 'string' ? value : JSON.stringify(value));
	}
	return graph<T>(`${GRAPH}/${path}`, { method: 'POST', body });
}

/** Builds campaign, ad set, creative and ad, then switches them on. The reason is kept when Meta refuses a step. */
export async function launchAd(env: Env, userId: string, input: AdInput): Promise<AdRow> {
	await ensureTable(env);
	validate(input);
	const conn = await getConnection(env, userId);
	if (!conn) throw new Error('Connect your Facebook Page first');
	if (!conn.user_token || !conn.ad_account_id) throw new Error('Allow ads first: choose "Allow ads" in the Meta panel');

	const id = crypto.randomUUID();
	const now = Date.now();
	const record = { id, userId, now };
	try {
		const token = await unseal(env, conn.user_token);
		const account = conn.ad_account_id.startsWith('act_') ? conn.ad_account_id : `act_${conn.ad_account_id}`;
		const mediaKey = await storeMedia(env, input.image);
		const picture = mediaUrl(env, mediaKey);
		const name = `AlwaysBro ${new Date(now).toISOString().slice(0, 10)} ${id.slice(0, 6)}`;

		const campaign = await post<{ id: string }>(`${account}/campaigns`, token, {
			name,
			objective: 'OUTCOME_ENGAGEMENT',
			status: 'ACTIVE',
			special_ad_categories: [],
			is_adset_budget_sharing_enabled: false,
		});
		const adset = await post<{ id: string }>(`${account}/adsets`, token, {
			name,
			campaign_id: campaign.id,
			daily_budget: Math.round(input.dailyBudget * 100),
			billing_event: 'IMPRESSIONS',
			optimization_goal: 'CONVERSATIONS',
			bid_strategy: 'LOWEST_COST_WITHOUT_CAP',
			destination_type: 'WHATSAPP',
			promoted_object: { page_id: conn.page_id, whatsapp_phone_number: input.whatsappNumber },
			targeting: {
				geo_locations: { countries: input.countries?.length ? input.countries : ['IN'] },
				age_min: input.ageMin ?? 18,
				age_max: input.ageMax ?? 55,
			},
			start_time: new Date(now + 5 * 60 * 1000).toISOString(),
			end_time: new Date(now + input.days * 24 * 60 * 60 * 1000).toISOString(),
			status: 'ACTIVE',
		});
		const callToAction = { type: 'WHATSAPP_MESSAGE', value: { app_destination: 'WHATSAPP' } };
		const story = input.videoUrl
			? {
					page_id: conn.page_id,
					video_data: {
						video_id: (await post<{ id: string }>(`${account}/advideos`, token, { file_url: input.videoUrl, name })).id,
						message: input.message.trim(),
						image_url: picture,
						call_to_action: callToAction,
					},
				}
			: {
					page_id: conn.page_id,
					link_data: {
						message: input.message.trim(),
						link: `https://api.whatsapp.com/send?phone=${input.whatsappNumber}`,
						picture,
						call_to_action: callToAction,
					},
				};
		const creative = await post<{ id: string }>(`${account}/adcreatives`, token, { name, object_story_spec: story });
		await post<{ id: string }>(`${account}/ads`, token, {
			name,
			adset_id: adset.id,
			creative: { creative_id: creative.id },
			status: 'ACTIVE',
		});
		await save(env, record, input, 'active', campaign.id, null);
	} catch (error) {
		const reason = error instanceof Error ? error.message.slice(0, 300) : 'Meta refused the ad';
		await save(env, record, input, 'failed', null, reason);
	}
	const row = await env.DB.prepare('SELECT * FROM meta_ads WHERE id = ?1').bind(id).first<AdRecord>();
	return toRow(row as AdRecord);
}

async function save(env: Env, record: { id: string; userId: string; now: number }, input: AdInput, status: AdRow['status'], campaignId: string | null, error: string | null): Promise<void> {
	await env.DB.prepare(
		'INSERT INTO meta_ads (id, user_id, app_id, message, daily_budget, days, status, campaign_id, error, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)',
	)
		.bind(record.id, record.userId, input.appId, input.message.trim(), input.dailyBudget, input.days, status, campaignId, error, record.now)
		.run();
}
