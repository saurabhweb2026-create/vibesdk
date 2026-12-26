import { useSyncExternalStore } from 'react';

export interface LandingLook {
	id: string;
	name: string;
	mode: 'light' | 'dark';
	/** Three colours for the picker swatch. */
	swatch: [string, string, string];
	/** Two bright colours for the look's glossy marble in the picker. */
	ball: [string, string];
	/** Four colours for the silk waves. */
	silk: [string, string, string, string];
	/** One line on the mood of the look, shown under the picker. */
	mood: string;
	/** What the team wears on stage in this look ('' is their everyday clothes). */
	outfit: '' | 'ethnic' | 'beach' | 'casual' | 'formal' | 'party' | 'cowboy';
}

/** Looks a visitor can try on the landing page. Colours for each live in index.css under .lp[data-look]. */
export const LANDING_LOOKS: LandingLook[] = [
	{ id: 'daylight', name: 'Daylight', mode: 'light', swatch: ['#f6f7fb', '#0f8f6c', '#3b5bdb'], ball: ['#6ee7b7', '#3b82f6'], silk: ['#f5b041', '#ec648c', '#8bf0c4', '#818cf8'], mood: 'Everyday clothes on a sunny morning', outfit: '' },
	{ id: 'marigold', name: 'Marigold', mode: 'light', swatch: ['#fff4e2', '#ea580c', '#db2777'], ball: ['#fde047', '#f97316'], silk: ['#f59e0b', '#f97316', '#ec4899', '#facc15'], mood: 'Festive ethnic wear, petals falling', outfit: 'ethnic' },
	{ id: 'midnight', name: 'Midnight', mode: 'dark', swatch: ['#05060a', '#8bf0c4', '#7aa2ff'], ball: ['#a5b4fc', '#334155'], silk: ['#f5b041', '#ec648c', '#8bf0c4', '#818cf8'], mood: 'Suited up under twinkling stars', outfit: 'formal' },
	{ id: 'sunset', name: 'Sunset Chai', mode: 'dark', swatch: ['#160905', '#fbbf24', '#f472b6'], ball: ['#fbbf24', '#ec4899'], silk: ['#f97316', '#ec4899', '#f59e0b', '#fb7185'], mood: 'Beach day, lanterns rising', outfit: 'beach' },
	{ id: 'ocean', name: 'Ocean', mode: 'dark', swatch: ['#04121d', '#38bdf8', '#2dd4bf'], ball: ['#67e8f9', '#2563eb'], silk: ['#0ea5e9', '#14b8a6', '#6366f1', '#22d3ee'], mood: 'Casuals by the sea, bubbles rising', outfit: 'casual' },
	{ id: 'galaxy', name: 'Galaxy', mode: 'dark', swatch: ['#09051c', '#c084fc', '#60a5fa'], ball: ['#e879f9', '#6d28d9'], silk: ['#8b5cf6', '#3b82f6', '#ec4899', '#a78bfa'], mood: 'Space cowboys, shooting stars', outfit: 'cowboy' },
	{ id: 'neon', name: 'Neon Night', mode: 'dark', swatch: ['#02060f', '#22d3ee', '#e879f9'], ball: ['#22d3ee', '#d946ef'], silk: ['#06b6d4', '#d946ef', '#3b82f6', '#22d3ee'], mood: 'Party wear, city lights', outfit: 'party' },
];

const KEY = 'alwaysbro-landing-look';
const listeners = new Set<() => void>();

function read(): string {
	try {
		const id = localStorage.getItem(KEY);
		return LANDING_LOOKS.some((l) => l.id === id) ? (id as string) : 'daylight';
	} catch {
		return 'daylight';
	}
}

export function setLandingLook(id: string): void {
	try {
		localStorage.setItem(KEY, id);
	} catch {
		// storage unavailable: the look still applies for this visit
	}
	listeners.forEach((l) => l());
}

/** True once the visitor has picked a look themselves, so the picker stops inviting them. */
export function hasPickedLook(): boolean {
	try {
		return localStorage.getItem(KEY) !== null;
	} catch {
		return true;
	}
}

export function useLandingLook(): LandingLook {
	const id = useSyncExternalStore(
		(cb) => {
			listeners.add(cb);
			return () => listeners.delete(cb);
		},
		read,
		() => 'daylight',
	);
	return LANDING_LOOKS.find((l) => l.id === id) ?? LANDING_LOOKS[0];
}
