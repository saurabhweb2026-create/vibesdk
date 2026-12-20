import { apiClient } from '@/lib/api-client';

/** One upload spot's rules: which files it takes and how large they may be. */
export interface UploadRules {
	/** MIME types or patterns such as `image/*`, matched like an input's `accept`. */
	accept: readonly string[];
	maxBytes: number;
	multiple?: boolean;
}

/** Documents Jack and John can read the words from. */
export const DOCUMENT_TYPES = [
	'application/pdf',
	'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
	'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
	'application/vnd.ms-excel',
	'application/vnd.openxmlformats-officedocument.presentationml.presentation',
	'application/vnd.oasis.opendocument.text',
	'application/vnd.oasis.opendocument.spreadsheet',
	'text/plain',
	'text/csv',
] as const;
export const MAX_DOCUMENT_BYTES = 20 * 1024 * 1024;

export const isDocument = (file: { type: string }): boolean => (DOCUMENT_TYPES as readonly string[]).includes(file.type);

export const sizeText = (bytes: number): string => `${Math.round(bytes / (1024 * 1024))} MB`;

function matches(type: string, accept: readonly string[]): boolean {
	return accept.some((rule) => (rule.endsWith('/*') ? type.startsWith(rule.slice(0, -1)) : type === rule));
}

/** Splits files into the ones this spot takes and a plain reason for each one it does not. */
export function checkFiles(files: File[], rules: UploadRules): { ok: File[]; problems: string[] } {
	const ok: File[] = [];
	const problems: string[] = [];
	for (const file of rules.multiple === false ? files.slice(0, 1) : files) {
		if (!matches(file.type, rules.accept)) problems.push(`${file.name} is not a file type this box takes.`);
		else if (file.size > rules.maxBytes) problems.push(`${file.name} is larger than ${sizeText(rules.maxBytes)}.`);
		else ok.push(file);
	}
	return { ok, problems };
}

/** True on phones and tablets, where a camera button makes sense. */
export const hasTouchCamera = (): boolean => typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;

/* Google Drive, through Google's own file picker. The owner signs in to Google in a pop-up and picks files;
   AlwaysBro only gets the files they pick (the drive.file permission). */

interface DriveConfig {
	clientId: string;
	apiKey: string;
	appId: string;
}

interface PickerDoc {
	id: string;
	name: string;
	mimeType: string;
	sizeBytes?: number | string;
}

interface PickerBuilder {
	addView(view: unknown): PickerBuilder;
	setOAuthToken(token: string): PickerBuilder;
	setDeveloperKey(key: string): PickerBuilder;
	setAppId(id: string): PickerBuilder;
	enableFeature(feature: string): PickerBuilder;
	setCallback(cb: (data: { action: string; docs?: PickerDoc[] }) => void): PickerBuilder;
	build(): { setVisible(visible: boolean): void };
}

interface GoogleGlobal {
	picker: {
		PickerBuilder: new () => PickerBuilder;
		DocsView: new () => { setMimeTypes(types: string): unknown; setIncludeFolders(include: boolean): unknown };
		Feature: { MULTISELECT_ENABLED: string };
		Action: { PICKED: string; CANCEL: string };
	};
	accounts: {
		oauth2: {
			initTokenClient(config: { client_id: string; scope: string; callback: (response: { access_token?: string; error?: string }) => void }): {
				requestAccessToken(options?: { prompt?: string }): void;
			};
		};
	};
}

interface GapiGlobal {
	load(name: string, done: () => void): void;
}

const windowGlobals = () => window as unknown as { google?: GoogleGlobal; gapi?: GapiGlobal };

let driveConfig: Promise<DriveConfig | null> | null = null;

/** Reads the words from a document so they can go into a request. */
export async function readDocumentText(file: File): Promise<{ text: string; note: string }> {
	const res = await apiClient.readUpload(file);
	return res.data ?? { text: '', note: 'That file could not be read.' };
}
let accessToken: { value: string; expires: number } | null = null;

/** Whether Google Drive uploads are set up on this site. */
export function getDriveConfig(): Promise<DriveConfig | null> {
	driveConfig ??= apiClient
		.getUploadConfig()
		.then((res) => res.data?.drive ?? null)
		.catch(() => null);
	return driveConfig;
}

function loadScript(src: string): Promise<void> {
	return new Promise((resolve, reject) => {
		if (document.querySelector(`script[src="${src}"]`)) return resolve();
		const script = document.createElement('script');
		script.src = src;
		script.async = true;
		script.onload = () => resolve();
		script.onerror = () => reject(new Error('Google Drive could not load. Check your internet and try again.'));
		document.head.appendChild(script);
	});
}

async function loadGoogle(): Promise<GoogleGlobal> {
	await Promise.all([loadScript('https://apis.google.com/js/api.js'), loadScript('https://accounts.google.com/gsi/client')]);
	const g = windowGlobals();
	if (!g.gapi) throw new Error('Google Drive could not load.');
	await new Promise<void>((resolve) => g.gapi?.load('picker', resolve));
	const google = windowGlobals().google;
	if (!google?.picker || !google.accounts) throw new Error('Google Drive could not load.');
	return google;
}

function signIn(google: GoogleGlobal, clientId: string): Promise<string> {
	if (accessToken && accessToken.expires > Date.now()) return Promise.resolve(accessToken.value);
	return new Promise((resolve, reject) => {
		const client = google.accounts.oauth2.initTokenClient({
			client_id: clientId,
			scope: 'https://www.googleapis.com/auth/drive.file',
			callback: (response) => {
				if (!response.access_token) return reject(new Error(response.error === 'access_denied' ? 'Google Drive was not allowed.' : 'Could not sign in to Google Drive.'));
				accessToken = { value: response.access_token, expires: Date.now() + 50 * 60 * 1000 };
				resolve(response.access_token);
			},
		});
		client.requestAccessToken({ prompt: accessToken ? '' : 'consent' });
	});
}

/** Google Docs, Sheets and Slides are saved as PDF, Excel and PowerPoint files when picked. */
const GOOGLE_EXPORTS: Record<string, { mime: string; ext: string }> = {
	'application/vnd.google-apps.document': { mime: 'application/pdf', ext: 'pdf' },
	'application/vnd.google-apps.spreadsheet': { mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', ext: 'xlsx' },
	'application/vnd.google-apps.presentation': { mime: 'application/pdf', ext: 'pdf' },
};

async function download(doc: PickerDoc, token: string, rules: UploadRules): Promise<File> {
	const exported = GOOGLE_EXPORTS[doc.mimeType];
	const type = exported?.mime ?? doc.mimeType;
	if (!matches(type, rules.accept)) throw new Error(`${doc.name} is not a file type this box takes.`);
	const size = Number(doc.sizeBytes ?? 0);
	if (size > rules.maxBytes) throw new Error(`${doc.name} is larger than ${sizeText(rules.maxBytes)}.`);
	const url = exported
		? `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(doc.id)}/export?mimeType=${encodeURIComponent(exported.mime)}`
		: `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(doc.id)}?alt=media`;
	const res = await fetch(url, { headers: { authorization: `Bearer ${token}` } });
	if (!res.ok) throw new Error(`${doc.name} could not be downloaded from Google Drive.`);
	const blob = await res.blob();
	if (blob.size > rules.maxBytes) throw new Error(`${doc.name} is larger than ${sizeText(rules.maxBytes)}.`);
	const name = exported && !doc.name.endsWith(`.${exported.ext}`) ? `${doc.name}.${exported.ext}` : doc.name;
	return new File([blob], name, { type });
}

/** Opens Google's file picker and returns the picked files, already checked against the spot's rules. */
export async function pickFromDrive(rules: UploadRules): Promise<File[]> {
	const config = await getDriveConfig();
	if (!config) throw new Error('Google Drive is not set up yet.');
	const google = await loadGoogle();
	const token = await signIn(google, config.clientId);

	const view = new google.picker.DocsView();
	const driveTypes = [...rules.accept.filter((t) => !t.endsWith('/*')), ...Object.keys(GOOGLE_EXPORTS).filter((g) => matches(GOOGLE_EXPORTS[g].mime, rules.accept))];
	const wildcard = rules.accept.some((t) => t.endsWith('/*'));
	if (!wildcard) view.setMimeTypes(driveTypes.join(','));
	view.setIncludeFolders(true);

	const docs = await new Promise<PickerDoc[]>((resolve) => {
		let builder = new google.picker.PickerBuilder().addView(view).setOAuthToken(token).setDeveloperKey(config.apiKey).setAppId(config.appId);
		if (rules.multiple !== false) builder = builder.enableFeature(google.picker.Feature.MULTISELECT_ENABLED);
		builder
			.setCallback((data) => {
				if (data.action === google.picker.Action.PICKED) resolve(data.docs ?? []);
				else if (data.action === google.picker.Action.CANCEL) resolve([]);
			})
			.build()
			.setVisible(true);
	});

	const chosen = rules.multiple === false ? docs.slice(0, 1) : docs;
	return Promise.all(chosen.map((doc) => download(doc, token, rules)));
}
