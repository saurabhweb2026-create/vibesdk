import { apiClient } from '@/lib/api-client';
import { composeCreative, dominantAccent, loadImage, type CreativeOptions } from '@/lib/creative-image';
import { renderShortVideo, type ReelCamera, type ReelLayout, type ReelMood, type VideoShot } from '@/lib/short-video';

const SCENE_PICTURES = 5;

export const blobToDataUrl = (blob: Blob): Promise<string> =>
	new Promise((resolve, reject) => {
		const reader = new FileReader();
		reader.onload = () => resolve(String(reader.result));
		reader.onerror = () => reject(new Error('Could not read the video'));
		reader.readAsDataURL(blob);
	});

/** Draws a picture for the brief and puts the headline and brand on it. Returns a PNG data URL. */
export async function drawPicture(appId: string, prompt: string, overlay: string, brand: string, accent: string, opts: CreativeOptions = {}): Promise<string> {
	const drawn = await apiClient.generateLouieImage({ appId, prompt, pick: opts.variant });
	if (!drawn.data?.image) throw new Error('John could not draw the picture');
	return composeCreative(drawn.data.image, overlay, brand, accent, { ...opts, logo: drawn.data.logo ?? opts.logo });
}

export interface ReelShot {
	seconds: number;
	text: string;
	imagePrompt?: string;
	camera?: ReelCamera;
}

export interface ReelLook {
	mood?: ReelMood;
	layout?: ReelLayout;
	seed?: number;
}

/** Draws a few scene pictures and cuts them into a short video with music. */
export async function cutReel(appId: string, reelShots: ReelShot[], cta: string, brand: string, accent: string, brandColor?: string, look: ReelLook = {}): Promise<{ blob: Blob; isMp4: boolean }> {
	const shots: VideoShot[] = reelShots.map((sh) => ({ seconds: sh.seconds, text: sh.text, camera: sh.camera }));
	const wanted = reelShots.map((sh, i) => ({ i, prompt: sh.imagePrompt ?? '' })).filter((x) => x.prompt.length > 4).slice(0, SCENE_PICTURES);
	// One scene that fails to draw must not lose the whole video; its shot reuses a neighbouring picture.
	const drawScene = async (w: { i: number; prompt: string }) => {
		try {
			const out = await apiClient.generateLouieImage({ appId, prompt: w.prompt, pick: w.i });
			return out.data?.image ? { i: w.i, image: await loadImage(out.data.image) } : null;
		} catch {
			return null;
		}
	};
	// The first scene goes alone: it may be the one that reads the website, and the rest then reuse that work.
	const [firstWanted, ...restWanted] = wanted;
	const first = firstWanted ? await drawScene(firstWanted) : null;
	const scenes = [first, ...(await Promise.all(restWanted.map(drawScene)))];
	if (wanted.length > 0 && !scenes.some(Boolean)) throw new Error('John could not draw the scenes for this reel. Please try again.');
	for (const s of scenes) if (s) shots[s.i].image = s.image;
	shots.forEach((sh, i) => {
		if (!sh.image) sh.image = shots.slice(0, i).reverse().find((x) => x.image)?.image ?? shots.find((x) => x.image)?.image ?? null;
	});
	const lead = shots.find((sh) => sh.image)?.image;
	const color = brandColor || (lead ? dominantAccent(lead, accent) : accent);
	const { blob } = await renderShortVideo({ shots, cta, brand, accent: color, music: true, preferMp4: true, ...look });
	return { blob, isMp4: blob.type.includes('mp4') };
}
