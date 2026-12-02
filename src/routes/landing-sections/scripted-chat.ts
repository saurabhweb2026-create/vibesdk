import { useCallback, useEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'framer-motion';

export interface ChatStep {
	/** Label on the quick-reply chip. */
	chip: string;
	/** What the visitor says. */
	ask: string;
	/** What the AI answers, one bubble each. */
	replies: string[];
	/** Quick replies offered afterwards. */
	next: string[];
}

export interface ChatMessage {
	id: number;
	mine: boolean;
	text: string;
}

export interface ScriptedChat {
	log: ChatMessage[];
	chips: string[];
	typing: boolean;
	/** Ids of the steps played so far, in order. */
	done: string[];
	play: (id: string) => void;
	restart: () => void;
}

const REPLY_GAP_MS = 1000;

interface ChatOptions {
	steps: Record<string, ChatStep>;
	start: string[];
	/** Steps played by themselves until the visitor takes over. */
	autoPath: string[];
	onInteract?: () => void;
}

/**
 * Plays a short scripted conversation. It runs by itself so the section never sits still, and
 * hands over the moment the visitor taps a quick reply.
 */
export function useScriptedChat({ steps, start, autoPath, onInteract }: ChatOptions): ScriptedChat {
	const reduce = useReducedMotion();
	const [log, setLog] = useState<ChatMessage[]>([]);
	const [chips, setChips] = useState<string[]>(start);
	const [typing, setTyping] = useState(false);
	const [done, setDone] = useState<string[]>([]);
	const counter = useRef(0);
	const timers = useRef<number[]>([]);
	const busy = useRef(false);
	const auto = useRef(true);

	const clearTimers = useCallback(() => {
		timers.current.forEach((t) => window.clearTimeout(t));
		timers.current = [];
	}, []);

	const later = useCallback((ms: number, fn: () => void) => {
		timers.current.push(window.setTimeout(fn, ms));
	}, []);

	const push = useCallback((mine: boolean, text: string) => {
		counter.current += 1;
		const id = counter.current;
		setLog((l) => [...l, { id, mine, text }]);
	}, []);

	const play = useCallback(
		(id: string) => {
			const step = steps[id];
			if (!step || busy.current) return;
			busy.current = true;
			setChips([]);
			push(true, step.ask);
			setDone((d) => [...d, id]);
			setTyping(true);
			step.replies.forEach((text, i) => {
				later(700 + i * (REPLY_GAP_MS + 500), () => {
					push(false, text);
					setTyping(i < step.replies.length - 1);
				});
			});
			later(700 + step.replies.length * (REPLY_GAP_MS + 500), () => {
				setTyping(false);
				setChips(step.next);
				busy.current = false;
			});
		},
		[steps, push, later],
	);

	const restart = useCallback(() => {
		clearTimers();
		busy.current = false;
		counter.current = 0;
		setLog([]);
		setDone([]);
		setTyping(false);
		setChips(start);
	}, [clearTimers, start]);

	const stepMs = useCallback(
		(id: string) => 900 + 700 + steps[id].replies.length * (REPLY_GAP_MS + 500) + 700,
		[steps],
	);

	useEffect(() => {
		if (reduce) return undefined;
		let cancelled = false;
		const run = (i: number) => {
			if (cancelled || !auto.current) return;
			if (i >= autoPath.length) {
				later(5200, () => {
					if (cancelled || !auto.current) return;
					restart();
					run(0);
				});
				return;
			}
			later(i === 0 ? 1100 : stepMs(autoPath[i - 1]), () => {
				if (cancelled || !auto.current) return;
				play(autoPath[i]);
				run(i + 1);
			});
		};
		run(0);
		return () => {
			cancelled = true;
			clearTimers();
		};
	}, [reduce, autoPath, play, restart, later, stepMs, clearTimers]);

	const playByVisitor = useCallback(
		(id: string) => {
			if (auto.current) {
				auto.current = false;
				onInteract?.();
				clearTimers();
				busy.current = false;
				setTyping(false);
			}
			play(id);
		},
		[play, clearTimers, onInteract],
	);

	const restartByVisitor = useCallback(() => {
		auto.current = false;
		onInteract?.();
		restart();
	}, [restart, onInteract]);

	return { log, chips, typing, done, play: playByVisitor, restart: restartByVisitor };
}
