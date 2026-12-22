import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { useSearchParams } from 'react-router';
import { MicButton } from '@/components/mic-button';
import { speak } from '@/lib/voice';
import { apiClient, type JackSetupData, type MariaLearned } from '@/lib/api-client';
import { AddressBookIcon, ChatsCircleIcon, ChatTeardropTextIcon, GraduationCapIcon } from '@phosphor-icons/react';
import { BTN_PRIMARY, CopyButton, FIELD_LABEL, INPUT, LockedNotice, PANEL, PanelEyebrow, TroopHeader, useStartTool, useTroopSites } from './troop-shared';
import { BusinessSelect, Dark, InkButton, LIGHT_CARD, StepCard, TEAM_INK, ToolPicker, TroopPage, type ToolChoice } from './troop-layout';

const LIME = '#14b8a6';
const LIME_INK = TEAM_INK.maria;

type Tool = 'teach' | 'try' | 'chats' | 'leads';

const TOOLS: Array<ToolChoice<Tool>> = [
	{ id: 'teach', label: 'Teach Maria', line: 'Prices, timings, address, offers', Icon: GraduationCapIcon },
	{ id: 'try', label: 'Try Maria', line: 'Ask her like a customer would', Icon: ChatTeardropTextIcon },
	{ id: 'chats', label: 'Customer chats', line: 'What customers asked', Icon: ChatsCircleIcon },
	{ id: 'leads', label: 'Customer details', line: 'People who left a number', Icon: AddressBookIcon },
];
const TOOL_IDS = TOOLS.map((t) => t.id);
const TONES = [
	{ id: 'friendly', label: 'Friendly' },
	{ id: 'formal', label: 'Formal' },
	{ id: 'short', label: 'Short' },
];

interface Bubble {
	mine: boolean;
	text: string;
}

function TestChat({ appId, enabled, ask }: { appId: string; enabled: boolean; ask?: string }) {
	const [bubbles, setBubbles] = useState<Bubble[]>([]);
	const [text, setText] = useState('');
	const [busy, setBusy] = useState(false);
	const visitor = useRef(`owner${Math.random().toString(36).slice(2, 10)}`);
	const end = useRef<HTMLDivElement>(null);

	useEffect(() => {
		setBubbles([]);
	}, [appId]);
	useEffect(() => {
		end.current?.scrollIntoView({ block: 'nearest' });
	}, [bubbles]);
	const asked = useRef(false);
	useEffect(() => {
		if (!ask || !enabled || asked.current) return;
		asked.current = true;
		void send(ask);
	});

	/** Replies are read aloud when the question was spoken. */
	const send = async (spoken?: string) => {
		const message = (spoken ?? text).trim();
		if (!message || busy) return;
		setText('');
		setBubbles((b) => [...b, { mine: true, text: message }]);
		setBusy(true);
		try {
			const res = await fetch('/api/jack/public/chat', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ bot: appId, visitor: visitor.current, message }),
			});
			const data = (await res.json()) as { reply?: string; error?: string };
			const answer = data.reply ?? data.error ?? 'Something went wrong';
			setBubbles((b) => [...b, { mine: false, text: answer }]);
			if (spoken) void speak(answer);
		} catch {
			setBubbles((b) => [...b, { mine: false, text: 'Could not connect. Please try again.' }]);
		}
		setBusy(false);
	};

	return (
		<div className={PANEL}>
			<PanelEyebrow color={LIME}>Try Maria</PanelEyebrow>
			{!enabled && <div className="mb-3 text-sm text-white/60">Switch Maria on and press Save to try her here.</div>}
			<div className="mb-3 flex h-56 flex-col gap-2 overflow-y-auto rounded-xl bg-black/30 p-3">
				{bubbles.map((b, i) => (
					<div
						key={i}
						className="max-w-[85%] whitespace-pre-wrap rounded-xl px-3 py-2 text-sm"
						style={b.mine ? { alignSelf: 'flex-end', background: LIME, color: '#000' } : { alignSelf: 'flex-start', background: '#1f1f1f', color: '#fff' }}
					>
						{b.text}
					</div>
				))}
				<div ref={end} />
			</div>
			<form
				className="flex gap-2"
				onSubmit={(e) => {
					e.preventDefault();
					send();
				}}
			>
				<input className={INPUT} value={text} onChange={(e) => setText(e.target.value)} placeholder="Ask a customer question" maxLength={500} />
				<MicButton onText={(t) => void send(t)} className="self-center" />
				<button type="submit" disabled={busy || !enabled} className={`${BTN_PRIMARY} shrink-0`}>
					Send
				</button>
			</form>
		</div>
	);
}

/** What Maria understood by reading the website, with a way to read it again and a look at her bubble. */
function LearnedCard({ appId, learned, enabled, onLearned }: { appId: string; learned: MariaLearned | null; enabled: boolean; onLearned: (l: MariaLearned) => void }) {
	const [busy, setBusy] = useState(false);
	const [showPreview, setShowPreview] = useState(false);
	const started = useRef(false);

	const learn = useCallback(async () => {
		setBusy(true);
		try {
			const res = await apiClient.learnSite(appId);
			if (res.data?.learned) {
				onLearned(res.data.learned);
				toast.success('Maria has read your website');
			}
		} catch {
			// the API client already shows the reason
		}
		setBusy(false);
	}, [appId, onLearned]);

	// The first visit reads the website straight away, so Maria is never empty-handed.
	useEffect(() => {
		if (!learned && !started.current) {
			started.current = true;
			void learn();
		}
	}, [learned, learn]);

	const ago = learned ? Math.max(1, Math.round((Date.now() - learned.learnedAt) / 60000)) : 0;
	const when = ago < 60 ? `${ago} min ago` : ago < 1440 ? `${Math.round(ago / 60)} h ago` : `${Math.round(ago / 1440)} days ago`;
	const preview = `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0;font-family:system-ui;background:linear-gradient(180deg,#f5f5f4,#e7e5e4);height:100vh;display:flex;align-items:center;justify-content:center;color:#78716c;font-size:14px}</style></head><body>Your website<script src="/api/jack/widget.js?bot=${encodeURIComponent(appId)}&t=${learned?.learnedAt ?? 0}" async></script></body></html>`;

	return (
		<div className={`${PANEL} mb-4`}>
			<div className="flex flex-wrap items-start justify-between gap-3">
				<div>
					<div className="text-lg font-medium tracking-[-0.02em] text-white">What Maria learned from your website</div>
					<p className="mt-1 text-[14px] text-white/60">
						{busy && !learned
							? 'Maria is reading every page of your website…'
							: learned
								? `Read ${when}. She checks for changes on her own, so new products and prices reach her automatically.`
								: 'Maria could not read the website yet. Ask Jack to add your products and details, then press Read again.'}
					</p>
				</div>
				<button type="button" onClick={() => void learn()} disabled={busy} className="rounded-full border border-white/20 px-4 py-1.5 text-[13px] font-medium text-white disabled:opacity-50">
					{busy ? 'Reading…' : 'Read again'}
				</button>
			</div>
			{learned && (
				<>
					<div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
						{[
							[`${learned.stats.offerings}`, 'products and services'],
							[`${learned.stats.faqs}`, 'questions answered'],
							[learned.stats.hasHours ? 'Yes' : 'Not found', 'opening hours'],
							[learned.stats.hasContact ? 'Yes' : 'Not found', 'contact details'],
						].map(([value, label]) => (
							<div key={label} className="rounded-2xl border border-white/10 bg-white/[0.03] p-3">
								<div className="text-xl font-semibold text-white">{value}</div>
								<div className="text-[12px] text-white/50">{label}</div>
							</div>
						))}
					</div>
					<div className="mt-4 text-[12px] font-semibold uppercase tracking-[0.12em] text-white/45">Visitors are offered</div>
					<div className="mt-2 flex flex-wrap gap-2">
						{learned.suggestions.map((q) => (
							<span key={q} className="rounded-full border border-white/15 px-3 py-1 text-[13px] text-white/80">
								{q}
							</span>
						))}
					</div>
					<p className="mt-3 text-[13px] text-white/55">
						Bubble: <span className="text-white/80">"{learned.teaser}"</span>
					</p>
					<details className="mt-3 text-[13px] text-white/55">
						<summary className="cursor-pointer">See what Maria knows</summary>
						<pre className="mt-2 max-h-72 overflow-auto whitespace-pre-wrap rounded-xl border border-white/10 bg-black/30 p-3 font-sans text-[12px] text-white/75">{learned.preview}</pre>
					</details>
					{enabled ? (
						<div className="mt-4">
							<button type="button" onClick={() => setShowPreview((v) => !v)} className="text-[13px] font-medium underline" style={{ color: LIME }}>
								{showPreview ? 'Hide the preview' : 'See Maria the way visitors see her'}
							</button>
							{showPreview && <iframe title="Maria on your website" srcDoc={preview} className="mt-3 h-[640px] w-full max-w-[420px] rounded-2xl border border-white/10 bg-white" />}
						</div>
					) : (
						<p className="mt-4 text-[13px] text-white/55">Put Maria on your website (step 2 above) to see her the way visitors will.</p>
					)}
				</>
			)}
		</div>
	);
}

export default function JackPage() {
	const { data, error, sites, selectedId, select } = useTroopSites(true);
	const [setup, setSetup] = useState<JackSetupData | null>(null);
	const [saving, setSaving] = useState(false);
	const [params] = useSearchParams();
	const ask = params.get('say') ?? undefined;
	const { tool, setTool } = useStartTool(TOOL_IDS, ask ? 'try' : 'teach');

	const load = useCallback(async (appId: string) => {
		try {
			const res = await apiClient.getJackSetup(appId);
			if (res.data) setSetup(res.data);
		} catch {
			// the API client already shows the reason
		}
	}, []);

	useEffect(() => {
		setSetup(null);
		if (selectedId && data?.access.jack) load(selectedId);
	}, [selectedId, data?.access.jack, load]);

	const patch = (p: Partial<JackSetupData>) => setSetup((s) => (s ? { ...s, ...p } : s));

	/** Switches Maria on or off on the website and saves what she knows at the same time. */
	const setEnabled = async (enabled: boolean) => {
		if (!setup) return;
		setSaving(true);
		try {
			await apiClient.saveJackSetup({
				appId: setup.appId,
				businessName: setup.businessName,
				knowledge: setup.knowledge,
				tone: setup.tone,
				greeting: setup.greeting,
				enabled,
			});
			patch({ enabled });
			toast.success(enabled ? 'Maria is on your website' : 'Maria is off your website');
		} catch {
			// the API client already shows the reason
		}
		setSaving(false);
	};

	const save = async () => {
		if (!setup) return;
		setSaving(true);
		try {
			await apiClient.saveJackSetup({
				appId: setup.appId,
				businessName: setup.businessName,
				knowledge: setup.knowledge,
				tone: setup.tone,
				greeting: setup.greeting,
				enabled: setup.enabled,
			});
			toast.success('Maria is updated');
		} catch {
			// the API client already shows the reason
		}
		setSaving(false);
	};

	const needsYou = setup?.conversations.filter((c) => c.needsHuman).length ?? 0;

	return (
		<TroopPage title="Maria - AlwaysBro">
			<Dark>
				<TroopHeader person="maria" name="Maria" color={LIME} role="Customer chat" line="I answer your website visitors, day and night." />
			</Dark>
			{error && <div className={LIGHT_CARD}>{error}</div>}
			{data && !data.access.jack && (
				<Dark framed>
					<LockedNotice agent="Maria" />
				</Dark>
			)}
			{data && data.access.jack && (
				<>
					<div className="grid gap-4 md:grid-cols-2">
						<StepCard n={1} done={!!selectedId} title="Your website" line="Maria answers questions about this business." ink={LIME_INK}>
							<BusinessSelect sites={sites} selectedId={selectedId} onSelect={select} />
						</StepCard>
						<StepCard
							n={2}
							done={!!setup?.enabled}
							title="Maria on your website"
							line={!selectedId ? 'Needs a website first.' : !setup ? 'Checking…' : setup.enabled ? 'Visitors see her chat bubble and can ask anything.' : 'One tap and her chat bubble appears on your website.'}
							ink={LIME_INK}
						>
							{setup && (
								<>
									{setup.enabled ? (
										<button type="button" disabled={saving} onClick={() => void setEnabled(false)} className="text-[13px] text-white/55 underline">
											Turn Maria off
										</button>
									) : (
										<InkButton ink={LIME_INK} disabled={saving} onClick={() => void setEnabled(true)}>
											{saving ? 'Saving…' : 'Put Maria on my website'}
										</InkButton>
									)}
									<details className="mt-3 text-[13px] text-white/55">
										<summary className="cursor-pointer">Website made somewhere else? Copy the code line</summary>
										<div className="mt-2 flex items-start gap-3 rounded-xl border border-white/10 p-3">
											<code className="min-w-0 flex-1 break-all text-white/80">{setup.embedSnippet}</code>
											<Dark>
												<CopyButton text={setup.embedSnippet} label="Code copied" />
											</Dark>
										</div>
									</details>
								</>
							)}
						</StepCard>
					</div>

					{setup && (
						<>
							<ToolPicker
								heading="What do you want to do?"
								tools={TOOLS.map((t) => (t.id === 'chats' && needsYou > 0 ? { ...t, line: `${needsYou} need${needsYou === 1 ? 's' : ''} you` } : t))}
								value={tool}
								onChange={setTool}
								ink={LIME_INK}
							/>
							<Dark framed className="mt-5">
								{tool === 'teach' && (
									<>
									<LearnedCard appId={setup.appId} learned={setup.learned} enabled={setup.enabled} onLearned={(learned) => patch({ learned })} />
									<div className={PANEL}>
										<div className="text-lg font-medium tracking-[-0.02em] text-white">Anything to add or correct?</div>
										<p className="mt-1 mb-4 text-[14px] text-white/60">Write it the way you would tell a new shop helper. What you write here wins over the website.</p>
										<label className="mb-3 block">
											<span className={FIELD_LABEL}>Business name</span>
											<input className={INPUT} value={setup.businessName} onChange={(e) => patch({ businessName: e.target.value })} />
										</label>
										<label className="mb-3 block">
											<span className={FIELD_LABEL}>What customers ask: prices, timings, address, offers, policies</span>
											<textarea
												className={`${INPUT} min-h-40`}
												value={setup.knowledge}
												onChange={(e) => patch({ knowledge: e.target.value })}
												placeholder={'Open: 10am to 8pm, Monday to Saturday\nHaircut: Rs 400\nAddress: ...\nWe accept UPI and cash'}
											/>
										</label>
										<div className="mb-3">
											<span className={FIELD_LABEL}>How Maria talks</span>
											<div className="flex flex-wrap gap-2">
												{TONES.map((t) => (
													<button
														key={t.id}
														type="button"
														onClick={() => patch({ tone: t.id })}
														className={`rounded-full border px-3 py-1.5 text-sm transition-colors ${setup.tone === t.id ? 'font-medium text-white' : 'text-white/75 hover:bg-white/10'}`}
														style={{
															borderColor: setup.tone === t.id ? LIME : 'rgba(255,255,255,0.15)',
															background: setup.tone === t.id ? `${LIME}1a` : 'transparent',
														}}
													>
														{t.label}
													</button>
												))}
											</div>
										</div>
										<label className="mb-4 block">
											<span className={FIELD_LABEL}>First message customers see</span>
											<input className={INPUT} value={setup.greeting} onChange={(e) => patch({ greeting: e.target.value })} maxLength={200} placeholder={setup.learned?.greeting ?? 'Hi! How can I help you today?'} />
										</label>
										<button type="button" disabled={saving} onClick={() => void save()} className={BTN_PRIMARY}>
											{saving ? 'Saving…' : 'Save'}
										</button>
									</div>
									</>
								)}

								{tool === 'try' && <TestChat appId={setup.appId} enabled={setup.enabled} ask={ask} />}

								{tool === 'leads' && (
									<div className={PANEL}>
										<PanelEyebrow color={LIME}>Customers who left their details</PanelEyebrow>
										{setup.leads.length === 0 && <div className="text-sm text-white/55">Nobody yet. When Maria cannot answer, she asks for a phone number or email and it shows here.</div>}
										{setup.leads.map((l, i) => (
											<div key={i} className="border-b border-white/5 py-2 text-sm last:border-0">
												<div className="text-white">{l.contact}</div>
												<div className="text-[13px] text-white/50">
													{l.note} - {new Date(l.createdAt).toLocaleString()}
												</div>
											</div>
										))}
									</div>
								)}

								{tool === 'chats' && (
									<div className={PANEL}>
										<PanelEyebrow color={LIME}>Recent chats</PanelEyebrow>
										{setup.conversations.length === 0 && <div className="text-sm text-white/55">No chats yet.</div>}
										{setup.conversations.map((c) => (
											<details key={c.visitorId} className="border-b border-white/5 py-2 last:border-0">
												<summary className="cursor-pointer text-sm text-white/90">
													{c.turns.find((t) => t.role === 'user')?.content.slice(0, 70) ?? 'Chat'}
													{c.needsHuman && <span className="ml-2 rounded-full border border-orange-400/60 px-2 text-[10px] text-orange-300">Needs you</span>}
												</summary>
												<div className="mt-2 space-y-1 text-sm">
													{c.turns.map((t, i) => (
														<div key={i} className={t.role === 'user' ? 'text-white' : 'text-white/60'}>
															{t.role === 'user' ? 'Customer: ' : 'Maria: '}
															{t.content}
														</div>
													))}
												</div>
											</details>
										))}
									</div>
								)}
							</Dark>
						</>
					)}
				</>
			)}
		</TroopPage>
	);
}
