import { parseJsonObject, troopComplete } from './troopLlm';
import type { Brand } from './plan';
import type { SiteInfo } from './troopStore';

export type MediaKind = 'image' | 'video';
export type EditMethodId = 'reshape' | 'look' | 'text' | 'trim' | 'mute' | 'caption';

export interface EditMethod {
	id: EditMethodId;
	label: string;
	what: string;
	kinds: MediaKind[];
}

/** The ways John can edit what an owner uploads. Every method here is one the studio can really carry out. */
export const EDIT_METHODS: readonly EditMethod[] = [
	{ id: 'reshape', label: 'Fit the shape', what: 'Crop to Square for the feed, Portrait for more screen space, or Story and Reel.', kinds: ['image', 'video'] },
	{ id: 'look', label: 'Change the look', what: 'Brighten it, warm it up, make it vivid, cool or black and white.', kinds: ['image', 'video'] },
	{ id: 'text', label: 'Headline and button', what: 'Put a short headline and a button in your brand colour on it.', kinds: ['image', 'video'] },
	{ id: 'trim', label: 'Trim the video', what: 'Cut the start and the end so it gets to the point quickly.', kinds: ['video'] },
	{ id: 'mute', label: 'Remove the sound', what: 'Drop the original audio, useful when it is noisy.', kinds: ['video'] },
	{ id: 'caption', label: 'Write the caption', what: 'John writes the caption and hashtags to go with it.', kinds: ['image', 'video'] },
];

export interface EditOption extends EditMethod {
	why: string;
	recommended: boolean;
}

export interface EditPlan {
	greeting: string;
	options: EditOption[];
}

export interface UploadFacts {
	kind: MediaKind;
	note: string;
	width: number;
	height: number;
	seconds: number;
}

const DEFAULT_WHY: Record<EditMethodId, string> = {
	reshape: 'Fits the feed so nothing important is cut off.',
	look: 'A consistent look makes your posts easy to recognise.',
	text: 'A clear headline and button tell people what to do next.',
	trim: 'Short posts keep people watching until the end.',
	mute: 'Takes out background noise.',
	caption: 'Posts with a good caption get more replies.',
};

const DEFAULT_PICKS: Record<MediaKind, EditMethodId[]> = {
	image: ['reshape', 'text', 'caption'],
	video: ['reshape', 'trim', 'caption'],
};

function fallback(facts: UploadFacts): EditPlan {
	const picks = DEFAULT_PICKS[facts.kind];
	return {
		greeting: `Nice, I can edit this ${facts.kind === 'image' ? 'photo' : 'video'} in a few ways. Tick the ones you want and I will do them.`,
		options: EDIT_METHODS.filter((m) => m.kinds.includes(facts.kind)).map((m) => ({ ...m, why: DEFAULT_WHY[m.id], recommended: picks.includes(m.id) })),
	};
}

/** John looks at the upload and offers the editing methods that suit it, with a reason for each. */
export async function suggestEdits(env: Env, site: SiteInfo, brand: Brand | null, facts: UploadFacts): Promise<EditPlan> {
	const base = fallback(facts);
	const catalog = base.options.map((o) => `${o.id}: ${o.what}`).join('\n');
	try {
		const answer = await troopComplete(
			env,
			[
				{
					role: 'system',
					content: `You are John, the social media marketer for a small Indian business. The owner uploaded their own ${facts.kind}. Offer the editing methods below that suit it. Reply with JSON only: {"greeting": string (one warm sentence, at most 25 words, no emojis), "suggestions": [{"id": string from the list, "why": string (at most 14 words, specific to this upload)}]}. List only the 2 to 4 methods you recommend, best first. Never invent methods.\nMethods:\n${catalog}`,
				},
				{
					role: 'user',
					content: `Business: ${site.title}\nAbout: ${brand?.about ?? site.description ?? ''}\nUpload: ${facts.kind}, ${facts.width} by ${facts.height} pixels${facts.kind === 'video' ? `, ${facts.seconds} seconds long` : ''}\nOwner says: ${facts.note.trim().slice(0, 300) || 'nothing'}`,
				},
			],
			{ maxTokens: 400, temperature: 0.5 },
		);
		const raw = parseJsonObject(answer);
		const suggestions = Array.isArray(raw?.suggestions) ? (raw.suggestions as unknown[]) : [];
		const chosen = new Map<string, string>();
		for (const entry of suggestions) {
			if (typeof entry !== 'object' || entry === null) continue;
			const { id, why } = entry as { id?: unknown; why?: unknown };
			if (typeof id === 'string' && base.options.some((o) => o.id === id) && !chosen.has(id)) chosen.set(id, typeof why === 'string' ? why.trim().slice(0, 120) : '');
		}
		if (chosen.size === 0) return base;
		const ranked = [...base.options].sort((a, b) => Number(chosen.has(b.id)) - Number(chosen.has(a.id)) || [...chosen.keys()].indexOf(a.id) - [...chosen.keys()].indexOf(b.id));
		return {
			greeting: typeof raw?.greeting === 'string' && raw.greeting.trim() ? raw.greeting.trim().slice(0, 200) : base.greeting,
			options: ranked.map((o) => ({ ...o, why: chosen.get(o.id) || o.why, recommended: chosen.has(o.id) })),
		};
	} catch {
		return base;
	}
}

const SHAPE_IDS = ['square', 'portrait', 'story'] as const;
const LOOK_IDS = ['bright', 'warm', 'cool', 'mono', 'vivid'] as const;
type ShapeId = (typeof SHAPE_IDS)[number];
type LookId = (typeof LOOK_IDS)[number];

/** What John will do for a free-text request: quick edits the studio applies, and for photos an AI edit. */
export interface EditRequestPlan {
	reply: string;
	shape: ShapeId | null;
	look: LookId | null;
	headline: string | null;
	cta: string | null;
	trim: { start: number; end: number } | null;
	mute: boolean;
	/** An instruction for the photo editing model, in English, when quick edits cannot do it. */
	aiEdit: string | null;
}

const pick = <T extends string>(value: unknown, allowed: readonly T[]): T | null => (typeof value === 'string' && (allowed as readonly string[]).includes(value) ? (value as T) : null);
const text = (value: unknown, max: number): string | null => (typeof value === 'string' && value.trim() ? value.trim().slice(0, max) : null);

/** Turns what the owner asked ("remove the background and make it square") into edits the studio can carry out. */
export async function planEditRequest(env: Env, kind: MediaKind, instruction: string, seconds: number): Promise<EditRequestPlan> {
	const none: EditRequestPlan = { reply: '', shape: null, look: null, headline: null, cta: null, trim: null, mute: false, aiEdit: null };
	const answer = await troopComplete(
		env,
		[
			{
				role: 'system',
				content: `You are John, who edits photos and videos for small Indian businesses. The owner asks for a change to their ${kind}. Map it to these tools and reply with JSON only:
{"reply": string (one short friendly sentence saying what you will do, or what you cannot do and what you suggest instead; no emojis),
 "shape": one of ${SHAPE_IDS.join(', ')} or null (square for feed, portrait 4:5, story 9:16 for reels and stories),
 "look": one of ${LOOK_IDS.join(', ')} or null (colour filters: brighter, warmer, cooler, black and white, more colourful),
 "headline": string up to 60 characters or null (text written on it),
 "cta": string up to 30 characters or null (a button like "Order now"),
 ${kind === 'video' ? `"trim": {"start": seconds, "end": seconds} or null (the video is ${Math.round(seconds)} seconds long),
 "mute": boolean (remove the sound),` : ''}
 "aiEdit": ${kind === 'image' ? 'string or null: an English instruction for an AI photo editor, for anything the other tools cannot do, such as removing or replacing the background, removing an object or person, adding or changing things, changing colours of one item, fixing lighting, making it look like a studio product photo. Keep the subject, faces and any text unchanged unless asked.' : 'always null (videos cannot be repainted)'}}
Use only the tools needed. The owner may write in Hindi or Hinglish; understand it.${kind === 'video' ? ' For video you cannot remove objects, change backgrounds or add music; say so kindly and offer what you can do.' : ''}`,
			},
			{ role: 'user', content: instruction.slice(0, 500) },
		],
		{ maxTokens: 400, temperature: 0.2 },
	);
	const raw = parseJsonObject(answer);
	if (!raw) return { ...none, reply: 'Sorry, I did not get that. Please say it another way.' };
	const trimRaw = raw.trim as { start?: unknown; end?: unknown } | null | undefined;
	const start = Number(trimRaw?.start);
	const end = Number(trimRaw?.end);
	return {
		reply: text(raw.reply, 240) ?? 'Done. Have a look.',
		shape: pick(raw.shape, SHAPE_IDS),
		look: pick(raw.look, LOOK_IDS),
		headline: text(raw.headline, 60),
		cta: text(raw.cta, 30),
		trim: kind === 'video' && Number.isFinite(start) && Number.isFinite(end) && end > start ? { start: Math.max(0, start), end: Math.min(seconds || end, end) } : null,
		mute: kind === 'video' && raw.mute === true,
		aiEdit: kind === 'image' ? text(raw.aiEdit, 600) : null,
	};
}

/** The multipart form of the image models, which the generated binding types do not describe. */
interface PhotoEditRunner {
	run(model: string, input: { multipart: { body: ReadableStream<Uint8Array> | null; contentType: string } }): Promise<{ image?: string } | null>;
}

/** Instruction-based photo editing on Workers AI. The first model is the fast one; the second is the fallback. */
const PHOTO_EDIT_MODELS = ['@cf/black-forest-labs/flux-2-klein-9b', '@cf/black-forest-labs/flux-2-dev'] as const;
export const MAX_EDIT_IMAGE_BYTES = 1_500_000;

/** Output sides must be multiples of 16; the longest side is kept at or under 1024 pixels. */
function outputSize(width: number, height: number): { width: number; height: number } {
	const w = width > 0 ? width : 1024;
	const h = height > 0 ? height : 1024;
	const scale = Math.min(1, 1024 / Math.max(w, h));
	const snap = (n: number) => Math.max(256, Math.round((n * scale) / 16) * 16);
	return { width: snap(w), height: snap(h) };
}

/** Applies an AI edit to a photo and returns the edited photo as a data URL. */
export async function aiEditPhoto(env: Env, photo: Uint8Array, mime: string, instruction: string, size: { width: number; height: number }): Promise<string> {
	const { width, height } = outputSize(size.width, size.height);
	const runner = env.AI as unknown as PhotoEditRunner;
	let lastError: unknown = null;
	for (const model of PHOTO_EDIT_MODELS) {
		try {
			const form = new FormData();
			form.append('prompt', instruction);
			form.append('input_image_0', new Blob([photo], { type: mime }), 'photo');
			form.append('width', String(width));
			form.append('height', String(height));
			const body = new Response(form);
			const result = await runner.run(model, { multipart: { body: body.body, contentType: body.headers.get('content-type') ?? 'multipart/form-data' } });
			if (result?.image) {
				const type = result.image.startsWith('/9j/') ? 'image/jpeg' : result.image.startsWith('UklGR') ? 'image/webp' : 'image/png';
				return `data:${type};base64,${result.image}`;
			}
			lastError = new Error('The photo editor returned no picture');
		} catch (error) {
			lastError = error;
		}
	}
	console.error('Photo edit failed', lastError instanceof Error ? lastError.message : lastError);
	throw new Error('John could not change the photo this time. Please try again or say it differently.');
}
