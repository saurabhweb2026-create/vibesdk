import { useState } from 'react';

interface Props {
	src: string;
	className?: string;
	loop?: boolean;
}

/** Plays a rendered reel on its own and offers a download if the browser cannot decode it. */
export function ReelPlayer({ src, className = '', loop = false }: Props) {
	const [failed, setFailed] = useState(false);
	return (
		<div className="flex flex-col items-center gap-2">
			<video
				key={src}
				src={src}
				controls
				playsInline
				muted
				autoPlay
				loop={loop}
				preload="auto"
				onError={() => setFailed(true)}
				className={`rounded-xl border border-white/10 bg-black ${className}`}
			/>
			{failed && (
				<a href={src} download="reel.mp4" className="text-xs text-white/70 underline">
					Your browser could not play this preview. Download the reel instead.
				</a>
			)}
		</div>
	);
}
