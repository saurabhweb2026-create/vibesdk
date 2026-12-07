import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { apiClient, type AnniChat, type AnniMessage, type AnniStatus, type MetaStatus } from '@/lib/api-client';
import { CopyButton, INPUT, LockedNotice, PANEL, SitePicker, TroopHeader, useTroopSites } from './troop-shared';

const GREEN = '#22c55e';
const REFRESH_MS = 8000;

function ConnectForm({ sites, selectedId, onSelect, onDone }: { sites: Array<{ id: string; title: string }>; selectedId: string; onSelect: (id: string) => void; onDone: (s: AnniStatus) => void }) {
	const [meta, setMeta] = useState<MetaStatus | null>(null);
	const [number, setNumber] = useState('');
	const [phoneNumberId, setPhoneNumberId] = useState('');
	const [accessToken, setAccessToken] = useState('');
	const [manual, setManual] = useState(false);
	const [busy, setBusy] = useState(false);
	const [note, setNote] = useState('');

	useEffect(() => {
		apiClient.getMetaStatus().then((r) => setMeta(r.data ?? null)).catch(() => undefined);
	}, []);

	const allow = async () => {
		setBusy(true);
		try {
			const res = await apiClient.getMetaConnectUrl('wa');
			if (res.data?.url) {
				window.location.href = res.data.url;
				return;
			}
		} catch {
			// the API client already shows the reason
		}
		setBusy(false);
	};

	const connectByNumber = async () => {
		setBusy(true);
		setNote('');
		try {
			const res = await apiClient.autoConnectAnni(number, selectedId);
			if (res.data) onDone(res.data);
		} catch (error) {
			setNote(error instanceof Error ? error.message : 'Could not connect WhatsApp.');
		}
		setBusy(false);
	};

	const connectManually = async () => {
		setBusy(true);
		try {
			const res = await apiClient.connectAnni({ phoneNumberId, accessToken, appId: selectedId });
			if (res.data) {
				setAccessToken('');
				onDone(res.data);
			}
		} catch {
			// the API client already shows the reason
		}
		setBusy(false);
	};

	const ready = Boolean(meta?.permissionsGranted);
	const steps = [
		{ label: 'Choose the website this number is for', done: Boolean(selectedId) },
		{ label: 'Allow AlwaysBro on your Meta account', done: ready },
		{ label: 'Type your WhatsApp Business number and link it', done: false },
	];
	const current = steps.findIndex((st) => !st.done);

	return (
		<div className={PANEL}>
			<div className="text-sm font-medium text-white">Connect your WhatsApp Business number</div>
			<p className="mt-1 text-[13px] text-white/60">Tell Anni which number your customers message. We find it in your Meta account and link it for you.</p>
			<ol className="mt-3 space-y-1.5 text-[13px]">
				{steps.map((st, i) => (
					<li key={st.label} className={st.done ? 'text-white/45' : i === current ? 'font-medium text-white' : 'text-white/55'}>
						<span className="mr-2 inline-block w-4 text-center">{st.done ? '\u2713' : i + 1}</span>
						{st.label}
					</li>
				))}
			</ol>
			<p className="mt-2 text-[12px] text-white/50">Before you start: Meta usually needs a number that is not in use on the normal WhatsApp or WhatsApp Business phone app. If linking fails, remove the number from that app first.</p>
			<div className="mt-3 space-y-2">
				<SitePicker sites={sites} selectedId={selectedId} onSelect={onSelect} />
				{!ready && meta?.configured !== false && (
					<button type="button" disabled={busy} onClick={() => void allow()} className="rounded-full px-6 py-2.5 text-sm font-medium text-black transition-opacity hover:opacity-90 disabled:opacity-40" style={{ background: GREEN }}>
						Allow ads and WhatsApp on Meta
					</button>
				)}
				{ready && (
					<>
						<input value={number} onChange={(e) => setNumber(e.target.value.replace(/[^\d+ ]/g, ''))} placeholder="WhatsApp business number, e.g. 919876543210" inputMode="tel" className={INPUT} />
						<button type="button" disabled={busy || !selectedId || number.replace(/\D/g, '').length < 10} onClick={() => void connectByNumber()} className="rounded-full px-6 py-2.5 text-sm font-medium text-black transition-opacity hover:opacity-90 disabled:opacity-40" style={{ background: GREEN }}>
							{busy ? 'Linking…' : 'Link this number'}
						</button>
					</>
				)}
				{note && <p className="rounded-xl border border-amber-400/30 bg-amber-500/10 p-3 text-sm text-white/90">{note}</p>}
				<p className="text-[11px] text-white/45">The number must be on the WhatsApp Business Platform (Cloud API) in the Meta account you sign in with.</p>
			</div>
			<button type="button" onClick={() => setManual((m) => !m)} className="mt-3 text-[13px] text-white/50 underline">
				{manual ? 'Hide manual setup' : 'Set up with a token instead'}
			</button>
			{manual && (
				<div className="mt-2 space-y-2">
					<input value={phoneNumberId} onChange={(e) => setPhoneNumberId(e.target.value.replace(/\D/g, ''))} placeholder="Phone number ID" className={INPUT} />
					<input type="password" value={accessToken} onChange={(e) => setAccessToken(e.target.value)} placeholder="Permanent access token" autoComplete="off" className={INPUT} />
					<button type="button" disabled={busy || !selectedId || !phoneNumberId || accessToken.length < 20} onClick={() => void connectManually()} className="rounded-full border border-white/25 px-5 py-2 text-sm text-white disabled:opacity-40">
						Connect with token
					</button>
				</div>
			)}
		</div>
	);
}

function Thread({ chat, onSent }: { chat: AnniChat; onSent: () => void }) {
	const [messages, setMessages] = useState<AnniMessage[]>([]);
	const [text, setText] = useState('');
	const [busy, setBusy] = useState(false);
	const end = useRef<HTMLDivElement>(null);

	const load = useCallback(async () => {
		const res = await apiClient.getAnniChat(chat.id).catch(() => null);
		if (res?.data) setMessages(res.data.messages);
	}, [chat.id]);

	useEffect(() => {
		void load();
		const timer = window.setInterval(() => void load(), REFRESH_MS);
		return () => window.clearInterval(timer);
	}, [load]);
	useEffect(() => {
		end.current?.scrollIntoView({ block: 'nearest' });
	}, [messages]);

	const send = async () => {
		if (!text.trim() || busy) return;
		setBusy(true);
		try {
			await apiClient.replyAnniChat(chat.id, text);
			setText('');
			await load();
			onSent();
		} catch {
			toast.error('WhatsApp only lets you reply within 24 hours of the customer\'s last message.');
		}
		setBusy(false);
	};

	return (
		<div className="flex h-[420px] flex-col">
			<div className="flex-1 space-y-2 overflow-y-auto p-3">
				{messages.map((m) => (
					<div key={m.id} className={`max-w-[85%] whitespace-pre-wrap rounded-xl px-3 py-2 text-sm ${m.from === 'customer' ? 'bg-white/10 text-white' : 'ml-auto text-black'}`} style={m.from === 'customer' ? undefined : { background: m.from === 'anni' ? GREEN : '#fff' }}>
						{m.body}
						{m.from !== 'customer' && <div className="mt-1 text-[10px] opacity-60">{m.from === 'anni' ? 'Anni' : 'You'}</div>}
					</div>
				))}
				<div ref={end} />
			</div>
			<form
				className="flex gap-2 border-t border-white/10 p-3"
				onSubmit={(e) => {
					e.preventDefault();
					void send();
				}}
			>
				<input value={text} onChange={(e) => setText(e.target.value)} placeholder="Reply yourself (Anni stays quiet for you)" maxLength={1500} className={`${INPUT} min-w-0 flex-1`} />
				<button type="submit" disabled={busy || !text.trim()} className="rounded-full bg-white px-4 py-2 text-sm font-medium text-black disabled:opacity-40">Send</button>
			</form>
		</div>
	);
}

export default function AnniPage() {
	const { data, error, sites, selectedId, select } = useTroopSites();
	const [status, setStatus] = useState<AnniStatus | null>(null);
	const [openId, setOpenId] = useState('');

	const refresh = useCallback(async () => {
		const res = await apiClient.getAnniStatus().catch(() => null);
		if (res?.data) setStatus(res.data);
	}, []);

	const allowed = Boolean(data?.access.anni);
	useEffect(() => {
		if (!allowed) return;
		void refresh();
		const timer = window.setInterval(() => void refresh(), REFRESH_MS);
		return () => window.clearInterval(timer);
	}, [allowed, refresh]);

	const toggle = async () => {
		if (!status) return;
		await apiClient.setAnniAutoReply(!status.autoReply).catch(() => null);
		await refresh();
	};
	const unlink = async () => {
		if (!window.confirm('Disconnect WhatsApp? Chat history stays saved.')) return;
		await apiClient.disconnectAnni().catch(() => null);
		setOpenId('');
		await refresh();
	};

	const open = status?.chats.find((c) => c.id === openId) ?? null;

	return (
		<div data-mode="dark" className="mx-3 my-5 max-w-5xl rounded-[2rem] bg-[#0b0b0d] px-5 py-10 text-white sm:mx-auto sm:my-8 sm:px-10">
			<title>Anni - AlwaysBro</title>
			<TroopHeader person="anni" name="Anni" color={GREEN} role="WhatsApp" line="I answer the customers who message you from your ads, day and night." />
			{error && <div className={PANEL}>{error}</div>}
			{data && !allowed && <LockedNotice agent="Anni" />}
			{allowed && status && !status.connected && <ConnectForm sites={sites} selectedId={selectedId} onSelect={select} onDone={setStatus} />}
			{allowed && status?.connected && (
				<div className="space-y-4">
					<div className={PANEL}>
						<div className="flex flex-wrap items-center justify-between gap-3">
							<div>
								<div className="text-sm font-medium text-white">WhatsApp {status.displayNumber ?? 'connected'}</div>
								<div className="text-[13px] text-white/55">{status.autoReply ? 'Anni replies to every customer automatically.' : 'Auto-reply is off. Customers wait for you.'}</div>
							</div>
							<div className="flex items-center gap-3 text-sm">
								<button type="button" onClick={() => void toggle()} className="rounded-full border border-white/25 px-4 py-1.5 text-white">{status.autoReply ? 'Turn off auto-reply' : 'Turn on auto-reply'}</button>
								<button type="button" onClick={() => void unlink()} className="text-white/60 underline">Disconnect</button>
							</div>
						</div>
						<details className="mt-3 border-t border-white/10 pt-3 text-[13px] text-white/60"><summary className="cursor-pointer">Webhook details, only needed for a manual setup</summary><div className="mt-2 grid gap-2">
							<div className="flex items-center justify-between gap-2"><span className="truncate">Webhook URL: {status.webhookUrl}</span><CopyButton text={status.webhookUrl} label="Webhook URL copied" /></div>
							{status.verifyToken && <div className="flex items-center justify-between gap-2"><span className="truncate">Verify token: {status.verifyToken}</span><CopyButton text={status.verifyToken} label="Verify token copied" /></div>}
							<div>Paste both in WhatsApp, Configuration, then subscribe to the "messages" field.</div>
						</div></details>
					</div>
					<div className={`${PANEL} p-0`}>
						{status.chats.length === 0 ? (
							<div className="p-5 text-sm text-white/60">No chats yet. When a customer taps your ad or messages your number, the chat appears here.</div>
						) : (
							<div className="grid sm:grid-cols-[240px_1fr]">
								<div className="max-h-[420px] overflow-y-auto border-white/10 sm:border-r">
									{status.chats.map((c) => (
										<button key={c.id} type="button" onClick={() => setOpenId(c.id)} className={`block w-full border-b border-white/5 px-4 py-3 text-left ${c.id === openId ? 'bg-white/10' : 'hover:bg-white/5'}`}>
											<div className="flex items-center justify-between gap-2 text-sm text-white">
												<span className="truncate">{c.name}</span>
												{c.unread > 0 && <span className="rounded-full px-1.5 text-[10px] font-semibold text-black" style={{ background: GREEN }}>{c.unread}</span>}
											</div>
											<div className="truncate text-[13px] text-white/55">{c.lastMessage}</div>
											<div className="mt-1 flex gap-2 text-[10px]">
												{c.source === 'ad' && <span style={{ color: GREEN }}>From ad</span>}
												{c.needsHuman && <span className="text-amber-400">Needs you</span>}
											</div>
										</button>
									))}
								</div>
								{open ? <Thread key={open.id} chat={open} onSent={() => void refresh()} /> : <div className="hidden p-5 text-sm text-white/50 sm:block">Pick a chat to read it.</div>}
							</div>
						)}
					</div>
				</div>
			)}
		</div>
	);
}
