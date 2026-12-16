import { useEffect, useState } from 'react';
import { apiClient, type LeoPlan, type RitaReply, type RitaWatch } from '@/lib/api-client';
import { BTN_ACCENT, BTN_GHOST, CopyButton, FIELD_LABEL, INPUT, PANEL, PanelEyebrow, SitePicker, TEAM_COLOR, TroopHeader, accentButton, useTroopSites } from './troop-shared';

const LEO = TEAM_COLOR.leo;
const RITA = TEAM_COLOR.rita;
const STARS = [5, 4, 3, 2, 1];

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

function RitaPanel({ appId }: { appId: string }) {
	const [review, setReview] = useState('');
	const [rating, setRating] = useState<number | null>(null);
	const [reply, setReply] = useState<RitaReply | null>(null);
	const [competitors, setCompetitors] = useState('');
	const [watch, setWatch] = useState<RitaWatch | null>(null);
	const [busy, setBusy] = useState('');

	useEffect(() => {
		setReply(null);
		setWatch(null);
	}, [appId]);

	const answer = async () => {
		setBusy('reply');
		try {
			const res = await apiClient.ritaReply(appId, review, rating);
			if (res.data) setReply(res.data);
		} catch {
			// the API client already shows the reason
		}
		setBusy('');
	};

	const check = async () => {
		setBusy('watch');
		try {
			const res = await apiClient.ritaWatch(appId, competitors.split(/\n|,/));
			if (res.data) setWatch(res.data);
		} catch {
			// the API client already shows the reason
		}
		setBusy('');
	};

	return (
		<section className={PANEL}>
			<PanelEyebrow color={RITA} face="rita">Rita / reputation</PanelEyebrow>
			<h2 className="text-xl font-medium tracking-[-0.02em] text-white">Reviews and competitors</h2>

			<div className="mt-4">
				<span className={FIELD_LABEL}>Paste a Google, Instagram or Facebook review</span>
				<textarea value={review} onChange={(e) => setReview(e.target.value)} rows={4} maxLength={2000} className={INPUT} />
				<div className="mt-2 flex flex-wrap items-center gap-2">
					{STARS.map((s) => (
						<button key={s} type="button" onClick={() => setRating(rating === s ? null : s)} className={`rounded-full border px-3 py-1 text-xs transition-colors ${rating === s ? 'text-black' : 'border-white/20 text-white/70 hover:bg-white/10'}`} style={rating === s ? { background: RITA, borderColor: RITA } : undefined}>
							{s} star{s === 1 ? '' : 's'}
						</button>
					))}
					<button type="button" disabled={busy !== '' || review.trim().length < 3} onClick={() => void answer()} className={`${BTN_ACCENT} ml-auto`} style={accentButton(RITA)}>
						{busy === 'reply' ? 'Writing…' : 'Write my reply'}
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
			</div>

			<div className="mt-6 border-t border-white/10 pt-5">
				<span className={FIELD_LABEL}>Competitors to watch (names or websites, up to 3)</span>
				<textarea value={competitors} onChange={(e) => setCompetitors(e.target.value)} rows={3} placeholder={'Lakme Salon Indiranagar\nhttps://example-salon.in'} className={INPUT} />
				<button type="button" disabled={busy !== '' || competitors.trim().length < 2} onClick={() => void check()} className={`${BTN_GHOST} mt-2`}>
					{busy === 'watch' ? 'Rita is checking…' : 'What are they doing?'}
				</button>
				{watch && (
					<div className="mt-3 space-y-3 text-sm">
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
			</div>
		</section>
	);
}

export default function GrowthPage() {
	const { error, sites, selectedId, select } = useTroopSites(true);

	return (
		<main data-mode="dark" className="mx-3 my-5 max-w-5xl rounded-[2rem] bg-[#0b0b0d] px-5 py-10 text-white sm:mx-auto sm:my-8 sm:px-10">
			<title>Leo and Rita - AlwaysBro</title>
			<TroopHeader guests={["leo", "rita"]} name="Leo and Rita" color={LEO} role="Growth" line="We find your next customers and look after your name online." />
			{error && <div className={PANEL}>{error}</div>}
			<SitePicker sites={sites} selectedId={selectedId} onSelect={select} />
			{selectedId && (
				<div className="space-y-6">
					<LeoPanel appId={selectedId} />
					<RitaPanel appId={selectedId} />
				</div>
			)}
		</main>
	);
}
