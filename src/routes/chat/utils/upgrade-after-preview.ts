import { apiClient } from '@/lib/api-client';
import { openUpgrade } from '@/lib/upgrade';

const SHOWN_KEY = 'alwaysbro:upgrade-after-preview';
const DELAY_MS = 2500;

/** Free users see the upgrade window right after their preview appears, once per browser session. */
export async function promptUpgradeAfterPreview(): Promise<void> {
	try {
		if (sessionStorage.getItem(SHOWN_KEY) === '1') return;
		const res = await apiClient.getBillingStatus();
		if (!res.data || res.data.plan !== 'free' || res.data.canLaunch) return;
		sessionStorage.setItem(SHOWN_KEY, '1');
		window.setTimeout(() => openUpgrade({ reason: 'launch' }), DELAY_MS);
	} catch {
		// the preview itself is unaffected when billing cannot be read
	}
}
