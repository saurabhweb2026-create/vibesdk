import { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { FilePlusIcon, FileTextIcon, ReceiptIcon } from '@phosphor-icons/react';
import { apiClient, type AccountsData, type Bill, type BillInput, type BillItemInput, type BillKind, type BusinessContact } from '@/lib/api-client';
import { formatPaise } from '@/lib/money';
import { BillSheet } from '@/components/bill-sheet';
import { ContactStep, INDIAN_STATES as STATES } from './contact-step';
import { BTN_PRIMARY, FIELD_LABEL, INPUT, PANEL, TroopHeader, useTroopSites } from './troop-shared';
import { BusinessSelect, Dark, InkButton, LIGHT_CARD, StepCard, TEAM_INK, ToolPicker, TroopPage, type ToolChoice } from './troop-layout';

const BLUE = '#38bdf8';
const INK = TEAM_INK.arjun;

/** GST rates after the September 2025 changes, plus the special rates for gold and diamonds. */
const GST_RATES = [0, 0.25, 3, 5, 18, 40];

type Tool = 'invoice' | 'quote' | 'bills';
const TOOLS: Array<ToolChoice<Tool>> = [
	{ id: 'invoice', label: 'New bill', line: 'Say it in one line', Icon: ReceiptIcon },
	{ id: 'quote', label: 'New quote', line: 'Prices before the work', Icon: FilePlusIcon },
	{ id: 'bills', label: 'My bills', line: 'Who has paid, who has not', Icon: FileTextIcon },
];

const EMPTY_ITEM: BillItemInput = { name: '', hsn: '', qty: 1, rate: 0, gst: 18 };
const emptyBill = (kind: BillKind): BillInput => ({ kind, customerName: '', customerPhone: '', customerAddress: '', customerGstin: '', customerState: '', items: [{ ...EMPTY_ITEM }], notes: '', dueDate: '' });

/** Indian numbers get the 91 country code for WhatsApp links. */
const waNumber = (phone: string): string => {
	const digits = phone.replace(/\D/g, '');
	return digits.length === 10 ? `91${digits}` : digits;
};

const billLink = (bill: Bill) => `${window.location.origin}/bill/${bill.shareToken}`;

function whatsAppText(bill: Bill, business: string, reminder: boolean): string {
	const what = bill.kind === 'quote' ? `quotation ${bill.number}` : `bill ${bill.number}`;
	return reminder
		? `Hi ${bill.customerName}, this is ${business}. A gentle reminder about ${what} for ${formatPaise(bill.total)}. You can see it and pay here: ${billLink(bill)}\nThank you!`
		: `Hi ${bill.customerName}, here is your ${what} from ${business} for ${formatPaise(bill.total)}: ${billLink(bill)}\nThank you!`;
}

function openWhatsApp(bill: Bill, business: string, reminder: boolean) {
	const text = encodeURIComponent(whatsAppText(bill, business, reminder));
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

function BillMaker({ appId, kind, contact, onMade }: { appId: string; kind: BillKind; contact: BusinessContact; onMade: (bill: Bill) => void }) {
	const [bill, setBill] = useState<BillInput>(() => emptyBill(kind));
	const [said, setSaid] = useState('');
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

function BillActions({ bill, business, onStatus }: { bill: Bill; business: string; onStatus: (status: Bill['status']) => void }) {
	return (
		<div className="flex flex-wrap gap-2">
			<button type="button" onClick={() => openWhatsApp(bill, business, false)} className="rounded-full px-4 py-1.5 text-[13px] font-semibold text-black" style={{ background: '#22c55e' }}>
				Send on WhatsApp
			</button>
			{bill.kind === 'invoice' && bill.status === 'unpaid' && (
				<button type="button" onClick={() => openWhatsApp(bill, business, true)} className="rounded-full border border-white/20 px-4 py-1.5 text-[13px] text-white">
					Send a reminder
				</button>
			)}
			<a href={`/bill/${bill.shareToken}`} target="_blank" rel="noopener" className="rounded-full border border-white/20 px-4 py-1.5 text-[13px] text-white">
				Open, print or PDF
			</a>
			{bill.kind === 'invoice' && (
				<button type="button" onClick={() => onStatus(bill.status === 'paid' ? 'unpaid' : 'paid')} className="rounded-full border border-white/20 px-4 py-1.5 text-[13px] text-white">
					{bill.status === 'paid' ? 'Mark as not paid' : 'Mark as paid'}
				</button>
			)}
			{bill.status !== 'cancelled' && (
				<button type="button" onClick={() => window.confirm(`Cancel ${bill.number}? The link stops working.`) && onStatus('cancelled')} className="px-2 py-1.5 text-[13px] text-white/50 underline">
					Cancel it
				</button>
			)}
		</div>
	);
}

export default function ArjunPage() {
	const { error, sites, selectedId, select } = useTroopSites(true);
	const [data, setData] = useState<AccountsData | null>(null);
	const [tool, setTool] = useState<Tool>('invoice');
	const [made, setMade] = useState<Bill | null>(null);
	const [openId, setOpenId] = useState('');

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
				<TroopHeader guests={['arjun']} name="Arjun" color={BLUE} role="Accounts" line="I make your GST bills and quotes, and remind customers to pay." />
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
						tools={TOOLS.map((t) => (t.id === 'bills' && waiting.length > 0 ? { ...t, line: `${formatPaise(waiting.reduce((s, b) => s + b.total, 0))} waiting` } : t))}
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
									<BillActions bill={made} business={business} onStatus={(s) => void setStatus(made, s)} />
									<div className="mt-4 overflow-x-auto rounded-xl">
										<BillSheet bill={made} business={sheetBusiness} />
									</div>
								</div>
							) : (
								<BillMaker
									appId={selectedId}
									kind={tool}
									contact={data.contact}
									onMade={(bill) => {
										setMade(bill);
										setData({ ...data, bills: [bill, ...data.bills] });
									}}
								/>
							))}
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
														{b.status === 'paid' ? 'Paid' : b.status === 'cancelled' ? 'Cancelled' : b.kind === 'quote' ? 'Quote' : 'Not paid'}
													</span>
												</span>
											</button>
											{openId === b.id && (
												<div className="mt-3">
													<BillActions bill={b} business={business} onStatus={(s) => void setStatus(b, s)} />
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
