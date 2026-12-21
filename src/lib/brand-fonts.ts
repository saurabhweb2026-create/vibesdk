/** Brand fonts from Google Fonts, loaded on demand so logos and designs use the kit's real letters. */

const loaded = new Map<string, Promise<boolean>>();

/** Loads a Google Fonts family in the weights designs use. Resolves false when it cannot be loaded; designs then fall back to system fonts. */
export function loadBrandFont(family: string): Promise<boolean> {
	const key = family.trim();
	if (!key) return Promise.resolve(false);
	const existing = loaded.get(key);
	if (existing) return existing;
	const task = (async () => {
		try {
			const css = await (await fetch(`https://fonts.googleapis.com/css2?family=${encodeURIComponent(key).replace(/%20/g, '+')}:wght@400;500;600;700;800&display=swap`)).text();
			// Latin is the last block for each weight; Devanagari and others come first and are kept too.
			const faces = [...css.matchAll(/@font-face\s*{([^}]+)}/g)].map((m) => m[1]);
			const added = await Promise.all(
				faces.map(async (body) => {
					const src = /src:\s*url\(([^)]+)\)/.exec(body)?.[1];
					const weight = /font-weight:\s*(\d+)/.exec(body)?.[1] ?? '400';
					const range = /unicode-range:\s*([^;]+);/.exec(body)?.[1];
					if (!src) return false;
					const face = new FontFace(key, `url(${src})`, { weight, ...(range ? { unicodeRange: range } : {}) });
					document.fonts.add(await face.load());
					return true;
				}),
			);
			return added.some(Boolean);
		} catch {
			return false;
		}
	})();
	loaded.set(key, task);
	return task;
}

/** A CSS font stack for canvas text: the brand font first, then safe fallbacks. */
export const fontStack = (family: string | undefined, serif = false): string =>
	`${family ? `"${family}", ` : ''}${serif ? 'Georgia, "Times New Roman", serif' : '"Fira Sans", system-ui, sans-serif'}`;
