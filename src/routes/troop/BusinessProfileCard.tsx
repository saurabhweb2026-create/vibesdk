import { useState } from 'react';
import { toast } from 'sonner';
import { apiClient, type PlanBrand } from '@/lib/api-client';
import { INPUT } from './troop-shared';

interface Props {
	appId: string;
	profile: PlanBrand;
	accent: string;
	onSaved: (profile: PlanBrand) => void;
}

const toLines = (products: PlanBrand['products']): string => products.map((p) => (p.price ? `${p.name} - ${p.price}` : p.name)).join('\n');

function fromLines(text: string): PlanBrand['products'] {
	return text
		.split('\n')
		.map((line) => line.trim())
		.filter(Boolean)
		.map((line) => {
			const cut = line.lastIndexOf(' - ');
			return cut > 0 ? { name: line.slice(0, cut).trim(), price: line.slice(cut + 3).trim() } : { name: line, price: '' };
		});
}

/** The business profile every teammate works from. The owner can correct what was learned. */
export function BusinessProfileCard({ appId, profile, accent, onSaved }: Props) {
	const [editing, setEditing] = useState(false);
	const [saving, setSaving] = useState(false);
	const [about, setAbout] = useState(profile.about);
	const [tone, setTone] = useState(profile.tone);
	const [audience, setAudience] = useState(profile.audience);
	const [products, setProducts] = useState(toLines(profile.products));
	const [upiId, setUpiId] = useState(profile.upiId ?? '');

	const startEditing = () => {
		setAbout(profile.about);
		setTone(profile.tone);
		setAudience(profile.audience);
		setProducts(toLines(profile.products));
		setUpiId(profile.upiId ?? '');
		setEditing(true);
	};

	const save = async () => {
		setSaving(true);
		try {
			const res = await apiClient.saveBrand(appId, { about, tone, audience, products: fromLines(products), upiId });
			if (res.data) onSaved(res.data.brand);
			setEditing(false);
			toast.success('Saved. John, Maria and Anni now use this profile.');
		} catch {
			// the API client already shows the reason
		}
		setSaving(false);
	};

	if (!editing) {
		return (
			<div className="mt-3 rounded-xl border border-white/10 bg-black/30 p-3 text-sm text-white/80">
				<div className="flex items-start justify-between gap-3">
					<p>{profile.about}</p>
					<button type="button" onClick={startEditing} className="shrink-0 rounded-full border border-white/20 px-3 py-1 text-xs text-white/80">
						Edit
					</button>
				</div>
				<p className="mt-1 text-[13px] text-white/50">
					Voice: {profile.tone}
					{profile.audience ? ` · For: ${profile.audience}` : ''}
					{profile.products.length ? ` · ${profile.products.length} products` : ''}
					{profile.upiId ? ` · UPI: ${profile.upiId}` : ''}
				</p>
				<p className="mt-1 text-[12px] text-white/40">John, Maria and Anni all work from this profile.</p>
			</div>
		);
	}

	return (
		<div className="mt-3 space-y-2 rounded-xl border border-white/10 bg-black/30 p-3 text-sm">
			<label className="block text-[12px] text-white/50">
				What you sell and what makes you different
				<textarea value={about} onChange={(e) => setAbout(e.target.value)} rows={3} maxLength={500} className={`${INPUT} mt-1 w-full`} />
			</label>
			<label className="block text-[12px] text-white/50">
				How your brand talks
				<input value={tone} onChange={(e) => setTone(e.target.value)} maxLength={120} className={`${INPUT} mt-1 w-full`} />
			</label>
			<label className="block text-[12px] text-white/50">
				Who buys from you
				<input value={audience} onChange={(e) => setAudience(e.target.value)} maxLength={200} className={`${INPUT} mt-1 w-full`} />
			</label>
			<label className="block text-[12px] text-white/50">
				Products and prices, one per line, like "Bridal makeup - Rs 15,000"
				<textarea value={products} onChange={(e) => setProducts(e.target.value)} rows={4} className={`${INPUT} mt-1 w-full`} />
			</label>
			<label className="block text-[12px] text-white/50">
				Your UPI ID, so Maria and Anni can share a pay link (optional)
				<input value={upiId} onChange={(e) => setUpiId(e.target.value)} placeholder="yourname@okhdfcbank" maxLength={100} className={`${INPUT} mt-1 w-full`} />
			</label>
			<div className="flex gap-2 pt-1">
				<button type="button" disabled={saving} onClick={() => void save()} className="rounded-full px-5 py-2 text-sm font-medium text-black disabled:opacity-60" style={{ background: accent }}>
					{saving ? 'Saving…' : 'Save profile'}
				</button>
				<button type="button" disabled={saving} onClick={() => setEditing(false)} className="rounded-full border border-white/20 px-5 py-2 text-sm text-white/80">
					Cancel
				</button>
			</div>
		</div>
	);
}
