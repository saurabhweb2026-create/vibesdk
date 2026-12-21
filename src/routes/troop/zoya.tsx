import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { NewspaperClippingIcon, PaletteIcon, ShapesIcon } from '@phosphor-icons/react';
import { apiClient, type AccountsData, type BrandKit, type DesignCopy, type DesignKind, type LogoStyle } from '@/lib/api-client';
import { DESIGN_SIZES, drawDesign, themeFrom } from '@/lib/print-design';
import { UploadSourceRow } from '@/components/upload-sources';
import { BTN_PRIMARY, FIELD_LABEL, INPUT, PANEL, TroopHeader, useTroopSites } from './troop-shared';
import { BusinessSelect, Dark, InkButton, LIGHT_CARD, StepCard, TEAM_INK, ToolPicker, TroopPage, type ToolChoice } from './troop-layout';
import { ContactStep } from './contact-step';

const ORANGE = '#fb923c';
const INK = TEAM_INK.zoya;

type Tool = 'design' | 'logo' | 'kit';
const TOOLS: Array<ToolChoice<Tool>> = [
	{ id: 'design', label: 'Make a design', line: 'Flyer, menu, card, poster, post', Icon: NewspaperClippingIcon },
	{ id: 'logo', label: 'Logo ideas', line: 'Four logos to choose from', Icon: ShapesIcon },
	{ id: 'kit', label: 'Brand kit', line: 'Your colours, fonts and tagline', Icon: PaletteIcon },
];

const KINDS: DesignKind[] = ['flyer', 'menu', 'card', 'poster', 'post'];
const STYLES: Array<{ id: LogoStyle; label: string }> = [
	{ id: 'modern', label: 'Modern' },
	{ id: 'classic', label: 'Classic' },
	{ id: 'playful', label: 'Playful' },
	{ id: 'handmade', label: 'Handmade' },
];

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

function loadImage(src: string): Promise<HTMLImageElement> {
	return new Promise((resolve, reject) => {
		const img = new Image();
		img.onload = () => resolve(img);
		img.onerror = () => reject(new Error('That picture could not be opened'));
		img.src = src;
	});
}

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

function LogoIdeas({ appId, onPick }: { appId: string; onPick: (data: string) => void }) {
	const [style, setStyle] = useState<LogoStyle>('modern');
	const [wish, setWish] = useState('');
	const [ideas, setIdeas] = useState<string[]>([]);
	const [busy, setBusy] = useState(false);

	const draw = async () => {
		setBusy(true);
		try {
			const res = await apiClient.makeLogoIdeas(appId, style, wish);
			if (res.data) setIdeas(res.data.images);
		} catch {
			// the API client already shows the reason
		}
		setBusy(false);
	};

	return (
		<div className={PANEL}>
			<div className="text-lg font-medium tracking-[-0.02em] text-white">Logo ideas</div>
			<p className="mt-1 text-[14px] text-white/60">Zoya draws four ideas. Pick one to use it, or download it for your designer to polish.</p>
			<div className="mt-4 flex flex-wrap gap-2">
				{STYLES.map((s) => (
					<button key={s.id} type="button" onClick={() => setStyle(s.id)} className={`rounded-full border px-3.5 py-1.5 text-sm ${style === s.id ? 'border-transparent text-black' : 'border-white/20 text-white/75'}`} style={style === s.id ? { background: ORANGE } : undefined}>
						{s.label}
					</button>
				))}
			</div>
			<div className="mt-3 flex flex-col gap-2 sm:flex-row">
				<input value={wish} onChange={(e) => setWish(e.target.value)} maxLength={200} placeholder="Anything to include? A cake, a leaf, our colours…" className={`${INPUT} min-w-0 flex-1`} />
				<button type="button" disabled={busy} onClick={() => void draw()} className="shrink-0 rounded-full px-5 py-2 text-sm font-semibold text-black disabled:opacity-50" style={{ background: ORANGE }}>
					{busy ? 'Zoya is drawing…' : ideas.length ? 'Draw new ideas' : 'Draw logo ideas'}
				</button>
			</div>
			{busy && <p className="mt-2 text-[13px] text-white/55">This takes about half a minute.</p>}
			{ideas.length > 0 && (
				<div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
					{ideas.map((src, i) => (
						<div key={i} className="overflow-hidden rounded-2xl border border-white/10 bg-white">
							<img src={src} alt={`Logo idea ${i + 1}`} className="aspect-square w-full object-contain" />
							<div className="flex gap-1 bg-[#111] p-2">
								<button type="button" onClick={() => onPick(src)} className="flex-1 rounded-full py-1 text-[12px] font-semibold text-black" style={{ background: ORANGE }}>
									Use this
								</button>
								<button type="button" onClick={() => download(src, `logo-idea-${i + 1}.png`)} className="rounded-full border border-white/20 px-2.5 py-1 text-[12px] text-white">
									Save
								</button>
							</div>
						</div>
					))}
				</div>
			)}
			<p className="mt-4 text-[12px] text-white/45">AI logos can have small spelling slips in the name. Check the letters before printing.</p>
		</div>
	);
}

function KitPanel({ appId, kit, onKit }: { appId: string; kit: BrandKit | null; onKit: (kit: BrandKit) => void }) {
	const [busy, setBusy] = useState(false);
	const make = async () => {
		setBusy(true);
		try {
			const res = await apiClient.makeBrandKit(appId);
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
				<button type="button" disabled={busy} onClick={() => void make()} className={BTN_PRIMARY}>
					{busy ? 'Making…' : kit ? 'Make a new kit' : 'Make my brand kit'}
				</button>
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
							<div className="text-lg text-white">{kit.headingFont}</div>
						</div>
						<div className="rounded-2xl border border-white/10 p-3">
							<div className={FIELD_LABEL}>Text font</div>
							<div className="text-lg text-white">{kit.bodyFont}</div>
						</div>
						<div className="rounded-2xl border border-white/10 p-3">
							<div className={FIELD_LABEL}>Tagline</div>
							<div className="text-lg text-white">{kit.tagline || '—'}</div>
						</div>
					</div>
					{kit.voice && <p className="text-[14px] text-white/70">How to sound: {kit.voice}</p>}
					<p className="text-[12px] text-white/45">Tap a colour to copy its code. Give these to your printer or designer so everything matches.</p>
				</div>
			)}
		</div>
	);
}

function DesignMaker({ appId, contact, kit, logo }: { appId: string; contact: { name: string; phone: string; address: string; website: string; upiId: string }; kit: BrandKit | null; logo: string | null }) {
	const canvas = useRef<HTMLCanvasElement>(null);
	const [kind, setKind] = useState<DesignKind>('flyer');
	const [wish, setWish] = useState('');
	const [copy, setCopy] = useState<DesignCopy | null>(null);
	const [primary, setPrimary] = useState(0);
	const [serif, setSerif] = useState(false);
	const [logoImg, setLogoImg] = useState<HTMLImageElement | null>(null);
	const [busy, setBusy] = useState(false);
	const palette = kit?.palette.map((p) => p.hex) ?? [];

	useEffect(() => {
		if (!logo) return setLogoImg(null);
		loadImage(logo).then(setLogoImg).catch(() => setLogoImg(null));
	}, [logo]);

	useEffect(() => {
		if (!copy || !canvas.current) return;
		const ordered = palette.length ? [palette[primary % palette.length], ...palette.filter((_, i) => i !== primary % palette.length)] : [];
		void drawDesign(canvas.current, { kind, copy, theme: themeFrom(ordered, serif), contact, logo: logoImg });
	}, [copy, kind, primary, serif, logoImg, contact, palette.join()]);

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
	const [tool, setTool] = useState<Tool>('design');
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
						{tool === 'design' && <DesignMaker appId={selectedId} contact={contact} kit={kit} logo={logo} />}
						{tool === 'logo' && <LogoIdeas appId={selectedId} onPick={pickLogo} />}
						{tool === 'kit' && (
							<KitPanel
								appId={selectedId}
								kit={kit}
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
