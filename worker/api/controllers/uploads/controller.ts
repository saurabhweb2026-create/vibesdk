import { BaseController } from '../baseController';
import { RouteContext } from '../../types/route-context';
import { ApiResponse, ControllerResponse } from '../types';
import { ownerFileUrl, readDocument, storeOwnerFile } from '../../../services/troop/ownerMedia';
import { readAsset, type AssetReading } from '../../../services/troop/vision';
import { takeUsage } from '../../../services/troop/troopStore';

/** Largest document a user can attach; the reader keeps the first few thousand words. */
const MAX_DOCUMENT_BYTES = 20 * 1024 * 1024;
const READS_PER_DAY = 60;
/** A catalog or brand guide read in full for Jack; other teammates get the shorter reading. */
const LONG_READ_CHARS = 16000;
const MAX_ASSET_BYTES = 8 * 1024 * 1024;
const ASSETS_PER_DAY = 80;
const ASSET_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

const DOCUMENT_TYPES = new Set([
	'application/pdf',
	'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
	'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
	'application/vnd.ms-excel',
	'application/vnd.openxmlformats-officedocument.presentationml.presentation',
	'application/vnd.oasis.opendocument.text',
	'application/vnd.oasis.opendocument.spreadsheet',
	'text/plain',
	'text/csv',
]);

export interface UploadConfig {
	drive: { clientId: string; apiKey: string; appId: string } | null;
}

export interface UploadedAsset extends AssetReading {
	name: string;
	url: string;
}

export interface DocumentText {
	name: string;
	text: string;
	note: string;
}

type Vars = Record<string, string | undefined>;

export class UploadsController extends BaseController {
	/** Google Drive needs the sign-in client, a browser key for Google's file picker and the project number. */
	static async config(_request: Request, env: Env): Promise<ControllerResponse<ApiResponse<UploadConfig>>> {
		const v = env as unknown as Vars;
		const clientId = v.GOOGLE_CLIENT_ID?.trim();
		const apiKey = v.GOOGLE_PICKER_API_KEY?.trim();
		const appId = v.GOOGLE_PROJECT_NUMBER?.trim();
		return UploadsController.createSuccessResponse({ drive: clientId && apiKey && appId ? { clientId, apiKey, appId } : null });
	}

	static async read(request: Request, env: Env, _ctx: ExecutionContext, context: RouteContext): Promise<ControllerResponse<ApiResponse<DocumentText>>> {
		const userId = context.user!.id;
		const mime = (request.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase();
		const name = decodeURIComponent(request.headers.get('x-file-name') ?? 'document').slice(0, 200);
		if (!DOCUMENT_TYPES.has(mime)) return UploadsController.createErrorResponse<DocumentText>('Attach a PDF, Word, Excel, PowerPoint or text file.', 400);
		const declared = Number(request.headers.get('content-length') ?? 0);
		if (declared > MAX_DOCUMENT_BYTES) return UploadsController.createErrorResponse<DocumentText>('Documents can be up to 20 MB.', 413);
		if (!(await takeUsage(env, `doc-read:${userId}`, READS_PER_DAY))) return UploadsController.createErrorResponse<DocumentText>('You have attached enough documents for today. Please try again tomorrow.', 429);
		const bytes = new Uint8Array(await request.arrayBuffer());
		if (bytes.byteLength > MAX_DOCUMENT_BYTES) return UploadsController.createErrorResponse<DocumentText>('Documents can be up to 20 MB.', 413);
		const long = new URL(request.url).searchParams.get('length') === 'full';
		const { text, note } = await readDocument(env, bytes, mime, name, long ? LONG_READ_CHARS : undefined);
		return UploadsController.createSuccessResponse({ name, text, note });
	}

	/** Keeps a picture the owner wants on their website and says what it shows. */
	static async asset(request: Request, env: Env, _ctx: ExecutionContext, context: RouteContext): Promise<ControllerResponse<ApiResponse<UploadedAsset>>> {
		const userId = context.user!.id;
		const mime = (request.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase();
		const name = decodeURIComponent(request.headers.get('x-file-name') ?? 'picture').slice(0, 200);
		if (!ASSET_TYPES.has(mime)) return UploadsController.createErrorResponse<UploadedAsset>('Attach a JPG, PNG or WebP picture.', 400);
		if (Number(request.headers.get('content-length') ?? 0) > MAX_ASSET_BYTES) return UploadsController.createErrorResponse<UploadedAsset>('Pictures can be up to 8 MB.', 413);
		if (!(await takeUsage(env, `asset:${userId}`, ASSETS_PER_DAY))) return UploadsController.createErrorResponse<UploadedAsset>('You have added enough pictures for today. Please try again tomorrow.', 429);
		const bytes = new Uint8Array(await request.arrayBuffer());
		if (bytes.byteLength > MAX_ASSET_BYTES) return UploadsController.createErrorResponse<UploadedAsset>('Pictures can be up to 8 MB.', 413);
		const [key, reading] = await Promise.all([storeOwnerFile(env, bytes, mime, name), readAsset(env, bytes, mime, name)]);
		return UploadsController.createSuccessResponse({ name, url: ownerFileUrl(env, key), ...reading });
	}
}
