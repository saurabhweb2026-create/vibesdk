import { motion, useReducedMotion } from 'framer-motion';

interface ScenePalette {
	sky: [string, string];
	far: string;
	near: string;
	ground: string;
	window: string;
	lit: boolean;
	awning: [string, string];
	shop: string;
	sign: string;
	signText: string;
	glow: string;
	sky_body: 'sun' | 'low-sun' | 'moon' | 'planet' | 'neon-moon';
	decor: 'clouds' | 'bunting' | 'stars' | 'lanterns' | 'sea' | 'galaxy' | 'neon';
}

const PALETTES: Record<string, ScenePalette> = {
	daylight: { sky: ['#9fd3ff', '#eaf6ff'], far: '#c9d8ec', near: '#a9bedb', ground: '#dfe8f2', window: '#ffffff', lit: false, awning: ['#3b82f6', '#ffffff'], shop: '#ffffff', sign: '#0f172a', signText: '#ffffff', glow: '#6ee7b7', sky_body: 'sun', decor: 'clouds' },
	marigold: { sky: ['#ffc477', '#fff4e2'], far: '#f3c591', near: '#e7a163', ground: '#f4d6a8', window: '#fff7e6', lit: false, awning: ['#ea580c', '#facc15'], shop: '#fff3df', sign: '#7c2d12', signText: '#fde68a', glow: '#f97316', sky_body: 'sun', decor: 'bunting' },
	midnight: { sky: ['#05060a', '#1b2340'], far: '#161b30', near: '#0e1224', ground: '#0a0d18', window: '#ffd27a', lit: true, awning: ['#8bf0c4', '#1e293b'], shop: '#1a2036', sign: '#8bf0c4', signText: '#05060a', glow: '#7aa2ff', sky_body: 'moon', decor: 'stars' },
	sunset: { sky: ['#2a0b1f', '#f97316'], far: '#5a1d2c', near: '#3a121b', ground: '#22080e', window: '#ffc46b', lit: true, awning: ['#fbbf24', '#ec4899'], shop: '#3d1620', sign: '#fbbf24', signText: '#2a0b1f', glow: '#fb7185', sky_body: 'low-sun', decor: 'lanterns' },
	ocean: { sky: ['#03121f', '#0f4c6f'], far: '#0b2e45', near: '#072133', ground: '#06263b', window: '#9be7ff', lit: true, awning: ['#38bdf8', '#e0f2fe'], shop: '#0b3147', sign: '#2dd4bf', signText: '#03121f', glow: '#22d3ee', sky_body: 'moon', decor: 'sea' },
	galaxy: { sky: ['#07031a', '#2a1260'], far: '#1d1045', near: '#140a33', ground: '#0d0624', window: '#e9d5ff', lit: true, awning: ['#c084fc', '#60a5fa'], shop: '#1f1248', sign: '#e879f9', signText: '#07031a', glow: '#a78bfa', sky_body: 'planet', decor: 'galaxy' },
	neon: { sky: ['#02060f', '#0c1633'], far: '#0a1226', near: '#060b1a', ground: '#03060d', window: '#22d3ee', lit: true, awning: ['#22d3ee', '#e879f9'], shop: '#0a1330', sign: '#e879f9', signText: '#02060f', glow: '#22d3ee', sky_body: 'neon-moon', decor: 'neon' },
};

/** Fixed skyline so the scene never jumps between renders. */
const FAR = Array.from({ length: 22 }, (_, i) => ({ x: i * 68 - 10, w: 56 + ((i * 13) % 26), h: 70 + ((i * 37) % 90) }));
const NEAR = Array.from({ length: 16 }, (_, i) => ({ x: i * 96 - 20, w: 74 + ((i * 17) % 30), h: 60 + ((i * 29) % 70) }));
const STARS = Array.from({ length: 46 }, (_, i) => ({ x: (i * 197) % 1440, y: 12 + ((i * 53) % 150), r: 0.8 + (i % 3) * 0.6, d: 2 + (i % 5) * 0.6 }));

const TEAM = ['jack', 'john', 'maria', 'anni', 'bob', 'leo', 'rita', 'zoya', 'arjun'];

/** The footer scene: your shop on a street, open, with the whole team out front. Sky and decor follow the look. */
export function LookScene({ look, outfit = '' }: { look: string; outfit?: string }) {
	const p = PALETTES[look] ?? PALETTES.daylight;
	const reduce = useReducedMotion();
	const twinkle = reduce ? '' : 'lp-twinkle';

	return (
		<div className="relative h-[230px] overflow-hidden sm:h-[300px]" aria-hidden>
			<svg viewBox="0 0 1440 300" preserveAspectRatio="xMidYMax slice" className="absolute inset-0 h-full w-full">
				<defs>
					<linearGradient id="ls-sky" x1="0" y1="0" x2="0" y2="1">
						<stop offset="0" stopColor={p.sky[0]} />
						<stop offset="1" stopColor={p.sky[1]} />
					</linearGradient>
					<radialGradient id="ls-glow" cx="0.5" cy="1" r="0.6">
						<stop offset="0" stopColor={p.glow} stopOpacity="0.45" />
						<stop offset="1" stopColor={p.glow} stopOpacity="0" />
					</radialGradient>
					<pattern id="ls-awning" width="40" height="30" patternUnits="userSpaceOnUse">
						<rect width="20" height="30" fill={p.awning[0]} />
						<rect x="20" width="20" height="30" fill={p.awning[1]} />
					</pattern>
				</defs>
				<rect width="1440" height="300" fill="url(#ls-sky)" />

				{(p.decor === 'stars' || p.decor === 'galaxy' || p.decor === 'sea' || p.decor === 'neon') &&
					STARS.map((s, i) => <circle key={i} cx={s.x} cy={s.y} r={s.r} fill="#ffffff" className={twinkle} style={{ animationDuration: `${s.d}s`, animationDelay: `${-i * 0.37}s` }} />)}

				{p.sky_body === 'sun' && (
					<g>
						<circle cx="1180" cy="70" r="70" fill="#fff3c4" opacity="0.5" />
						<circle cx="1180" cy="70" r="40" fill="#ffd166" />
					</g>
				)}
				{p.sky_body === 'low-sun' && (
					<g>
						<circle cx="720" cy="210" r="150" fill="#ffb347" opacity="0.25" />
						<circle cx="720" cy="210" r="88" fill="#ffcf70" />
					</g>
				)}
				{(p.sky_body === 'moon' || p.sky_body === 'neon-moon') && (
					<g>
						<circle cx="1210" cy="66" r="52" fill={p.sky_body === 'neon-moon' ? '#e879f9' : '#e8ecff'} opacity="0.18" />
						<circle cx="1210" cy="66" r="30" fill={p.sky_body === 'neon-moon' ? 'none' : '#eef1ff'} stroke={p.sky_body === 'neon-moon' ? '#e879f9' : 'none'} strokeWidth="3" />
						{p.sky_body === 'moon' && <circle cx="1222" cy="58" r="26" fill={p.sky[0]} opacity="0.85" />}
					</g>
				)}
				{p.sky_body === 'planet' && (
					<g>
						<circle cx="1180" cy="78" r="38" fill="#a78bfa" />
						<circle cx="1168" cy="68" r="38" fill="#c4b5fd" opacity="0.35" />
						<ellipse cx="1180" cy="80" rx="72" ry="14" fill="none" stroke="#f0abfc" strokeWidth="4" transform="rotate(-14 1180 80)" />
						<circle cx="260" cy="60" r="12" fill="#60a5fa" />
					</g>
				)}

				{p.decor === 'clouds' &&
					[
						[180, 70, 1],
						[520, 40, 0.8],
						[880, 90, 1.1],
					].map(([x, y, k], i) => (
						<g key={i} transform={`translate(${x} ${y}) scale(${k})`}>
							<g className={reduce ? '' : 'lp-drift'} style={{ animationDelay: `${-i * 6}s` }}>
							<ellipse cx="0" cy="0" rx="60" ry="18" fill="#ffffff" opacity="0.9" />
							<ellipse cx="-22" cy="-12" rx="30" ry="20" fill="#ffffff" opacity="0.9" />
							<ellipse cx="18" cy="-16" rx="34" ry="24" fill="#ffffff" opacity="0.9" />
							</g>
						</g>
					))}
				{p.decor === 'lanterns' &&
					Array.from({ length: 9 }, (_, i) => (
						<g key={i} className={reduce ? '' : 'lp-rise'} style={{ animationDelay: `${-i * 1.7}s`, animationDuration: `${12 + (i % 4) * 2}s` }}>
							<rect x={120 + i * 150} y={60 + ((i * 37) % 80)} width="14" height="18" rx="5" fill="#ffb347" />
							<rect x={120 + i * 150} y={60 + ((i * 37) % 80)} width="14" height="18" rx="5" fill="#ffd27a" opacity="0.6" style={{ filter: 'blur(4px)' }} />
						</g>
					))}
				{p.decor === 'galaxy' && !reduce && (
					<g>
						<line x1="300" y1="30" x2="380" y2="70" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" className="lp-shoot" />
						<line x1="900" y1="20" x2="980" y2="60" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" className="lp-shoot" style={{ animationDelay: '-3s' }} />
					</g>
				)}

				{FAR.map((b, i) => (
					<rect key={i} x={b.x} y={250 - b.h} width={b.w} height={b.h + 50} fill={p.far} />
				))}
				{NEAR.map((b, i) => (
					<g key={i}>
						<rect x={b.x} y={262 - b.h} width={b.w} height={b.h + 40} fill={p.near} />
						{p.lit &&
							Array.from({ length: 6 }, (_, k) => (
								<rect key={k} x={b.x + 12 + (k % 3) * 20} y={272 - b.h + Math.floor(k / 3) * 22} width="9" height="11" rx="1.5" fill={p.window} opacity={(i + k) % 3 === 0 ? 0.15 : 0.75} />
							))}
					</g>
				))}

				{p.decor === 'neon' && (
					<g fontFamily="ui-monospace, monospace" fontWeight="700">
						<text x="180" y="190" fill="#22d3ee" fontSize="22" className={reduce ? '' : 'lp-flicker'} style={{ filter: 'drop-shadow(0 0 6px #22d3ee)' }}>OPEN 24/7</text>
						<text x="1130" y="200" fill="#e879f9" fontSize="22" style={{ filter: 'drop-shadow(0 0 6px #e879f9)' }}>CHAI ☕</text>
					</g>
				)}

				{p.decor === 'sea' && (
					<g>
						<rect x="0" y="262" width="1440" height="40" fill={p.ground} />
						{Array.from({ length: 12 }, (_, i) => (
							<path key={i} d={`M${i * 130} 275 q 20 -8 40 0 t 40 0`} stroke="#67e8f9" strokeWidth="2" fill="none" opacity="0.5" className={reduce ? '' : 'lp-wave'} style={{ animationDelay: `${-i * 0.4}s` }} />
						))}
					</g>
				)}

				{/* Your shop */}
<ellipse cx="720" cy="300" rx="420" ry="90" fill="url(#ls-glow)" />
				<g>
					<rect x="560" y="120" width="320" height="180" rx="6" fill={p.shop} />
					<rect x="590" y="132" width="260" height="38" rx="8" fill={p.sign} />
					<text x="720" y="158" textAnchor="middle" fontFamily="system-ui, sans-serif" fontWeight="700" fontSize="18" letterSpacing="3" fill={p.signText}>
						YOUR SHOP
					</text>
					<path d="M548 178 H892 L876 210 H564 Z" fill="url(#ls-awning)" />
					<path d="M564 210 q 13 12 26 0 q 13 12 26 0 q 13 12 26 0 q 13 12 26 0 q 13 12 26 0 q 13 12 26 0 q 13 12 26 0 q 13 12 26 0 q 13 12 26 0 q 13 12 26 0 q 13 12 26 0 q 13 12 26 0" fill={p.awning[0]} />
					<rect x="590" y="226" width="110" height="74" rx="4" fill={p.window} opacity={p.lit ? 0.85 : 0.6} />
					<rect x="740" y="226" width="110" height="74" rx="4" fill={p.window} opacity={p.lit ? 0.85 : 0.6} />
				</g>

				{p.decor === 'bunting' && (
					<g>
						<path d="M0 22 Q 360 70 720 22 T 1440 22" stroke="#7c2d12" strokeWidth="1.5" fill="none" />
						{Array.from({ length: 30 }, (_, i) => {
							const x = i * 50 + 10;
							const t = (x % 720) / 720;
							const y = 22 + Math.sin(t * Math.PI) * 24;
							return <path key={i} d={`M${x} ${y} l12 0 l-6 16 z`} fill={['#ea580c', '#facc15', '#db2777', '#16a34a'][i % 4]} />;
						})}
					</g>
				)}

				{p.decor !== 'sea' && <rect x="0" y="292" width="1440" height="8" fill={p.ground} />}
			</svg>

			{/* The team, out front */}
			<div className="absolute inset-x-0 bottom-1 flex items-end justify-center gap-0 sm:gap-1">
				{TEAM.map((id, i) => (
					<motion.img
						key={id}
						src={`/troop/sm/${id}${outfit && id !== 'bob' ? `-${outfit}` : ''}-wave.webp`}
						alt=""
						draggable={false}
						loading="lazy"
						className="h-[64px] w-auto sm:h-[96px]"
						style={{ filter: 'drop-shadow(0 6px 6px rgba(0,0,0,0.35))' }}
						animate={reduce ? undefined : { y: [0, -4, 0] }}
						transition={{ duration: 2.4 + (i % 3) * 0.3, repeat: Infinity, ease: 'easeInOut', delay: i * 0.2 }}
					/>
				))}
			</div>
		</div>
	);
}
