import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { MicrophoneIcon, XIcon } from '@phosphor-icons/react';
import { toast } from 'sonner';
import { watchHeadsets } from '@/lib/audio-devices';
import { canListen, useListen } from '@/lib/voice';

type Field = HTMLInputElement | HTMLTextAreaElement | HTMLElement;

const TEXT_TYPES = new Set(['', 'text', 'search', 'url']);
const MIN_WIDTH = 140;
/** The language chosen for Bob also guides typing by voice; Auto lets the speech service detect it. */
const LANG_KEY = 'alwaysbro-voice-lang';

/** A friendly line for each way listening can end without words. Empty when nothing needs saying. */
export function listenErrorMessage(reason: string): string {
	switch (reason) {
		case 'aborted':
			return '';
		case 'not-allowed':
			return 'Allow the microphone in your browser to use your voice.';
		case 'no-speech':
			return 'I did not hear anything. Tap the mic and speak when you are ready.';
		case 'unsupported':
			return 'This browser cannot use the microphone. Try Chrome, Edge or Safari.';
		default:
			return 'I could not hear that clearly. Please try again.';
	}
}

function isEligible(el: Element | null): el is Field {
	if (!(el instanceof HTMLElement)) return false;
	if (el.closest('[data-voice="off"]')) return false;
	// Fields that already have their own microphone keep it.
	let parent: HTMLElement | null = el.parentElement;
	for (let i = 0; i < 3 && parent; i += 1, parent = parent.parentElement) {
		if (parent.querySelector('[data-voice-own]')) return false;
	}
	if (el instanceof HTMLTextAreaElement) return !el.readOnly && !el.disabled;
	if (el instanceof HTMLInputElement) {
		if (el.readOnly || el.disabled || el.autocomplete === 'one-time-code') return false;
		return TEXT_TYPES.has((el.getAttribute('type') ?? '').toLowerCase());
	}
	return el.isContentEditable;
}

/** Puts spoken words at the cursor, the way typing would, so the page's own handlers see the change. */
function insertText(el: Field, spoken: string): void {
	if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
		const value = el.value;
		const start = el.selectionStart ?? value.length;
		const end = el.selectionEnd ?? value.length;
		const before = value.slice(0, start);
		const after = value.slice(end);
		const lead = before && !/\s$/.test(before) ? ' ' : '';
		const trail = after && !/^\s/.test(after) ? ' ' : '';
		const next = `${before}${lead}${spoken}${trail}${after}`;
		const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
		Object.getOwnPropertyDescriptor(proto, 'value')?.set?.call(el, next);
		el.dispatchEvent(new Event('input', { bubbles: true }));
		const caret = before.length + lead.length + spoken.length;
		el.focus();
		el.setSelectionRange(caret, caret);
		return;
	}
	el.focus();
	document.execCommand('insertText', false, spoken);
}

const chosenLang = (): string => {
	try {
		const value = localStorage.getItem(LANG_KEY) ?? '';
		return value === 'auto' ? '' : value;
	} catch {
		return '';
	}
};

/**
 * Typing by voice everywhere: a small Speak chip appears on whichever text box is in use.
 * It listens patiently, writes the words where the cursor is, and switches to a headset when one connects.
 */
export function VoiceTyping() {
	const [field, setField] = useState<Field | null>(null);
	const [rect, setRect] = useState<DOMRect | null>(null);
	const { listening, phase, level, listen, finish, cancel } = useListen();
	const target = useRef<Field | null>(null);
	const busy = useRef(false);
	busy.current = listening;

	useEffect(() => watchHeadsets((name) => toast.success(`${name} connected. AlwaysBro will use it for voice.`)), []);

	const place = useCallback(() => {
		const el = target.current;
		setRect(el && el.isConnected ? el.getBoundingClientRect() : null);
	}, []);

	useEffect(() => {
		if (!canListen()) return;
		const onFocus = (event: FocusEvent) => {
			const el = event.target as Element | null;
			if (busy.current) return;
			if (isEligible(el) && el.getBoundingClientRect().width >= MIN_WIDTH) {
				target.current = el;
				setField(el);
				setRect(el.getBoundingClientRect());
			}
		};
		const onBlur = () => {
			window.setTimeout(() => {
				if (busy.current) return;
				if (target.current && document.activeElement !== target.current) {
					target.current = null;
					setField(null);
				}
			}, 150);
		};
		document.addEventListener('focusin', onFocus);
		document.addEventListener('focusout', onBlur);
		return () => {
			document.removeEventListener('focusin', onFocus);
			document.removeEventListener('focusout', onBlur);
		};
	}, []);

	useEffect(() => {
		if (!field) return;
		const resize = new ResizeObserver(place);
		resize.observe(field);
		window.addEventListener('scroll', place, true);
		window.addEventListener('resize', place);
		return () => {
			resize.disconnect();
			window.removeEventListener('scroll', place, true);
			window.removeEventListener('resize', place);
		};
	}, [field, place]);

	const start = async () => {
		const el = target.current;
		if (!el) return;
		try {
			const words = await listen(chosenLang());
			if (el.isConnected) insertText(el, words);
		} catch (error) {
			const message = listenErrorMessage(error instanceof Error ? error.message : '');
			if (message) toast.message(message);
			el.focus();
		}
	};

	if (!field || !rect || rect.width === 0) return null;
	const top = Math.max(4, rect.top - 13);
	const right = Math.max(4, window.innerWidth - rect.right + 10);
	const keepFocus = (e: React.PointerEvent) => e.preventDefault();

	return createPortal(
		<div className="pointer-events-none fixed z-[95]" style={{ top, right }}>
			{listening ? (
				<div className="pointer-events-auto flex items-center gap-2 rounded-full border border-[#8bf0c4]/50 bg-[#07080b] py-1 pr-1 pl-3 text-[11px] text-white shadow-lg" onPointerDown={keepFocus}>
					<span className="flex h-3.5 items-end gap-[2px]" aria-hidden>
						{[0.6, 1, 0.75, 0.9].map((k, i) => (
							<span key={i} className="w-[3px] rounded-full bg-[#8bf0c4] transition-[height] duration-75" style={{ height: `${Math.max(3, Math.min(14, level * 14 * k + 3))}px` }} />
						))}
					</span>
					<span>{phase === 'working' ? 'Writing it down…' : phase === 'hearing' ? 'Listening… take your time' : 'Speak now…'}</span>
					{phase !== 'working' && (
						<button type="button" onClick={finish} className="rounded-full bg-[#8bf0c4] px-2.5 py-1 font-medium text-black">
							Done
						</button>
					)}
					<button type="button" onClick={cancel} aria-label="Stop listening" className="rounded-full p-1 text-white/60 hover:text-white">
						<XIcon className="size-3.5" />
					</button>
				</div>
			) : (
				<button
					type="button"
					onPointerDown={keepFocus}
					onClick={() => void start()}
					aria-label="Speak instead of typing"
					title="Speak instead of typing"
					className="pointer-events-auto flex items-center gap-1 rounded-full border border-[#8bf0c4]/60 bg-[#07080b] px-2.5 py-1 text-[11px] font-medium text-white shadow-md transition-transform hover:scale-105"
				>
					<MicrophoneIcon className="size-3.5 text-[#8bf0c4]" weight="fill" />
					Speak
				</button>
			)}
		</div>,
		document.body,
	);
}
