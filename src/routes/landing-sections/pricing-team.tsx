import { useState } from 'react';
import { Check } from 'lucide-react';
import { CREDIT_COSTS, FREE_DAILY_CREDITS, PLAN_SPECS, formatRupees, type PaidPlanId, type PlanSpec } from 'shared/pricing';

const FACES: Record<PaidPlanId, string[]> = {
	basic: ['jack'],
	louie: ['john'],
	jack: ['maria'],
	anni: ['anni'],
	pro: ['jack', 'john', 'maria', 'anni'],
};

const SEPARATE_TOTAL = PLAN_SPECS.filter((p) => p.id !== 'pro').reduce((sum, p) => sum + p.priceInr, 0);
const ALL_IN_ONE = PLAN_SPECS.find((p) => p.id === 'pro');

function Faces({ plan, large }: { plan: PlanSpec; large: boolean }) {
	const faces = FACES[plan.id];
	const team = faces.length > 1;
	return (
		<div className={`pointer-events-none absolute bottom-0 right-0 flex items-end ${team ? 'w-full justify-center gap-0' : 'justify-end'}`} aria-hidden>
			{faces.map((f, i) => (
				<img
					key={f}
					src={`/troop/${f}-wave.webp`}
					alt=""
					draggable={false}
					loading="lazy"
					className={`w-auto object-contain object-bottom transition-all duration-700 ${team ? (large ? 'h-44' : 'h-28') : large ? 'h-72' : 'h-40'}`}
					style={{ marginLeft: team && i > 0 ? '-0.9rem' : undefined, filter: 'drop-shadow(0 10px 18px rgba(20,17,13,0.25))' }}
				/>
			))}
		</div>
	);
}

interface PricingTeamProps {
	onChoose: (plan: PlanSpec) => void;
}

/** Plans as a row of teammate cards. The one you point at opens up and shows what it includes. */
export function PricingTeam({ onChoose }: PricingTeamProps) {
	const [open, setOpen] = useState(PLAN_SPECS.length - 1);
	return (
		<div>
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
							className={`group relative flex min-h-[26rem] cursor-pointer flex-col overflow-hidden rounded-[1.75rem] border p-6 outline-none transition-[flex-grow,box-shadow,transform] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:ring-2 focus-visible:ring-[#14110d] lg:min-h-0 lg:flex-1 lg:basis-0 ${on ? 'lg:flex-[3.1] shadow-[0_30px_70px_-30px_rgba(20,17,13,0.45)]' : 'lg:flex-[1] hover:-translate-y-1'}`}
							style={{
								borderColor: on ? plan.color : 'rgba(20,17,13,0.1)',
								background: on ? `linear-gradient(160deg, ${plan.color}26, #fffdf8 62%)` : '#fffdf8',
							}}
						>
							<div className="flex items-start justify-between gap-2">
								<div>
									<div className="font-label text-[10px] tracking-[0.18em]" style={{ color: plan.color === '#f59e0b' ? '#b45309' : plan.color }}>{plan.tag}</div>
									<h3 className={`mt-1.5 font-medium tracking-[-0.03em] text-[#14110d] transition-all duration-500 ${on ? 'text-3xl' : 'text-xl'}`}>{plan.name}</h3>
								</div>
								{best && on && <span className="font-label rounded-full bg-[#14110d] px-2.5 py-1 text-[9px] text-[#fbbf24]">Best value</span>}
							</div>
							<div className="mt-3 flex items-baseline gap-1">
								<span className={`font-medium tracking-[-0.04em] text-[#14110d] transition-all duration-500 ${on ? 'text-5xl' : 'text-2xl'}`}>{formatRupees(plan.priceInr)}</span>
								<span className="text-sm text-[#6b6459]">/ mo</span>
							</div>

							<div className={`relative z-10 mt-5 overflow-hidden transition-all duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] ${on ? 'max-h-[24rem] opacity-100' : 'max-h-0 opacity-0 lg:max-h-0'} max-lg:max-h-none max-lg:opacity-100`}>
								<p className="max-w-[18rem] text-[15px] leading-snug text-[#3b362d]">{plan.headline}</p>
								<ul className="mt-4 max-w-[19rem] space-y-2 text-sm text-[#4a443a]">
									{plan.includes.map((line) => (
										<li key={line} className="flex gap-2">
											<Check className="mt-0.5 size-4 shrink-0" style={{ color: plan.color === '#f59e0b' ? '#b45309' : plan.color }} strokeWidth={3} />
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
									className="mt-6 rounded-full bg-[#14110d] px-6 py-2.5 text-sm font-medium text-white transition-transform hover:scale-[1.03] active:scale-95"
								>
									Choose {plan.name}
								</button>
							</div>

							<div className={`relative mt-auto min-h-40 flex-1 transition-opacity duration-500 ${on ? 'opacity-100' : 'opacity-90'}`}>
								<Faces plan={plan} large={on} />
							</div>
						</div>
					);
				})}
			</div>

			<div className="mt-6 grid gap-3 md:grid-cols-[1.3fr_1fr_1fr]">
				<div className="rounded-2xl border border-[#14110d]/10 bg-[#fffdf8] p-5">
					<div className="font-label text-[10px] tracking-[0.18em] text-[#6b6459]">The maths</div>
					<div className="mt-3 flex items-end gap-3">
						<div>
							<div className="text-xs text-[#6b6459]">One by one</div>
							<div className="text-2xl font-medium text-[#14110d]/55 line-through decoration-[#b45309]/70">{formatRupees(SEPARATE_TOTAL)}</div>
						</div>
						<div>
							<div className="text-xs text-[#6b6459]">All in one</div>
							<div className="text-2xl font-medium text-[#14110d]">{ALL_IN_ONE ? formatRupees(ALL_IN_ONE.priceInr) : ''}</div>
						</div>
						<div className="font-label mb-1 ml-auto rounded-full bg-[#fbbf24] px-3 py-1 text-[10px] text-[#14110d]">You keep {formatRupees(SEPARATE_TOTAL - (ALL_IN_ONE?.priceInr ?? 0))}</div>
					</div>
				</div>
				<div className="rounded-2xl border border-[#14110d]/10 bg-[#fffdf8] p-5 text-sm text-[#4a443a]">
					<div className="font-medium text-[#14110d]">Start free</div>
					<p className="mt-1.5 leading-relaxed">{FREE_DAILY_CREDITS} free credits every day. Build and preview your website, no card needed. Going live or adding your domain needs a plan.</p>
				</div>
				<div className="rounded-2xl border border-[#14110d]/10 bg-[#fffdf8] p-5 text-sm text-[#4a443a]">
					<div className="font-medium text-[#14110d]">What credits buy</div>
					<p className="mt-1.5 leading-relaxed">{CREDIT_COSTS.slice(0, 3).map((c) => `${c.label.replace(/^John |^Jack /, '')}: ${c.credits}`).join(' · ')}</p>
				</div>
			</div>
		</div>
	);
}
