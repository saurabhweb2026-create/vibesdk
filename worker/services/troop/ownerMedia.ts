// Files owners send to their team on WhatsApp: photos, videos, voice notes and documents.
// Each is kept at a private, unguessable address so the team can put it on the website,
// and documents are read so the team can use what is written in them.
import { unzipSync, strFromU8 } from 'fflate';

export type FileKind = 'image' | 'video' | 'audio' | 'document';

/** Sizes that download, store and process comfortably inside one request. */
export const FILE_LIMITS: Record<FileKind, number> = {
	image: 5 * 1024 * 1024,
	video: 16 * 1024 * 1024,
	audio: 16 * 1024 * 1024,
	document: 20 * 1024 * 1024,
};

export const LIMITS_TEXT = 'photos up to 5 MB, videos and voice notes up to 16 MB, and documents (PDF, PowerPoint, Word, Excel) up to 20 MB';

const EXTENSIONS: Record<string, string> = {
	'image/jpeg': 'jpg',
	'image/png': 'png',
	'image/webp': 'webp',
	'video/mp4': 'mp4',
	'video/3gpp': '3gp',
	'audio/ogg': 'ogg',
	'audio/mpeg': 'mp3',
	'audio/mp4': 'm4a',
	'audio/aac': 'aac',
	'application/pdf': 'pdf',
	'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'pptx',
	'application/vnd.ms-powerpoint': 'ppt',
	'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
	'application/msword': 'doc',
	'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
	'application/vnd.ms-excel': 'xls',
	'text/csv': 'csv',
	'text/plain': 'txt',
};

const KEY_PATTERN = /^[0-9a-f-]{36}\.[a-z0-9]{2,5}$/;
const MAX_READ_CHARS = 6000;

export const mb = (bytes: number): string => `${(bytes / (1024 * 1024)).toFixed(bytes < 10 * 1024 * 1024 ? 1 : 0)} MB`;

export function extensionFor(mime: string, filename = ''): string {
	const base = mime.split(';')[0].trim().toLowerCase();
	return EXTENSIONS[base] ?? (/\.([a-z0-9]{2,5})$/i.exec(filename)?.[1]?.toLowerCase() || 'bin');
}

/** Keeps the file and returns its key. Files stay until the owner's account is removed. */
export async function storeOwnerFile(env: Env, bytes: Uint8Array, mime: string, filename = ''): Promise<string> {
	const key = `${crypto.randomUUID()}.${extensionFor(mime, filename)}`;
	await env.VibecoderStore.put(`owner-file:${key}`, bytes, { metadata: { type: mime.split(';')[0].trim() || 'application/octet-stream' } });
	return key;
}

export const ownerFileUrl = (env: Env, key: string): string => `https://${env.CUSTOM_DOMAIN}/api/owner-files/${key}`;

export async function readOwnerFile(env: Env, key: string): Promise<{ body: ArrayBuffer; type: string } | null> {
	if (!KEY_PATTERN.test(key)) return null;
	const found = await env.VibecoderStore.getWithMetadata<{ type?: string }>(`owner-file:${key}`, 'arrayBuffer');
	if (!found.value) return null;
	return { body: found.value, type: found.metadata?.type ?? 'application/octet-stream' };
}

const decodeXml = (text: string): string =>
	text.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');

/** PowerPoint (.pptx) is a zip of slide XML; the words sit in <a:t> elements. */
function pptxText(bytes: Uint8Array): string {
	const files = unzipSync(bytes, { filter: (f) => /^ppt\/slides\/slide\d+\.xml$/.test(f.name) });
	const slides = Object.keys(files).sort((a, b) => Number(/(\d+)\.xml$/.exec(a)?.[1]) - Number(/(\d+)\.xml$/.exec(b)?.[1]));
	return slides
		.map((name, i) => {
			const xml = strFromU8(files[name]);
			const words = Array.from(xml.matchAll(/<a:t>([^<]*)<\/a:t>/g), (m) => decodeXml(m[1])).join(' ').replace(/\s+/g, ' ').trim();
			return words ? `Slide ${i + 1}: ${words}` : '';
		})
		.filter(Boolean)
		.join('\n');
}

/** The written content of a document, shortened to what the team needs. Empty when it cannot be read. */
export async function readDocument(env: Env, bytes: Uint8Array, mime: string, filename: string, maxChars = MAX_READ_CHARS): Promise<{ text: string; note: string }> {
	const ext = extensionFor(mime, filename);
	try {
		let text = '';
		if (ext === 'pptx') text = pptxText(bytes);
		else if (ext === 'txt' || ext === 'csv') text = new TextDecoder().decode(bytes);
		else if (['pdf', 'docx', 'xlsx', 'xls', 'odt', 'ods'].includes(ext)) {
			const result = await env.AI.toMarkdown({ name: filename || `document.${ext}`, blob: new Blob([bytes], { type: mime }) });
			const one = Array.isArray(result) ? result[0] : result;
			text = one && one.format !== 'error' ? (one.data ?? '') : '';
		} else if (ext === 'ppt' || ext === 'doc') {
			return { text: '', note: `Old .${ext} files cannot be read. Please save it as PDF or ${ext === 'ppt' ? 'PPTX' : 'DOCX'} and send it again.` };
		}
		text = text.replace(/\n{3,}/g, '\n\n').trim();
		if (!text) return { text: '', note: 'I could not read any words in this file.' };
		return { text: text.length > maxChars ? `${text.slice(0, maxChars)}…` : text, note: '' };
	} catch (error) {
		console.error('Document read failed', error instanceof Error ? error.message : error);
		return { text: '', note: 'I could not read this file. Please try a PDF.' };
	}
}
