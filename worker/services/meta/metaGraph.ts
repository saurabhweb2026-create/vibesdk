// Shared Meta Graph API helpers: the API address, calls, token sealing and signed state.
export const GRAPH = 'https://graph.facebook.com/v21.0';

interface GraphError {
	error?: { message?: string; error_user_msg?: string };
}

// Page tokens are stored encrypted with a key derived from the platform secret.
async function cipherKey(env: Env): Promise<CryptoKey> {
	const raw = new TextEncoder().encode(`meta-token:${env.JWT_SECRET}`);
	const digest = await crypto.subtle.digest('SHA-256', raw);
	return crypto.subtle.importKey('raw', digest, 'AES-GCM', false, ['encrypt', 'decrypt']);
}

export const toB64 = (bytes: Uint8Array): string => btoa(String.fromCharCode(...bytes));
export const fromB64 = (text: string): Uint8Array => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

export async function seal(env: Env, plain: string): Promise<string> {
	const iv = crypto.getRandomValues(new Uint8Array(12));
	const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await cipherKey(env), new TextEncoder().encode(plain));
	return `${toB64(iv)}.${toB64(new Uint8Array(data))}`;
}

export async function unseal(env: Env, sealed: string): Promise<string> {
	const [iv, data] = sealed.split('.');
	const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(iv) }, await cipherKey(env), fromB64(data));
	return new TextDecoder().decode(plain);
}

export async function sign(env: Env, text: string): Promise<string> {
	const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(`meta-state:${env.JWT_SECRET}`), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
	return toB64(new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(text)))).replace(/[+/=]/g, '');
}

export async function graph<T>(url: string, init?: RequestInit): Promise<T> {
	const res = await fetch(url, init);
	const body = (await res.json()) as T & GraphError;
	if (!res.ok || body.error) throw new Error(body.error?.error_user_msg ?? body.error?.message ?? `Meta answered ${res.status}`);
	return body;
}

