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
