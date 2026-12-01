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
	error instanceof Error && error.message && error.message.length < 100 ? error.message : fallback;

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
				theme: { color: '#f97316' },
				handler: async (paid: CheckoutSuccess) => {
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
			checkout.open();
		} catch (error) {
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
				theme: { color: '#f97316' },
				handler: async (paid: CheckoutSuccess) => {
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
			checkout.open();
		} catch (error) {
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
				<DialogContent className="max-h-[90dvh] max-w-3xl overflow-y-auto rounded-3xl border border-white/10 bg-[#0b0b14]/95 p-4 text-white sm:p-6">
					<DialogHeader>
						<DialogTitle className="font-display text-3xl font-bold">{text.title}</DialogTitle>
						<DialogDescription className="text-white/65">{text.body}</DialogDescription>
					</DialogHeader>

					<div className="flex flex-wrap items-center gap-x-6 gap-y-1 rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-3 text-sm">
						<span><span className="text-white/50">Your plan </span>{owned.length > 0 ? owned.join(', ') : 'Free'}</span>
						<span><span className="text-white/50">Credits </span>{(status?.balance ?? 0).toLocaleString('en-IN')}</span>
						{(status?.media.picturesIncluded ?? 0) + (status?.media.reelsIncluded ?? 0) > 0 && (
							<span><span className="text-white/50">This month </span>{status?.media.picturesLeft} pictures, {status?.media.reelsLeft} reels left</span>
						)}
					</div>

					<div className="grid gap-3 sm:grid-cols-2">
						{plans.map((p) => {
							const mine = subs.find((x) => x.plan === p.id);
							const covered = !mine && p.id !== 'pro' && subs.some((x) => x.plan === 'pro');
							const lit = highlight === p.id || !!mine || p.id === 'pro';
							return (
								<div
									key={p.id}
									className={`relative flex flex-col rounded-2xl border bg-white/[0.04] p-4 ${p.id === 'pro' ? 'sm:col-span-2' : ''}`}
									style={{ borderColor: highlight === p.id || mine ? p.color : 'rgba(255,255,255,0.1)', boxShadow: lit ? `0 0 26px ${p.color}33` : undefined }}
								>
									<div className="text-xs font-semibold uppercase tracking-wide" style={{ color: p.color }}>{p.tag}</div>
									<div className="mt-1 flex items-baseline justify-between gap-3">
										<div className="font-display text-xl font-bold">{p.name}</div>
										<div><span className="text-xl font-semibold">{formatRupees(p.priceInr)}</span><span className="text-sm text-white/50"> / month</span></div>
									</div>
									<div className="mt-1 text-sm text-white/80">{p.headline}</div>
									<ul className="mt-3 flex-1 space-y-1.5 text-sm text-white/65">
										{p.includes.map((line) => (
											<li key={line} className="flex gap-2">
												<span className="mt-1.5 size-1.5 shrink-0 rounded-full" style={{ background: p.color }} />
												<span>{line}</span>
											</li>
										))}
									</ul>
									<div className="mt-3">
										{mine ? (
											<div className="flex items-center gap-3 text-sm text-white/60">
												<span>{mine.status === 'cancelling' && mine.periodEnd ? `Active until ${when(mine.periodEnd)}` : 'Your plan'}</span>
												{mine.status === 'active' && (
													<button type="button" disabled={busy !== null} onClick={() => void cancel(p.id)} className="underline">Stop renewals</button>
												)}
											</div>
										) : covered ? (
											<span className="text-sm text-white/60">Included in your All in one plan</span>
										) : (
											<button
												type="button"
												disabled={busy !== null || !p.available}
												onClick={() => void subscribe(p.id, p.name)}
												className="w-full rounded-xl px-3 py-2 text-sm font-semibold text-white transition hover:brightness-110 disabled:opacity-50"
												style={{ background: `linear-gradient(135deg, ${p.color}, ${p.color}bb)` }}
											>
												{!p.available ? 'Coming soon' : busy === p.id ? 'Please wait...' : `Choose ${p.name} for ${formatRupees(p.priceInr)}`}
											</button>
										)}
									</div>
								</div>
							);
						})}
					</div>

					<div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
						<div className="font-display text-lg font-semibold">What credits buy</div>
						<p className="text-xs text-white/50">1 credit is about one rupee. Free accounts get {FREE_DAILY_CREDITS} credits every day.</p>
						<div className="mt-2 divide-y divide-white/5 text-sm">
							{CREDIT_COSTS.map((c) => (
								<div key={c.id} className="flex items-center justify-between gap-3 py-1.5">
									<span className="text-white/80">{c.label}<span className="text-white/40"> · {c.per}</span></span>
									<span className="shrink-0 font-medium">{c.credits} {c.credits === 1 ? 'credit' : 'credits'}</span>
								</div>
							))}
						</div>
					</div>

					{(status?.packs ?? []).length > 0 && (
						<div>
							<div className="mb-2 font-display text-lg font-semibold">Top up credits</div>
							<div className="grid gap-2 sm:grid-cols-3">
								{(status?.packs ?? []).map((pack) => (
									<button
										key={pack.id}
										type="button"
										disabled={busy !== null}
										onClick={() => void buyPack(pack.id, pack.label, pack.credits)}
										className="rounded-xl border border-white/10 bg-white/[0.04] p-3 text-left transition hover:bg-white/10 disabled:opacity-50"
									>
										<div className="text-lg font-semibold">{pack.credits.toLocaleString('en-IN')} credits</div>
										<div className="text-xs text-white/55">{pack.label}</div>
										<div className="mt-1 text-sm">{busy === pack.id ? 'Please wait...' : `Pay ${formatRupees(pack.priceInr)}`}</div>
									</button>
								))}
							</div>
						</div>
					)}

					{(status?.ledger ?? []).length > 0 && (
						<div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
							<div className="font-display text-lg font-semibold">Where your credits went</div>
							<div className="mt-2 divide-y divide-white/5 text-sm">
								{(status?.ledger ?? []).map((row, i) => (
									<div key={`${row.at}-${i}`} className="flex items-center justify-between gap-3 py-1.5">
										<span className="text-white/75">{row.reason}<span className="text-white/35"> · {when(row.at)}</span></span>
										<span className={row.delta > 0 ? 'text-emerald-300' : 'text-white/70'}>{row.delta > 0 ? '+' : ''}{row.delta}</span>
									</div>
								))}
							</div>
						</div>
					)}

					{message && <p className="text-sm">{message}</p>}
					<p className="text-xs text-white/40">Payments are handled by Razorpay. Plans renew monthly and you can stop renewals any time.</p>
				</DialogContent>
			</Dialog>
		</>
	);
}
