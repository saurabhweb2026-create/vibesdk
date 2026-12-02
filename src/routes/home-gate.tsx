import { useState } from 'react';
import { useAuth } from '@/contexts/auth-context';
import Home from './home';
import Landing from './landing';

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
