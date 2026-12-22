import { useEffect, useState, type CSSProperties } from 'react';

/** Teammates with a moving loop in /troop/loops. The rest show their still picture. */
const LOOPS = new Set(['jack', 'john', 'maria', 'anni', 'leo', 'rita', 'zoya', 'arjun']);

/** Transparent WebM plays in Chrome, Edge, Firefox and Android. Safari and iOS draw its transparency black, so they keep the still. */
function canPlayAlphaLoop(): boolean {
	if (typeof window === 'undefined') return false;
	const ua = navigator.userAgent;
	const appleWebKit = /iPhone|iPad|iPod/.test(ua) || (/Safari/.test(ua) && !/Chrome|Chromium|Edg|Android/.test(ua));
	if (appleWebKit) return false;
	if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
	const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
	if (connection?.saveData) return false;
	return document.createElement('video').canPlayType('video/webm; codecs="vp9"') !== '';
}

interface LoopCharacterProps {
	person: string;
	still: string;
	className?: string;
	style?: CSSProperties;
}

/** A teammate's moving loop where the browser can show it, otherwise their still picture. The still stays until the loop can play. */
export function LoopCharacter({ person, still, className, style }: LoopCharacterProps) {
	const [moving, setMoving] = useState(false);
	const [playing, setPlaying] = useState(false);
	useEffect(() => setMoving(LOOPS.has(person) && canPlayAlphaLoop()), [person]);

	return (
		<>
			{!playing && <img src={still} alt="" draggable={false} className={className} style={style} />}
			{moving && (
				<video
					src={`/troop/loops/${person}-loop.webm`}
					autoPlay
					muted
					loop
					playsInline
					preload="auto"
					aria-hidden
					className={playing ? className : 'pointer-events-none absolute size-px opacity-0'}
					style={playing ? style : undefined}
					onCanPlay={() => setPlaying(true)}
					onError={() => {
						setMoving(false);
						setPlaying(false);
					}}
				/>
			)}
		</>
	);
}
