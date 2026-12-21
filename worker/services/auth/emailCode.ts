import { SecurityError, SecurityErrorType } from 'shared/types/errors';
import { validateEmail } from '../../utils/validationUtils';

/** One-time email sign-in codes: stored hashed, short lived, limited attempts and sends. */

export const CODE_TTL_SECONDS = 10 * 60;
export const MAX_VERIFY_ATTEMPTS = 5;
export const RESEND_COOLDOWN_SECONDS = 45;
export const MAX_SENDS_PER_HOUR = 5;
const HOUR_SECONDS = 60 * 60;

export interface CodeRow {
	codeHash: string;
	expiresAt: number;
	attempts: number;
	sentAt: number;
	windowStart: number;
	sentInWindow: number;
}

export type SendDecision = { ok: true; windowStart: number; sentInWindow: number } | { ok: false; reason: 'cooldown' | 'hourly'; retryAfter: number };

export type VerifyDecision = 'match' | 'wrong' | 'expired' | 'locked' | 'missing';

export function generateCode(randomU32: () => number = () => crypto.getRandomValues(new Uint32Array(1))[0]): string {
	// 4,294,000,000 is a multiple of one million, so rejecting above it keeps every code equally likely.
	for (;;) {
		const n = randomU32();
		if (n < 4_294_000_000) return String(n % 1_000_000).padStart(6, '0');
	}
}

export async function hashCode(secret: string, email: string, code: string): Promise<string> {
	const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(`email-code:${secret}`), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
	const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${email.toLowerCase()}:${code}`));
	return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function timingSafeEqual(a: string, b: string): boolean {
	if (a.length !== b.length) return false;
	let diff = 0;
	for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
	return diff === 0;
}

export function decideSend(row: CodeRow | null, now: number): SendDecision {
	if (!row) return { ok: true, windowStart: now, sentInWindow: 1 };
	const retryCooldown = row.sentAt + RESEND_COOLDOWN_SECONDS - now;
	if (retryCooldown > 0) return { ok: false, reason: 'cooldown', retryAfter: retryCooldown };
	const inWindow = now - row.windowStart < HOUR_SECONDS;
	if (inWindow && row.sentInWindow >= MAX_SENDS_PER_HOUR) return { ok: false, reason: 'hourly', retryAfter: row.windowStart + HOUR_SECONDS - now };
	return inWindow ? { ok: true, windowStart: row.windowStart, sentInWindow: row.sentInWindow + 1 } : { ok: true, windowStart: now, sentInWindow: 1 };
}

export function decideVerify(row: CodeRow | null, now: number, submittedHash: string): VerifyDecision {
	if (!row) return 'missing';
	if (row.expiresAt <= now) return 'expired';
	if (row.attempts >= MAX_VERIFY_ATTEMPTS) return 'locked';
	return timingSafeEqual(row.codeHash, submittedHash) ? 'match' : 'wrong';
}

const nowSec = (): number => Math.floor(Date.now() / 1000);

let tablesReady = false;

async function ensureTable(env: Env): Promise<void> {
	if (tablesReady) return;
	await env.DB.prepare(
		'CREATE TABLE IF NOT EXISTS email_login_codes (email TEXT PRIMARY KEY, code_hash TEXT NOT NULL, expires_at INTEGER NOT NULL, attempts INTEGER NOT NULL DEFAULT 0, sent_at INTEGER NOT NULL, window_start INTEGER NOT NULL, sent_in_window INTEGER NOT NULL)',
	).run();
	tablesReady = true;
}

async function readRow(env: Env, email: string): Promise<CodeRow | null> {
	return env.DB.prepare('SELECT code_hash AS codeHash, expires_at AS expiresAt, attempts, sent_at AS sentAt, window_start AS windowStart, sent_in_window AS sentInWindow FROM email_login_codes WHERE email = ?1')
		.bind(email)
		.first<CodeRow>();
}

function emailBody(code: string): { subject: string; text: string; html: string } {
	const minutes = CODE_TTL_SECONDS / 60;
	return {
		subject: `Your AlwaysBro sign-in code: ${code}`,
		text: `Your AlwaysBro sign-in code is ${code}. It works for ${minutes} minutes. If you did not ask for it, you can ignore this email.`,
		html: `<div style="font-family:Arial,sans-serif;max-width:420px;margin:0 auto;padding:24px;color:#1b1b1b"><h2 style="margin:0 0 12px">Sign in to AlwaysBro</h2><p style="margin:0 0 16px">Enter this code to sign in:</p><p style="font-size:32px;letter-spacing:8px;font-weight:700;margin:0 0 16px">${code}</p><p style="margin:0;color:#666;font-size:13px">It works for ${minutes} minutes. If you did not ask for it, you can ignore this email.</p></div>`,
	};
}

export async function requestEmailCode(env: Env, rawEmail: string): Promise<void> {
	const check = validateEmail(rawEmail);
	if (!check.valid) throw new SecurityError(SecurityErrorType.INVALID_INPUT, check.error || 'Invalid email address', 400);
	if (!env.EMAIL) throw new SecurityError(SecurityErrorType.INVALID_INPUT, 'Email sign-in is not available yet. Please use another sign-in method.', 503);
	const email = rawEmail.trim().toLowerCase();
	await ensureTable(env);
	const now = nowSec();
	const decision = decideSend(await readRow(env, email), now);
	if (!decision.ok) {
		const wait = decision.reason === 'cooldown' ? `Please wait ${decision.retryAfter} seconds before asking for another code.` : 'Too many codes requested. Please try again in a while.';
		throw new SecurityError(SecurityErrorType.RATE_LIMITED, wait, 429);
	}
	const code = generateCode();
	const codeHash = await hashCode(env.JWT_SECRET, email, code);
	await env.DB.prepare(
		'INSERT INTO email_login_codes (email, code_hash, expires_at, attempts, sent_at, window_start, sent_in_window) VALUES (?1, ?2, ?3, 0, ?4, ?5, ?6) ON CONFLICT(email) DO UPDATE SET code_hash = ?2, expires_at = ?3, attempts = 0, sent_at = ?4, window_start = ?5, sent_in_window = ?6',
	)
		.bind(email, codeHash, now + CODE_TTL_SECONDS, now, decision.windowStart, decision.sentInWindow)
		.run();
	const body = emailBody(code);
	try {
		await env.EMAIL.send({ to: email, from: { email: 'noreply@alwaysbro.com', name: 'AlwaysBro' }, ...body });
	} catch (error) {
		console.error('Sending sign-in code failed', error);
		await env.DB.prepare('DELETE FROM email_login_codes WHERE email = ?1').bind(email).run();
		throw new SecurityError(SecurityErrorType.INVALID_INPUT, 'We could not send the email. Please try again in a moment.', 502);
	}
}

/** Returns the normalised email once the code is right; throws otherwise. The code can be used once. */
export async function consumeEmailCode(env: Env, rawEmail: string, rawCode: string): Promise<string> {
	const email = rawEmail.trim().toLowerCase();
	const code = rawCode.replace(/\s+/g, '');
	if (!/^\d{6}$/.test(code)) throw new SecurityError(SecurityErrorType.INVALID_INPUT, 'Enter the 6-digit code from the email.', 400);
	await ensureTable(env);
	const now = nowSec();
	const row = await readRow(env, email);
	const verdict = decideVerify(row, now, await hashCode(env.JWT_SECRET, email, code));
	if (verdict === 'match') {
		const used = await env.DB.prepare('DELETE FROM email_login_codes WHERE email = ?1 AND code_hash = ?2').bind(email, row!.codeHash).run();
		if (used.meta.changes === 1) return email;
		throw new SecurityError(SecurityErrorType.UNAUTHORIZED, 'That code was already used. Please ask for a new one.', 401);
	}
	if (verdict === 'wrong') {
		await env.DB.prepare('UPDATE email_login_codes SET attempts = attempts + 1 WHERE email = ?1').bind(email).run();
		throw new SecurityError(SecurityErrorType.UNAUTHORIZED, 'That code is not right. Please check it and try again.', 401);
	}
	if (verdict === 'locked') throw new SecurityError(SecurityErrorType.RATE_LIMITED, 'Too many wrong tries. Please ask for a new code.', 429);
	throw new SecurityError(SecurityErrorType.UNAUTHORIZED, 'That code has expired or was never sent. Please ask for a new one.', 401);
}
