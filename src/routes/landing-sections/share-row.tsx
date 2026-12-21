import { useState } from 'react';
import { Check, Link2, Share2 } from 'lucide-react';

const SHARE_URL = 'https://alwaysbro.com/';
const SHARE_TEXT = 'Found this: eight AI teammates who build your website, get your domain, run your ads, answer your customers, design your logo and make your GST bills. Free for the first 1,000 users.';

/** WhatsApp first (where our customers talk), then the phone's own share sheet, then copy link. */
export function ShareRow({ className = '' }: { className?: string }) {
	const [copied, setCopied] = useState(false);
	const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

	const copy = async () => {
		try {
			await navigator.clipboard.writeText(SHARE_URL);
			setCopied(true);
			window.setTimeout(() => setCopied(false), 2000);
		} catch {
			window.prompt('Copy this link', SHARE_URL);
		}
	};

	const nativeShare = async () => {
		try {
			await navigator.share({ title: 'AlwaysBro', text: SHARE_TEXT, url: SHARE_URL });
		} catch {
			// closing the share sheet is not an error
		}
	};

	return (
		<div className={`flex flex-wrap items-center justify-center gap-2 ${className}`}>
			<span className="text-sm text-white/50">Know someone who needs this?</span>
			<a
				href={`https://wa.me/?text=${encodeURIComponent(`${SHARE_TEXT} ${SHARE_URL}`)}`}
				target="_blank"
				rel="noreferrer"
				className="rounded-full bg-[#25d366] px-4 py-2 text-sm font-medium text-[#03170a] transition-transform hover:scale-[1.03]"
			>
				Send on WhatsApp
			</a>
			{canShare && (
				<button type="button" onClick={() => void nativeShare()} className="inline-flex items-center gap-1.5 rounded-full border border-white/15 px-4 py-2 text-sm text-white/80 hover:text-white">
					<Share2 className="size-4" /> Share
				</button>
			)}
			<button type="button" onClick={() => void copy()} className="inline-flex items-center gap-1.5 rounded-full border border-white/15 px-4 py-2 text-sm text-white/80 hover:text-white">
				{copied ? <Check className="size-4 text-[var(--lp-accent)]" /> : <Link2 className="size-4" />}
				{copied ? 'Copied' : 'Copy link'}
			</button>
		</div>
	);
}
