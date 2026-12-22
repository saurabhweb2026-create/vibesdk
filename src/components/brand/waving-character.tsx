import type { ReactNode } from 'react';
import { motion, useReducedMotion } from 'framer-motion';

import { setArt, useOutfit, type HelperPerson, type Look, type TroopPerson } from '@/lib/outfits';
import { LoopCharacter } from './loop-character';

export type { TroopPerson };

interface WavingCharacterProps {
	person: TroopPerson;
	/** Shows this look instead of the one the person wears, for trying clothes on. */
	look?: Look;
	color: string;
	className?: string;
	delay?: number;
	/** Plays the teammate's moving loop in the everyday look, where the browser can. */
	moving?: boolean;
}

/** Teammates drawn without the wardrobe: they wear their everyday picture only. */
export type GuestPerson = HelperPerson;

/** Sways gently from the feet; hover adds a wave-back. */
function Sway({ delay, children }: { delay: number; children: ReactNode }) {
	const reduce = useReducedMotion();
	return (
		<motion.div
			className="relative isolate inline-block"
			style={{ transformOrigin: '50% 100%' }}
			animate={reduce ? undefined : { rotate: [-1.2, 1.2, -1.2], y: [0, -4, 0] }}
			whileHover={reduce ? undefined : { scale: 1.06, rotate: [0, -3, 3, -2, 0], transition: { duration: 0.7 } }}
			transition={{ duration: 3.4, repeat: Infinity, ease: 'easeInOut', delay }}
		>
			{children}
		</motion.div>
	);
}

const glowOf = (color: string) => ({ filter: `drop-shadow(0 0 18px ${color}88)` });

/** Transparent full-body character that sways gently from the feet, in the full outfit they wear. */
export function WavingCharacter({ person, color, look, className = 'h-72', delay = 0, moving = false }: WavingCharacterProps) {
	const { lookFor } = useOutfit();
	const art = setArt(look ?? lookFor(person));
	const still = `/troop/${person}${art}-wave.webp`;

	return (
		<Sway delay={delay}>
			{moving && !art ? (
				<LoopCharacter person={person} still={still} className={`w-auto ${className}`} style={glowOf(color)} />
			) : (
				<img src={still} alt={person} draggable={false} className={`w-auto ${className}`} style={glowOf(color)} />
			)}
		</Sway>
	);
}

/** A helper in whatever full outfit the owner picked for them. */
export function GuestCharacter({ person, color, className = 'h-72', delay = 0 }: { person: GuestPerson; color: string; className?: string; delay?: number }) {
	const { waveSrc } = useOutfit();
	return (
		<Sway delay={delay}>
			<img src={waveSrc(person)} alt={person} draggable={false} className={`w-auto ${className}`} style={glowOf(color)} />
		</Sway>
	);
}
