import { useState } from 'react';
import { useNavigate } from 'react-router';
import { motion, useReducedMotion } from 'framer-motion';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { useOutfit } from '@/lib/outfits';

export type TroopStatus =
	| 'idle'
	| 'planning'
	| 'setup'
	| 'building'
	| 'fixing'
	| 'preview'
	| 'deploying'
	| 'done';

interface TroopStageProps {
	status: TroopStatus;
	fileName?: string;
	appId?: string;
}

const TROOP = [
	{ id: 'caesar', name: 'Jack', role: 'Builds your site', color: '#3b82f6', person: 'jack' },
	{ id: 'louie', name: 'John', role: 'Ads', color: '#ec4899', person: 'john' },
	{ id: 'jack', name: 'Maria', role: 'Customer support', color: '#14b8a6', person: 'maria' },
	{ id: 'anni', name: 'Anni', role: 'WhatsApp', color: '#22c55e', person: 'anni' },
] as const;

/** Work blocks hop from one teammate to the next across the four columns. */
const HANDOFFS = [
	{ from: '15%', to: '35%', color: '#60a5fa' },
	{ from: '40%', to: '60%', color: '#f472b6' },
	{ from: '65%', to: '85%', color: '#2dd4bf' },
] as const;

const STEPS = ['Plan', 'Build', 'Preview', 'Ready'];

const STEP_INDEX: Record<TroopStatus, number> = {
	idle: -1,
	planning: 0,
	setup: 1,
	building: 1,
	fixing: 1,
	preview: 2,
	deploying: 3,
	done: 4,
};

function baseName(path?: string): string {
	if (!path) return '';
	const parts = path.split('/');
	return parts[parts.length - 1] || path;
}

function caesarLine(status: TroopStatus, fileName?: string): string {
	switch (status) {
		case 'planning':
			return 'Drawing the plan for your site...';
		case 'setup':
			return 'Setting up your project...';
		case 'building':
			return fileName ? `Writing ${baseName(fileName)}...` : 'Building your pages...';
		case 'fixing':
			return 'Spotting and fixing a problem...';
		case 'preview':
			return 'Putting your preview together...';
		case 'deploying':
			return 'Taking your site live...';
		case 'done':
			return 'All done! Your site is ready.';
		default:
			return 'Tell me what to build and I will get to work.';
	}
}

function louieLine(status: TroopStatus): string {
	if (status === 'done') return 'Nice work, Jack! Want ads for this site?';
	if (status === 'idle') return 'I write your ads once the site is ready.';
	return 'Taking notes for your ads.';
}

function jackLine(status: TroopStatus): string {
	if (status === 'done') return 'Great site! Want me to answer your customers?';
	if (status === 'idle') return 'I answer your customers once the site is ready.';
	return 'Learning your site to help customers.';
}

function anniLine(status: TroopStatus): string {
	if (status === 'done') return 'Want your ad customers answered on WhatsApp?';
	if (status === 'idle') return 'I chat with your ad customers once the site is ready.';
	return 'Getting my WhatsApp replies ready.';
}

export function TroopStage({ status, fileName, appId }: TroopStageProps) {
	const { faceSrc, waveSrc } = useOutfit();
	const reduceMotion = useReducedMotion();
	const navigate = useNavigate();
	const [collapsed, setCollapsed] = useState(false);
	const working = status !== 'idle' && status !== 'done';
	const finished = status === 'done';
	const stepIndex = STEP_INDEX[status];
	const lines = [caesarLine(status, fileName), louieLine(status), jackLine(status), anniLine(status)];
	const animate = !reduceMotion;

	const header = (
		<div className="flex items-center justify-between px-3 pt-2">
			<div className="flex items-center gap-2 font-sans text-xs tracking-wide text-white/60">
				<span
					className="inline-block size-1.5 rounded-full"
					style={{ background: working ? '#3b82f6' : finished ? '#22c55e' : '#6b7280' }}
				/>
				The troop
			</div>
			<button
				type="button"
				aria-label={collapsed ? 'Show the troop' : 'Hide the troop'}
				onClick={() => setCollapsed((v) => !v)}
				className="rounded p-0.5 text-white/60 hover:text-white"
			>
				{collapsed ? <ChevronDown className="size-4" /> : <ChevronUp className="size-4" />}
			</button>
		</div>
	);

	if (collapsed) {
		return (
			<div className="z-20 sm:sticky sm:top-0">
				<div className="overflow-hidden rounded-2xl border border-white/10 bg-[#0c0c0c] text-white shadow-lg">
					{header}
					<div className="flex items-center gap-3 px-3 pb-2 pt-1">
						<img src={faceSrc(TROOP[0].person)} alt="Jack" className="size-9 shrink-0 rounded-lg object-cover" />
						<div className="min-w-0 flex-1 truncate text-xs text-white/90">{lines[0]}</div>
					</div>
				</div>
			</div>
		);
	}

	return (
		<div className="z-20 sm:sticky sm:top-0">
			<div
				className="overflow-hidden rounded-2xl border border-white/10 bg-[#0c0c0c] text-white shadow-lg"
				style={{
					backgroundImage:
						'radial-gradient(ellipse at 50% 0%, rgba(59,130,246,0.14), transparent 60%), linear-gradient(rgba(255,255,255,0.03) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.03) 1px, transparent 1px)',
					backgroundSize: '100% 100%, 22px 22px, 22px 22px',
				}}
			>
				{header}

				<div className="relative grid grid-cols-4 gap-x-1 px-2 pb-1 pt-2 sm:gap-x-2 sm:px-3">
					{TROOP.map((c, i) => {
						const isCaesar = i === 0;
						const active = isCaesar ? working || status === 'idle' || finished : finished;
						const waiting = !isCaesar && !finished;
						return (
							<div key={c.id} className="flex min-w-0 flex-col items-center">
								<div
									className="relative mb-2 hidden h-[84px] w-full items-center sm:flex justify-center rounded-xl border px-2 py-1 text-center text-[11px] leading-tight"
									style={{
										borderColor: `${c.color}${isCaesar ? '99' : '44'}`,
										background: isCaesar ? `${c.color}22` : 'rgba(255,255,255,0.04)',
										color: isCaesar ? '#fff' : 'rgba(255,255,255,0.7)',
									}}
								>
									{lines[i]}
									<span
										className="absolute left-1/2 top-full size-2 -translate-x-1/2 -translate-y-1 rotate-45 border-b border-r"
										style={{
											borderColor: `${c.color}${isCaesar ? '99' : '44'}`,
											background: isCaesar ? '#0f1b33' : '#161616',
										}}
									/>
								</div>

								<motion.div
									className="size-[64px] sm:size-[96px]"
									animate={animate && (working || finished) ? { y: [0, -4, 0] } : { y: 0 }}
									transition={{
										duration: 2.4,
										repeat: Infinity,
										ease: 'easeInOut',
										delay: i * 0.45,
									}}
								>
									<img
										src={waveSrc(c.person)}
										alt={c.name}
										className="size-full select-none object-cover object-top"
										draggable={false}
										style={{
											opacity: waiting ? 0.72 : 1,
											filter: active
												? `drop-shadow(0 0 12px ${c.color}99)`
												: 'saturate(0.8)',
										}}
									/>
								</motion.div>

								<div className="mt-0.5 flex h-5 items-center gap-1 font-sans text-xs tracking-wide">
									<span style={{ color: c.color }}>{c.name}</span>
									{!isCaesar && (
										<span className="hidden rounded-full border border-white/15 px-1.5 text-xs text-white/55 sm:inline">
											{finished ? 'Ready' : 'Waiting'}
										</span>
									)}
								</div>
								<div className="mt-1 hidden h-6 items-center sm:flex">
								{!isCaesar && finished && appId && (
									<button
										type="button"
										onClick={() => navigate(`/${c.id}?site=${appId}`)}
										className="rounded-full px-2.5 py-0.5 text-xs font-semibold text-black"
										style={{ background: c.color }}
									>
										{c.id === 'louie' ? 'Write my ads' : c.id === 'anni' ? 'Open WhatsApp' : 'Set up Maria'}
									</button>
								)}
								</div>
							</div>
						);
					})}

					{animate && (working || finished) && (
						<div className="pointer-events-none absolute inset-x-0 top-[148px] hidden h-6 sm:block">
							{HANDOFFS.map((h, i) => (
								<motion.div
									key={h.from}
									className="absolute size-3.5 rounded-[4px] border"
									style={{ borderColor: h.color, background: `${h.color}88`, boxShadow: `0 0 10px ${h.color}` }}
									animate={{ left: [h.from, h.to], opacity: [0, 1, 1, 0], y: [0, -8, -8, 0] }}
									transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut', delay: i * 0.75 }}
								/>
							))}
						</div>
					)}
				</div>

				<div className="px-3 pb-1 sm:hidden">
					<div className="rounded-xl border px-3 py-1.5 text-center text-xs leading-snug text-white" style={{ borderColor: `${TROOP[0].color}99`, background: `${TROOP[0].color}22` }}>
						{lines[0]}
					</div>
					{finished && appId && (
						<div className="mt-2 flex flex-wrap justify-center gap-1.5">
							{TROOP.slice(1).map((c) => (
								<button
									key={c.id}
									type="button"
									onClick={() => navigate(`/${c.id}?site=${appId}`)}
									className="rounded-full px-2.5 py-0.5 text-xs font-semibold text-black"
									style={{ background: c.color }}
								>
									{c.id === 'louie' ? 'Write my ads' : c.id === 'anni' ? 'Open WhatsApp' : 'Set up Maria'}
								</button>
							))}
						</div>
					)}
				</div>

				<div className="flex items-center gap-1.5 px-3 pb-2.5 pt-1">
					{STEPS.map((label, i) => {
						const complete = stepIndex > i;
						const current = stepIndex === i;
						return (
							<div key={label} className="flex flex-1 flex-col gap-1">
								<div className="h-1 overflow-hidden rounded-full bg-white/10">
									<motion.div
										className="h-full rounded-full"
										style={{ background: '#3b82f6' }}
										initial={false}
										animate={{ width: complete ? '100%' : current ? '55%' : '0%' }}
										transition={{ duration: 0.5 }}
									/>
								</div>
								<span
									className="font-sans text-[11px] tracking-wide"
									style={{ color: complete || current ? '#bfdbfe' : 'rgba(255,255,255,0.4)' }}
								>
									{label}
								</span>
							</div>
						);
					})}
				</div>
			</div>
		</div>
	);
}
