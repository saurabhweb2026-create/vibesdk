import type { ButtonHTMLAttributes, ComponentType, ReactNode } from 'react';
import { CheckCircleIcon, type IconProps } from '@phosphor-icons/react';
import { INPUT } from './troop-shared';

/**
 * Teammate pages use the landing page's look: a light page, with the teammate's header and
 * working area kept dark. Inside `.lp[data-mode=light]` the white and black utilities swap,
 * so `text-white` reads as ink and `bg-black` as a white card; `.lp-dark` swaps them back.
 */

/** Teammate colours deepened so they read on the light page. */
export const TEAM_INK = { john: '#be185d', maria: '#0f766e', anni: '#15803d', leo: '#b45309', rita: '#6d28d9', zoya: '#c2410c', arjun: '#0369a1' } as const;

/** A white card on the light page. */
export const LIGHT_CARD = 'lp-card-shadow rounded-3xl border border-white/10 bg-black p-5';

export function TroopPage({ title, children }: { title: string; children: ReactNode }) {
	return (
		<div data-mode="light" className="lp mx-3 my-5 max-w-5xl rounded-[2rem] bg-[var(--lp-bg)] px-4 py-6 text-white sm:mx-auto sm:my-8 sm:px-8 sm:py-8">
			<title>{title}</title>
			{children}
		</div>
	);
}

/** Keeps its children on the dark palette, like the landing page's product screens. */
export function Dark({ children, framed = false, className = '' }: { children: ReactNode; framed?: boolean; className?: string }) {
	return <div className={`lp-dark ${framed ? 'flex flex-col gap-4 rounded-[2rem] bg-[#0b0b0d] p-3 sm:p-4 [&>*]:mt-0!' : ''} ${className}`}>{children}</div>;
}

/** A numbered setup step that turns into a tick once done. */
export function StepCard({ n, done, title, line, ink, children }: { n: number; done: boolean; title: string; line: ReactNode; ink: string; children?: ReactNode }) {
	return (
		<div className={LIGHT_CARD}>
			<div className="flex items-start gap-3">
				{done ? (
					<CheckCircleIcon className="size-7 shrink-0" weight="fill" style={{ color: '#0b8a5e' }} />
				) : (
					<span className="flex size-7 shrink-0 items-center justify-center rounded-full text-[13px] font-semibold" style={{ background: `${ink}1a`, color: ink }}>
						{n}
					</span>
				)}
				<div className="min-w-0 flex-1">
					<div className="text-[15px] font-semibold text-white">{title}</div>
					<div className="mt-0.5 text-[13px] leading-relaxed text-white/60">{line}</div>
				</div>
			</div>
			{children && <div className="mt-4">{children}</div>}
		</div>
	);
}

/** The business the page works on, as a plain dropdown inside a step card. */
export function BusinessSelect({ sites, selectedId, onSelect }: { sites: Array<{ id: string; title: string }>; selectedId: string; onSelect: (id: string) => void }) {
	if (sites.length === 0) {
		return (
			<a href="/" className="text-sm font-medium underline" style={{ color: '#0b8a5e' }}>
				Ask Jack to build your first website
			</a>
		);
	}
	return (
		<select value={selectedId} onChange={(e) => onSelect(e.target.value)} aria-label="Business" className={INPUT}>
			{sites.map((s) => (
				<option key={s.id} value={s.id}>
					{s.title}
				</option>
			))}
		</select>
	);
}

/** A filled button in the teammate's deepened colour, for the light cards. */
export function InkButton({ ink, children, ...rest }: { ink: string; children: ReactNode } & ButtonHTMLAttributes<HTMLButtonElement>) {
	return (
		<button type="button" {...rest} className="rounded-full px-5 py-2 text-sm font-semibold text-black transition-opacity hover:opacity-90 disabled:opacity-50" style={{ background: ink }}>
			{children}
		</button>
	);
}

export interface ToolChoice<T extends string> {
	id: T;
	label: string;
	line: string;
	Icon: ComponentType<IconProps>;
	/** The teammate colour for this tool, when the page has more than one teammate. */
	ink?: string;
}

/** Big plain choices; the page shows only the chosen tool. */
export function ToolPicker<T extends string>({ heading, tools, value, onChange, ink }: { heading: string; tools: Array<ToolChoice<T>>; value: T; onChange: (id: T) => void; ink: string }) {
	const cols = tools.length === 6 ? 'lg:grid-cols-6' : tools.length >= 5 ? 'lg:grid-cols-5' : tools.length === 4 ? 'lg:grid-cols-4' : 'lg:grid-cols-3';
	return (
		<>
			<h2 className="mt-9 text-xl font-semibold tracking-[-0.02em] text-white">{heading}</h2>
			<div className={`mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 ${cols}`}>
				{tools.map(({ id, label, line, Icon, ink: own }) => {
					const color = own ?? ink;
					const on = value === id;
					return (
						<button
							key={id}
							type="button"
							onClick={() => onChange(id)}
							aria-pressed={on}
							className={`lp-card-shadow flex flex-col items-start gap-3 rounded-2xl border bg-black p-4 text-left transition-colors ${on ? '' : 'border-white/10 hover:border-white/25'}`}
							style={on ? { borderColor: color, boxShadow: `0 0 0 1px ${color}` } : undefined}
						>
							<span className="flex size-10 items-center justify-center rounded-full" style={{ background: on ? color : `${color}1a` }}>
								<Icon className="size-5" weight="duotone" style={{ color: on ? '#fff' : color }} />
							</span>
							<span>
								<span className="block text-[15px] font-semibold text-white">{label}</span>
								<span className="mt-0.5 block text-[12.5px] leading-snug text-white/55">{line}</span>
							</span>
						</button>
					);
				})}
			</div>
		</>
	);
}
