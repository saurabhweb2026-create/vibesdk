import { apiClient, type AssetKind, type UploadedAssetData } from '@/lib/api-client';

/** Pictures and documents the owner hands Jack to build the website from: logo, product photos, catalog, brand kit. */
export type MaterialItem =
	| { id: string; type: 'picture'; name: string; preview: string; status: 'reading' | 'ready' | 'failed'; asset?: UploadedAssetData }
	| { id: string; type: 'document'; name: string; status: 'reading' | 'ready' | 'failed'; text?: string; note?: string };

export const MAX_PICTURES = 12;
export const MAX_DOCUMENTS = 3;
const MAX_SIDE = 1600;

export const KIND_LABEL: Record<AssetKind, string> = {
	logo: 'Logo',
	product: 'Product',
	food: 'Dish',
	menu: 'Menu',
	'catalog-page': 'Catalog page',
	'brand-kit': 'Brand kit',
	storefront: 'Shop front',
	interior: 'Inside the shop',
	team: 'Team',
	'work-sample': 'Work sample',
	screenshot: 'Screenshot',
	photo: 'Photo',
};

const newId = (): string => `m-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

function loadImage(file: File): Promise<HTMLImageElement> {
	return new Promise((resolve, reject) => {
		const url = URL.createObjectURL(file);
		const img = new Image();
		img.onload = () => resolve(img);
		img.onerror = () => {
			URL.revokeObjectURL(url);
			reject(new Error('unreadable'));
		};
		img.src = url;
	});
}

/** Any picture the browser can open, made web-sized (longest side 1600 px) and saved as WebP, which keeps transparent logos transparent. */
export async function prepareImage(file: File): Promise<Blob> {
	const img = await loadImage(file);
	const scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth || MAX_SIDE, img.naturalHeight || MAX_SIDE));
	const width = Math.max(1, Math.round((img.naturalWidth || MAX_SIDE) * scale));
	const height = Math.max(1, Math.round((img.naturalHeight || MAX_SIDE) * scale));
	const canvas = document.createElement('canvas');
	canvas.width = width;
	canvas.height = height;
	const ctx = canvas.getContext('2d');
	if (!ctx) throw new Error('unreadable');
	ctx.drawImage(img, 0, 0, width, height);
	URL.revokeObjectURL(img.src);
	const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', 0.9));
	if (blob && blob.type === 'image/webp') return blob;
	const fallback = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
	if (!fallback) throw new Error('unreadable');
	return fallback;
}

export function newPicture(file: File): Extract<MaterialItem, { type: 'picture' }> {
	return { id: newId(), type: 'picture', name: file.name, preview: URL.createObjectURL(file), status: 'reading' };
}

export function newDocument(file: File): Extract<MaterialItem, { type: 'document' }> {
	return { id: newId(), type: 'document', name: file.name, status: 'reading' };
}

export async function readPicture(file: File): Promise<UploadedAssetData | null> {
	const blob = await prepareImage(file);
	const name = file.name.replace(/\.[a-z0-9]+$/i, '') + (blob.type === 'image/webp' ? '.webp' : '.png');
	const res = await apiClient.uploadAsset(blob, name);
	return res.data ?? null;
}

export async function readDocumentInFull(file: File): Promise<{ text: string; note: string }> {
	const res = await apiClient.readUpload(file, 'full');
	return res.data ?? { text: '', note: 'That file could not be read.' };
}

export const isBusy = (items: MaterialItem[]): boolean => items.some((m) => m.status === 'reading');

/** A request to Jack can hold about 20,000 characters, so documents share what is left after the message and pictures. */
const REQUEST_ROOM = 19000;

/** The owner's files written out for Jack, and a short line to show in the chat. */
export function composeMaterial(items: MaterialItem[], messageLength = 0): { forAgent: string; label: string } | null {
	const pictures = items.filter((m): m is Extract<MaterialItem, { type: 'picture' }> => m.type === 'picture' && m.status === 'ready' && !!m.asset);
	const documents = items.filter((m): m is Extract<MaterialItem, { type: 'document' }> => m.type === 'document' && m.status === 'ready' && !!m.text);
	if (pictures.length === 0 && documents.length === 0) return null;
	const lines: string[] = ['[Owner files for the website]'];
	if (pictures.length > 0) {
		lines.push('Pictures (the owner\'s own; use these exact URLs, before any find_images photo):');
		pictures.forEach((p, i) => {
			const a = p.asset as UploadedAssetData;
			const parts = [`${i + 1}. ${a.kind}: ${a.caption}`, `URL: ${a.url}`];
			if (a.text) parts.push(`words in it: ${a.text}`);
			if (a.colors.length > 0) parts.push(`colours: ${a.colors.join(', ')}`);
			lines.push(parts.join(' | '));
		});
	}
	const used = messageLength + lines.join('\n').length + 200;
	const share = documents.length > 0 ? Math.max(500, Math.floor((REQUEST_ROOM - used) / documents.length) - 40) : 0;
	for (const d of documents) {
		const text = d.text as string;
		lines.push(`Document "${d.name}"${text.length > share ? ' (start of it)' : ''}:\n${text.length > share ? `${text.slice(0, share)}…` : text}`);
	}
	lines.push('[End of owner files]');
	const names = [...pictures.map((p) => p.name), ...documents.map((d) => d.name)];
	return { forAgent: lines.join('\n'), label: `Attached: ${names.join(', ')}` };
}

/** The message with the owner files taken out, plus what was attached, for showing in the chat. */
export function splitMaterial(message: string): { text: string; pictures: Array<{ url: string; kind: string; caption: string }>; documents: string[] } {
	const start = message.indexOf('[Owner files for the website]');
	const end = message.indexOf('[End of owner files]');
	if (start === -1 || end === -1 || end < start) return { text: message, pictures: [], documents: [] };
	const block = message.slice(start, end);
	const pictures = Array.from(block.matchAll(/^\d+\. ([a-z-]+): (.*?) \| URL: (\S+)/gm), (m) => ({ kind: m[1], caption: m[2], url: m[3] }));
	const documents = Array.from(block.matchAll(/^Document "([^"]+)"/gm), (m) => m[1]);
	const text = (message.slice(0, start) + message.slice(end + '[End of owner files]'.length)).trim();
	return { text, pictures, documents };
}

/** The message Jack receives: what the owner typed, then their files. */
export function withMaterial(message: string, items: MaterialItem[]): string {
	const bundle = composeMaterial(items, message.length);
	if (!bundle) return message;
	const typed = message.trim() || 'Use these files on my website.';
	return `${typed}\n\n${bundle.forAgent}`;
}
