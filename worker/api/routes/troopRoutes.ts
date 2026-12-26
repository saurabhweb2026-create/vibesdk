import { Hono, type Context } from 'hono';
import { AppEnv } from '../../types/appenv';
import { TroopController } from '../controllers/troop/controller';
import { DomainController } from '../controllers/domains/controller';
import { SocialController } from '../controllers/social/controller';
import { completeConnect as completeSocialConnect, forgetThreadsUser } from '../../services/social/socialService';
import { MetaController } from '../controllers/meta/controller';
import { completeConnect, readMedia } from '../../services/meta/metaService';
import { readOwnerFile } from '../../services/troop/ownerMedia';
import { stopMorningNotes } from '../../services/troop/morning';
import { scanSite } from '../../services/troop/scan';
import { errorResponse } from '../responses';
import { takeUsage } from '../../services/troop/troopStore';
import { OnboardingController } from '../controllers/onboarding/controller';
import { AnniController } from '../controllers/anni/controller';
import { PlanController } from '../controllers/plan/controller';
import { GrowthController } from '../controllers/growth/controller';
import { TeamController } from '../controllers/team/controller';
import { VoiceController } from '../controllers/voice/controller';
import { OwnerWhatsAppController } from '../controllers/ownerWhatsApp/controller';
import { UploadsController } from '../controllers/uploads/controller';
import { AccountsController } from '../controllers/accounts/controller';
import { DesignController } from '../controllers/design/controller';
import { VideosController } from '../controllers/videos/controller';
import { serveVideo } from '../../services/troop/videoLibrary';
import { speakAs, ttsConfigured } from '../../services/troop/tts';
import { INTRO_VERSION, isIntroSpeaker } from 'shared/team-intros';
import { introClip } from '../../services/troop/introVoice';
import { LANGUAGES, isSpeaker, type Speaker } from '../../services/troop/voice';
import { adaptController } from '../honoAdapter';
import { AuthConfig, setAuthLevel } from '../../middleware/auth/routeAuth';

export function setupTroopRoutes(app: Hono<AppEnv>): void {
	// Everything here needs a signed-in user; ownership of the website is checked in the controller.
	app.get('/api/troop/today', setAuthLevel(AuthConfig.authenticated), adaptController(TroopController, TroopController.today));
	app.get('/api/troop/leads', setAuthLevel(AuthConfig.authenticated), adaptController(TroopController, TroopController.leads));
	app.get('/api/troop/achievements', setAuthLevel(AuthConfig.authenticated), adaptController(TroopController, TroopController.achievements));
	app.get('/api/troop/sites', setAuthLevel(AuthConfig.authenticated), adaptController(TroopController, TroopController.listSites));
	app.post('/api/troop/business', setAuthLevel(AuthConfig.authenticated), adaptController(TroopController, TroopController.addBusiness));
	app.post('/api/louie/generate', setAuthLevel(AuthConfig.authenticated), adaptController(TroopController, TroopController.generateAds));
	app.post('/api/louie/council', setAuthLevel(AuthConfig.authenticated), adaptController(TroopController, TroopController.askCouncil));
	app.post('/api/louie/image', setAuthLevel(AuthConfig.authenticated), adaptController(TroopController, TroopController.generateImage));
	app.get('/api/louie/packs', setAuthLevel(AuthConfig.authenticated), adaptController(TroopController, TroopController.listAds));
	app.get('/api/jack/bot', setAuthLevel(AuthConfig.authenticated), adaptController(TroopController, TroopController.getJack));
	app.put('/api/jack/bot', setAuthLevel(AuthConfig.authenticated), adaptController(TroopController, TroopController.saveJack));
	app.post('/api/jack/learn', setAuthLevel(AuthConfig.authenticated), adaptController(TroopController, TroopController.learnJack));
	app.get('/api/team', setAuthLevel(AuthConfig.authenticated), adaptController(TeamController, TeamController.getTeam));
	app.put('/api/team/name', setAuthLevel(AuthConfig.authenticated), adaptController(TeamController, TeamController.rename));
	app.post('/api/team/wardrobe/buy', setAuthLevel(AuthConfig.authenticated), adaptController(TeamController, TeamController.buy));
	app.post('/api/team/wardrobe/wear', setAuthLevel(AuthConfig.authenticated), adaptController(TeamController, TeamController.wear));
	app.get('/api/skins', setAuthLevel(AuthConfig.authenticated), adaptController(TeamController, TeamController.getSkins));
	app.post('/api/skins/buy', setAuthLevel(AuthConfig.authenticated), adaptController(TeamController, TeamController.buySkin));
	app.post('/api/skins/equip', setAuthLevel(AuthConfig.authenticated), adaptController(TeamController, TeamController.equipSkin));
	app.get('/api/domain-shop/search', setAuthLevel(AuthConfig.authenticated), adaptController(DomainController, DomainController.search));
	app.get('/api/domain-shop/mine', setAuthLevel(AuthConfig.authenticated), adaptController(DomainController, DomainController.mine));
	app.post('/api/domain-shop/buy', setAuthLevel(AuthConfig.authenticated), adaptController(DomainController, DomainController.buy));
	app.post('/api/domain-shop/confirm', setAuthLevel(AuthConfig.authenticated), adaptController(DomainController, DomainController.confirm));
	app.get('/api/domains/:appId', setAuthLevel(AuthConfig.authenticated), adaptController(DomainController, DomainController.get));
	app.post('/api/domains/:appId', setAuthLevel(AuthConfig.authenticated), adaptController(DomainController, DomainController.connect));
	app.delete('/api/domains/:appId', setAuthLevel(AuthConfig.authenticated), adaptController(DomainController, DomainController.remove));
	app.get('/api/meta/status', setAuthLevel(AuthConfig.authenticated), adaptController(MetaController, MetaController.status));
	app.get('/api/meta/connect', setAuthLevel(AuthConfig.authenticated), adaptController(MetaController, MetaController.connect));
	app.delete('/api/meta/connection', setAuthLevel(AuthConfig.authenticated), adaptController(MetaController, MetaController.remove));
	app.get('/api/meta/ads', setAuthLevel(AuthConfig.authenticated), adaptController(MetaController, MetaController.ads));
	app.post('/api/meta/ads', setAuthLevel(AuthConfig.authenticated), adaptController(MetaController, MetaController.launch));
	app.post('/api/meta/post', setAuthLevel(AuthConfig.authenticated), adaptController(MetaController, MetaController.post));
	app.delete('/api/meta/post/:id', setAuthLevel(AuthConfig.authenticated), adaptController(MetaController, MetaController.cancel));
	app.get('/api/social/status', setAuthLevel(AuthConfig.authenticated), adaptController(SocialController, SocialController.status));
	app.get('/api/social/connect/:platform', setAuthLevel(AuthConfig.authenticated), adaptController(SocialController, SocialController.connect));
	app.delete('/api/social/connection/:platform', setAuthLevel(AuthConfig.authenticated), adaptController(SocialController, SocialController.remove));
	app.post('/api/social/captions', setAuthLevel(AuthConfig.authenticated), adaptController(SocialController, SocialController.captions));
	app.post('/api/social/media', setAuthLevel(AuthConfig.authenticated), adaptController(SocialController, SocialController.media));
	app.post('/api/social/post', setAuthLevel(AuthConfig.authenticated), adaptController(SocialController, SocialController.post));
	app.get('/api/social/ads', setAuthLevel(AuthConfig.authenticated), adaptController(SocialController, SocialController.ads));
	app.get('/api/social/youtube-videos', setAuthLevel(AuthConfig.authenticated), adaptController(SocialController, SocialController.youtubeVideos));
	app.post('/api/social/ads/write', setAuthLevel(AuthConfig.authenticated), adaptController(SocialController, SocialController.writeAd));
	app.post('/api/social/ads', setAuthLevel(AuthConfig.authenticated), adaptController(SocialController, SocialController.launchAd));
	app.post('/api/social/ads/:id/running', setAuthLevel(AuthConfig.authenticated), adaptController(SocialController, SocialController.setAdRunning));
	app.get('/api/social/ads/:id/results', setAuthLevel(AuthConfig.authenticated), adaptController(SocialController, SocialController.adResults));
	// LinkedIn, Threads and Google send the browser back here after sign-in; the signed state proves who started it.
	app.get('/api/social/callback/:route', setAuthLevel(AuthConfig.public), async (c) => {
		const code = c.req.query('code');
		const state = c.req.query('state');
		let platform = '';
		let reason = '';
		try {
			if (!code || !state) throw new Error(c.req.query('error_description') ?? 'The sign-in was cancelled');
			platform = await completeSocialConnect(c.env, c.req.param('route'), code, state);
		} catch (error) {
			reason = error instanceof Error ? error.message.slice(0, 200) : 'Could not connect';
			console.error('Social sign-in failed', reason);
		}
		const query = reason ? `social=error&reason=${encodeURIComponent(reason)}` : `social=connected&platform=${platform}`;
		return c.redirect(`/john?${query}`);
	});
	// Threads calls these when someone removes AlwaysBro or asks for their data to be deleted.
	const threadsForget = async (c: Context<AppEnv>) => {
		const form = await c.req.parseBody().catch(() => ({}) as Record<string, unknown>);
		const forgotten = await forgetThreadsUser(c.env, String(form.signed_request ?? ''));
		if (!forgotten) return c.json({ error: 'Invalid request' }, 400);
		const code = crypto.randomUUID();
		return c.json({ url: `https://${c.env.CUSTOM_DOMAIN}/api/social/threads/deletion?code=${code}`, confirmation_code: code });
	};
	app.post('/api/social/threads/deauthorize', setAuthLevel(AuthConfig.public), threadsForget);
	app.post('/api/social/threads/delete', setAuthLevel(AuthConfig.public), threadsForget);
	app.get('/api/social/threads/deletion', setAuthLevel(AuthConfig.public), (c) => c.text('Your Threads connection and its tokens have been deleted from AlwaysBro.'));
	// Meta redirects the browser here after sign-in; the signed state proves who started it.
	app.get('/api/meta/callback', setAuthLevel(AuthConfig.public), async (c) => {
		const code = c.req.query('code');
		const state = c.req.query('state');
		let result = 'connected';
		let mode = 'post';
		let reason = '';
		try {
			if (!code || !state) throw new Error('missing');
			mode = await completeConnect(c.env, code, state);
		} catch (error) {
			reason = error instanceof Error ? error.message.slice(0, 200) : '';
			console.error('Meta sign-in failed', reason || error);
			result = 'error';
		}
		return c.redirect(`${mode === 'wa' ? '/anni' : '/john'}?meta=${result}${reason ? `&reason=${encodeURIComponent(reason)}` : ''}`);
	});
	// Instagram fetches the picture from this public address; keys are unguessable.
	app.get('/api/meta/media/:key', setAuthLevel(AuthConfig.public), async (c) => {
		const media = await readMedia(c.env, c.req.param('key'));
		if (!media) return c.notFound();
		return new Response(media.body, { headers: { 'content-type': media.type, 'cache-control': 'public, max-age=86400' } });
	});
	// Files owners send on WhatsApp, at unguessable addresses so their websites can show them.
	app.get('/api/owner-files/:key', setAuthLevel(AuthConfig.public), async (c) => {
		const file = await readOwnerFile(c.env, c.req.param('key'));
		if (!file) return c.notFound();
		// Only pictures, video, audio and PDFs open in the browser; anything else downloads, so no file can run as a page here.
		const inline = /^(image\/(jpeg|png|webp)|video\/|audio\/|application\/pdf$)/.test(file.type);
		return new Response(file.body, {
			headers: {
				'content-type': inline ? file.type : 'application/octet-stream',
				'content-disposition': inline ? 'inline' : 'attachment',
				'content-security-policy': "sandbox; default-src 'none'",
				'x-content-type-options': 'nosniff',
				'cache-control': 'public, max-age=31536000, immutable',
			},
		});
	});
	app.get('/api/troop/morning-off', setAuthLevel(AuthConfig.public), async (c) => {
		const done = await stopMorningNotes(c.env, c.req.query('u') ?? '', c.req.query('t') ?? '');
		return c.html(done ? '<p style="font-family:sans-serif;padding:2rem">Done. You will not get John\'s morning notes any more.</p>' : '<p style="font-family:sans-serif;padding:2rem">This link is not valid.</p>', done ? 200 : 400);
	});
	app.post('/api/scan', setAuthLevel(AuthConfig.public), async (c) => {
		const ip = c.req.header('cf-connecting-ip') ?? 'unknown';
		if (!(await takeUsage(c.env, `scan:${ip}`, 5))) return errorResponse('You have scanned 5 websites today. Come back tomorrow, or sign up to keep going.', 429);
		const body = await c.req.json<{ link?: string }>().catch(() => ({ link: '' }));
		try {
			return c.json({ success: true, data: await scanSite(c.env, body.link ?? '') });
		} catch (error) {
			return errorResponse(error instanceof Error ? error.message : 'Scan failed', 400);
		}
	});
	app.post('/api/growth/:appId/leo', setAuthLevel(AuthConfig.authenticated), adaptController(GrowthController, GrowthController.leo));
	app.post('/api/growth/:appId/rita/reply', setAuthLevel(AuthConfig.authenticated), adaptController(GrowthController, GrowthController.ritaReply));
	app.post('/api/growth/:appId/rita/watch', setAuthLevel(AuthConfig.authenticated), adaptController(GrowthController, GrowthController.ritaWatch));
	app.post('/api/growth/:appId/rita/reviews', setAuthLevel(AuthConfig.authenticated), adaptController(GrowthController, GrowthController.ritaReviews));
	app.post('/api/scan/save', setAuthLevel(AuthConfig.authenticated), adaptController(PlanController, PlanController.saveScan));
	app.get('/api/onboarding', setAuthLevel(AuthConfig.authenticated), adaptController(OnboardingController, OnboardingController.status));
	app.post('/api/onboarding', setAuthLevel(AuthConfig.authenticated), adaptController(OnboardingController, OnboardingController.save));
	app.post('/api/onboarding/recommend', setAuthLevel(AuthConfig.authenticated), adaptController(OnboardingController, OnboardingController.recommend));
	app.post('/api/onboarding/trial', setAuthLevel(AuthConfig.authenticated), adaptController(OnboardingController, OnboardingController.trial));
	app.get('/api/anni/status', setAuthLevel(AuthConfig.authenticated), adaptController(AnniController, AnniController.status));
	app.post('/api/anni/connect', setAuthLevel(AuthConfig.authenticated), adaptController(AnniController, AnniController.connect));
	app.post('/api/anni/auto-connect', setAuthLevel(AuthConfig.authenticated), adaptController(AnniController, AnniController.autoConnect));
	app.delete('/api/anni/connection', setAuthLevel(AuthConfig.authenticated), adaptController(AnniController, AnniController.remove));
	app.post('/api/anni/auto-reply', setAuthLevel(AuthConfig.authenticated), adaptController(AnniController, AnniController.autoReply));
	app.get('/api/anni/chats/:id', setAuthLevel(AuthConfig.authenticated), adaptController(AnniController, AnniController.messages));
	app.post('/api/anni/chats/:id/reply', setAuthLevel(AuthConfig.authenticated), adaptController(AnniController, AnniController.reply));
	app.post('/api/plan/:appId/caption', setAuthLevel(AuthConfig.authenticated), adaptController(PlanController, PlanController.caption));
	app.post('/api/plan/:appId/edit-options', setAuthLevel(AuthConfig.authenticated), adaptController(PlanController, PlanController.editOptions));
	app.post('/api/plan/:appId/edit-request', setAuthLevel(AuthConfig.authenticated), adaptController(PlanController, PlanController.editRequest));
	app.get('/api/plan/:appId', setAuthLevel(AuthConfig.authenticated), adaptController(PlanController, PlanController.get));
	app.post('/api/plan/:appId/brand', setAuthLevel(AuthConfig.authenticated), adaptController(PlanController, PlanController.learn));
	app.put('/api/plan/:appId/brand', setAuthLevel(AuthConfig.authenticated), adaptController(PlanController, PlanController.saveBrand));
	app.post('/api/plan/:appId/generate', setAuthLevel(AuthConfig.authenticated), adaptController(PlanController, PlanController.generate));
	app.patch('/api/plan/item/:id', setAuthLevel(AuthConfig.authenticated), adaptController(PlanController, PlanController.edit));
	app.post('/api/plan/:appId/item/:id/remake', setAuthLevel(AuthConfig.authenticated), adaptController(PlanController, PlanController.remake));
	app.get('/api/videos/:appId', setAuthLevel(AuthConfig.authenticated), adaptController(VideosController, VideosController.list));
	app.post('/api/videos/:appId', setAuthLevel(AuthConfig.authenticated), adaptController(VideosController, VideosController.upload));
	app.post('/api/videos/item/:id', setAuthLevel(AuthConfig.authenticated), adaptController(VideosController, VideosController.approve));
	app.delete('/api/videos/item/:id', setAuthLevel(AuthConfig.authenticated), adaptController(VideosController, VideosController.remove));
	app.post('/api/video-captions', setAuthLevel(AuthConfig.authenticated), adaptController(VideosController, VideosController.captions));
	// Library videos at unguessable addresses, so the owner's phone can play them and Meta can fetch them.
	app.get('/api/video-files/:id/:token', setAuthLevel(AuthConfig.public), (c) => serveVideo(c.env, c.req.param('id'), c.req.param('token'), c.req.raw));
	app.post('/api/plan/item/:id/approve', setAuthLevel(AuthConfig.authenticated), adaptController(PlanController, PlanController.approve));
	// Landing page intros: only the fixed lines in shared/team-intros, so the route cannot be used to speak anything else.
	// Each clip is made once per data centre and then served from the edge cache.
	app.get('/api/voice/intro/:id', setAuthLevel(AuthConfig.public), async (c) => {
		const id = c.req.param('id');
		if (!isIntroSpeaker(id)) return c.json({ success: false, error: { message: 'No such teammate' } }, 404);
		const key = new Request(`https://intro-audio.alwaysbro/${INTRO_VERSION}/${ttsConfigured(c.env) ? 'hi' : 'en'}/${id}`);
		const cache = caches.default;
		const hit = await cache.match(key);
		if (hit) return hit;
		try {
			const clip = await introClip(c.env, id);
			const res = new Response(clip.audio, {
				headers: { 'content-type': clip.contentType, 'x-intro-lang': clip.lang, 'access-control-expose-headers': 'x-intro-lang', 'cache-control': 'public, max-age=86400' },
			});
			c.executionCtx.waitUntil(cache.put(key, res.clone()));
			return res;
		} catch {
			return c.json({ success: false, error: { message: 'The studio voice is busy' } }, 502);
		}
	});
	app.get('/api/voice/status', setAuthLevel(AuthConfig.authenticated), (c) => c.json({ success: true, data: { studio: ttsConfigured(c.env) } }));
	app.post('/api/voice/speak', setAuthLevel(AuthConfig.authenticated), async (c) => {
		if (!ttsConfigured(c.env)) return c.json({ success: false, error: { message: 'Studio voice is not set up' } }, 501);
		const body = (await c.req.json().catch(() => ({}))) as { text?: string; lang?: string; speaker?: string };
		const text = String(body.text ?? '').trim();
		const lang = LANGUAGES.find((l) => l === body.lang) ?? 'en-IN';
		if (!text || !isSpeaker(String(body.speaker))) return c.json({ success: false, error: { message: 'Nothing to say' } }, 400);
		try {
			const audio = await speakAs(c.env, text, lang, body.speaker as Speaker);
			return new Response(audio, { headers: { 'content-type': 'audio/wav', 'cache-control': 'no-store' } });
		} catch {
			return c.json({ success: false, error: { message: 'The studio voice is busy' } }, 502);
		}
	});
	app.post('/api/design/:appId/kit', setAuthLevel(AuthConfig.authenticated), adaptController(DesignController, DesignController.kit));
	app.post('/api/design/:appId/logos', setAuthLevel(AuthConfig.authenticated), adaptController(DesignController, DesignController.logos));
	app.post('/api/design/:appId/write', setAuthLevel(AuthConfig.authenticated), adaptController(DesignController, DesignController.write));
	app.post('/api/design/:appId/refine', setAuthLevel(AuthConfig.authenticated), adaptController(DesignController, DesignController.refine));
	app.post('/api/design/:appId/background', setAuthLevel(AuthConfig.authenticated), adaptController(DesignController, DesignController.background));
	app.get('/api/accounts/:appId', setAuthLevel(AuthConfig.authenticated), adaptController(AccountsController, AccountsController.get));
	app.post('/api/accounts/:appId/contact', setAuthLevel(AuthConfig.authenticated), adaptController(AccountsController, AccountsController.saveContact));
	app.post('/api/accounts/:appId/draft', setAuthLevel(AuthConfig.authenticated), adaptController(AccountsController, AccountsController.draft));
	app.post('/api/accounts/:appId/bills', setAuthLevel(AuthConfig.authenticated), adaptController(AccountsController, AccountsController.create));
	app.post('/api/bills/:id/status', setAuthLevel(AuthConfig.authenticated), adaptController(AccountsController, AccountsController.setStatus));
	app.post('/api/bills/:id/payments', setAuthLevel(AuthConfig.authenticated), adaptController(AccountsController, AccountsController.addPayment));
	app.get('/api/accounts/:appId/books', setAuthLevel(AuthConfig.authenticated), adaptController(AccountsController, AccountsController.books));
	app.post('/api/accounts/:appId/expenses', setAuthLevel(AuthConfig.authenticated), adaptController(AccountsController, AccountsController.addExpense));
	app.post('/api/accounts/:appId/receipt', setAuthLevel(AuthConfig.authenticated), adaptController(AccountsController, AccountsController.readReceipt));
	app.delete('/api/expenses/:id', setAuthLevel(AuthConfig.authenticated), adaptController(AccountsController, AccountsController.removeExpense));
	app.get('/api/public/bills/:token', setAuthLevel(AuthConfig.public), adaptController(AccountsController, AccountsController.publicBill));
	app.get('/api/uploads/config', setAuthLevel(AuthConfig.public), adaptController(UploadsController, UploadsController.config));
	app.post('/api/uploads/read', setAuthLevel(AuthConfig.authenticated), adaptController(UploadsController, UploadsController.read));
	app.post('/api/uploads/asset', setAuthLevel(AuthConfig.authenticated), adaptController(UploadsController, UploadsController.asset));
	app.get('/api/me/whatsapp', setAuthLevel(AuthConfig.authenticated), adaptController(OwnerWhatsAppController, OwnerWhatsAppController.get));
	app.post('/api/me/whatsapp', setAuthLevel(AuthConfig.authenticated), adaptController(OwnerWhatsAppController, OwnerWhatsAppController.save));
	app.delete('/api/me/whatsapp', setAuthLevel(AuthConfig.authenticated), adaptController(OwnerWhatsAppController, OwnerWhatsAppController.remove));
	app.post('/api/voice/transcribe', setAuthLevel(AuthConfig.public), adaptController(VoiceController, VoiceController.transcribe));
	app.post('/api/voice/turn', setAuthLevel(AuthConfig.authenticated), adaptController(VoiceController, VoiceController.turn));
	app.post('/api/team/bonus', setAuthLevel(AuthConfig.authenticated), adaptController(TeamController, TeamController.bonus));
}
