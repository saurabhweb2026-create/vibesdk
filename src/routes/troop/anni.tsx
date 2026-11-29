import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { apiClient, type AnniChat, type AnniMessage, type AnniStatus } from '@/lib/api-client';
import { CopyButton, INPUT, LockedNotice, PANEL, SitePicker, TroopHeader, useTroopSites } from './troop-shared';

const GREEN = '#22c55e';
const REFRESH_MS = 8000;

function ConnectForm({ sites, selectedId, onSelect, onDone }: { sites: Array<{ id: string; title: string }>; selectedId: string; onSelect: (id: string) => void; onDone: (s: AnniStatus) => void }) {
	const [phoneNumberId, setPhoneNumberId] = useState('');
	const [accessToken, setAccessToken] = useState('');
	const [busy, setBusy] = useState(false);

	const submit = async () => {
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

	return (
		<div className={PANEL}>
			<div className="text-sm font-medium text-white">Connect your WhatsApp Business number</div>
			<ol className="mt-2 list-decimal space-y-1 pl-5 text-xs text-white/60">
				<li>In Meta for Developers, open your app, then WhatsApp, then API Setup.</li>
				<li>Copy the Phone number ID and a permanent access token (System User token) and paste them below.</li>
				<li>Press Connect. You will then get a webhook address and verify token to paste into WhatsApp, Configuration.</li>
			</ol>
			<div className="mt-3 space-y-2">
				<SitePicker sites={sites} selectedId={selectedId} onSelect={onSelect} />
				<input value={phoneNumberId} onChange={(e) => setPhoneNumberId(e.target.value.replace(/\D/g, ''))} placeholder="Phone number ID" className={INPUT} />
				<input type="password" value={accessToken} onChange={(e) => setAccessToken(e.target.value)} placeholder="Permanent access token" autoComplete="off" className={INPUT} />
				<button type="button" disabled={busy || !selectedId || !phoneNumberId || accessToken.length < 20} onClick={() => void submit()} className="rounded-full px-5 py-2 text-sm font-semibold text-black disabled:opacity-40" style={{ background: GREEN }}>
					{busy ? 'Checking…' : 'Connect'}
				</button>
			</div>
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
				<button type="submit" disabled={busy || !text.trim()} className="rounded-full bg-white px-4 py-2 text-sm font-semibold text-black disabled:opacity-40">Send</button>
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

	const allowed = Boolean(data && (data.access.louie || data.access.jack));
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
		<div className="mx-auto max-w-3xl px-5 py-8 text-white">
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
								<div className="text-xs text-white/55">{status.autoReply ? 'Anni replies to every customer automatically.' : 'Auto-reply is off. Customers wait for you.'}</div>
							</div>
							<div className="flex items-center gap-3 text-sm">
								<button type="button" onClick={() => void toggle()} className="rounded-full border border-white/25 px-4 py-1.5 text-white">{status.autoReply ? 'Turn off auto-reply' : 'Turn on auto-reply'}</button>
								<button type="button" onClick={() => void unlink()} className="text-white/60 underline">Disconnect</button>
							</div>
						</div>
						<div className="mt-3 grid gap-2 border-t border-white/10 pt-3 text-xs text-white/60">
							<div className="flex items-center justify-between gap-2"><span className="truncate">Webhook URL: {status.webhookUrl}</span><CopyButton text={status.webhookUrl} label="Webhook URL copied" /></div>
							{status.verifyToken && <div className="flex items-center justify-between gap-2"><span className="truncate">Verify token: {status.verifyToken}</span><CopyButton text={status.verifyToken} label="Verify token copied" /></div>}
							<div>Paste both in WhatsApp, Configuration, then subscribe to the "messages" field.</div>
						</div>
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
											<div className="truncate text-xs text-white/55">{c.lastMessage}</div>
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
