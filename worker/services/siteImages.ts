// Photographs for customer websites: drawn with an image model, stored once in R2 by prompt, and served from the platform domain.

const IMAGE_MODEL = '@cf/black-forest-labs/flux-1-schnell';
const KEY_PREFIX = 'site-images/';

interface ImageRunner {
	run(model: string, input: { prompt: string; steps: number }): Promise<{ image?: string }>;
}

export type ImageOrientation = 'landscape' | 'portrait' | 'square';

const FRAMING: Record<ImageOrientation, string> = {
	landscape: 'wide horizontal composition with the subject placed slightly off centre and room around it',
	portrait: 'vertical composition with the subject centred and filling the frame',
	square: 'square composition with one clear subject near the centre',
};

const ANGLES = ['natural three-quarter angle', 'close-up detail shot', 'overhead flat-lay view', 'wider scene showing the setting', 'low angle with shallow depth of field', 'side-lit detail with soft shadows'];

/** Wraps the subject in photography direction so the result reads as an honest photograph, not an AI render. */
export function buildSitePhotoPrompt(subject: string, orientation: ImageOrientation, variant: number): string {
	return `Authentic photograph of ${subject.trim().slice(0, 240)}. ${ANGLES[variant % ANGLES.length]}, ${FRAMING[orientation]}. Soft natural window light, real textures and imperfections, true-to-life colours, candid editorial style, shot on a 35mm lens. No text, no letters, no logos, no watermarks, not glossy, not plastic, not over-smoothed, no distorted hands or faces.`;
}

async function sha256Hex(text: string): Promise<string> {
	const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
	return [...new Uint8Array(digest)].slice(0, 16).map((b) => b.toString(16).padStart(2, '0')).join('');
}

export const siteImageUrl = (env: Env, file: string): string => `https://${env.CUSTOM_DOMAIN}/api/site-images/${file}`;

export const isSiteImageFile = (file: string): boolean => /^[a-f0-9]{32}\.jpg$/.test(file);

export async function readSiteImage(env: Env, file: string): Promise<R2ObjectBody | null> {
	return isSiteImageFile(file) ? env.TEMPLATES_BUCKET.get(`${KEY_PREFIX}${file}`) : null;
}

/** Returns the stored file name for the prompt, drawing and saving the picture first when it is new. `fresh` is true when a picture was drawn. */
export async function ensureSiteImage(env: Env, prompt: string): Promise<{ file: string; fresh: boolean }> {
	const file = `${await sha256Hex(prompt)}.jpg`;
	const key = `${KEY_PREFIX}${file}`;
	if (await env.TEMPLATES_BUCKET.head(key)) return { file, fresh: false };
	const runner = env.AI as unknown as ImageRunner;
	const out = await runner.run(IMAGE_MODEL, { prompt, steps: 8 });
	if (!out?.image) throw new Error('The image model returned no picture');
	const bytes = Uint8Array.from(atob(out.image), (c) => c.charCodeAt(0));
	await env.TEMPLATES_BUCKET.put(key, bytes, { httpMetadata: { contentType: 'image/jpeg' } });
	return { file, fresh: true };
}
