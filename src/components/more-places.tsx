import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { apiClient, type CaptionPlatform, type PlatformCaptions, type SocialPlatform, type SocialPostRow, type SocialStatus } from '@/lib/api-client';
import { toJpegDataUrl } from '@/lib/to-jpeg';

const PINK = '#ec4899';

/** Places John posts to directly once the owner connects them. */
const DIRECT: Array<{ id: SocialPlatform; label: string; needs: 'any' | 'video' | 'still'; note: string }> = [
	{ id: 'linkedin', label: 'LinkedIn', needs: 'any', note: 'Your profile' },
	{ id: 'threads', label: 'Threads', needs: 'any', note: 'Your Threads' },
	{ id: 'youtube', label: 'YouTube Shorts', needs: 'video', note: 'Videos only' },
	{ id: 'gbp', label: 'Google Maps listing', needs: 'still', note: 'Pictures and text' },
];

const CAPTION_OF: Record<SocialPlatform, CaptionPlatform> = { linkedin: 'linkedin', threads: 'threads', youtube: 'youtube', gbp: 'google' };

/** Places the owner shares to with one tap, with the caption and picture ready. */
const SHARES: Array<{ id: CaptionPlatform | 'phone'; label: string; stillOnly?: boolean }> = [
	{ id: 'phone', label: 'Share from phone' },
	{ id: 'whatsapp', label: 'WhatsApp' },
	{ id: 'linkedin', label: 'LinkedIn' },
	{ id: 'x', label: 'X' },
	{ id: 'threads', label: 'Threads' },
	{ id: 'pinterest', label: 'Pinterest', stillOnly: true },
	{ id: 'telegram', label: 'Telegram' },
];

function shareUrl(id: CaptionPlatform, text: string, media: string, link: string): string {
	const withLink = link ? `${text}\n\n${link}` : text;
	const q = (params: Record<string, string>) => new URLSearchParams(params).toString();
	switch (id) {
		case 'whatsapp':
			return `https://wa.me/?${q({ text: `${withLink}\n${media}` })}`;
		case 'linkedin':
			return `https://www.linkedin.com/feed/?${q({ shareActive: 'true', text: `${withLink}\n${media}` })}`;
		case 'x':
			return `https://x.com/intent/post?${q({ text, url: link || media })}`;
		case 'threads':
			return `https://www.threads.net/intent/post?${q({ text: withLink })}`;
		case 'pinterest':
			return `https://www.pinterest.com/pin/create/button/?${q({ url: link || media, media, description: text })}`;
		case 'telegram':
			return `https://t.me/share/url?${q({ url: link || media, text })}`;
		default:
			return '';
	}
}

interface Props {
	appId: string;
	/** The caption written for Facebook and Instagram; John adapts it for every other place. */
	text: string;
	image?: string | null;
	/** A video from John's library. */
	videoId?: string;
}

export function MorePlaces({ appId, text, image, videoId }: Props) {
	const [status, setStatus] = useState<SocialStatus | null>(null);
	const [chosen, setChosen] = useState<SocialPlatform[]>([]);
	const [captions, setCaptions] = useState<PlatformCaptions | null>(null);
	const [captionsFor, setCaptionsFor] = useState('');
	const [shared, setShared] = useState<{ url: string; link: string } | null>(null);
	const [busy, setBusy] = useState('');
	const [results, setResults] = useState<SocialPostRow[]>([]);
	const [phoneFile, setPhoneFile] = useState<File | null>(null);
	const kind = videoId ? 'video' : image ? 'still' : 'text';

	const refresh = useCallback(async () => {
		const res = await apiClient.getSocialStatus().catch(() => null);
		if (res?.data) setStatus(res.data);
	}, []);

	useEffect(() => {
		void refresh();
		// The owner may connect an account in another tab; check again when they come back.
		const back = () => {
			if (document.visibilityState === 'visible') void refresh();
		};
		document.addEventListener('visibilitychange', back);
		return () => document.removeEventListener('visibilitychange', back);
	}, [refresh]);

	/** Captions written for each platform from the current text, written once per text. */
	const platformCaptions = async (): Promise<PlatformCaptions | null> => {
		if (captions && captionsFor === text) return captions;
		if (text.trim().length < 2) {
			toast.message('Write the caption first');
			return null;
		}
		const res = await apiClient.writePlatformCaptions(appId, text, Boolean(videoId)).catch(() => null);
		if (!res?.data) return null;
		setCaptions(res.data);
		setCaptionsFor(text);
		return res.data;
	};

	const mediaForShare = async (): Promise<{ url: string; link: string } | null> => {
		if (shared) return shared;
		const media = videoId ? { videoId } : image ? { image: await toJpegDataUrl(image) } : null;
		if (!media) return { url: '', link: '' };
		const res = await apiClient.prepareShare(appId, media).catch(() => null);
		if (!res?.data) return null;
		setShared(res.data);
		return res.data;
	};

	const accountOf = (id: SocialPlatform) => status?.accounts.find((a) => a.platform === id);
	const fits = (needs: 'any' | 'video' | 'still') => needs === 'any' || (needs === 'video' ? kind === 'video' : kind !== 'video');

	const connect = async (id: SocialPlatform) => {
		const res = await apiClient.connectSocial(id).catch(() => null);
		if (res?.data?.url) window.open(res.data.url, '_blank', 'noopener');
	};

	const toggle = (id: SocialPlatform) => setChosen((list) => (list.includes(id) ? list.filter((p) => p !== id) : [...list, id]));

	const post = async () => {
		setBusy('post');
		try {
			const written = await platformCaptions();
			if (!written) throw new Error('John could not write the captions');
			const texts = Object.fromEntries(chosen.map((p) => [p, written.captions[CAPTION_OF[p]]]));
			const res = await apiClient.postSocial({
				appId,
				platforms: chosen,
				texts,
				videoId,
				image: !videoId && image ? await toJpegDataUrl(image) : undefined,
				title: written.youtubeTitle,
			});
			const posts = res.data?.posts ?? [];
			setResults(posts);
			const ok = posts.filter((p) => p.status === 'posted').length;
			if (ok) toast.success(`Posted on ${ok} more place${ok === 1 ? '' : 's'}`);
			if (ok < posts.length) toast.error('Some places did not take the post. See the reasons below.');
		} catch (e) {
			toast.error(e instanceof Error ? e.message : 'Could not post');
		}
		setBusy('');
	};

	const share = async (id: CaptionPlatform | 'phone') => {
		// The tab opens straight away, while the tap still counts, and is filled in once the caption is ready.
		const tab = id === 'phone' ? null : window.open('', '_blank');
		if (tab) tab.opener = null;
		setBusy(id);
		try {
			const [written, media] = await Promise.all([platformCaptions(), mediaForShare()]);
			if (!media) throw new Error('Could not prepare the picture');
			if (id === 'phone') {
				const words = written?.captions.whatsapp ?? text;
				let file = phoneFile;
				if (!file && media.url) {
					const r = await fetch(media.url);
					file = new File([await r.blob()], videoId ? 'video.mp4' : 'post.jpg', { type: r.headers.get('content-type') ?? (videoId ? 'video/mp4' : 'image/jpeg') });
					setPhoneFile(file);
				}
				const data: ShareData = file && navigator.canShare?.({ files: [file] }) ? { files: [file], text: words } : { text: [words, media.link].filter(Boolean).join('\n\n') };
				await navigator.share(data);
			} else {
				const url = shareUrl(id, written?.captions[id] ?? text, media.url, media.link);
				if (tab) tab.location.href = url;
				else window.location.href = url;
			}
		} catch (e) {
			tab?.close();
			if (e instanceof DOMException && e.name === 'NotAllowedError') toast.message('Ready. Tap Share from phone again.');
			else if (!(e instanceof DOMException && e.name === 'AbortError')) toast.error(e instanceof Error ? e.message : 'Could not share');
		}
		setBusy('');
	};

	const canPhoneShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';
	const direct = DIRECT.filter((d) => status?.available.includes(d.id) && fits(d.needs));

	return (
		<div className="mt-5 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
			<div className="text-sm font-medium text-white">More places</div>
			<p className="mt-0.5 text-[13px] text-white/60">John rewrites the caption for each place so it fits how people read there.</p>

			{direct.length > 0 && (
				<>
					<div className="mt-4 text-[11px] tracking-[0.14em] text-white/60">JOHN POSTS FOR YOU</div>
					<div className="mt-2 flex flex-wrap gap-2">
						{direct.map((d) => {
							const account = accountOf(d.id);
							if (!account) {
								return (
									<button key={d.id} type="button" onClick={() => void connect(d.id)} className="rounded-full border border-dashed border-white/25 px-3.5 py-1.5 text-[13px] text-white/80 hover:bg-white/10">
										Connect {d.label}
									</button>
								);
							}
							const on = chosen.includes(d.id);
							return (
								<button
									key={d.id}
									type="button"
									onClick={() => toggle(d.id)}
									title={account.name}
									className={`rounded-full border px-3.5 py-1.5 text-[13px] transition-colors ${on ? 'border-transparent text-black' : 'border-white/20 text-white/85 hover:bg-white/10'}`}
									style={on ? { background: PINK } : undefined}
								>
									{d.label} · {account.name}
								</button>
							);
						})}
					</div>
					{chosen.length > 0 && (
						<button type="button" disabled={busy !== '' || text.trim().length < 2} onClick={() => void post()} className="mt-3 rounded-full px-5 py-2 text-sm font-semibold text-black disabled:opacity-50" style={{ background: PINK }}>
							{busy === 'post' ? 'Posting…' : `Post on ${chosen.length} more place${chosen.length === 1 ? '' : 's'}`}
						</button>
					)}
					{results.length > 0 && (
						<ul className="mt-3 space-y-1 text-[13px]">
							{results.map((r) => (
								<li key={r.id} className={r.status === 'posted' ? 'text-emerald-300' : 'text-amber-300'}>
									{DIRECT.find((d) => d.id === r.platform)?.label}:{' '}
									{r.status === 'posted' ? (
										<a href={r.url ?? '#'} target="_blank" rel="noreferrer" className="underline">
											posted, open it
										</a>
									) : (
										r.error
									)}
								</li>
							))}
						</ul>
					)}
				</>
			)}

			<div className="mt-4 text-[11px] tracking-[0.14em] text-white/60">SHARE WITH ONE TAP</div>
			<div className="mt-2 flex flex-wrap gap-2">
				{SHARES.filter((s) => (s.id === 'phone' ? canPhoneShare : !(s.stillOnly && kind !== 'still'))).map((s) => (
					<button key={s.id} type="button" disabled={busy !== ''} onClick={() => void share(s.id)} className="rounded-full border border-white/20 px-3.5 py-1.5 text-[13px] text-white/85 hover:bg-white/10 disabled:opacity-50">
						{busy === s.id ? 'Opening…' : s.label}
					</button>
				))}
			</div>

			{captions && captionsFor === text && (
				<details className="mt-3 text-[13px] text-white/70">
					<summary className="cursor-pointer text-white/80">See the caption for each place</summary>
					<div className="mt-2 space-y-2">
						{(Object.entries(captions.captions) as Array<[CaptionPlatform, string]>).map(([p, c]) => (
							<div key={p} className="rounded-xl bg-black/30 p-2">
								<div className="text-[11px] uppercase tracking-wider text-white/50">{p}</div>
								<div className="whitespace-pre-wrap">{c}</div>
							</div>
						))}
					</div>
				</details>
			)}
		</div>
	);
}

/** Connect or disconnect the places John posts to beyond Facebook and Instagram. */
export function SocialAccounts() {
	const [status, setStatus] = useState<SocialStatus | null>(null);
	const [busy, setBusy] = useState('');

	const refresh = useCallback(async () => {
		const res = await apiClient.getSocialStatus().catch(() => null);
		if (res?.data) setStatus(res.data);
	}, []);

	useEffect(() => {
		const url = new URL(window.location.href);
		const result = url.searchParams.get('social');
		if (result) {
			const platform = url.searchParams.get('platform');
			const adNetwork = platform === 'google_ads' ? 'Google Ads' : platform === 'linkedin_ads' ? 'LinkedIn Ads' : '';
			const label = adNetwork || (DIRECT.find((d) => d.id === platform)?.label ?? 'Your account');
			if (result === 'connected') toast.success(adNetwork ? `${label} connected. John can run ads there now.` : `${label} connected. John can post there now.`);
			else toast.error(`Could not connect. ${url.searchParams.get('reason') ?? 'Please try again.'}`);
			for (const key of ['social', 'platform', 'reason']) url.searchParams.delete(key);
			window.history.replaceState(null, '', url.toString());
		}
		void refresh();
	}, [refresh]);

	const offered = DIRECT.filter((d) => status?.available.includes(d.id));
	if (offered.length === 0) return null;

	const connect = async (id: SocialPlatform) => {
		setBusy(id);
		const res = await apiClient.connectSocial(id).catch(() => null);
		if (res?.data?.url) {
			window.location.href = res.data.url;
			return;
		}
		setBusy('');
	};

	const unlink = async (id: SocialPlatform) => {
		setBusy(id);
		await apiClient.disconnectSocial(id).catch(() => null);
		await refresh();
		setBusy('');
	};

	return (
		<div className="mt-4 border-t border-white/10 pt-4">
			<div className="text-[11px] tracking-[0.14em] text-white/60">ALSO POST ON</div>
			<div className="mt-2 flex flex-wrap gap-2">
				{offered.map((d) => {
					const account = status?.accounts.find((a) => a.platform === d.id);
					return account ? (
						<span key={d.id} className="flex items-center gap-2 rounded-full border border-emerald-300/40 bg-emerald-300/10 px-3.5 py-1.5 text-[13px] text-white">
							{d.label} · {account.name}
							<button type="button" disabled={busy !== ''} onClick={() => void unlink(d.id)} className="text-white/55 underline disabled:opacity-50">
								Disconnect
							</button>
						</span>
					) : (
						<button key={d.id} type="button" disabled={busy !== ''} onClick={() => void connect(d.id)} className="rounded-full border border-dashed border-white/25 px-3.5 py-1.5 text-[13px] text-white/85 hover:bg-white/10 disabled:opacity-50">
							{busy === d.id ? 'Opening…' : `Connect ${d.label}`}
						</button>
					);
				})}
			</div>
			<p className="mt-2 text-[12px] text-white/55">WhatsApp, X, Pinterest and Telegram need no setup: share with one tap from any post.</p>
		</div>
	);
}
