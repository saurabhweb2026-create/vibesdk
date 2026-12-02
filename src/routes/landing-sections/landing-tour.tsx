import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Pause, Play, Volume2, VolumeX } from 'lucide-react';

interface Chapter {
	id: string;
	name: string;
	line: string;
	color: string;
	/** Second of the tour where this teammate's glimpse starts. */
	start: number;
}

const CHAPTERS: Chapter[] = [
	{ id: 'jack', name: 'Jack', line: 'Builds the website while you watch', color: '#2563eb', start: 0 },
	{ id: 'john', name: 'John', line: 'Plans a month of posts and reels', color: '#db2777', start: 7 },
	{ id: 'maria', name: 'Maria', line: 'Answers visitors and saves leads', color: '#0d9488', start: 14 },
	{ id: 'anni', name: 'Anni', line: 'Chats on WhatsApp with ad customers', color: '#16a34a', start: 21 },
];

const SRC = '/media/alwaysbro-tour.mp4';
const POSTER = '/media/alwaysbro-tour.jpg';

function activeChapter(time: number): number {
	let index = 0;
	CHAPTERS.forEach((c, i) => {
		if (time >= c.start - 0.05) index = i;
	});
	return index;
}

/** A short silent tour of the real app, one glimpse per teammate. */
export function LandingTour() {
	const video = useRef<HTMLVideoElement>(null);
	const [playing, setPlaying] = useState(false);
	const [muted, setMuted] = useState(true);
	const [current, setCurrent] = useState(0);
	const [progress, setProgress] = useState(0);

	useEffect(() => {
		const el = video.current;
		if (!el) return undefined;
		const onTime = () => {
			setCurrent(activeChapter(el.currentTime));
			setProgress(el.duration ? el.currentTime / el.duration : 0);
		};
		const onPlay = () => setPlaying(true);
		const onPause = () => setPlaying(false);
		el.addEventListener('timeupdate', onTime);
		el.addEventListener('play', onPlay);
		el.addEventListener('pause', onPause);
		return () => {
			el.removeEventListener('timeupdate', onTime);
			el.removeEventListener('play', onPlay);
			el.removeEventListener('pause', onPause);
		};
	}, []);

	const jump = (c: Chapter) => {
		const el = video.current;
		if (!el) return;
		el.currentTime = c.start;
		void el.play();
	};
	const toggle = () => {
		const el = video.current;
		if (!el) return;
		if (el.paused) void el.play();
		else el.pause();
	};

	return (
		<div className="mx-auto grid max-w-6xl items-center gap-10 px-5 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.5fr)]">
			<div className="flex flex-col gap-2">
				{CHAPTERS.map((c, i) => {
					const on = i === current;
					return (
						<button
							key={c.id}
							type="button"
							onClick={() => jump(c)}
							className={`group flex items-center gap-4 rounded-2xl border p-3 text-left outline-none transition-all focus-visible:ring-2 focus-visible:ring-[#14110d] ${on ? 'border-[#14110d]/15 bg-white shadow-[0_14px_40px_-20px_rgba(20,17,13,0.4)]' : 'border-transparent hover:bg-white/60'}`}
						>
							<img src={`/troop/${c.id}-face.webp`} alt="" draggable={false} className="size-12 shrink-0 rounded-full bg-[#120c0a] object-cover" style={{ boxShadow: on ? `0 0 0 3px ${c.color}` : '0 0 0 1px rgba(20,17,13,0.12)' }} />
							<span className="min-w-0">
								<span className="block text-base font-medium text-[#14110d]">{c.name}</span>
								<span className="block text-sm text-[#6b6459]">{c.line}</span>
							</span>
						</button>
					);
				})}
			</div>

			<motion.div initial={{ opacity: 0, y: 24 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: '-80px' }} transition={{ duration: 0.6 }} className="relative">
				<div className="absolute -inset-3 -z-10 rounded-[2rem] bg-gradient-to-br from-[#fbbf24]/60 via-[#fb923c]/30 to-[#db2777]/30 blur-2xl" aria-hidden />
				<div className="overflow-hidden rounded-[1.5rem] border border-[#14110d]/15 bg-[#0b0b0d] shadow-[0_40px_90px_-30px_rgba(20,17,13,0.6)]">
					<div className="flex items-center gap-1.5 border-b border-white/10 px-4 py-2.5">
						{['#ff5f57', '#febc2e', '#28c840'].map((c) => <span key={c} className="size-2.5 rounded-full" style={{ background: c }} />)}
						<span className="font-label ml-3 rounded-full bg-white/[0.07] px-3 py-0.5 text-[10px] text-white/55">alwaysbro.com</span>
					</div>
					<div className="relative aspect-video bg-black">
						<video ref={video} className="size-full object-cover" src={SRC} poster={POSTER} muted={muted} loop autoPlay playsInline preload="metadata" aria-label="A short tour of Jack, John, Maria and Anni at work" />
						<div className="absolute inset-x-0 bottom-0 flex items-center gap-3 bg-gradient-to-t from-black/75 to-transparent px-4 pb-3 pt-10">
							<button type="button" onClick={toggle} aria-label={playing ? 'Pause the tour' : 'Play the tour'} className="flex size-9 items-center justify-center rounded-full bg-white text-black transition-transform hover:scale-105">
								{playing ? <Pause className="size-4" fill="#000" /> : <Play className="size-4" fill="#000" />}
							</button>
							<div className="h-1 flex-1 overflow-hidden rounded-full bg-white/25">
								<div className="h-full rounded-full" style={{ width: `${progress * 100}%`, background: CHAPTERS[current].color }} />
							</div>
							<button type="button" onClick={() => setMuted((m) => !m)} aria-label={muted ? 'Turn sound on' : 'Turn sound off'} className="text-white/80 transition-colors hover:text-white">
								{muted ? <VolumeX className="size-5" /> : <Volume2 className="size-5" />}
							</button>
						</div>
					</div>
				</div>
			</motion.div>
		</div>
	);
}
