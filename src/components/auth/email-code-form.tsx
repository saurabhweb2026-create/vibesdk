import { useEffect, useState } from 'react';
import { Input } from '@cloudflare/kumo';
import { useAuth } from '@/contexts/auth-context';
import { OrangeButton } from '../shared/OrangeButton';
import { stashWhatsApp } from '../whatsapp-link';

const RESEND_SECONDS = 45;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Sign in with a 6-digit code emailed to the person. No password. */
export function EmailCodeForm() {
	const { requestEmailCode, loginWithEmailCode, clearError } = useAuth();
	const [step, setStep] = useState<'email' | 'code'>('email');
	const [email, setEmail] = useState('');
	const [whatsapp, setWhatsapp] = useState('');
	const [code, setCode] = useState('');
	const [busy, setBusy] = useState(false);
	const [fieldError, setFieldError] = useState<string | null>(null);
	const [wait, setWait] = useState(0);

	useEffect(() => {
		if (wait <= 0) return;
		const timer = window.setTimeout(() => setWait((s) => s - 1), 1000);
		return () => window.clearTimeout(timer);
	}, [wait]);

	const sendCode = async () => {
		if (!EMAIL_PATTERN.test(email.trim())) {
			setFieldError('Enter a valid email address');
			return;
		}
		if (whatsapp.trim() && whatsapp.replace(/\D/g, '').length < 10) {
			setFieldError('Enter a 10-digit WhatsApp number, or leave it empty');
			return;
		}
		setFieldError(null);
		stashWhatsApp(whatsapp);
		setBusy(true);
		try {
			await requestEmailCode(email.trim());
			setStep('code');
			setCode('');
			setWait(RESEND_SECONDS);
		} catch {
			// The message is shown by the dialog's error banner.
		} finally {
			setBusy(false);
		}
	};

	const submitCode = async () => {
		if (!/^\d{6}$/.test(code.trim())) {
			setFieldError('Enter the 6-digit code');
			return;
		}
		setFieldError(null);
		setBusy(true);
		try {
			await loginWithEmailCode(email.trim(), code.trim());
		} catch {
			// The message is shown by the dialog's error banner.
		} finally {
			setBusy(false);
		}
	};

	const onSubmit = (e: React.FormEvent) => {
		e.preventDefault();
		void (step === 'email' ? sendCode() : submitCode());
	};

	const changeEmail = () => {
		clearError();
		setFieldError(null);
		setStep('email');
	};

	return (
		<form onSubmit={onSubmit} className="flex w-full flex-col gap-3">
			{step === 'email' ? (
				<div className="w-full min-w-0 [&_input]:w-full [&_[data-slot=field]]:gap-1.5">
					<Input
						label="Email address"
						type="email"
						placeholder="you@example.com"
						value={email}
						onChange={(e) => setEmail(e.target.value)}
						error={fieldError ?? undefined}
						disabled={busy}
						autoComplete="email"
						className="w-full"
					/>
					<label htmlFor="signup-whatsapp" className="mt-3 block text-sm font-medium text-kumo-default">
						WhatsApp number <span className="font-normal text-kumo-subtle">(optional)</span>
					</label>
					<input
						id="signup-whatsapp"
						type="tel"
						inputMode="tel"
						autoComplete="tel"
						placeholder="98765 43210"
						value={whatsapp}
						onChange={(e) => setWhatsapp(e.target.value)}
						disabled={busy}
						className="mt-1.5 w-full rounded-lg border border-kumo-line bg-kumo-base px-3 py-2 text-sm text-kumo-default placeholder:text-kumo-subtle"
					/>
					<p className="mt-1.5 text-xs leading-relaxed text-kumo-subtle">
						Talk to your team on WhatsApp: send a text or voice note to change your website, make posts or ask anything.
					</p>
				</div>
			) : (
				<>
					<p className="text-sm text-kumo-subtle">
						We sent a 6-digit code to{' '}
						<span className="font-medium text-kumo-default">{email.trim()}</span>.
						It works for 10 minutes.
					</p>
					<div className="w-full min-w-0 [&_input]:w-full [&_[data-slot=field]]:gap-1.5">
						<Input
							label="6-digit code"
							type="text"
							inputMode="numeric"
							placeholder="123456"
							maxLength={6}
							value={code}
							onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
							error={fieldError ?? undefined}
							disabled={busy}
							autoComplete="one-time-code"
							className="w-full"
						/>
					</div>
				</>
			)}

			<OrangeButton type="submit" disabled={busy} className="w-full justify-center">
				{busy
					? step === 'email'
						? 'Sending code...'
						: 'Signing in...'
					: step === 'email'
						? 'Email me a code'
						: 'Sign in'}
			</OrangeButton>

			{step === 'code' && (
				<div className="flex items-center justify-between text-sm text-kumo-subtle">
					<button type="button" onClick={changeEmail} className="hover:text-kumo-default transition-colors">
						Use a different email
					</button>
					<button
						type="button"
						onClick={() => void sendCode()}
						disabled={busy || wait > 0}
						className="hover:text-kumo-default transition-colors disabled:opacity-50"
					>
						{wait > 0 ? `Resend in ${wait}s` : 'Resend code'}
					</button>
				</div>
			)}
		</form>
	);
}
