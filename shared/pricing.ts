// One source of truth for what AlwaysBro charges. The landing page, the upgrade window and the
// payment code all read this file, so the price a person sees is the price Razorpay charges.

export type PaidPlanId = 'basic' | 'louie' | 'jack' | 'anni' | 'pro';
export type AgentId = 'caesar' | 'louie' | 'jack' | 'anni';
/** Teammates who come with every plan rather than being bought one by one. */
export type HelperId = 'leo' | 'rita' | 'zoya' | 'arjun';
/** Everyone on the team page and in the wardrobe. */
export type TeamMemberId = AgentId | HelperId;

export interface PlanSpec {
	id: PaidPlanId;
	name: string;
	tag: string;
	priceInr: number;
	/** Credits added every time the monthly payment succeeds. */
	monthlyCredits: number;
	/** Websites that may be public or on a custom domain. */
	maxLiveSites: number;
	/** Pictures and reels John makes and posts for you each month, before credits are used. */
	pictures: number;
	reels: number;
	agents: AgentId[];
	headline: string;
	includes: string[];
	color: string;
}

export const PLAN_SPECS: readonly PlanSpec[] = [
	{
		id: 'basic',
		name: 'Jack',
		tag: 'Website builder',
		priceInr: 199,
		monthlyCredits: 100,
		maxLiveSites: 1,
		pictures: 0,
		reels: 0,
		agents: ['caesar'],
		headline: 'A live website, static or dynamic',
		includes: ['Your website live on the internet, with forms that save, logins and stored data', 'No AlwaysBro watermark', 'A .com domain free for the first year, or connect your own', '100 credits a month for changes and extra pages'],
		color: '#3b82f6',
	},
	{
		id: 'louie',
		name: 'John',
		tag: 'Ads and social',
		priceInr: 499,
		monthlyCredits: 150,
		maxLiveSites: 0,
		pictures: 2,
		reels: 2,
		agents: ['louie'],
		headline: '2 pictures and 2 reels every month',
		includes: ['2 pictures and 2 reels made, scheduled and posted for you', 'Ad copy, captions and a budget plan', 'More pictures and reels use credits', '150 credits a month'],
		color: '#ec4899',
	},
	{
		id: 'jack',
		name: 'Maria',
		tag: 'Customer chat',
		priceInr: 499,
		monthlyCredits: 150,
		maxLiveSites: 0,
		pictures: 0,
		reels: 0,
		agents: ['jack'],
		headline: 'Answers your website visitors',
		includes: ['Chats with visitors on your website', 'Saves every lead who leaves details', 'Learns your prices, timings and offers', '150 credits a month, replies use credits as they go'],
		color: '#14b8a6',
	},
	{
		id: 'anni',
		name: 'Anni',
		tag: 'WhatsApp',
		priceInr: 499,
		monthlyCredits: 150,
		maxLiveSites: 0,
		pictures: 0,
		reels: 0,
		agents: ['anni'],
		headline: 'Replies to your WhatsApp customers',
		includes: ['Answers people who click your ads and message you', 'Saves every lead', 'Setup with your business details', '150 credits a month, replies use credits as they go'],
		color: '#22c55e',
	},
	{
		id: 'pro',
		name: 'All in one',
		tag: 'The whole team',
		priceInr: 1499,
		monthlyCredits: 500,
		maxLiveSites: 1,
		pictures: 2,
		reels: 2,
		agents: ['caesar', 'louie', 'jack', 'anni'],
		headline: 'Jack, John, Maria and Anni together',
		includes: ['Everything in Jack, John, Maria and Anni', '2 pictures and 2 reels a month', 'Saves ₹197 a month against taking them one by one', '500 credits a month'],
		color: '#f59e0b',
	},
] as const;

export const FREE_DAILY_CREDITS = 20;

/** Builder steps every account gets free, once, so a first website can always be finished and previewed. */
export const FIRST_SITE_FREE_STEPS = 80;

/** What an action costs in credits. 1 credit is about one rupee. */
export interface CreditCost {
	id: string;
	who: AgentId;
	label: string;
	credits: number;
	per: string;
}

export const CREDIT_COSTS: readonly CreditCost[] = [
	{ id: 'jack-step', who: 'caesar', label: 'Jack builds or changes your site', credits: 2, per: 'each step, a one-page site takes about 20' },
	{ id: 'john-picture', who: 'louie', label: 'John makes and posts a picture', credits: 10, per: 'each extra picture' },
	{ id: 'john-reel', who: 'louie', label: 'John makes and posts a reel', credits: 40, per: 'each extra reel' },
	{ id: 'john-ads', who: 'louie', label: 'John writes an ad pack', credits: 15, per: 'each pack' },
	{ id: 'maria-reply', who: 'jack', label: 'Maria answers a visitor', credits: 1, per: 'each reply' },
	{ id: 'anni-reply', who: 'anni', label: 'Anni answers a WhatsApp customer', credits: 1, per: 'each reply' },
];

export interface PackSpec {
	id: string;
	label: string;
	credits: number;
	priceInr: number;
}

export const CREDIT_PACKS: readonly PackSpec[] = [
	{ id: 'pack-100', label: 'Starter top-up', credits: 100, priceInr: 100 },
	{ id: 'pack-500', label: 'Builder top-up', credits: 550, priceInr: 500 },
	{ id: 'pack-1000', label: 'Studio top-up', credits: 1200, priceInr: 1000 },
];

export const formatRupees = (n: number): string => '₹' + n.toLocaleString('en-IN');
