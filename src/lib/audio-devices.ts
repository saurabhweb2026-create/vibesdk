import { useCallback, useEffect, useState } from 'react';

/** Which microphone and speaker AlwaysBro uses. Empty means the system default. */
const MIC_KEY = 'alwaysbro-mic';
const SPEAKER_KEY = 'alwaysbro-speaker';
const CHANGE = 'alwaysbro:audio-devices';

const HEADSET = /headset|headphone|earphone|earbud|buds|airpods|bluetooth|hands-?free|bose|jabra|sony wh|boat|jbl|realme|oneplus/i;

const read = (key: string): string => {
	try {
		return localStorage.getItem(key) ?? '';
	} catch {
		return '';
	}
};

const write = (key: string, value: string): void => {
	try {
		if (value) localStorage.setItem(key, value);
		else localStorage.removeItem(key);
	} catch {
		// the choice then lasts until the page closes
	}
	window.dispatchEvent(new Event(CHANGE));
};

export const preferredMic = (): string => read(MIC_KEY);
export const preferredSpeaker = (): string => read(SPEAKER_KEY);
export const setPreferredMic = (id: string): void => write(MIC_KEY, id);
export const setPreferredSpeaker = (id: string): void => write(SPEAKER_KEY, id);

export const isHeadset = (device: MediaDeviceInfo): boolean => HEADSET.test(device.label);

/** True when this browser can send sound to a chosen speaker or headset. */
export const canChooseSpeaker = (): boolean => typeof HTMLMediaElement !== 'undefined' && 'setSinkId' in HTMLMediaElement.prototype;

/** Opens the chosen microphone, or the system default if it was unplugged. Clean-up settings suit speech. */
export async function openMic(): Promise<MediaStream> {
	const base = { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 };
	const chosen = preferredMic();
	if (chosen) {
		try {
			return await navigator.mediaDevices.getUserMedia({ audio: { ...base, deviceId: { exact: chosen } } });
		} catch {
			setPreferredMic('');
		}
	}
	return navigator.mediaDevices.getUserMedia({ audio: base });
}

/** Plays through the chosen speaker or headset where the browser allows it. */
export async function routeToSpeaker(el: HTMLMediaElement): Promise<void> {
	const chosen = preferredSpeaker();
	if (!canChooseSpeaker()) return;
	const sink = el as HTMLMediaElement & { setSinkId(id: string): Promise<void> };
	try {
		await sink.setSinkId(chosen);
	} catch {
		setPreferredSpeaker('');
	}
}

async function listDevices(): Promise<MediaDeviceInfo[]> {
	if (!navigator.mediaDevices?.enumerateDevices) return [];
	return navigator.mediaDevices.enumerateDevices();
}

export interface AudioDevices {
	mics: MediaDeviceInfo[];
	speakers: MediaDeviceInfo[];
	mic: string;
	speaker: string;
	/** Device names are hidden until the microphone has been allowed once. */
	named: boolean;
	refresh: () => Promise<void>;
}

/** The microphones and speakers on this device, kept up to date as headsets come and go. */
export function useAudioDevices(): AudioDevices {
	const [all, setAll] = useState<MediaDeviceInfo[]>([]);
	const [mic, setMic] = useState(preferredMic);
	const [speaker, setSpeaker] = useState(preferredSpeaker);

	const refresh = useCallback(async () => {
		setAll(await listDevices());
		setMic(preferredMic());
		setSpeaker(preferredSpeaker());
	}, []);

	useEffect(() => {
		void refresh();
		const md = navigator.mediaDevices;
		md?.addEventListener?.('devicechange', refresh);
		window.addEventListener(CHANGE, refresh);
		return () => {
			md?.removeEventListener?.('devicechange', refresh);
			window.removeEventListener(CHANGE, refresh);
		};
	}, [refresh]);

	const mics = all.filter((d) => d.kind === 'audioinput' && d.deviceId !== 'default' && d.deviceId !== 'communications');
	const speakers = all.filter((d) => d.kind === 'audiooutput' && d.deviceId !== 'default' && d.deviceId !== 'communications');
	return { mics, speakers, mic, speaker, named: all.some((d) => d.label), refresh };
}

/**
 * Watches for a headset being connected and switches AlwaysBro to it.
 * Calls back with the headset's name so the app can say so.
 */
export function watchHeadsets(onConnected: (name: string) => void): () => void {
	const md = navigator.mediaDevices;
	if (!md?.addEventListener) return () => undefined;
	let known = new Set<string>();
	void listDevices().then((list) => {
		known = new Set(list.map((d) => `${d.kind}:${d.deviceId}`));
	});
	const check = async () => {
		const list = await listDevices();
		const fresh = list.filter((d) => !known.has(`${d.kind}:${d.deviceId}`) && d.deviceId !== 'default' && d.deviceId !== 'communications');
		known = new Set(list.map((d) => `${d.kind}:${d.deviceId}`));
		const mic = fresh.find((d) => d.kind === 'audioinput' && isHeadset(d));
		const out = fresh.find((d) => d.kind === 'audiooutput' && isHeadset(d));
		if (mic) setPreferredMic(mic.deviceId);
		if (out && canChooseSpeaker()) setPreferredSpeaker(out.deviceId);
		if (mic || out) onConnected((mic ?? out)?.label.replace(/\s*\(.*\)\s*$/, '') || 'Headset');
		// An unplugged choice goes back to the system default.
		const ids = new Set(list.map((d) => d.deviceId));
		if (preferredMic() && !ids.has(preferredMic())) setPreferredMic('');
		if (preferredSpeaker() && !ids.has(preferredSpeaker())) setPreferredSpeaker('');
	};
	md.addEventListener('devicechange', check);
	return () => md.removeEventListener('devicechange', check);
}
