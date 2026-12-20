import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { apiClient, type BusinessContact } from '@/lib/api-client';
import { FIELD_LABEL, INPUT } from './troop-shared';
import { InkButton, StepCard } from './troop-layout';

export const INDIAN_STATES = [
	'Andaman and Nicobar Islands', 'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chandigarh', 'Chhattisgarh', 'Dadra and Nagar Haveli and Daman and Diu', 'Delhi', 'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jammu and Kashmir', 'Jharkhand', 'Karnataka', 'Kerala', 'Ladakh', 'Lakshadweep', 'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Puducherry', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal',
];

/** The business's name, address, state and GSTIN, printed on Arjun's bills and Zoya's designs. */
export function ContactStep({ n, ink, title, appId, contact, upiId, onSaved }: { n: number; ink: string; title: string; appId: string; contact: BusinessContact; upiId: string; onSaved: (c: BusinessContact) => void }) {
	const ready = !!contact.legalName && !!contact.state;
	const [open, setOpen] = useState(!ready);
	const [form, setForm] = useState(contact);
	const [saving, setSaving] = useState(false);
	useEffect(() => setForm(contact), [contact]);
	useEffect(() => setOpen(!ready), [ready]);

	const save = async () => {
		setSaving(true);
		try {
			const res = await apiClient.saveBusinessContact(appId, form);
			if (res.data) {
				onSaved(res.data);
				setOpen(false);
				toast.success('Saved. Arjun and Zoya use these details.');
			}
		} catch {
			// the API client already shows the reason
		}
		setSaving(false);
	};

	const line = ready
		? `${contact.legalName}, ${contact.state}${contact.gstin ? ` · GSTIN ${contact.gstin}` : ' · not GST registered'}${upiId ? ` · payments to ${upiId}` : ''}`
		: 'Your name, address and state go on bills and designs. Add your GSTIN if you have one.';

	return (
		<StepCard n={n} done={ready} title={title} line={line} ink={ink}>
			{!open ? (
				<button type="button" onClick={() => setOpen(true)} className="text-[13px] text-white/60 underline">
					Change details
				</button>
			) : (
				<div className="grid gap-3 sm:grid-cols-2">
					<label>
						<span className={FIELD_LABEL}>Business name on bills</span>
						<input className={INPUT} value={form.legalName} onChange={(e) => setForm({ ...form, legalName: e.target.value })} placeholder="Priya's Bakes" />
					</label>
					<label>
						<span className={FIELD_LABEL}>Phone</span>
						<input className={INPUT} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} inputMode="tel" />
					</label>
					<label className="sm:col-span-2">
						<span className={FIELD_LABEL}>Address</span>
						<textarea className={INPUT} rows={2} value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
					</label>
					<label>
						<span className={FIELD_LABEL}>State</span>
						<select className={INPUT} value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })}>
							<option value="">Choose your state</option>
							{INDIAN_STATES.map((s) => (
								<option key={s}>{s}</option>
							))}
						</select>
					</label>
					<label>
						<span className={FIELD_LABEL}>GSTIN (leave empty if not registered)</span>
						<input className={INPUT} value={form.gstin} onChange={(e) => setForm({ ...form, gstin: e.target.value.toUpperCase() })} maxLength={15} placeholder="27ABCDE1234F1Z5" />
					</label>
					<label className="sm:col-span-2">
						<span className={FIELD_LABEL}>Email (optional)</span>
						<input className={INPUT} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} inputMode="email" />
					</label>
					<div className="flex items-center gap-3 sm:col-span-2">
						<InkButton ink={ink} disabled={saving || !form.legalName.trim() || !form.state} onClick={() => void save()}>
							{saving ? 'Saving…' : 'Save details'}
						</InkButton>
						{!upiId && <span className="text-[12.5px] text-white/55">Add your UPI ID on John's page under Your business so bills get a pay button.</span>}
					</div>
				</div>
			)}
		</StepCard>
	);
}

