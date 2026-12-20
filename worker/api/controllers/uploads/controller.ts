import { BaseController } from '../baseController';
import { RouteContext } from '../../types/route-context';
import { ApiResponse, ControllerResponse } from '../types';
import { readDocument } from '../../../services/troop/ownerMedia';
import { takeUsage } from '../../../services/troop/troopStore';

/** Largest document a user can attach; the reader keeps the first few thousand words. */
const MAX_DOCUMENT_BYTES = 20 * 1024 * 1024;
const READS_PER_DAY = 60;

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
		const { text, note } = await readDocument(env, bytes, mime, name);
		return UploadsController.createSuccessResponse({ name, text, note });
	}
}
