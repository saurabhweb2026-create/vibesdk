// Arjun's books beyond the bill itself: payments received (in full or in parts), expenses with the GST
// paid on them, receipts read from a photo, and the month's GST summary. Amounts are paise throughout.
import { invoicesBetween, salesByMonth, unpaidInvoices, type Bill } from './accounts';
import { parseJsonObject } from './troopLlm';

export type PaymentMethod = 'upi' | 'cash' | 'bank' | 'card' | 'other';
export const PAYMENT_METHODS: readonly PaymentMethod[] = ['upi', 'cash', 'bank', 'card', 'other'];

export const EXPENSE_CATEGORIES = ['Stock and materials', 'Rent', 'Salaries', 'Electricity and water', 'Internet and phone', 'Transport and delivery', 'Marketing', 'Repairs', 'Software', 'Professional fees', 'Other'] as const;
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

export interface Payment {
	id: string;
	billId: string;
	amount: number;
	method: PaymentMethod;
	note: string;
	paidAt: number;
}

export interface Expense {
	id: string;
	date: string;
	vendor: string;
	vendorGstin: string;
	category: ExpenseCategory;
	/** What was paid, tax included. */
	amount: number;
	/** GST included in the amount, which can be claimed back when the vendor's GSTIN is on the bill. */
	gst: number;
	note: string;
	receiptUrl: string;
	createdAt: number;
}

export interface ExpenseInput {
	date: string;
	vendor: string;
	vendorGstin: string;
	category: string;
	amount: number;
	gst: number;
	note: string;
	receiptUrl: string;
}

export interface MonthSummary {
	month: string;
	sales: { invoices: number; taxable: number; cgst: number; sgst: number; igst: number; total: number };
	/** GST by rate, the way the HSN-wise and rate-wise tables of GSTR-1 ask for it. */
	byRate: Array<{ rate: number; taxable: number; tax: number }>;
	collected: number;
	expenses: { count: number; amount: number; itc: number; byCategory: Array<{ category: string; amount: number }> };
	/** Output GST minus the input credit from expenses with a vendor GSTIN. Never below zero. */
	gstPayable: number;
	/** Across all months. */
	outstanding: number;
	overdue: Array<{ id: string; number: string; customer: string; phone: string; due: string; balance: number; days: number }>;
	topCustomers: Array<{ name: string; total: number }>;
	lastSixMonths: Array<{ month: string; sales: number; expenses: number }>;
}

let ready = false;

async function ensureTables(env: Env): Promise<void> {
	if (ready) return;
	await env.DB.batch([
		env.DB.prepare('CREATE TABLE IF NOT EXISTS bill_payments (id TEXT PRIMARY KEY, bill_id TEXT NOT NULL, user_id TEXT NOT NULL, amount INTEGER NOT NULL, method TEXT NOT NULL, note TEXT, paid_at INTEGER NOT NULL)'),
		env.DB.prepare('CREATE INDEX IF NOT EXISTS bill_payments_bill ON bill_payments (bill_id)'),
		env.DB.prepare('CREATE INDEX IF NOT EXISTS bill_payments_user ON bill_payments (user_id, bill_id)'),
		env.DB.prepare(
			'CREATE TABLE IF NOT EXISTS expenses (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, site_id TEXT NOT NULL, date TEXT NOT NULL, vendor TEXT NOT NULL, vendor_gstin TEXT, category TEXT NOT NULL, amount INTEGER NOT NULL, gst INTEGER NOT NULL, note TEXT, receipt_url TEXT, created_at INTEGER NOT NULL)',
		),
		env.DB.prepare('CREATE INDEX IF NOT EXISTS expenses_site_date ON expenses (site_id, date)'),
	]);
	ready = true;
}

const clean = (v: unknown, max: number): string => String(v ?? '').trim().slice(0, max);
const GSTIN = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const toPaise = (rupees: number): number => Math.round(rupees * 100);

/** Today in India as YYYY-MM-DD. */
export function todayIst(): string {
	return new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
}

const monthOf = (ms: number): string => new Date(ms + 5.5 * 3600 * 1000).toISOString().slice(0, 7);

/** Paid so far on each bill. */
export async function paidByBill(env: Env, userId: string, billIds: string[]): Promise<Map<string, number>> {
	await ensureTables(env);
	const paid = new Map<string, number>();
	if (billIds.length === 0) return paid;
	// D1 takes up to 100 values per query, so bills are looked up 90 at a time.
	const rows = { results: [] as Array<{ bill_id: string; paid: number }> };
	for (let i = 0; i < billIds.length; i += 90) {
		const chunk = billIds.slice(i, i + 90);
		const part = await env.DB.prepare(`SELECT bill_id, SUM(amount) AS paid FROM bill_payments WHERE user_id = ?1 AND bill_id IN (${chunk.map((_, j) => `?${j + 2}`).join(',')}) GROUP BY bill_id`)
			.bind(userId, ...chunk)
			.all<{ bill_id: string; paid: number }>();
		rows.results.push(...part.results);
	}
	const wanted = new Set(billIds);
	for (const r of rows.results) if (wanted.has(r.bill_id)) paid.set(r.bill_id, r.paid);
	return paid;
}

export async function listPayments(env: Env, userId: string, billId: string): Promise<Payment[]> {
	await ensureTables(env);
	const rows = await env.DB.prepare('SELECT * FROM bill_payments WHERE bill_id = ?1 AND user_id = ?2 ORDER BY paid_at').bind(billId, userId).all<{ id: string; bill_id: string; amount: number; method: PaymentMethod; note: string | null; paid_at: number }>();
	return rows.results.map((r) => ({ id: r.id, billId: r.bill_id, amount: r.amount, method: r.method, note: r.note ?? '', paidAt: r.paid_at }));
}

/** Records money received against an invoice; the invoice is marked paid once the balance reaches zero. */
export async function recordPayment(env: Env, userId: string, billId: string, input: { amount: number; method: string; note: string }): Promise<{ paid: number; balance: number }> {
	await ensureTables(env);
	const bill = await env.DB.prepare("SELECT total, status, kind FROM bills WHERE id = ?1 AND user_id = ?2").bind(billId, userId).first<{ total: number; status: string; kind: string }>();
	if (!bill) throw new Error('Bill not found');
	if (bill.kind !== 'invoice') throw new Error('Payments go on invoices, not quotes.');
	if (bill.status === 'cancelled') throw new Error('This bill is cancelled.');
	const amount = toPaise(Number(input.amount));
	if (!(amount > 0)) throw new Error('Enter the amount received.');
	const before = (await env.DB.prepare('SELECT COALESCE(SUM(amount), 0) AS paid FROM bill_payments WHERE bill_id = ?1').bind(billId).first<{ paid: number }>())?.paid ?? 0;
	if (before + amount > bill.total) throw new Error(`That is more than the balance of ₹${((bill.total - before) / 100).toFixed(2)}.`);
	const method = PAYMENT_METHODS.find((m) => m === input.method) ?? 'other';
	const now = Date.now();
	await env.DB.prepare('INSERT INTO bill_payments (id, bill_id, user_id, amount, method, note, paid_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)')
		.bind(crypto.randomUUID(), billId, userId, amount, method, clean(input.note, 200), now)
		.run();
	const paid = before + amount;
	if (paid >= bill.total) await env.DB.prepare("UPDATE bills SET status = 'paid', paid_at = ?3 WHERE id = ?1 AND user_id = ?2").bind(billId, userId, now).run();
	return { paid, balance: bill.total - paid };
}

const toExpense = (r: Record<string, unknown>): Expense => ({
	id: String(r.id),
	date: String(r.date),
	vendor: String(r.vendor),
	vendorGstin: String(r.vendor_gstin ?? ''),
	category: (EXPENSE_CATEGORIES.find((c) => c === r.category) ?? 'Other') as ExpenseCategory,
	amount: Number(r.amount),
	gst: Number(r.gst),
	note: String(r.note ?? ''),
	receiptUrl: String(r.receipt_url ?? ''),
	createdAt: Number(r.created_at),
});

export async function addExpense(env: Env, userId: string, siteId: string, input: ExpenseInput): Promise<Expense> {
	await ensureTables(env);
	const vendor = clean(input.vendor, 120);
	if (!vendor) throw new Error('Who was it paid to?');
	const amount = toPaise(Number(input.amount));
	if (!(amount > 0) || amount > 10_000_000_000) throw new Error('Enter the amount paid.');
	const gst = Math.max(0, Math.min(amount, toPaise(Number(input.gst) || 0)));
	const vendorGstin = clean(input.vendorGstin, 15).toUpperCase();
	if (vendorGstin && !GSTIN.test(vendorGstin)) throw new Error("The vendor's GSTIN does not look right.");
	const date = DATE.test(input.date) ? input.date : todayIst();
	const category = EXPENSE_CATEGORIES.find((c) => c === input.category) ?? 'Other';
	const receiptUrl = /^https:\/\/[^\s]+$/.test(input.receiptUrl) ? input.receiptUrl.slice(0, 300) : '';
	const id = crypto.randomUUID();
	const now = Date.now();
	await env.DB.prepare(
		'INSERT INTO expenses (id, user_id, site_id, date, vendor, vendor_gstin, category, amount, gst, note, receipt_url, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)',
	)
		.bind(id, userId, siteId, date, vendor, vendorGstin, category, amount, gst, clean(input.note, 300), receiptUrl, now)
		.run();
	return { id, date, vendor, vendorGstin, category, amount, gst, note: clean(input.note, 300), receiptUrl, createdAt: now };
}

export async function listExpenses(env: Env, userId: string, siteId: string, month: string): Promise<Expense[]> {
	await ensureTables(env);
	const rows = await env.DB.prepare('SELECT * FROM expenses WHERE site_id = ?1 AND user_id = ?2 AND date LIKE ?3 ORDER BY date DESC, created_at DESC LIMIT 300')
		.bind(siteId, userId, `${month}%`)
		.all<Record<string, unknown>>();
	return rows.results.map(toExpense);
}

export async function deleteExpense(env: Env, userId: string, id: string): Promise<void> {
	await ensureTables(env);
	await env.DB.prepare('DELETE FROM expenses WHERE id = ?1 AND user_id = ?2').bind(id, userId).run();
}

/** Reads a purchase bill or receipt from a photo: who, when, how much and the GST on it. */
export async function readReceipt(env: Env, bytes: Uint8Array, mime: string): Promise<Partial<ExpenseInput>> {
	let binary = '';
	for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
	const runner = env.AI as unknown as {
		run(model: string, input: { messages: Array<{ role: string; content: string | Array<Record<string, unknown>> }>; max_tokens: number; temperature: number }): Promise<{ response?: unknown } | string>;
	};
	const prompt = `Read this Indian purchase bill, invoice or receipt. Answer with one JSON object only:
{"vendor": "seller name", "vendorGstin": "15-character GSTIN or empty", "date": "YYYY-MM-DD or empty", "amount": grand total in rupees as a number, "gst": total GST (CGST+SGST+IGST) in rupees as a number or 0, "category": one of ${EXPENSE_CATEGORIES.map((c) => `"${c}"`).join(', ')}, "note": "what was bought, under 12 words"}
Copy numbers exactly as printed. If a value is not printed, leave it empty or 0.`;
	for (const model of ['@cf/meta/llama-4-scout-17b-16e-instruct', '@cf/google/gemma-3-12b-it']) {
		try {
			const out = await runner.run(model, {
				messages: [{ role: 'user', content: [{ type: 'text', text: prompt }, { type: 'image_url', image_url: { url: `data:${mime};base64,${btoa(binary)}` } }] }],
				max_tokens: 400,
				temperature: 0,
			});
			const text = typeof out === 'string' ? out : typeof out.response === 'string' ? out.response : JSON.stringify(out.response ?? '');
			const raw = parseJsonObject(text);
			if (!raw) continue;
			const num = (v: unknown) => (typeof v === 'number' ? v : Number(String(v ?? '').replace(/[^\d.]/g, '')) || 0);
			const gstin = clean(raw.vendorGstin, 15).toUpperCase();
			return {
				vendor: clean(raw.vendor, 120),
				vendorGstin: GSTIN.test(gstin) ? gstin : '',
				date: DATE.test(clean(raw.date, 10)) ? clean(raw.date, 10) : '',
				amount: num(raw.amount),
				gst: num(raw.gst),
				category: EXPENSE_CATEGORIES.find((c) => c === raw.category) ?? 'Other',
				note: clean(raw.note, 120),
			};
		} catch (error) {
			console.error(`Receipt reading with ${model} failed`, error instanceof Error ? error.message : error);
		}
	}
	throw new Error('Arjun could not read that receipt. Type the details instead.');
}

function addTo<K>(map: Map<K, number>, key: K, value: number) {
	map.set(key, (map.get(key) ?? 0) + value);
}

/** The month at a glance: sales and GST, money in, expenses and input credit, what is owed and overdue. */
export async function monthSummary(env: Env, userId: string, siteId: string, month: string): Promise<MonthSummary> {
	await ensureTables(env);
	const start = Date.parse(`${month}-01T00:00:00+05:30`);
	const end = Date.parse(`${nextMonth(month)}-01T00:00:00+05:30`);
	const [inMonth, unpaid] = await Promise.all([invoicesBetween(env, userId, siteId, start, end), unpaidInvoices(env, userId, siteId)]);
	const paid = await paidByBill(env, userId, [...new Set([...inMonth, ...unpaid].map((b) => b.id))]);
	const balanceOf = (b: Bill) => (b.status === 'paid' ? 0 : Math.max(0, b.total - (paid.get(b.id) ?? 0)));

	const sales = { invoices: inMonth.length, taxable: 0, cgst: 0, sgst: 0, igst: 0, total: 0 };
	const byRate = new Map<number, { taxable: number; tax: number }>();
	const customers = new Map<string, number>();
	for (const b of inMonth) {
		sales.taxable += b.subtotal;
		sales.total += b.total;
		if (b.sameState) {
			sales.cgst += Math.floor(b.tax / 2);
			sales.sgst += b.tax - Math.floor(b.tax / 2);
		} else sales.igst += b.tax;
		for (const item of b.items) {
			const row = byRate.get(item.gst) ?? { taxable: 0, tax: 0 };
			row.taxable += item.taxable;
			row.tax += item.tax;
			byRate.set(item.gst, row);
		}
		addTo(customers, b.customerName, b.total);
	}

	const [paymentsInMonth, expenseRows, sixMonths] = await Promise.all([
		env.DB.prepare('SELECT COALESCE(SUM(p.amount), 0) AS n FROM bill_payments p JOIN bills b ON b.id = p.bill_id WHERE p.user_id = ?1 AND b.site_id = ?2 AND p.paid_at >= ?3 AND p.paid_at < ?4')
			.bind(userId, siteId, start, end)
			.first<{ n: number }>(),
		listExpenses(env, userId, siteId, month),
		env.DB.prepare("SELECT substr(date, 1, 7) AS m, SUM(amount) AS n FROM expenses WHERE site_id = ?1 AND user_id = ?2 AND date >= ?3 GROUP BY m")
			.bind(siteId, userId, `${lastMonths(month, 6)[0]}-01`)
			.all<{ m: string; n: number }>(),
	]);
	// Bills marked paid without recorded payments count as collected in the month they were marked.
	const markedPaid = inMonth.filter((b) => b.status === 'paid' && !paid.has(b.id) && b.paidAt && monthOf(b.paidAt) === month).reduce((s, b) => s + b.total, 0);

	const byCategory = new Map<string, number>();
	let itc = 0;
	for (const e of expenseRows) {
		addTo(byCategory, e.category, e.amount);
		if (e.vendorGstin) itc += e.gst;
	}
	const outputTax = sales.cgst + sales.sgst + sales.igst;
	const today = todayIst();
	const overdue = unpaid
		.filter((b) => balanceOf(b) > 0 && b.dueDate && b.dueDate < today)
		.map((b) => ({
			id: b.id,
			number: b.number,
			customer: b.customerName,
			phone: b.customerPhone,
			due: b.dueDate,
			balance: balanceOf(b),
			days: Math.round((Date.parse(today) - Date.parse(b.dueDate)) / 86400000),
		}))
		.sort((a, b) => b.days - a.days)
		.slice(0, 20);

	const months = lastMonths(month, 6);
	const salesPerMonth = await salesByMonth(env, userId, siteId, Date.parse(`${months[0]}-01T00:00:00+05:30`));
	const expensesByMonth = new Map(sixMonths.results.map((r) => [r.m, r.n]));

	return {
		month,
		sales,
		byRate: [...byRate.entries()].sort((a, b) => a[0] - b[0]).map(([rate, v]) => ({ rate, ...v })),
		collected: (paymentsInMonth?.n ?? 0) + markedPaid,
		expenses: {
			count: expenseRows.length,
			amount: expenseRows.reduce((s, e) => s + e.amount, 0),
			itc,
			byCategory: [...byCategory.entries()].sort((a, b) => b[1] - a[1]).map(([category, amount]) => ({ category, amount })),
		},
		gstPayable: Math.max(0, outputTax - itc),
		outstanding: unpaid.reduce((s, b) => s + balanceOf(b), 0),
		overdue,
		topCustomers: [...customers.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([name, total]) => ({ name, total })),
		lastSixMonths: months.map((m) => ({ month: m, sales: salesPerMonth.get(m) ?? 0, expenses: expensesByMonth.get(m) ?? 0 })),
	};
}

function nextMonth(month: string): string {
	const [y, m] = month.split('-').map(Number);
	return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
}

function lastMonths(month: string, count: number): string[] {
	const out: string[] = [];
	let [y, m] = month.split('-').map(Number);
	for (let i = 0; i < count; i++) {
		out.unshift(`${y}-${String(m).padStart(2, '0')}`);
		m -= 1;
		if (m === 0) {
			m = 12;
			y -= 1;
		}
	}
	return out;
}
