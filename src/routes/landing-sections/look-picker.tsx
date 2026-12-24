import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Shuffle } from 'lucide-react';
import { LANDING_LOOKS, hasPickedLook, setLandingLook, type LandingLook } from '@/lib/landing-looks';

const OUTFIT_NOTE: Record<LandingLook['outfit'], string> = {
	'': 'Team in everyday clothes',
	ethnic: 'Team in festive ethnic wear',
	beach: 'Team on a beach day',
	casual: 'Team in casuals',
	formal: 'Team suited up',
	party: 'Team dressed for a party',
	cowboy: 'Team as space cowboys',
};

/** A floating row of colour dots. Each look recolours the page and dresses the team; the choice is remembered. */
export function LookPicker({ look }: { look: LandingLook }) {
	const [invite, setInvite] = useState(false);
	const [shown, setShown] = useState<string | null>(null);

	useEffect(() => {
		if (hasPickedLook()) return;
		const t = window.setTimeout(() => setInvite(true), 4000);
		return () => window.clearTimeout(t);
	}, []);

	useEffect(() => {
		if (!shown) return;
		const t = window.setTimeout(() => setShown(null), 2600);
		return () => window.clearTimeout(t);
	}, [shown]);

	const pick = (id: string) => {
		setInvite(false);
		setLandingLook(id);
		setShown(id);
	};
	const surprise = () => {
		const others = LANDING_LOOKS.filter((l) => l.id !== look.id);
		pick(others[Math.floor(Math.random() * others.length)].id);
	};
	const current = LANDING_LOOKS.find((l) => l.id === shown);

	return (
		<div className="fixed bottom-4 left-4 z-40 flex flex-col items-start gap-2 sm:bottom-6 sm:left-6">
			<AnimatePresence>
				{(invite || current) && (
					<motion.div
						initial={{ opacity: 0, y: 8 }}
						animate={{ opacity: 1, y: 0 }}
						exit={{ opacity: 0, y: 8 }}
						className="rounded-2xl border border-white/15 bg-[var(--lp-surface)] px-3.5 py-2 text-[13px] text-white shadow-[0_12px_32px_-12px_rgba(0,0,0,0.45)]"
					>
						{current ? (
							<>
								<span className="font-medium">{current.name}</span>
								<span className="text-white/60"> · {OUTFIT_NOTE[current.outfit]}</span>
							</>
						) : (
							<>Try a look. The whole page changes, and so do the team's clothes.</>
						)}
					</motion.div>
				)}
			</AnimatePresence>
			<div
				role="radiogroup"
				aria-label="Page look"
				className={`flex items-center gap-1.5 rounded-full border border-white/15 bg-[color-mix(in_oklab,var(--lp-surface)_88%,transparent)] py-1.5 pl-3 pr-1.5 shadow-[0_12px_32px_-12px_rgba(0,0,0,0.45)] backdrop-blur-xl ${invite ? 'ring-2 ring-[var(--lp-accent)]' : ''}`}
			>
				<span className="font-label mr-1 hidden text-[10px] text-white/60 sm:inline">Look</span>
				{LANDING_LOOKS.map((l) => {
					const active = l.id === look.id;
					return (
						<button
							key={l.id}
							type="button"
							role="radio"
							aria-checked={active}
							aria-label={l.name}
							title={l.name}
							onClick={() => pick(l.id)}
							className={`relative size-6 rounded-full transition-transform hover:scale-110 sm:size-7 ${active ? 'scale-110 ring-2 ring-[var(--lp-accent)] ring-offset-2 ring-offset-[var(--lp-surface)]' : 'ring-1 ring-white/20'}`}
							style={{ background: `conic-gradient(from 200deg, ${l.swatch[0]} 0 40%, ${l.swatch[1]} 40% 72%, ${l.swatch[2]} 72% 100%)` }}
						/>
					);
				})}
				<button type="button" onClick={surprise} aria-label="Surprise me" title="Surprise me" className="ml-0.5 flex size-7 items-center justify-center rounded-full text-white/70 transition-colors hover:bg-white/10 hover:text-white">
					<Shuffle className="size-3.5" />
				</button>
			</div>
		</div>
	);
}
