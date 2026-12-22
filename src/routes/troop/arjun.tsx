import { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { ChartLineUpIcon, FilePlusIcon, FileTextIcon, ReceiptIcon, WalletIcon } from '@phosphor-icons/react';
import { apiClient, type AccountsData, type Bill, type BillInput, type BillItemInput, type BillKind, type BooksData, type BusinessContact, type ExpenseInput, type PaymentMethod } from '@/lib/api-client';
import { UploadSourceRow } from '@/components/upload-sources';
import { formatPaise } from '@/lib/money';
import { BillSheet } from '@/components/bill-sheet';
import { ContactStep, INDIAN_STATES as STATES } from './contact-step';
import { BTN_PRIMARY, FIELD_LABEL, INPUT, PANEL, TroopHeader, useStartTool, useTroopSites } from './troop-shared';
import { BusinessSelect, Dark, InkButton, LIGHT_CARD, StepCard, TEAM_INK, ToolPicker, TroopPage, type ToolChoice } from './troop-layout';

const BLUE = '#38bdf8';
const INK = TEAM_INK.arjun;

/** GST rates after the September 2025 changes, plus the special rates for gold and diamonds. */
const GST_RATES = [0, 0.25, 3, 5, 18, 40];

type Tool = 'invoice' | 'quote' | 'bills' | 'expenses' | 'books';
const TOOLS: Array<ToolChoice<Tool>> = [
	{ id: 'invoice', label: 'New bill', line: 'Say it in one line', Icon: ReceiptIcon },
	{ id: 'quote', label: 'New quote', line: 'Prices before the work', Icon: FilePlusIcon },
	{ id: 'bills', label: 'My bills', line: 'Who has paid, who has not', Icon: FileTextIcon },
	{ id: 'expenses', label: 'Expenses', line: 'Snap a receipt', Icon: WalletIcon },
	{ id: 'books', label: 'GST and profit', line: 'This month at a glance', Icon: ChartLineUpIcon },
];
const TOOL_IDS = TOOLS.map((t) => t.id);

const METHODS: Array<{ id: PaymentMethod; label: string }> = [
	{ id: 'upi', label: 'UPI' },
	{ id: 'cash', label: 'Cash' },
	{ id: 'bank', label: 'Bank transfer' },
	{ id: 'card', label: 'Card' },
	{ id: 'other', label: 'Other' },
];

const thisMonth = (): string => new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 7);
const monthLabel = (m: string): string => new Date(`${m}-01T00:00:00`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
const shortMonth = (m: string): string => new Date(`${m}-01T00:00:00`).toLocaleDateString('en-IN', { month: 'short' });

const EMPTY_ITEM: BillItemInput = { name: '', hsn: '', qty: 1, rate: 0, gst: 18 };
const emptyBill = (kind: BillKind): BillInput => ({ kind, customerName: '', customerPhone: '', customerAddress: '', customerGstin: '', customerState: '', items: [{ ...EMPTY_ITEM }], notes: '', dueDate: '' });

/** Indian numbers get the 91 country code for WhatsApp links. */
const waNumber = (phone: string): string => {
	const digits = phone.replace(/\D/g, '');
	return digits.length === 10 ? `91${digits}` : digits;
};

const billLink = (bill: Bill) => `${window.location.origin}/bill/${bill.shareToken}`;

function whatsAppText(bill: Bill, business: string, reminder: boolean, balance = bill.total): string {
	const what = bill.kind === 'quote' ? `quotation ${bill.number}` : `bill ${bill.number}`;
	return reminder
		? `Hi ${bill.customerName}, this is ${business}. A gentle reminder about ${what}: ${formatPaise(balance)} is still due${balance < bill.total ? ` of ${formatPaise(bill.total)}` : ''}. You can see it and pay here: ${billLink(bill)}\nThank you!`
		: `Hi ${bill.customerName}, here is your ${what} from ${business} for ${formatPaise(bill.total)}: ${billLink(bill)}\nThank you!`;
}

function openWhatsApp(bill: Bill, business: string, reminder: boolean, balance = bill.total) {
	const text = encodeURIComponent(whatsAppText(bill, business, reminder, balance));
	const to = waNumber(bill.customerPhone);
	window.open(to ? `https://wa.me/${to}?text=${text}` : `https://wa.me/?text=${text}`, '_blank', 'noopener');
}

/** The same sums the server does, so the owner sees the total before saving. */
function preview(items: BillItemInput[], taxed: boolean) {
	let subtotal = 0;
	let tax = 0;
	for (const i of items) {
		if (!i.name.trim() || !(i.qty > 0) || !(i.rate >= 0)) continue;
		const taxable = Math.round(i.qty * i.rate * 100 + Number.EPSILON);
		subtotal += taxable;
		if (taxed) tax += Math.round((taxable * i.gst) / 100);
	}
	return { subtotal, tax, total: subtotal + tax };
}

function BillMaker({ appId, kind, contact, onMade, spoken = '' }: { appId: string; kind: BillKind; contact: BusinessContact; onMade: (bill: Bill) => void; spoken?: string }) {
	const [bill, setBill] = useState<BillInput>(() => emptyBill(kind));
	const [said, setSaid] = useState(spoken);
	const [more, setMore] = useState(false);
	const [busy, setBusy] = useState('');
	const taxed = !!contact.gstin;
	const sums = useMemo(() => preview(bill.items, taxed), [bill.items, taxed]);
	useEffect(() => setBill((b) => ({ ...b, kind })), [kind]);

	const setItem = (i: number, patch: Partial<BillItemInput>) => setBill((b) => ({ ...b, items: b.items.map((it, j) => (j === i ? { ...it, ...patch } : it)) }));

	const fill = async () => {
		if (said.trim().length < 3) return;
		setBusy('fill');
		try {
			const res = await apiClient.draftBill(appId, said);
			if (res.data) {
				const d = res.data;
				setBill((b) => ({ ...b, kind: d.kind, customerName: d.customerName || b.customerName, customerPhone: d.customerPhone || b.customerPhone, customerState: d.customerState || b.customerState, notes: d.notes || b.notes, items: d.items.length ? d.items : b.items }));
				if (d.customerState) setMore(true);
				toast.success('Arjun filled it in. Check it, then make the bill.');
			}
		} catch {
			// the API client already shows the reason
		}
		setBusy('');
	};

	const make = async () => {
		setBusy('make');
		try {
			const res = await apiClient.createBill(appId, bill);
			if (res.data) {
				onMade(res.data);
				setBill(emptyBill(kind));
				setSaid('');
			}
		} catch {
			// the API client already shows the reason
		}
		setBusy('');
	};

	const word = kind === 'quote' ? 'quote' : 'bill';
	return (
		<div className={PANEL}>
			<div className="text-lg font-medium tracking-[-0.02em] text-white">{kind === 'quote' ? 'Make a quote' : 'Make a bill'}</div>
			<p className="mt-1 text-[14px] text-white/60">Say it in one line, or fill it in yourself.</p>
			<form
				className="mt-3 flex flex-col gap-2 sm:flex-row"
				onSubmit={(e) => {
					e.preventDefault();
					void fill();
				}}
			>
				<input value={said} onChange={(e) => setSaid(e.target.value)} placeholder={kind === 'quote' ? 'Sharma ji, website design 15000, 1 year hosting 3000' : 'Ramesh 98765 43210, 2 chocolate cakes at 850, delivery 100'} className={`${INPUT} min-w-0 flex-1`} />
				<button type="submit" disabled={busy !== '' || said.trim().length < 3} className="shrink-0 rounded-full px-5 py-2 text-sm font-semibold text-black disabled:opacity-50" style={{ background: BLUE }}>
					{busy === 'fill' ? 'Filling…' : 'Fill it in'}
				</button>
			</form>

			<div className="mt-5 grid gap-3 sm:grid-cols-2">
				<label>
					<span className={FIELD_LABEL}>Customer name</span>
					<input className={INPUT} value={bill.customerName} onChange={(e) => setBill({ ...bill, customerName: e.target.value })} />
				</label>
				<label>
					<span className={FIELD_LABEL}>Customer WhatsApp number</span>
					<input className={INPUT} value={bill.customerPhone} onChange={(e) => setBill({ ...bill, customerPhone: e.target.value })} inputMode="tel" />
				</label>
			</div>
			<button type="button" onClick={() => setMore((m) => !m)} className="mt-2 text-[13px] text-white/55 underline">
				{more ? 'Fewer details' : 'Add address, GSTIN, state or due date'}
			</button>
			{more && (
				<div className="mt-3 grid gap-3 sm:grid-cols-2">
					<label className="sm:col-span-2">
						<span className={FIELD_LABEL}>Customer address</span>
						<textarea className={INPUT} rows={2} value={bill.customerAddress} onChange={(e) => setBill({ ...bill, customerAddress: e.target.value })} />
					</label>
					{taxed && (
						<>
							<label>
								<span className={FIELD_LABEL}>Customer GSTIN (for business customers)</span>
								<input className={INPUT} value={bill.customerGstin} onChange={(e) => setBill({ ...bill, customerGstin: e.target.value.toUpperCase() })} maxLength={15} />
							</label>
							<label>
								<span className={FIELD_LABEL}>Customer's state (place of supply)</span>
								<select className={INPUT} value={bill.customerState} onChange={(e) => setBill({ ...bill, customerState: e.target.value })}>
									<option value="">Same as mine ({contact.state || 'not set'})</option>
									{STATES.map((s) => (
										<option key={s}>{s}</option>
									))}
								</select>
							</label>
						</>
					)}
					{kind === 'invoice' && (
						<label>
							<span className={FIELD_LABEL}>Pay by (optional)</span>
							<input type="date" className={INPUT} value={bill.dueDate} onChange={(e) => setBill({ ...bill, dueDate: e.target.value })} />
						</label>
					)}
				</div>
			)}

			<div className="mt-5 space-y-2">
				<div className={`hidden gap-2 text-[12px] text-white/50 sm:grid ${taxed ? 'sm:grid-cols-[1fr_70px_64px_100px_84px_28px]' : 'sm:grid-cols-[1fr_64px_100px_28px]'}`}>
					<span>Item</span>
					{taxed && <span>HSN/SAC</span>}
					<span>Qty</span>
					<span>Price each (₹)</span>
					{taxed && <span>GST</span>}
					<span />
				</div>
				{bill.items.map((item, i) => (
					<div key={i} className={`grid grid-cols-2 gap-2 ${taxed ? 'sm:grid-cols-[1fr_70px_64px_100px_84px_28px]' : 'sm:grid-cols-[1fr_64px_100px_28px]'}`}>
						<input className={`${INPUT} col-span-2 sm:col-span-1`} value={item.name} onChange={(e) => setItem(i, { name: e.target.value })} placeholder="Item or service" aria-label="Item" />
						{taxed && <input className={INPUT} value={item.hsn} onChange={(e) => setItem(i, { hsn: e.target.value.replace(/\D/g, '').slice(0, 8) })} placeholder="HSN" aria-label="HSN or SAC code" inputMode="numeric" />}
						<input className={INPUT} type="number" min={0} step="any" value={item.qty} onChange={(e) => setItem(i, { qty: Number(e.target.value) })} aria-label="Quantity" />
						<input className={INPUT} type="number" min={0} step="any" value={item.rate} onChange={(e) => setItem(i, { rate: Number(e.target.value) })} aria-label="Price each" />
						{taxed && (
							<select className={INPUT} value={item.gst} onChange={(e) => setItem(i, { gst: Number(e.target.value) })} aria-label="GST rate">
								{GST_RATES.map((r) => (
									<option key={r} value={r}>
										{r}%
									</option>
								))}
							</select>
						)}
						<button type="button" onClick={() => setBill((b) => ({ ...b, items: b.items.length > 1 ? b.items.filter((_, j) => j !== i) : [{ ...EMPTY_ITEM }] }))} className="text-white/45 hover:text-white" aria-label="Remove item">
							×
						</button>
					</div>
				))}
				<button type="button" onClick={() => setBill((b) => ({ ...b, items: [...b.items, { ...EMPTY_ITEM }] }))} className="text-[13px] text-white/70 underline">
					Add another item
				</button>
			</div>

			<label className="mt-4 block">
				<span className={FIELD_LABEL}>Note on the {word} (optional)</span>
				<input className={INPUT} value={bill.notes} onChange={(e) => setBill({ ...bill, notes: e.target.value })} placeholder="Thank you for your order" />
			</label>

			<div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4">
				<div className="text-sm text-white/70">
					{taxed && <span className="mr-3">Tax {formatPaise(sums.tax)}</span>}
					<span className="text-lg font-semibold text-white">Total {formatPaise(sums.total)}</span>
				</div>
				<button type="button" disabled={busy !== '' || sums.subtotal === 0} onClick={() => void make()} className={BTN_PRIMARY}>
					{busy === 'make' ? 'Making…' : `Make the ${word}`}
				</button>
			</div>
			{!taxed && <p className="mt-2 text-[12.5px] text-white/45">No GSTIN saved, so this is a plain bill without GST. Add your GSTIN in step 2 for tax invoices.</p>}
		</div>
	);
}

function BillActions({ bill, business, paid, onStatus, onPaid }: { bill: Bill; business: string; paid: number; onStatus: (status: Bill['status']) => void; onPaid: () => void }) {
	const balance = bill.status === 'paid' ? 0 : Math.max(0, bill.total - paid);
	const [paying, setPaying] = useState(false);
	const [amount, setAmount] = useState(String(balance / 100));
	const [method, setMethod] = useState<PaymentMethod>('upi');
	const [busy, setBusy] = useState(false);

	const record = async () => {
		setBusy(true);
		try {
			const res = await apiClient.addBillPayment(bill.id, { amount: Number(amount), method, note: '' });
			if (res.data) {
				toast.success(res.data.balance === 0 ? 'Fully paid' : `${formatPaise(res.data.balance)} still due`);
				setPaying(false);
				onPaid();
			}
		} catch {
			// the API client already shows the reason
		}
		setBusy(false);
	};

	return (
		<div>
			<div className="flex flex-wrap gap-2">
				<button type="button" onClick={() => openWhatsApp(bill, business, false)} className="rounded-full px-4 py-1.5 text-[13px] font-semibold text-black" style={{ background: '#22c55e' }}>
					Send on WhatsApp
				</button>
				{bill.kind === 'invoice' && balance > 0 && bill.status !== 'cancelled' && (
					<>
						<button type="button" onClick={() => openWhatsApp(bill, business, true, balance)} className="rounded-full border border-white/20 px-4 py-1.5 text-[13px] text-white">
							Send a reminder
						</button>
						<button
							type="button"
							onClick={() => {
								setAmount(String(balance / 100));
								setPaying((v) => !v);
							}}
							className="rounded-full border border-white/20 px-4 py-1.5 text-[13px] text-white"
						>
							Record a payment
						</button>
					</>
				)}
				<a href={`/bill/${bill.shareToken}`} target="_blank" rel="noopener" className="rounded-full border border-white/20 px-4 py-1.5 text-[13px] text-white">
					Open, print or PDF
				</a>
				{bill.kind === 'invoice' && paid === 0 && (
					<button type="button" onClick={() => onStatus(bill.status === 'paid' ? 'unpaid' : 'paid')} className="rounded-full border border-white/20 px-4 py-1.5 text-[13px] text-white">
						{bill.status === 'paid' ? 'Mark as not paid' : 'Mark as fully paid'}
					</button>
				)}
				{bill.status !== 'cancelled' && (
					<button type="button" onClick={() => window.confirm(`Cancel ${bill.number}? The link stops working.`) && onStatus('cancelled')} className="px-2 py-1.5 text-[13px] text-white/50 underline">
						Cancel it
					</button>
				)}
			</div>
			{paying && (
				<div className="mt-3 flex flex-wrap items-end gap-2 rounded-xl border border-white/10 bg-white/[0.03] p-3">
					<label className="text-[12px] text-white/60">
						Amount received (₹)
						<input type="number" min={0} step="any" value={amount} onChange={(e) => setAmount(e.target.value)} className={`${INPUT} mt-1 w-36`} />
					</label>
					<label className="text-[12px] text-white/60">
						How
						<select value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod)} className={`${INPUT} mt-1 w-40`}>
							{METHODS.map((m) => (
								<option key={m.id} value={m.id}>
									{m.label}
								</option>
							))}
						</select>
					</label>
					<button type="button" disabled={busy || !(Number(amount) > 0)} onClick={() => void record()} className={BTN_PRIMARY}>
						{busy ? 'Saving…' : 'Save payment'}
					</button>
				</div>
			)}
		</div>
	);
}

const EMPTY_EXPENSE: ExpenseInput = { date: '', vendor: '', vendorGstin: '', category: 'Stock and materials', amount: 0, gst: 0, note: '', receiptUrl: '' };

/** Expenses for the month: snap a receipt or type it, with the GST that can be claimed back. */
function ExpensesPanel({ appId, books, month, onMonth, reload }: { appId: string; books: BooksData | null; month: string; onMonth: (m: string) => void; reload: () => Promise<void> }) {
	const [form, setForm] = useState<ExpenseInput>({ ...EMPTY_EXPENSE });
	const [busy, setBusy] = useState('');

	const scan = async (file: File) => {
		setBusy('scan');
		try {
			const res = await apiClient.readReceipt(appId, file);
			if (res.data) {
				setForm({ ...EMPTY_EXPENSE, ...res.data, amount: Number(res.data.amount) || 0, gst: Number(res.data.gst) || 0, date: res.data.date || new Date().toISOString().slice(0, 10) } as ExpenseInput);
				toast.success('Arjun read the receipt. Check it and save.');
			}
		} catch {
			// the API client already shows the reason
		}
		setBusy('');
	};

	const save = async () => {
		setBusy('save');
		try {
			await apiClient.addExpense(appId, { ...form, date: form.date || new Date().toISOString().slice(0, 10) });
			setForm({ ...EMPTY_EXPENSE });
			toast.success('Expense saved');
			await reload();
		} catch {
			// the API client already shows the reason
		}
		setBusy('');
	};

	const remove = async (id: string) => {
		if (!window.confirm('Delete this expense?')) return;
		try {
			await apiClient.deleteExpense(id);
			await reload();
		} catch {
			// the API client already shows the reason
		}
	};

	return (
		<div className={PANEL}>
			<div className="flex flex-wrap items-center justify-between gap-3">
				<div>
					<div className="text-lg font-medium text-white">Expenses</div>
					<p className="mt-1 text-[14px] text-white/60">Snap a purchase bill and Arjun fills it in. GST on bills with the seller's GSTIN counts as input credit.</p>
				</div>
				<input type="month" value={month} onChange={(e) => e.target.value && onMonth(e.target.value)} className={`${INPUT} w-auto`} aria-label="Month" />
			</div>
			<div className="mt-4 rounded-2xl border border-dashed border-white/20 p-4 text-center">
				<UploadSourceRow rules={{ accept: ['image/jpeg', 'image/png', 'image/webp'], maxBytes: 6 * 1024 * 1024, multiple: false }} onFiles={(files) => void scan(files[0])} disabled={busy !== ''} />
				{busy === 'scan' && <p className="mt-2 text-[13px] text-white/60">Arjun is reading the receipt…</p>}
			</div>
			<div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
				<label className="text-[12px] text-white/60">
					Paid to
					<input className={`${INPUT} mt-1`} value={form.vendor} onChange={(e) => setForm({ ...form, vendor: e.target.value })} placeholder="Shop or person" />
				</label>
				<label className="text-[12px] text-white/60">
					Date
					<input type="date" className={`${INPUT} mt-1`} value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
				</label>
				<label className="text-[12px] text-white/60">
					Total paid (₹)
					<input type="number" min={0} step="any" className={`${INPUT} mt-1`} value={form.amount || ''} onChange={(e) => setForm({ ...form, amount: Number(e.target.value) })} />
				</label>
				<label className="text-[12px] text-white/60">
					GST in it (₹)
					<input type="number" min={0} step="any" className={`${INPUT} mt-1`} value={form.gst || ''} onChange={(e) => setForm({ ...form, gst: Number(e.target.value) })} />
				</label>
				<label className="text-[12px] text-white/60">
					Type
					<select className={`${INPUT} mt-1`} value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
						{(books?.categories ?? [EMPTY_EXPENSE.category]).map((c) => (
							<option key={c} value={c}>
								{c}
							</option>
						))}
					</select>
				</label>
				<label className="text-[12px] text-white/60">
					Seller's GSTIN (for credit)
					<input className={`${INPUT} mt-1`} value={form.vendorGstin} onChange={(e) => setForm({ ...form, vendorGstin: e.target.value.toUpperCase() })} maxLength={15} />
				</label>
				<label className="text-[12px] text-white/60 sm:col-span-2">
					What for
					<input className={`${INPUT} mt-1`} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder="Flour and sugar for the week" />
				</label>
			</div>
			<div className="mt-3 flex items-center gap-3">
				<button type="button" disabled={busy !== '' || !form.vendor.trim() || !(form.amount > 0)} onClick={() => void save()} className={BTN_PRIMARY}>
					{busy === 'save' ? 'Saving…' : 'Save expense'}
				</button>
				{form.receiptUrl && (
					<a href={form.receiptUrl} target="_blank" rel="noopener noreferrer" className="text-[13px] text-white/60 underline">
						See the receipt
					</a>
				)}
			</div>

			<div className="mt-6 text-[13px] font-semibold uppercase tracking-[0.12em] text-white/45">{monthLabel(month)}</div>
			{!books ? (
				<p className="mt-2 text-sm text-white/50">Loading…</p>
			) : books.expenses.length === 0 ? (
				<p className="mt-2 text-sm text-white/55">No expenses this month yet.</p>
			) : (
				<div className="mt-2 divide-y divide-white/10">
					{books.expenses.map((e) => (
						<div key={e.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
							<div className="min-w-0">
								<div className="truncate text-white">
									{e.vendor} <span className="text-white/45">· {e.category}</span>
								</div>
								<div className="text-[12px] text-white/50">
									{new Date(`${e.date}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
									{e.gst > 0 && ` · GST ${formatPaise(e.gst)}${e.vendorGstin ? ' (credit)' : ''}`}
									{e.receiptUrl && (
										<>
											{' · '}
											<a href={e.receiptUrl} target="_blank" rel="noopener noreferrer" className="underline">
												receipt
											</a>
										</>
									)}
								</div>
							</div>
							<div className="flex shrink-0 items-center gap-3">
								<span className="font-medium text-white">{formatPaise(e.amount)}</span>
								<button type="button" onClick={() => void remove(e.id)} className="text-white/40 hover:text-red-300" aria-label="Delete expense">
									×
								</button>
							</div>
						</div>
					))}
				</div>
			)}
		</div>
	);
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: string }) {
	return (
		<div className="rounded-2xl border border-white/10 bg-white/[0.03] p-3">
			<div className="text-[12px] text-white/50">{label}</div>
			<div className="mt-1 text-xl font-semibold" style={{ color: tone ?? '#ffffff' }}>
				{value}
			</div>
		</div>
	);
}

/** Bars for sales against expenses over six months, drawn in SVG so they print and scale. */
function SixMonths({ rows }: { rows: BooksData['summary']['lastSixMonths'] }) {
	const max = Math.max(1, ...rows.flatMap((r) => [r.sales, r.expenses]));
	return (
		<svg viewBox="0 0 600 180" className="w-full" role="img" aria-label="Sales and expenses for six months">
			{rows.map((r, i) => {
				const x = 30 + i * 95;
				const sh = (r.sales / max) * 130;
				const eh = (r.expenses / max) * 130;
				return (
					<g key={r.month}>
						<rect x={x} y={150 - sh} width={30} height={sh} rx={4} fill={BLUE} />
						<rect x={x + 34} y={150 - eh} width={30} height={eh} rx={4} fill="#f59e0b" />
						<text x={x + 32} y={170} textAnchor="middle" fontSize={12} fill="rgba(255,255,255,0.55)">
							{shortMonth(r.month)}
						</text>
					</g>
				);
			})}
		</svg>
	);
}

function csvCell(v: string | number): string {
	const s = String(v);
	return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** The month's GST and profit, with a CSV the accountant can use for GSTR-1 and GSTR-3B. */
function BooksPanel({ books, month, onMonth, bills, business }: { books: BooksData | null; month: string; onMonth: (m: string) => void; bills: Bill[]; business: string }) {
	const exportCsv = () => {
		if (!books) return;
		const rupees = (p: number) => (p / 100).toFixed(2);
		const rows: Array<Array<string | number>> = [['Invoice', 'Date', 'Customer', 'Customer GSTIN', 'Place of supply', 'Taxable value', 'CGST', 'SGST', 'IGST', 'Total', 'Status']];
		for (const b of bills.filter((x) => x.kind === 'invoice' && x.status !== 'cancelled' && new Date(x.createdAt + 5.5 * 3600 * 1000).toISOString().slice(0, 7) === month)) {
			const half = Math.floor(b.tax / 2);
			rows.push([b.number, new Date(b.createdAt).toLocaleDateString('en-IN'), b.customerName, b.customerGstin, b.customerState, rupees(b.subtotal), rupees(b.sameState ? half : 0), rupees(b.sameState ? b.tax - half : 0), rupees(b.sameState ? 0 : b.tax), rupees(b.total), b.status]);
		}
		rows.push([]);
		rows.push(['Expenses', 'Date', 'Paid to', 'Seller GSTIN', 'Type', 'Amount', 'GST', '', '', '', '']);
		for (const e of books.expenses) rows.push(['', e.date, e.vendor, e.vendorGstin, e.category, rupees(e.amount), rupees(e.gst)]);
		const blob = new Blob([rows.map((r) => r.map(csvCell).join(',')).join('\n')], { type: 'text/csv' });
		const a = document.createElement('a');
		a.href = URL.createObjectURL(blob);
		a.download = `${business.replace(/[^\w]+/g, '-')}-${month}-books.csv`;
		a.click();
		URL.revokeObjectURL(a.href);
	};

	const s = books?.summary;
	const outputTax = s ? s.sales.cgst + s.sales.sgst + s.sales.igst : 0;
	const profit = s ? s.sales.taxable - (s.expenses.amount - s.expenses.itc) : 0;

	return (
		<div className={PANEL}>
			<div className="flex flex-wrap items-center justify-between gap-3">
				<div>
					<div className="text-lg font-medium text-white">GST and profit</div>
					<p className="mt-1 text-[14px] text-white/60">{monthLabel(month)}, worked out from your bills and expenses.</p>
				</div>
				<div className="flex items-center gap-2">
					<input type="month" value={month} onChange={(e) => e.target.value && onMonth(e.target.value)} className={`${INPUT} w-auto`} aria-label="Month" />
					<button type="button" onClick={exportCsv} disabled={!books} className="rounded-full border border-white/20 px-4 py-2 text-[13px] text-white disabled:opacity-50">
						Download for my accountant
					</button>
				</div>
			</div>
			{!s ? (
				<p className="mt-4 text-sm text-white/50">Loading…</p>
			) : (
				<div className="mt-5 space-y-5">
					<div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
						<Stat label={`Sales (${s.sales.invoices} bills)`} value={formatPaise(s.sales.total)} />
						<Stat label="Money received" value={formatPaise(s.collected)} tone="#4ade80" />
						<Stat label="Expenses" value={formatPaise(s.expenses.amount)} tone="#fbbf24" />
						<Stat label="Rough profit" value={formatPaise(profit)} tone={profit >= 0 ? '#4ade80' : '#f87171'} />
					</div>
					<div className="grid gap-4 lg:grid-cols-2">
						<div className="rounded-2xl border border-white/10 p-4">
							<div className={FIELD_LABEL}>GST this month</div>
							<table className="w-full text-sm text-white/80">
								<tbody>
									<tr>
										<td className="py-1">GST on sales (CGST {formatPaise(s.sales.cgst)}, SGST {formatPaise(s.sales.sgst)}, IGST {formatPaise(s.sales.igst)})</td>
										<td className="py-1 text-right text-white">{formatPaise(outputTax)}</td>
									</tr>
									<tr>
										<td className="py-1">Input credit from expenses</td>
										<td className="py-1 text-right text-white">− {formatPaise(s.expenses.itc)}</td>
									</tr>
									<tr className="border-t border-white/10">
										<td className="py-1.5 font-medium text-white">Estimated GST to pay</td>
										<td className="py-1.5 text-right text-lg font-semibold" style={{ color: BLUE }}>
											{formatPaise(s.gstPayable)}
										</td>
									</tr>
								</tbody>
							</table>
							{s.byRate.length > 0 && (
								<div className="mt-3 text-[12px] text-white/55">
									By rate:{' '}
									{s.byRate.map((r) => `${r.rate}%: ${formatPaise(r.taxable)} taxable, ${formatPaise(r.tax)} tax`).join(' · ')}
								</div>
							)}
						</div>
						<div className="rounded-2xl border border-white/10 p-4">
							<div className="flex items-center justify-between">
								<div className={FIELD_LABEL}>Last six months</div>
								<div className="flex gap-3 text-[11px] text-white/55">
									<span className="flex items-center gap-1">
										<span className="size-2 rounded-sm" style={{ background: BLUE }} />
										Sales
									</span>
									<span className="flex items-center gap-1">
										<span className="size-2 rounded-sm bg-amber-500" />
										Expenses
									</span>
								</div>
							</div>
							<SixMonths rows={s.lastSixMonths} />
						</div>
					</div>
					<div className="grid gap-4 lg:grid-cols-3">
						<div className="rounded-2xl border border-white/10 p-4 lg:col-span-2">
							<div className={FIELD_LABEL}>
								Waiting for payment: {formatPaise(s.outstanding)}
								{s.overdue.length > 0 && <span className="text-red-300"> · {s.overdue.length} overdue</span>}
							</div>
							{s.overdue.length === 0 ? (
								<p className="text-sm text-white/55">No bills past their due date.</p>
							) : (
								<div className="divide-y divide-white/10">
									{s.overdue.map((o) => (
										<div key={o.id} className="flex items-center justify-between gap-3 py-2 text-sm">
											<span className="min-w-0 truncate text-white">
												{o.customer} <span className="text-white/45">· {o.number}</span>
											</span>
											<span className="flex shrink-0 items-center gap-3">
												<span className="text-[12px] text-red-300">{o.days} days late</span>
												<span className="font-medium text-white">{formatPaise(o.balance)}</span>
												{o.phone && (
													<a
														href={`https://wa.me/${waNumber(o.phone)}?text=${encodeURIComponent(`Hi ${o.customer}, this is ${business}. A gentle reminder that ${formatPaise(o.balance)} on bill ${o.number} was due on ${new Date(`${o.due}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}. Thank you!`)}`}
														target="_blank"
														rel="noopener noreferrer"
														className="rounded-full px-3 py-1 text-[12px] font-semibold text-black"
														style={{ background: '#22c55e' }}
													>
														Remind
													</a>
												)}
											</span>
										</div>
									))}
								</div>
							)}
						</div>
						<div className="rounded-2xl border border-white/10 p-4">
							<div className={FIELD_LABEL}>Top customers this month</div>
							{s.topCustomers.length === 0 ? (
								<p className="text-sm text-white/55">No bills this month.</p>
							) : (
								<ol className="space-y-1.5 text-sm">
									{s.topCustomers.map((c) => (
										<li key={c.name} className="flex justify-between gap-2 text-white/85">
											<span className="truncate">{c.name}</span>
											<span>{formatPaise(c.total)}</span>
										</li>
									))}
								</ol>
							)}
							{s.expenses.byCategory.length > 0 && (
								<>
									<div className={`${FIELD_LABEL} mt-4`}>Where money went</div>
									<ol className="space-y-1.5 text-sm">
										{s.expenses.byCategory.slice(0, 5).map((c) => (
											<li key={c.category} className="flex justify-between gap-2 text-white/85">
												<span className="truncate">{c.category}</span>
												<span>{formatPaise(c.amount)}</span>
											</li>
										))}
									</ol>
								</>
							)}
						</div>
					</div>
				</div>
			)}
		</div>
	);
}

export default function ArjunPage() {
	const { error, sites, selectedId, select } = useTroopSites(true);
	const [data, setData] = useState<AccountsData | null>(null);
	const { tool, setTool, said: spoken } = useStartTool(TOOL_IDS, 'invoice');
	const [made, setMade] = useState<Bill | null>(null);
	const [openId, setOpenId] = useState('');
	const [month, setMonth] = useState(thisMonth());
	const [books, setBooks] = useState<BooksData | null>(null);

	const loadBooks = useCallback(async () => {
		if (!selectedId) return;
		try {
			const res = await apiClient.getBooks(selectedId, month);
			if (res.data) setBooks(res.data);
		} catch {
			// the API client already shows the reason
		}
	}, [selectedId, month]);

	useEffect(() => {
		setBooks(null);
		if (tool === 'expenses' || tool === 'books') void loadBooks();
	}, [tool, loadBooks]);

	const load = useCallback(async (appId: string) => {
		try {
			const res = await apiClient.getAccounts(appId);
			if (res.data) setData(res.data);
		} catch {
			// the API client already shows the reason
		}
	}, []);

	useEffect(() => {
		setData(null);
		setMade(null);
		if (selectedId) void load(selectedId);
	}, [selectedId, load]);

	const site = sites.find((s) => s.id === selectedId);
	const business = data?.contact.legalName || site?.title || 'us';
	const sheetBusiness = data && site ? { ...data.contact, name: site.title, upiId: data.upiId } : null;
	const ready = !!data?.contact.legalName && !!data.contact.state;
	const waiting = (data?.bills ?? []).filter((b) => b.kind === 'invoice' && b.status === 'unpaid');
	const waitingTotal = waiting.reduce((sum, b) => sum + b.total - (data?.paid[b.id] ?? 0), 0);

	const setStatus = async (bill: Bill, status: Bill['status']) => {
		try {
			await apiClient.setBillStatus(bill.id, status);
			if (made?.id === bill.id) setMade({ ...bill, status });
			if (selectedId) await load(selectedId);
		} catch {
			// the API client already shows the reason
		}
	};

	return (
		<TroopPage title="Arjun - AlwaysBro">
			<Dark>
				<TroopHeader guests={['arjun']} name="Arjun" color={BLUE} role="Accounts" line="I make your GST bills, track payments and expenses, and work out your GST." />
			</Dark>
			{error && <div className={LIGHT_CARD}>{error}</div>}
			<div className="grid gap-4 md:grid-cols-2">
				<StepCard n={1} done={!!selectedId} title="Your business" line="Bills are made for this business." ink={INK}>
					<BusinessSelect sites={sites} selectedId={selectedId} onSelect={select} />
				</StepCard>
				{data && selectedId ? (
					<ContactStep n={2} ink={INK} title="Your billing details" appId={selectedId} contact={data.contact} upiId={data.upiId} onSaved={(contact) => setData({ ...data, contact })} />
				) : (
					<StepCard n={2} done={false} title="Your billing details" line={selectedId ? 'Loading…' : 'Choose your business first.'} ink={INK} />
				)}
			</div>

			{data && ready && selectedId && sheetBusiness && (
				<>
					<ToolPicker
						heading="What do you want to do?"
						tools={TOOLS.map((t) => (t.id === 'bills' && waiting.length > 0 ? { ...t, line: `${formatPaise(waitingTotal)} waiting` } : t))}
						value={tool}
						onChange={(t) => {
							setTool(t);
							setMade(null);
						}}
						ink={INK}
					/>
					<Dark framed className="mt-5">
						{(tool === 'invoice' || tool === 'quote') &&
							(made ? (
								<div className={PANEL}>
									<div className="mb-3 flex flex-wrap items-center justify-between gap-3">
										<div className="text-lg font-medium text-white">
											{made.number} is ready, {formatPaise(made.total)}
										</div>
										<button type="button" onClick={() => setMade(null)} className="text-[13px] text-white/60 underline">
											Make another
										</button>
									</div>
									<BillActions bill={made} business={business} paid={data.paid[made.id] ?? 0} onStatus={(s) => void setStatus(made, s)} onPaid={() => selectedId && void load(selectedId)} />
									<div className="mt-4 overflow-x-auto rounded-xl">
										<BillSheet bill={made} business={sheetBusiness} />
									</div>
								</div>
							) : (
								<BillMaker
									appId={selectedId}
									kind={tool}
									spoken={spoken}
									contact={data.contact}
									onMade={(bill) => {
										setMade(bill);
										setData({ ...data, bills: [bill, ...data.bills] });
									}}
								/>
							))}
						{tool === 'expenses' && <ExpensesPanel appId={selectedId} books={books} month={month} onMonth={setMonth} reload={loadBooks} />}
						{tool === 'books' && <BooksPanel books={books} month={month} onMonth={setMonth} bills={data.bills} business={business} />}
						{tool === 'bills' && (
						<div className={PANEL}>
								<div className="text-lg font-medium text-white">Your bills and quotes</div>
								{data.bills.length === 0 && <p className="mt-2 text-sm text-white/55">Nothing yet. Make your first bill and it shows here.</p>}
								<div className="mt-3 divide-y divide-white/10">
									{data.bills.map((b) => (
										<div key={b.id} className="py-3">
											<button type="button" onClick={() => setOpenId(openId === b.id ? '' : b.id)} className="flex w-full items-center justify-between gap-3 text-left">
												<span className="min-w-0">
													<span className="block truncate text-sm text-white">
														{b.customerName} · {b.number}
													</span>
													<span className="text-[12px] text-white/50">{new Date(b.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</span>
												</span>
												<span className="flex shrink-0 items-center gap-2">
													<span className="text-sm font-medium text-white">{formatPaise(b.total)}</span>
													<span
														className="rounded-full px-2 py-0.5 text-[11px] font-semibold"
														style={
															b.status === 'paid'
																? { background: '#22c55e26', color: '#4ade80' }
																: b.status === 'cancelled'
																	? { background: '#ffffff14', color: '#ffffff80' }
																	: b.kind === 'quote'
																		? { background: '#38bdf826', color: BLUE }
																		: { background: '#f59e0b26', color: '#fbbf24' }
														}
													>
														{b.status === 'paid' ? 'Paid' : b.status === 'cancelled' ? 'Cancelled' : b.kind === 'quote' ? 'Quote' : (data.paid[b.id] ?? 0) > 0 ? `${formatPaise(b.total - (data.paid[b.id] ?? 0))} due` : b.dueDate && b.dueDate < new Date().toISOString().slice(0, 10) ? 'Overdue' : 'Not paid'}
													</span>
												</span>
											</button>
											{openId === b.id && (
												<div className="mt-3">
													<BillActions bill={b} business={business} paid={data.paid[b.id] ?? 0} onStatus={(s) => void setStatus(b, s)} onPaid={() => selectedId && void load(selectedId)} />
												</div>
											)}
										</div>
									))}
								</div>
							</div>
						)}
					</Dark>
					<p className="mt-4 text-[12.5px] leading-relaxed text-white/50">
						Arjun works out GST from the rates you pick. Check the right rate and HSN or SAC code for each item with your accountant; this is not tax advice.
					</p>
				</>
			)}
		</TroopPage>
	);
}
