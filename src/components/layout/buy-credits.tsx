import { useCallback, useEffect, useRef, useState } from 'react';
import { Coins } from 'lucide-react';
import { CREDIT_COSTS, FREE_DAILY_CREDITS, formatRupees, type PaidPlanId } from 'shared/pricing';
import { useAuth } from '@/contexts/auth-context';
import { apiClient } from '@/lib/api-client';
import type { BillingStatusData } from '@/lib/api-client';
import { onUpgrade, PLAN_PICK_KEY, type UpgradeReason } from '@/lib/upgrade';
import { OrangeButton } from '@/components/shared/OrangeButton';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';

interface CheckoutSuccess {
	razorpay_payment_id: string;
	razorpay_subscription_id?: string;
	razorpay_order_id?: string;
	razorpay_signature: string;
}

declare global {
	interface Window {
		Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
	}
}

const REASON_TEXT: Record<UpgradeReason, { title: string; body: string }> = {
	launch: { title: 'Launch your website', body: 'Your preview is ready. The Jack plan puts it live on the internet without the AlwaysBro watermark.' },
	domain: { title: 'Use your own domain', body: 'Connecting your own address like www.yourbusiness.com is part of the Jack plan.' },
	credits: { title: 'You are out of credits', body: 'Top up credits or take a plan that comes with credits every month.' },
	plans: { title: 'Pick your team', body: 'Start with one teammate or take everyone. Change any time.' },
};

const ACCENT = '#8bf0c4';

const ORDER: PaidPlanId[] = ['basic', 'louie', 'jack', 'anni', 'pro'];

function loadRazorpay(): Promise<boolean> {
	if (window.Razorpay) return Promise.resolve(true);
	return new Promise((resolve) => {
		const script = document.createElement('script');
		script.src = 'https://checkout.razorpay.com/v1/checkout.js';
		script.onload = () => resolve(true);
		script.onerror = () => resolve(false);
		document.body.appendChild(script);
	});
}

const fail = (error: unknown, fallback: string) =>
	error instanceof Error && error.message && error.message.length < 160 ? error.message : fallback;

const when = (ms: number) => new Date(ms).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });

export function BuyCredits() {
	const { user } = useAuth();
	const userId = user?.id;
	const [open, setOpen] = useState(false);
	const [reason, setReason] = useState<UpgradeReason>('plans');
	const [status, setStatus] = useState<BillingStatusData | null>(null);
	const [busy, setBusy] = useState<string | null>(null);
	const [message, setMessage] = useState('');
	const [highlight, setHighlight] = useState<PaidPlanId | null>(null);
	const timer = useRef<number | null>(null);

	const refresh = useCallback(async (): Promise<BillingStatusData | null> => {
		try {
			const res = await apiClient.getBillingStatus();
			if (res.data) {
				setStatus(res.data);
				return res.data;
			}
		} catch {
			// the button simply shows no balance
		}
		return null;
	}, []);

	useEffect(() => {
		if (userId) void refresh();
	}, [userId, refresh]);

	useEffect(() => {
		if (!userId) return undefined;
		return onUpgrade((request) => {
			setReason(request.reason);
			setHighlight(request.plan ?? (request.reason === 'launch' || request.reason === 'domain' ? 'basic' : null));
			setMessage('');
			setOpen(true);
			void refresh();
		});
	}, [userId, refresh]);

	// Landing page buttons open the app with ?plan=<id>: show that plan straight away.
	useEffect(() => {
		if (!userId) return;
		let picked: string | null = null;
		try {
			picked = sessionStorage.getItem(PLAN_PICK_KEY);
			sessionStorage.removeItem(PLAN_PICK_KEY);
		} catch {
			picked = null;
		}
		const wanted = new URLSearchParams(window.location.search).get('plan') ?? picked;
		if (wanted && (ORDER as string[]).includes(wanted)) {
			setHighlight(wanted as PaidPlanId);
			setReason('plans');
			setOpen(true);
			const url = new URL(window.location.href);
			url.searchParams.delete('plan');
			window.history.replaceState(null, '', url.toString());
		}
	}, [userId]);

	useEffect(() => () => { if (timer.current) window.clearInterval(timer.current); }, []);

	if (!user) return null;

	const settle = (check: (s: BillingStatusData) => boolean, done: string) => {
		let tries = 0;
		if (timer.current) window.clearInterval(timer.current);
		timer.current = window.setInterval(async () => {
			tries += 1;
			const s = await refresh();
			if (s && check(s)) {
				if (timer.current) window.clearInterval(timer.current);
				setMessage(done);
			} else if (tries >= 15) {
				if (timer.current) window.clearInterval(timer.current);
				setMessage('Payment received. Your plan will update in a moment. Refresh if it does not.');
			}
		}, 2000);
	};

	const subscribe = async (plan: PaidPlanId, name: string) => {
		setBusy(plan);
		setMessage('');
		try {
			if (!(await loadRazorpay()) || !window.Razorpay) {
				setMessage('Could not load the payment window. Please try again.');
				return;
			}
			const res = await apiClient.createSubscription(plan);
			if (!res.data) {
				setMessage('Could not start the subscription. Please try again.');
				return;
			}
			const checkout = new window.Razorpay({
				key: res.data.keyId,
				subscription_id: res.data.subscriptionId,
				name: 'AlwaysBro',
				description: `${name}, billed monthly`,
				prefill: { email: user.email },
				theme: { color: ACCENT },
				modal: { ondismiss: () => setOpen(true) },
				handler: async (paid: CheckoutSuccess) => {
					setOpen(true);
					setMessage('Payment received. Activating your plan...');
					try {
						await apiClient.confirmSubscription(paid.razorpay_payment_id, paid.razorpay_subscription_id ?? '', paid.razorpay_signature);
						await refresh();
						setMessage('Your plan is active. Happy building!');
					} catch {
						settle((s) => s.subscriptions.some((x) => x.plan === plan), 'Your plan is active. Happy building!');
					}
				},
			});
			setOpen(false);
			checkout.open();
		} catch (error) {
			console.error('Subscription start failed', error);
			setMessage(fail(error, 'Something went wrong starting the subscription. Please try again.'));
		} finally {
			setBusy(null);
		}
	};

	const cancel = async (target: PaidPlanId) => {
		if (!window.confirm('Stop renewals? Your plan stays active until the end of the period you already paid for.')) return;
		setBusy('cancel');
		try {
			const res = await apiClient.cancelSubscription(target);
			setMessage(res.data ? 'Renewals stopped. Your plan stays active until the end of this period.' : 'Could not cancel. Please try again.');
			await refresh();
		} catch {
			setMessage('Could not cancel. Please try again.');
		} finally {
			setBusy(null);
		}
	};

	const buyPack = async (packId: string, label: string, credits: number) => {
		setBusy(packId);
		setMessage('');
		try {
			if (!(await loadRazorpay()) || !window.Razorpay) {
				setMessage('Could not load the payment window. Please try again.');
				return;
			}
			const res = await apiClient.createCreditOrder(packId);
			const order = res.data;
			if (!order) {
				setMessage('Could not start the payment. Please try again.');
				return;
			}
			const checkout = new window.Razorpay({
				key: order.keyId,
				order_id: order.orderId,
				amount: order.amount,
				currency: order.currency,
				name: 'AlwaysBro',
				description: `${label}: ${credits} credits`,
				prefill: { email: user.email },
				theme: { color: ACCENT },
				modal: { ondismiss: () => setOpen(true) },
				handler: async (paid: CheckoutSuccess) => {
					setOpen(true);
					setMessage('Payment received. Adding your credits...');
					try {
						await apiClient.confirmPack(paid.razorpay_payment_id, paid.razorpay_order_id ?? order.orderId, paid.razorpay_signature);
						await refresh();
						setMessage('Credits added. Happy building!');
					} catch {
						const before = status?.balance ?? 0;
						settle((s) => s.balance > before, 'Credits added. Happy building!');
					}
				},
			});
			setOpen(false);
			checkout.open();
		} catch (error) {
			console.error('Payment start failed', error);
			setMessage(fail(error, 'Something went wrong starting the payment. Please try again.'));
		} finally {
			setBusy(null);
		}
	};

	const subs = status?.subscriptions ?? [];
	const names = new Map((status?.plans ?? []).map((p) => [p.id, p.name]));
	const owned = subs.map((x) => names.get(x.plan) ?? x.plan);
	const label = owned.length > 0 ? owned.join(' + ') : 'Upgrade';
	const buttonText = status && status.balance > 0 ? `${label} · ${status.balance.toLocaleString('en-IN')} credits` : label;
	const text = REASON_TEXT[reason];
	const plans = [...(status?.plans ?? [])].sort((x, y) => ORDER.indexOf(x.id) - ORDER.indexOf(y.id));

	return (
		<>
			<OrangeButton
				size="sm"
				onClick={() => {
					setReason('plans');
					setHighlight(null);
					setMessage('');
					setOpen(true);
					void refresh();
				}}
				icon={<Coins className="size-4" />}
			>
				{buttonText}
			</OrangeButton>

			<Dialog open={open} onOpenChange={setOpen}>
				<DialogContent className="max-h-[90dvh] max-w-3xl overflow-y-auto rounded-2xl border border-white/10 bg-[#06080b] p-0 text-white shadow-[0_0_80px_rgba(139,240,196,0.08)]">
					<div className="border-b border-white/10 bg-[linear-gradient(180deg,rgba(139,240,196,0.07),transparent)] px-5 py-5 sm:px-7">
						<DialogHeader className="space-y-1.5 text-left">
							<div className="font-label text-[11px] tracking-[0.2em]" style={{ color: ACCENT }}>UPGRADE</div>
							<DialogTitle className="text-2xl font-medium tracking-tight sm:text-3xl">{text.title}</DialogTitle>
							<DialogDescription className="text-sm text-white/55">{text.body}</DialogDescription>
						</DialogHeader>
						<div className="mt-4 grid grid-cols-3 gap-px overflow-hidden rounded-xl border border-white/10 bg-white/10 text-sm">
							<div className="bg-[#06080b] px-3 py-2.5"><div className="font-label text-[10px] tracking-widest text-white/40">PLAN</div><div className="mt-0.5 truncate">{owned.length > 0 ? owned.join(', ') : 'Free'}</div></div>
							<div className="bg-[#06080b] px-3 py-2.5"><div className="font-label text-[10px] tracking-widest text-white/40">CREDITS</div><div className="mt-0.5">{(status?.balance ?? 0) > 0 ? (status?.balance ?? 0).toLocaleString('en-IN') : `${FREE_DAILY_CREDITS} free a day`}</div></div>
							<div className="bg-[#06080b] px-3 py-2.5"><div className="font-label text-[10px] tracking-widest text-white/40">THIS MONTH</div><div className="mt-0.5 truncate">{(status?.media.picturesIncluded ?? 0) + (status?.media.reelsIncluded ?? 0) > 0 ? `${status?.media.picturesLeft} pics, ${status?.media.reelsLeft} reels` : 'None included'}</div></div>
						</div>
					</div>

					<div className="space-y-6 px-5 pb-6 sm:px-7">
						{!status && <p className="text-sm text-white/50">Loading plans...</p>}
						<div className="grid gap-3 sm:grid-cols-2">
							{plans.map((p) => {
								const mine = subs.find((x) => x.plan === p.id);
								const covered = !mine && p.id !== 'pro' && subs.some((x) => x.plan === 'pro');
								const picked = highlight === p.id;
								return (
									<div
										key={p.id}
										className={`flex flex-col rounded-xl border bg-white/[0.02] p-4 transition-colors ${p.id === 'pro' ? 'sm:col-span-2' : ''} ${picked || mine ? 'border-[#8bf0c4]/70 shadow-[0_0_24px_rgba(139,240,196,0.12)]' : 'border-white/10 hover:border-white/25'}`}
									>
										<div className="flex items-start justify-between gap-3">
											<div>
												<div className="font-label text-[10px] tracking-[0.18em] text-white/40">{p.tag.toUpperCase()}</div>
												<div className="mt-1 text-lg font-medium">{p.name}</div>
											</div>
											<div className="text-right"><span className="text-xl font-medium">{formatRupees(p.priceInr)}</span><span className="text-xs text-white/40"> /mo</span></div>
										</div>
										<div className="mt-1 text-sm text-white/60">{p.headline}</div>
										<ul className="mt-3 flex-1 space-y-1 text-[13px] text-white/55">
											{p.includes.map((line) => (
												<li key={line} className="flex gap-2"><span style={{ color: ACCENT }}>+</span><span>{line}</span></li>
											))}
										</ul>
										<div className="mt-4">
											{mine ? (
												<div className="flex items-center gap-3 text-sm text-white/60">
													<span style={{ color: ACCENT }}>{mine.status === 'cancelling' && mine.periodEnd ? `Active until ${when(mine.periodEnd)}` : 'Active'}</span>
													{mine.status === 'active' && (
														<button type="button" disabled={busy !== null} onClick={() => void cancel(p.id)} className="underline">Stop renewals</button>
													)}
												</div>
											) : covered ? (
												<span className="text-sm text-white/50">Included in All in one</span>
											) : (
												<button
													type="button"
													disabled={busy !== null || !p.available}
													onClick={() => void subscribe(p.id, p.name)}
													className="w-full rounded-lg border border-[#8bf0c4]/60 bg-[#8bf0c4]/10 px-3 py-2 text-sm font-medium text-[#8bf0c4] transition-colors hover:bg-[#8bf0c4] hover:text-black disabled:opacity-40"
												>
													{!p.available ? 'Coming soon' : busy === p.id ? 'Please wait...' : `Choose ${p.name}`}
												</button>
											)}
										</div>
									</div>
								);
							})}
						</div>

						<div className="rounded-xl border border-white/10 p-4">
							<div className="font-label text-[11px] tracking-[0.18em] text-white/50">WHAT CREDITS BUY</div>
							<p className="mt-1 text-xs text-white/40">1 credit is about one rupee. Free accounts get {FREE_DAILY_CREDITS} credits every day.</p>
							<div className="mt-2 divide-y divide-white/5 text-sm">
								{CREDIT_COSTS.map((c) => (
									<div key={c.id} className="flex items-center justify-between gap-3 py-1.5">
										<span className="text-white/75">{c.label}<span className="text-white/35"> · {c.per}</span></span>
										<span className="shrink-0 tabular-nums">{c.credits}</span>
									</div>
								))}
							</div>
						</div>

						{(status?.packs ?? []).length > 0 && (
							<div>
								<div className="mb-2 font-label text-[11px] tracking-[0.18em] text-white/50">TOP UP CREDITS</div>
								<div className="grid gap-2 sm:grid-cols-3">
									{(status?.packs ?? []).map((pack) => (
										<button
											key={pack.id}
											type="button"
											disabled={busy !== null}
											onClick={() => void buyPack(pack.id, pack.label, pack.credits)}
											className="rounded-xl border border-white/10 p-3 text-left transition-colors hover:border-[#8bf0c4]/60 hover:bg-white/[0.03] disabled:opacity-40"
										>
											<div className="text-lg">{pack.credits.toLocaleString('en-IN')} <span className="text-sm text-white/45">credits</span></div>
											<div className="mt-1 text-sm" style={{ color: ACCENT }}>{busy === pack.id ? 'Please wait...' : formatRupees(pack.priceInr)}</div>
										</button>
									))}
								</div>
							</div>
						)}

						{(status?.ledger ?? []).length > 0 && (
							<div className="rounded-xl border border-white/10 p-4">
								<div className="font-label text-[11px] tracking-[0.18em] text-white/50">WHERE YOUR CREDITS WENT</div>
								<div className="mt-2 divide-y divide-white/5 text-sm">
									{(status?.ledger ?? []).map((row, i) => (
										<div key={`${row.at}-${i}`} className="flex items-center justify-between gap-3 py-1.5">
											<span className="text-white/70">{row.reason}<span className="text-white/30"> · {when(row.at)}</span></span>
											<span className="tabular-nums" style={{ color: row.delta > 0 ? ACCENT : undefined }}>{row.delta > 0 ? '+' : ''}{row.delta}</span>
										</div>
									))}
								</div>
							</div>
						)}

						{message && <p className="rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 text-sm">{message}</p>}
						<p className="text-xs text-white/35">Payments are handled by Razorpay. Plans renew monthly and you can stop renewals any time.</p>
					</div>
				</DialogContent>
			</Dialog>
		</>
	);
}
