import type { Bill, BusinessContact } from '@/lib/api-client';
import { formatPaise, qrSvg, upiLink } from '@/lib/money';

export interface BillBusiness extends BusinessContact {
	name: string;
	upiId: string;
}

const date = (ms: number) => new Date(ms).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

/**
 * A bill laid out like a printed tax invoice: white paper, black ink, so it prints and saves as PDF cleanly.
 * GST registered businesses get a tax invoice with CGST and SGST, or IGST; others get a plain bill.
 */
export function BillSheet({ bill, business }: { bill: Bill; business: BillBusiness }) {
	const title = bill.kind === 'quote' ? 'Quotation' : bill.taxed ? 'Tax invoice' : 'Bill';
	const halves = bill.items.reduce((sum, i) => sum + Math.round(i.tax / 2), 0);
	const pay = bill.kind === 'invoice' && bill.status !== 'paid' && business.upiId ? upiLink(business.upiId, business.legalName || business.name, bill.total, bill.number) : '';
	const rates = [...new Set(bill.items.map((i) => i.gst))].filter((r) => r > 0);

	return (
		<article className="bill-sheet mx-auto w-full max-w-[794px] bg-white p-8 text-[13px] leading-relaxed text-neutral-900 shadow-sm print:max-w-none print:p-0 print:shadow-none">
			<header className="flex flex-wrap items-start justify-between gap-4 border-b border-neutral-300 pb-4">
				<div>
					<div className="text-xl font-semibold">{business.legalName || business.name}</div>
					{business.address && <div className="whitespace-pre-line text-neutral-700">{business.address}</div>}
					<div className="text-neutral-700">{[business.phone, business.email].filter(Boolean).join(' · ')}</div>
					{business.gstin && <div className="font-medium">GSTIN: {business.gstin}</div>}
					{business.state && <div className="text-neutral-700">State: {business.state}</div>}
				</div>
				<div className="text-right">
					<div className="text-lg font-semibold uppercase tracking-wide">{title}</div>
					<div>No. {bill.number}</div>
					<div>Date: {date(bill.createdAt)}</div>
					{bill.dueDate && bill.kind === 'invoice' && <div>Due: {date(new Date(`${bill.dueDate}T00:00:00`).getTime())}</div>}
					{bill.status === 'paid' && <div className="mt-1 inline-block rounded border-2 border-green-700 px-2 font-semibold text-green-700">PAID</div>}
				</div>
			</header>

			<section className="mt-4">
				<div className="text-[11px] font-semibold uppercase tracking-wide text-neutral-500">{bill.kind === 'quote' ? 'Quotation for' : 'Bill to'}</div>
				<div className="font-medium">{bill.customerName}</div>
				{bill.customerAddress && <div className="whitespace-pre-line text-neutral-700">{bill.customerAddress}</div>}
				{bill.customerPhone && <div className="text-neutral-700">{bill.customerPhone}</div>}
				{bill.customerGstin && <div>GSTIN: {bill.customerGstin}</div>}
				{bill.taxed && bill.customerState && <div className="text-neutral-700">Place of supply: {bill.customerState}</div>}
			</section>

			<table className="mt-4 w-full border-collapse text-left">
				<thead>
					<tr className="border-y border-neutral-300 text-[11px] uppercase tracking-wide text-neutral-600">
						<th className="py-2 pr-2">#</th>
						<th className="py-2 pr-2">Item</th>
						{bill.taxed && <th className="py-2 pr-2">HSN/SAC</th>}
						<th className="py-2 pr-2 text-right">Qty</th>
						<th className="py-2 pr-2 text-right">Rate</th>
						{bill.taxed && <th className="py-2 pr-2 text-right">GST</th>}
						<th className="py-2 text-right">Amount</th>
					</tr>
				</thead>
				<tbody>
					{bill.items.map((item, i) => (
						<tr key={i} className="border-b border-neutral-200 align-top">
							<td className="py-2 pr-2">{i + 1}</td>
							<td className="py-2 pr-2">{item.name}</td>
							{bill.taxed && <td className="py-2 pr-2">{item.hsn}</td>}
							<td className="py-2 pr-2 text-right">{item.qty}</td>
							<td className="py-2 pr-2 text-right">{formatPaise(Math.round(item.rate * 100))}</td>
							{bill.taxed && <td className="py-2 pr-2 text-right">{item.gst}%</td>}
							<td className="py-2 text-right">{formatPaise(item.taxable)}</td>
						</tr>
					))}
				</tbody>
			</table>

			<div className="mt-4 flex flex-wrap items-start justify-between gap-6">
				<div className="max-w-sm">
					{pay && (
						<div className="flex items-center gap-3">
							<div className="shrink-0" dangerouslySetInnerHTML={{ __html: qrSvg(pay, 120) }} />
							<div>
								<div className="font-medium">Scan to pay {formatPaise(bill.total)}</div>
								<div className="text-neutral-600">UPI: {business.upiId}</div>
								<a href={pay} className="mt-1 inline-block rounded bg-neutral-900 px-3 py-1 text-[12px] font-medium text-white print:hidden">
									Pay with UPI app
								</a>
							</div>
						</div>
					)}
					{bill.notes && <p className="mt-3 whitespace-pre-line text-neutral-700">{bill.notes}</p>}
				</div>
				<table className="min-w-56 text-right">
					<tbody>
						<tr>
							<td className="py-0.5 pr-4 text-neutral-600">{bill.taxed ? 'Taxable value' : 'Subtotal'}</td>
							<td>{formatPaise(bill.subtotal)}</td>
						</tr>
						{bill.taxed &&
							rates.length > 0 &&
							(bill.sameState ? (
								<>
									<tr>
										<td className="py-0.5 pr-4 text-neutral-600">CGST</td>
										<td>{formatPaise(halves)}</td>
									</tr>
									<tr>
										<td className="py-0.5 pr-4 text-neutral-600">SGST</td>
										<td>{formatPaise(bill.tax - halves)}</td>
									</tr>
								</>
							) : (
								<tr>
									<td className="py-0.5 pr-4 text-neutral-600">IGST</td>
									<td>{formatPaise(bill.tax)}</td>
								</tr>
							))}
						<tr className="border-t border-neutral-300 text-base font-semibold">
							<td className="pt-1.5 pr-4">Total</td>
							<td className="pt-1.5">{formatPaise(bill.total)}</td>
						</tr>
					</tbody>
				</table>
			</div>

			<footer className="mt-8 border-t border-neutral-200 pt-3 text-[11px] text-neutral-500">
				{bill.kind === 'quote' ? 'This is a quotation, not a bill.' : 'This is a computer-generated bill.'} Made with AlwaysBro.
			</footer>
		</article>
	);
}
