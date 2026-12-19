import { useEffect, useRef, useState } from 'react';
import { HeadphonesIcon } from '@phosphor-icons/react';
import { canChooseSpeaker, isHeadset, openMic, setPreferredMic, setPreferredSpeaker, useAudioDevices } from '@/lib/audio-devices';

const short = (label: string) => label.replace(/\s*\([0-9a-f]{4}:[0-9a-f]{4}\)\s*$/i, '') || 'Unnamed device';

/** A live loudness bar for the chosen microphone, so a person can check their headset before talking. */
function MicTest() {
	const [level, setLevel] = useState(0);
	const [on, setOn] = useState(false);
	const stop = useRef<() => void>(() => undefined);

	useEffect(() => () => stop.current(), []);

	const toggle = async () => {
		if (on) {
			stop.current();
			setOn(false);
			return;
		}
		try {
			const stream = await openMic();
			const ctx = new AudioContext();
			const analyser = ctx.createAnalyser();
			analyser.fftSize = 512;
			ctx.createMediaStreamSource(stream).connect(analyser);
			const data = new Uint8Array(analyser.fftSize);
			let frame = 0;
			const tick = () => {
				analyser.getByteTimeDomainData(data);
				let sum = 0;
				for (const v of data) sum += ((v - 128) / 128) ** 2;
				setLevel(Math.min(1, Math.sqrt(sum / data.length) * 10));
				frame = requestAnimationFrame(tick);
			};
			tick();
			stop.current = () => {
				cancelAnimationFrame(frame);
				stream.getTracks().forEach((t) => t.stop());
				void ctx.close();
				setLevel(0);
			};
			setOn(true);
		} catch {
			setOn(false);
		}
	};

	return (
		<div className="flex items-center gap-3">
			<button type="button" onClick={() => void toggle()} className="rounded-full border border-white/20 px-3 py-1 text-xs hover:bg-white/10">
				{on ? 'Stop test' : 'Test microphone'}
			</button>
			<div className="h-2 flex-1 overflow-hidden rounded-full bg-white/10">
				<div className="h-full rounded-full bg-[#8bf0c4] transition-[width] duration-75" style={{ width: `${level * 100}%` }} />
			</div>
		</div>
	);
}

/** Choose the microphone and speaker AlwaysBro uses, for example a Bluetooth or wired headset. */
export function AudioDevicePanel() {
	const { mics, speakers, mic, speaker, named, refresh } = useAudioDevices();

	const allow = async () => {
		try {
			const stream = await openMic();
			stream.getTracks().forEach((t) => t.stop());
		} finally {
			await refresh();
		}
	};

	const select = 'w-full rounded-lg border border-white/15 bg-[#0d0f16] px-3 py-2 text-sm text-white';
	return (
		<div className="space-y-3 text-sm text-white">
			<p className="text-xs leading-relaxed text-white/60">
				Plug in or pair a headset and AlwaysBro switches to it by itself. You can also pick one here.
			</p>
			{!named && (
				<button type="button" onClick={() => void allow()} className="w-full rounded-lg bg-[#8bf0c4] px-3 py-2 text-sm font-medium text-black">
					Allow the microphone to see your devices
				</button>
			)}
			<label className="block space-y-1">
				<span className="text-xs text-white/60">Microphone</span>
				<select className={select} value={mic} onChange={(e) => setPreferredMic(e.target.value)}>
					<option value="">System default</option>
					{mics.map((d) => (
						<option key={d.deviceId} value={d.deviceId}>
							{short(d.label)}
							{isHeadset(d) ? ' (headset)' : ''}
						</option>
					))}
				</select>
			</label>
			{canChooseSpeaker() ? (
				<label className="block space-y-1">
					<span className="text-xs text-white/60">Speaker</span>
					<select className={select} value={speaker} onChange={(e) => setPreferredSpeaker(e.target.value)}>
						<option value="">System default</option>
						{speakers.map((d) => (
							<option key={d.deviceId} value={d.deviceId}>
								{short(d.label)}
								{isHeadset(d) ? ' (headset)' : ''}
							</option>
						))}
					</select>
				</label>
			) : (
				<p className="text-xs text-white/50">On this phone or browser, sound plays through whatever your device is using, including a connected headset.</p>
			)}
			<MicTest />
		</div>
	);
}

/** A headset button that opens the device panel in a small pop-over. */
export function AudioDeviceButton({ className = '' }: { className?: string }) {
	const [open, setOpen] = useState(false);
	const box = useRef<HTMLDivElement>(null);

	useEffect(() => {
		if (!open) return;
		const close = (e: PointerEvent) => {
			if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
		};
		document.addEventListener('pointerdown', close);
		return () => document.removeEventListener('pointerdown', close);
	}, [open]);

	return (
		<div ref={box} className={`relative ${className}`}>
			<button
				type="button"
				onClick={() => setOpen((v) => !v)}
				aria-label="Microphone and headset"
				title="Microphone and headset"
				className="font-label flex items-center gap-1.5 rounded-full border border-white/20 px-3 py-2 text-[11px] text-white hover:bg-white/10"
			>
				<HeadphonesIcon className="size-4" />
				<span className="max-sm:hidden">Headset</span>
			</button>
			{open && (
				<div className="absolute right-0 top-full z-[96] mt-2 w-72 rounded-2xl border border-white/15 bg-[#07080b] p-4 shadow-2xl">
					<AudioDevicePanel />
				</div>
			)}
		</div>
	);
}
