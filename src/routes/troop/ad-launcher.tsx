import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { apiClient, type MetaAdRow, type MetaStatus } from '@/lib/api-client';
import { drawPicture } from '@/lib/make-media';
import { toJpegDataUrl } from '@/components/meta-post-dialog';
import { INPUT, PANEL } from './troop-shared';

const PINK = '#ec4899';

interface Props {
	appId: string;
	brand: string;
	meta: MetaStatus | null;
}

/** Paid click-to-WhatsApp ads: John writes the text and picture, the owner sets budget and confirms. */
export function AdLauncher({ appId, brand, meta }: Props) {
	const [text, setText] = useState('');
	const [headline, setHeadline] = useState('');
	const [picture, setPicture] = useState('');
	const [budget, setBudget] = useState(300);
	const [days, setDays] = useState(5);
	const [number, setNumber] = useState('');
	const [busy, setBusy] = useState('');
	const [ads, setAds] = useState<MetaAdRow[]>([]);

	useEffect(() => {
		if (!meta?.adsReady) return;
		apiClient.getMetaAds().then((r) => setAds(r.data?.ads.filter((a) => a.appId === appId) ?? [])).catch(() => undefined);
		apiClient.getAnniStatus().then((r) => r.data?.displayNumber && setNumber(r.data.displayNumber.replace(/\D/g, ''))).catch(() => undefined);
	}, [meta?.adsReady, appId]);

	if (!meta?.connected) return null;
	if (!meta.adsReady) {
		return (
			<div className={`${PANEL} mt-4`}>
				<div className="text-sm font-medium text-white">Run ads on Meta</div>
				<div className="mt-1 text-[13px] text-white/55">Press "Allow ads" above, pick the same Facebook account, and John can launch click-to-WhatsApp ads. You need an ad account with a payment method in Meta Ads Manager.</div>
			</div>
		);
	}

	const write = async () => {
		setBusy('write');
		try {
			const res = await apiClient.generateLouieAds({ appId, goal: 'Get customers to message us on WhatsApp from a Facebook or Instagram ad', budgetInr: budget * days });
			const ad = res.data?.content.metaAds?.[0];
			const creative = res.data?.content.creatives?.[0];
			if (!ad) throw new Error('John had no ad ready. Try again.');
			setText(ad.primaryText);
			setHeadline(ad.headline);
			setPicture(await drawPicture(appId, creative?.imagePrompt || creative?.visual || ad.headline, creative?.overlayText || ad.headline, brand, PINK, { cta: 'Chat on WhatsApp' }));
		} catch (error) {
			toast.error(error instanceof Error ? error.message : 'John could not write the ad');
		}
		setBusy('');
	};

	const launch = async () => {
		if (!picture) return toast.error('Let John write the ad first');
		if (!window.confirm(`Start this ad now? Meta will charge up to ₹${budget} a day for ${days} days.`)) return;
		setBusy('launch');
		try {
			const res = await apiClient.launchMetaAd({ appId, message: text, image: await toJpegDataUrl(picture), dailyBudget: budget, days, whatsappNumber: number });
			const ad = res.data?.ad;
			if (ad?.status === 'active') toast.success('Your ad is live. Chats will appear with Anni.');
			else toast.error(`Meta did not start the ad: ${ad?.error ?? 'unknown reason'}`);
			if (ad) setAds((a) => [ad, ...a]);
		} catch {
			// the API client already shows the reason
		}
		setBusy('');
	};

	return (
		<div className={`${PANEL} mt-4`}>
			<div className="text-sm font-medium text-white">Run an ad on Facebook and Instagram</div>
			<div className="mt-1 text-[13px] text-white/55">Customers who tap the ad open WhatsApp, and Anni answers them. Ad account: {meta.adAccountName}</div>
			<button type="button" onClick={() => void write()} disabled={busy !== ''} className="mt-3 rounded-full px-4 py-1.5 text-sm font-medium text-black disabled:opacity-50" style={{ background: PINK }}>
				{busy === 'write' ? 'John is writing…' : text ? 'Write another' : 'Let John write the ad'}
			</button>
			{picture && (
				<div className="mt-4 grid gap-4 sm:grid-cols-[180px_1fr]">
					<img src={picture} alt="Ad preview" className="w-full rounded-xl border border-white/10" />
					<div className="space-y-2">
						{headline && <div className="text-[13px] text-white/55">Headline: {headline}</div>}
						<textarea value={text} onChange={(e) => setText(e.target.value)} rows={4} maxLength={500} className={INPUT} />
						<div className="grid grid-cols-3 gap-2 text-[13px] text-white/60">
							<label>
								Per day (₹)
								<input type="number" min={100} max={50000} value={budget} onChange={(e) => setBudget(Number(e.target.value))} className={INPUT} />
							</label>
							<label>
								Days
								<input type="number" min={1} max={30} value={days} onChange={(e) => setDays(Number(e.target.value))} className={INPUT} />
							</label>
							<label>
								WhatsApp number
								<input value={number} onChange={(e) => setNumber(e.target.value.replace(/\D/g, ''))} placeholder="919876543210" className={INPUT} />
							</label>
						</div>
						<button type="button" onClick={() => void launch()} disabled={busy !== '' || text.trim().length < 5 || number.length < 10} className="rounded-full bg-white px-5 py-2 text-sm font-medium text-black disabled:opacity-40">
							{busy === 'launch' ? 'Starting…' : `Start ad (₹${budget * days} total at most)`}
						</button>
					</div>
				</div>
			)}
			{ads.length > 0 && (
				<div className="mt-4 space-y-1 border-t border-white/10 pt-3 text-[13px] text-white/60">
					{ads.slice(0, 5).map((a) => (
						<div key={a.id} className="flex justify-between gap-3">
							<span className="line-clamp-1">{a.message}</span>
							<span className="shrink-0">{a.status === 'active' ? `Live, ₹${a.dailyBudget}/day` : `Failed: ${a.error}`}</span>
						</div>
					))}
				</div>
			)}
		</div>
	);
}
