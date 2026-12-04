import { describe, expect, it } from 'vitest';
import { buildAttempts, modelChainFor, parseModelList, runWithFallback } from './model-resilience';

const noSleep = async () => {};
const fail = (status = 500, message = 'Capacity temporarily exceeded') =>
	new Response(JSON.stringify({ error: { message } }), { status });

describe('model chain', () => {
	it('puts cheap models first for free users and strong models first for paying users', () => {
		const free = ['f1', 'f2'];
		const paid = ['p2', 'p3'];
		expect(modelChainFor('free', 'p1', free, paid)).toEqual(['f1', 'f2', 'p1', 'p2', 'p3']);
		expect(modelChainFor('paid', 'p1', free, paid)).toEqual(['p1', 'p2', 'p3', 'f1', 'f2']);
		expect(modelChainFor('admin', 'p1', free, paid)[0]).toBe('p1');
	});

	it('drops duplicates and reads comma lists', () => {
		expect(modelChainFor('free', 'f1', ['f1'], ['f1'])).toEqual(['f1']);
		expect(parseModelList(' x , y ', ['z'])).toEqual(['x', 'y']);
		expect(parseModelList(undefined, ['z'])).toEqual(['z']);
	});
});

describe('model fallback', () => {
	it('retries a busy model, then succeeds', async () => {
		let calls = 0;
		const res = await runWithFallback(buildAttempts(['a', 'b']), async () => (++calls < 3 ? fail() : new Response('ok')), () => {}, noSleep);
		expect(await res.text()).toBe('ok');
		expect(calls).toBe(3);
	});

	it('moves on after the first model keeps failing', async () => {
		const used: string[] = [];
		const res = await runWithFallback(
			buildAttempts(['a', 'b']),
			async (model) => {
				used.push(model);
				return model === 'b' ? new Response('ok') : fail(503, 'down');
			},
			() => {},
			noSleep,
		);
		expect(await res.text()).toBe('ok');
		expect(used).toEqual(['a', 'a', 'a', 'b']);
	});

	it('skips straight to the next model when quota is used up', async () => {
		const used: string[] = [];
		const res = await runWithFallback(
			buildAttempts(['free', 'paid']),
			async (model) => {
				used.push(model);
				return model === 'paid' ? new Response('ok') : fail(429, 'Daily free quota exhausted');
			},
			() => {},
			noSleep,
		);
		expect(await res.text()).toBe('ok');
		expect(used).toEqual(['free', 'paid']);
	});

	it('skips a retired model without retrying it', async () => {
		const used: string[] = [];
		await runWithFallback(
			buildAttempts(['old', 'new']),
			async (model) => {
				used.push(model);
				return model === 'new' ? new Response('ok') : fail(500, 'model was deprecated');
			},
			() => {},
			noSleep,
		);
		expect(used).toEqual(['old', 'new']);
	});

	it('does not retry real errors', async () => {
		let calls = 0;
		const res = await runWithFallback(
			buildAttempts(['a', 'b']),
			async () => {
				calls += 1;
				return fail(400, 'bad request: invalid tool schema');
			},
			() => {},
			noSleep,
		);
		expect(res.status).toBe(400);
		expect(calls).toBe(1);
	});
});
