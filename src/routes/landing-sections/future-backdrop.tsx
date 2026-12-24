/** Fixed futuristic backdrop: a faint perspective grid and slow colour glows. */
export function FutureBackdrop() {
	return (
		<div className="pointer-events-none fixed inset-0 -z-0 overflow-hidden" aria-hidden>
			<div
				className="absolute inset-0 opacity-[0.07]"
				style={{
					backgroundImage: 'linear-gradient(var(--lp-grid) 1px, transparent 1px), linear-gradient(90deg, var(--lp-grid) 1px, transparent 1px)',
					backgroundSize: '56px 56px',
					maskImage: 'radial-gradient(ellipse at 50% 30%, black 20%, transparent 75%)',
					WebkitMaskImage: 'radial-gradient(ellipse at 50% 30%, black 20%, transparent 75%)',
				}}
			/>
			<div className="absolute -left-40 top-[10%] size-[36rem] rounded-full bg-[var(--lp-glow-a)] opacity-[0.16] blur-[120px] transition-colors duration-700" />
			<div className="absolute -right-40 top-[45%] size-[34rem] rounded-full bg-[var(--lp-glow-b)] opacity-[0.14] blur-[120px] transition-colors duration-700" />
			<div className="absolute bottom-[-10%] left-[30%] size-[30rem] rounded-full bg-[var(--lp-glow-c)] opacity-[0.12] blur-[120px] transition-colors duration-700" />
		</div>
	);
}
