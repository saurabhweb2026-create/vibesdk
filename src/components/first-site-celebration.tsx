import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { useAuth } from '@/contexts/auth-context';
import { apiClient } from '@/lib/api-client';

const FLAG = 'alwaysbro:first-site-celebrated';
const FRESH_MS = 24 * 60 * 60 * 1000;
const COLORS = ['#3b82f6', '#ec4899', '#14b8a6', '#22c55e', '#f59e0b', '#8bf0c4'];
const PIECES = Array.from({ length: 36 }, (_, i) => ({ id: i, x: ((i * 37) % 100) - 50, delay: (i % 9) * 0.06, color: COLORS[i % COLORS.length] }));

const shortTitle = (text: string) => (text.length > 32 ? `${text.slice(0, 30).trim()}...` : text);

function seen(): boolean {
	try {
		return localStorage.getItem(FLAG) === '1';
	} catch {
		return true;
	}
}

/** Confetti and a short message the first time a user's very first website appears. */
export function FirstSiteCelebration() {
	const { user } = useAuth();
	const reduce = useReducedMotion();
	const [title, setTitle] = useState<string | null>(null);

	useEffect(() => {
		if (!user || seen()) return;
		let alive = true;
		apiClient
			.getUserApps()
			.then((res) => {
				const apps = res.data?.apps ?? [];
				const newest = apps.reduce<number>((latest, app) => Math.max(latest, app.createdAt ? new Date(app.createdAt).getTime() : 0), 0);
				if (!alive || apps.length === 0 || Date.now() - newest > FRESH_MS) return;
				try {
					localStorage.setItem(FLAG, '1');
				} catch {
					return;
				}
				setTitle(apps.find((app) => app.createdAt && new Date(app.createdAt).getTime() === newest)?.title ?? 'Your website');
			})
			.catch(() => undefined);
		return () => {
			alive = false;
		};
	}, [user]);

	useEffect(() => {
		if (!title) return;
		const t = window.setTimeout(() => setTitle(null), 7000);
		return () => window.clearTimeout(t);
	}, [title]);

	return (
		<AnimatePresence>
			{title && (
				<motion.div className="pointer-events-none fixed inset-0 z-[80] flex items-start justify-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
					{!reduce &&
						PIECES.map((p) => (
							<motion.span
								key={p.id}
								aria-hidden
								className="absolute top-0 h-3 w-2 rounded-sm"
								style={{ background: p.color, left: `${50 + p.x}%` }}
								initial={{ y: -20, rotate: 0, opacity: 1 }}
								animate={{ y: '100vh', rotate: 540, opacity: 0.9 }}
								transition={{ duration: 3.2, delay: p.delay, ease: 'easeIn' }}
							/>
						))}
					<motion.div initial={{ y: -30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="pointer-events-auto mt-24 max-w-sm rounded-2xl border border-[#8bf0c4]/40 bg-[#0b0e12]/95 px-6 py-5 text-center text-white shadow-2xl backdrop-blur">
						<div className="font-label text-[11px] text-[#8bf0c4]">FIRST WEBSITE</div>
						<p className="mt-2 text-base font-medium">Jack just started "{shortTitle(title)}". Your first one is the hardest, and it is done.</p>
						<button type="button" onClick={() => setTitle(null)} className="mt-3 text-xs text-white/60 underline">Close</button>
					</motion.div>
				</motion.div>
			)}
		</AnimatePresence>
	);
}
