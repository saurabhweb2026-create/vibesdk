import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { GlobeIcon } from '@phosphor-icons/react';
import { toast } from 'sonner';
import { apiClient, ApiError, type DomainState } from '@/lib/api-client';
import { openUpgrade } from '@/lib/upgrade';
import { maskVendorNames } from '@/routes/chat/utils/vendor-mask';
import { DomainShop } from './domain-shop';

/** Connect a website to the owner's own domain. Shows the DNS records to add and the live status. */
export function DomainButton({ appId }: { appId: string }) {
	const [open, setOpen] = useState(false);
	const [domain, setDomain] = useState<DomainState | null>(null);
	const [input, setInput] = useState('');
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState('');
	const [mode, setMode] = useState<'buy' | 'own'>('buy');

	const load = useCallback(async () => {
		try {
			const res = await apiClient.getDomain(appId);
			setDomain(res.data?.domain ?? null);
		} catch {
			// the API client already shows the reason
		}
	}, [appId]);

	useEffect(() => {
		if (open) void load();
	}, [open, load]);

	const connect = async () => {
		setBusy(true);
		setError('');
		try {
			const res = await apiClient.connectDomain(appId, input);
			setDomain(res.data?.domain ?? null);
			setInput('');
		} catch (e) {
			if (e instanceof ApiError && e.status === 402) {
				setOpen(false);
				openUpgrade({ reason: 'domain' });
				setBusy(false);
				return;
			}
			setError(maskVendorNames(e instanceof Error ? e.message : 'Could not connect the domain. Please try again.'));
		}
		setBusy(false);
	};

	// Domains are part of a paid plan: people without one see the upgrade window instead.
	const openOrUpgrade = async () => {
		try {
			const res = await apiClient.getBillingStatus();
			if (res.data && !res.data.canLaunch) {
				openUpgrade({ reason: 'domain' });
				return;
			}
		} catch {
			// if the plan cannot be read, the server still decides when the domain is connected
		}
		setOpen(true);
	};

	const copy = async (value: string) => {
		try {
			await navigator.clipboard.writeText(value);
			toast.success('Copied');
		} catch {
			toast.error('Could not copy, please select the text');
		}
	};

	const remove = async () => {
		setBusy(true);
		try {
			await apiClient.removeDomain(appId);
			setDomain(null);
			toast.success('Domain disconnected');
		} catch {
			// the API client already shows the reason
		}
		setBusy(false);
	};

	return (
		<>
			<button
				type="button"
				onClick={() => void openOrUpgrade()}
				aria-label="Domain"
				className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-kumo-line px-2 text-sm font-medium text-text-primary hover:bg-kumo-elevated sm:px-3"
			>
				<GlobeIcon className="size-3.5" weight="duotone" />
				<span className="max-sm:sr-only">Domain</span>
			</button>
			{open &&
				createPortal(
					<div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm" onClick={() => setOpen(false)}>
						<div className="max-h-[90dvh] w-full max-w-xl overflow-y-auto rounded-3xl border border-white/10 bg-[#0b0b14]/95 p-5 text-white shadow-2xl sm:p-6" onClick={(e) => e.stopPropagation()}>
							<div className="flex items-start justify-between gap-3">
								<div>
									<h2 className="font-display text-2xl font-bold">Your own domain</h2>
									<p className="mt-1 text-sm text-white/60">Show this website on its own address, like www.mybakery.com.</p>
								</div>
								<button type="button" onClick={() => setOpen(false)} className="rounded-full bg-white/10 px-3 py-1 text-sm hover:bg-white/20">Done</button>
							</div>

							{!domain && (
								<div className="mt-5 inline-flex rounded-xl bg-white/5 p-1 text-sm">
									{([['buy', 'Get a new domain'], ['own', 'I already have one']] as const).map(([id, label]) => (
										<button
											key={id}
											type="button"
											onClick={() => setMode(id)}
											className={`rounded-lg px-3 py-1.5 font-medium ${mode === id ? 'bg-white/15 text-white' : 'text-white/55 hover:text-white'}`}
										>
											{label}
										</button>
									))}
								</div>
							)}

							{!domain && mode === 'buy' ? (
								<DomainShop appId={appId} onDone={() => void load()} />
							) : !domain ? (
								<div className="mt-5 flex flex-wrap gap-2">
									<input
										value={input}
										onChange={(e) => setInput(e.target.value)}
										placeholder="www.example.com"
										className="min-w-0 flex-1 rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-sm outline-none focus:border-[#ec4899]"
									/>
									<button
										type="button"
										disabled={busy || input.trim().length < 4}
										onClick={() => void connect()}
										className="rounded-xl bg-gradient-to-r from-[#3b82f6] to-[#ec4899] px-4 py-2 text-sm font-semibold disabled:opacity-50"
									>
										{busy ? 'Connecting…' : 'Connect'}
									</button>
									{error && <p className="mt-3 w-full text-sm text-red-300">{error}</p>}
								</div>
							) : (
								<div className="mt-5">
									<div className="flex items-center justify-between rounded-xl border border-white/10 bg-white/5 px-4 py-3">
										<span className="font-medium">{domain.hostname}</span>
										<span className={`rounded-full px-3 py-0.5 text-xs font-semibold ${domain.status === 'active' ? 'bg-emerald-500/20 text-emerald-300' : domain.status === 'failed' ? 'bg-red-500/20 text-red-300' : 'bg-amber-500/20 text-amber-300'}`}>
											{domain.status === 'active' ? 'Live' : domain.status === 'failed' ? 'Problem' : 'Waiting for DNS'}
										</span>
									</div>
									<p className="mt-3 text-sm text-white/65">{domain.note}</p>
									{domain.records.map((r) => (
										<div key={`${r.type}-${r.name}`} className="mt-2 rounded-xl border border-white/10 bg-black/40 p-3 font-mono text-xs">
											{([['Type', r.type], ['Name', r.name], ['Value', r.value]] as const).map(([label, value]) => (
												<div key={label} className="flex items-center justify-between gap-3 py-0.5">
													<div className="min-w-0 break-all"><span className="text-white/45">{label} </span>{value}</div>
													<button type="button" onClick={() => void copy(value)} className="shrink-0 rounded-md bg-white/10 px-2 py-0.5 font-sans text-[11px] hover:bg-white/20">Copy</button>
												</div>
											))}
										</div>
									))}
									<div className="mt-4 flex gap-2">
										<button type="button" onClick={() => void load()} className="rounded-xl bg-white/10 px-4 py-2 text-sm hover:bg-white/20">Check again</button>
										<button type="button" disabled={busy} onClick={() => void remove()} className="rounded-xl px-4 py-2 text-sm text-red-300 hover:bg-red-500/10">Disconnect</button>
									</div>
								</div>
							)}
						</div>
					</div>,
					document.body,
				)}
		</>
	);
}
