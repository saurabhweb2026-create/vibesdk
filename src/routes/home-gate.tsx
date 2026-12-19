import { useState } from 'react';
import { useAuth } from '@/contexts/auth-context';
import Home from './home';
import Landing from './landing';
import { AUTO_RUN_KEY, PROMPT_STORAGE_KEY } from '@/lib/themes';

const KEY = 'mt-entered';

function alreadyEntered(): boolean {
	try {
		return sessionStorage.getItem(KEY) === '1';
	} catch {
		return false;
	}
}

/** Opening /?landing shows the public landing page even to a signed-in visitor. */
function wantsLanding(): boolean {
	return new URLSearchParams(window.location.search).has('landing');
}

/** A link like /?build=... (sent on WhatsApp) starts building that request once the owner is in. */
function takeBuildLink(): void {
	const params = new URLSearchParams(window.location.search);
	const brief = params.get('build')?.trim();
	if (!brief) return;
	try {
		sessionStorage.setItem(PROMPT_STORAGE_KEY, brief.slice(0, 2000));
		sessionStorage.setItem(AUTO_RUN_KEY, '1');
	} catch {
		/* the owner can still type the request */
	}
	params.delete('build');
	const rest = params.toString();
	window.history.replaceState(null, '', `${window.location.pathname}${rest ? `?${rest}` : ''}`);
}

if (typeof window !== 'undefined') takeBuildLink();

export default function HomeGate() {
	const { user, isLoading } = useAuth();
	const [entered, setEntered] = useState(alreadyEntered);
	const [previewing, setPreviewing] = useState(wantsLanding);

	if (isLoading) return null;
	if ((user || entered) && !previewing) return <Home />;

	return (
		<Landing
			onEnter={() => {
				try {
					sessionStorage.setItem(KEY, '1');
				} catch {
					/* ignore */
				}
				if (previewing) window.history.replaceState(null, '', window.location.pathname);
				setPreviewing(false);
				setEntered(true);
			}}
		/>
	);
}
