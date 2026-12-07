// The "Today" card: what needs the user now, plus a visit streak and the team's morale.

import { nextFestival } from './festivals';

const FESTIVAL_LOOKAHEAD_DAYS = 10;
const DAY_MS = 86_400_000;
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const LEAD_WINDOW_MS = 7 * DAY_MS;
const STREAK_LOOKBACK = 60;
const MORALE_FLOOR = 20;
const MORALE_DIP_PER_MISSED_DAY = 5;
const MORALE_DIP_CAP_DAYS = 6;
const MORALE_VISIT_GAIN = 3;

export interface TodayData {
	streak: number;
	waitingPosts: number;
	scheduledPosts: number;
	nextPostAt: number | null;
	newLeads: number;
	lastPost: { message: string; likes: number | null; comments: number | null; publishedAt: number } | null;
	teamMissedYou: boolean;
	festival: { name: string; inDays: number } | null;
}

/** Calendar day in Indian time, so a day does not change in the middle of the evening. */
const dayKey = (ms: number): string => new Date(ms + IST_OFFSET_MS).toISOString().slice(0, 10);
const dayNumber = (key: string): number => Math.floor(Date.parse(`${key}T00:00:00Z`) / DAY_MS);

async function safeCount(env: Env, sql: string, ...binds: unknown[]): Promise<number> {
	try {
		const row = await env.DB.prepare(sql).bind(...binds).first<{ n: number | null }>();
		return row?.n ?? 0;
	} catch {
		return 0; // a table that has not been created yet counts as empty
	}
}

/** Records today's visit once. Returns how many days the user was away, or 0 for a repeat visit or a first one. */
async function recordVisit(env: Env, userId: string, today: string): Promise<number> {
	await env.DB.prepare('CREATE TABLE IF NOT EXISTS troop_visits (user_id TEXT NOT NULL, day TEXT NOT NULL, PRIMARY KEY (user_id, day))').run();
	const previous = await env.DB.prepare('SELECT MAX(day) AS day FROM troop_visits WHERE user_id = ?1 AND day < ?2').bind(userId, today).first<{ day: string | null }>();
	const inserted = await env.DB.prepare('INSERT OR IGNORE INTO troop_visits (user_id, day) VALUES (?1, ?2)').bind(userId, today).run();
	if (inserted.meta.changes === 0 || !previous?.day) return 0;
	return dayNumber(today) - dayNumber(previous.day) - 1;
}

/** The team drifts after missed days and cheers up on a return visit. Morale never drops below the floor. */
async function adjustMorale(env: Env, userId: string, missedDays: number): Promise<void> {
	const dip = Math.min(missedDays, MORALE_DIP_CAP_DAYS) * MORALE_DIP_PER_MISSED_DAY;
	try {
		await env.DB.prepare('UPDATE troop_team SET morale = MIN(100, MAX(?2, morale - ?3 + ?4)) WHERE user_id = ?1')
			.bind(userId, MORALE_FLOOR, dip, MORALE_VISIT_GAIN)
			.run();
	} catch {
		// the team table appears with the first teammate; nothing to adjust before that
	}
}

async function streakFor(env: Env, userId: string, today: string): Promise<number> {
	const { results } = await env.DB.prepare('SELECT day FROM troop_visits WHERE user_id = ?1 ORDER BY day DESC LIMIT ?2').bind(userId, STREAK_LOOKBACK).all<{ day: string }>();
	let streak = 0;
	let expected = dayNumber(today);
	for (const { day } of results) {
		if (dayNumber(day) !== expected) break;
		streak += 1;
		expected -= 1;
	}
	return streak;
}

export async function getToday(env: Env, userId: string): Promise<TodayData> {
	const now = Date.now();
	const today = dayKey(now);
	const missed = await recordVisit(env, userId, today);
	if (missed >= 0) await adjustMorale(env, userId, missed);

	const [streak, waitingPosts, scheduledPosts, newLeads] = await Promise.all([
		streakFor(env, userId, today),
		safeCount(env, "SELECT COUNT(*) AS n FROM troop_plan WHERE user_id = ?1 AND status = 'draft'", userId),
		safeCount(env, "SELECT COUNT(*) AS n FROM meta_posts WHERE user_id = ?1 AND status = 'scheduled'", userId),
		safeCount(env, 'SELECT COUNT(*) AS n FROM jack_leads WHERE created_at > ?2 AND app_id IN (SELECT id FROM apps WHERE user_id = ?1)', userId, now - LEAD_WINDOW_MS),
	]);

	let nextPostAt: number | null = null;
	let lastPost: TodayData['lastPost'] = null;
	try {
		const next = await env.DB.prepare("SELECT MIN(scheduled_at) AS at FROM meta_posts WHERE user_id = ?1 AND status = 'scheduled'").bind(userId).first<{ at: number | null }>();
		nextPostAt = next?.at ?? null;
		const last = await env.DB.prepare("SELECT message, likes, comments, published_at FROM meta_posts WHERE user_id = ?1 AND status = 'posted' ORDER BY published_at DESC LIMIT 1")
			.bind(userId)
			.first<{ message: string; likes: number | null; comments: number | null; published_at: number }>();
		if (last) lastPost = { message: last.message, likes: last.likes, comments: last.comments, publishedAt: last.published_at };
	} catch {
		// no posts table or result columns yet
	}
	return { streak, waitingPosts, scheduledPosts, nextPostAt, newLeads, lastPost, teamMissedYou: missed >= 2, festival: nextFestival(today, FESTIVAL_LOOKAHEAD_DAYS) };
}

export interface Achievement {
	id: string;
	title: string;
	text: string;
	earned: boolean;
}

async function longestStreak(env: Env, userId: string): Promise<number> {
	try {
		const { results } = await env.DB.prepare('SELECT day FROM troop_visits WHERE user_id = ?1 ORDER BY day').bind(userId).all<{ day: string }>();
		let best = 0;
		let run = 0;
		let previous = Number.NaN;
		for (const { day } of results) {
			const n = dayNumber(day);
			run = n === previous + 1 ? run + 1 : 1;
			previous = n;
			best = Math.max(best, run);
		}
		return best;
	} catch {
		return 0;
	}
}

export async function getAchievements(env: Env, userId: string): Promise<Achievement[]> {
	const [sites, posted, leads, connected, streak] = await Promise.all([
		safeCount(env, 'SELECT COUNT(*) AS n FROM apps WHERE user_id = ?1', userId),
		safeCount(env, "SELECT COUNT(*) AS n FROM meta_posts WHERE user_id = ?1 AND status = 'posted'", userId),
		safeCount(env, 'SELECT COUNT(*) AS n FROM jack_leads WHERE app_id IN (SELECT id FROM apps WHERE user_id = ?1)', userId),
		safeCount(env, 'SELECT COUNT(*) AS n FROM meta_connections WHERE user_id = ?1', userId),
		longestStreak(env, userId),
	]);
	return [
		{ id: 'first-site', title: 'First website', text: 'Built your first website.', earned: sites >= 1 },
		{ id: 'connected', title: 'Connected', text: 'Linked Facebook and Instagram.', earned: connected >= 1 },
		{ id: 'first-post', title: 'First post', text: 'John published your first post.', earned: posted >= 1 },
		{ id: 'ten-posts', title: 'Regular poster', text: 'Ten posts published.', earned: posted >= 10 },
		{ id: 'first-lead', title: 'First lead', text: 'Maria collected a contact.', earned: leads >= 1 },
		{ id: 'streak-7', title: 'One week strong', text: 'Visited seven days in a row.', earned: streak >= 7 },
	];
}
