import { useEffect, useState } from 'react';
import { BinocularsIcon, ChatCircleTextIcon, UsersThreeIcon } from '@phosphor-icons/react';
import { apiClient, type LeoFilters, type LeoLead, type LeoPlan, type RitaReply, type RitaReviewReply, type RitaReviewReport, type RitaWatch, type WebSource } from '@/lib/api-client';
import { qrSvg } from '@/lib/money';
import { BTN_ACCENT, CopyButton, FIELD_LABEL, INPUT, PANEL, PanelEyebrow, TEAM_COLOR, TroopHeader, accentButton, useStartTool, useTroopSites } from './troop-shared';
import { BusinessSelect, Dark, LIGHT_CARD, StepCard, TEAM_INK, ToolPicker, TroopPage, type ToolChoice } from './troop-layout';

const LEO = TEAM_COLOR.leo;
const RITA = TEAM_COLOR.rita;
const STARS = [5, 4, 3, 2, 1];

type Tool = 'customers' | 'reviews' | 'competitors';

const TOOLS: Array<ToolChoice<Tool>> = [
	{ id: 'customers', label: 'Find customers', line: 'Leo plans your week', Icon: UsersThreeIcon, ink: TEAM_INK.leo },
	{ id: 'reviews', label: 'Reviews', line: 'Rita replies and gets more', Icon: ChatCircleTextIcon, ink: TEAM_INK.rita },
	{ id: 'competitors', label: 'Watch competitors', line: 'Rita checks what they do', Icon: BinocularsIcon, ink: TEAM_INK.rita },
];
const TOOL_IDS = TOOLS.map((t) => t.id);

function List({ items }: { items: string[] }) {
	if (items.length === 0) return null;
	return (
		<ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-white/80">
			{items.map((i) => (
				<li key={i}>{i}</li>
			))}
		</ul>
	);
}

const REACHES: Array<{ id: LeoFilters['reach']; label: string }> = [
	{ id: 'nearby', label: 'Near me (3 km)' },
	{ id: 'city', label: 'My city' },
	{ id: 'india', label: 'All India' },
	{ id: 'online', label: 'Online only' },
];

const GOALS: Array<{ id: LeoFilters['goal']; label: string }> = [
	{ id: 'orders', label: 'More orders' },
	{ id: 'walk-ins', label: 'More walk-ins' },
	{ id: 'bulk', label: 'Bulk and events' },
	{ id: 'corporate', label: 'Office clients' },
	{ id: 'repeat', label: 'Repeat customers' },
];

const KIND_LABEL: Record<LeoLead['kind'], string> = {
	group: 'Groups',
	event: 'Events',
	marketplace: 'Marketplaces',
	partner: 'Partners',
	directory: 'Directories',
	community: 'Communities',
	influencer: 'Creators',
};

function Chips<T extends string>({ items, value, onChange, color }: { items: Array<{ id: T; label: string }>; value: T; onChange: (v: T) => void; color: string }) {
	return (
		<div className="flex flex-wrap gap-1.5">
			{items.map((i) => (
				<button
					key={i.id}
					type="button"
					onClick={() => onChange(i.id)}
					className={`rounded-full border px-3 py-1 text-[13px] transition-colors ${value === i.id ? 'text-black' : 'border-white/15 text-white/75 hover:bg-white/10'}`}
					style={value === i.id ? { background: color, borderColor: color } : undefined}
				>
					{i.label}
				</button>
			))}
		</div>
	);
}

function Fit({ value, color }: { value: number; color: string }) {
	return (
		<span className="inline-flex items-center gap-0.5" title={`Fit ${value} of 5`}>
			{[1, 2, 3, 4, 5].map((n) => (
				<span key={n} className="size-1.5 rounded-full" style={{ background: n <= value ? color : 'rgba(255,255,255,0.15)' }} />
			))}
		</span>
	);
}

function Sources({ sources }: { sources: WebSource[] }) {
	if (sources.length === 0) return null;
	return (
		<div className="text-[12px] text-white/45">
			Sources:{' '}
			{sources.map((s, i) => (
				<span key={s.url}>
					{i > 0 && ' · '}
					<a href={s.url} target="_blank" rel="noopener noreferrer" className="underline hover:text-white/75">
						{s.title}
					</a>
				</span>
			))}
		</div>
	);
}

function LeoPanel({ appId }: { appId: string }) {
	const [filters, setFilters] = useState<LeoFilters>({ area: '', reach: 'city', goal: 'orders', budget: 'free' });
	const [busy, setBusy] = useState(false);
	const [plan, setPlan] = useState<LeoPlan | null>(null);
	const [kind, setKind] = useState<LeoLead['kind'] | 'all'>('all');
	const [done, setDone] = useState<Set<string>>(new Set());

	useEffect(() => setPlan(null), [appId]);

	const run = async () => {
		setBusy(true);
		try {
			const res = await apiClient.leoPlan(appId, filters);
			if (res.data) {
				setPlan(res.data);
				setKind('all');
				setDone(new Set());
			}
		} catch {
			// the API client already shows the reason
		}
		setBusy(false);
	};

	const kinds = plan ? [...new Set(plan.leads.map((l) => l.kind))] : [];
	const shown = plan ? plan.leads.filter((l) => kind === 'all' || l.kind === kind) : [];

	return (
		<section className={PANEL}>
			<PanelEyebrow color={LEO} face="leo">Leo / finds customers</PanelEyebrow>
			<h2 className="text-xl font-medium tracking-[-0.02em] text-white">Where your next customers are</h2>
			<p className="mt-1 text-sm text-white/55">Leo searches the web for real groups, events, marketplaces and businesses near you, scores each one for fit, and gives you the first step and a message for each.</p>
			<div className="mt-4 space-y-3">
				<input value={filters.area} onChange={(e) => setFilters({ ...filters, area: e.target.value })} placeholder="Your area, like Indiranagar, Bengaluru" maxLength={120} className={INPUT} />
				<div>
					<div className={FIELD_LABEL}>How far</div>
					<Chips items={REACHES} value={filters.reach} onChange={(reach) => setFilters({ ...filters, reach })} color={LEO} />
				</div>
				<div>
					<div className={FIELD_LABEL}>What you want</div>
					<Chips items={GOALS} value={filters.goal} onChange={(goal) => setFilters({ ...filters, goal })} color={LEO} />
				</div>
				<div>
					<div className={FIELD_LABEL}>Spend</div>
					<Chips
						items={[
							{ id: 'free', label: 'Free ideas only' },
							{ id: 'small', label: 'Up to ₹2,000' },
						]}
						value={filters.budget}
						onChange={(budget) => setFilters({ ...filters, budget })}
						color={LEO}
					/>
				</div>
				<button type="button" disabled={busy} onClick={() => void run()} className={BTN_ACCENT} style={accentButton(LEO)}>
					{busy ? 'Leo is searching…' : 'Find my customers'}
				</button>
			</div>

			{plan && (
				<div className="mt-6 space-y-6">
					<div>
						<div className="flex flex-wrap items-end justify-between gap-2">
							<div className={FIELD_LABEL}>
								{plan.leads.length > 0 ? `${plan.leads.length} places that fit, best first` : 'Leo could not find named places this time'}
							</div>
							{kinds.length > 1 && (
								<Chips items={[{ id: 'all' as const, label: 'All' }, ...kinds.map((k) => ({ id: k, label: KIND_LABEL[k] }))]} value={kind} onChange={setKind} color={LEO} />
							)}
						</div>
						{plan.leads.length === 0 && <p className="text-sm text-white/60">Try a nearby bigger area or "My city". The plan below still works.</p>}
						<div className="mt-2 grid gap-2 md:grid-cols-2">
							{shown.map((l) => {
								const isDone = done.has(l.name);
								return (
									<div key={l.name} className={`rounded-xl border border-white/10 bg-black/30 p-3 text-sm transition-opacity ${isDone ? 'opacity-50' : ''}`}>
										<div className="flex items-start justify-between gap-2">
											<div>
												<div className="font-medium text-white">{l.name}</div>
												<div className="text-[12px] text-white/50">
													{KIND_LABEL[l.kind]}
													{l.where && ` · ${l.where}`}
													{l.when && ` · ${l.when}`}
												</div>
											</div>
											<Fit value={l.fit} color={LEO} />
										</div>
										<p className="mt-1.5 text-white/65">{l.why}</p>
										<p className="mt-1.5 text-white/90">
											<span className="text-white/50">Do: </span>
											{l.action}
										</p>
										<div className="mt-2 flex items-center gap-3 text-[12px]">
											{l.link && (
												<a href={l.link} target="_blank" rel="noopener noreferrer" className="underline" style={{ color: LEO }}>
													Open
												</a>
											)}
											<button
												type="button"
												onClick={() => setDone((d) => new Set(d.has(l.name) ? [...d].filter((x) => x !== l.name) : [...d, l.name]))}
												className="text-white/55 underline"
											>
												{isDone ? 'Not done' : 'Mark done'}
											</button>
										</div>
									</div>
								);
							})}
						</div>
					</div>
					<div>
						<div className={FIELD_LABEL}>Your best customer</div>
						<p className="text-sm text-white">{plan.idealCustomer.who}</p>
						<List items={plan.idealCustomer.problems} />
					</div>
					<div>
						<div className={FIELD_LABEL}>This week</div>
						<div className="grid gap-2 md:grid-cols-2">
							{plan.channels.map((c) => (
								<div key={c.name} className="rounded-xl border border-white/10 bg-black/30 p-3 text-sm">
									<div className="font-medium text-white">{c.name}</div>
									<div className="text-white/60">{c.why}</div>
									<div className="mt-1 text-white/85">First step: {c.firstStep}</div>
								</div>
							))}
						</div>
					</div>
					<div>
						<div className={FIELD_LABEL}>Messages ready to send</div>
						<div className="space-y-2">
							{plan.messages.map((m) => (
								<div key={m.text} className="rounded-xl border border-white/10 bg-black/30 p-3 text-sm text-white/85">
									<div className="mb-1 flex items-center justify-between gap-2 text-[12px] text-white/50">
										{m.channel}
										<CopyButton text={m.text} />
									</div>
									<p className="whitespace-pre-wrap">{m.text}</p>
								</div>
							))}
						</div>
						<p className="mt-2 text-[12px] text-white/40">Send these one by one to people who would expect to hear from you. Bulk messages to strangers can get your number blocked.</p>
					</div>
					<div className="grid gap-4 md:grid-cols-2">
						<div>
							<div className={FIELD_LABEL}>Searches to find more</div>
							<List items={plan.searches} />
						</div>
						{plan.partners.length > 0 && (
							<div>
								<div className={FIELD_LABEL}>Businesses to team up with</div>
								<List items={plan.partners.map((p) => `${p.type}: ${p.pitch}`)} />
							</div>
						)}
					</div>
					<Sources sources={plan.sources} />
				</div>
			)}
		</section>
	);
}

const SENTIMENT_COLOR: Record<RitaReviewReply['sentiment'], string> = { negative: '#f87171', mixed: '#fbbf24', positive: '#4ade80' };

function ReviewPanel({ appId, businessName }: { appId: string; businessName: string }) {
	const [mode, setMode] = useState<'many' | 'one' | 'ask'>('many');
	const [text, setText] = useState('');
	const [rating, setRating] = useState<number | null>(null);
	const [tone, setTone] = useState<'warm' | 'formal' | 'short'>('warm');
	const [reply, setReply] = useState<RitaReply | null>(null);
	const [report, setReport] = useState<RitaReviewReport | null>(null);
	const [busy, setBusy] = useState(false);
	const [reviewLink, setReviewLink] = useState('');

	useEffect(() => {
		setReply(null);
		setReport(null);
	}, [appId]);

	const answer = async () => {
		setBusy(true);
		try {
			if (mode === 'one') {
				const res = await apiClient.ritaReply(appId, text, rating);
				if (res.data) setReply(res.data);
			} else {
				const res = await apiClient.ritaReviews(appId, text, tone);
				if (res.data) setReport(res.data);
			}
		} catch {
			// the API client already shows the reason
		}
		setBusy(false);
	};

	const askText = `Hi! Thank you for choosing ${businessName}. If you enjoyed it, a quick Google review would mean a lot to us and helps others find us: ${reviewLink || '[your Google review link]'}`;

	return (
		<section className={PANEL}>
			<PanelEyebrow color={RITA} face="rita">Rita / reviews</PanelEyebrow>
			<h2 className="text-xl font-medium tracking-[-0.02em] text-white">Your reviews</h2>
			<div className="mt-3">
				<Chips
					items={[
						{ id: 'many' as const, label: 'Answer many reviews' },
						{ id: 'one' as const, label: 'Answer one' },
						{ id: 'ask' as const, label: 'Get more reviews' },
					]}
					value={mode}
					onChange={setMode}
					color={RITA}
				/>
			</div>

			{mode === 'ask' ? (
				<div className="mt-4 space-y-3 text-sm">
					<p className="text-white/60">Happy customers rarely review unless asked. Send this after a good visit or delivery. Get your link from Google Business Profile, under "Ask for reviews".</p>
					<input value={reviewLink} onChange={(e) => setReviewLink(e.target.value.trim())} placeholder="https://g.page/r/your-review-link" className={INPUT} />
					<div className="rounded-xl border border-white/10 bg-black/30 p-3 text-white/85">
						<div className="mb-1 flex justify-end">
							<CopyButton text={askText} />
						</div>
						<p className="whitespace-pre-wrap">{askText}</p>
					</div>
					{/^https?:\/\//.test(reviewLink) && (
						<div className="flex flex-wrap items-center gap-4">
							<div className="rounded-xl bg-white p-2" dangerouslySetInnerHTML={{ __html: qrSvg(reviewLink, 140) }} />
							<p className="max-w-xs text-white/60">Print this QR code for your counter or bill. Customers scan it to leave a review.</p>
						</div>
					)}
				</div>
			) : (
				<>
					<p className="mt-3 text-sm text-white/55">
						{mode === 'many'
							? 'Paste up to 15 reviews from Google, Zomato, Instagram or Facebook, with a blank line between them. Rita sorts them, finds what to fix and writes every reply, complaints first.'
							: 'Paste one review. Rita writes a kind, professional reply.'}
					</p>
					<textarea value={text} onChange={(e) => setText(e.target.value)} rows={mode === 'many' ? 8 : 4} maxLength={mode === 'many' ? 14000 : 2000} placeholder="Paste the review text here" className={`${INPUT} mt-3`} />
					<div className="mt-2 flex flex-wrap items-center gap-2">
						{mode === 'one'
							? STARS.map((s) => (
									<button key={s} type="button" onClick={() => setRating(rating === s ? null : s)} className={`rounded-full border px-3 py-1 text-xs transition-colors ${rating === s ? 'text-black' : 'border-white/20 text-white/70 hover:bg-white/10'}`} style={rating === s ? { background: RITA, borderColor: RITA } : undefined}>
										{s} star{s === 1 ? '' : 's'}
									</button>
								))
							: (
									<Chips
										items={[
											{ id: 'warm' as const, label: 'Warm' },
											{ id: 'formal' as const, label: 'Formal' },
											{ id: 'short' as const, label: 'Short' },
										]}
										value={tone}
										onChange={setTone}
										color={RITA}
									/>
								)}
						<button type="button" disabled={busy || text.trim().length < 3} onClick={() => void answer()} className={`${BTN_ACCENT} ml-auto`} style={accentButton(RITA)}>
							{busy ? 'Rita is reading…' : mode === 'many' ? 'Read and reply to all' : 'Write my reply'}
						</button>
					</div>
				</>
			)}

			{mode === 'one' && reply && (
				<div className="mt-3 rounded-xl border border-white/10 bg-black/30 p-3 text-sm">
					<div className="mb-1 flex items-center justify-between text-[12px] text-white/50">
						Reply to post ({reply.sentiment})
						<CopyButton text={reply.reply} />
					</div>
					<p className="whitespace-pre-wrap text-white/90">{reply.reply}</p>
					{reply.ownerNote && <p className="mt-2 text-[13px] text-amber-200/80">For you: {reply.ownerNote}</p>}
				</div>
			)}

			{mode === 'many' && report && (
				<div className="mt-5 space-y-4 text-sm">
					<div className="grid grid-cols-3 gap-2">
						{(['negative', 'mixed', 'positive'] as const).map((k) => (
							<div key={k} className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
								<div className="text-xl font-semibold" style={{ color: SENTIMENT_COLOR[k] }}>
									{report.counts[k]}
								</div>
								<div className="text-[12px] capitalize text-white/50">{k}</div>
							</div>
						))}
					</div>
					<div className="grid gap-4 md:grid-cols-3">
						<div>
							<div className={FIELD_LABEL}>Customers love</div>
							<List items={report.praise} />
						</div>
						<div>
							<div className={FIELD_LABEL}>They complain about</div>
							<List items={report.complaints} />
						</div>
						<div>
							<div className={FIELD_LABEL}>Fix this first</div>
							<List items={report.fixes} />
						</div>
					</div>
					<div>
						<div className={FIELD_LABEL}>Replies, most urgent first</div>
						<div className="space-y-2">
							{report.replies.map((r) => (
								<div key={r.excerpt} className="rounded-xl border border-white/10 bg-black/30 p-3">
									<div className="flex items-center justify-between gap-2 text-[12px]">
										<span className="flex items-center gap-1.5 text-white/55">
											<span className="size-2 rounded-full" style={{ background: SENTIMENT_COLOR[r.sentiment] }} />
											{r.priority === 1 ? 'Answer first' : r.sentiment}
										</span>
										<CopyButton text={r.reply} />
									</div>
									<p className="mt-1 text-[12px] italic text-white/45">"{r.excerpt}"</p>
									<p className="mt-1.5 whitespace-pre-wrap text-white/90">{r.reply}</p>
									{r.ownerNote && <p className="mt-1.5 text-[13px] text-amber-200/80">For you: {r.ownerNote}</p>}
								</div>
							))}
						</div>
					</div>
				</div>
			)}
		</section>
	);
}

function CompetitorPanel({ appId }: { appId: string }) {
	const [competitors, setCompetitors] = useState('');
	const [watch, setWatch] = useState<RitaWatch | null>(null);
	const [busy, setBusy] = useState(false);

	useEffect(() => setWatch(null), [appId]);

	const check = async () => {
		setBusy(true);
		try {
			const res = await apiClient.ritaWatch(appId, competitors.split(/\n|,/));
			if (res.data) setWatch(res.data);
		} catch {
			// the API client already shows the reason
		}
		setBusy(false);
	};

	return (
		<section className={PANEL}>
			<PanelEyebrow color={RITA} face="rita">Rita / competitors</PanelEyebrow>
			<h2 className="text-xl font-medium tracking-[-0.02em] text-white">What are your competitors doing?</h2>
			<p className="mt-1 text-sm text-white/55">Add up to 4 names or websites. Rita checks their prices, offers and reviews, and shows where you can win.</p>
			<textarea value={competitors} onChange={(e) => setCompetitors(e.target.value)} rows={3} placeholder={'Lakme Salon Indiranagar\nhttps://example-salon.in'} className={`${INPUT} mt-4`} />
			<button type="button" disabled={busy || competitors.trim().length < 2} onClick={() => void check()} className={`${BTN_ACCENT} mt-2`} style={accentButton(RITA)}>
				{busy ? 'Rita is checking…' : 'Check them'}
			</button>
			{watch && (
				<div className="mt-5 space-y-5 text-sm">
					<div className="grid gap-3 md:grid-cols-2">
						{watch.competitors.map((c) => (
							<div key={c.name} className="rounded-xl border border-white/10 bg-black/30 p-3">
								<div className="font-medium text-white">{c.name}</div>
								{c.priceLevel && <div className="text-[12px] text-white/50">Prices: {c.priceLevel}</div>}
								{c.offers.length > 0 && (
									<div className="mt-2">
										<div className="text-[12px] text-white/50">Offers now</div>
										<List items={c.offers} />
									</div>
								)}
								<div className="mt-2 grid grid-cols-2 gap-2">
									<div>
										<div className="text-[12px] text-emerald-300/80">Good at</div>
										<List items={c.strengths} />
									</div>
									<div>
										<div className="text-[12px] text-red-300/80">Weak at</div>
										<List items={c.weaknesses} />
									</div>
								</div>
								{c.customersSay && <p className="mt-2 text-[13px] italic text-white/55">{c.customersSay}</p>}
							</div>
						))}
					</div>
					{watch.ourEdge.length > 0 && (
						<div>
							<div className={FIELD_LABEL}>Where you can win</div>
							<List items={watch.ourEdge} />
						</div>
					)}
					<div>
						<div className={FIELD_LABEL}>Do this week</div>
						<List items={watch.ideas} />
					</div>
					<details className="text-white/60">
						<summary className="cursor-pointer">Everything Rita found</summary>
						<p className="mt-2 whitespace-pre-wrap">{watch.notes}</p>
					</details>
					<Sources sources={watch.sources} />
				</div>
			)}
		</section>
	);
}

export default function GrowthPage() {
	const { error, sites, selectedId, select } = useTroopSites(true);
	const { tool, setTool } = useStartTool(TOOL_IDS, 'customers');

	return (
		<TroopPage title="Leo and Rita - AlwaysBro">
			<Dark>
				<TroopHeader guests={['leo', 'rita']} name="Leo and Rita" color={LEO} role="Grow" line="We find your next customers and look after your name online." />
			</Dark>
			{error && <div className={LIGHT_CARD}>{error}</div>}
			<StepCard n={1} done={!!selectedId} title="Your business" line="Leo and Rita work from this business's profile." ink={TEAM_INK.leo}>
				<BusinessSelect sites={sites} selectedId={selectedId} onSelect={select} />
			</StepCard>
			{selectedId && (
				<>
					<ToolPicker heading="What do you want to do?" tools={TOOLS} value={tool} onChange={setTool} ink={TEAM_INK.leo} />
					<Dark framed className="mt-5">
						{tool === 'customers' && <LeoPanel appId={selectedId} />}
						{tool === 'reviews' && <ReviewPanel appId={selectedId} businessName={sites.find((x) => x.id === selectedId)?.title ?? 'us'} />}
						{tool === 'competitors' && <CompetitorPanel appId={selectedId} />}
					</Dark>
				</>
			)}
		</TroopPage>
	);
}
