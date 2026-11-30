import { paint, type Overlay } from './media-edit';

export const MAX_EDIT_SECONDS = 60;
const BITS_PER_SECOND = 2_500_000;
const MP4_TYPES = ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4;codecs=avc1', 'video/mp4'];

function mp4Type(): string {
	return typeof MediaRecorder === 'undefined' ? '' : (MP4_TYPES.find((t) => MediaRecorder.isTypeSupported(t)) ?? '');
}

/** Facebook and Instagram need MP4, so editing the picture of a video only works where the browser can record it. */
export function canEditVideo(): boolean {
	return mp4Type() !== '';
}

export interface VideoEdit {
	overlay: Overlay;
	start: number;
	end: number;
	mute: boolean;
}

/** Plays the video through a canvas with the chosen edits and records the result as an MP4. */
export async function editVideo(url: string, edit: VideoEdit, onProgress: (done: number) => void): Promise<Blob> {
	const mimeType = mp4Type();
	if (!mimeType) throw new Error('This browser cannot save edited videos as MP4. Try Chrome or Safari.');
	const length = Math.min(edit.end - edit.start, MAX_EDIT_SECONDS);
	if (!(length > 0.5)) throw new Error('Keep at least a second of the video.');

	const video = document.createElement('video');
	video.src = url;
	video.playsInline = true;
	video.preload = 'auto';
	await new Promise<void>((resolve, reject) => {
		video.onloadeddata = () => resolve();
		video.onerror = () => reject(new Error('That video could not be opened'));
	});
	video.currentTime = edit.start;
	await new Promise<void>((resolve) => {
		video.onseeked = () => resolve();
	});

	const canvas = document.createElement('canvas');
	paint(canvas, video, edit.overlay);
	const stream = canvas.captureStream(30);
	let audio: AudioContext | null = null;
	if (!edit.mute) {
		audio = new AudioContext();
		const sink = audio.createMediaStreamDestination();
		audio.createMediaElementSource(video).connect(sink);
		sink.stream.getAudioTracks().forEach((track) => stream.addTrack(track));
	}

	const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: BITS_PER_SECOND });
	const chunks: Blob[] = [];
	recorder.ondataavailable = (e) => {
		if (e.data.size > 0) chunks.push(e.data);
	};
	const stopped = new Promise<void>((resolve) => {
		recorder.onstop = () => resolve();
	});

	recorder.start();
	await video.play();
	await new Promise<void>((resolve) => {
		let finished = false;
		const finish = () => {
			if (finished) return;
			finished = true;
			window.clearInterval(timer);
			resolve();
		};
		const tick = () => {
			if (finished) return;
			const done = video.currentTime - edit.start;
			paint(canvas, video, edit.overlay);
			onProgress(Math.min(1, done / length));
			if (done >= length || video.ended) finish();
			else requestAnimationFrame(tick);
		};
		// A hidden tab pauses animation frames; the timer keeps the recording moving to its end.
		const timer = window.setInterval(tick, 100);
		tick();
	});
	video.pause();
	recorder.stop();
	await stopped;
	await audio?.close();
	return new Blob(chunks, { type: 'video/mp4' });
}
