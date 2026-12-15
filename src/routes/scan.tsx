import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { apiClient, type BroScan } from '@/lib/api-client';
import { useAuthGuard } from '@/hooks/useAuthGuard';

const inr = (n: number) => `₹${n.toLocaleString('en-IN')}`;

export default function ScanPage() {
	const [link, setLink] = useState('');
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState('');
	const [scan, setScan] = useState<BroScan | null>(null);
	const [saving, setSaving] = useState(false);
	const { requireAuth } = useAuthGuard();
	const navigate = useNavigate();

	const keep = async (result: BroScan) => {
		setSaving(true);
		try {
			const res = await apiClient.saveScan(result);
			if (res.data) navigate(`/john?site=${encodeURIComponent(res.data.siteId)}`);
		} catch (e) {
			setError(e instanceof Error ? e.message : 'Could not save. Try again.');
		}
		setSaving(false);
	};

	const run = async () => {
		setBusy(true);
		setError('');
		setScan(null);
		try {
			const res = await apiClient.scanSite(link);
			if (res.data) setScan(res.data);
		} catch (e) {
			setError(e instanceof Error ? e.message : 'Scan failed. Try again.');
		}
		setBusy(false);
	};

	const est = scan?.estimate;
	return (
		<main className="mx-auto w-full max-w-3xl px-5 py-12 text-kumo-strong">
			<h1 className="font-display text-3xl font-semibold">Bro Scan</h1>
			<p className="mt-2 text-kumo-subtle">Paste your website. We read it, build a brand kit, and show what it may be costing you in missed enquiries.</p>
			<form
				className="mt-6 flex flex-col gap-2 sm:flex-row"
				onSubmit={(e) => {
					e.preventDefault();
					void run();
				}}
			>
				<input value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://yourbusiness.com" className="min-w-0 flex-1 rounded-xl border border-kumo-line bg-kumo-base px-4 py-3 text-sm" />
				<button type="submit" disabled={busy || link.trim().length < 4} className="rounded-xl bg-kumo-strong px-6 py-3 text-sm font-medium text-kumo-base disabled:opacity-40">
					{busy ? 'Scanning…' : 'Scan my website'}
				</button>
			</form>
			{error && <p className="mt-3 rounded-xl border border-amber-400/40 bg-amber-500/10 p-3 text-sm">{error}</p>}

			{scan && (
				<div className="mt-8 space-y-6">
					<section className="rounded-2xl border border-kumo-line bg-kumo-elevated p-5">
						<div className="flex items-center gap-3">
							{scan.logo && <img src={scan.logo} alt="" className="size-12 rounded-lg bg-white object-contain p-1" />}
							<div>
								<h2 className="text-xl font-semibold">{scan.name || 'Your business'}</h2>
								{scan.tagline && <p className="text-sm text-kumo-subtle">{scan.tagline}</p>}
							</div>
						</div>
						<p className="mt-3 text-sm">{scan.about}</p>
						<dl className="mt-3 grid grid-cols-1 gap-2 text-sm sm:grid-cols-3">
							<div><dt className="text-kumo-subtle">Type</dt><dd>{scan.category}</dd></div>
							<div><dt className="text-kumo-subtle">Voice</dt><dd>{scan.tone}</dd></div>
							<div><dt className="text-kumo-subtle">Customers</dt><dd>{scan.audience}</dd></div>
						</dl>
						{scan.colors.length > 0 && (
							<div className="mt-3 flex gap-2">
								{scan.colors.map((c) => <span key={c} title={c} className="size-7 rounded-full border border-kumo-line" style={{ background: c }} />)}
							</div>
						)}
					</section>

					<section>
						<h2 className="text-lg font-semibold">{scan.gaps.length === 0 ? 'Nothing obvious is missing' : `${scan.gaps.length} things that may cost you enquiries`}</h2>
						<ul className="mt-3 space-y-2">
							{scan.gaps.map((g) => (
								<li key={g.id} className="rounded-xl border border-kumo-line p-3">
									<p className="text-sm font-medium">{g.title}</p>
									<p className="text-[13px] text-kumo-subtle">{g.why}</p>
								</li>
							))}
						</ul>
					</section>

					{est && (
						<section className="rounded-2xl border border-kumo-line bg-kumo-elevated p-5">
							<h2 className="text-lg font-semibold">Rough estimate of what you may be missing each month</h2>
							<p className="mt-2 text-2xl font-semibold">
								{est.enquiriesLow} to {est.enquiriesHigh} enquiries
								{est.valueHighInr > 0 && <span className="text-kumo-subtle"> · about {inr(est.valueLowInr)} to {inr(est.valueHighInr)}</span>}
							</p>
							<p className="mt-2 text-[13px] text-kumo-subtle">This is a guess from typical small-business numbers, not your real traffic. How we worked it out:</p>
							<ul className="mt-1 list-disc pl-5 text-[13px] text-kumo-subtle">
								{est.assumptions.map((a) => <li key={a}>{a}</li>)}
							</ul>
						</section>
					)}

					<div className="flex flex-wrap gap-3">
						<button
							type="button"
							disabled={saving}
							onClick={() => requireAuth({ actionContext: 'to save your business', onSuccess: () => void keep(scan) })}
							className="rounded-xl bg-kumo-strong px-6 py-3 text-sm font-medium text-kumo-base disabled:opacity-40"
						>
							{saving ? 'Saving…' : 'Save as my business and meet my team'}
						</button>
						<Link to="/" className="inline-block rounded-xl border border-kumo-line px-6 py-3 text-sm font-medium">Build me a better site</Link>
					</div>
					<p className="text-[13px] text-kumo-subtle">Saving gives John, Maria and Anni this profile to work from. You can edit it any time.</p>
				</div>
			)}
		</main>
	);
}
