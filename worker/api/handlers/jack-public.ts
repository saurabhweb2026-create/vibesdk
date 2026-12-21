import { chargeReply } from '../../services/credits/purchasedCredits';
import { askJack, defaultGreeting } from '../../services/troop/jack';
import { getSiteBrand } from '../../services/troop/plan';
import { dueForCheck, getSiteKnowledge, learnSite } from '../../services/troop/siteKnowledge';
import { getContact } from '../../services/troop/accounts';
import {
	canUseTroop,
	getBot,
	getSiteById,
	recentTurns,
	saveLead,
	saveTurn,
	takeUsage,
} from '../../services/troop/troopStore';

// Public endpoints used by the Maria chat bubble on a customer's own website.
// They sit outside the signed-in API: no cookies are involved, so they answer any origin.

const CORS: Record<string, string> = {
	'access-control-allow-origin': '*',
	'access-control-allow-methods': 'GET, POST, OPTIONS',
	'access-control-allow-headers': 'content-type',
	'access-control-max-age': '86400',
};

const DEFAULT_APP_DAILY_LIMIT = 300;
const VISITOR_DAILY_LIMIT = 60;
const MAX_MESSAGE_LENGTH = 500;

const LEAD_SITE_DAILY_LIMIT = 200;
const LEAD_SENDER_DAILY_LIMIT = 10;

export function isJackPublicPath(pathname: string): boolean {
	return pathname === '/api/jack/widget.js' || pathname === '/api/jack/public/chat' || pathname === '/api/jack/public/lead';
}

function json(body: unknown, status = 200): Response {
	return new Response(JSON.stringify(body), { status, headers: { ...CORS, 'content-type': 'application/json' } });
}

const safeId = (v: unknown): string => (typeof v === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(v) ? v : '');

interface WidgetConfig {
	origin: string;
	botId: string;
	/** The business name shown in the header. */
	name: string;
	greeting: string;
	subline: string;
	teaser: string;
	suggestions: string[];
	accent: string;
	accentText: string;
	/** The business's WhatsApp number, digits with country code, offered when Maria hands over to the team. */
	whatsapp: string;
}

/** Text colour that reads on the accent. */
function readableOn(hex: string): string {
	const n = parseInt(hex.slice(1), 16);
	return 0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255) > 165 ? '#111111' : '#ffffff';
}

/** A brand colour dark enough for buttons and the visitor's own messages. */
function pickAccent(colors: string[] | undefined): string {
	for (const c of colors ?? []) {
		if (!/^#[0-9a-f]{6}$/i.test(c)) continue;
		const n = parseInt(c.slice(1), 16);
		const lum = 0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255);
		if (lum > 40 && lum < 200) return c.toLowerCase();
	}
	return '#0f766e';
}

// The bubble on the customer's website. Plain ES5 so it runs on any site; everything is drawn inside a
// shadow root so the site's styles cannot break it and it cannot break the site.
const WIDGET = `(function(){
var C=__CONFIG__;
if(window.__mtJack)return;window.__mtJack=1;
var vid;try{vid=localStorage.getItem('mt_jack_v');if(!vid){vid='v'+Math.random().toString(36).slice(2)+Date.now().toString(36);localStorage.setItem('mt_jack_v',vid);}}catch(e){vid='v'+Math.random().toString(36).slice(2);}
var host=document.createElement('div');host.id='alwaysbro-maria';host.style.cssText='position:fixed;z-index:2147483646;right:0;bottom:0;width:0;height:0';
var root=host.attachShadow?host.attachShadow({mode:'open'}):host;
var face=C.origin+'/troop/maria-face.webp';
var css='*{box-sizing:border-box;font-family:Inter,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}'+
'.btn{position:fixed;right:20px;bottom:20px;width:62px;height:62px;border-radius:50%;border:0;padding:0;cursor:pointer;background:#fff url('+face+') center/cover;box-shadow:0 10px 30px rgba(0,0,0,.25),0 0 0 3px #fff;transition:transform .2s}'+
'.btn:hover{transform:scale(1.06)}.dot{position:absolute;right:2px;bottom:2px;width:14px;height:14px;border-radius:50%;background:#22c55e;border:2px solid #fff}'+
'.tease{position:fixed;right:20px;bottom:94px;max-width:250px;background:#fff;color:#111;border-radius:16px 16px 4px 16px;padding:12px 32px 12px 14px;font-size:14px;line-height:1.35;box-shadow:0 12px 32px rgba(0,0,0,.18);cursor:pointer;opacity:0;transform:translateY(8px);transition:opacity .35s,transform .35s}'+
'.tease.on{opacity:1;transform:none}.tease b{display:block;font-size:12px;color:#6b7280;font-weight:600;margin-bottom:2px}.tx{position:absolute;right:8px;top:6px;border:0;background:none;color:#9ca3af;font-size:16px;cursor:pointer}'+
'.panel{position:fixed;right:20px;bottom:96px;width:380px;height:620px;max-height:calc(100vh - 116px);background:#faf8f5;border-radius:22px;overflow:hidden;display:none;flex-direction:column;box-shadow:0 24px 70px rgba(0,0,0,.28)}'+
'.panel.on{display:flex;animation:up .25s ease-out}@keyframes up{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:none}}'+
'@media (max-width:520px){.panel{right:0;bottom:0;width:100vw;height:100%;max-height:100%;border-radius:0}.btn.open{display:none}}'+
'.head{display:flex;align-items:center;gap:12px;padding:14px 16px;background:#111;color:#fff}.av{width:40px;height:40px;border-radius:50%;background:#fff url('+face+') center/cover;flex:none}'+
'.who{flex:1;min-width:0}.who b{display:block;font-size:16px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.who span{font-size:12px;color:#d1d5db}.who span:before{content:"";display:inline-block;width:7px;height:7px;border-radius:50%;background:#22c55e;margin-right:6px;vertical-align:1px}'+
'.x{border:0;background:none;color:#fff;font-size:22px;cursor:pointer;padding:4px 6px;line-height:1}'+
'.body{flex:1;overflow-y:auto;padding:20px 18px 12px}.hero .big{width:54px;height:54px;border-radius:50%;background:#e5e7eb url('+face+') center/cover;border:2px solid #fff;box-shadow:0 2px 10px rgba(0,0,0,.08)}'+
'.hero h2{margin:14px 0 6px;font-size:20px;line-height:1.3;color:#111;font-weight:700}.hero p{margin:0;color:#6b7280;font-size:14px;line-height:1.45}'+
'.try{margin:20px 0 10px;font-size:11px;letter-spacing:.12em;font-weight:700;color:#6b7280}.chips{display:flex;flex-wrap:wrap;gap:8px}'+
'.chip{border:1.5px solid #d6d3d1;background:#fff;color:#111;border-radius:999px;padding:9px 14px;font-size:14px;cursor:pointer;transition:background .15s,border-color .15s}.chip:hover{border-color:#111}'+
'.msgs{display:flex;flex-direction:column;gap:10px;margin-top:18px}.m{max-width:84%;padding:10px 13px;border-radius:16px;font-size:14px;line-height:1.45;white-space:pre-wrap;word-break:break-word}'+
'.me{align-self:flex-end;border-bottom-right-radius:4px}.her{align-self:flex-start;background:#fff;color:#111;border:1px solid #ece9e4;border-bottom-left-radius:4px}'+
'.typing span{display:inline-block;width:6px;height:6px;margin:0 2px;border-radius:50%;background:#a8a29e;animation:b 1s infinite}.typing span:nth-child(2){animation-delay:.15s}.typing span:nth-child(3){animation-delay:.3s}@keyframes b{0%,60%,100%{opacity:.3}30%{opacity:1}}'+
'form{display:flex;gap:10px;align-items:center;padding:12px 14px 8px;border-top:1px solid #ece9e4;background:#faf8f5}'+
'input{flex:1;min-width:0;border:1.5px solid #e7e2da;background:#fff;border-radius:999px;padding:13px 18px;font-size:15px;color:#111;outline:none}input:focus{border-color:#a8a29e}'+
'.send{width:46px;height:46px;border-radius:50%;border:0;cursor:pointer;display:flex;align-items:center;justify-content:center;flex:none}.send:disabled{opacity:.45;cursor:default}'+
'.by{text-align:center;font-size:11px;color:#9ca3af;padding:0 0 10px;background:#faf8f5}.by a{color:#6b7280;font-weight:600;text-decoration:none}';
var style=document.createElement('style');style.textContent=css;root.appendChild(style);
function el(t,c,x){var n=document.createElement(t);if(c)n.className=c;if(x!=null)n.textContent=x;return n;}
var btn=el('button','btn');btn.setAttribute('aria-label','Chat with '+C.name);btn.appendChild(el('span','dot'));
var tease=el('div','tease');var tb=el('b','',C.name);tease.appendChild(tb);tease.appendChild(document.createTextNode(C.teaser));
var tx=el('button','tx','\u00d7');tx.setAttribute('aria-label','Close');tease.appendChild(tx);
var panel=el('div','panel');panel.setAttribute('role','dialog');panel.setAttribute('aria-label','Chat with '+C.name);
var head=el('div','head');head.appendChild(el('div','av'));var who=el('div','who');who.appendChild(el('b','',C.name));who.appendChild(el('span','','Online'));head.appendChild(who);
var close=el('button','x','\u00d7');close.setAttribute('aria-label','Close chat');head.appendChild(close);
var body=el('div','body');var hero=el('div','hero');hero.appendChild(el('div','big'));hero.appendChild(el('h2','',C.greeting));hero.appendChild(el('p','',C.subline));
var tryL=el('div','try','TRY ASKING');var chips=el('div','chips');
C.suggestions.forEach(function(q){var c=el('button','chip',q);c.type='button';c.onclick=function(){ask(q);};chips.appendChild(c);});
hero.appendChild(tryL);hero.appendChild(chips);var msgs=el('div','msgs');body.appendChild(hero);body.appendChild(msgs);
var form=el('form');var inp=el('input');inp.placeholder='Ask me anything...';inp.maxLength=__MAX__;inp.setAttribute('aria-label','Your message');
var send=el('button','send');send.type='submit';send.setAttribute('aria-label','Send');send.style.background=C.accent;
send.innerHTML='<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="'+C.accentText+'" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 2 11 13"/><path d="M22 2 15 22l-4-9-9-4z"/></svg>';
form.appendChild(inp);form.appendChild(send);
var by=el('div','by');by.innerHTML='Powered by <a href="https://alwaysbro.com" target="_blank" rel="noopener">AlwaysBro</a>';
panel.appendChild(head);panel.appendChild(body);panel.appendChild(form);panel.appendChild(by);
function bubble(text,mine){var b=el('div','m '+(mine?'me':'her'),text);if(mine){b.style.background=C.accent;b.style.color=C.accentText;}msgs.appendChild(b);body.scrollTop=body.scrollHeight;return b;}
function typing(){var b=el('div','m her typing');b.innerHTML='<span></span><span></span><span></span>';msgs.appendChild(b);body.scrollTop=body.scrollHeight;return b;}
var busy=false;
function ask(m){m=(m||'').trim();if(!m||busy)return;busy=true;send.disabled=true;tryL.style.display='none';chips.style.display='none';bubble(m,true);var wait=typing();
fetch(C.origin+'/api/jack/public/chat',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({bot:C.botId,visitor:vid,message:m})})
.then(function(r){return r.json();}).then(function(d){wait.className='m her';wait.textContent=d&&d.reply?d.reply:(d&&d.error)||'Sorry, something went wrong.';if(d&&d.needsHuman&&C.whatsapp){var a=el('a','chip','Continue on WhatsApp');a.href='https://wa.me/'+C.whatsapp+'?text='+encodeURIComponent(m);a.target='_blank';a.rel='noopener';a.style.cssText='align-self:flex-start;text-decoration:none;display:inline-block;background:#22c55e;color:#fff;border-color:#22c55e';msgs.appendChild(a);}})
.catch(function(){wait.className='m her';wait.textContent='Sorry, I could not connect. Please try again.';})
.then(function(){busy=false;send.disabled=false;body.scrollTop=body.scrollHeight;});}
function open(){panel.classList.add('on');btn.classList.add('open');tease.classList.remove('on');tease.style.display='none';try{sessionStorage.setItem('mt_jack_t','1');}catch(e){}setTimeout(function(){inp.focus();},60);}
function shut(){panel.classList.remove('on');btn.classList.remove('open');}
btn.onclick=function(){panel.classList.contains('on')?shut():open();};close.onclick=shut;tease.onclick=open;
tx.onclick=function(e){e.stopPropagation();tease.classList.remove('on');try{sessionStorage.setItem('mt_jack_t','1');}catch(x){}setTimeout(function(){tease.style.display='none';},350);};
form.onsubmit=function(e){e.preventDefault();var m=inp.value;inp.value='';ask(m);};
document.addEventListener('keydown',function(e){if(e.key==='Escape')shut();});
root.appendChild(tease);root.appendChild(panel);root.appendChild(btn);document.body.appendChild(host);
var seen=false;try{seen=sessionStorage.getItem('mt_jack_t')==='1';}catch(e){}
if(!seen&&C.teaser)setTimeout(function(){if(!panel.classList.contains('on'))tease.classList.add('on');},3500);
})();`;

function widgetSource(cfg: WidgetConfig): string {
	const json = JSON.stringify(cfg).replace(/</g, '\\u003c').replace(/\u2028|\u2029/g, '');
	return WIDGET.replace('__CONFIG__', json).replace('__MAX__', String(MAX_MESSAGE_LENGTH));
}

async function handleWidget(env: Env, request: Request, ctx: ExecutionContext): Promise<Response> {
	// Every page view of every customer site asks for this script; the edge keeps it for five minutes.
	const cache = (caches as unknown as { default: Cache }).default;
	const hit = await cache.match(request.url);
	if (hit) return hit;
	const response = await buildWidget(env, request, ctx);
	if (response.headers.get('cache-control')?.startsWith('public')) ctx.waitUntil(cache.put(request.url, response.clone()));
	return response;
}

async function buildWidget(env: Env, request: Request, ctx: ExecutionContext): Promise<Response> {
	const url = new URL(request.url);
	const botId = safeId(url.searchParams.get('bot'));
	const bot = botId ? await getBot(env, botId) : null;
	const headers = { ...CORS, 'content-type': 'application/javascript; charset=utf-8', 'cache-control': 'public, max-age=300' };
	if (!bot || !bot.enabled) {
		// Not cached, so switching Maria on shows her on the next page view.
		return new Response('/* Maria is not switched on for this site */', { status: 200, headers: { ...headers, 'cache-control': 'no-store' } });
	}
	const [learned, brand, site, contact] = await Promise.all([getSiteKnowledge(env, bot.appId), getSiteBrand(env, bot.appId), getSiteById(env, bot.appId), getContact(env, bot.userId, bot.appId).catch(() => null)]);
	const digits = (contact?.phone ?? '').replace(/\D/g, '');
	const whatsapp = digits.length === 10 ? `91${digits}` : digits.length >= 11 && digits.length <= 15 ? digits : '';
	// The first visitors of a new site get the plain greeting while Maria reads the site in the background.
	if (site && (!learned || (await dueForCheck(env, bot.appId)))) ctx.waitUntil(learnSite(env, site, bot.businessName).then(() => undefined).catch((e) => console.error('Maria could not learn the site', e)));
	const name = bot.businessName || site?.title || 'Maria';
	const accent = pickAccent(brand?.colors);
	return new Response(
		widgetSource({
			origin: url.origin,
			botId: bot.appId,
			name,
			greeting: (bot.greeting && bot.greeting !== defaultGreeting(bot.businessName) ? bot.greeting : '') || learned?.greeting || defaultGreeting(bot.businessName),
			subline: learned?.subline || 'Ask me about our products, prices, timings or orders.',
			teaser: learned?.teaser || 'Hi! Can I help you find something?',
			suggestions: learned?.suggestions?.length ? learned.suggestions : ['What do you offer?', 'What are your prices?', 'Where are you located?', 'How do I order?'],
			accent,
			accentText: readableOn(accent),
			whatsapp,
		}),
		{ status: 200, headers },
	);
}

async function handleChat(env: Env, request: Request): Promise<Response> {
	let body: { bot?: unknown; visitor?: unknown; message?: unknown };
	try {
		body = (await request.json()) as typeof body;
	} catch {
		return json({ error: 'Bad request' }, 400);
	}

	const botId = safeId(body.bot);
	const visitorId = safeId(body.visitor);
	const message = typeof body.message === 'string' ? body.message.trim().slice(0, MAX_MESSAGE_LENGTH) : '';
	if (!botId || !visitorId || !message) return json({ error: 'Bad request' }, 400);

	const bot = await getBot(env, botId);
	if (!bot || !bot.enabled) return json({ error: 'This chat is not available right now.' }, 404);
	if (!(await canUseTroop(env, bot.userId, 'jack'))) return json({ error: 'This chat is not available right now.' }, 403);

	const rawLimit = Number((env as unknown as Record<string, string | undefined>).JACK_DAILY_LIMIT);
	const appLimit = Number.isFinite(rawLimit) && rawLimit > 0 ? rawLimit : DEFAULT_APP_DAILY_LIMIT;
	const withinApp = await takeUsage(env, `jack-app:${botId}`, appLimit);
	const withinVisitor = await takeUsage(env, `jack-visitor:${visitorId}`, VISITOR_DAILY_LIMIT);
	if (!withinApp || !withinVisitor) {
		return json({ error: 'We have reached the chat limit for today. Please try again tomorrow.' }, 429);
	}

	if (!(await chargeReply(env, bot.userId, 'Maria'))) {
		return json({ error: 'Maria cannot answer right now. Please leave your phone number on the website and the team will call you.' }, 503);
	}

	try {
		const [history, site, brand, learned] = await Promise.all([recentTurns(env, botId, visitorId, 10), getSiteById(env, botId), getSiteBrand(env, botId), getSiteKnowledge(env, botId)]);
		const answer = await askJack(env, bot, site, brand, history, message, undefined, learned?.knowledge ?? '');
		await saveTurn(env, { appId: botId, visitorId, role: 'user', content: message });
		await saveTurn(env, { appId: botId, visitorId, role: 'assistant', content: answer.reply, needsHuman: answer.needsHuman });
		if (answer.contact) {
			await saveLead(env, { appId: botId, visitorId, contact: answer.contact, note: message.slice(0, 200) });
		}
		return json({ reply: answer.reply, needsHuman: answer.needsHuman });
	} catch (error) {
		console.error('Maria chat failed', error);
		return json({ error: 'Maria is busy right now. Please try again in a moment.' }, 503);
	}
}

const field = (v: unknown, max: number): string => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');

/** An enquiry form on a website Jack built: the details go to the owner's leads, the same as a lead Maria collects. */
async function handleLead(env: Env, request: Request): Promise<Response> {
	let body: { site?: unknown; name?: unknown; phone?: unknown; email?: unknown; message?: unknown };
	try {
		body = (await request.json()) as typeof body;
	} catch {
		return json({ error: 'Bad request' }, 400);
	}
	const siteId = safeId(body.site);
	const name = field(body.name, 80);
	const phone = field(body.phone, 30);
	const email = field(body.email, 120);
	const message = field(body.message, MAX_MESSAGE_LENGTH);
	if (!siteId || (!phone && !email)) return json({ error: 'Please add a phone number or an email so we can reach you.' }, 400);
	if (phone && !/^[+\d][\d\s()-]{6,}$/.test(phone)) return json({ error: 'Please check the phone number.' }, 400);
	if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: 'Please check the email address.' }, 400);

	const site = await getSiteById(env, siteId);
	if (!site) return json({ error: 'This form is not connected yet.' }, 404);
	const sender = request.headers.get('cf-connecting-ip') ?? 'unknown';
	const withinSite = await takeUsage(env, `lead-site:${siteId}`, LEAD_SITE_DAILY_LIMIT);
	const withinSender = await takeUsage(env, `lead-sender:${sender}`, LEAD_SENDER_DAILY_LIMIT);
	if (!withinSite || !withinSender) return json({ error: 'Too many messages today. Please call or try again tomorrow.' }, 429);

	const contact = [name, phone, email].filter(Boolean).join(' · ');
	await saveLead(env, { appId: siteId, visitorId: `form-${crypto.randomUUID().slice(0, 12)}`, contact, note: message || 'Sent the enquiry form' });
	return json({ ok: true });
}

export async function handleJackPublic(env: Env, request: Request, ctx: ExecutionContext): Promise<Response> {
	if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
	const { pathname } = new URL(request.url);
	if (pathname === '/api/jack/widget.js' && request.method === 'GET') return handleWidget(env, request, ctx);
	if (pathname === '/api/jack/public/chat' && request.method === 'POST') return handleChat(env, request);
	if (pathname === '/api/jack/public/lead' && request.method === 'POST') return handleLead(env, request);
	return json({ error: 'Not found' }, 404);
}

