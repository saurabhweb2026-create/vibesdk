import { BaseController } from '../baseController';
import { RouteContext } from '../../types/route-context';
import { ApiResponse, ControllerResponse } from '../types';
import { createLogger } from '../../../logger';
import { getOwnedSite, getSiteById, takeUsage } from '../../../services/troop/troopStore';
import { getBrand } from '../../../services/troop/plan';
import {
	createBill,
	draftBill,
	getContact,
	getPublicBill,
	listBills,
	saveContact,
	setBillStatus,
	type Bill,
	type BillInput,
	type BillStatus,
	type BusinessContact,
	type PublicBill,
} from '../../../services/troop/accounts';
import {
	addExpense,
	deleteExpense,
	EXPENSE_CATEGORIES,
	listExpenses,
	listPayments,
	monthSummary,
	paidByBill,
	readReceipt,
	recordPayment,
	todayIst,
	type Expense,
	type ExpenseInput,
	type MonthSummary,
	type Payment,
} from '../../../services/troop/books';
import { ownerFileUrl, storeOwnerFile } from '../../../services/troop/ownerMedia';

const DRAFTS_PER_DAY = 100;
const BILLS_PER_DAY = 200;
const RECEIPTS_PER_DAY = 40;
const EXPENSES_PER_DAY = 300;
const MAX_RECEIPT_BYTES = 6 * 1024 * 1024;
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

export interface AccountsData {
	contact: BusinessContact;
	bills: Bill[];
	upiId: string;
	/** Paid so far on each invoice, in paise, from recorded payments. */
	paid: Record<string, number>;
}

export interface BooksData {
	summary: MonthSummary;
	expenses: Expense[];
	categories: readonly string[];
}

export class AccountsController extends BaseController {
	static logger = createLogger('AccountsController');

	private static async handle<T>(context: RouteContext, run: (userId: string) => Promise<T>, failure: string): Promise<ControllerResponse<ApiResponse<T>>> {
		try {
			return AccountsController.createSuccessResponse(await run(context.user!.id));
		} catch (error) {
			this.logger.error(failure, error);
			return AccountsController.createErrorResponse<T>(error instanceof Error ? error.message : failure, 400);
		}
	}

	private static async site(env: Env, userId: string, appId: string) {
		const site = await getOwnedSite(env, userId, appId);
		if (!site) throw new Error('Business not found');
		return site;
	}

	static async get(_request: Request, env: Env, _ctx: ExecutionContext, context: RouteContext): Promise<ControllerResponse<ApiResponse<AccountsData>>> {
		return this.handle(context, async (userId) => {
			const site = await this.site(env, userId, context.pathParams?.appId ?? '');
			const [contact, bills, brand] = await Promise.all([getContact(env, userId, site.id), listBills(env, userId, site.id), getBrand(env, userId, site.id)]);
			const paid = await paidByBill(env, userId, bills.map((b) => b.id));
			return { contact, bills, upiId: brand?.upiId ?? '', paid: Object.fromEntries(paid) };
		}, 'Could not load your bills');
	}

	static async saveContact(request: Request, env: Env, _ctx: ExecutionContext, context: RouteContext): Promise<ControllerResponse<ApiResponse<BusinessContact>>> {
		return this.handle(context, async (userId) => {
			const site = await this.site(env, userId, context.pathParams?.appId ?? '');
			const body = (await request.json().catch(() => ({}))) as Partial<BusinessContact>;
			return saveContact(env, userId, site.id, body);
		}, 'Could not save your details');
	}

	static async draft(request: Request, env: Env, _ctx: ExecutionContext, context: RouteContext): Promise<ControllerResponse<ApiResponse<Awaited<ReturnType<typeof draftBill>>>>> {
		return this.handle(context, async (userId) => {
			const site = await this.site(env, userId, context.pathParams?.appId ?? '');
			const body = (await request.json().catch(() => ({}))) as { said?: string };
			const said = String(body.said ?? '').trim();
			if (said.length < 3) throw new Error('Tell Arjun who the bill is for and what they bought.');
			if (!(await takeUsage(env, `bill-draft:${userId}`, DRAFTS_PER_DAY))) throw new Error('Arjun has filled enough bills for today. You can still type them in.');
			return draftBill(env, site, await getBrand(env, userId, site.id), said);
		}, 'Arjun could not fill the bill');
	}

	static async create(request: Request, env: Env, _ctx: ExecutionContext, context: RouteContext): Promise<ControllerResponse<ApiResponse<Bill>>> {
		return this.handle(context, async (userId) => {
			const site = await this.site(env, userId, context.pathParams?.appId ?? '');
			if (!(await takeUsage(env, `bill:${userId}`, BILLS_PER_DAY))) throw new Error('You have made a lot of bills today. Please try again tomorrow.');
			const body = (await request.json().catch(() => ({}))) as Partial<BillInput>;
			return createBill(env, userId, site.id, {
				kind: body.kind === 'quote' ? 'quote' : 'invoice',
				customerName: String(body.customerName ?? ''),
				customerPhone: String(body.customerPhone ?? ''),
				customerAddress: String(body.customerAddress ?? ''),
				customerGstin: String(body.customerGstin ?? ''),
				customerState: String(body.customerState ?? ''),
				items: Array.isArray(body.items) ? body.items : [],
				notes: String(body.notes ?? ''),
				dueDate: String(body.dueDate ?? ''),
			});
		}, 'Could not make the bill');
	}

	static async setStatus(request: Request, env: Env, _ctx: ExecutionContext, context: RouteContext): Promise<ControllerResponse<ApiResponse<{ ok: boolean }>>> {
		return this.handle(context, async (userId) => {
			const body = (await request.json().catch(() => ({}))) as { status?: string };
			const status: BillStatus = body.status === 'paid' ? 'paid' : body.status === 'cancelled' ? 'cancelled' : 'unpaid';
			await setBillStatus(env, userId, context.pathParams?.id ?? '', status);
			return { ok: true };
		}, 'Could not update the bill');
	}

	/** The bill a customer opens from the link the owner sends them. */
	static async publicBill(_request: Request, env: Env, _ctx: ExecutionContext, context: RouteContext): Promise<ControllerResponse<ApiResponse<PublicBill>>> {
		const bill = await getPublicBill(env, context.pathParams?.token ?? '', async (siteId, userId) => {
			const [site, brand] = await Promise.all([getSiteById(env, siteId), getBrand(env, userId, siteId)]);
			return { name: site?.title ?? '', upiId: brand?.upiId ?? '' };
		});
		if (!bill) return AccountsController.createErrorResponse<PublicBill>('This bill was not found', 404);
		return AccountsController.createSuccessResponse(bill);
	}

	/** The month's books: GST summary, money in, expenses, what is owed. */
	static async books(request: Request, env: Env, _ctx: ExecutionContext, context: RouteContext): Promise<ControllerResponse<ApiResponse<BooksData>>> {
		return this.handle(context, async (userId) => {
			const site = await this.site(env, userId, context.pathParams?.appId ?? '');
			const asked = new URL(request.url).searchParams.get('month') ?? '';
			const month = MONTH.test(asked) ? asked : todayIst().slice(0, 7);
			const [summary, expenses] = await Promise.all([monthSummary(env, userId, site.id, month), listExpenses(env, userId, site.id, month)]);
			return { summary, expenses, categories: EXPENSE_CATEGORIES };
		}, 'Could not load your books');
	}

	static async addExpense(request: Request, env: Env, _ctx: ExecutionContext, context: RouteContext): Promise<ControllerResponse<ApiResponse<Expense>>> {
		return this.handle(context, async (userId) => {
			const site = await this.site(env, userId, context.pathParams?.appId ?? '');
			if (!(await takeUsage(env, `expense:${userId}`, EXPENSES_PER_DAY))) throw new Error('You have added a lot of expenses today. Please try again tomorrow.');
			const body = (await request.json().catch(() => ({}))) as Partial<ExpenseInput>;
			return addExpense(env, userId, site.id, {
				date: String(body.date ?? ''),
				vendor: String(body.vendor ?? ''),
				vendorGstin: String(body.vendorGstin ?? ''),
				category: String(body.category ?? ''),
				amount: Number(body.amount),
				gst: Number(body.gst ?? 0),
				note: String(body.note ?? ''),
				receiptUrl: String(body.receiptUrl ?? ''),
			});
		}, 'Could not save the expense');
	}

	static async removeExpense(_request: Request, env: Env, _ctx: ExecutionContext, context: RouteContext): Promise<ControllerResponse<ApiResponse<{ ok: boolean }>>> {
		return this.handle(context, async (userId) => {
			await deleteExpense(env, userId, context.pathParams?.id ?? '');
			return { ok: true };
		}, 'Could not delete the expense');
	}

	/** Reads a receipt photo into an expense the owner checks before saving. The photo is kept with it. */
	static async readReceipt(request: Request, env: Env, _ctx: ExecutionContext, context: RouteContext): Promise<ControllerResponse<ApiResponse<Partial<ExpenseInput>>>> {
		return this.handle(context, async (userId) => {
			await this.site(env, userId, context.pathParams?.appId ?? '');
			const mime = (request.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase();
			if (!['image/jpeg', 'image/png', 'image/webp'].includes(mime)) throw new Error('Send a photo of the receipt (JPG, PNG or WebP).');
			if (!(await takeUsage(env, `receipt:${userId}`, RECEIPTS_PER_DAY))) throw new Error('Arjun has read enough receipts for today.');
			const bytes = new Uint8Array(await request.arrayBuffer());
			if (bytes.byteLength > MAX_RECEIPT_BYTES) throw new Error('The photo is too large.');
			const [reading, key] = await Promise.all([readReceipt(env, bytes, mime), storeOwnerFile(env, bytes, mime, 'receipt')]);
			return { ...reading, receiptUrl: ownerFileUrl(env, key) };
		}, 'Arjun could not read the receipt');
	}

	static async addPayment(request: Request, env: Env, _ctx: ExecutionContext, context: RouteContext): Promise<ControllerResponse<ApiResponse<{ paid: number; balance: number; payments: Payment[] }>>> {
		return this.handle(context, async (userId) => {
			const id = context.pathParams?.id ?? '';
			const body = (await request.json().catch(() => ({}))) as { amount?: number; method?: string; note?: string };
			const result = await recordPayment(env, userId, id, { amount: Number(body.amount), method: String(body.method ?? ''), note: String(body.note ?? '') });
			return { ...result, payments: await listPayments(env, userId, id) };
		}, 'Could not record the payment');
	}
}
