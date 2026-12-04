import { describe, expect, test } from 'bun:test';
import { FIRST_SITE_FREE_STEPS } from 'shared/pricing';
import { canAffordAdPack, takeFirstSiteStep, canAffordMedia, chargeAdPack, chargeMedia, getMediaStatus } from './purchasedCredits';

interface FakeState {
	plan: string;
	balance: number;
	pictures: number;
	reels: number;
	ledger: number[];
	firstSite?: number;
}

function fakeEnv(state: FakeState): Env {
	const stmt = (sql: string) => ({
		bind: (...args: unknown[]) => ({
			first: async () => {
				if (sql.includes('first_site_steps')) {
					const used = state.firstSite ?? 0;
					if (used >= Number(args[1])) return null;
					state.firstSite = used + 1;
					return { steps: used + 1 };
				}
				if (sql.includes('FROM media_usage')) return { pictures: state.pictures, reels: state.reels };
				if (sql.includes('FROM credit_balances')) return { balance: state.balance };
				return null;
			},
			all: async () => ({ results: sql.includes('FROM user_subs') ? [{ plan: state.plan, status: 'active', sid: 's', pe: null }] : [] }),
			run: async () => {
				if (sql.startsWith('INSERT INTO media_usage')) {
					if (sql.includes('pictures = pictures')) state.pictures += 1;
					else state.reels += 1;
				}
				if (sql.startsWith('UPDATE credit_balances')) {
					const cost = Number(args[0]);
					if (state.balance >= cost) {
						state.balance -= cost;
						return { meta: { changes: 1 } };
					}
					return { meta: { changes: 0 } };
				}
				if (sql.startsWith('INSERT INTO credit_ledger')) state.ledger.push(Number(args[1]));
				return { meta: { changes: 0 } };
			},
		}),
	});
	return {
		RAZORPAY_KEY_ID: 'k',
		RAZORPAY_KEY_SECRET: 's',
		DB: { prepare: (sql: string) => stmt(sql), batch: async () => [] },
	} as unknown as Env;
}

describe('John plan allowance and credits', () => {
	test('uses the 2 included pictures first, then 10 credits each', async () => {
		const state: FakeState = { plan: 'louie', balance: 25, pictures: 0, reels: 0, ledger: [] };
		const env = fakeEnv(state);
		expect(await chargeMedia(env, 'u', 'picture')).toBe('included');
		expect(await chargeMedia(env, 'u', 'picture')).toBe('included');
		expect((await getMediaStatus(env, 'u')).picturesLeft).toBe(0);
		expect(await chargeMedia(env, 'u', 'picture')).toBe('credits');
		expect(state.balance).toBe(15);
		expect(state.ledger).toEqual([-10]);
	});

	test('reels cost 40 credits once the 2 included are used', async () => {
		const state: FakeState = { plan: 'louie', balance: 39, pictures: 0, reels: 2, ledger: [] };
		const env = fakeEnv(state);
		expect(await canAffordMedia(env, 'u', 'reel')).toBe(false);
		await expect(chargeMedia(env, 'u', 'reel')).rejects.toThrow('40 credits');
		state.balance = 40;
		expect(await chargeMedia(env, 'u', 'reel')).toBe('credits');
		expect(state.balance).toBe(0);
	});

	test('Jack-only plan has no included pictures', async () => {
		const state: FakeState = { plan: 'basic', balance: 0, pictures: 0, reels: 0, ledger: [] };
		expect(await canAffordMedia(fakeEnv(state), 'u', 'picture')).toBe(false);
	});

	test('All in one includes 2 pictures and 2 reels', async () => {
		const state: FakeState = { plan: 'pro', balance: 0, pictures: 0, reels: 0, ledger: [] };
		const status = await getMediaStatus(fakeEnv(state), 'u');
		expect([status.picturesIncluded, status.reelsIncluded]).toEqual([2, 2]);
	});

	test('an ad pack costs 15 credits and is refused without them', async () => {
		const state: FakeState = { plan: 'louie', balance: 14, pictures: 0, reels: 0, ledger: [] };
		const env = fakeEnv(state);
		expect(await canAffordAdPack(env, 'u')).toBe(false);
		await expect(chargeAdPack(env, 'u')).rejects.toThrow('15 credits');
		state.balance = 15;
		await chargeAdPack(env, 'u');
		expect(state.balance).toBe(0);
		expect(state.ledger).toEqual([-15]);
	});

	test('every account gets a fixed number of free first-website steps, then none', async () => {
		const state: FakeState = { plan: 'louie', balance: 0, pictures: 0, reels: 0, ledger: [] };
		const env = fakeEnv(state);
		for (let i = 0; i < FIRST_SITE_FREE_STEPS; i++) expect(await takeFirstSiteStep(env, 'u')).toBe(true);
		expect(await takeFirstSiteStep(env, 'u')).toBe(false);
	});
});
