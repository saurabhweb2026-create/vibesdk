import { describe, expect, it } from 'vitest';
import { buildAttempts, parseFallbackModels, runWithFallback } from './model-resilience';

const noSleep = async () => {};
const fail = (status = 500, message = 'Capacity temporarily exceeded') =>
	new Response(JSON.stringify({ error: { message } }), { status });

describe('model resilience', () => {
	it('retries a busy model, then succeeds', async () => {
		let calls = 0;
		const res = await runWithFallback(
			buildAttempts('a', ['b']),
			async () => (++calls < 3 ? fail() : new Response('ok')),
			() => {},
			noSleep,
		);
		expect(await res.text()).toBe('ok');
		expect(calls).toBe(3);
	});

	it('moves to the fallback model after the primary keeps failing', async () => {
		const used: string[] = [];
		const res = await runWithFallback(
			buildAttempts('a', ['b']),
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

	it('does not retry real errors', async () => {
		let calls = 0;
		const res = await runWithFallback(
			buildAttempts('a', ['b']),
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

	it('uses defaults when no fallback is configured', () => {
		expect(parseFallbackModels(undefined).length).toBeGreaterThan(0);
		expect(parseFallbackModels(' x , y ')).toEqual(['x', 'y']);
		expect(buildAttempts('a', ['a', 'b']).map((a) => a.model)).toEqual(['a', 'b']);
	});
});
