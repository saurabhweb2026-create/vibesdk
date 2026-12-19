import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { CheckCircleIcon, WhatsappLogoIcon, XIcon } from '@phosphor-icons/react';
import { useAuth } from '@/contexts/auth-context';
import { apiClient, type OwnerWhatsAppData } from '@/lib/api-client';

/** The number typed at sign-up waits here until the account exists. */
export const WHATSAPP_STASH = 'alwaysbro-wa-number';
const ASKED_PREFIX = 'alwaysbro-wa-asked:';

export function stashWhatsApp(number: string): void {
	try {
		if (number.trim()) sessionStorage.setItem(WHATSAPP_STASH, number.trim());
		else sessionStorage.removeItem(WHATSAPP_STASH);
	} catch {
		// the number can still be added later in Settings
	}
}

function takeStash(): string {
	try {
		const value = sessionStorage.getItem(WHATSAPP_STASH) ?? '';
		sessionStorage.removeItem(WHATSAPP_STASH);
		return value;
	} catch {
		return '';
	}
}

const pretty = (digits: string): string => (digits.startsWith('91') && digits.length === 12 ? `+91 ${digits.slice(2, 7)} ${digits.slice(7)}` : `+${digits}`);

const EXAMPLES = ['"Change my website heading to Fresh cakes daily"', '"Make a post for our Diwali offer"', '"How many leads came today?"'];

/** Add, link and manage the owner's WhatsApp number for talking to the team. */
export function WhatsAppCard({ initial, onChange }: { initial?: OwnerWhatsAppData | null; onChange?: (data: OwnerWhatsAppData) => void }) {
	const [data, setData] = useState<OwnerWhatsAppData | null>(initial ?? null);
	const [number, setNumber] = useState('');
	const [editing, setEditing] = useState(false);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState('');

	useEffect(() => {
		if (initial) return;
		void apiClient.getOwnerWhatsApp().then((res) => res.data && setData(res.data)).catch(() => undefined);
	}, [initial]);

	const update = (next: OwnerWhatsAppData) => {
		setData(next);
		onChange?.(next);
	};

	const save = async () => {
		setBusy(true);
		setError('');
		try {
			const res = await apiClient.saveOwnerWhatsApp(number);
			if (res.data) {
				update(res.data);
				setEditing(false);
				setNumber('');
			}
		} catch (e) {
			setError(e instanceof Error ? e.message : 'Could not save the number');
		}
		setBusy(false);
	};

	const remove = async () => {
		setBusy(true);
		try {
			const res = await apiClient.removeOwnerWhatsApp();
			if (res.data) update(res.data);
		} finally {
			setBusy(false);
		}
	};

	const showForm = editing || !data?.number;

	return (
		<div className="space-y-4 text-white">
			<div className="flex items-start gap-3">
				<span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[#25d366] text-white">
					<WhatsappLogoIcon className="size-6" weight="fill" />
				</span>
				<div>
					<h3 className="text-base font-semibold">Talk to your team on WhatsApp</h3>
					<p className="mt-0.5 text-sm leading-relaxed text-white/65">
						Send a text or voice note and your team does it: change your website, make a post, or ask how things are going.
					</p>
				</div>
			</div>

			<ul className="space-y-1 text-xs text-white/55">
				{EXAMPLES.map((e) => (
					<li key={e}>{e}</li>
				))}
			</ul>

			{showForm ? (
				<form
					className="space-y-2"
					onSubmit={(e) => {
						e.preventDefault();
						void save();
					}}
				>
					<label className="block text-xs text-white/60" htmlFor="owner-whatsapp">
						Your WhatsApp number
					</label>
					<div className="flex gap-2">
						<input
							id="owner-whatsapp"
							type="tel"
							inputMode="tel"
							autoComplete="tel"
							placeholder="98765 43210"
							value={number}
							onChange={(e) => setNumber(e.target.value)}
							className="min-w-0 flex-1 rounded-xl border border-white/15 bg-white/5 px-3 py-2.5 text-sm text-white placeholder:text-white/30"
						/>
						<button type="submit" disabled={busy || number.replace(/\D/g, '').length < 10} className="rounded-xl bg-[#25d366] px-4 text-sm font-semibold text-[#03170a] disabled:opacity-50">
							{busy ? 'Saving…' : 'Save'}
						</button>
					</div>
					{error && <p className="text-xs text-red-300">{error}</p>}
				</form>
			) : data?.verified ? (
				<div className="space-y-3">
					<p className="flex items-center gap-2 text-sm text-[#86efac]">
						<CheckCircleIcon className="size-4" weight="fill" /> Linked to {pretty(data.number ?? '')}
					</p>
					{data.chatLink && (
						<a href={data.chatLink} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-full bg-[#25d366] px-5 py-2.5 text-sm font-semibold text-[#03170a]">
							<WhatsappLogoIcon className="size-4" weight="fill" /> Open chat with your team
						</a>
					)}
					{data.teamNumber && <p className="text-xs text-white/50">Your team's number: {data.teamNumber}. Save it in your contacts as AlwaysBro.</p>}
				</div>
			) : (
				<div className="space-y-3">
					<p className="text-sm text-white/75">
						Number saved: <span className="font-medium text-white">{pretty(data?.number ?? '')}</span>
					</p>
					{data?.available && data.chatLink ? (
						<>
							<a href={data.chatLink} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-full bg-[#25d366] px-5 py-2.5 text-sm font-semibold text-[#03170a]">
								<WhatsappLogoIcon className="size-4" weight="fill" /> Chat on WhatsApp
							</a>
							<p className="text-xs leading-relaxed text-white/55">Tap the button and press send on the ready message. That links your number, and you can start talking to your team straight away.</p>
						</>
					) : (
						<p className="text-xs leading-relaxed text-white/55">We are switching on the team's WhatsApp line. Your number is saved, and we will show the chat button here as soon as it is ready.</p>
					)}
				</div>
			)}

			{data?.number && !editing && (
				<div className="flex gap-4 text-xs text-white/50">
					<button type="button" onClick={() => setEditing(true)} className="hover:text-white">
						Change number
					</button>
					<button type="button" onClick={() => void remove()} disabled={busy} className="hover:text-white">
						Remove
					</button>
				</div>
			)}
		</div>
	);
}

/**
 * After sign-up: saves the number typed in the sign-up form and shows how to start chatting.
 * People who signed up another way are invited once to add their number.
 */
export function WhatsAppOnboarding() {
	const { user } = useAuth();
	const [open, setOpen] = useState(false);
	const [data, setData] = useState<OwnerWhatsAppData | null>(null);

	useEffect(() => {
		if (!user?.id) return;
		let live = true;
		const key = `${ASKED_PREFIX}${user.id}`;
		const stashed = takeStash();
		const run = async () => {
			if (stashed) {
				const saved = await apiClient.saveOwnerWhatsApp(stashed).catch(() => null);
				if (live && saved?.data) {
					setData(saved.data);
					setOpen(true);
				}
				return;
			}
			let asked = false;
			try {
				asked = localStorage.getItem(key) === '1';
			} catch {
				asked = true;
			}
			if (asked) return;
			const current = await apiClient.getOwnerWhatsApp().catch(() => null);
			if (!live || !current?.data || current.data.number) return;
			setData(current.data);
			setOpen(true);
		};
		const timer = window.setTimeout(() => void run(), 1500);
		return () => {
			live = false;
			window.clearTimeout(timer);
		};
	}, [user?.id]);

	const close = () => {
		setOpen(false);
		try {
			if (user?.id) localStorage.setItem(`${ASKED_PREFIX}${user.id}`, '1');
		} catch {
			// the invitation may then show once more
		}
	};

	if (!open) return null;
	return createPortal(
		<div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm" onClick={close}>
			<div className="relative w-full max-w-md rounded-3xl border border-white/10 bg-[#0b0b14] p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
				<button type="button" onClick={close} aria-label="Close" className="absolute right-4 top-4 rounded-full p-1 text-white/50 hover:text-white">
					<XIcon className="size-5" />
				</button>
				<WhatsAppCard initial={data} onChange={setData} />
				<button type="button" onClick={close} className="mt-5 w-full rounded-full border border-white/15 py-2.5 text-sm text-white/70 hover:bg-white/5">
					{data?.number ? 'Done' : 'Maybe later'}
				</button>
			</div>
		</div>,
		document.body,
	);
}
