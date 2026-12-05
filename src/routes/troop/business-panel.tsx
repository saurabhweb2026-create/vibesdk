import { useState } from 'react';
import { toast } from 'sonner';
import { apiClient } from '@/lib/api-client';
import { BTN_PRIMARY, FIELD_LABEL, INPUT, PANEL, PanelEyebrow } from './troop-shared';

interface BusinessPanelProps {
	color: string;
	/** True when the user has nothing to work on yet, so the form is shown open. */
	empty: boolean;
	onAdded: (id: string) => void;
}

/** Lets a user who already has a website hand John its link, so he can learn the business without Jack. */
export function BusinessPanel({ color, empty, onAdded }: BusinessPanelProps) {
	const [open, setOpen] = useState(false);
	const [name, setName] = useState('');
	const [url, setUrl] = useState('');
	const [about, setAbout] = useState('');
	const [busy, setBusy] = useState(false);

	if (!empty && !open) {
		return (
			<button type="button" onClick={() => setOpen(true)} className="mb-5 text-sm text-white/60 underline">
				Add another business website
			</button>
		);
	}

	const submit = async () => {
		if (busy || url.trim().length < 4) return;
		setBusy(true);
		try {
			const res = await apiClient.addTroopBusiness(name, url, about);
			if (res.data) {
				toast.success(res.data.description ? 'John has read your website.' : 'Saved. John could not read every page, so you can teach him again from the content plan.');
				setName('');
				setUrl('');
				setAbout('');
				setOpen(false);
				onAdded(res.data.id);
			}
		} catch {
			// the API client already shows the reason
		}
		setBusy(false);
	};

	return (
		<form
			className={PANEL}
			onSubmit={(e) => {
				e.preventDefault();
				void submit();
			}}
		>
			<PanelEyebrow color={color}>{empty ? 'Start here' : 'New business'}</PanelEyebrow>
			<div className="text-lg font-medium tracking-[-0.02em] text-white">{empty ? 'Share your business website' : 'Add a business website'}</div>
			<p className="mt-1.5 text-[15px] leading-relaxed text-white/65">John reads the website, learns what you sell and how you talk, then makes your posts, ads and content plan. No website? Ask Jack to build one.</p>
			<div className="mt-4 grid gap-3 sm:grid-cols-[1fr_2fr]">
				<label>
					<span className={FIELD_LABEL}>Business name (optional)</span>
					<input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} placeholder="Style Lounge" className={INPUT} />
				</label>
				<label>
					<span className={FIELD_LABEL}>Website link</span>
					<input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://yourwebsite.com" inputMode="url" className={INPUT} />
				</label>
			</div>
			<label className="mt-3 block">
				<span className={FIELD_LABEL}>About your business (optional, helps if your website is hard to read)</span>
				<textarea value={about} onChange={(e) => setAbout(e.target.value)} maxLength={1500} rows={3} placeholder="What you sell, who your customers are, what makes you different" className={INPUT} />
			</label>
			<div className="mt-4 flex items-center gap-3">
				<button type="submit" disabled={busy || url.trim().length < 4} className={BTN_PRIMARY}>
					{busy ? 'John is reading your website…' : 'Let John learn it'}
				</button>
				{!empty && (
					<button type="button" onClick={() => setOpen(false)} className="text-sm text-white/60 underline">
						Cancel
					</button>
				)}
			</div>
		</form>
	);
}
