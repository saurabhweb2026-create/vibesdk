import { parseJsonObject, troopComplete } from './troopLlm';
import type { Brand } from './plan';
import type { SiteInfo } from './troopStore';

/**
 * Arjun keeps the books: GST invoices, quotes and payment reminders. Amounts are stored in paise
 * so every rupee adds up exactly; tax is worked out here, never trusted from the browser.
 */

/** GST rates after the September 2025 changes, plus the special rates for precious metals and stones. */
export const GST_RATES = [0, 0.25, 3, 5, 18, 40] as const;

export type BillKind = 'invoice' | 'quote';
export type BillStatus = 'unpaid' | 'paid' | 'cancelled';

/** The details printed on every bill and design. Shared by Arjun and Zoya. */
export interface BusinessContact {
	legalName: string;
	phone: string;
	email: string;
	address: string;
	/** The state the business is registered in; decides CGST and SGST against IGST. */
	state: string;
	gstin: string;
}

export interface BillItemInput {
	name: string;
	hsn: string;
	qty: number;
	/** Price of one unit before tax, in rupees. */
	rate: number;
	gst: number;
}

export interface BillItem extends BillItemInput {
	/** Quantity times rate, in paise. */
	taxable: number;
	tax: number;
}

export interface BillInput {
	kind: BillKind;
	customerName: string;
	customerPhone: string;
	customerAddress: string;
	customerGstin: string;
	/** Where the goods or services go; empty means the business's own state. */
	customerState: string;
	items: BillItemInput[];
	notes: string;
	/** Due date as YYYY-MM-DD, or empty. */
	dueDate: string;
}

export interface Bill extends Omit<BillInput, 'items'> {
	id: string;
	siteId: string;
	number: string;
	items: BillItem[];
	/** True when tax is split into CGST and SGST; false when it is IGST. */
	sameState: boolean;
	taxed: boolean;
	subtotal: number;
	tax: number;
	total: number;
	status: BillStatus;
	createdAt: number;
	paidAt: number | null;
	/** Lets the customer open the bill without signing in. */
	shareToken: string;
}

export interface PublicBill extends Bill {
	business: BusinessContact & { name: string; upiId: string };
}

export const INDIAN_STATES = [
	'Andaman and Nicobar Islands', 'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chandigarh', 'Chhattisgarh', 'Dadra and Nagar Haveli and Daman and Diu', 'Delhi', 'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jammu and Kashmir', 'Jharkhand', 'Karnataka', 'Kerala', 'Ladakh', 'Lakshadweep', 'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Puducherry', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal',
] as const;

const GSTIN = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
const EMPTY_CONTACT: BusinessContact = { legalName: '', phone: '', email: '', address: '', state: '', gstin: '' };

let tablesReady = false;

async function ensureTables(env: Env): Promise<void> {
	if (tablesReady) return;
	await env.DB.batch([
		env.DB.prepare(
			'CREATE TABLE IF NOT EXISTS business_contact (site_id TEXT PRIMARY KEY, user_id TEXT NOT NULL, legal_name TEXT, phone TEXT, email TEXT, address TEXT, state TEXT, gstin TEXT, updated_at INTEGER NOT NULL)',
		),
		env.DB.prepare(
			'CREATE TABLE IF NOT EXISTS bills (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, site_id TEXT NOT NULL, kind TEXT NOT NULL, number TEXT NOT NULL, content TEXT NOT NULL, total INTEGER NOT NULL, status TEXT NOT NULL, share_token TEXT NOT NULL UNIQUE, created_at INTEGER NOT NULL, paid_at INTEGER)',
		),
		env.DB.prepare('CREATE INDEX IF NOT EXISTS bills_site ON bills (site_id, created_at)'),
	]);
	tablesReady = true;
}

const clean = (value: unknown, max: number): string => String(value ?? '').trim().slice(0, max);

function cleanContact(input: Partial<BusinessContact>): BusinessContact {
	const gstin = clean(input.gstin, 15).toUpperCase();
	if (gstin && !GSTIN.test(gstin)) throw new Error('That GSTIN does not look right. It has 15 letters and numbers, like 27ABCDE1234F1Z5.');
	const state = clean(input.state, 60);
	return {
		legalName: clean(input.legalName, 120),
		phone: clean(input.phone, 20),
		email: clean(input.email, 120),
		address: clean(input.address, 300),
		state: (INDIAN_STATES as readonly string[]).includes(state) ? state : '',
		gstin,
	};
}

export async function getContact(env: Env, userId: string, siteId: string): Promise<BusinessContact> {
	await ensureTables(env);
	const row = await env.DB.prepare('SELECT legal_name, phone, email, address, state, gstin FROM business_contact WHERE site_id = ?1 AND user_id = ?2')
		.bind(siteId, userId)
		.first<{ legal_name: string | null; phone: string | null; email: string | null; address: string | null; state: string | null; gstin: string | null }>();
	if (!row) return { ...EMPTY_CONTACT };
	return { legalName: row.legal_name ?? '', phone: row.phone ?? '', email: row.email ?? '', address: row.address ?? '', state: row.state ?? '', gstin: row.gstin ?? '' };
}

export async function saveContact(env: Env, userId: string, siteId: string, input: Partial<BusinessContact>): Promise<BusinessContact> {
	await ensureTables(env);
	const c = cleanContact(input);
	await env.DB.prepare(
		`INSERT INTO business_contact (site_id, user_id, legal_name, phone, email, address, state, gstin, updated_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)
		 ON CONFLICT(site_id) DO UPDATE SET legal_name = ?3, phone = ?4, email = ?5, address = ?6, state = ?7, gstin = ?8, updated_at = ?9 WHERE user_id = ?2`,
	)
		.bind(siteId, userId, c.legalName, c.phone, c.email, c.address, c.state, c.gstin, Date.now())
		.run();
	return c;
}

/** Paise from rupees, rounded half up. */
const paise = (rupees: number): number => Math.round(rupees * 100 + Number.EPSILON);

function cleanItems(items: BillItemInput[], taxed: boolean): BillItem[] {
	const out: BillItem[] = [];
	for (const raw of items.slice(0, 50)) {
		const name = clean(raw.name, 160);
		const qty = Math.round(Number(raw.qty) * 1000) / 1000;
		const rate = Math.round(Number(raw.rate) * 100) / 100;
		if (!name || !(qty > 0) || !(rate >= 0) || qty > 1_000_000 || rate > 100_000_000) continue;
		const gst = taxed && (GST_RATES as readonly number[]).includes(Number(raw.gst)) ? Number(raw.gst) : 0;
		const taxable = paise(qty * rate);
		out.push({ name, hsn: clean(raw.hsn, 8).replace(/[^0-9]/g, ''), qty, rate, gst, taxable, tax: Math.round((taxable * gst) / 100) });
	}
	if (out.length === 0) throw new Error('Add at least one item with a quantity and a price.');
	return out;
}

/** The financial year label used in bill numbers, like 2026-27. India's year starts on 1 April. */
function financialYear(at: Date): string {
	const ist = new Date(at.getTime() + 5.5 * 60 * 60 * 1000);
	const year = ist.getUTCMonth() >= 3 ? ist.getUTCFullYear() : ist.getUTCFullYear() - 1;
	return `${year}-${String((year + 1) % 100).padStart(2, '0')}`;
}

function randomToken(): string {
	const bytes = crypto.getRandomValues(new Uint8Array(18));
	return btoa(String.fromCharCode(...bytes)).replace(/[+/=]/g, (c) => (c === '+' ? '-' : c === '/' ? '_' : ''));
}

interface BillRow {
	id: string;
	site_id: string;
	number: string;
	content: string;
	status: BillStatus;
	share_token: string;
	created_at: number;
	paid_at: number | null;
}

type StoredBill = Omit<Bill, 'id' | 'siteId' | 'number' | 'status' | 'shareToken' | 'createdAt' | 'paidAt'>;

const toBill = (row: BillRow): Bill => ({
	...(JSON.parse(row.content) as StoredBill),
	id: row.id,
	siteId: row.site_id,
	number: row.number,
	status: row.status,
	shareToken: row.share_token,
	createdAt: row.created_at,
	paidAt: row.paid_at,
});

export async function createBill(env: Env, userId: string, siteId: string, input: BillInput): Promise<Bill> {
	await ensureTables(env);
	const contact = await getContact(env, userId, siteId);
	const taxed = !!contact.gstin;
	const items = cleanItems(input.items, taxed);
	const customerState = (INDIAN_STATES as readonly string[]).includes(input.customerState) ? input.customerState : contact.state;
	const kind: BillKind = input.kind === 'quote' ? 'quote' : 'invoice';
	const customerGstin = clean(input.customerGstin, 15).toUpperCase();
	if (customerGstin && !GSTIN.test(customerGstin)) throw new Error("The customer's GSTIN does not look right.");
	const dueDate = /^\d{4}-\d{2}-\d{2}$/.test(input.dueDate) ? input.dueDate : '';

	const subtotal = items.reduce((sum, i) => sum + i.taxable, 0);
	const tax = items.reduce((sum, i) => sum + i.tax, 0);
	const stored: StoredBill = {
		kind,
		customerName: clean(input.customerName, 120) || 'Customer',
		customerPhone: clean(input.customerPhone, 20),
		customerAddress: clean(input.customerAddress, 300),
		customerGstin,
		customerState,
		items,
		notes: clean(input.notes, 500),
		dueDate,
		sameState: !customerState || !contact.state || customerState === contact.state,
		taxed,
		subtotal,
		tax,
		total: subtotal + tax,
	};

	const now = new Date();
	const prefix = `${kind === 'quote' ? 'QT' : 'INV'}/${financialYear(now)}/`;
	const last = await env.DB.prepare('SELECT number FROM bills WHERE site_id = ?1 AND number LIKE ?2 ORDER BY created_at DESC LIMIT 1')
		.bind(siteId, `${prefix}%`)
		.first<{ number: string }>();
	const next = (last ? Number(last.number.slice(prefix.length)) || 0 : 0) + 1;
	const row: BillRow = {
		id: crypto.randomUUID(),
		site_id: siteId,
		number: `${prefix}${String(next).padStart(4, '0')}`,
		content: JSON.stringify(stored),
		status: 'unpaid',
		share_token: randomToken(),
		created_at: now.getTime(),
		paid_at: null,
	};
	await env.DB.prepare('INSERT INTO bills (id, user_id, site_id, kind, number, content, total, status, share_token, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)')
		.bind(row.id, userId, siteId, kind, row.number, row.content, stored.total, row.status, row.share_token, row.created_at)
		.run();
	return toBill(row);
}

export async function listBills(env: Env, userId: string, siteId: string): Promise<Bill[]> {
	await ensureTables(env);
	const { results } = await env.DB.prepare('SELECT id, site_id, number, content, status, share_token, created_at, paid_at FROM bills WHERE site_id = ?1 AND user_id = ?2 ORDER BY created_at DESC LIMIT 200')
		.bind(siteId, userId)
		.all<BillRow>();
	return results.map(toBill);
}

const BILL_COLUMNS = 'id, site_id, number, content, status, share_token, created_at, paid_at';

/** Invoices made between two moments (milliseconds), not cancelled. Uses the site and date index. */
export async function invoicesBetween(env: Env, userId: string, siteId: string, from: number, to: number): Promise<Bill[]> {
	await ensureTables(env);
	const { results } = await env.DB.prepare(`SELECT ${BILL_COLUMNS} FROM bills WHERE site_id = ?1 AND user_id = ?2 AND kind = 'invoice' AND status != 'cancelled' AND created_at >= ?3 AND created_at < ?4 ORDER BY created_at`)
		.bind(siteId, userId, from, to)
		.all<BillRow>();
	return results.map(toBill);
}

/** Every invoice not yet marked paid, oldest first. */
export async function unpaidInvoices(env: Env, userId: string, siteId: string): Promise<Bill[]> {
	await ensureTables(env);
	const { results } = await env.DB.prepare(`SELECT ${BILL_COLUMNS} FROM bills WHERE site_id = ?1 AND user_id = ?2 AND kind = 'invoice' AND status = 'unpaid' ORDER BY created_at LIMIT 2000`)
		.bind(siteId, userId)
		.all<BillRow>();
	return results.map(toBill);
}

/** Sales per month (India time) since a moment, summed in the database. */
export async function salesByMonth(env: Env, userId: string, siteId: string, from: number): Promise<Map<string, number>> {
	await ensureTables(env);
	const { results } = await env.DB.prepare(
		"SELECT strftime('%Y-%m', created_at / 1000 + 19800, 'unixepoch') AS m, SUM(total) AS n FROM bills WHERE site_id = ?1 AND user_id = ?2 AND kind = 'invoice' AND status != 'cancelled' AND created_at >= ?3 GROUP BY m",
	)
		.bind(siteId, userId, from)
		.all<{ m: string; n: number }>();
	return new Map(results.map((r) => [r.m, r.n]));
}

export async function setBillStatus(env: Env, userId: string, id: string, status: BillStatus): Promise<void> {
	await ensureTables(env);
	await env.DB.prepare('UPDATE bills SET status = ?3, paid_at = ?4 WHERE id = ?1 AND user_id = ?2')
		.bind(id, userId, status, status === 'paid' ? Date.now() : null)
		.run();
}

/** A bill as the customer sees it, with the business details printed on it. */
export async function getPublicBill(env: Env, token: string, loadBrand: (siteId: string, userId: string) => Promise<{ name: string; upiId: string }>): Promise<PublicBill | null> {
	if (!/^[A-Za-z0-9_-]{16,40}$/.test(token)) return null;
	await ensureTables(env);
	const row = await env.DB.prepare('SELECT id, user_id, site_id, number, content, status, share_token, created_at, paid_at FROM bills WHERE share_token = ?1')
		.bind(token)
		.first<BillRow & { user_id: string }>();
	if (!row || row.status === 'cancelled') return null;
	const contact = await getContact(env, row.user_id, row.site_id);
	const { name, upiId } = await loadBrand(row.site_id, row.user_id);
	return { ...toBill(row), business: { ...contact, name, upiId } };
}

/** Arjun fills in a bill from one line like "Ramesh, 2 cakes at 850, delivery 100". */
export async function draftBill(env: Env, site: SiteInfo, brand: Brand | null, said: string): Promise<Pick<BillInput, 'customerName' | 'customerPhone' | 'customerState' | 'items' | 'notes' | 'kind'>> {
	const products = (brand?.products ?? []).slice(0, 30).map((p) => `${p.name}: ${p.price}`).join('\n');
	const answer = await troopComplete(
		env,
		[
			{
				role: 'system',
				content: `You are Arjun, who makes bills for a small Indian business. Turn what the owner says into a bill. Reply with JSON only:
{"kind": "invoice" or "quote" (quote only if they say quote, estimate or quotation), "customerName": string, "customerPhone": string (digits, or empty), "customerState": the Indian state the customer is in if they say it, spelled in full, or empty, "items": [{"name": string, "qty": number, "rate": number (price of ONE unit in rupees before tax), "gst": one of ${GST_RATES.join(', ')} (use 18 for most services, 5 for most food and everyday goods, 0 if they say no GST)}], "notes": string (anything else they said, or empty)}
If they give a total for several units, divide to get the unit rate. Use the business's own prices when they name a product without a price. Owners may write in Hindi or Hinglish. Never invent items. Put only real notes in "notes", not the customer's state.`,
			},
			{ role: 'user', content: `Business: ${site.title}\nTheir products and prices:\n${products || 'not known'}\n\nOwner says: ${said.slice(0, 600)}` },
		],
		{ maxTokens: 600, temperature: 0.1 },
	);
	const raw = parseJsonObject(answer);
	if (!raw) throw new Error('Arjun did not understand that. Please say the customer, the items and the prices.');
	const items = Array.isArray(raw.items) ? (raw.items as Array<Record<string, unknown>>) : [];
	return {
		kind: raw.kind === 'quote' ? 'quote' : 'invoice',
		customerName: clean(raw.customerName, 120),
		customerPhone: clean(raw.customerPhone, 20).replace(/[^\d+]/g, ''),
		customerState: (INDIAN_STATES as readonly string[]).find((st) => st.toLowerCase() === clean(raw.customerState, 60).toLowerCase()) ?? '',
		items: items.slice(0, 50).map((i) => ({ name: clean(i.name, 160), hsn: '', qty: Number(i.qty) || 1, rate: Number(i.rate) || 0, gst: (GST_RATES as readonly number[]).includes(Number(i.gst)) ? Number(i.gst) : 18 })),
		notes: clean(raw.notes, 500),
	};
}
