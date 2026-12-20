import { useEffect, useState } from 'react';
import { BinocularsIcon, ChatCircleTextIcon, UsersThreeIcon } from '@phosphor-icons/react';
import { apiClient, type LeoPlan, type RitaReply, type RitaWatch } from '@/lib/api-client';
import { BTN_ACCENT, CopyButton, FIELD_LABEL, INPUT, PANEL, PanelEyebrow, TEAM_COLOR, TroopHeader, accentButton, useTroopSites } from './troop-shared';
import { BusinessSelect, Dark, LIGHT_CARD, StepCard, TEAM_INK, ToolPicker, TroopPage, type ToolChoice } from './troop-layout';

const LEO = TEAM_COLOR.leo;
const RITA = TEAM_COLOR.rita;
const STARS = [5, 4, 3, 2, 1];

type Tool = 'customers' | 'reviews' | 'competitors';

const TOOLS: Array<ToolChoice<Tool>> = [
	{ id: 'customers', label: 'Find customers', line: 'Leo plans your week', Icon: UsersThreeIcon, ink: TEAM_INK.leo },
	{ id: 'reviews', label: 'Reply to a review', line: 'Rita writes the reply', Icon: ChatCircleTextIcon, ink: TEAM_INK.rita },
	{ id: 'competitors', label: 'Watch competitors', line: 'Rita checks what they do', Icon: BinocularsIcon, ink: TEAM_INK.rita },
];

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

function LeoPanel({ appId }: { appId: string }) {
	const [area, setArea] = useState('');
	const [busy, setBusy] = useState(false);
	const [plan, setPlan] = useState<LeoPlan | null>(null);

	useEffect(() => setPlan(null), [appId]);

	const run = async () => {
		setBusy(true);
		try {
			const res = await apiClient.leoPlan(appId, area);
			if (res.data) setPlan(res.data);
		} catch {
			// the API client already shows the reason
		}
		setBusy(false);
	};

	return (
		<section className={PANEL}>
			<PanelEyebrow color={LEO} face="leo">Leo / finds customers</PanelEyebrow>
			<h2 className="text-xl font-medium tracking-[-0.02em] text-white">Where your next customers are</h2>
			<p className="mt-1 text-sm text-white/55">Leo reads your business profile, searches the web for your area and gives you a plan for this week with messages ready to send.</p>
			<div className="mt-4 flex flex-col gap-2 sm:flex-row">
				<input value={area} onChange={(e) => setArea(e.target.value)} placeholder="Your area, like Indiranagar, Bengaluru" maxLength={120} className={INPUT} />
				<button type="button" disabled={busy} onClick={() => void run()} className={`${BTN_ACCENT} shrink-0`} style={accentButton(LEO)}>
					{busy ? 'Leo is looking…' : 'Find my customers'}
				</button>
			</div>

			{plan && (
				<div className="mt-6 space-y-5">
					<div>
						<div className={FIELD_LABEL}>Your best customer</div>
						<p className="text-sm text-white">{plan.idealCustomer.who}</p>
						<List items={plan.idealCustomer.problems} />
						<div className={`${FIELD_LABEL} mt-3`}>Where they spend time</div>
						<List items={plan.idealCustomer.whereTheyAre} />
					</div>
					<div>
						<div className={FIELD_LABEL}>This week</div>
						<div className="space-y-2">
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
						<div className={FIELD_LABEL}>Searches to find them</div>
						<List items={plan.searches} />
					</div>
					{plan.partners.length > 0 && (
						<div>
							<div className={FIELD_LABEL}>Businesses to team up with</div>
							<List items={plan.partners.map((p) => `${p.type}: ${p.pitch}`)} />
						</div>
					)}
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
					{plan.research && (
						<details className="text-sm text-white/60">
							<summary className="cursor-pointer">What Leo found on the web</summary>
							<p className="mt-2 whitespace-pre-wrap">{plan.research}</p>
						</details>
					)}
				</div>
			)}
		</section>
	);
}

function ReviewPanel({ appId }: { appId: string }) {
	const [review, setReview] = useState('');
	const [rating, setRating] = useState<number | null>(null);
	const [reply, setReply] = useState<RitaReply | null>(null);
	const [busy, setBusy] = useState(false);

	useEffect(() => setReply(null), [appId]);

	const answer = async () => {
		setBusy(true);
		try {
			const res = await apiClient.ritaReply(appId, review, rating);
			if (res.data) setReply(res.data);
		} catch {
			// the API client already shows the reason
		}
		setBusy(false);
	};

	return (
		<section className={PANEL}>
			<PanelEyebrow color={RITA} face="rita">Rita / reviews</PanelEyebrow>
			<h2 className="text-xl font-medium tracking-[-0.02em] text-white">Reply to a review</h2>
			<p className="mt-1 text-sm text-white/55">Paste a review from Google, Instagram or Facebook. Rita writes a kind, professional reply.</p>
			<textarea value={review} onChange={(e) => setReview(e.target.value)} rows={4} maxLength={2000} placeholder="Paste the review here" className={`${INPUT} mt-4`} />
			<div className="mt-2 flex flex-wrap items-center gap-2">
				{STARS.map((s) => (
					<button key={s} type="button" onClick={() => setRating(rating === s ? null : s)} className={`rounded-full border px-3 py-1 text-xs transition-colors ${rating === s ? 'text-black' : 'border-white/20 text-white/70 hover:bg-white/10'}`} style={rating === s ? { background: RITA, borderColor: RITA } : undefined}>
						{s} star{s === 1 ? '' : 's'}
					</button>
				))}
				<button type="button" disabled={busy || review.trim().length < 3} onClick={() => void answer()} className={`${BTN_ACCENT} ml-auto`} style={accentButton(RITA)}>
					{busy ? 'Writing…' : 'Write my reply'}
				</button>
			</div>
			{reply && (
				<div className="mt-3 rounded-xl border border-white/10 bg-black/30 p-3 text-sm">
					<div className="mb-1 flex items-center justify-between text-[12px] text-white/50">
						Reply to post ({reply.sentiment})
						<CopyButton text={reply.reply} />
					</div>
					<p className="whitespace-pre-wrap text-white/90">{reply.reply}</p>
					{reply.ownerNote && <p className="mt-2 text-[13px] text-amber-200/80">For you: {reply.ownerNote}</p>}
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
			<p className="mt-1 text-sm text-white/55">Add up to 3 names or websites. Rita looks them up and gives you ideas for this week.</p>
			<textarea value={competitors} onChange={(e) => setCompetitors(e.target.value)} rows={3} placeholder={'Lakme Salon Indiranagar\nhttps://example-salon.in'} className={`${INPUT} mt-4`} />
			<button type="button" disabled={busy || competitors.trim().length < 2} onClick={() => void check()} className={`${BTN_ACCENT} mt-2`} style={accentButton(RITA)}>
				{busy ? 'Rita is checking…' : 'Check them'}
			</button>
			{watch && (
				<div className="mt-4 space-y-3 text-sm">
					<div>
						<div className={FIELD_LABEL}>Ideas for this week</div>
						<List items={watch.ideas} />
					</div>
					<details className="text-white/60">
						<summary className="cursor-pointer">What Rita found</summary>
						<p className="mt-2 whitespace-pre-wrap">{watch.notes}</p>
					</details>
				</div>
			)}
		</section>
	);
}

export default function GrowthPage() {
	const { error, sites, selectedId, select } = useTroopSites(true);
	const [tool, setTool] = useState<Tool>('customers');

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
						{tool === 'reviews' && <ReviewPanel appId={selectedId} />}
						{tool === 'competitors' && <CompetitorPanel appId={selectedId} />}
					</Dark>
				</>
			)}
		</TroopPage>
	);
}
