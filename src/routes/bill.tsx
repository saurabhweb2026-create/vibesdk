import { useEffect, useState } from 'react';
import { useParams } from 'react-router';
import { apiClient, type PublicBill } from '@/lib/api-client';
import { BillSheet } from '@/components/bill-sheet';

/** The page a customer opens from the bill link: the bill, a way to pay, and a print button. */
export default function BillPage() {
	const { token = '' } = useParams();
	const [bill, setBill] = useState<PublicBill | null>(null);
	const [missing, setMissing] = useState(false);

	useEffect(() => {
		apiClient
			.getPublicBill(token)
			.then((res) => (res.data ? setBill(res.data) : setMissing(true)))
			.catch(() => setMissing(true));
	}, [token]);

	return (
		<main className="min-h-dvh bg-neutral-100 px-3 py-6 print:bg-white print:p-0">
			<title>{bill ? `${bill.number} - ${bill.business.legalName || bill.business.name}` : 'Bill'}</title>
			{missing && <p className="mx-auto max-w-md rounded-xl bg-white p-6 text-center text-neutral-700">This bill was not found. Please ask the business to send the link again.</p>}
			{!bill && !missing && <p className="text-center text-neutral-500">Opening the bill…</p>}
			{bill && (
				<>
					<div className="mx-auto mb-3 flex max-w-[794px] justify-end print:hidden">
						<button type="button" onClick={() => window.print()} className="rounded-full bg-neutral-900 px-5 py-2 text-sm font-medium text-white">
							Print or save as PDF
						</button>
					</div>
					<BillSheet bill={bill} business={bill.business} />
				</>
			)}
		</main>
	);
}
