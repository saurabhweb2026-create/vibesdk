import {
	buildPreviewCookie,
	readPreviewCookie,
	verifySpacePreviewToken,
	type SpacePreviewClaims,
} from '../../utils/spacePreviewToken';
import { isSeparatePreviewDomain } from '../../utils/urls';
import { isWatermarked } from '../../services/credits/launchGate';
import { AppService } from '../../database/services/AppService';
import { RateLimitService } from '../../services/rate-limit/rateLimits';
import { getGlobalConfigurableSettings } from '../../config';
import { RateLimitExceededError } from 'shared/types/errors';
import { JWTUtils } from '../../utils/jwtUtils';

const SPACE_PREVIEW_ROUTE_PATTERN = /^\/space\/([^/]+)\/preview\/([^/]+)(?:\/.*)?$/;

type SpaceNamespace = {
	SPACE_DO?: DurableObjectNamespace;
};

export interface SpacePreviewParams {
	spaceName: string;
	branch: string;
}

export function matchSpacePreviewParams(pathname: string): SpacePreviewParams | null {
	const match = pathname.match(SPACE_PREVIEW_ROUTE_PATTERN);
	if (!match) return null;
	return {
		spaceName: decodeURIComponent(match[1]),
		branch: decodeURIComponent(match[2]),
	};
}

function getSpaceNamespace(env: Env): DurableObjectNamespace | null {
	const spaceNamespace = (env as unknown as SpaceNamespace).SPACE_DO;
	return spaceNamespace ?? null;
}

// Adds Maria's chat bubble to preview pages. The widget script stays silent until the owner switches Maria on.
function withSupportWidget(response: Response, env: Env, spaceName: string): Response {
	const type = response.headers.get('Content-Type') ?? '';
	if (!type.includes('text/html') || !env.CUSTOM_DOMAIN || !response.body) return response;
	const script = `<script src="https://${env.CUSTOM_DOMAIN}/api/jack/widget.js?bot=${encodeURIComponent(spaceName)}" async></script>`;
	let present = false;
	return new HTMLRewriter()
		.on('script', {
			element(el) {
				if ((el.getAttribute('src') ?? '').includes('/api/jack/widget.js')) present = true;
			},
		})
		.on('body', {
			element(el) {
				el.onEndTag((end) => {
					if (!present) end.before(script, { html: true });
				});
			},
		})
		.transform(response);
}

// Sites built on the free plan carry an AlwaysBro watermark: a tiled mark over the page and a corner badge.
// The script puts both back if they are removed, so a free site cannot simply be copied and republished.
function watermarkSource(origin: string): string {
	const tile = encodeURIComponent(
		'<svg xmlns="http://www.w3.org/2000/svg" width="320" height="200"><text x="20" y="110" font-family="Arial,sans-serif" font-size="20" font-weight="700" fill="#fff" fill-opacity="0.9" transform="rotate(-24 160 100)">Made with AlwaysBro (Free plan)</text></svg>',
	);
	return `(function(){var T="url(\\"data:image/svg+xml,${tile}\\")";
function add(){if(!document.body||document.getElementById('ab-wm'))return;
var w=document.createElement('div');w.id='ab-wm';
w.setAttribute('style','position:fixed;inset:0;z-index:2147483646;pointer-events:none;opacity:.2;mix-blend-mode:difference;background-image:'+T+';background-repeat:repeat');
var b=document.createElement('a');b.id='ab-wm-badge';b.href='${origin}';b.target='_blank';b.rel='noopener';b.textContent='Made with AlwaysBro';
b.setAttribute('style','position:fixed;right:12px;bottom:12px;z-index:2147483647;background:#0b0b14;color:#fff;font:600 12px/1 Arial,sans-serif;padding:8px 12px;border-radius:999px;text-decoration:none;box-shadow:0 4px 14px rgba(0,0,0,.35)');
document.body.appendChild(w);document.body.appendChild(b);}
function guard(){if(!document.getElementById('ab-wm')||!document.getElementById('ab-wm-badge')){var o=document.getElementById('ab-wm');if(o)o.remove();var p=document.getElementById('ab-wm-badge');if(p)p.remove();add();}}
add();new MutationObserver(guard).observe(document.documentElement,{childList:true,subtree:true});setInterval(guard,1500);})();`;
}

async function withWatermark(response: Response, env: Env, spaceName: string): Promise<Response> {
	const type = response.headers.get('Content-Type') ?? '';
	if (!type.includes('text/html') || !env.CUSTOM_DOMAIN || !response.body) return response;
	if (!(await isWatermarked(env, spaceName))) return response;
	const script = `<script>${watermarkSource(`https://${env.CUSTOM_DOMAIN}`)}</script>`;
	return new HTMLRewriter()
		.on('body', {
			element(el) {
				el.onEndTag((end) => end.before(script, { html: true }));
			},
		})
		.transform(response);
}

export async function forwardToSpacePreview(
	request: Request,
	env: Env,
	spaceName: string,
): Promise<Response> {
	const namespace = getSpaceNamespace(env);
	if (!namespace) {
		return new Response('Preview unavailable', { status: 404 });
	}
	// Strip `?t=` so the generated app never sees the token.
	const forwardedUrl = new URL(request.url);
	forwardedUrl.searchParams.delete('t');
	const forwardedRequest = new Request(forwardedUrl.toString(), request);
	const stub = namespace.get(namespace.idFromName(spaceName));
	try {
		const response = await stub.fetch(forwardedRequest);
		return withWatermark(withSupportWidget(response, env, spaceName), env, spaceName);
	} catch (e) {
		// A SpaceDO failure (e.g. no deployment yet, or a build error in the
		// generated app) must not escape as an unhandled exception — that
		// surfaces in dev as a miniflare "Unexpected end of JSON input" flood.
		// Return a graceful 503 the preview iframe can display instead.
		const message = e instanceof Error ? e.message : String(e);
		return new Response(
			`Preview not ready: ${message}. Deploy the app, then reload.`,
			{ status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } },
		);
	}
}

export function createPreviewAccessResponse(status: 401 | 403 | 429, title: string, message: string): Response {
	return new Response(
		`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title}</title><style>body{margin:0;font-family:Inter,system-ui,sans-serif;background:#0b1020;color:#e5e7eb;display:flex;align-items:center;justify-content:center;min-height:100vh;padding:24px}.card{max-width:480px;background:#111827;border:1px solid #374151;border-radius:12px;padding:24px;box-shadow:0 20px 45px rgba(0,0,0,.35)}h1{margin:0 0 12px;font-size:24px}p{margin:0;color:#cbd5e1;line-height:1.5}</style></head><body><div class="card"><h1>${title}</h1><p>${message}</p></div></body></html>`,
		{
			status,
			headers: {
				'Content-Type': 'text/html; charset=utf-8',
			},
		},
	);
}

function isWebSocketResponse(response: Response): boolean {
	return response.status === 101 || response.headers.get('Upgrade')?.toLowerCase() === 'websocket';
}

/**
 * Confirm the token's embedded `previewVersion` still matches the app's current
 * value. A visibility toggle bumps `previewVersion` (see AppService), so a token
 * minted while public is rejected after a public->private toggle. Read from the
 * primary DB (no cache) for ~1s revocation. `spaceName === appId`.
 */
async function isPreviewVersionCurrent(
	env: Env,
	spaceName: string,
	claims: SpacePreviewClaims,
): Promise<boolean> {
	const current = (await new AppService(env).getPreviewVersion(spaceName)) ?? 0;
	return current === claims.previewVersion;
}

/**
 * Enforce a per-preview-token rate limit. SpaceDO previews are dispatched
 * outside the Hono chain, so the global API limiter does not apply here.
 * Returns a `429` Response when the limit is exceeded, otherwise `null`.
 * The limiter is keyed by a hash of the token (never the raw token).
 */
async function enforcePreviewRateLimit(
	env: Env,
	token: string,
	request: Request,
): Promise<Response | null> {
	try {
		const config = await getGlobalConfigurableSettings(env);
		const tokenId = await JWTUtils.getInstance(env).hashToken(token);
		await RateLimitService.enforceSpacePreviewRateLimit(env, config.security.rateLimit, tokenId, request);
		return null;
	} catch (error) {
		if (error instanceof RateLimitExceededError) {
			return createPreviewAccessResponse(429, 'Too many requests', 'This preview is receiving too many requests. Please slow down and try again shortly.');
		}
		// Fail open on unexpected limiter errors — do not block a legit preview.
		return null;
	}
}

/**
 * Unified, token-only preview auth. A request is authorized if it carries a
 * valid path/branch-scoped preview cookie, or a valid `?t=` token (which then
 * bootstraps the cookie). No session cookie / DB ownership check (claims-only),
 * but the token's `previewVersion` must still match the app's current epoch.
 */
export async function handleSpacePreview(
	request: Request,
	env: Env,
	spaceName: string,
	branch: string,
): Promise<Response> {
	const url = new URL(request.url);
	const crossSite = isSeparatePreviewDomain(env);
	const secure = url.protocol === 'https:';

	// 1. Existing preview cookie (covers iframe sub-resources / client fetches).
	const cookieToken = readPreviewCookie(request);
	if (cookieToken) {
		const claims = await verifySpacePreviewToken(env, cookieToken, spaceName, branch);
		if (claims && (await isPreviewVersionCurrent(env, spaceName, claims))) {
			const limited = await enforcePreviewRateLimit(env, cookieToken, request);
			if (limited) return limited;
			return forwardToSpacePreview(request, env, spaceName);
		}
	}

	// 2. `?t=` token: forward and bootstrap the cookie (serve-in-place).
	const queryToken = url.searchParams.get('t') ?? '';
	if (queryToken) {
		const claims = await verifySpacePreviewToken(env, queryToken, spaceName, branch);
		if (claims && (await isPreviewVersionCurrent(env, spaceName, claims))) {
			const limited = await enforcePreviewRateLimit(env, queryToken, request);
			if (limited) return limited;
			const response = await forwardToSpacePreview(request, env, spaceName);
			if (isWebSocketResponse(response)) {
				return response;
			}
			const withCookie = new Response(response.body, response);
			withCookie.headers.append(
				'Set-Cookie',
				buildPreviewCookie({ token: queryToken, spaceName, branch, crossSite, secure }),
			);
			return withCookie;
		}
	}

	if (queryToken || cookieToken) {
		return createPreviewAccessResponse(401, 'Access denied', 'This preview link is invalid or has expired.');
	}
	return createPreviewAccessResponse(401, 'Access denied', 'This preview link is missing an access token.');
}
