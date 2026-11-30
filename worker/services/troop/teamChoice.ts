// Which of the four characters a user picked at sign-up, and the free trials of the others.
import { getAgentAccess, type AgentId } from '../credits/purchasedCredits';

export interface TeamChoice {
	onboarded: boolean;
	need: string;
	agents: AgentId[];
	/** Trial end time by character; a past time means the trial is over. */
	trials: Partial<Record<AgentId, number>>;
}

export const GOALS = ['website', 'ads', 'social', 'site-chat', 'whatsapp', 'leads'] as const;
export type Goal = (typeof GOALS)[number];

const ALL: AgentId[] = ['caesar', 'louie', 'jack', 'anni'];
const TRIAL_MS = 7 * 24 * 60 * 60 * 1000;
const RECOMMEND: Record<Goal, AgentId[]> = {
	website: ['caesar'],
	ads: ['louie'],
	social: ['louie'],
	'site-chat': ['jack'],
	whatsapp: ['anni'],
	leads: ['jack', 'anni'],
};

interface ChoiceRow {
	need: string;
	agents: string;
	trials: string;
}

let ready = false;

async function ensureTable(env: Env): Promise<void> {
	if (ready) return;
	await env.DB.prepare('CREATE TABLE IF NOT EXISTS troop_choice (user_id TEXT PRIMARY KEY, need TEXT NOT NULL DEFAULT \'\', agents TEXT NOT NULL, trials TEXT NOT NULL DEFAULT \'{}\', created_at INTEGER NOT NULL)').run();
	ready = true;
}

const isAgent = (value: unknown): value is AgentId => typeof value === 'string' && (ALL as string[]).includes(value);

export function recommendTeam(goals: string[]): AgentId[] {
	const picked = new Set<AgentId>();
	for (const goal of goals) for (const agent of RECOMMEND[goal as Goal] ?? []) picked.add(agent);
	return ALL.filter((a) => picked.has(a));
}

export async function getChoice(env: Env, userId: string): Promise<TeamChoice> {
	await ensureTable(env);
	const row = await env.DB.prepare('SELECT need, agents, trials FROM troop_choice WHERE user_id = ?1').bind(userId).first<ChoiceRow>();
	if (!row) return { onboarded: false, need: '', agents: [], trials: {} };
	return { onboarded: true, need: row.need, agents: (JSON.parse(row.agents) as unknown[]).filter(isAgent), trials: JSON.parse(row.trials) as TeamChoice['trials'] };
}

export async function saveChoice(env: Env, userId: string, need: string, agents: string[]): Promise<TeamChoice> {
	await ensureTable(env);
	const chosen = ALL.filter((a) => agents.includes(a));
	if (chosen.length === 0) throw new Error('Pick at least one teammate');
	await env.DB.prepare(
		`INSERT INTO troop_choice (user_id, need, agents, created_at) VALUES (?1, ?2, ?3, ?4)
		 ON CONFLICT(user_id) DO UPDATE SET need = ?2, agents = ?3`,
	)
		.bind(userId, need.trim().slice(0, 500), JSON.stringify(chosen), Date.now())
		.run();
	return getChoice(env, userId);
}

/** A free week with a teammate the user did not pick. Each teammate can be tried once. */
export async function startTrial(env: Env, userId: string, agent: string): Promise<TeamChoice> {
	if (!isAgent(agent)) throw new Error('Unknown teammate');
	const choice = await getChoice(env, userId);
	if (!choice.onboarded) throw new Error('Tell us what you need first');
	if (choice.agents.includes(agent)) throw new Error('This teammate is already on your team');
	if (choice.trials[agent]) throw new Error('You have already tried this teammate. Choose a plan to keep them.');
	const trials = { ...choice.trials, [agent]: Date.now() + TRIAL_MS };
	await env.DB.prepare('UPDATE troop_choice SET trials = ?2 WHERE user_id = ?1').bind(userId, JSON.stringify(trials)).run();
	return getChoice(env, userId);
}

/** What the user may open: paid plans, the picked teammates and running trials. Before sign-up questions are answered, everything stays open. */
export async function teamAccess(env: Env, userId: string): Promise<Record<AgentId, boolean>> {
	const [paid, choice] = await Promise.all([getAgentAccess(env, userId), getChoice(env, userId)]);
	const required = (env as unknown as Record<string, string | undefined>).TROOP_REQUIRE_PLAN === 'true';
	const now = Date.now();
	const access: Record<AgentId, boolean> = { caesar: true, louie: false, jack: false, anni: false };
	for (const agent of ALL) {
		const trial = choice.trials[agent] ?? 0;
		access[agent] = paid[agent] || choice.agents.includes(agent) || trial > now || (!choice.onboarded && !required) || agent === 'caesar';
	}
	return access;
}
