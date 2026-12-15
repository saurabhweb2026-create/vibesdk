import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { apiClient, type BroScan } from '@/lib/api-client';
import { useAuthGuard } from '@/hooks/useAuthGuard';
import { BTN_ACCENT, BTN_GHOST, FIELD_LABEL, INPUT, PANEL, PanelEyebrow, TEAM_COLOR, TroopHeader, accentButton } from './troop/troop-shared';

const LEO = TEAM_COLOR.leo;
const inr = (n: number) => `₹${n.toLocaleString('en-IN')}`;

export default function ScanPage() {
	const [link, setLink] = useState('');
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState('');
	const [scan, setScan] = useState<BroScan | null>(null);
	const [saving, setSaving] = useState(false);
	const { requireAuth } = useAuthGuard();
	const navigate = useNavigate();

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

	const est = scan?.estimate;
	return (
		<main data-mode="dark" className="mx-3 my-5 max-w-5xl rounded-[2rem] bg-[#0b0b0d] px-5 py-10 text-white sm:mx-auto sm:my-8 sm:px-10">
			<title>Bro Scan - AlwaysBro</title>
			<TroopHeader name="Bro Scan" color={LEO} role="Free website check" line="Paste your website. See what it may be costing you in missed customers." />

			<form
				className={PANEL}
				onSubmit={(e) => {
					e.preventDefault();
					void run();
				}}
			>
				<PanelEyebrow color={LEO}>Your website</PanelEyebrow>
				<div className="flex flex-col gap-2 sm:flex-row">
					<input value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://yourbusiness.com" className={INPUT} />
					<button type="submit" disabled={busy || link.trim().length < 4} className={`${BTN_ACCENT} shrink-0`} style={accentButton(LEO)}>
						{busy ? 'Scanning…' : 'Scan my website'}
					</button>
				</div>
				<p className="mt-2 text-[13px] text-white/45">We read the public page, build a brand kit and check the things that lose small businesses enquiries.</p>
				{error && <p className="mt-3 rounded-xl border border-amber-400/30 bg-amber-500/10 p-3 text-sm text-white/90">{error}</p>}
			</form>

			{scan && (
				<div className="mt-6 space-y-6">
					<section className={PANEL}>
						<PanelEyebrow color={LEO}>Brand kit</PanelEyebrow>
						<div className="flex items-center gap-3">
							{scan.logo && <img src={scan.logo} alt="" className="size-12 rounded-xl bg-white object-contain p-1" />}
							<div className="min-w-0">
								<h2 className="text-xl font-medium tracking-[-0.02em] text-white">{scan.name || 'Your business'}</h2>
								{scan.tagline && <p className="text-sm text-white/55">{scan.tagline}</p>}
							</div>
						</div>
						<p className="mt-3 text-sm text-white/80">{scan.about}</p>
						<dl className="mt-4 grid grid-cols-1 gap-3 text-sm sm:grid-cols-3">
							<div>
								<dt className={FIELD_LABEL}>Type</dt>
								<dd className="text-white">{scan.category}</dd>
							</div>
							<div>
								<dt className={FIELD_LABEL}>Voice</dt>
								<dd className="text-white">{scan.tone}</dd>
							</div>
							<div>
								<dt className={FIELD_LABEL}>Customers</dt>
								<dd className="text-white">{scan.audience}</dd>
							</div>
						</dl>
						{scan.colors.length > 0 && (
							<div className="mt-4 flex gap-2">
								{scan.colors.map((c) => (
									<span key={c} title={c} className="size-7 rounded-full border border-white/15" style={{ background: c }} />
								))}
							</div>
						)}
					</section>

					<section className={PANEL}>
						<PanelEyebrow color={LEO}>{scan.gaps.length === 0 ? 'Nothing obvious is missing' : `${scan.gaps.length} things that may cost you enquiries`}</PanelEyebrow>
						{scan.gaps.length === 0 && <p className="text-sm text-white/70">Your page already has the basics that help people get in touch.</p>}
						<ul className="space-y-2">
							{scan.gaps.map((g) => (
								<li key={g.id} className="rounded-2xl border border-white/10 bg-black/30 p-3">
									<p className="text-sm font-medium text-white">{g.title}</p>
									<p className="text-[13px] text-white/55">{g.why}</p>
								</li>
							))}
						</ul>
					</section>

					{est && (
						<section className={PANEL} style={{ borderColor: `${LEO}55` }}>
							<PanelEyebrow color={LEO}>Rough monthly estimate</PanelEyebrow>
							<p className="text-3xl font-medium tracking-[-0.02em] text-white">
								{est.enquiriesLow} to {est.enquiriesHigh} missed enquiries
							</p>
							{est.valueHighInr > 0 && (
								<p className="mt-1 text-lg text-white/70">
									about {inr(est.valueLowInr)} to {inr(est.valueHighInr)}
								</p>
							)}
							<p className="mt-3 text-[13px] text-white/50">This is a guess from typical small-business numbers, not your real traffic. How we worked it out:</p>
							<ul className="mt-1 list-disc pl-5 text-[13px] text-white/50">
								{est.assumptions.map((a) => (
									<li key={a}>{a}</li>
								))}
							</ul>
						</section>
					)}

					<div className={PANEL}>
						<div className="flex flex-wrap gap-3">
							<button type="button" disabled={saving} onClick={() => requireAuth({ actionContext: 'to save your business', onSuccess: () => void keep(scan) })} className={BTN_ACCENT} style={accentButton(LEO)}>
								{saving ? 'Saving…' : 'Save as my business and meet my team'}
							</button>
							<Link to="/" className={BTN_GHOST}>
								Build me a better site
							</Link>
						</div>
						<p className="mt-3 text-[13px] text-white/45">Saving gives John, Maria and Anni this profile to work from. You can edit it any time.</p>
					</div>
				</div>
			)}
		</main>
	);
}
