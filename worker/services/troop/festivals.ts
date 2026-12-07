// Dates John can build posts around. Fixed-date days repeat every year; moving festivals list each year's date.

export interface Festival {
	name: string;
	date: string;
}

const YEARLY: Array<{ name: string; month: number; day: number }> = [
	{ name: 'New Year', month: 1, day: 1 },
	{ name: 'Lohri', month: 1, day: 13 },
	{ name: 'Makar Sankranti and Pongal', month: 1, day: 14 },
	{ name: 'Republic Day', month: 1, day: 26 },
	{ name: "Valentine's Day", month: 2, day: 14 },
	{ name: "Women's Day", month: 3, day: 8 },
	{ name: 'Baisakhi', month: 4, day: 14 },
	{ name: 'Independence Day', month: 8, day: 15 },
	{ name: "Children's Day", month: 11, day: 14 },
	{ name: 'Christmas', month: 12, day: 25 },
];

// Moving festivals, by calendar date for each year.
const MOVING: Festival[] = [
	{ name: 'Holi', date: '2027-03-22' },
	{ name: 'Ram Navami', date: '2027-04-15' },
	{ name: "Mother's Day", date: '2027-05-09' },
	{ name: 'Raksha Bandhan', date: '2027-08-20' },
	{ name: 'Diwali', date: '2027-10-29' },
];

const pad = (n: number): string => String(n).padStart(2, '0');

/** The next festival within `withinDays` of the given Indian-time calendar day (YYYY-MM-DD), or null. */
export function nextFestival(todayKey: string, withinDays: number): (Festival & { inDays: number }) | null {
	const year = Number(todayKey.slice(0, 4));
	const dayMs = 86_400_000;
	const base = Date.parse(`${todayKey}T00:00:00Z`);
	const candidates: Festival[] = [...MOVING];
	for (const y of [year, year + 1]) {
		for (const f of YEARLY) candidates.push({ name: f.name, date: `${y}-${pad(f.month)}-${pad(f.day)}` });
	}
	let best: (Festival & { inDays: number }) | null = null;
	for (const f of candidates) {
		const inDays = Math.round((Date.parse(`${f.date}T00:00:00Z`) - base) / dayMs);
		if (inDays < 0 || inDays > withinDays) continue;
		if (!best || inDays < best.inDays) best = { ...f, inDays };
	}
	return best;
}
