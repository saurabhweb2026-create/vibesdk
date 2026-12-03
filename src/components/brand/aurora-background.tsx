import { useEffect } from 'react';
import { useAuth } from '@/contexts/auth-context';
import { apiClient } from '@/lib/api-client';
import { MandalaField } from './mandala-field';
import { setActiveSkin, useActiveSkin } from '@/lib/skins';
import { useTheme } from '@/contexts/theme-context';

/** The slowly turning rangoli behind the whole app. The base colour follows the chosen look. */
export function AuroraBackground() {
	const skin = useActiveSkin();
	const { user } = useAuth();
	const { resolvedTheme } = useTheme();

	useEffect(() => {
		const root = document.documentElement;
		root.dataset.skin = skin.id;
		root.dataset.motion = skin.motion;
		root.style.setProperty('--skin-base', skin.base);
		root.style.setProperty('--skin-a', skin.blobs[0]);
		root.style.setProperty('--skin-b', skin.blobs[1]);
		root.style.setProperty('--skin-c', skin.blobs[2]);
	}, [skin]);

	useEffect(() => {
		if (!user) return;
		let cancelled = false;
		apiClient
			.getSkins()
			.then((res) => {
				if (!cancelled && res.data) setActiveSkin(res.data.active);
			})
			.catch(() => undefined);
		return () => {
			cancelled = true;
		};
	}, [user]);

	return (
		<div aria-hidden className="aurora">
			{resolvedTheme === 'dark' && <MandalaField anchor={0.5} intensity={0.55} maxRadius={230} />}
		</div>
	);
}
