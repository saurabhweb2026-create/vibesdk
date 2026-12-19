import { useEffect, useState, type CSSProperties } from 'react';
import { Check, Clock, Sparkles } from 'lucide-react';
import { CREDIT_COSTS, PLAN_SPECS, type PaidPlanId, type PlanSpec } from 'shared/pricing';
import { apiClient, type FoundingStatusData } from '@/lib/api-client';

const FACES: Record<PaidPlanId, string[]> = {
	basic: ['jack'],
	louie: ['john'],
	jack: ['maria'],
	anni: ['anni'],
	pro: ['jack', 'john', 'maria', 'anni'],
};

/** Prices stay hidden until the founding places are gone. */
const HIDDEN_PRICE = '₹**99/-';
const FOUNDING_FACES = ['jack', 'john', 'maria', 'anni', 'leo', 'rita'];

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
						Get all six helpers, Jack, John, Maria, Anni, Leo and Rita, at no cost. No card needed. Prices are revealed once the places are gone.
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
					<div className="flex -space-x-2">
						{FOUNDING_FACES.map((f) => (
							<img key={f} src={`/troop/${f}-face.webp`} alt={f} className="size-11 rounded-full object-cover ring-2 ring-[var(--lp-card)]" draggable={false} loading="lazy" />
						))}
					</div>
					{status ? (
						<>
							<div className="mt-4 flex items-baseline justify-between text-sm">
								<span className="text-2xl font-semibold tracking-[-0.02em] text-white">{status.left.toLocaleString('en-IN')}</span>
								<span className="text-white/55">of {limit} places left</span>
							</div>
							<div className="mt-2 h-2 overflow-hidden rounded-full bg-white/10">
								<div className="h-full rounded-full bg-[var(--lp-accent)]" style={{ width: `${Math.max(3, share)}%` }} />
							</div>
						</>
					) : (
						<p className="mt-4 text-sm text-white/60">Every helper free while places last.</p>
					)}
				</div>
			</div>
		</div>
	);
}

function Faces({ plan, large }: { plan: PlanSpec; large: boolean }) {
	const faces = FACES[plan.id];
	const team = faces.length > 1;
	return (
		<div className={`pointer-events-none absolute inset-x-0 bottom-0 flex items-end transition-all duration-700 ${large ? 'justify-end pr-3' : 'justify-center'}`} aria-hidden>
			{faces.map((f, i) => (
				<img
					key={f}
					src={`/troop/${f}-wave.webp`}
					alt=""
					draggable={false}
					loading="lazy"
					className={`w-auto object-contain object-bottom transition-all duration-700 max-lg:!h-28 ${team ? (large ? 'h-32' : 'h-28') : large ? 'h-64' : 'h-40'}`}
					style={{ marginLeft: team && i > 0 ? '-0.9rem' : undefined, filter: `drop-shadow(0 0 18px ${plan.color}55)` }}
				/>
			))}
		</div>
	);
}

interface PricingTeamProps {
	onChoose: (plan: PlanSpec) => void;
	onClaim: () => void;
}

/** Plans as a row of teammate cards. The one you point at opens up and shows what it includes. */
export function PricingTeam({ onChoose, onClaim }: PricingTeamProps) {
	const [open, setOpen] = useState(PLAN_SPECS.length - 1);
	return (
		<div>
			<FoundingOffer onClaim={onClaim} />
			<div className="flex flex-col gap-3 lg:h-[34rem] lg:flex-row">
				{PLAN_SPECS.map((plan, i) => {
					const on = i === open;
					const best = plan.id === 'pro';
					return (
						<div
							key={plan.id}
							role="button"
							tabIndex={0}
							aria-expanded={on}
							onMouseEnter={() => setOpen(i)}
							onFocus={() => setOpen(i)}
							onClick={() => setOpen(i)}
							onKeyDown={(e) => {
								if (e.key === 'Enter' || e.key === ' ') {
									e.preventDefault();
									setOpen(i);
								}
							}}
							className={`group relative flex min-h-[26rem] cursor-pointer flex-col overflow-hidden rounded-2xl p-5 max-lg:pb-36 sm:p-6 sm:max-lg:pb-36 outline-none transition-[flex-grow,box-shadow,transform] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:ring-2 focus-visible:ring-white/60 lg:min-h-0 lg:flex-1 lg:basis-0 ${on ? 'lg:flex-[3.1]' : 'lg:flex-[1] hover:bg-white/[0.06]'}`}
							style={{
								background: on ? `linear-gradient(165deg, ${plan.color}33, color-mix(in oklab, var(--color-white) 3%, transparent) 60%)` : 'color-mix(in oklab, var(--color-white) 3%, transparent)',
								boxShadow: on ? `inset 0 0 0 1px ${plan.color}88, 0 0 40px ${plan.color}22` : 'inset 0 0 0 1px color-mix(in oklab, var(--color-white) 10%, transparent)',
							}}
						>
							<div className="flex items-start justify-between gap-2">
								<div>
									<div className="lp-ink font-label text-[10px] tracking-[0.18em]" style={{ '--ink-d': plan.color, '--ink-l': `color-mix(in oklab, ${plan.color} 72%, black)` } as CSSProperties}>{plan.tag}</div>
									<h3 className={`mt-1.5 font-medium leading-none tracking-[-0.025em] text-white transition-all duration-500 ${on ? 'text-4xl' : 'text-xl'}`}>{plan.name}</h3>
								</div>
								{best && on && <span className="font-label rounded-full bg-[#fbbf24] px-2.5 py-1 text-[9px] text-[#1a1203]">Best value</span>}
							</div>
							<div className="mt-3">
								<span className={`whitespace-nowrap font-medium leading-none tracking-[-0.025em] text-white transition-all duration-500 ${on ? 'text-5xl' : 'text-2xl'}`}>{HIDDEN_PRICE}</span>
								<div className="font-label mt-2 w-fit whitespace-nowrap rounded-full border border-white/15 px-2 py-0.5 text-[9px] tracking-[0.12em] text-white/60">Revealing soon</div>
							</div>

							<div className={`relative z-10 mt-5 overflow-hidden transition-all duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] ${on ? 'max-h-[24rem] opacity-100' : 'max-h-0 opacity-0 lg:max-h-0'} max-lg:max-h-none max-lg:opacity-100`}>
								<p className="max-w-[18rem] text-[15px] leading-snug text-white/80">{plan.headline}</p>
								<ul className="mt-4 max-w-[19rem] space-y-2 text-sm text-white/65">
									{plan.includes.filter((line) => !line.includes('₹')).map((line) => (
										<li key={line} className="flex gap-2">
											<Check className="mt-0.5 size-4 shrink-0" style={{ color: plan.color }} strokeWidth={3} />
											<span>{line}</span>
										</li>
									))}
								</ul>
								<button
									type="button"
									onClick={(e) => {
										e.stopPropagation();
										onChoose(plan);
									}}
									className="mt-6 rounded-full bg-white px-6 py-2.5 text-sm font-medium text-black transition-transform hover:scale-[1.03] active:scale-95"
								>
									{plan.id === 'pro' ? 'Get the whole team free' : `Get ${plan.name} free`}
								</button>
							</div>

							<Faces plan={plan} large={on} />
						</div>
					);
				})}
			</div>

			<div className="mt-6 grid gap-3 md:grid-cols-2">
				<div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5 text-sm text-white/65">
					<div className="text-base font-medium tracking-[-0.02em] text-white">After the free places are gone</div>
					<p className="mt-1.5 leading-relaxed">Prices are shown in rupees before you pay anything. You can still start free and build your website, then choose only the helpers you need.</p>
				</div>
				<div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5 text-sm text-white/65">
					<div className="text-base font-medium tracking-[-0.02em] text-white">What credits buy</div>
					<p className="mt-1.5 leading-relaxed">{CREDIT_COSTS.slice(0, 3).map((c) => `${c.label.replace(/^John |^Jack /, '')}: ${c.credits}`).join(' · ')}</p>
				</div>
			</div>
		</div>
	);
}
