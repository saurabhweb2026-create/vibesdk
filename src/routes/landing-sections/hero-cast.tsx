import { motion, useReducedMotion } from 'framer-motion';
import { LoopCharacter } from '@/components/brand/loop-character';

const CAST = [
	{ id: 'jack', name: 'Jack', job: 'Websites', color: '#3b82f6' },
	{ id: 'john', name: 'John', job: 'Ads and posts', color: '#ec4899' },
	{ id: 'maria', name: 'Maria', job: 'Site chat', color: '#14b8a6' },
	{ id: 'anni', name: 'Anni', job: 'WhatsApp', color: '#22c55e' },
	{ id: 'leo', name: 'Leo', job: 'New customers', color: '#f59e0b' },
	{ id: 'rita', name: 'Rita', job: 'Reviews', color: '#a78bfa' },
	{ id: 'zoya', name: 'Zoya', job: 'Logo and designs', color: '#fb923c' },
	{ id: 'arjun', name: 'Arjun', job: 'GST bills', color: '#38bdf8' },
];

/** The whole team walks up on stage under the hero; each one sways on their own beat and names themself on hover. */
export function HeroCast({ outfit = '' }: { outfit?: string }) {
	const reduce = useReducedMotion();
	return (
		<div className="relative mx-auto -mt-4 flex max-w-4xl items-end justify-center gap-1 px-4 pb-2 sm:gap-3">
			<div className="pointer-events-none absolute inset-x-10 bottom-0 h-16 rounded-[50%] bg-[radial-gradient(ellipse_at_center,rgba(139,240,196,0.22),transparent_70%)] blur-md" />
			{CAST.map((c, i) => (
				<motion.a
					key={`${c.id}-${outfit}`}
					href="#team"
					aria-label={`${c.name}, ${c.job}`}
					className="group relative flex flex-col items-center"
					initial={reduce ? false : { opacity: 0, y: 80 }}
					animate={{ opacity: 1, y: 0 }}
					transition={{ type: 'spring', stiffness: 140, damping: 16, delay: (outfit ? 0.05 : 0.5) + i * (outfit ? 0.06 : 0.12) }}
				>
					<span
						className="font-label pointer-events-none absolute -top-9 whitespace-nowrap rounded-full border px-2.5 py-1 text-[10px] opacity-0 transition-all duration-300 group-hover:-translate-y-1 group-hover:opacity-100"
						style={{ color: c.color, borderColor: `${c.color}66`, background: '#0a0b11' }}
					>
						{c.name} · {c.job}
					</span>
					<motion.div
						style={{ transformOrigin: '50% 100%', filter: `drop-shadow(0 0 16px ${c.color}77)` }}
						animate={reduce ? undefined : { rotate: [-1.5, 1.5, -1.5], y: [0, -3, 0] }}
						whileHover={reduce ? undefined : { scale: 1.12, rotate: [0, -4, 4, -2, 0], transition: { duration: 0.6 } }}
						transition={{ duration: 3 + (i % 3) * 0.4, repeat: Infinity, ease: 'easeInOut', delay: i * 0.3 }}
					>
						<LoopCharacter person={outfit ? `${c.id}-${outfit}` : c.id} still={`/troop/sm/${c.id}${outfit ? `-${outfit}` : ''}-wave.webp`} className="h-20 w-auto sm:h-40" />
					</motion.div>
				</motion.a>
			))}
		</div>
	);
}
