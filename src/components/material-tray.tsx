import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { CircleNotchIcon, FileTextIcon, WarningCircleIcon, XIcon } from '@phosphor-icons/react';
import {
	KIND_LABEL,
	MAX_DOCUMENTS,
	MAX_PICTURES,
	newDocument,
	newPicture,
	readDocumentInFull,
	isBusy,
	readPicture,
	type MaterialItem,
} from '@/lib/owner-material';
import { isDocument } from '@/lib/upload-sources';
import { extractPdfPhotos } from '@/lib/pdf-images';

export type OwnerMaterial = ReturnType<typeof useOwnerMaterial>;

/** The owner's logo, product photos, catalog and brand kit, read as they are added. */
export function useOwnerMaterial() {
	const [items, setItems] = useState<MaterialItem[]>([]);
	const latest = useRef(items);
	latest.current = items;

	const update = (id: string, patch: Partial<MaterialItem>) =>
		setItems((all) => all.map((m) => (m.id === id ? ({ ...m, ...patch } as MaterialItem) : m)));

	const addPictures = useCallback((files: File[]) => {
		const room = MAX_PICTURES - latest.current.filter((m) => m.type === 'picture').length;
		if (room <= 0) {
			toast.error(`You can add up to ${MAX_PICTURES} pictures at a time.`);
			return;
		}
		const taken = files.filter((f) => f.type.startsWith('image/')).slice(0, room);
		if (taken.length < files.length) toast.message(`Added ${taken.length} of ${files.length}. Up to ${MAX_PICTURES} pictures at a time.`);
		const fresh = taken.map((file) => ({ file, item: newPicture(file) }));
		setItems((all) => [...all, ...fresh.map((f) => f.item)]);
		for (const { file, item } of fresh) {
			readPicture(file)
				.then((asset) => update(item.id, asset ? { status: 'ready', asset } : { status: 'failed' }))
				.catch(() => update(item.id, { status: 'failed' }));
		}
	}, []);

	const addDocuments = useCallback((files: File[]) => {
		const room = MAX_DOCUMENTS - latest.current.filter((m) => m.type === 'document').length;
		if (room <= 0) {
			toast.error(`You can add up to ${MAX_DOCUMENTS} documents at a time.`);
			return;
		}
		for (const file of files.slice(0, room)) {
			const item = newDocument(file);
			setItems((all) => [...all, item]);
			readDocumentInFull(file)
				.then(({ text, note }) => {
					if (!text) toast.error(note || `${file.name} could not be read.`);
					update(item.id, text ? { status: 'ready', text } : { status: 'failed', note });
				})
				.catch(() => update(item.id, { status: 'failed' }));
			if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) {
				extractPdfPhotos(file)
					.then((photos) => {
						if (photos.length === 0) return;
						toast.success(`Took ${photos.length} photo${photos.length === 1 ? '' : 's'} out of ${file.name}.`);
						addPictures(photos);
					})
					.catch(() => undefined);
			}
		}
	}, [addPictures]);

	const remove = useCallback((id: string) => {
		setItems((all) => {
			const gone = all.find((m) => m.id === id);
			if (gone?.type === 'picture') URL.revokeObjectURL(gone.preview);
			return all.filter((m) => m.id !== id);
		});
	}, []);

	const clear = useCallback(() => {
		for (const m of latest.current) if (m.type === 'picture') URL.revokeObjectURL(m.preview);
		setItems([]);
	}, []);

	useEffect(() => () => {
		for (const m of latest.current) if (m.type === 'picture') URL.revokeObjectURL(m.preview);
	}, []);

	/** Dropped or picked files of any kind: pictures go to the website, documents are read. */
	const addFiles = useCallback(
		(files: File[]) => {
			const pictures = files.filter((f) => f.type.startsWith('image/'));
			const documents = files.filter((f) => isDocument(f));
			if (pictures.length > 0) addPictures(pictures);
			if (documents.length > 0) addDocuments(documents);
			if (pictures.length + documents.length < files.length) toast.error('Some files were skipped. Add pictures, PDF, Word, Excel, PowerPoint or text files.');
		},
		[addPictures, addDocuments],
	);

	return { items, addPictures, addDocuments, addFiles, remove, clear, busy: isBusy(items) };
}

function Status({ item }: { item: MaterialItem }) {
	if (item.status === 'reading') return <CircleNotchIcon className="size-3 animate-spin" />;
	if (item.status === 'failed') return <WarningCircleIcon className="size-3 text-red-500" weight="fill" />;
	return null;
}

const label = (item: MaterialItem): string => {
	if (item.status === 'reading') return item.type === 'picture' ? 'Looking…' : 'Reading…';
	if (item.status === 'failed') return 'Could not read';
	if (item.type === 'picture') return item.asset ? KIND_LABEL[item.asset.kind] : 'Picture';
	const words = item.text ? item.text.split(/\s+/).length : 0;
	return `${words.toLocaleString()} words read`;
};

/** Small cards for each file, with what Jack understood from it. */
export function MaterialTray({ items, onRemove }: { items: MaterialItem[]; onRemove: (id: string) => void }) {
	if (items.length === 0) return null;
	return (
		<div className="flex gap-2 overflow-x-auto px-1 pb-2 pt-1 no-scrollbar" aria-label="Files for Jack">
			{items.map((item) => (
				<div
					key={item.id}
					className="relative flex w-40 shrink-0 items-center gap-2 rounded-xl border border-kumo-line bg-kumo-base p-1.5 pr-6"
					title={item.type === 'picture' && item.asset ? item.asset.caption : item.name}
				>
					{item.type === 'picture' ? (
						<img src={item.preview} alt="" className="size-9 shrink-0 rounded-lg object-cover" />
					) : (
						<span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-kumo-tint">
							<FileTextIcon className="size-4.5 text-kumo-subtle" weight="duotone" />
						</span>
					)}
					<div className="min-w-0">
						<div className="truncate text-[12px] font-medium text-kumo-default">{item.name}</div>
						<div className="flex items-center gap-1 text-[11px] text-kumo-subtle">
							<Status item={item} />
							<span className="truncate">{label(item)}</span>
							{item.type === 'picture' && item.asset && item.asset.colors.length > 0 && (
								<span className="ml-0.5 flex">
									{item.asset.colors.slice(0, 3).map((c) => (
										<span key={c} className="-ml-0.5 size-2.5 rounded-full ring-1 ring-white" style={{ background: c }} />
									))}
								</span>
							)}
						</div>
					</div>
					<button
						type="button"
						onClick={() => onRemove(item.id)}
						className="absolute right-1 top-1 rounded-full p-0.5 text-kumo-subtle hover:bg-kumo-tint hover:text-kumo-default"
						aria-label={`Remove ${item.name}`}
					>
						<XIcon className="size-3" />
					</button>
				</div>
			))}
		</div>
	);
}
