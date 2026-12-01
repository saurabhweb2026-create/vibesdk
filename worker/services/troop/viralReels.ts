// Reel craft rules adapted from vyralcontent/content-skills (MIT). See THIRD_PARTY_NOTICES.md.

export const REEL_MOODS = ['chill', 'upbeat', 'beat', 'desi', 'warm'] as const;
export const REEL_LAYOUTS = ['bold', 'subtitle', 'lowerthird', 'headline'] as const;
export const REEL_CAMERAS = ['push', 'pull', 'left', 'right'] as const;

export type ReelMood = (typeof REEL_MOODS)[number];
export type ReelLayout = (typeof REEL_LAYOUTS)[number];
export type ReelCamera = (typeof REEL_CAMERAS)[number];

export interface ReelStyle {
	mood: ReelMood;
	layout: ReelLayout;
	/** The hook pattern used, kept so the next reel in the month can use a different one. */
	hook: string;
}

/** Rules for planning short vertical videos that read like a person made them. These improve the odds; nothing guarantees reach. */
export const VIRAL_REEL_RULES = `Reel craft (apply to every reel):
- The first one to two seconds decide everything. Shot 1 shows the result, the surprise or the problem, with a line that makes sense on its own. Never open on a logo, the brand name, a greeting or a slow set-up.
- Give each reel a different hook pattern. Choose from: a bold claim the video then proves; "I tried X for N days to see Y"; "[Person] got [result] using [odd method]"; a close-up with a surprising detail ("that is actually a..."); "I found [hidden thing] in [familiar place]"; a contrarian line ("everyone thinks X, but..."); "how to [result] without [pain]". Only claim what the business brief supports.
- Three layers must agree in the first shot: what we see, what the on-screen line says, and what the caption promises. Do not promise something the reel never shows.
- Structure: hook, escalation, payoff, one ask. Between beats think "but" and "therefore", never "and then". Open one question early and answer it before the end. Add a small re-hook in the middle shot such as "but here is the part people miss".
- Change the picture, framing or text every 2 to 4 seconds. Alternate close-ups, wide scenes and a human moment. Cut every dead frame: no intro, no outro logo, no silent hold.
- Pacing is a ride: fast in, a medium middle with one peak (the reveal, the result, the laugh), a very quick end.
- The final shot is the payoff scene itself, a real photographable picture, with the ask laid over it. Never end on an empty colour or a plain card.
- On-screen text is a person talking, not an advert: short, lower-case friendly phrasing, at most 7 words per shot, restating the beat without copying a script. No "Unlock", "Elevate" or "Say goodbye to".
- The ask is one low-friction action tied to the payoff: save this, send it to a friend who needs it, comment a word, or visit. Do not beg for likes.
- End with a line that makes the first line hit differently, so the reel loops.
- Vary the look across the month: give each reel its own mood (music), layout and camera moves so no two feel like the same template.
- Audio moods: chill (slow, warm, lo-fi) for craft and care; upbeat (bright, quick) for offers and launches; beat (punchy, bass-led) for energy and reveals; desi (festive, dhol-style rhythm) for festivals and celebrations; warm (soft, acoustic) for stories and thanks.
- Layouts: bold (big centred caps), subtitle (small caption near the bottom like spoken subtitles), lowerthird (left-aligned line low on the screen), headline (a headline at the top, picture below).`;

const pick = <T extends string>(list: readonly T[], value: unknown, fallback: T): T => list.find((x) => x === value) ?? fallback;

export function parseReelStyle(raw: unknown, seed: number): ReelStyle {
	const o = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
	return {
		mood: pick(REEL_MOODS, o.mood, REEL_MOODS[seed % REEL_MOODS.length]),
		layout: pick(REEL_LAYOUTS, o.layout, REEL_LAYOUTS[(seed >> 1) % REEL_LAYOUTS.length]),
		hook: typeof o.hook === 'string' ? o.hook.trim().slice(0, 60) : '',
	};
}

export const parseCamera = (value: unknown, index: number): ReelCamera => pick(REEL_CAMERAS, value, REEL_CAMERAS[index % REEL_CAMERAS.length]);
