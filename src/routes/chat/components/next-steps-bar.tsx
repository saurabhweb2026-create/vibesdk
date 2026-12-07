import { useState } from 'react';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { X } from 'lucide-react';

const DISMISS_PREFIX = 'alwaysbro:next-steps:';

async function sharePreview(url: string): Promise<void> {
	try {
		if (navigator.share) {
			await navigator.share({ title: 'My new website', url });
			return;
		}
		await navigator.clipboard.writeText(url);
		toast.success('Link copied. Send it to a friend.');
	} catch {
		// the person closed the share sheet
	}
}

/** Suggests the next useful move once a website preview is showing. */
export function NextStepsBar({ previewUrl }: { previewUrl: string }) {
	const key = `${DISMISS_PREFIX}${previewUrl}`;
	const [hidden, setHidden] = useState(() => {
		try {
			return sessionStorage.getItem(key) === '1';
		} catch {
			return false;
		}
	});
	if (hidden) return null;

	const dismiss = () => {
		try {
			sessionStorage.setItem(key, '1');
		} catch {
			// hiding for this view is enough
		}
		setHidden(true);
	};
	const chip = 'rounded-full border border-kumo-line bg-kumo-base px-3 py-1.5 text-xs font-medium text-kumo-strong hover:bg-kumo-tint';

	return (
		<div className="flex flex-wrap items-center gap-2 border-t border-kumo-line bg-kumo-elevated px-3 py-2">
			<span className="text-xs text-kumo-subtle">What next?</span>
			<button type="button" className={chip} onClick={() => void sharePreview(previewUrl)}>Share this website</button>
			<Link to="/jack" className={chip}>Add Maria to answer visitors</Link>
			<Link to="/john" className={chip}>Make a post about it</Link>
			<Link to="/anni" className={chip}>Reply on WhatsApp</Link>
			<button type="button" aria-label="Hide suggestions" className="ml-auto text-kumo-subtle hover:text-kumo-strong" onClick={dismiss}>
				<X className="size-4" />
			</button>
		</div>
	);
}
