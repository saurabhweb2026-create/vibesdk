import { useReducedMotion } from 'framer-motion';

type Garment = 'kurta' | 'saree' | 'lehenga' | 'phiran';
type Headwear = 'turban' | 'pheta' | 'topi' | 'cap' | 'bun' | 'gajra' | 'dupatta' | 'none';

interface Look {
	x: number;
	scale: number;
	skin: string;
	hair: string;
	top: string;
	bottom: string;
	accent: string;
	garment: Garment;
	headwear: Headwear;
	headColor?: string;
	beard?: boolean;
	bindi?: boolean;
	delay: number;
}

const FLOOR = 288;

const LOOKS: Look[] = [
	{ x: 70, scale: 1.12, skin: '#b9774a', hair: '#1c1410', top: '#fbf7ef', bottom: '#fbf7ef', accent: '#f59e0b', garment: 'kurta', headwear: 'turban', headColor: '#f97316', beard: true, delay: 0 },
	{ x: 190, scale: 1.08, skin: '#c98d5f', hair: '#1c1410', top: '#d1242a', bottom: '#c2185b', accent: '#fbbf24', garment: 'lehenga', headwear: 'dupatta', headColor: '#f59e0b', bindi: true, delay: 0.25 },
	{ x: 310, scale: 1.08, skin: '#a8683d', hair: '#120c08', top: '#fbf7ef', bottom: '#fbf7ef', accent: '#d1242a', garment: 'saree', headwear: 'bun', bindi: true, delay: 0.5 },
	{ x: 415, scale: 0.62, skin: '#d29a6c', hair: '#1c1410', top: '#2f4fd8', bottom: '#1f2a5c', accent: '#fbbf24', garment: 'kurta', headwear: 'none', delay: 0.15 },
	{ x: 520, scale: 1.1, skin: '#c58656', hair: '#120c08', top: '#ec4899', bottom: '#2f4fd8', accent: '#fbbf24', garment: 'lehenga', headwear: 'bun', bindi: true, delay: 0.4 },
	{ x: 640, scale: 1.14, skin: '#9c6038', hair: '#1c1410', top: '#fbf7ef', bottom: '#fbf7ef', accent: '#c2185b', garment: 'kurta', headwear: 'pheta', headColor: '#ec4899', delay: 0.1 },
	{ x: 735, scale: 0.58, skin: '#b9774a', hair: '#120c08', top: '#7c3aed', bottom: '#f59e0b', accent: '#fbbf24', garment: 'lehenga', headwear: 'bun', bindi: true, delay: 0.35 },
	{ x: 835, scale: 1.08, skin: '#7a4527', hair: '#120c08', top: '#1a8a4a', bottom: '#1a8a4a', accent: '#fbbf24', garment: 'saree', headwear: 'gajra', bindi: true, delay: 0.55 },
	{ x: 945, scale: 1.12, skin: '#c98d5f', hair: '#1c1410', top: '#fbf7ef', bottom: '#fbf7ef', accent: '#0f8f8f', garment: 'kurta', headwear: 'topi', headColor: '#fbf7ef', beard: true, delay: 0.2 },
	{ x: 1055, scale: 1.08, skin: '#d9a273', hair: '#120c08', top: '#fff4d6', bottom: '#fff4d6', accent: '#d1242a', garment: 'saree', headwear: 'bun', bindi: true, delay: 0.45 },
	{ x: 1150, scale: 1.1, skin: '#e0b088', hair: '#2a1d14', top: '#8a4b25', bottom: '#3b2a1c', accent: '#f59e0b', garment: 'phiran', headwear: 'cap', headColor: '#14110d', beard: true, delay: 0.3 },
];

const CONFETTI = ['#f59e0b', '#ec4899', '#2f4fd8', '#1a8a4a', '#d1242a', '#7c3aed', '#fbbf24', '#0f8f8f'];

function Arm({ side, skin, accent, delay, animate }: { side: -1 | 1; skin: string; accent: string; delay: number; animate: boolean }) {
	const sx = side * 18;
	const sy = -112;
	const swing = side === -1 ? ['-26', '14', '-26'] : ['26', '-14', '26'];
	return (
		<g>
			<path d={`M${sx} ${sy} L${sx + side * 17} ${sy - 36}`} stroke={skin} strokeWidth="7" strokeLinecap="round" fill="none" />
			<circle cx={sx + side * 15} cy={sy - 30} r="3.2" fill={accent} />
			{animate && (
				<animateTransform attributeName="transform" type="rotate" values={swing.map((a) => `${a} ${sx} ${sy}`).join(';')} dur="1.3s" begin={`${delay}s`} repeatCount="indefinite" calcMode="spline" keyTimes="0;0.5;1" keySplines="0.4 0 0.6 1;0.4 0 0.6 1" />
			)}
		</g>
	);
}

function Garments({ look }: { look: Look }) {
	const { garment, top, bottom, accent } = look;
	if (garment === 'saree') {
		return (
			<>
				<path d={`M-17 -70 L17 -70 L31 0 L-31 0 Z`} fill={bottom} stroke="#0000001a" />
				<rect x="-31" y="-6" width="62" height="6" fill={accent} />
				<path d="M-18 -118 Q0 -125 18 -118 L16 -66 L-16 -66 Z" fill={top} />
				<path d="M-17 -116 L17 -70" stroke={accent} strokeWidth="8" strokeLinecap="round" opacity="0.9" />
			</>
		);
	}
	if (garment === 'lehenga') {
		return (
			<>
				<path d="M-16 -68 L16 -68 L40 0 L-40 0 Z" fill={bottom} />
				{[-22, -8, 8, 22].map((dx) => (
					<circle key={dx} cx={dx} cy={-22 + (Math.abs(dx) > 10 ? 6 : 0)} r="2.4" fill={accent} />
				))}
				<rect x="-40" y="-6" width="80" height="6" fill={accent} />
				<path d="M-18 -118 Q0 -125 18 -118 L16 -66 L-16 -66 Z" fill={top} />
			</>
		);
	}
	if (garment === 'phiran') {
		return (
			<>
				<rect x="-13" y="-34" width="11" height="34" fill={bottom} />
				<rect x="2" y="-34" width="11" height="34" fill={bottom} />
				<path d="M-21 -118 Q0 -126 21 -118 L28 -26 Q0 -20 -28 -26 Z" fill={top} />
				<path d="M-28 -26 Q0 -20 28 -26" stroke={accent} strokeWidth="5" fill="none" />
				<path d="M0 -118 V-28" stroke={accent} strokeWidth="2" />
			</>
		);
	}
	return (
		<>
			<rect x="-14" y="-62" width="12" height="62" fill={bottom} stroke="#0000001a" />
			<rect x="2" y="-62" width="12" height="62" fill={bottom} stroke="#0000001a" />
			<path d="M-21 -118 Q0 -126 21 -118 L25 -48 Q0 -42 -25 -48 Z" fill={top} stroke="#0000001a" />
			<path d="M0 -118 V-52" stroke={accent} strokeWidth="2.5" />
			{[-100, -86, -72].map((y) => (
				<circle key={y} cx="0" cy={y} r="1.8" fill={accent} />
			))}
		</>
	);
}

function Head({ look }: { look: Look }) {
	const { skin, hair, headwear, headColor, accent, beard, bindi } = look;
	return (
		<g>
			{headwear === 'bun' && <circle cx="0" cy="-153" r="7" fill={hair} />}
			{headwear === 'dupatta' && <path d="M-18 -122 Q-22 -152 0 -154 Q22 -152 18 -122 Q8 -134 0 -134 Q-8 -134 -18 -122 Z" fill={headColor} />}
			<circle cx="0" cy="-135" r="14.5" fill={skin} />
			{headwear !== 'turban' && headwear !== 'pheta' && headwear !== 'topi' && headwear !== 'cap' && headwear !== 'dupatta' && (
				<path d="M-15 -136 a15 15 0 0 1 30 0 q-15 -9 -30 0 z" fill={hair} />
			)}
			{headwear === 'dupatta' && <path d="M-14 -138 a14 14 0 0 1 28 0 q-14 -7 -28 0 z" fill={hair} />}
			{headwear === 'gajra' && (
				<g>
					<path d="M-12 -146 Q0 -154 12 -146" stroke="#fffdf3" strokeWidth="4" strokeLinecap="round" fill="none" />
					<path d="M12 -146 q5 10 3 20" stroke="#fffdf3" strokeWidth="4" strokeLinecap="round" fill="none" strokeDasharray="1 4" />
				</g>
			)}
			{headwear === 'turban' && (
				<g>
					<ellipse cx="0" cy="-146" rx="17.5" ry="12" fill={headColor} />
					<path d="M-16 -144 Q0 -134 16 -148 M-14 -151 Q0 -142 14 -153" stroke="#00000030" strokeWidth="1.4" fill="none" />
				</g>
			)}
			{headwear === 'pheta' && (
				<g>
					<path d="M-17 -140 Q-16 -162 0 -163 Q16 -162 17 -140 Q0 -146 -17 -140 Z" fill={headColor} />
					<path d="M-14 -150 L14 -146 M-15 -144 L15 -141" stroke={accent} strokeWidth="2" />
					<path d="M15 -148 q14 4 12 20" stroke={headColor} strokeWidth="6" strokeLinecap="round" fill="none" />
				</g>
			)}
			{headwear === 'topi' && <path d="M-12 -144 Q0 -154 12 -144 L10 -140 Q0 -144 -10 -140 Z" fill={headColor} stroke="#0000001a" />}
			{headwear === 'cap' && (
				<g>
					<path d="M-13 -142 Q0 -158 13 -142 L12 -138 Q0 -142 -12 -138 Z" fill={headColor} />
					<circle cx="0" cy="-149" r="1.8" fill={accent} />
				</g>
			)}
			{beard && <path d="M-11 -131 Q0 -112 11 -131 Q0 -124 -11 -131 Z" fill={hair} />}
			<circle cx="-5" cy="-136" r="1.5" fill="#1c1410" />
			<circle cx="5" cy="-136" r="1.5" fill="#1c1410" />
			<path d="M-4 -129 Q0 -126 4 -129" stroke="#5a2418" strokeWidth="1.4" strokeLinecap="round" fill="none" />
			{bindi && <circle cx="0" cy="-142" r="2.1" fill="#d1242a" />}
		</g>
	);
}

function Person({ look, animate }: { look: Look; animate: boolean }) {
	const bounce = (
		<animateTransform attributeName="transform" type="translate" values="0 0;0 -7;0 0" dur="1.3s" begin={`${look.delay}s`} repeatCount="indefinite" calcMode="spline" keyTimes="0;0.5;1" keySplines="0.4 0 0.6 1;0.4 0 0.6 1" />
	);
	return (
		<g transform={`translate(${look.x} ${FLOOR}) scale(${look.scale})`}>
			<ellipse cx="0" cy="1" rx="34" ry="5" fill="#14110d" opacity="0.22" />
			<g>
				<Garments look={look} />
				<Arm side={-1} skin={look.skin} accent={look.accent} delay={look.delay} animate={animate} />
				<Arm side={1} skin={look.skin} accent={look.accent} delay={look.delay + 0.65} animate={animate} />
				<Head look={look} />
				{animate && bounce}
			</g>
		</g>
	);
}

function Kite({ x, y, color, tail, drift, delay, animate }: { x: number; y: number; color: string; tail: string; drift: number; delay: number; animate: boolean }) {
	return (
		<g transform={`translate(${x} ${y})`}>
			<g>
				<path d="M0 -22 L15 0 L0 26 L-15 0 Z" fill={color} />
				<path d="M0 -22 V26 M-15 0 H15" stroke="#ffffff90" strokeWidth="1" />
				<path d="M0 26 C-8 40 8 52 0 68 S-6 90 2 104" stroke={tail} strokeWidth="2" fill="none" />
				{animate && (
					<>
						<animateTransform attributeName="transform" type="translate" values={`0 0;${drift} -14;0 0`} dur="7s" begin={`${delay}s`} repeatCount="indefinite" calcMode="spline" keyTimes="0;0.5;1" keySplines="0.4 0 0.6 1;0.4 0 0.6 1" />
					</>
				)}
			</g>
		</g>
	);
}

/** A festive crowd of Indians from different regions dancing in their own dress, with kites and gulal in the air. */
export function IndianPeople({ className = '' }: { className?: string }) {
	const reduce = useReducedMotion();
	const animate = !reduce;
	return (
		<svg viewBox="0 0 1200 300" preserveAspectRatio="xMidYMax slice" aria-hidden className={className}>
			{LOOKS.map((look) => (
				<Person key={look.x} look={look} animate={animate} />
			))}
			<Kite x={250} y={60} color="#d1242a" tail="#d1242a" drift={22} delay={0} animate={animate} />
			<Kite x={620} y={34} color="#2f4fd8" tail="#2f4fd8" drift={-20} delay={1.4} animate={animate} />
			<Kite x={980} y={62} color="#f59e0b" tail="#b45309" drift={18} delay={0.7} animate={animate} />
			<Kite x={430} y={118} color="#1a8a4a" tail="#1a8a4a" drift={-14} delay={2.1} animate={animate} />
			{CONFETTI.flatMap((color, i) =>
				[0, 1].map((k) => {
					const cx = 60 + ((i * 2 + k) * 71) % 1100;
					const cy = 150 + ((i * 37 + k * 59) % 90);
					return (
						<circle key={`${color}-${k}`} cx={cx} cy={cy} r={2.4 + (k + i) % 3} fill={color} opacity={animate ? 0 : 0.7}>
							{animate && (
								<>
									<animate attributeName="cy" values={`${cy};${cy - 120}`} dur={`${4 + ((i + k) % 3)}s`} begin={`${(i * 0.6 + k * 1.7) % 5}s`} repeatCount="indefinite" />
									<animate attributeName="opacity" values="0;0.85;0" dur={`${4 + ((i + k) % 3)}s`} begin={`${(i * 0.6 + k * 1.7) % 5}s`} repeatCount="indefinite" />
								</>
							)}
						</circle>
					);
				}),
			)}
		</svg>
	);
}
