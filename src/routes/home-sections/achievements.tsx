import { useEffect, useState } from 'react';
import { apiClient, type TroopAchievement } from '@/lib/api-client';
import { cn } from '@/lib/utils';

/** Milestones the user has earned, with the next ones shown faded. */
export function Achievements() {
	const [items, setItems] = useState<TroopAchievement[]>([]);

	useEffect(() => {
		let alive = true;
		apiClient
			.getTroopAchievements()
			.then((res) => {
				if (alive && res.data) setItems(res.data);
			})
			.catch(() => undefined);
		return () => {
			alive = false;
		};
	}, []);

	if (items.length === 0) return null;
	const earned = items.filter((i) => i.earned).length;

	return (
		<section className="mb-10">
			<h2 className="mb-3 text-lg font-semibold text-kumo-strong">
				Achievements <span className="text-sm font-normal text-kumo-subtle">{earned} of {items.length}</span>
			</h2>
			<div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
				{items.map((a) => (
					<div key={a.id} className={cn('rounded-xl px-4 py-3 ring ring-kumo-line/70 bg-kumo-base', !a.earned && 'opacity-45')}>
						<p className="text-sm font-semibold text-kumo-strong">{a.earned ? '✓ ' : ''}{a.title}</p>
						<p className="mt-0.5 text-xs text-kumo-subtle">{a.text}</p>
					</div>
				))}
			</div>
		</section>
	);
}
