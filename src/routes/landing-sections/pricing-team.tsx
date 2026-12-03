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
		<div className={`pointer-events-none absolute inset-x-0 bottom-0 flex items-end transition-all duration-700 ${large ? 'justify-end pr-3' : 'justify-center'}`} aria-hidden>
			{faces.map((f, i) => (
				<img
					key={f}
					src={`/troop/${f}-wave.webp`}
					alt=""
					draggable={false}
					loading="lazy"
					className={`w-auto object-contain object-bottom transition-all duration-700 ${team ? (large ? 'h-32' : 'h-28') : large ? 'h-64' : 'h-40'}`}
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
							className={`group relative flex min-h-[26rem] cursor-pointer flex-col overflow-hidden rounded-2xl border-2 border-[#14110d] p-6 outline-none transition-[flex-grow,box-shadow,transform] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:ring-2 focus-visible:ring-[#14110d] lg:min-h-0 lg:flex-1 lg:basis-0 ${on ? 'lg:flex-[3.1] shadow-[8px_8px_0_#14110d]' : 'lg:flex-[1] shadow-[4px_4px_0_#14110d] hover:-translate-y-1'}`}
							style={{
								background: on ? `linear-gradient(160deg, ${plan.color}40, #fffdf8 70%)` : '#fffdf8',
							}}
						>
							<div className="flex items-start justify-between gap-2">
								<div>
									<div className="font-label text-[10px] tracking-[0.18em]" style={{ color: plan.color === '#f59e0b' ? '#b45309' : plan.color }}>{plan.tag}</div>
									<h3 className={`font-poster mt-1.5 leading-none text-[#14110d] transition-all duration-500 ${on ? 'text-[2.6rem]' : 'text-[1.6rem]'}`}>{plan.name}</h3>
								</div>
								{best && on && <span className="font-label rounded-full bg-[#14110d] px-2.5 py-1 text-[9px] text-[#fbbf24]">Best value</span>}
							</div>
							<div className="mt-3 flex items-baseline gap-1">
								<span className={`font-poster leading-none text-[#14110d] transition-all duration-500 ${on ? 'text-6xl' : 'text-3xl'}`}>{formatRupees(plan.priceInr)}</span>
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
									className="mt-6 rounded-full border-2 border-[#14110d] bg-[#fbbf24] px-6 py-2.5 text-sm font-semibold text-[#14110d] shadow-[3px_3px_0_#14110d] transition-all hover:-translate-y-0.5 hover:shadow-[5px_5px_0_#14110d] active:translate-y-0 active:shadow-[1px_1px_0_#14110d]"
								>
									Choose {plan.name}
								</button>
							</div>

							<Faces plan={plan} large={on} />
						</div>
					);
				})}
			</div>

			<div className="mt-6 grid gap-3 md:grid-cols-[1.3fr_1fr_1fr]">
				<div className="rounded-2xl border-2 border-[#14110d] bg-[#fffdf8] p-5 shadow-[4px_4px_0_#14110d]">
					<div className="font-label text-[10px] tracking-[0.18em] text-[#6b6459]">The maths</div>
					<div className="mt-3 flex items-end gap-3">
						<div>
							<div className="text-xs text-[#6b6459]">One by one</div>
							<div className="font-poster text-3xl text-[#14110d]/50 line-through decoration-[#b45309]/70">{formatRupees(SEPARATE_TOTAL)}</div>
						</div>
						<div>
							<div className="text-xs text-[#6b6459]">All in one</div>
							<div className="font-poster text-3xl text-[#14110d]">{ALL_IN_ONE ? formatRupees(ALL_IN_ONE.priceInr) : ''}</div>
						</div>
						<div className="font-label mb-1 ml-auto rounded-full bg-[#fbbf24] px-3 py-1 text-[10px] text-[#14110d]">You keep {formatRupees(SEPARATE_TOTAL - (ALL_IN_ONE?.priceInr ?? 0))}</div>
					</div>
				</div>
				<div className="rounded-2xl border-2 border-[#14110d] bg-[#fffdf8] p-5 shadow-[4px_4px_0_#14110d] text-sm text-[#4a443a]">
					<div className="font-poster text-xl text-[#14110d]">Start free</div>
					<p className="mt-1.5 leading-relaxed">{FREE_DAILY_CREDITS} free credits every day. Build and preview your website, no card needed. Going live or adding your domain needs a plan.</p>
				</div>
				<div className="rounded-2xl border-2 border-[#14110d] bg-[#fffdf8] p-5 shadow-[4px_4px_0_#14110d] text-sm text-[#4a443a]">
					<div className="font-poster text-xl text-[#14110d]">What credits buy</div>
					<p className="mt-1.5 leading-relaxed">{CREDIT_COSTS.slice(0, 3).map((c) => `${c.label.replace(/^John |^Jack /, '')}: ${c.credits}`).join(' · ')}</p>
				</div>
			</div>
		</div>
	);
}
