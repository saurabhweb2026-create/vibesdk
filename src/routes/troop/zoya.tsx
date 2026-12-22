import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { NewspaperClippingIcon, PaletteIcon, ShapesIcon } from '@phosphor-icons/react';
import { apiClient, type AccountsData, type BrandKit, type DesignCopy, type DesignKind, type LogoStyle } from '@/lib/api-client';
import { DESIGN_SIZES, drawDesign, themeFrom } from '@/lib/print-design';
import { loadBrandFont } from '@/lib/brand-fonts';
import { composeLockup, cutOut, loadImage, logoColours, recolour, type LockupBackground, type LockupLayout } from '@/lib/logo-lockup';
import { UploadSourceRow } from '@/components/upload-sources';
import { BTN_PRIMARY, FIELD_LABEL, INPUT, PANEL, TroopHeader, useStartTool, useTroopSites } from './troop-shared';
import { BusinessSelect, Dark, InkButton, LIGHT_CARD, StepCard, TEAM_INK, ToolPicker, TroopPage, type ToolChoice } from './troop-layout';
import { ContactStep } from './contact-step';

const ORANGE = '#fb923c';
const INK = TEAM_INK.zoya;

type Tool = 'design' | 'logo' | 'kit';
const TOOLS: Array<ToolChoice<Tool>> = [
	{ id: 'design', label: 'Make a design', line: 'Flyer, menu, card, post, story, banner', Icon: NewspaperClippingIcon },
	{ id: 'logo', label: 'Logo studio', line: 'Ideas, your name set right, all versions', Icon: ShapesIcon },
	{ id: 'kit', label: 'Brand kit', line: 'Your colours, fonts and tagline', Icon: PaletteIcon },
];
const TOOL_IDS = TOOLS.map((t) => t.id);
/** Picks the design type from what the owner said, like "a menu card" or "a Diwali story". */
const DESIGN_KIND_WORDS: Array<[DesignKind, RegExp]> = [
	['menu', /\b(menu|price list|rate card)\b/i],
	['card', /\b(visiting card|business card)\b/i],
	['story', /\b(story|status|reel cover)\b/i],
	['banner', /\b(banner|flex|hoarding)\b/i],
	['poster', /\bposter\b/i],
	['post', /\b(post|instagram|facebook)\b/i],
	['flyer', /\b(flyer|pamphlet|leaflet)\b/i],
];

const KINDS: DesignKind[] = ['post', 'story', 'flyer', 'poster', 'menu', 'card', 'banner'];
const STYLES: Array<{ id: LogoStyle; label: string }> = [
	{ id: 'modern', label: 'Modern' },
	{ id: 'minimal', label: 'Minimal' },
	{ id: 'luxury', label: 'Luxury' },
	{ id: 'bold', label: 'Bold' },
	{ id: 'classic', label: 'Classic' },
	{ id: 'vintage', label: 'Vintage' },
	{ id: 'playful', label: 'Playful' },
	{ id: 'handmade', label: 'Handmade' },
];
/** The same Google Fonts Zoya picks kits from, so a lockup and the kit always match. */
const FONTS = ['Poppins', 'Montserrat', 'Playfair Display', 'Lora', 'Inter', 'Nunito', 'Merriweather', 'Raleway', 'Baloo 2', 'Mukta', 'Josefin Sans', 'DM Serif Display'];
const LAYOUTS: Array<{ id: LockupLayout; label: string }> = [
	{ id: 'side', label: 'Mark beside name' },
	{ id: 'stack', label: 'Mark above name' },
	{ id: 'badge', label: 'Round badge' },
	{ id: 'mark', label: 'Mark only' },
];
const BACKGROUNDS: Array<{ id: LockupBackground; label: string }> = [
	{ id: 'clear', label: 'See-through' },
	{ id: 'light', label: 'On white' },
	{ id: 'dark', label: 'On dark' },
];
const QR_CHOICES: Array<readonly ['none' | 'website' | 'upi', string]> = [
	['none', 'None'],
	['website', 'Website'],
	['upi', 'UPI payment'],
];
const CHECKER = 'repeating-conic-gradient(#e7e5e4 0% 25%, #ffffff 0% 50%) 50% / 20px 20px';

/** The logo and brand kit are kept on this device, per business, until they have a home on the server. */
const store = {
	logo: (siteId: string) => `alwaysbro-logo:${siteId}`,
	kit: (siteId: string) => `alwaysbro-kit:${siteId}`,
	read(key: string): string | null {
		try {
			return localStorage.getItem(key);
		} catch {
			return null;
		}
	},
	write(key: string, value: string) {
		try {
			localStorage.setItem(key, value);
		} catch {
			toast.error('This browser could not keep it. It will still be used now.');
		}
	},
};


/** A logo shrunk to 512 pixels so it is small enough to keep. */
async function logoFromFile(file: File): Promise<string> {
	const url = URL.createObjectURL(file);
	try {
		const img = await loadImage(url);
		const scale = Math.min(1, 512 / Math.max(img.width, img.height));
		const c = document.createElement('canvas');
		c.width = Math.round(img.width * scale);
		c.height = Math.round(img.height * scale);
		c.getContext('2d')?.drawImage(img, 0, 0, c.width, c.height);
		return c.toDataURL('image/png');
	} finally {
		URL.revokeObjectURL(url);
	}
}

function download(dataUrl: string, name: string) {
	const a = document.createElement('a');
	a.href = dataUrl;
	a.download = name;
	a.click();
}

/** Opens the design alone on a page sized for it, so the browser's print dialog prints or saves a PDF. */
function printDesign(dataUrl: string, kind: DesignKind) {
	const { width, height } = DESIGN_SIZES[kind];
	const win = window.open('', '_blank');
	if (!win) return toast.error('Allow pop-ups to print.');
	const doc = win.document;
	doc.title = DESIGN_SIZES[kind].label;
	const style = doc.createElement('style');
	style.textContent = `@page { size: ${width}px ${height}px; margin: 0 } html, body { margin: 0 } img { width: 100%; display: block }`;
	doc.head.appendChild(style);
	const img = doc.createElement('img');
	img.src = dataUrl;
	img.onload = () => win.print();
	doc.body.appendChild(img);
}

function LogoStep({ siteId, logo, onLogo }: { siteId: string; logo: string | null; onLogo: (data: string | null) => void }) {
	return (
		<StepCard n={3} done={!!logo} title="Your logo" line={logo ? 'Zoya puts it on every design.' : 'Add your logo, or let Zoya draw some ideas below.'} ink={INK}>
			<div className="flex flex-wrap items-center gap-3">
				{logo && <img src={logo} alt="Your logo" className="size-14 rounded-xl border border-white/10 bg-white object-contain p-1" />}
				<UploadSourceRow
					className="justify-start!"
					rules={{ accept: ['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'], maxBytes: 5 * 1024 * 1024, multiple: false }}
					onFiles={(files) =>
						void logoFromFile(files[0])
							.then((data) => {
								store.write(store.logo(siteId), data);
								onLogo(data);
							})
							.catch(() => toast.error('That logo could not be opened'))
					}
				/>
				{logo && (
					<button
						type="button"
						onClick={() => {
							store.write(store.logo(siteId), '');
							onLogo(null);
						}}
						className="text-[13px] text-white/55 underline"
					>
						Remove
					</button>
				)}
			</div>
		</StepCard>
	);
}

/** Makes a picture small enough to keep on this device (1000 px on the long side). */
function keepable(canvas: HTMLCanvasElement): string {
	const scale = Math.min(1, 1000 / Math.max(canvas.width, canvas.height));
	const c = document.createElement('canvas');
	c.width = Math.round(canvas.width * scale);
	c.height = Math.round(canvas.height * scale);
	c.getContext('2d')?.drawImage(canvas, 0, 0, c.width, c.height);
	return c.toDataURL('image/png');
}

function LogoStudio({ appId, name, kit, onPick, spoken = '' }: { appId: string; name: string; kit: BrandKit | null; onPick: (data: string) => void; spoken?: string }) {
	const [mode, setMode] = useState<'symbol' | 'full'>('symbol');
	const [style, setStyle] = useState<LogoStyle>('modern');
	const [wish, setWish] = useState(spoken);
	const [ideas, setIdeas] = useState<string[]>([]);
	const [picked, setPicked] = useState<number | null>(null);
	const [busy, setBusy] = useState('');
	const [change, setChange] = useState('');
	const [mark, setMark] = useState<HTMLCanvasElement | null>(null);
	const [found, setFound] = useState<string[]>([]);
	const [layout, setLayout] = useState<LockupLayout>('side');
	const [font, setFont] = useState(kit?.headingFont ?? 'Poppins');
	const [title, setTitle] = useState(name);
	const [tagline, setTagline] = useState(kit?.tagline ?? '');
	const [colour, setColour] = useState('#111418');
	const [accent, setAccent] = useState('#6b7280');
	const [bg, setBg] = useState<LockupBackground>('clear');
	const [fontReady, setFontReady] = useState(0);
	const preview = useRef<HTMLCanvasElement>(null);

	useEffect(() => setTitle(name), [name]);

	// Every font in the list is loaded once, so the choices show in their own letters.
	useEffect(() => {
		FONTS.forEach((f) => void loadBrandFont(f).then((ok) => ok && setFontReady((n) => n + 1)));
	}, []);

	const draw = async () => {
		setBusy('draw');
		try {
			const res = await apiClient.makeLogoIdeas(appId, style, wish, mode, kit?.palette.map((p) => p.hex).slice(0, 3) ?? []);
			if (res.data) {
				setIdeas(res.data.images);
				setPicked(null);
				setMark(null);
			}
		} catch {
			// the API client already shows the reason
		}
		setBusy('');
	};

	const pick = async (i: number, src = ideas[i]) => {
		setPicked(i);
		try {
			const img = await loadImage(src);
			const cut = cutOut(img);
			const colours = logoColours(cut);
			setMark(cut);
			setFound(colours);
			if (colours[0]) setColour(colours[0]);
			if (colours[1]) setAccent(colours[1]);
			setLayout(mode === 'symbol' ? 'side' : 'mark');
		} catch {
			toast.error('That logo could not be opened');
		}
	};

	const refine = async () => {
		if (picked === null || change.trim().length < 3) return;
		setBusy('refine');
		try {
			const res = await apiClient.refineLogo(appId, ideas[picked], change.trim());
			if (res.data) {
				const next = ideas.map((x, i) => (i === picked ? (res.data as { image: string }).image : x));
				setIdeas(next);
				setChange('');
				await pick(picked, res.data.image);
				toast.success('Changed. Check it and save when you like it.');
			}
		} catch {
			// the API client already shows the reason
		}
		setBusy('');
	};

	const lockup = useCallback(
		(background: LockupBackground, onlyMark = false, oneColour = '') => {
			if (!mark) return null;
			const symbol = oneColour ? recolour(mark, oneColour) : mark;
			return composeLockup({ symbol, name: title, tagline, font, color: oneColour || colour, accent: oneColour || accent, layout: onlyMark ? 'mark' : layout, background });
		},
		[mark, title, tagline, font, colour, accent, layout],
	);

	useEffect(() => {
		const out = preview.current;
		const art = lockup(bg);
		if (!out || !art) return;
		out.width = art.width;
		out.height = art.height;
		out.getContext('2d')?.drawImage(art, 0, 0);
	}, [lockup, bg, fontReady]);

	const save = () => {
		const art = lockup('clear');
		if (!art) return;
		onPick(keepable(art));
	};

	const downloads: Array<{ label: string; make: () => HTMLCanvasElement | null; file: string }> = [
		{ label: 'Logo, see-through PNG', make: () => lockup('clear'), file: 'logo.png' },
		{ label: 'On white', make: () => lockup('light'), file: 'logo-white.png' },
		{ label: 'On dark', make: () => lockup('dark'), file: 'logo-dark.png' },
		{ label: 'Mark only', make: () => lockup('clear', true), file: 'logo-mark.png' },
		{ label: 'One colour (stamps)', make: () => lockup('clear', false, '#111418'), file: 'logo-black.png' },
		{ label: 'App icon', make: () => lockup('light', true), file: 'logo-icon.png' },
	];

	return (
		<div className={PANEL}>
			<div className="text-lg font-medium tracking-[-0.02em] text-white">Logo studio</div>
			<p className="mt-1 text-[14px] text-white/60">Zoya draws four marks, takes the background out, and sets your name in a real font beside it, so it is always spelled right. Then you get every version you need.</p>

			<div className="mt-4 flex flex-wrap gap-2">
				{(
					[
						['symbol', 'Mark + your name (recommended)'],
						['full', 'Full logo drawn by Zoya'],
					] as const
				).map(([id, label]) => (
					<button key={id} type="button" onClick={() => setMode(id)} className={`rounded-full border px-3.5 py-1.5 text-sm ${mode === id ? 'border-transparent text-black' : 'border-white/20 text-white/75'}`} style={mode === id ? { background: ORANGE } : undefined}>
						{label}
					</button>
				))}
			</div>
			<div className="mt-3 flex flex-wrap gap-1.5">
				{STYLES.map((st) => (
					<button key={st.id} type="button" onClick={() => setStyle(st.id)} className={`rounded-full border px-3 py-1 text-[13px] ${style === st.id ? 'border-white text-white' : 'border-white/15 text-white/65'}`}>
						{st.label}
					</button>
				))}
			</div>
			<div className="mt-3 flex flex-col gap-2 sm:flex-row">
				<input value={wish} onChange={(e) => setWish(e.target.value)} maxLength={200} placeholder="Anything to include? A cake, a leaf, a peacock feather…" className={`${INPUT} min-w-0 flex-1`} />
				<button type="button" disabled={busy !== ''} onClick={() => void draw()} className="shrink-0 rounded-full px-5 py-2 text-sm font-semibold text-black disabled:opacity-50" style={{ background: ORANGE }}>
					{busy === 'draw' ? 'Zoya is drawing…' : ideas.length ? 'Draw new ideas' : 'Draw logo ideas'}
				</button>
			</div>
			{busy === 'draw' && <p className="mt-2 text-[13px] text-white/55">This takes about half a minute.</p>}

			{ideas.length > 0 && (
				<div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
					{ideas.map((src, i) => (
						<button key={src.slice(-40)} type="button" onClick={() => void pick(i)} className={`overflow-hidden rounded-2xl border-2 bg-white transition-transform hover:-translate-y-0.5 ${picked === i ? '' : 'border-transparent'}`} style={picked === i ? { borderColor: ORANGE } : undefined}>
							<img src={src} alt={`Logo idea ${i + 1}`} className="aspect-square w-full object-contain" />
						</button>
					))}
				</div>
			)}

			{mark && (
				<div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
					<div>
						<div className="flex min-h-64 items-center justify-center rounded-2xl p-6" style={{ background: bg === 'dark' ? '#111418' : bg === 'light' ? '#ffffff' : CHECKER }}>
							<canvas ref={preview} className="max-h-72 w-auto max-w-full" />
						</div>
						<div className="mt-2 flex flex-wrap gap-1.5">
							{BACKGROUNDS.map((b) => (
								<button key={b.id} type="button" onClick={() => setBg(b.id)} className={`rounded-full border px-3 py-1 text-[12px] ${bg === b.id ? 'border-white text-white' : 'border-white/15 text-white/60'}`}>
									{b.label}
								</button>
							))}
						</div>
						<div className="mt-4 flex flex-col gap-2 sm:flex-row">
							<input value={change} onChange={(e) => setChange(e.target.value)} maxLength={200} placeholder="Change the mark: simpler, rounder, make it green…" className={`${INPUT} min-w-0 flex-1`} />
							<button type="button" disabled={busy !== '' || change.trim().length < 3} onClick={() => void refine()} className="shrink-0 rounded-full border border-white/25 px-4 py-2 text-sm text-white disabled:opacity-50">
								{busy === 'refine' ? 'Changing…' : 'Change it'}
							</button>
						</div>
					</div>
					<div className="space-y-3">
						{mode === 'symbol' && (
							<>
								<label className="block">
									<span className={FIELD_LABEL}>Name</span>
									<input className={INPUT} value={title} maxLength={40} onChange={(e) => setTitle(e.target.value)} />
								</label>
								<label className="block">
									<span className={FIELD_LABEL}>Tagline (optional)</span>
									<input className={INPUT} value={tagline} maxLength={50} onChange={(e) => setTagline(e.target.value)} />
								</label>
								<div>
									<span className={FIELD_LABEL}>Layout</span>
									<div className="flex flex-wrap gap-1.5">
										{LAYOUTS.map((l) => (
											<button key={l.id} type="button" onClick={() => setLayout(l.id)} className={`rounded-full border px-3 py-1 text-[12px] ${layout === l.id ? 'border-white text-white' : 'border-white/15 text-white/60'}`}>
												{l.label}
											</button>
										))}
									</div>
								</div>
								<div>
									<span className={FIELD_LABEL}>Font</span>
									<div className="grid grid-cols-2 gap-1.5">
										{FONTS.map((f) => (
											<button key={f} type="button" onClick={() => setFont(f)} className={`truncate rounded-xl border px-3 py-2 text-left text-[15px] ${font === f ? 'border-white bg-white/10 text-white' : 'border-white/10 text-white/75'}`} style={{ fontFamily: `"${f}", system-ui` }}>
												{title || f}
											</button>
										))}
									</div>
								</div>
								<div>
									<span className={FIELD_LABEL}>Name colour</span>
									<div className="flex flex-wrap items-center gap-2">
										{[...new Set([...found, ...(kit?.palette.map((p) => p.hex) ?? []), '#111418'])].slice(0, 8).map((hex) => (
											<button key={hex} type="button" aria-label={hex} onClick={() => setColour(hex)} className={`size-7 rounded-full border-2 ${colour === hex ? 'border-white' : 'border-transparent'}`} style={{ background: hex }} />
										))}
										<input type="color" value={colour} onChange={(e) => setColour(e.target.value)} className="h-7 w-9 cursor-pointer rounded border border-white/20 bg-transparent" aria-label="Pick any colour" />
									</div>
								</div>
							</>
						)}
						<button type="button" onClick={save} className={`${BTN_PRIMARY} w-full`}>
							Use this as my logo
						</button>
						<div>
							<span className={FIELD_LABEL}>Download</span>
							<div className="grid grid-cols-2 gap-1.5">
								{downloads.map((d) => (
									<button
										key={d.file}
										type="button"
										onClick={() => {
											const art = d.make();
											if (art) download(art.toDataURL('image/png'), d.file);
										}}
										className="rounded-xl border border-white/15 px-3 py-2 text-left text-[12px] text-white/80 hover:bg-white/5"
									>
										{d.label}
									</button>
								))}
							</div>
						</div>
					</div>
				</div>
			)}
			{mode === 'full' && ideas.length > 0 && <p className="mt-4 text-[12px] text-white/45">Fully drawn logos can have small spelling slips in the name. Check the letters, or switch to "Mark + your name".</p>}
		</div>
	);
}

/** Opens a one-page brand guide in a new tab, ready to print or save as PDF. */
function printBrandGuide(name: string, kit: BrandKit, logo: string | null) {
	const win = window.open('', '_blank');
	if (!win) return toast.error('Allow pop-ups to open the brand guide.');
	const esc = (t: string) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] as string);
	const fonts = [...new Set([kit.headingFont, kit.bodyFont])].map((f) => `family=${encodeURIComponent(f).replace(/%20/g, '+')}:wght@400;700`).join('&');
	const doc = win.document;
	doc.open();
	doc.write(`<!doctype html><html><head><meta charset="utf-8"><title>${esc(name)} brand guide</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?${fonts}&display=swap">
<style>@page{size:A4;margin:16mm}body{font-family:"${esc(kit.bodyFont)}",system-ui;color:#14181f;margin:0}h1,h2{font-family:"${esc(kit.headingFont)}",system-ui;margin:0}h1{font-size:34px}h2{font-size:15px;letter-spacing:.14em;text-transform:uppercase;color:#6b7280;margin:28px 0 10px}
.logo{height:110px;margin:18px 0}.sw{display:grid;grid-template-columns:repeat(5,1fr);gap:10px}.c{border-radius:12px;overflow:hidden;border:1px solid #e5e7eb}.c div{height:70px}.c p{margin:6px 8px;font-size:12px}.f{font-size:28px}.muted{color:#6b7280;font-size:13px}ul{margin:6px 0;padding-left:18px;font-size:13px}.two{display:grid;grid-template-columns:1fr 1fr;gap:20px}</style></head><body>
<h1>${esc(name)}</h1><p class="muted">Brand guide by Zoya, AlwaysBro</p>
${logo ? `<img class="logo" src="${logo}" alt="">` : ''}
<h2>Colours</h2><div class="sw">${kit.palette.map((p) => `<div class="c"><div style="background:${esc(p.hex)}"></div><p><b>${esc(p.name)}</b><br>${esc(p.hex)}<br><span class="muted">${esc(p.use)}</span></p></div>`).join('')}</div>
<h2>Fonts</h2><div class="two"><div><div class="f" style="font-family:'${esc(kit.headingFont)}'">${esc(kit.headingFont)}</div><p class="muted">Headings</p></div><div><div class="f" style="font-family:'${esc(kit.bodyFont)}'">${esc(kit.bodyFont)}</div><p class="muted">Text</p></div></div>
${kit.tagline ? `<h2>Tagline</h2><p class="f" style="font-family:'${esc(kit.headingFont)}'">${esc(kit.tagline)}</p>` : ''}
${kit.voice ? `<h2>How we sound</h2><p>${esc(kit.voice)}</p>` : ''}
${kit.dos?.length || kit.donts?.length ? `<div class="two"><div><h2>Do</h2><ul>${(kit.dos ?? []).map((d) => `<li>${esc(d)}</li>`).join('')}</ul></div><div><h2>Avoid</h2><ul>${(kit.donts ?? []).map((d) => `<li>${esc(d)}</li>`).join('')}</ul></div></div>` : ''}
<script>document.fonts.ready.then(function(){setTimeout(function(){window.print()},300)})</script></body></html>`);
	doc.close();
}

function KitPanel({ appId, name, kit, logo, onKit }: { appId: string; name: string; kit: BrandKit | null; logo: string | null; onKit: (kit: BrandKit) => void }) {
	const [busy, setBusy] = useState(false);
	const [, setFontsReady] = useState(0);

	useEffect(() => {
		if (!kit) return;
		void Promise.all([loadBrandFont(kit.headingFont), loadBrandFont(kit.bodyFont)]).then(() => setFontsReady((n) => n + 1));
	}, [kit]);

	const make = async () => {
		setBusy(true);
		try {
			let colours: string[] = [];
			if (logo) colours = await loadImage(logo).then((img) => logoColours(cutOut(img))).catch(() => []);
			const res = await apiClient.makeBrandKit(appId, colours);
			if (res.data) onKit(res.data);
		} catch {
			// the API client already shows the reason
		}
		setBusy(false);
	};
	return (
		<div className={PANEL}>
			<div className="flex flex-wrap items-center justify-between gap-3">
				<div>
					<div className="text-lg font-medium tracking-[-0.02em] text-white">Your brand kit</div>
					<p className="mt-1 text-[14px] text-white/60">Colours, fonts and a tagline to use everywhere. Zoya's designs follow it.</p>
				</div>
				<div className="flex flex-wrap gap-2">
					{kit && (
						<button type="button" onClick={() => printBrandGuide(name, kit, logo)} className="rounded-full border border-white/20 px-5 py-2.5 text-sm text-white">
							Brand guide PDF
						</button>
					)}
					<button type="button" disabled={busy} onClick={() => void make()} className={BTN_PRIMARY}>
						{busy ? 'Making…' : kit ? 'Make a new kit' : 'Make my brand kit'}
					</button>
				</div>
			</div>
			{kit && (
				<div className="mt-5 space-y-5">
					<div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
						{kit.palette.map((p) => (
							<button key={p.hex} type="button" onClick={() => void navigator.clipboard.writeText(p.hex).then(() => toast.success(`${p.hex} copied`))} className="overflow-hidden rounded-2xl border border-white/10 text-left">
								<div className="h-16" style={{ background: p.hex }} />
								<div className="p-2.5">
									<div className="text-sm text-white">{p.name}</div>
									<div className="font-mono text-[12px] text-white/60">{p.hex}</div>
									<div className="mt-0.5 text-[12px] text-white/45">{p.use}</div>
								</div>
							</button>
						))}
					</div>
					<div className="grid gap-3 sm:grid-cols-3">
						<div className="rounded-2xl border border-white/10 p-3">
							<div className={FIELD_LABEL}>Headings font</div>
							<div className="text-2xl text-white" style={{ fontFamily: `"${kit.headingFont}", system-ui` }}>
								{kit.headingFont}
							</div>
							<div className="mt-1 text-[13px] text-white/55" style={{ fontFamily: `"${kit.headingFont}", system-ui` }}>
								{name}
							</div>
						</div>
						<div className="rounded-2xl border border-white/10 p-3">
							<div className={FIELD_LABEL}>Text font</div>
							<div className="text-lg text-white" style={{ fontFamily: `"${kit.bodyFont}", system-ui` }}>
								{kit.bodyFont}
							</div>
							<div className="mt-1 text-[13px] text-white/55" style={{ fontFamily: `"${kit.bodyFont}", system-ui` }}>
								Fresh every morning, made with care.
							</div>
						</div>
						<div className="rounded-2xl border border-white/10 p-3">
							<div className={FIELD_LABEL}>Tagline</div>
							<div className="text-lg text-white">{kit.tagline || '—'}</div>
						</div>
					</div>
					{kit.taglines && kit.taglines.length > 0 && (
						<div>
							<div className={FIELD_LABEL}>Other taglines (tap to use)</div>
							<div className="flex flex-wrap gap-2">
								{kit.taglines.map((t) => (
									<button key={t} type="button" onClick={() => onKit({ ...kit, tagline: t, taglines: [kit.tagline, ...(kit.taglines ?? []).filter((x) => x !== t)].filter(Boolean) })} className="rounded-full border border-white/15 px-3 py-1 text-[13px] text-white/80 hover:bg-white/10">
										{t}
									</button>
								))}
							</div>
						</div>
					)}
					{kit.voice && <p className="text-[14px] text-white/70">How to sound: {kit.voice}</p>}
					{(kit.dos?.length || kit.donts?.length) ? (
						<div className="grid gap-3 sm:grid-cols-2">
							<div className="rounded-2xl border border-white/10 p-3">
								<div className={FIELD_LABEL}>Do</div>
								<ul className="list-disc space-y-1 pl-5 text-[13px] text-white/75">
									{(kit.dos ?? []).map((d) => (
										<li key={d}>{d}</li>
									))}
								</ul>
							</div>
							<div className="rounded-2xl border border-white/10 p-3">
								<div className={FIELD_LABEL}>Avoid</div>
								<ul className="list-disc space-y-1 pl-5 text-[13px] text-white/75">
									{(kit.donts ?? []).map((d) => (
										<li key={d}>{d}</li>
									))}
								</ul>
							</div>
						</div>
					) : null}
					<p className="text-[12px] text-white/45">Tap a colour to copy its code. Give these to your printer or designer so everything matches.</p>
				</div>
			)}
		</div>
	);
}

function DesignMaker({ appId, contact, kit, logo, spoken = '' }: { appId: string; contact: { name: string; phone: string; address: string; website: string; upiId: string }; kit: BrandKit | null; logo: string | null; spoken?: string }) {
	const canvas = useRef<HTMLCanvasElement>(null);
	const [kind, setKind] = useState<DesignKind>(() => DESIGN_KIND_WORDS.find(([, words]) => words.test(spoken))?.[0] ?? 'flyer');
	const [wish, setWish] = useState(spoken);
	const [copy, setCopy] = useState<DesignCopy | null>(null);
	const [primary, setPrimary] = useState(0);
	const [serif, setSerif] = useState(false);
	const [logoImg, setLogoImg] = useState<HTMLImageElement | null>(null);
	const [busy, setBusy] = useState(false);
	const [photo, setPhoto] = useState<HTMLImageElement | null>(null);
	const [photoWish, setPhotoWish] = useState('');
	const [photoBusy, setPhotoBusy] = useState(false);
	const [qrOn, setQrOn] = useState<'none' | 'website' | 'upi'>('none');
	const palette = kit?.palette.map((p) => p.hex) ?? [];
	const qr = qrOn === 'website' && contact.website ? { text: contact.website, label: 'Scan to visit' } : qrOn === 'upi' && contact.upiId ? { text: `upi://pay?pa=${encodeURIComponent(contact.upiId)}&pn=${encodeURIComponent(contact.name.slice(0, 50))}&cu=INR`, label: 'Scan to pay' } : null;

	const makePhoto = async () => {
		setPhotoBusy(true);
		try {
			const s = DESIGN_SIZES[kind];
			const scale = Math.min(1, 1024 / Math.max(s.width, s.height));
			const res = await apiClient.makeDesignBackground(appId, { wish: photoWish || copy?.headline || wish, width: Math.round(s.width * scale), height: Math.round(s.height * scale), colours: palette.slice(0, 3) });
			if (res.data) setPhoto(await loadImage(res.data.image));
		} catch {
			// the API client already shows the reason
		}
		setPhotoBusy(false);
	};

	useEffect(() => {
		if (!logo) return setLogoImg(null);
		loadImage(logo).then(setLogoImg).catch(() => setLogoImg(null));
	}, [logo]);

	useEffect(() => {
		if (!copy || !canvas.current) return;
		const ordered = palette.length ? [palette[primary % palette.length], ...palette.filter((_, i) => i !== primary % palette.length)] : [];
		void drawDesign(canvas.current, {
			kind,
			copy,
			theme: themeFrom(ordered, serif),
			contact,
			logo: logoImg,
			photo: kind === 'card' ? null : photo,
			qr: kind === 'card' || kind === 'banner' ? null : qr,
			fonts: kit ? { heading: kit.headingFont, body: kit.bodyFont } : undefined,
		});
		}, [copy, kind, primary, serif, logoImg, contact, palette.join(), photo, qr?.text, kit?.headingFont, kit?.bodyFont]);

	const write = async () => {
		setBusy(true);
		try {
			const res = await apiClient.writeDesign(appId, kind, wish);
			if (res.data) setCopy(res.data);
		} catch {
			// the API client already shows the reason
		}
		setBusy(false);
	};

	const lines = copy ? copy.lines.map((l) => (l.price ? `${l.text} | ${l.price}` : l.text)).join('\n') : '';
	const size = DESIGN_SIZES[kind];

	return (
		<div className={PANEL}>
			<div className="text-lg font-medium tracking-[-0.02em] text-white">Make a design</div>
			<div className="mt-3 flex flex-wrap gap-2">
				{KINDS.map((k) => (
					<button key={k} type="button" onClick={() => setKind(k)} className={`rounded-full border px-3.5 py-1.5 text-sm ${kind === k ? 'border-transparent text-black' : 'border-white/20 text-white/75'}`} style={kind === k ? { background: ORANGE } : undefined}>
						{DESIGN_SIZES[k].label}
					</button>
				))}
			</div>
			<div className="mt-3 flex flex-col gap-2 sm:flex-row">
				<input value={wish} onChange={(e) => setWish(e.target.value)} maxLength={400} placeholder={kind === 'menu' ? 'Our full cake menu with prices' : kind === 'card' ? 'Priya Sharma, owner' : 'Diwali offer, 20% off all cakes this week'} className={`${INPUT} min-w-0 flex-1`} />
				<button type="button" disabled={busy} onClick={() => void write()} className="shrink-0 rounded-full px-5 py-2 text-sm font-semibold text-black disabled:opacity-50" style={{ background: ORANGE }}>
					{busy ? 'Zoya is designing…' : copy ? 'Write it again' : 'Make it'}
				</button>
			</div>

			{copy && (
				<div className="mt-5 grid gap-5 lg:grid-cols-[1fr_300px]">
					<div className="flex items-start justify-center rounded-2xl bg-white/5 p-3">
						<canvas ref={canvas} className="max-h-[640px] w-auto max-w-full rounded-lg shadow-lg" style={{ aspectRatio: `${size.width} / ${size.height}` }} />
					</div>
					<div className="space-y-3">
						<label className="block">
							<span className={FIELD_LABEL}>Headline</span>
							<input className={INPUT} value={copy.headline} maxLength={60} onChange={(e) => setCopy({ ...copy, headline: e.target.value })} />
						</label>
						<label className="block">
							<span className={FIELD_LABEL}>Line under it</span>
							<input className={INPUT} value={copy.subline} maxLength={100} onChange={(e) => setCopy({ ...copy, subline: e.target.value })} />
						</label>
						{kind !== 'card' && (
							<label className="block">
								<span className={FIELD_LABEL}>Points or menu (one per line, price after |)</span>
								<textarea
									className={INPUT}
									rows={kind === 'menu' ? 8 : 4}
									value={lines}
									onChange={(e) =>
										setCopy({
											...copy,
											lines: e.target.value
												.split('\n')
												.map((l) => {
													const [text, price = ''] = l.split('|');
													return { text: text.trim(), price: price.trim() };
												})
												.filter((l) => l.text),
										})
									}
								/>
							</label>
						)}
						{kind !== 'card' && (
							<div className="grid grid-cols-2 gap-2">
								<label>
									<span className={FIELD_LABEL}>Offer badge</span>
									<input className={INPUT} value={copy.badge} maxLength={20} onChange={(e) => setCopy({ ...copy, badge: e.target.value })} />
								</label>
								<label>
									<span className={FIELD_LABEL}>Button</span>
									<input className={INPUT} value={copy.cta} maxLength={30} onChange={(e) => setCopy({ ...copy, cta: e.target.value })} />
								</label>
							</div>
						)}
						<div>
							<span className={FIELD_LABEL}>Main colour</span>
							<div className="flex flex-wrap items-center gap-2">
								{palette.length ? (
									palette.map((hex, i) => <button key={hex} type="button" aria-label={hex} onClick={() => setPrimary(i)} className={`size-8 rounded-full border-2 ${primary === i ? 'border-white' : 'border-transparent'}`} style={{ background: hex }} />)
								) : (
									<span className="text-[13px] text-white/55">Make your brand kit to use your own colours.</span>
								)}
								<label className="ml-auto flex items-center gap-1.5 text-[13px] text-white/70">
									<input type="checkbox" checked={serif} onChange={(e) => setSerif(e.target.checked)} />
									Classic letters
								</label>
							</div>
						</div>
						{kind !== 'card' && (
							<div>
								<span className={FIELD_LABEL}>Photo behind the words</span>
								<div className="flex gap-2">
									<input className={`${INPUT} min-w-0 flex-1`} value={photoWish} maxLength={200} onChange={(e) => setPhotoWish(e.target.value)} placeholder="Chocolate cake on a wooden table" />
									<button type="button" disabled={photoBusy} onClick={() => void makePhoto()} className="shrink-0 rounded-full border border-white/25 px-3 py-2 text-[13px] text-white disabled:opacity-50">
										{photoBusy ? 'Making…' : photo ? 'New photo' : 'Add photo'}
									</button>
								</div>
								{photo && (
									<button type="button" onClick={() => setPhoto(null)} className="mt-1 text-[12px] text-white/55 underline">
										Remove the photo
									</button>
								)}
							</div>
						)}
						{kind !== 'card' && kind !== 'banner' && (contact.website || contact.upiId) && (
							<div>
								<span className={FIELD_LABEL}>QR code</span>
								<div className="flex flex-wrap gap-1.5">
									{QR_CHOICES.filter(([id]) => id === 'none' || (id === 'website' ? !!contact.website : !!contact.upiId)).map(([id, label]) => (
										<button key={id} type="button" onClick={() => setQrOn(id)} className={`rounded-full border px-3 py-1 text-[12px] ${qrOn === id ? 'border-white text-white' : 'border-white/15 text-white/60'}`}>
											{label}
										</button>
									))}
								</div>
							</div>
						)}
						<div className="flex flex-wrap gap-2 pt-1">
						<button type="button" onClick={() => canvas.current && download(canvas.current.toDataURL('image/png'), `${kind}.png`)} className={BTN_PRIMARY}>
								Download
							</button>
							<button type="button" onClick={() => canvas.current && printDesign(canvas.current.toDataURL('image/png'), kind)} className="rounded-full border border-white/20 px-5 py-2.5 text-sm text-white">
								Print or PDF
							</button>
						</div>
						<p className="text-[12px] text-white/45">
							{size.paper} size. {kind === 'post' ? 'Ready for Instagram and WhatsApp status.' : 'Any print shop can print it.'}
						</p>
					</div>
				</div>
			)}
		</div>
	);
}

export default function ZoyaPage() {
	const { error, sites, selectedId, select } = useTroopSites(true);
	const [data, setData] = useState<AccountsData | null>(null);
	const { tool, setTool, said: spoken } = useStartTool(TOOL_IDS, 'design');
	const [logo, setLogo] = useState<string | null>(null);
	const [kit, setKit] = useState<BrandKit | null>(null);

	const load = useCallback(async (appId: string) => {
		try {
			const res = await apiClient.getAccounts(appId);
			if (res.data) setData(res.data);
		} catch {
			// the API client already shows the reason
		}
	}, []);

	useEffect(() => {
		setData(null);
		if (!selectedId) return;
		void load(selectedId);
		setLogo(store.read(store.logo(selectedId)) || null);
		try {
			const saved = store.read(store.kit(selectedId));
			setKit(saved ? (JSON.parse(saved) as BrandKit) : null);
		} catch {
			setKit(null);
		}
	}, [selectedId, load]);

	const site = sites.find((s) => s.id === selectedId);
	const contact = useMemo(
		() => (data && site ? { name: data.contact.legalName || site.title, phone: data.contact.phone, address: data.contact.address, website: site.url ?? '', upiId: data.upiId } : null),
		[data, site],
	);

	const pickLogo = (src: string) => {
		if (!selectedId) return;
		store.write(store.logo(selectedId), src);
		setLogo(src);
		toast.success('Logo saved. Zoya will use it on your designs.');
	};

	return (
		<TroopPage title="Zoya - AlwaysBro">
			<Dark>
				<TroopHeader guests={['zoya']} name="Zoya" color={ORANGE} role="Brand designer" line="I design your logo, colours, flyers, menus and visiting cards." />
			</Dark>
			{error && <div className={LIGHT_CARD}>{error}</div>}
			<div className="grid gap-4 md:grid-cols-3">
				<StepCard n={1} done={!!selectedId} title="Your business" line="Zoya designs for this business." ink={INK}>
					<BusinessSelect sites={sites} selectedId={selectedId} onSelect={select} />
				</StepCard>
				{data && selectedId ? (
					<ContactStep n={2} ink={INK} title="Your contact details" appId={selectedId} contact={data.contact} upiId={data.upiId} onSaved={(c) => setData({ ...data, contact: c })} />
				) : (
					<StepCard n={2} done={false} title="Your contact details" line={selectedId ? 'Loading…' : 'Choose your business first.'} ink={INK} />
				)}
				{selectedId ? <LogoStep siteId={selectedId} logo={logo} onLogo={setLogo} /> : <StepCard n={3} done={false} title="Your logo" line="Choose your business first." ink={INK} />}
			</div>

			{selectedId && contact && (
				<>
					<ToolPicker heading="What should Zoya design?" tools={TOOLS} value={tool} onChange={setTool} ink={INK} />
					<Dark framed className="mt-5">
						{tool === 'design' && <DesignMaker appId={selectedId} contact={contact} kit={kit} logo={logo} spoken={spoken} />}
						{tool === 'logo' && <LogoStudio appId={selectedId} name={site?.title ?? ''} kit={kit} onPick={pickLogo} spoken={spoken} />}
						{tool === 'kit' && (
							<KitPanel
								appId={selectedId}
								name={site?.title ?? ''}
								kit={kit}
								logo={logo}
								onKit={(k) => {
									setKit(k);
									store.write(store.kit(selectedId), JSON.stringify(k));
								}}
							/>
						)}
					</Dark>
					{!data?.contact.phone && (
						<div className={`${LIGHT_CARD} mt-4 flex flex-wrap items-center justify-between gap-3 text-[13px] text-white/65`}>
							Add your phone and address in step 2 so they show on your designs.
							<InkButton ink={INK} onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}>
								Add details
							</InkButton>
						</div>
					)}
				</>
			)}
		</TroopPage>
	);
}
