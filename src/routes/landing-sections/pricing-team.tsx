import { useEffect, useState } from 'react';
import { Check, Clock, Sparkles } from 'lucide-react';
import { CREDIT_COSTS } from 'shared/pricing';
import { apiClient, type FoundingStatusData } from '@/lib/api-client';

/** Prices stay hidden until the founding places are gone. */
const HIDDEN_PRICE = '₹**99/-';
const TEAM_FACES = ['jack', 'john', 'maria', 'anni', 'leo', 'rita', 'zoya', 'arjun', 'bob'];

function useFounding(): FoundingStatusData | null {
	const [status, setStatus] = useState<FoundingStatusData | null>(null);
	useEffect(() => {
		let live = true;
		apiClient
			.getFoundingStatus()
			.then((res) => {
				if (live && res.data) setStatus(res.data);
			})
			.catch(() => undefined);
		return () => {
			live = false;
		};
	}, []);
	return status;
}

/** The founding offer: every helper free for the first sign-ups, with the real count of places left. */
function FoundingOffer({ onClaim }: { onClaim: () => void }) {
	const status = useFounding();
	const share = status ? Math.min(100, Math.round((status.taken / Math.max(1, status.limit)) * 100)) : 0;
	const limit = (status?.limit ?? 1000).toLocaleString('en-IN');
	return (
		<div className="lp-card-shadow relative mb-6 overflow-hidden rounded-3xl border border-[color-mix(in_oklab,var(--lp-accent)_45%,transparent)] bg-[var(--lp-card)] p-6 sm:p-8">
			<div className="pointer-events-none absolute -right-20 -top-24 size-72 rounded-full bg-[var(--lp-accent)] opacity-[0.12] blur-3xl" aria-hidden />
			<div className="relative grid items-center gap-6 lg:grid-cols-[1.4fr_1fr]">
				<div>
					<span className="font-label inline-flex items-center gap-1.5 rounded-full bg-[var(--lp-accent)] px-3 py-1 text-[10px] tracking-[0.14em] text-[var(--lp-on-accent)]">
						<Sparkles className="size-3" /> Founding offer
					</span>
					<h3 className="mt-3 text-3xl font-medium leading-tight tracking-[-0.025em] text-white sm:text-4xl">
						Free for the first {limit} users
					</h3>
					<p className="mt-2 max-w-lg text-[15px] leading-relaxed text-white/70">
						Get the whole team at no cost. No card needed. Prices are revealed once the places are gone.
					</p>
					<div className="mt-5 flex flex-wrap items-center gap-3">
						<button type="button" onClick={onClaim} className="rounded-full bg-white px-6 py-3 text-sm font-semibold text-black transition-transform hover:scale-[1.03] active:scale-95">
							Claim my free place
						</button>
						<span className="flex items-center gap-1.5 text-sm font-medium lp-warn">
							<Clock className="size-4" /> Hurry up, places are limited
						</span>
					</div>
				</div>
				<div className="rounded-2xl border border-white/10 bg-white/[0.04] p-5">
					{status ? (
						<>
							<div className="flex items-baseline justify-between text-sm">
								<span className="text-2xl font-semibold tracking-[-0.02em] text-white">{status.left.toLocaleString('en-IN')}</span>
								<span className="text-white/55">of {limit} places left</span>
							</div>
							<div className="mt-2 h-2 overflow-hidden rounded-full bg-white/10">
								<div className="h-full rounded-full bg-[var(--lp-accent)]" style={{ width: `${Math.max(3, share)}%` }} />
							</div>
						</>
					) : (
						<p className="text-sm text-white/60">The whole team free while places last.</p>
					)}
				</div>
			</div>
		</div>
	);
}

const INCLUDES = [
	'All nine teammates, working together',
	'Your website live, with no AlwaysBro watermark',
	'Your own .com free for the first year, or connect your own',
	'Pictures and reels made and posted for you every month',
	'Monthly credits for changes, posts and replies',
];

interface PricingTeamProps {
	onChoose: () => void;
	onClaim: () => void;
}

/** One plan with every teammate. The price stays hidden while the founding places last. */
export function PricingTeam({ onChoose, onClaim }: PricingTeamProps) {
	return (
		<div>
			<FoundingOffer onClaim={onClaim} />
			<div className="lp-card-shadow relative overflow-hidden rounded-3xl border border-white/10 bg-[var(--lp-card)] p-6 sm:p-8">
				<div className="grid items-center gap-8 lg:grid-cols-[1.1fr_1fr]">
					<div>
						<div className="font-label text-[10px] tracking-[0.18em] text-white/50">ONE PLAN · THE WHOLE TEAM</div>
						<h3 className="mt-2 text-3xl font-medium tracking-[-0.025em] text-white">Everything, one price</h3>
						<div className="mt-4 flex flex-wrap items-end gap-3">
							<span className="whitespace-nowrap text-6xl font-medium leading-none tracking-[-0.03em] text-white">₹**99/-</span>
							<span className="text-sm text-white/50">a month</span>
						</div>
						<div className="font-label mt-3 w-fit whitespace-nowrap rounded-full border border-white/15 px-2.5 py-1 text-[10px] tracking-[0.12em] text-white/60">Price revealing soon</div>
						<ul className="mt-6 space-y-2.5 text-sm text-white/70">
							{INCLUDES.map((line) => (
								<li key={line} className="flex gap-2">
									<Check className="mt-0.5 size-4 shrink-0 text-[var(--lp-accent)]" strokeWidth={3} />
									<span>{line}</span>
								</li>
							))}
						</ul>
						<div className="mt-7 flex flex-wrap items-center gap-3">
							<button type="button" onClick={onChoose} className="rounded-full bg-white px-6 py-3 text-sm font-semibold text-black transition-transform hover:scale-[1.03] active:scale-95">
								Get the whole team free
							</button>
</div>
					</div>
					<div className="flex flex-col items-center gap-4 rounded-3xl border border-white/10 bg-white/[0.03] p-6 text-center">
						<div className="flex -space-x-3">
							{TEAM_FACES.map((f) => (
								<img key={f} src={`/troop/${f}-face.webp`} alt="" className="size-12 rounded-full object-cover ring-[3px] ring-[var(--lp-card)] sm:size-14" draggable={false} loading="lazy" />
							))}
						</div>
						<div className="text-lg font-medium text-white">The whole team is included</div>
						<a href="#team" className="text-sm font-medium text-[var(--lp-accent)] hover:underline">
							See what each one does ↑
						</a>
					</div>
				</div>
			</div>
			<div className="mt-6 grid gap-3 md:grid-cols-2">
				<div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5 text-sm text-white/65">
					<div className="text-base font-medium tracking-[-0.02em] text-white">After the free places are gone</div>
					<p className="mt-1.5 leading-relaxed">The price is shown in rupees before you pay anything. You can still start free and build your website first.</p>
				</div>
				<div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5 text-sm text-white/65">
					<div className="text-base font-medium tracking-[-0.02em] text-white">What credits buy</div>
					<p className="mt-1.5 leading-relaxed">{CREDIT_COSTS.slice(0, 3).map((c) => `${c.label.replace(/^John |^Jack /, '')}: ${c.credits}`).join(' · ')}</p>
				</div>
			</div>
		</div>
	);
}
