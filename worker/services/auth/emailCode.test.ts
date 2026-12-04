import { describe, expect, it } from 'vitest';
import {
	CODE_TTL_SECONDS,
	MAX_SENDS_PER_HOUR,
	MAX_VERIFY_ATTEMPTS,
	RESEND_COOLDOWN_SECONDS,
	decideSend,
	decideVerify,
	generateCode,
	hashCode,
	timingSafeEqual,
	type CodeRow,
} from './emailCode';

const row = (over: Partial<CodeRow> = {}): CodeRow => ({
	codeHash: 'h',
	expiresAt: 1_000 + CODE_TTL_SECONDS,
	attempts: 0,
	sentAt: 1_000,
	windowStart: 1_000,
	sentInWindow: 1,
	...over,
});

describe('generateCode', () => {
	it('is always six digits, keeping leading zeros', () => {
		expect(generateCode(() => 42)).toBe('000042');
		expect(generateCode(() => 999_999)).toBe('999999');
	});

	it('rejects values that would bias the result', () => {
		const values = [4_294_967_295, 4_294_000_000, 123_456];
		expect(generateCode(() => values.shift() as number)).toBe('123456');
	});
});

describe('hashCode', () => {
	it('depends on the email, the code and the secret', async () => {
		const base = await hashCode('s', 'a@x.com', '123456');
		expect(await hashCode('s', 'A@X.com', '123456')).toBe(base);
		expect(await hashCode('s', 'b@x.com', '123456')).not.toBe(base);
		expect(await hashCode('s', 'a@x.com', '123457')).not.toBe(base);
		expect(await hashCode('t', 'a@x.com', '123456')).not.toBe(base);
	});

	it('compares in a length-safe way', () => {
		expect(timingSafeEqual('abc', 'abc')).toBe(true);
		expect(timingSafeEqual('abc', 'abd')).toBe(false);
		expect(timingSafeEqual('abc', 'ab')).toBe(false);
	});
});

describe('decideSend', () => {
	it('allows the first send', () => {
		expect(decideSend(null, 5_000)).toEqual({ ok: true, windowStart: 5_000, sentInWindow: 1 });
	});

	it('enforces the resend cooldown', () => {
		const d = decideSend(row(), 1_000 + RESEND_COOLDOWN_SECONDS - 10);
		expect(d).toEqual({ ok: false, reason: 'cooldown', retryAfter: 10 });
	});

	it('limits sends per hour, then opens a new window', () => {
		const full = row({ sentInWindow: MAX_SENDS_PER_HOUR });
		const blocked = decideSend(full, 1_000 + RESEND_COOLDOWN_SECONDS + 1);
		expect(blocked.ok).toBe(false);
		const later = decideSend(full, 1_000 + 3_601);
		expect(later).toEqual({ ok: true, windowStart: 1_000 + 3_601, sentInWindow: 1 });
	});

	it('counts sends inside the window', () => {
		expect(decideSend(row({ sentInWindow: 2 }), 1_000 + RESEND_COOLDOWN_SECONDS + 1)).toEqual({ ok: true, windowStart: 1_000, sentInWindow: 3 });
	});
});

describe('decideVerify', () => {
	it('matches a correct, fresh code', () => {
		expect(decideVerify(row(), 1_100, 'h')).toBe('match');
	});

	it('rejects wrong, expired, missing and locked codes', () => {
		expect(decideVerify(row(), 1_100, 'x')).toBe('wrong');
		expect(decideVerify(row(), 1_000 + CODE_TTL_SECONDS, 'h')).toBe('expired');
		expect(decideVerify(null, 1_100, 'h')).toBe('missing');
		expect(decideVerify(row({ attempts: MAX_VERIFY_ATTEMPTS }), 1_100, 'h')).toBe('locked');
	});
});
