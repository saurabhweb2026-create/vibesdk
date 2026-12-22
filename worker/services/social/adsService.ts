// John's paid ads beyond Meta: Google Search, YouTube (Demand Gen video ads) and LinkedIn text ads.
// Each runs in the owner's own ad account, with their own billing, and starts only after they approve it.
import { parseJsonObject, troopComplete } from '../troop/troopLlm';
import type { Brand } from '../troop/plan';
import type { SiteInfo } from '../troop/troopStore';
import { GOOGLE_ADS_API, access, googleAdsHeaders, linkedinVersion, type AdNetwork } from './socialService';

export type AdKind = 'google_search' | 'youtube' | 'linkedin';
export const AD_KINDS: readonly AdKind[] = ['google_search', 'youtube', 'linkedin'];
const NETWORK_OF: Record<AdKind, AdNetwork> = { google_search: 'google_ads', youtube: 'google_ads', linkedin: 'linkedin_ads' };

export interface AdCopy {
	/** Google: up to 15 headlines of 30 characters. YouTube: up to 5 of 40. LinkedIn: one of 25. */
	headlines: string[];
	/** YouTube only: one line of up to 90 characters. */
	longHeadline: string;
	/** Google: up to 4 of 90 characters. YouTube: up to 5 of 90. LinkedIn: one of 75. */
	descriptions: string[];
	/** Google Search only: what people type when they need this business. */
	keywords: string[];
}

export interface AdLaunchInput {
	kind: AdKind;
	appId: string;
	/** Where the ad sends people. */
	finalUrl: string;
	copy: AdCopy;
	/** In the ad account's currency, whole units per day. */
	dailyBudget: number;
	days: number;
	/** YouTube: the video to run, from the owner's channel. */
	youtubeVideoId?: string;
	/** YouTube: a square PNG or JPEG logo as base64, without the data: prefix. */
	logoBase64?: string;
	businessName?: string;
}

export interface NetworkAdRow {
	id: string;
	appId: string;
	kind: AdKind;
	title: string;
	dailyBudget: number;
	currency: string;
	days: number;
	status: 'active' | 'paused' | 'failed';
	campaign: string | null;
	error: string | null;
	createdAt: number;
}

interface AdRecord {
	id: string;
	app_id: string;
	kind: AdKind;
	title: string;
	daily_budget: number;
	currency: string;
	days: number;
	status: NetworkAdRow['status'];
	campaign: string | null;
	error: string | null;
	created_at: number;
}

export interface AdResults {
	impressions: number;
	clicks: number;
	/** In the account's currency. */
	spent: number;
}

const LIMITS: Record<AdKind, { minBudget: number; headline: number; headlines: number; description: number; descriptions: number }> = {
	google_search: { minBudget: 100, headline: 30, headlines: 15, description: 90, descriptions: 4 },
	// Google asks for a minimum daily budget on Demand Gen, about 5 US dollars.
	youtube: { minBudget: 500, headline: 40, headlines: 5, description: 90, descriptions: 5 },
	// LinkedIn's lowest daily budget is about 10 US dollars.
	linkedin: { minBudget: 850, headline: 25, headlines: 1, description: 75, descriptions: 1 },
};
const MAX_DAILY_BUDGET = 50000;

let ready = false;
async function ensureTable(env: Env): Promise<void> {
	if (ready) return;
	await env.DB.batch([
		env.DB.prepare(
			'CREATE TABLE IF NOT EXISTS network_ads (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, app_id TEXT NOT NULL, kind TEXT NOT NULL, title TEXT NOT NULL, daily_budget INTEGER NOT NULL, currency TEXT NOT NULL, days INTEGER NOT NULL, status TEXT NOT NULL, campaign TEXT, error TEXT, created_at INTEGER NOT NULL)',
		),
		env.DB.prepare('CREATE INDEX IF NOT EXISTS network_ads_user ON network_ads (user_id, created_at)'),
	]);
	ready = true;
}

const toRow = (r: AdRecord): NetworkAdRow => ({
	id: r.id,
	appId: r.app_id,
	kind: r.kind,
	title: r.title,
	dailyBudget: r.daily_budget,
	currency: r.currency,
	days: r.days,
	status: r.status,
	campaign: r.campaign,
	error: r.error,
	createdAt: r.created_at,
});

export async function listNetworkAds(env: Env, userId: string): Promise<NetworkAdRow[]> {
	await ensureTable(env);
	const rows = await env.DB.prepare('SELECT * FROM network_ads WHERE user_id = ?1 ORDER BY created_at DESC LIMIT 30').bind(userId).all<AdRecord>();
	return rows.results.map(toRow);
}

const clean = (text: unknown, max: number): string =>
	typeof text === 'string'
		? text
				.replace(/[!]{2,}/g, '!')
				.replace(/\s+/g, ' ')
				.trim()
				.slice(0, max)
		: '';
const cleanList = (list: unknown, max: number, count: number): string[] =>
	[...new Set((Array.isArray(list) ? list : []).map((t) => clean(t, max)).filter((t) => t.length >= 2))].slice(0, count);

/** John writes the words for one kind of ad, within that network's limits. */
export async function writeAdCopy(env: Env, site: SiteInfo, brand: Brand | null, kind: AdKind, goal: string): Promise<AdCopy> {
	const l = LIMITS[kind];
	const shape =
		kind === 'google_search'
			? `{"headlines": [10 to 15 headlines, each at most ${l.headline} characters], "descriptions": [4 descriptions, each at most ${l.description} characters], "keywords": [10 to 15 search phrases a nearby customer would type, 2 to 5 words each, no brand names of competitors]}`
			: kind === 'youtube'
				? `{"headlines": [5 headlines, each at most ${l.headline} characters], "longHeadline": "one line at most 90 characters", "descriptions": [3 descriptions, each at most ${l.description} characters]}`
				: `{"headlines": [1 headline at most ${l.headline} characters], "descriptions": [1 description at most ${l.description} characters]}`;
	const where = kind === 'google_search' ? 'Google Search ads' : kind === 'youtube' ? 'YouTube video ads' : 'LinkedIn text ads shown to professionals';
	const answer = await troopComplete(
		env,
		[
			{
				role: 'system',
				content: `You are John, the ads specialist for a small Indian business. Write ${where}. Count characters carefully and stay under every limit. Plain words, no emoji, no ALL CAPS, at most one exclamation mark in total. Keep every price and offer the owner gave; never invent prices, discounts or claims like "best" or "No. 1". Reply with JSON only: ${shape}`,
			},
			{
				role: 'user',
				content: `Business: ${site.title}\nAbout: ${brand?.about ?? site.description ?? ''}\nAudience: ${brand?.audience ?? ''}\nProducts: ${brand?.products?.map((p) => `${p.name} ${p.price}`).join(', ') ?? ''}\nGoal of this ad: ${goal.slice(0, 400) || 'get more customers'}`,
			},
		],
		{ maxTokens: 1200, temperature: 0.6 },
	);
	const raw = parseJsonObject(answer);
	if (!raw) throw new Error('John could not write this ad. Please try again.');
	const copy: AdCopy = {
		headlines: cleanList(raw.headlines, l.headline, l.headlines),
		longHeadline: clean(raw.longHeadline, 90),
		descriptions: cleanList(raw.descriptions, l.description, l.descriptions),
		keywords: kind === 'google_search' ? cleanList(raw.keywords, 80, 20) : [],
	};
	if (copy.headlines.length === 0 || copy.descriptions.length === 0) throw new Error('John could not write this ad. Please try again.');
	return copy;
}

function validate(input: AdLaunchInput): void {
	const l = LIMITS[input.kind];
	if (!/^https:\/\/\S+$/.test(input.finalUrl)) throw new Error('The ad needs your website address');
	if (!Number.isFinite(input.dailyBudget) || input.dailyBudget < l.minBudget || input.dailyBudget > MAX_DAILY_BUDGET) {
		throw new Error(`Daily budget must be between ${l.minBudget} and ${MAX_DAILY_BUDGET}`);
	}
	if (!Number.isInteger(input.days) || input.days < 1 || input.days > 30) throw new Error('Run the ad for 1 to 30 days');
	const { headlines, descriptions, keywords, longHeadline } = input.copy;
	if (headlines.some((h) => h.length > l.headline) || descriptions.some((d) => d.length > l.description)) {
		throw new Error(`Headlines must be at most ${l.headline} characters and descriptions at most ${l.description}`);
	}
	if (input.kind === 'google_search') {
		if (headlines.length < 3) throw new Error('Google needs at least 3 headlines');
		if (descriptions.length < 2) throw new Error('Google needs at least 2 descriptions');
		if (keywords.length < 1) throw new Error('Add at least one search phrase');
	}
	if (input.kind === 'youtube') {
		if (!input.youtubeVideoId || !/^[\w-]{11}$/.test(input.youtubeVideoId)) throw new Error('Choose a YouTube video for the ad');
		if (!input.logoBase64) throw new Error('The ad needs your logo');
		if (!longHeadline) throw new Error('Add a long headline');
	}
	if (input.kind === 'linkedin' && (headlines.length < 1 || descriptions.length < 1)) throw new Error('Add a headline and a description');
}

const micros = (amount: number): string => String(Math.round(amount * 1_000_000));
/** Google wants campaign times in the account's own time zone; India is the default for AlwaysBro owners. */
function googleTime(ms: number): string {
	const ist = new Date(ms + 330 * 60 * 1000);
	return ist.toISOString().slice(0, 19).replace('T', ' ');
}

interface MutateResponse {
	mutateOperationResponses?: Array<{ campaignResult?: { resourceName?: string } }>;
}

async function googleMutate(token: string, login: string, customer: string, operations: unknown[]): Promise<MutateResponse> {
	const res = await fetch(`${GOOGLE_ADS_API}/customers/${customer}/googleAds:mutate`, {
		method: 'POST',
		headers: googleAdsHeaders(token, login),
		body: JSON.stringify({ mutateOperations: operations }),
	});
	const text = await res.text();
	if (!res.ok) {
		let reason = `${res.status}`;
		try {
			const body = JSON.parse(text) as { error?: { message?: string; details?: Array<{ errors?: Array<{ message?: string; trigger?: { stringValue?: string } }> }> } };
			const first = body.error?.details?.[0]?.errors?.[0];
			reason = first?.message ? `${first.message}${first.trigger?.stringValue ? ` (${first.trigger.stringValue})` : ''}` : (body.error?.message ?? reason);
		} catch {
			// keep the status
		}
		throw new Error(`Google Ads: ${reason.slice(0, 250)}`);
	}
	return JSON.parse(text) as MutateResponse;
}

const campaignName = (title: string, id: string): string => `AlwaysBro ${title.slice(0, 40)} ${id.slice(0, 6)}`;

/** A Search campaign: budget, campaign aimed at India in English, one ad group, a responsive search ad and phrase-match keywords. */
async function launchGoogleSearch(env: Env, userId: string, id: string, input: AdLaunchInput): Promise<{ campaign: string; currency: string }> {
	const { token, account, target } = await access(env, userId, 'google_ads');
	const [login, currency] = target.split('|');
	const c = `customers/${account}`;
	const now = Date.now();
	const name = campaignName(input.copy.headlines[0], id);
	const result = await googleMutate(token, login || account, account, [
		{ campaignBudgetOperation: { create: { resourceName: `${c}/campaignBudgets/-1`, name, amountMicros: micros(input.dailyBudget), deliveryMethod: 'STANDARD', explicitlyShared: false } } },
		{
			campaignOperation: {
				create: {
					resourceName: `${c}/campaigns/-2`,
					name,
					status: 'ENABLED',
					advertisingChannelType: 'SEARCH',
					campaignBudget: `${c}/campaignBudgets/-1`,
					targetSpend: {},
					networkSettings: { targetGoogleSearch: true, targetSearchNetwork: true, targetContentNetwork: false, targetPartnerSearchNetwork: false },
					containsEuPoliticalAdvertising: 'DOES_NOT_CONTAIN_EU_POLITICAL_ADVERTISING',
					startDateTime: googleTime(now),
					endDateTime: googleTime(now + input.days * 24 * 60 * 60 * 1000),
				},
			},
		},
		{ campaignCriterionOperation: { create: { campaign: `${c}/campaigns/-2`, location: { geoTargetConstant: 'geoTargetConstants/2356' } } } },
		{ campaignCriterionOperation: { create: { campaign: `${c}/campaigns/-2`, language: { languageConstant: 'languageConstants/1000' } } } },
		{ adGroupOperation: { create: { resourceName: `${c}/adGroups/-3`, campaign: `${c}/campaigns/-2`, name, status: 'ENABLED', type: 'SEARCH_STANDARD' } } },
		{
			adGroupAdOperation: {
				create: {
					adGroup: `${c}/adGroups/-3`,
					status: 'ENABLED',
					ad: {
						finalUrls: [input.finalUrl],
						responsiveSearchAd: { headlines: input.copy.headlines.map((text) => ({ text })), descriptions: input.copy.descriptions.map((text) => ({ text })) },
					},
				},
			},
		},
		...input.copy.keywords.slice(0, 20).map((text) => ({
			adGroupCriterionOperation: { create: { adGroup: `${c}/adGroups/-3`, status: 'ENABLED', keyword: { text, matchType: 'PHRASE' } } },
		})),
	]);
	const campaign = result.mutateOperationResponses?.find((r) => r.campaignResult?.resourceName)?.campaignResult?.resourceName;
	return { campaign: campaign ?? `${c}/campaigns/?`, currency: currency || 'INR' };
}

/** A Demand Gen campaign running the owner's YouTube video on YouTube in-stream, in-feed and Shorts. */
async function launchYouTube(env: Env, userId: string, id: string, input: AdLaunchInput): Promise<{ campaign: string; currency: string }> {
	const { token, account, target } = await access(env, userId, 'google_ads');
	const [login, currency] = target.split('|');
	const c = `customers/${account}`;
	const now = Date.now();
	const name = campaignName(input.copy.headlines[0], id);
	const result = await googleMutate(token, login || account, account, [
		{ assetOperation: { create: { resourceName: `${c}/assets/-10`, name: `${name} video`, youtubeVideoAsset: { youtubeVideoId: input.youtubeVideoId } } } },
		{ assetOperation: { create: { resourceName: `${c}/assets/-11`, name: `${name} logo`, type: 'IMAGE', imageAsset: { data: input.logoBase64 } } } },
		{ campaignBudgetOperation: { create: { resourceName: `${c}/campaignBudgets/-1`, name, amountMicros: micros(input.dailyBudget), deliveryMethod: 'STANDARD', explicitlyShared: false } } },
		{
			campaignOperation: {
				create: {
					resourceName: `${c}/campaigns/-2`,
					name,
					status: 'ENABLED',
					advertisingChannelType: 'DEMAND_GEN',
					campaignBudget: `${c}/campaignBudgets/-1`,
					targetSpend: {},
					containsEuPoliticalAdvertising: 'DOES_NOT_CONTAIN_EU_POLITICAL_ADVERTISING',
					startDateTime: googleTime(now),
					endDateTime: googleTime(now + input.days * 24 * 60 * 60 * 1000),
				},
			},
		},
		{ campaignCriterionOperation: { create: { campaign: `${c}/campaigns/-2`, location: { geoTargetConstant: 'geoTargetConstants/2356' } } } },
		{
			adGroupOperation: {
				create: {
					resourceName: `${c}/adGroups/-3`,
					campaign: `${c}/campaigns/-2`,
					name,
					status: 'ENABLED',
					demandGenAdGroupSettings: {
						channelControls: { selectedChannels: { gmail: false, discover: false, display: false, youtubeInFeed: true, youtubeInStream: true, youtubeShorts: true } },
					},
				},
			},
		},
		{
			adGroupAdOperation: {
				create: {
					adGroup: `${c}/adGroups/-3`,
					status: 'ENABLED',
					ad: {
						name,
						finalUrls: [input.finalUrl],
						demandGenVideoResponsiveAd: {
							videos: [{ asset: `${c}/assets/-10` }],
							logoImages: [{ asset: `${c}/assets/-11` }],
							headlines: input.copy.headlines.map((text) => ({ text })),
							longHeadlines: [{ text: input.copy.longHeadline }],
							descriptions: input.copy.descriptions.map((text) => ({ text })),
							businessName: { text: (input.businessName || 'Our business').slice(0, 25) },
						},
					},
				},
			},
		},
	]);
	const campaign = result.mutateOperationResponses?.find((r) => r.campaignResult?.resourceName)?.campaignResult?.resourceName;
	return { campaign: campaign ?? `${c}/campaigns/?`, currency: currency || 'INR' };
}

function linkedinHeaders(token: string): Record<string, string> {
	return { authorization: `Bearer ${token}`, 'LinkedIn-Version': linkedinVersion(), 'X-Restli-Protocol-Version': '2.0.0', 'content-type': 'application/json' };
}

async function linkedinCreate(url: string, token: string, body: unknown): Promise<string> {
	const res = await fetch(url, { method: 'POST', headers: linkedinHeaders(token), body: JSON.stringify(body) });
	if (!res.ok) {
		const text = await res.text();
		let reason = `${res.status}`;
		try {
			const b = JSON.parse(text) as { message?: string; errorDetails?: { inputErrors?: Array<{ description?: string }> } };
			reason = b.errorDetails?.inputErrors?.[0]?.description ?? b.message ?? reason;
		} catch {
			// keep the status
		}
		throw new Error(`LinkedIn: ${reason.slice(0, 250)}`);
	}
	return res.headers.get('x-restli-id') ?? '';
}

/** A website-visit text ad on LinkedIn, shown to people in India, paid per click. */
async function launchLinkedIn(env: Env, userId: string, id: string, input: AdLaunchInput): Promise<{ campaign: string; currency: string }> {
	const { token, account, target } = await access(env, userId, 'linkedin_ads');
	const currency = target || 'INR';
	const sponsoredAccount = `urn:li:sponsoredAccount:${account}`;
	const base = `https://api.linkedin.com/rest/adAccounts/${account}`;
	const now = Date.now();
	const end = now + input.days * 24 * 60 * 60 * 1000;
	const name = campaignName(input.copy.headlines[0], id);
	const groupId = await linkedinCreate(`${base}/adCampaignGroups`, token, { account: sponsoredAccount, name, status: 'ACTIVE', runSchedule: { start: now, end } });
	const campaignId = await linkedinCreate(`${base}/adCampaigns`, token, {
		account: sponsoredAccount,
		campaignGroup: groupId.startsWith('urn:') ? groupId : `urn:li:sponsoredCampaignGroup:${groupId}`,
		name,
		type: 'TEXT_AD',
		objectiveType: 'WEBSITE_VISIT',
		costType: 'CPC',
		// Bid a tenth of the day's budget per click, so a day buys about ten clicks at most.
		unitCost: { amount: String(Math.max(Math.round(input.dailyBudget / 10), 50)), currencyCode: currency },
		dailyBudget: { amount: String(Math.round(input.dailyBudget)), currencyCode: currency },
		locale: { country: 'US', language: 'en' },
		offsiteDeliveryEnabled: false,
		politicalIntent: 'NOT_POLITICAL',
		runSchedule: { start: now, end },
		targetingCriteria: {
			include: {
				and: [{ or: { 'urn:li:adTargetingFacet:locations': ['urn:li:geo:102713980'] } }, { or: { 'urn:li:adTargetingFacet:interfaceLocales': ['urn:li:locale:en_US'] } }],
			},
		},
		status: 'ACTIVE',
	});
	const campaign = campaignId.startsWith('urn:') ? campaignId : `urn:li:sponsoredCampaign:${campaignId}`;
	await linkedinCreate(`${base}/creatives`, token, {
		campaign,
		intendedStatus: 'ACTIVE',
		content: { textAd: { headline: input.copy.headlines[0], description: input.copy.descriptions[0], landingPage: input.finalUrl } },
	});
	return { campaign, currency };
}

/** Builds and starts the campaign. A refusal is kept with the network's reason so the owner can see what to fix. */
export async function launchNetworkAd(env: Env, userId: string, input: AdLaunchInput): Promise<NetworkAdRow> {
	await ensureTable(env);
	validate(input);
	const id = crypto.randomUUID();
	const record: AdRecord = {
		id,
		app_id: input.appId,
		kind: input.kind,
		title: input.copy.headlines[0],
		daily_budget: Math.round(input.dailyBudget),
		currency: 'INR',
		days: input.days,
		status: 'active',
		campaign: null,
		error: null,
		created_at: Date.now(),
	};
	try {
		const done =
			input.kind === 'google_search' ? await launchGoogleSearch(env, userId, id, input) : input.kind === 'youtube' ? await launchYouTube(env, userId, id, input) : await launchLinkedIn(env, userId, id, input);
		record.campaign = done.campaign;
		record.currency = done.currency;
	} catch (error) {
		record.status = 'failed';
		record.error = error instanceof Error ? error.message.slice(0, 300) : 'The network refused the ad';
	}
	await env.DB.prepare(
		'INSERT INTO network_ads (id, user_id, app_id, kind, title, daily_budget, currency, days, status, campaign, error, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)',
	)
		.bind(record.id, userId, record.app_id, record.kind, record.title, record.daily_budget, record.currency, record.days, record.status, record.campaign, record.error, record.created_at)
		.run();
	return toRow(record);
}

async function ownedAd(env: Env, userId: string, adId: string): Promise<AdRecord> {
	await ensureTable(env);
	const row = await env.DB.prepare('SELECT * FROM network_ads WHERE id = ?1 AND user_id = ?2').bind(adId, userId).first<AdRecord>();
	if (!row || !row.campaign) throw new Error('Ad not found');
	return row;
}

/** Pauses or restarts a running campaign in the owner's ad account. */
export async function setNetworkAdRunning(env: Env, userId: string, adId: string, running: boolean): Promise<NetworkAdRow> {
	const row = await ownedAd(env, userId, adId);
	if (row.status === 'failed') throw new Error('This ad never started');
	if (row.kind === 'linkedin') {
		const { token, account } = await access(env, userId, 'linkedin_ads');
		const campaignId = row.campaign!.split(':').pop();
		const res = await fetch(`https://api.linkedin.com/rest/adAccounts/${account}/adCampaigns/${campaignId}`, {
			method: 'POST',
			headers: { ...linkedinHeaders(token), 'X-RestLi-Method': 'PARTIAL_UPDATE' },
			body: JSON.stringify({ patch: { $set: { status: running ? 'ACTIVE' : 'PAUSED' } } }),
		});
		if (!res.ok) throw new Error(`LinkedIn: could not ${running ? 'restart' : 'pause'} the ad (${res.status})`);
	} else {
		const { token, account, target } = await access(env, userId, 'google_ads');
		await googleMutate(token, target.split('|')[0] || account, account, [
			{ campaignOperation: { update: { resourceName: row.campaign, status: running ? 'ENABLED' : 'PAUSED' }, updateMask: 'status' } },
		]);
	}
	const status: NetworkAdRow['status'] = running ? 'active' : 'paused';
	await env.DB.prepare('UPDATE network_ads SET status = ?3 WHERE id = ?1 AND user_id = ?2').bind(adId, userId, status).run();
	return toRow({ ...row, status });
}

/** How the ad has done so far, straight from the network. */
export async function networkAdResults(env: Env, userId: string, adId: string): Promise<AdResults> {
	const row = await ownedAd(env, userId, adId);
	if (row.kind === 'linkedin') {
		const { token } = await access(env, userId, 'linkedin_ads');
		const start = new Date(row.created_at);
		const url =
			`https://api.linkedin.com/rest/adAnalytics?q=analytics&pivot=CAMPAIGN&timeGranularity=ALL` +
			`&dateRange=(start:(year:${start.getUTCFullYear()},month:${start.getUTCMonth() + 1},day:${start.getUTCDate()}))` +
			`&campaigns=List(${encodeURIComponent(row.campaign!)})&fields=impressions,clicks,costInLocalCurrency`;
		const res = await fetch(url, { headers: linkedinHeaders(token) });
		if (!res.ok) throw new Error(`LinkedIn: results are not available yet (${res.status})`);
		const body = (await res.json()) as { elements?: Array<{ impressions?: number; clicks?: number; costInLocalCurrency?: string }> };
		const e = body.elements?.[0];
		return { impressions: e?.impressions ?? 0, clicks: e?.clicks ?? 0, spent: Number(e?.costInLocalCurrency ?? 0) };
	}
	const { token, account, target } = await access(env, userId, 'google_ads');
	const res = await fetch(`${GOOGLE_ADS_API}/customers/${account}/googleAds:search`, {
		method: 'POST',
		headers: googleAdsHeaders(token, target.split('|')[0] || account),
		body: JSON.stringify({ query: `SELECT metrics.impressions, metrics.clicks, metrics.cost_micros FROM campaign WHERE campaign.resource_name = '${row.campaign}'` }),
	});
	if (!res.ok) throw new Error(`Google Ads: results are not available yet (${res.status})`);
	const body = (await res.json()) as { results?: Array<{ metrics?: { impressions?: string; clicks?: string; costMicros?: string } }> };
	const m = body.results?.[0]?.metrics;
	return { impressions: Number(m?.impressions ?? 0), clicks: Number(m?.clicks ?? 0), spent: Math.round(Number(m?.costMicros ?? 0) / 10_000) / 100 };
}

export const networkFor = (kind: AdKind): AdNetwork => NETWORK_OF[kind];

export interface ChannelVideo {
	id: string;
	title: string;
	thumbnail: string;
}

/** Recent uploads on the owner's YouTube channel, to pick one for a YouTube ad. */
export async function channelVideos(env: Env, userId: string): Promise<ChannelVideo[]> {
	const { token, account } = await access(env, userId, 'youtube');
	const auth = { authorization: `Bearer ${token}` };
	const channel = (await (await fetch(`https://www.googleapis.com/youtube/v3/channels?part=contentDetails&id=${account}`, { headers: auth })).json()) as {
		items?: Array<{ contentDetails?: { relatedPlaylists?: { uploads?: string } } }>;
	};
	const uploads = channel.items?.[0]?.contentDetails?.relatedPlaylists?.uploads;
	if (!uploads) return [];
	const list = (await (await fetch(`https://www.googleapis.com/youtube/v3/playlistItems?part=snippet&maxResults=12&playlistId=${uploads}`, { headers: auth })).json()) as {
		items?: Array<{ snippet?: { title?: string; resourceId?: { videoId?: string }; thumbnails?: { medium?: { url?: string }; default?: { url?: string } } } }>;
	};
	return (list.items ?? [])
		.map((i) => ({ id: i.snippet?.resourceId?.videoId ?? '', title: i.snippet?.title ?? 'Video', thumbnail: i.snippet?.thumbnails?.medium?.url ?? i.snippet?.thumbnails?.default?.url ?? '' }))
		.filter((v) => v.id);
}
