import { SilkField } from '@/components/brand/silk-field';
import { AUTO_RUN_KEY, PROMPT_STORAGE_KEY, THEMES, THEME_STORAGE_KEY } from '@/lib/themes';
import { useCallback, useRef, useState, useEffect, useMemo } from 'react';
import { ArrowUpRight, Loader2 } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router';
import { useAuth } from '@/contexts/auth-context';
import {
	ProjectModeSelector,
	type ProjectModeOption,
} from '../components/project-mode-selector';
import {
	MAX_AGENT_QUERY_LENGTH,
	type ProjectType,
	type BehaviorType,
} from '@/api-types';
import { useFeature } from '@/features';
import { useAuthGuard } from '../hooks/useAuthGuard';
import { usePaginatedApps } from '@/hooks/use-paginated-apps';
import { AnimatePresence, LayoutGroup, motion } from 'framer-motion';
import { AppCard } from '@/components/shared/AppCard';
import { SidekickRow, ThemeChips } from './home-sections/home-playground';
import { TodayCard } from './home-sections/today-card';
import { LinkButton, cn } from '@cloudflare/kumo';
import { useImageUpload } from '@/hooks/use-image-upload';
import { useDragDrop } from '@/hooks/use-drag-drop';
import { useOwnerMaterial } from '@/components/material-tray';
import { withMaterial } from '@/lib/owner-material';
import { toast } from 'sonner';
import { useLimitsContext } from '@/contexts/limits-context';
import { checkCanSendPrompt } from '@/utils/usage-limit-checker';
import { PromptBox } from '@/components/prompt-box';
import { InfoIcon, PaperPlaneTiltIcon } from '@phosphor-icons/react';
import { startCloudflareConnect } from '@/lib/cloudflare-connect';



/** A theme picked on the landing page becomes the first words of the builder prompt, once. */
function takeAutoRun(): boolean {
	try {
		const flagged = sessionStorage.getItem(AUTO_RUN_KEY) === '1';
		sessionStorage.removeItem(AUTO_RUN_KEY);
		return flagged;
	} catch {
		return false;
	}
}

function takeThemePrompt(): string {
	try {
		const typed = sessionStorage.getItem(PROMPT_STORAGE_KEY);
		if (typed) {
			sessionStorage.removeItem(PROMPT_STORAGE_KEY);
			return typed;
		}
		const id = sessionStorage.getItem(THEME_STORAGE_KEY);
		if (!id) return '';
		sessionStorage.removeItem(THEME_STORAGE_KEY);
		const theme = THEMES.find((t) => t.id === id);
		return theme ? `[theme:${theme.id}] Build my website using the ${theme.name} theme. ` : '';
	} catch {
		return '';
	}
}

function firstNameOf(user: { displayName?: string; username?: string; email?: string } | null | undefined): string {
	const raw = user?.displayName?.trim() || user?.username?.trim() || user?.email?.split('@')[0] || '';
	const first = raw.split(/[\s._-]+/)[0];
	if (!first) return 'bro';
	return first.charAt(0).toUpperCase() + first.slice(1);
}

export default function Home() {
	const navigate = useNavigate();
	const { requireAuth } = useAuthGuard();
	const [projectMode, setProjectMode] = useState<ProjectType>('app');
	const behaviorMode: Extract<BehaviorType, 'think' | 'phasic'> = 'think';
	const [query, setQuery] = useState(takeThemePrompt);
	const autoRun = useRef<boolean | null>(null);
	if (autoRun.current === null) autoRun.current = takeAutoRun();
	const { user, isLoading: authLoading } = useAuth();
	const greetingName = firstNameOf(user);
	const { isLoadingCapabilities, capabilities, getEnabledFeatures } =
		useFeature();
	const { data: limitsData, loading: usageLimitsLoading } =
		useLimitsContext();
	const [showLimitDialog, setShowLimitDialog] =
		useState<React.ReactElement | null>(null);

	const handleConnectCloudflare = useCallback(() => {
		void startCloudflareConnect(window.location.href);
	}, []);

	// Surface auth failures redirected here from the OAuth callback (e.g. an email
	// that already belongs to an account created via a different method).
	const [searchParams, setSearchParams] = useSearchParams();
	useEffect(() => {
		const authError = searchParams.get('error');
		if (!authError) return;
		const messages: Record<string, string> = {
			email_exists:
				'An account with this email already exists. Sign in with your existing method, then link the provider from Settings.',
			oauth_failed:
				'The sign-in provider reported an error. Please try again.',
			auth_failed: 'Sign-in failed. Please try again.',
		};
		toast.error(messages[authError] ?? messages.auth_failed);
		searchParams.delete('error');
		setSearchParams(searchParams, { replace: true });
	}, [searchParams, setSearchParams]);

	const modeOptions = useMemo<ProjectModeOption[]>(() => {
		if (isLoadingCapabilities || !capabilities) return [];
		return getEnabledFeatures().map((def) => ({
			id: def.id,
			label:
				def.id === 'presentation'
					? 'Slides'
					: def.id === 'general'
						? 'General'
						: 'App',
			description: def.description,
		}));
	}, [capabilities, getEnabledFeatures, isLoadingCapabilities]);

	const showModeSelector = modeOptions.length > 1;

	useEffect(() => {
		if (isLoadingCapabilities) return;
		if (modeOptions.length === 0) {
			if (projectMode !== 'app') setProjectMode('app');
			return;
		}
		if (!modeOptions.some((m) => m.id === projectMode)) {
			setProjectMode(modeOptions[0].id);
		}
	}, [isLoadingCapabilities, modeOptions, projectMode]);

	const { images, addImages, removeImage, clearImages, isProcessing } =
		useImageUpload({
			onError: (error) => {
				console.error('Image upload error:', error);
				toast.error(error);
			},
		});

	const material = useOwnerMaterial();
	const { isDragging, dragHandlers } = useDragDrop({
		onFilesDropped: material.addFiles,
	});

	const placeholderPhrases = useMemo(
		() => ['todo list app', 'F1 fantasy game', 'personal finance tracker'],
		[],
	);

	const { apps, loading } = usePaginatedApps({
		type: 'public',
		defaultSort: 'trending',
		defaultPeriod: 'week',
		limit: 24,
	});

	// Discover section should appear only when enough apps are available and loading is done
	const discoverApps = useMemo(
		() => (apps ?? []).filter((a) => Boolean(a.screenshotUrl)).slice(0, 9),
		[apps],
	);
	const discoverReady = !loading && discoverApps.length > 0;

	const handleCreateApp = (query: string, mode: ProjectType) => {
		if (query.length > MAX_AGENT_QUERY_LENGTH) {
			toast.error(
				`Prompt too large (${query.length} characters). Maximum allowed is ${MAX_AGENT_QUERY_LENGTH} characters.`,
			);
			return;
		}

		if (user && usageLimitsLoading) {
			return;
		}

		const encodedQuery = encodeURIComponent(query);
		const encodedMode = encodeURIComponent(mode);
		const behaviorParam =
			mode === 'app'
				? `&behaviorType=${encodeURIComponent(behaviorMode)}`
				: '';

		// Encode images as JSON if present
		const imageParam =
			images.length > 0
				? `&images=${encodeURIComponent(JSON.stringify(images))}`
				: '';
		const intendedUrl = `/chat/new?query=${encodedQuery}&projectType=${encodedMode}${behaviorParam}${imageParam}`;

		if (
			!requireAuth({
				requireFullAuth: true,
				actionContext: 'to start building your website',
				intendedUrl: intendedUrl,
			})
		) {
			return;
		}

		// Check usage limits before proceeding
		const limitCheck = checkCanSendPrompt(
			limitsData,
			usageLimitsLoading,
			() => {
				void startCloudflareConnect(window.location.href);
			},
			() => setShowLimitDialog(null),
		);

		if (!limitCheck.canProceed) {
			setShowLimitDialog(limitCheck.dialogComponent || null);
			return;
		}

		// User is already authenticated, navigate immediately. Mark the
		// navigation as in-app so the chat session can auto-start without the
		// external-link confirmation gate.
		navigate(intendedUrl, { state: { fromPrompt: true } });
		// Clear images after navigation
		clearImages();
	};

	// A spoken or landing-page request starts building as soon as the prompt is ready;
	// signed-out visitors go straight to sign-in with their request kept.
	useEffect(() => {
		if (!autoRun.current || !query.trim() || authLoading || (user && usageLimitsLoading)) return;
		autoRun.current = false;
		handleCreateApp(query, projectMode);
	});

	const discoverLinkRef = useRef<HTMLDivElement>(null);

	return (
		<div className="relative flex flex-col items-center w-full min-h-full">
			<title>Build</title>
			<LayoutGroup>
				<div className="w-full max-w-5xl px-3 sm:px-6">
					<motion.div
						data-mode="dark"
						layout
						transition={{
							layout: { duration: 0.5, ease: [0.22, 1, 0.36, 1] },
						}}
						className={cn(
							'relative flex flex-col items-stretch z-10 w-full overflow-hidden rounded-[1.75rem] bg-[#0b0b0d] px-4 pb-10 pt-14 text-white sm:px-10 sm:pt-20',
							discoverReady ? 'mt-6' : 'mt-6 sm:mt-10',
						)}
					>
						<SilkField intensity={0.9} />
						<div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_46%,#0b0b0d_30%,transparent_85%)]" />
						<div className="relative mx-auto flex w-full max-w-3xl flex-col items-stretch">
						<div className="mb-6 sm:mb-7 grid gap-2">
							<h1 className="w-full text-center font-display text-future-bright text-[clamp(2rem,5.5vw,3.25rem)] font-medium leading-[1.1] tracking-[-0.02em] z-20">
								<span className="mb-1 block text-[#8bf0c4]">
									Hey {greetingName}!
								</span>
								What should we{' '}
								<span>build</span>{' '}
								today?
							</h1>
							<p className="z-20 text-center text-[15px] text-white/65">Describe your business and Jack builds your website. For posts, WhatsApp, bills and more, pick a teammate below.</p>
						</div>
						<PromptBox
							value={query}
							onChange={setQuery}
							onSubmit={() => {
								const full = withMaterial(query, material.items);
								handleCreateApp(full, projectMode);
								if (full !== query) material.clear();
							}}
							placeholder="Create a "
							animatedPlaceholder
							placeholderPhrases={placeholderPhrases}
							images={images}
							onAddImages={addImages}
							onRemoveImage={removeImage}
							isProcessing={
								isProcessing ||
								(user ? usageLimitsLoading : false)
							}
							isDragging={isDragging}
							dragHandlers={dragHandlers}
							submitDisabled={user ? usageLimitsLoading : false}
							limitsData={user ? limitsData : undefined}
							onConnectCloudflare={handleConnectCloudflare}
							variant="expanded"
							material={material}
							submitIcon={
								user && usageLimitsLoading ? (
									<Loader2 className="animate-spin" />
								) : (
									<PaperPlaneTiltIcon weight="duotone" />
								)
							}
							leftActions={
								showModeSelector ? (
									<ProjectModeSelector
										value={projectMode}
										onChange={setProjectMode}
										modes={modeOptions}
									/>
								) : undefined
							}
						/>
						<ThemeChips
							onPick={(id) => {
								const theme = THEMES.find((t) => t.id === id);
								if (theme) setQuery(`[theme:${theme.id}] Build my website using the ${theme.name} theme. `);
							}}
						/>
						</div>
					</motion.div>
				</div>

				<TodayCard />
				<SidekickRow />

				<AnimatePresence mode="popLayout">
					{images.length > 0 && (
						<motion.div
							initial={{ opacity: 0, y: -10 }}
							animate={{ opacity: 1, y: 0 }}
							exit={{ opacity: 0, y: -10 }}
							className="w-full max-w-2xl px-5 sm:px-6 mt-4"
						>
							<div
								className="flex items-start gap-2 px-4 py-3 rounded-xl bg-bg-4/50 dark:bg-bg-2/50 shadow-sm"
								style={{ borderColor: 'rgba(255, 61, 0, 0.2)' }}
							>
								<InfoIcon
									className="size-4 flex-shrink-0 mt-0.5"
									style={{ color: '#ff3d00' }}
								/>
								<p className="text-xs text-kumo-subtle leading-relaxed">
									<span className="font-medium text-text-secondary">
										About pictures:
									</span>{' '}
									Jack uses them as a guide for the look of
									your website. To show your own photos on
									it, add them once the website is ready.
								</p>
							</div>
						</motion.div>
					)}
				</AnimatePresence>

				<AnimatePresence>
					{discoverReady && (
						<motion.section
							key="discover-section"
							layout
							initial={{ opacity: 0, height: 0 }}
							animate={{ opacity: 1, height: 'auto' }}
							exit={{ opacity: 0, height: 0 }}
							transition={{
								duration: 0.5,
								ease: [0.22, 1, 0.36, 1],
							}}
							className={cn(
								'w-full max-w-5xl mx-auto px-5 sm:px-6 z-10',
								images.length > 0
									? 'mt-10'
									: 'mt-16 sm:mt-20 mb-12',
							)}
						>
							<div className="flex flex-col gap-6">
								<div className="flex items-end justify-between gap-4">
									<div className="grid gap-1.5 min-w-0">
										<h2 className="text-xl sm:text-2xl font-semibold text-kumo-default/90">
											Websites other owners made
										</h2>
									</div>
									<div ref={discoverLinkRef}>
										<LinkButton
											variant="outline"
											size="sm"
											href="/discover"
										>
											View all
											<ArrowUpRight className="size-3.5 opacity-70" />
										</LinkButton>
									</div>
								</div>
								<motion.div
									layout
									transition={{ duration: 0.4 }}
									className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3"
								>
									<AnimatePresence mode="popLayout">
										{discoverApps.map((app) => (
											<AppCard
												key={app.id}
												app={app}
												onClick={() =>
													navigate(`/app/${app.id}`)
												}
												showStats={true}
												showUser={true}
												showActions={false}
											/>
										))}
									</AnimatePresence>
								</motion.div>
							</div>
						</motion.section>
					)}
				</AnimatePresence>
			</LayoutGroup>

			{/* Usage limit dialogs */}
			{showLimitDialog}
		</div>
	);
}

type ArrowProps = {
	/** Ref to the source element the arrow starts from */
	sourceRef: React.RefObject<HTMLElement | null>;
	/** Target point in viewport/client coordinates */
	target: { x: number; y: number };
	/** Curve intensity (0.1 - 1.5 is typical) */
	curvature?: number;
	/** Optional pixel offset from source element edge */
	sourceOffset?: number;
	/** If true, hides the arrow when the source is offscreen/not measurable */
	hideWhenInvalid?: boolean;
};

type Point = { x: number; y: number };

export const CurvedArrow: React.FC<ArrowProps> = ({
	sourceRef,
	target,
	curvature = 0.5,
	sourceOffset = 6,
	hideWhenInvalid = true,
}) => {
	const [start, setStart] = useState<Point | null>(null);
	const [end, setEnd] = useState<Point | null>(null);

	const rafRef = useRef<number | null>(null);
	const roRef = useRef<ResizeObserver | null>(null);

	const compute = () => {
		const el = sourceRef.current;
		if (!el) {
			setStart(null);
			setEnd(null);
			return;
		}

		const rect = el.getBoundingClientRect();
		if (!rect || rect.width === 0 || rect.height === 0) {
			setStart(null);
			setEnd(null);
			return;
		}

		const endPoint: Point = { x: target.x, y: target.y };

		// Choose an anchor on the source: midpoint of the side facing the target
		const centers = {
			right: { x: rect.right, y: rect.top + rect.height / 2 },
			left: { x: rect.left, y: rect.top + rect.height / 2 },
		};

		// Distances to target from each side center
		const dists = Object.fromEntries(
			Object.entries(centers).map(([side, p]) => [
				side,
				(p.x - endPoint.x) ** 2 + (p.y - endPoint.y) ** 2,
			]),
		) as Record<keyof typeof centers, number>;

		const bestSide = (Object.entries(dists).sort(
			(a, b) => a[1] - b[1],
		)[0][0] || 'right') as keyof typeof centers;

		// Nudge start point slightly outside the element for visual clarity
		const nudge = (
			p: Point,
			side: keyof typeof centers,
			offset: number,
		) => {
			switch (side) {
				case 'right':
					return { x: p.x + offset, y: p.y };
				case 'left':
					return { x: p.x - offset, y: p.y };
			}
		};

		const startPoint = nudge(centers[bestSide], bestSide, sourceOffset);

		setStart(startPoint);
		setEnd(endPoint);
	};

	// Throttle updates with rAF to avoid layout thrash
	const scheduleCompute = () => {
		if (rafRef.current != null) cancelAnimationFrame(rafRef.current);
		rafRef.current = requestAnimationFrame(compute);
	};

	useEffect(() => {
		scheduleCompute();
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [target.x, target.y, sourceRef.current]);

	useEffect(() => {
		const onScroll = () => scheduleCompute();
		const onResize = () => scheduleCompute();

		window.addEventListener('scroll', onScroll, { passive: true });
		window.addEventListener('resize', onResize);

		// Track source element size changes
		const el = sourceRef.current;
		if ('ResizeObserver' in window) {
			roRef.current = new ResizeObserver(() => scheduleCompute());
			if (el) roRef.current.observe(el);
		}

		scheduleCompute();

		return () => {
			window.removeEventListener('scroll', onScroll);
			window.removeEventListener('resize', onResize);
			if (rafRef.current != null) cancelAnimationFrame(rafRef.current);
			if (roRef.current && el) roRef.current.unobserve(el);
		};
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, []);

	const d = useMemo(() => {
		if (!start || !end) return '';

		const dx = end.x - start.x;
		const dy = end.y - start.y;

		// Control points: bend the curve based on the primary axis difference.
		// This gives a nice S or C curve without sharp kinks.
		const cpOffset = Math.max(Math.abs(dx), Math.abs(dy)) * curvature;

		const c1: Point = {
			x: start.x + cpOffset * (dx >= 0 ? 1 : -1),
			y: start.y,
		};
		const c2: Point = {
			x: end.x - cpOffset * (dx >= 0 ? 1 : -1),
			y: end.y,
		};

		return `M ${start.x},${start.y} C ${c1.x},${c1.y} ${c2.x},${c2.y} ${end.x},${end.y}`;
	}, [start, end, curvature]);

	const hidden = hideWhenInvalid && (!start || !end);

	if (start && end && (end.y - start.y > 420 || start.x - end.x < 100)) {
		return null;
	}

	return (
		<svg
			aria-hidden="true"
			style={{
				position: 'fixed',
				inset: 0,
				width: '100vw',
				height: '100vh',
				pointerEvents: 'none',
				overflow: 'visible',
				zIndex: 9999,
				display: hidden ? 'none' : 'block',
			}}
		>
			<defs>
				<filter
					id="discover-squiggle"
					x="-20%"
					y="-20%"
					width="140%"
					height="140%"
				>
					<feTurbulence
						type="fractalNoise"
						baseFrequency="0.8"
						numOctaves="1"
						seed="3"
						result="noise"
					/>
					<feDisplacementMap
						in="SourceGraphic"
						in2="noise"
						scale="1"
						xChannelSelector="R"
						yChannelSelector="G"
					/>
				</filter>
				<marker
					id="discover-arrowhead"
					markerWidth="8"
					markerHeight="8"
					refX="7"
					refY="4"
					orient="auto"
					markerUnits="strokeWidth"
					opacity={0.2}
				>
					<path
						d="M 0 1.2 L 7 4"
						stroke="var(--color-text-tertiary)"
						strokeWidth="1.6"
						strokeLinecap="round"
						fill="none"
					/>
					<path
						d="M 0 6.8 L 7 4"
						stroke="var(--color-text-tertiary)"
						strokeWidth="1.2"
						strokeLinecap="round"
						fill="none"
					/>
				</marker>
			</defs>

			<path
				d={d}
				// stroke="var(--color-brand)"
				stroke="var(--color-text-tertiary)"
				strokeOpacity={0.2}
				strokeWidth={1.6}
				fill="none"
				strokeLinecap="round"
				strokeLinejoin="round"
				vectorEffect="non-scaling-stroke"
				markerEnd="url(#discover-arrowhead)"
			/>
			{/* Soft squiggle overlay for hand-drawn feel */}
			<g filter="url(#discover-squiggle)">
				<path
					d={d}
					// stroke="var(--color-brand)"
					stroke="var(--color-text-tertiary)"
					strokeOpacity={0.12}
					strokeWidth={1}
					fill="none"
					strokeLinecap="round"
					strokeLinejoin="round"
					strokeDasharray="8 6 4 9 5 7"
					vectorEffect="non-scaling-stroke"
				/>
			</g>
		</svg>
	);
};
