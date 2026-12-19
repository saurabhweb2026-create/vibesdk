import { useState } from 'react';
import { MagnifyingGlassIcon } from '@phosphor-icons/react';
import { formatRupees } from 'shared/pricing';
import { useAuth } from '@/contexts/auth-context';
import { apiClient, type DomainOffer, type OwnedDomain, type RegistrantContact } from '@/lib/api-client';
import { loadRazorpay, type CheckoutSuccess } from '@/lib/razorpay';
import { maskVendorNames } from '@/routes/chat/utils/vendor-mask';

const FIELD = 'w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-sm text-white outline-none placeholder:text-white/35 focus:border-[#ec4899]';
const PRIMARY = 'rounded-xl bg-gradient-to-r from-[#3b82f6] to-[#ec4899] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50';

const EMPTY_CONTACT: RegistrantContact = { name: '', organization: '', email: '', phone: '', street: '', city: '', state: '', postalCode: '' };

const CONTACT_FIELDS: Array<{ key: keyof RegistrantContact; label: string; placeholder: string; wide?: boolean; inputMode?: 'tel' | 'numeric' | 'email' }> = [
	{ key: 'name', label: 'Full name', placeholder: 'As on your ID', wide: true },
	{ key: 'organization', label: 'Business name (optional)', placeholder: 'Glow Studio', wide: true },
	{ key: 'email', label: 'Email', placeholder: 'you@example.com', inputMode: 'email' },
	{ key: 'phone', label: 'Mobile', placeholder: '98765 43210', inputMode: 'tel' },
	{ key: 'street', label: 'Address', placeholder: 'House, street, area', wide: true },
	{ key: 'city', label: 'City', placeholder: 'Pune' },
	{ key: 'state', label: 'State', placeholder: 'Maharashtra' },
	{ key: 'postalCode', label: 'PIN code', placeholder: '411001', inputMode: 'numeric' },
];

const message = (error: unknown, fallback: string) => maskVendorNames(error instanceof Error && error.message ? error.message : fallback);

/** Search for a new domain, enter the owner's details, pay (or take the free first year) and go live. */
export function DomainShop({ appId, onDone }: { appId: string; onDone: (domain: OwnedDomain) => void }) {
	const { user } = useAuth();
	const [query, setQuery] = useState('');
	const [offers, setOffers] = useState<DomainOffer[] | null>(null);
	const [picked, setPicked] = useState<DomainOffer | null>(null);
	const [contact, setContact] = useState<RegistrantContact>({ ...EMPTY_CONTACT, email: user?.email ?? '' });
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState('');
	const [status, setStatus] = useState('');
	const [practice, setPractice] = useState(false);

	const search = async () => {
		setBusy(true);
		setError('');
		setPicked(null);
		try {
			const res = await apiClient.searchDomainShop(query);
			setOffers(res.data?.offers ?? []);
			setPractice(!!res.data?.practice);
		} catch (e) {
			setError(message(e, 'Could not search right now. Please try again.'));
		}
		setBusy(false);
	};

	const finish = (domain: OwnedDomain) => {
		if (domain.status === 'succeeded') {
			setStatus(`${domain.domain} is yours and now shows your website. It can take a few minutes to open everywhere.`);
			onDone(domain);
		} else if (domain.status === 'registering') {
			setStatus(domain.error ?? `${domain.domain} is being registered. This usually takes a few minutes; we will connect it to your website when it is done.`);
			onDone(domain);
		} else {
			setError(domain.error ?? 'We could not register this domain.');
		}
	};

	const buy = async () => {
		if (!picked) return;
		setBusy(true);
		setError('');
		setStatus('');
		try {
			const res = await apiClient.buyDomain(appId, picked.domain, contact);
			const result = res.data;
			if (!result) throw new Error('Could not start the order. Please try again.');
			if (result.kind === 'done') {
				finish(result.domain);
				setBusy(false);
				return;
			}
			if (!(await loadRazorpay()) || !window.Razorpay) throw new Error('Could not load the payment window. Please try again.');
			const checkout = new window.Razorpay({
				key: result.keyId,
				order_id: result.orderId,
				amount: result.amount,
				currency: result.currency,
				name: 'AlwaysBro',
				description: `Domain ${result.domain} for 1 year`,
				prefill: { email: contact.email, contact: contact.phone, name: contact.name },
				theme: { color: '#ec4899' },
				modal: { ondismiss: () => setBusy(false) },
				handler: async (paid: CheckoutSuccess) => {
					setStatus('Payment received. Registering your domain...');
					try {
						const done = await apiClient.confirmDomainPayment(paid.razorpay_payment_id, paid.razorpay_order_id ?? result.orderId, paid.razorpay_signature);
						if (done.data) finish(done.data.domain);
					} catch {
						setStatus('Payment received. Your domain is being registered; check back in a few minutes.');
					}
					setBusy(false);
				},
			});
			checkout.open();
		} catch (e) {
			setError(message(e, 'Could not start the order. Please try again.'));
			setBusy(false);
		}
	};

	if (status) return <p className="mt-5 rounded-xl border border-emerald-400/30 bg-emerald-500/10 p-4 text-sm text-emerald-200">{status}</p>;

	return (
		<div className="mt-5">
			<form
				className="flex gap-2"
				onSubmit={(e) => {
					e.preventDefault();
					void search();
				}}
			>
				<input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="glowstudio" className={`${FIELD} min-w-0 flex-1`} />
				<button type="submit" disabled={busy || query.trim().length < 2} className={`${PRIMARY} inline-flex items-center gap-1.5`}>
					<MagnifyingGlassIcon className="size-4" />
					Search
				</button>
			</form>

			{practice && (
				<p className="mt-3 rounded-xl border border-amber-400/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
					Practice mode on this test copy: names and prices are examples, nothing is really registered and no money is taken.
				</p>
			)}

			{offers && !picked && (
				<div className="mt-3 space-y-2">
					{offers.length === 0 && <p className="text-sm text-white/60">Nothing found. Try another name.</p>}
					{offers.map((o) => (
						<div key={o.domain} className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/5 px-4 py-2.5">
							<div className="min-w-0">
								<div className={`truncate font-medium ${o.available ? '' : 'text-white/40'}`}>{o.domain}</div>
								<div className="text-xs text-white/50">
									{o.available && o.priceInr !== null && o.renewalInr !== null
										? o.free
											? `Free for 1 year, then ${formatRupees(o.renewalInr)}/year`
											: `${formatRupees(o.priceInr)} for 1 year, then ${formatRupees(o.renewalInr)}/year`
										: o.note}
								</div>
							</div>
							{o.available && (
								<button type="button" onClick={() => setPicked(o)} className="shrink-0 rounded-lg bg-white/10 px-3 py-1.5 text-sm font-semibold hover:bg-white/20">
									{o.free ? 'Get free' : 'Choose'}
								</button>
							)}
						</div>
					))}
				</div>
			)}

			{picked && (
				<div className="mt-4">
					<div className="flex items-center justify-between rounded-xl border border-[#ec4899]/40 bg-[#ec4899]/10 px-4 py-3">
						<span className="font-medium">{picked.domain}</span>
						<button type="button" onClick={() => setPicked(null)} className="text-sm text-white/60 hover:text-white">Change</button>
					</div>
					<p className="mt-3 text-sm text-white/60">The domain is registered in your name. These details stay private and are not shown publicly.</p>
					<div className="mt-3 grid grid-cols-2 gap-2">
						{CONTACT_FIELDS.map((f) => (
							<label key={f.key} className={f.wide ? 'col-span-2' : 'col-span-2 sm:col-span-1'}>
								<span className="mb-1 block text-xs text-white/55">{f.label}</span>
								<input
									value={contact[f.key] ?? ''}
									inputMode={f.inputMode}
									onChange={(e) => setContact({ ...contact, [f.key]: e.target.value })}
									placeholder={f.placeholder}
									className={FIELD}
								/>
							</label>
						))}
					</div>
					<button type="button" disabled={busy} onClick={() => void buy()} className={`${PRIMARY} mt-4 w-full`}>
						{busy ? 'Working…' : picked.free || picked.priceInr === null ? 'Get it free for 1 year' : `Pay ${formatRupees(picked.priceInr)} and register`}
					</button>
					<p className="mt-2 text-xs text-white/40">Domain registrations cannot be cancelled once made. If we cannot register it, you get a full refund.</p>
				</div>
			)}

			{error && <p className="mt-3 text-sm text-red-300">{error}</p>}
		</div>
	);
}
