import { useEffect, useState } from 'react';
import { CheckCircleIcon, WarningCircleIcon } from '@phosphor-icons/react';
import { apiClient, type WhatsAppLineStatus } from '@/lib/api-client';

const SETTINGS: Array<{ key: keyof WhatsAppLineStatus['settings']; name: string; help: string }> = [
	{ key: 'phoneId', name: 'ALWAYSBRO_WA_PHONE_ID', help: 'Phone number ID from WhatsApp > API Setup' },
	{ key: 'businessId', name: 'ALWAYSBRO_WA_BUSINESS_ID', help: 'WhatsApp Business Account ID from the same page' },
	{ key: 'number', name: 'ALWAYSBRO_WA_NUMBER', help: 'The number owners message, with country code, for example 919876543210' },
	{ key: 'token', name: 'ALWAYSBRO_WA_TOKEN', help: 'Access token (secret)' },
	{ key: 'appSecret', name: 'META_APP_SECRET', help: 'Meta app secret (secret), so messages can be trusted' },
];

/** Admin check and one-tap connect for AlwaysBro's own WhatsApp line. */
export function WhatsAppLineAdmin() {
	const [status, setStatus] = useState<WhatsAppLineStatus | null>(null);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState('');

	const load = async () => {
		const res = await apiClient.getWhatsAppLine().catch(() => null);
		if (res?.data) setStatus(res.data);
	};

	useEffect(() => {
		void load();
	}, []);

	const connect = async () => {
		setBusy(true);
		setError('');
		try {
			const res = await apiClient.connectWhatsAppLine();
			if (res.data) setStatus(res.data);
		} catch (e) {
			setError(e instanceof Error ? e.message : 'Could not connect');
		}
		setBusy(false);
	};

	if (!status) return null;
	const ready = Object.values(status.settings).every(Boolean);

	return (
		<section className="mt-8 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
			<div className="flex flex-wrap items-center justify-between gap-3">
				<h2 className="font-display text-xl font-semibold">AlwaysBro WhatsApp line</h2>
				{status.connected ? (
					<span className="flex items-center gap-1.5 text-sm text-[#86efac]">
						<CheckCircleIcon className="size-4" weight="fill" /> Receiving messages
					</span>
				) : (
					<span className="flex items-center gap-1.5 text-sm text-amber-300">
						<WarningCircleIcon className="size-4" weight="fill" /> Not receiving messages yet
					</span>
				)}
			</div>
			<p className="mt-1 text-sm text-white/55">The number owners message to talk to their team. Add these settings to this Worker in Cloudflare, then press Connect.</p>
			<ul className="mt-4 space-y-2 text-sm">
				{SETTINGS.map((s) => (
					<li key={s.key} className="flex items-start gap-2">
						{status.settings[s.key] ? <CheckCircleIcon className="mt-0.5 size-4 shrink-0 text-[#86efac]" weight="fill" /> : <WarningCircleIcon className="mt-0.5 size-4 shrink-0 text-white/30" />}
						<span>
							<code className="text-white">{s.name}</code> <span className="text-white/50">{s.help}</span>
						</span>
					</li>
				))}
			</ul>
			{status.displayNumber && (
				<p className="mt-4 text-sm text-white/75">
					Meta says this line is <span className="font-medium text-white">{status.displayNumber}</span>
					{status.verifiedName ? ` (${status.verifiedName})` : ''}.
				</p>
			)}
			{(status.error || error) && <p className="mt-3 text-sm text-red-300">{error || status.error}</p>}
			<div className="mt-4 flex flex-wrap items-center gap-3">
				<button type="button" disabled={!ready || busy} onClick={() => void connect()} className="rounded-full bg-[#25d366] px-5 py-2 text-sm font-semibold text-[#03170a] disabled:opacity-40">
					{busy ? 'Connecting…' : status.connected ? 'Connect again' : 'Connect'}
				</button>
				<button type="button" onClick={() => void load()} className="rounded-full border border-white/15 px-4 py-2 text-sm text-white/75 hover:bg-white/5">
					Check again
				</button>
				<span className="text-xs text-white/40">Messages go to {status.webhookUrl}</span>
			</div>
		</section>
	);
}
