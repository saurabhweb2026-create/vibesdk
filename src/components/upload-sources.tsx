import { useEffect, useRef, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { CameraIcon, FileTextIcon, GoogleDriveLogoIcon, UploadSimpleIcon, VideoCameraIcon } from '@phosphor-icons/react';
import { checkFiles, getDriveConfig, hasTouchCamera, pickFromDrive, type UploadRules } from '@/lib/upload-sources';

export interface UploadSourcesProps {
	rules: UploadRules;
	onFiles: (files: File[]) => void;
	disabled?: boolean;
	/** Extra rules for a second kind of file, such as documents beside photos, shown as their own choice. */
	extra?: { label: string; rules: UploadRules; onFiles: (files: File[]) => void };
}

/** Hands over the files that pass the spot's rules and says plainly why any others were left out. */
function deliver(files: File[], rules: UploadRules, onFiles: (files: File[]) => void) {
	const { ok, problems } = checkFiles(files, rules);
	for (const problem of problems) toast.error(problem);
	if (ok.length > 0) onFiles(ok);
}

function useDriveReady(): boolean {
	const [ready, setReady] = useState(false);
	useEffect(() => {
		let alive = true;
		void getDriveConfig().then((config) => alive && setReady(!!config));
		return () => {
			alive = false;
		};
	}, []);
	return ready;
}

/** Hidden file inputs for this device and, on phones, the camera. */
function useInputs({ rules, onFiles, extra }: UploadSourcesProps) {
	const device = useRef<HTMLInputElement>(null);
	const photo = useRef<HTMLInputElement>(null);
	const video = useRef<HTMLInputElement>(null);
	const docs = useRef<HTMLInputElement>(null);
	const takesVideo = rules.accept.some((t) => t.startsWith('video/'));
	const takesImages = rules.accept.some((t) => t.startsWith('image/'));

	const handle = (target: HTMLInputElement, r: UploadRules, done: (files: File[]) => void) => {
		deliver(Array.from(target.files ?? []), r, done);
		target.value = '';
	};

	const inputs = (
		<>
			<input ref={device} type="file" hidden accept={rules.accept.join(',')} multiple={rules.multiple !== false} onChange={(e) => handle(e.currentTarget, rules, onFiles)} />
			{takesImages && <input ref={photo} type="file" hidden accept="image/*" capture="environment" onChange={(e) => handle(e.currentTarget, rules, onFiles)} />}
			{takesVideo && <input ref={video} type="file" hidden accept="video/*" capture="environment" onChange={(e) => handle(e.currentTarget, rules, onFiles)} />}
			{extra && <input ref={docs} type="file" hidden accept={extra.rules.accept.join(',')} multiple={extra.rules.multiple !== false} onChange={(e) => handle(e.currentTarget, extra.rules, extra.onFiles)} />}
		</>
	);
	return { inputs, device, photo, video, docs, takesVideo, takesImages };
}

async function fromDrive(rules: UploadRules, onFiles: (files: File[]) => void, extra?: UploadSourcesProps['extra']) {
	const all: UploadRules = extra ? { accept: [...rules.accept, ...extra.rules.accept], maxBytes: Math.max(rules.maxBytes, extra.rules.maxBytes), multiple: rules.multiple } : rules;
	try {
		const files = await pickFromDrive(all);
		const main = files.filter((f) => checkFiles([f], rules).ok.length > 0);
		const others = extra ? files.filter((f) => !main.includes(f)) : [];
		if (main.length) deliver(main, rules, onFiles);
		if (extra && others.length) deliver(others, extra.rules, extra.onFiles);
	} catch (error) {
		toast.error(error instanceof Error ? error.message : 'Google Drive did not work. Please try again.');
	}
}

interface Choice {
	key: string;
	label: string;
	icon: ReactNode;
	run: () => void;
}

function useChoices(props: UploadSourcesProps) {
	const driveReady = useDriveReady();
	const parts = useInputs(props);
	const camera = hasTouchCamera();
	const choices: Choice[] = [
		{ key: 'device', label: parts.takesImages && !parts.takesVideo ? 'Photo from this device' : 'From this device', icon: <UploadSimpleIcon className="size-4" weight="duotone" />, run: () => parts.device.current?.click() },
	];
	if (camera && parts.takesImages) choices.push({ key: 'photo', label: 'Take a photo', icon: <CameraIcon className="size-4" weight="duotone" />, run: () => parts.photo.current?.click() });
	if (camera && parts.takesVideo) choices.push({ key: 'video', label: 'Record a video', icon: <VideoCameraIcon className="size-4" weight="duotone" />, run: () => parts.video.current?.click() });
	if (driveReady) choices.push({ key: 'drive', label: 'From Google Drive', icon: <GoogleDriveLogoIcon className="size-4" weight="duotone" />, run: () => void fromDrive(props.rules, props.onFiles, props.extra) });
	if (props.extra) choices.push({ key: 'docs', label: props.extra.label, icon: <FileTextIcon className="size-4" weight="duotone" />, run: () => parts.docs.current?.click() });
	return { choices, inputs: parts.inputs };
}

/** A row of upload choices, for a large drop area. */
export function UploadSourceRow(props: UploadSourcesProps & { className?: string }) {
	const { choices, inputs } = useChoices(props);
	return (
		<div className={`flex flex-wrap justify-center gap-2 ${props.className ?? ''}`}>
			{inputs}
			{choices.map((c) => (
				<button
					key={c.key}
					type="button"
					disabled={props.disabled}
					onClick={(e) => {
						e.preventDefault();
						e.stopPropagation();
						c.run();
					}}
					className="inline-flex items-center gap-1.5 rounded-full border border-white/20 px-3.5 py-1.5 text-[13px] text-white/85 transition-colors hover:bg-white/10 disabled:opacity-50"
				>
					{c.icon}
					{c.label}
				</button>
			))}
		</div>
	);
}

/** A small button that opens the upload choices, for tight spaces like the prompt box. */
export function UploadSourceMenu(props: UploadSourcesProps & { trigger: (open: () => void) => ReactNode }) {
	const { choices, inputs } = useChoices(props);
	const [open, setOpen] = useState(false);
	const box = useRef<HTMLDivElement>(null);

	useEffect(() => {
		if (!open) return;
		const close = (e: PointerEvent) => {
			if (!box.current?.contains(e.target as Node)) setOpen(false);
		};
		document.addEventListener('pointerdown', close);
		return () => document.removeEventListener('pointerdown', close);
	}, [open]);

	// With only one way to upload, the button opens it straight away.
	const toggle = () => (choices.length === 1 ? choices[0].run() : setOpen((o) => !o));

	return (
		<div ref={box} className="relative">
			{inputs}
			{props.trigger(toggle)}
			{open && (
				<div role="menu" className="absolute bottom-full right-0 z-50 mb-2 min-w-60 overflow-hidden rounded-xl border border-kumo-line bg-kumo-elevated p-1 shadow-xl">
					{choices.map((c) => (
						<button
							key={c.key}
							type="button"
							role="menuitem"
							onClick={() => {
								setOpen(false);
								c.run();
							}}
							className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm text-kumo-default hover:bg-kumo-tint"
						>
							{c.icon}
							{c.label}
						</button>
					))}
				</div>
			)}
		</div>
	);
}
