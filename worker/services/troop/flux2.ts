/**
 * FLUX.2 image models on Workers AI, used for photo edits (John) and logo ideas (Zoya).
 * They take a multipart form: a prompt, the output size and up to four reference pictures.
 */

/** The multipart form of the image models, which the generated binding types do not describe. */
interface Flux2Runner {
	run(model: string, input: { multipart: { body: ReadableStream<Uint8Array> | null; contentType: string } }): Promise<{ image?: string } | null>;
}

/** The first model is the fast one; the second is the fallback. */
const MODELS = ['@cf/black-forest-labs/flux-2-klein-9b', '@cf/black-forest-labs/flux-2-dev'] as const;

export interface Flux2Request {
	prompt: string;
	width: number;
	height: number;
	/** Reference pictures to edit or build on. */
	images?: Array<{ bytes: Uint8Array; mime: string }>;
}

/** Output sides must be multiples of 16; the longest side is kept at or under 1024 pixels. */
export function flux2Size(width: number, height: number): { width: number; height: number } {
	const w = width > 0 ? width : 1024;
	const h = height > 0 ? height : 1024;
	const scale = Math.min(1, 1024 / Math.max(w, h));
	const snap = (n: number) => Math.max(256, Math.round((n * scale) / 16) * 16);
	return { width: snap(w), height: snap(h) };
}

/** Makes one picture and returns it as a data URL. */
export async function runFlux2(env: Env, request: Flux2Request): Promise<string> {
	const runner = env.AI as unknown as Flux2Runner;
	const { width, height } = flux2Size(request.width, request.height);
	let lastError: unknown = null;
	for (const model of MODELS) {
		try {
			const form = new FormData();
			form.append('prompt', request.prompt);
			(request.images ?? []).slice(0, 4).forEach((img, i) => form.append(`input_image_${i}`, new Blob([img.bytes], { type: img.mime }), `image-${i}`));
			form.append('width', String(width));
			form.append('height', String(height));
			const body = new Response(form);
			const result = await runner.run(model, { multipart: { body: body.body, contentType: body.headers.get('content-type') ?? 'multipart/form-data' } });
			if (result?.image) {
				const type = result.image.startsWith('/9j/') ? 'image/jpeg' : result.image.startsWith('UklGR') ? 'image/webp' : 'image/png';
				return `data:${type};base64,${result.image}`;
			}
			lastError = new Error('The image model returned no picture');
		} catch (error) {
			lastError = error;
		}
	}
	throw lastError instanceof Error ? lastError : new Error('The image model did not answer');
}
