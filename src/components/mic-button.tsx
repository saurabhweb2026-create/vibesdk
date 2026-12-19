import { MicrophoneIcon, StopIcon } from '@phosphor-icons/react';
import { toast } from 'sonner';
import { canListen, useListen } from '@/lib/voice';
import { listenErrorMessage } from '@/components/voice-typing';

/**
 * A microphone for the field next to it. One tap to start; it waits while you think and stops after you finish.
 * Tap again to stop early.
 */
export function MicButton({ onText, className = '' }: { onText: (text: string) => void; className?: string }) {
	const { listening, phase, level, listen, finish } = useListen();
	if (!canListen()) return null;

	const press = async () => {
		if (listening) {
			finish();
			return;
		}
		try {
			onText(await listen());
		} catch (error) {
			const message = listenErrorMessage(error instanceof Error ? error.message : '');
			if (message) toast.message(message);
		}
	};

	return (
		<button
			type="button"
			data-voice-own
			onClick={press}
			aria-label={listening ? 'Done speaking' : 'Speak'}
			title={phase === 'working' ? 'Writing down what you said' : listening ? 'Listening. Tap when you are done.' : 'Speak instead of typing'}
			className={`relative flex size-9 shrink-0 items-center justify-center rounded-full border border-white/15 text-white/80 transition-colors hover:bg-white/10 ${className}`}
		>
			{listening && <span className="absolute inset-0 rounded-full bg-[#8bf0c4]/40 transition-transform" style={{ transform: `scale(${1 + level * 0.6})` }} />}
			{phase === 'working' ? (
				<span className="relative size-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
			) : listening ? (
				<StopIcon className="relative size-4" weight="fill" />
			) : (
				<MicrophoneIcon className="relative size-4" />
			)}
		</button>
	);
}
