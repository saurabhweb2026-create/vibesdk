import { motion, useReducedMotion } from 'framer-motion';

const INK = '#1b1838';
const BASE = 296;

const dome = (cx: number, by: number, r: number): string => `M${cx - r} ${by} C${cx - r} ${by - r * 1.3} ${cx + r} ${by - r * 1.3} ${cx + r} ${by} Z`;
const pointedArch = (x: number, by: number, w: number, h: number): string => {
	const spring = by - h + w * 0.55;
	return `M${x} ${by} V${spring} Q${x} ${by - h + w * 0.1} ${x + w / 2} ${by - h} Q${x + w} ${by - h + w * 0.1} ${x + w} ${spring} V${by} Z`;
};
const rect = (x: number, y: number, w: number, h: number): string => `M${x} ${y} h${w} v${h} h${-w} Z`;
const finial = (cx: number, top: number, h: number): string => `${rect(cx - 1, top - h, 2, h)} ${dome(cx, top - h + 4, 4)}`;

function tomb(cx: number): string {
	const parts: string[] = [];
	parts.push(rect(cx - 150, BASE - 26, 300, 26));
	parts.push(rect(cx - 96, BASE - 118, 192, 92));
	parts.push(rect(cx - 52, BASE - 148, 104, 30));
	parts.push(dome(cx, BASE - 148, 62));
	parts.push(finial(cx, BASE - 148 - 62 * 0.98, 26));
	for (const dx of [-124, 124]) {
		const x = cx + dx;
		parts.push(rect(x - 7, BASE - 206, 14, 180));
		parts.push(rect(x - 11, BASE - 168, 22, 5));
		parts.push(rect(x - 11, BASE - 124, 22, 5));
		parts.push(dome(x, BASE - 206, 11));
		parts.push(finial(x, BASE - 206 - 11 * 0.98, 12));
	}
	for (const dx of [-70, 70]) parts.push(dome(cx + dx, BASE - 118, 17), finial(cx + dx, BASE - 118 - 16, 9));
	return parts.join(' ');
}

const tombWindows = (cx: number): string => [-66, -22, 22, 66].map((dx) => pointedArch(cx + dx - 10, BASE, 20, 70)).join(' ') + ' ' + pointedArch(cx - 20, BASE - 26, 40, 104);

function gopuram(cx: number, baseW: number, tiers: number): string {
	const parts: string[] = [rect(cx - baseW / 2 - 6, BASE - 14, baseW + 12, 14)];
	let y = BASE - 14;
	for (let i = 0; i < tiers; i += 1) {
		const w = baseW * (1 - i * 0.14);
		parts.push(rect(cx - w / 2, y - 26, w, 26), rect(cx - w / 2 - 4, y - 30, w + 8, 4));
		y -= 30;
	}
	parts.push(dome(cx, y, 14), finial(cx, y - 14 * 0.98, 18));
	return parts.join(' ');
}

const shikhara = (cx: number, h: number): string => {
	const top = BASE - h;
	return [
		`M${cx - 62} ${BASE} V${BASE - 34} C${cx - 60} ${BASE - h * 0.5} ${cx - 36} ${BASE - h * 0.82} ${cx - 8} ${top} H${cx + 8} C${cx + 36} ${BASE - h * 0.82} ${cx + 60} ${BASE - h * 0.5} ${cx + 62} ${BASE - 34} V${BASE} Z`,
		`M${cx - 14} ${top} a14 6 0 1 0 28 0 Z`,
		dome(cx, top - 4, 9),
		finial(cx, top - 4 - 9 * 0.98, 20),
		rect(cx - 86, BASE - 30, 172, 30),
		rect(cx - 74, BASE - 46, 148, 16),
	].join(' ');
};

function haveli(x: number, w: number, h: number): string {
	const parts: string[] = [rect(x, BASE - h, w, h)];
	for (let i = 0; i < Math.floor(w / 14); i += 1) parts.push(rect(x + 2 + i * 14, BASE - h - 8, 8, 8));
	parts.push(rect(x + w / 2 - 20, BASE - h * 0.62, 40, 32), dome(x + w / 2, BASE - h * 0.62, 20), finial(x + w / 2, BASE - h * 0.62 - 19, 8));
	return parts.join(' ');
}
const haveliWindows = (x: number, w: number, h: number): string => {
	const out: string[] = [];
	for (let i = 0; i < Math.floor(w / 36); i += 1) out.push(pointedArch(x + 12 + i * 36, BASE - 8, 16, 38));
	out.push(pointedArch(x + w / 2 - 9, BASE - h * 0.62 + 30, 18, 24));
	return out.join(' ');
};

function darwaza(x: number, w: number, h: number): string {
	return [rect(x, BASE - h, w, h), rect(x - 8, BASE - h - 10, w + 16, 10), dome(x + 10, BASE - h - 10, 14), dome(x + w - 10, BASE - h - 10, 14), dome(x + w / 2, BASE - h - 10, 22), finial(x + w / 2, BASE - h - 10 - 21, 14)].join(' ');
}

function chhatri(x: number): string {
	const parts: string[] = [rect(x - 46, BASE - 10, 92, 10), rect(x - 40, BASE - 14, 80, 4)];
	for (const dx of [-36, -12, 12, 36]) parts.push(rect(x + dx - 3, BASE - 62, 6, 48));
	parts.push(rect(x - 44, BASE - 70, 88, 8), dome(x, BASE - 70, 28), finial(x, BASE - 70 - 27, 16));
	return parts.join(' ');
}

function palm(x: number, h: number, lean: number): { trunk: string; fronds: string[] } {
	const topX = x + lean;
	const topY = BASE - h;
	const trunk = `M${x - 4} ${BASE} Q${x + lean * 0.2} ${BASE - h * 0.5} ${topX - 2} ${topY} L${topX + 2} ${topY} Q${x + lean * 0.2 + 7} ${BASE - h * 0.5} ${x + 4} ${BASE} Z`;
	const fronds = [-70, -40, -12, 14, 42, 72].map((deg) => {
		const rad = ((deg - 90) * Math.PI) / 180;
		const len = 54 + Math.abs(deg) * 0.15;
		const ex = topX + Math.cos(rad) * len;
		const ey = topY + Math.sin(rad) * len * 0.55 + Math.abs(deg) * 0.35;
		const cx = topX + Math.cos(rad) * len * 0.55;
		const cy = topY + Math.sin(rad) * len * 0.9 - 6;
		return `M${topX} ${topY} Q${cx} ${cy} ${ex} ${ey} Q${cx + 2} ${cy + 9} ${topX} ${topY + 2} Z`;
	});
	return { trunk, fronds };
}

const FAR_SHAPES = [
	haveli(30, 120, 70), gopuram(250, 110, 4), darwaza(400, 120, 96), tomb(700), shikhara(1000, 190), haveli(1100, 150, 80), chhatri(1300), haveli(1340, 100, 60),
].join(' ');

const NEAR_SOLID = [chhatri(70), gopuram(250, 130, 5), haveli(380, 150, 92), tomb(720), shikhara(1030, 214), darwaza(1150, 170, 128)].join(' ');
const NEAR_CUTS = [haveliWindows(380, 150, 92), tombWindows(720), pointedArch(1150 + 170 / 2 - 24, BASE, 48, 92), pointedArch(250 - 12, BASE - 14, 24, 40)].join(' ');

const LIT: Array<[number, number]> = [[392, 262], [428, 262], [464, 262], [696, 262], [738, 262], [680, 238], [758, 238], [1190, 270], [1252, 270], [250, 276]];

const KITES = [
	{ x: 230, y: 74, color: '#db2777', delay: 0 },
	{ x: 880, y: 56, color: '#0d9488', delay: 0.8 },
	{ x: 1210, y: 96, color: '#f59e0b', delay: 1.6 },
];

const BIRDS: Array<[number, number]> = [[540, 70], [572, 88], [610, 62], [1040, 110], [1068, 96]];

/**
 * An Indian skyline at sunrise: a domed tomb with minarets, a stepped temple tower, a gateway,
 * a haveli row, palms, paper kites and a rangoli border. All drawn in SVG so it stays sharp.
 */
export function IndianSkyline({ className = '' }: { className?: string }) {
	const reduce = useReducedMotion();
	const palms = [palm(1320, 150, 18), palm(1390, 118, -14), palm(30, 124, 12)];
	return (
		<svg viewBox="0 0 1440 320" preserveAspectRatio="xMidYMax slice" aria-hidden className={className}>
			<defs>
				<radialGradient id="sk-sun" cx="50%" cy="50%" r="50%">
					<stop offset="0" stopColor="#ffe29a" />
					<stop offset="0.55" stopColor="#ffb347" stopOpacity="0.85" />
					<stop offset="1" stopColor="#ff8a3d" stopOpacity="0" />
				</radialGradient>
				<linearGradient id="sk-haze" x1="0" y1="0" x2="0" y2="1">
					<stop offset="0" stopColor="#f59e0b" stopOpacity="0" />
					<stop offset="1" stopColor="#f59e0b" stopOpacity="0.28" />
				</linearGradient>
				<pattern id="sk-rangoli" width="40" height="24" patternUnits="userSpaceOnUse">
					<rect width="40" height="24" fill={INK} />
					<path d="M20 3 L30 12 L20 21 L10 12 Z" fill="#f59e0b" />
					<path d="M20 8 L25 12 L20 16 L15 12 Z" fill={INK} />
					<circle cx="0" cy="12" r="3" fill="#db2777" />
					<circle cx="40" cy="12" r="3" fill="#db2777" />
					<circle cx="20" cy="1.5" r="1.6" fill="#2dd4bf" />
					<circle cx="20" cy="22.5" r="1.6" fill="#2dd4bf" />
				</pattern>
			</defs>
			<rect width="1440" height="320" fill="url(#sk-haze)" />
			<circle cx="720" cy="238" r="190" fill="url(#sk-sun)" />
			<path d={FAR_SHAPES} fill="#c2663a" opacity="0.32" fillRule="nonzero" />
			{KITES.map((k) => (
				<motion.g
					key={k.x}
					style={{ transformBox: 'fill-box', transformOrigin: '50% 100%' }}
					animate={reduce ? undefined : { y: [0, -9, 0], rotate: [-4, 4, -4] }}
					transition={{ duration: 5 + k.delay, repeat: Infinity, ease: 'easeInOut', delay: k.delay }}
				>
					<path d={`M${k.x} ${k.y + 34} Q${k.x - 30} ${k.y + 120} ${k.x - 12} ${BASE - 70}`} stroke={INK} strokeOpacity="0.35" strokeWidth="1" fill="none" />
					<path d={`M${k.x} ${k.y} L${k.x + 20} ${k.y + 18} L${k.x} ${k.y + 38} L${k.x - 20} ${k.y + 18} Z`} fill={k.color} />
					<path d={`M${k.x} ${k.y} L${k.x + 20} ${k.y + 18} L${k.x} ${k.y + 18} Z`} fill="#ffffff" opacity="0.35" />
					<path d={`M${k.x} ${k.y + 38} q-6 8 0 14 t0 14 t0 14`} stroke={k.color} strokeWidth="2" fill="none" />
				</motion.g>
			))}
			{BIRDS.map(([x, y], i) => (
				<motion.path
					key={`${x}-${y}`}
					d={`M${x} ${y} q6 -7 12 0 q6 -7 12 0`}
					stroke={INK}
					strokeOpacity="0.55"
					strokeWidth="1.6"
					fill="none"
					strokeLinecap="round"
					animate={reduce ? undefined : { x: [0, 14, 0], y: [0, -5, 0] }}
					transition={{ duration: 6 + i, repeat: Infinity, ease: 'easeInOut', delay: i * 0.4 }}
				/>
			))}
			<path d={`${NEAR_SOLID} ${NEAR_CUTS}`} fill={INK} fillRule="evenodd" />
			{palms.map((p, i) => (
				<g key={i} fill={INK}>
					<path d={p.trunk} />
					{p.fronds.map((d, j) => <path key={j} d={d} />)}
				</g>
			))}
			{LIT.map(([x, y], i) => (
				<motion.rect
					key={`${x}-${y}`}
					x={x}
					y={y}
					width="5"
					height="9"
					rx="2"
					fill="#ffd27a"
					animate={reduce ? undefined : { opacity: [0.35, 1, 0.5, 1] }}
					transition={{ duration: 3 + (i % 4), repeat: Infinity, ease: 'easeInOut', delay: i * 0.3 }}
				/>
			))}
			<rect y={BASE} width="1440" height="24" fill="url(#sk-rangoli)" />
			<rect y={BASE} width="1440" height="2" fill="#f59e0b" />
		</svg>
	);
}

const FLAGS = ['#f59e0b', '#db2777', '#0d9488', '#fb923c', '#7c3aed', '#facc15'];

/** Height of the festoon between two posts, as a quadratic curve that sags in the middle. */
const sag = (u: number): number => (1 - u) ** 2 * 6 + 2 * (1 - u) * u * 58 + u ** 2 * 6;

/** A string of marigold and silk flags hung across the top of a section, as at a festival. */
export function Bunting({ className = '' }: { className?: string }) {
	const flags = Array.from({ length: 34 }, (_, i) => i);
	return (
		<svg viewBox="0 0 1440 70" preserveAspectRatio="none" aria-hidden className={className}>
			<path d="M0 6 Q360 58 720 6 Q1080 58 1440 6" stroke="#14110d" strokeOpacity="0.45" strokeWidth="1.3" fill="none" />
			{flags.map((i) => {
				const x = ((i + 0.5) / flags.length) * 1440;
				const y = sag((x % 720) / 720) + 1;
				return <path key={i} d={`M${x - 11} ${y} L${x + 11} ${y} L${x} ${y + 26} Z`} fill={FLAGS[i % FLAGS.length]} opacity="0.92" />;
			})}
		</svg>
	);
}
