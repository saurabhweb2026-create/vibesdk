import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/auth-context';
import { apiClient, type AgentId } from '@/lib/api-client';
import { BrandFace } from '@/components/brand/brand-mark';

interface Option {
	id: string;
	label: string;
	hint: string;
}

const NEEDS: Option[] = [
	{ id: 'website', label: 'Build a website or app', hint: 'Jack builds it from a chat' },
	{ id: 'ads', label: 'Run ads on Facebook and Instagram', hint: 'John writes and launches them' },
	{ id: 'social', label: 'Post on social media every week', hint: 'John plans, designs and schedules' },
	{ id: 'site-chat', label: 'Answer visitors on my website', hint: 'Maria chats day and night' },
	{ id: 'whatsapp', label: 'Chat with customers on WhatsApp', hint: 'Anni replies to ad customers' },
	{ id: 'leads', label: 'Never lose an enquiry', hint: 'Maria and Anni save every lead' },
];

const TEAM: Record<AgentId, { name: string; role: string; face: 'caesar' | 'louie' | 'jack' | 'anni'; color: string }> = {
	caesar: { name: 'Jack', role: 'Websites and apps', face: 'caesar', color: '#3b82f6' },
	louie: { name: 'John', role: 'Ads and social posts', face: 'louie', color: '#ec4899' },
	jack: { name: 'Maria', role: 'Customer chat on your site', face: 'jack', color: '#14b8a6' },
	anni: { name: 'Anni', role: 'WhatsApp chats', face: 'anni', color: '#22c55e' },
};
const ORDER: AgentId[] = ['caesar', 'louie', 'jack', 'anni'];

/** Asked once after the first sign-in: what the owner needs, and which teammates can help. */
export function OnboardingGate() {
	const { isAuthenticated } = useAuth();
	const [open, setOpen] = useState(false);
	const [step, setStep] = useState<'needs' | 'team'>('needs');
	const [goals, setGoals] = useState<string[]>([]);
	const [about, setAbout] = useState('');
	const [team, setTeam] = useState<AgentId[]>([]);
	const [busy, setBusy] = useState(false);

	useEffect(() => {
		if (!isAuthenticated) return;
		let alive = true;
		apiClient.getOnboarding().then((r) => alive && setOpen(r.data ? !r.data.onboarded : false)).catch(() => undefined);
		return () => {
			alive = false;
		};
	}, [isAuthenticated]);

	const toggle = <T,>(list: T[], item: T): T[] => (list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);

	const next = async () => {
		setBusy(true);
		try {
			const res = await apiClient.recommendTeam(goals);
			const picked = res.data?.recommended ?? [];
			setTeam(picked.length ? picked : ['caesar']);
			setStep('team');
		} catch {
			// the API client already shows the reason
		}
		setBusy(false);
	};

	const finish = async () => {
		setBusy(true);
		try {
			await apiClient.saveOnboarding(about, team);
			toast.success('Your team is ready. You can add more teammates any time.');
			setOpen(false);
			window.location.reload();
		} catch {
			// the API client already shows the reason
		}
		setBusy(false);
	};

	return (
		<AnimatePresence>
			{open && (
				<motion.div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
					<motion.div className="max-h-[92dvh] w-full max-w-xl overflow-y-auto rounded-3xl border border-white/10 bg-[#0b0d12] p-6 text-white shadow-2xl" initial={{ y: 24, scale: 0.98 }} animate={{ y: 0, scale: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 26 }}>
						{step === 'needs' ? (
							<>
								<h2 className="text-2xl font-medium tracking-[-0.02em]">What do you need help with?</h2>
								<p className="mt-1 text-sm text-white/60">Pick everything that fits. We will match you with the right teammates.</p>
								<div className="mt-5 grid gap-2">
									{NEEDS.map((n) => {
										const on = goals.includes(n.id);
										return (
											<button key={n.id} type="button" onClick={() => setGoals((g) => toggle(g, n.id))} className={`flex items-center justify-between rounded-2xl border px-4 py-3 text-left transition-colors ${on ? 'border-white/60 bg-white/10' : 'border-white/10 hover:bg-white/5'}`}>
												<span>
													<span className="block text-sm font-medium">{n.label}</span>
													<span className="block text-xs text-white/50">{n.hint}</span>
												</span>
												<span className={`size-5 rounded-full border ${on ? 'border-white bg-white' : 'border-white/30'}`} />
											</button>
										);
									})}
								</div>
								<textarea value={about} onChange={(e) => setAbout(e.target.value)} maxLength={500} rows={2} placeholder="Anything else? For example: I sell sarees in Jaipur and want more orders." className="mt-4 w-full rounded-xl border border-white/15 bg-black/30 px-3 py-2 text-sm placeholder:text-white/35 outline-none focus:border-white/40" />
								<button type="button" disabled={busy || goals.length === 0} onClick={() => void next()} className="mt-4 w-full rounded-full bg-white py-2.5 text-sm font-semibold text-black disabled:opacity-40">
									{busy ? 'Matching…' : 'Show my team'}
								</button>
							</>
						) : (
							<>
								<h2 className="text-2xl font-medium tracking-[-0.02em]">Your team</h2>
								<p className="mt-1 text-sm text-white/60">These teammates fit what you told us. Tap to add or remove. You can add the others any time from Upgrade.</p>
								<div className="mt-5 grid gap-2">
									{ORDER.map((id) => {
										const t = TEAM[id];
										const on = team.includes(id);
										return (
											<button key={id} type="button" onClick={() => setTeam((x) => toggle(x, id))} className={`flex items-center gap-3 rounded-2xl border px-4 py-3 text-left transition-all ${on ? 'bg-white/10' : 'opacity-60 hover:opacity-100'}`} style={{ borderColor: on ? t.color : 'rgba(255,255,255,0.1)' }}>
												<BrandFace face={t.face} className="size-11" />
												<span className="flex-1">
													<span className="block text-sm font-medium">{t.name}</span>
													<span className="block text-xs text-white/55">{t.role}</span>
												</span>
												<span className="text-xs" style={{ color: t.color }}>{on ? 'On your team' : 'Add'}</span>
											</button>
										);
									})}
								</div>
								<div className="mt-4 flex gap-2">
									<button type="button" onClick={() => setStep('needs')} className="rounded-full border border-white/20 px-5 py-2.5 text-sm">Back</button>
									<button type="button" disabled={busy || team.length === 0} onClick={() => void finish()} className="flex-1 rounded-full bg-white py-2.5 text-sm font-semibold text-black disabled:opacity-40">
										{busy ? 'Saving…' : 'Start with this team'}
									</button>
								</div>
							</>
						)}
					</motion.div>
				</motion.div>
			)}
		</AnimatePresence>
	);
}
