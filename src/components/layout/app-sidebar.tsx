import React from 'react';
import {
	AddressBookIcon,
	BookmarkSimpleIcon,
	CaretRightIcon,
	CompassIcon,
	GlobeHemisphereWestIcon,
	LockKeyIcon,
	MagnifyingGlassIcon,
	PlusIcon,
	StorefrontIcon,
	TShirtIcon,
	UsersThreeIcon,
} from '@phosphor-icons/react';
import { isValid } from 'date-fns';
import { Link, useLocation, useNavigate } from 'react-router';
import {
	Button,
	CloudflareLogo,
	InputGroup,
	Sidebar,
	cn,
	useSidebar,
} from '@cloudflare/kumo';
import { useAuth } from '@/contexts/auth-context';
import { BrandFace, BrandLogo, BrandName } from '@/components/brand/brand-mark';
import { useOutfit, type HelperPerson } from '@/lib/outfits';
import { useApps, useFavoriteApps, useRecentApps } from '@/hooks/use-apps';
import { AppActionsDropdown } from '@/components/shared/AppActionsDropdown';
import { OrangeButton } from '@/components/shared/OrangeButton';
import { AuthButton } from '@/components/auth/auth-button';
import { useUsageLimitsBadgeState } from '@/components/usage-limits-badge';
import { SkinPicker } from './skin-picker';
import { ThemeToggle } from '@/components/theme-toggle';
import { startCloudflareConnect } from '@/lib/cloudflare-connect';

interface App {
	id: string;
	title: string;
	framework?: string | null;
	updatedAt: Date | string | null;
	updatedAtFormatted?: string;
	visibility: 'private' | 'team' | 'board' | 'public';
	userId?: string | null;
	isFavorite?: boolean;
}

interface Board {
	id: string;
	name: string;
	slug: string;
	memberCount: number;
	appCount: number;
	iconUrl?: string | null;
}

interface AppMenuItemProps {
	app: App;
	onClick: (id: string) => void;
	active?: boolean;
	variant?: 'recent' | 'bookmarked';
	showActions?: boolean;
	isCollapsed: boolean;
	getVisibilityIcon: (visibility: App['visibility']) => React.ReactNode;
	appPath: string;
}

function AppMenuItem({
	app,
	onClick,
	active = false,
	variant = 'recent',
	showActions = true,
	isCollapsed,
	getVisibilityIcon,
	appPath,
}: AppMenuItemProps) {
	const formatTimestamp = () => {
		const updatedAt =
			app.updatedAt instanceof Date
				? app.updatedAt
				: app.updatedAt
					? new Date(app.updatedAt)
					: null;

		if (updatedAt && isValid(updatedAt)) {
			const diffInSeconds = Math.floor(
				(Date.now() - updatedAt.getTime()) / 1000,
			);

			if (diffInSeconds < 60) return 'now';
			if (diffInSeconds < 3600)
				return `${Math.floor(diffInSeconds / 60)}m ago`;
			if (diffInSeconds < 86400)
				return `${Math.floor(diffInSeconds / 3600)}h ago`;
			if (diffInSeconds < 604800)
				return `${Math.floor(diffInSeconds / 86400)}d ago`;
			if (diffInSeconds < 2592000)
				return `${Math.floor(diffInSeconds / 604800)}w ago`;
			if (diffInSeconds < 31536000)
				return `${Math.floor(diffInSeconds / 2592000)}mo ago`;
			return `${Math.floor(diffInSeconds / 31536000)}y ago`;
		}
		if (app.updatedAtFormatted) return app.updatedAtFormatted;
		return 'Recently';
	};

	return (
		<Sidebar.MenuItem className="group/app-item">
			<Sidebar.MenuButton
				active={active}
				href={appPath}
				tooltip={app.title}
				className="min-h-12 items-start py-2 pr-9 text-sm"
				onClick={(event) => {
					event.preventDefault();
					onClick(app.id);
				}}
			>
				<span className="flex min-w-0 flex-1 flex-col gap-1">
					<span className="flex min-w-0 items-center gap-1.5 text-kumo-default">
						{variant === 'bookmarked' && (
							<BookmarkSimpleIcon
								className="size-3.5 shrink-0"
								weight="duotone"
							/>
						)}
						<span className="truncate">{app.title}</span>
					</span>
					<span className="flex min-w-0 items-center gap-1.5 truncate text-xs font-normal text-kumo-subtle">
						<span className="shrink-0">
							{getVisibilityIcon(app.visibility)}
						</span>
						<span className="shrink-0">•</span>
						<span className="truncate">{formatTimestamp()}</span>
					</span>
				</span>
			</Sidebar.MenuButton>

			{!isCollapsed && showActions && (
				<div className="absolute right-1.5 top-1/2 z-10 -translate-y-1/2 opacity-0 transition-opacity group-hover/app-item:opacity-100 focus-within:opacity-100">
					<AppActionsDropdown
						appId={app.id}
						appTitle={app.title}
						size="sm"
						className="size-7"
						showOnHover={false}
					/>
				</div>
			)}
		</Sidebar.MenuItem>
	);
}

/** First name for the team link: the display name, else the part of the email before the @. */
function ownerFirstName(user: { displayName?: string | null; email?: string | null } | null): string {
	const raw = user?.displayName?.trim() || user?.email?.split('@')[0] || 'Your';
	const first = raw.split(/[\s._-]+/)[0] || 'Your';
	return first.charAt(0).toUpperCase() + first.slice(1);
}

/** Two teammate faces overlapping, in the space of one icon. */
function PairFaces({ left, right }: { left: HelperPerson; right: HelperPerson }) {
	const { faceSrc } = useOutfit();
	return (
		<span className="relative -mr-1 flex size-7 shrink-0">
			<img src={faceSrc(left)} alt="" draggable={false} className="absolute left-0 top-0 size-[1.15rem] rounded-full bg-[#1a1b20] object-cover ring-1 ring-white/15" />
			<img src={faceSrc(right)} alt="" draggable={false} className="absolute bottom-0 right-0 size-[1.15rem] rounded-full bg-[#1a1b20] object-cover ring-1 ring-white/15" />
		</span>
	);
}

/** A teammate's face from their everyday picture, for teammates who do not use the wardrobe. */
function GuestFace({ person }: { person: HelperPerson }) {
	const { faceSrc } = useOutfit();
	return <img src={faceSrc(person)} alt="" draggable={false} className="-mr-1 size-7 shrink-0 rounded-full object-cover ring-1 ring-white/15" />;
}

/** A round icon the size of a teammate face, for the pages that belong to the business rather than a teammate. */
function RoundIcon({ Icon }: { Icon: typeof AddressBookIcon }) {
	return (
		<span className="-mr-1 flex size-7 shrink-0 items-center justify-center rounded-full bg-kumo-tint ring-1 ring-white/15">
			<Icon className="size-[15px] text-kumo-default" weight="duotone" />
		</span>
	);
}

export function AppSidebar() {
	const { user } = useAuth();
	const teamLabel = user?.displayName?.trim() || user?.email ? `${ownerFirstName(user)}'s team page` : 'Your team page';
	const navigate = useNavigate();
	const { pathname } = useLocation();
	const [searchQuery, setSearchQuery] = React.useState('');
	const { state } = useSidebar();
	const isCollapsed = state === 'collapsed';
	const usageLimits = useUsageLimitsBadgeState();
	// Show only when action is needed: not connected, or token without gateway.
	// Hide when configured even if cloudflareCredits is still null.
	const showCloudflareCta =
		Boolean(user) &&
		!usageLimits.hidden &&
		!usageLimits.loading &&
		(!usageLimits.hasUserToken || usageLimits.needsConfiguration);
	const cloudflareCtaLabel = usageLimits.needsConfiguration
		? 'Configure AI Gateway'
		: 'Connect your account';

	const handleCloudflareCta = () => {
		if (usageLimits.needsConfiguration) {
			navigate('/settings');
			return;
		}

		void startCloudflareConnect(
			window.location.pathname + window.location.search,
		);
	};

	const { apps: recentApps, moreAvailable } = useRecentApps();
	const { apps: favoriteApps, loading: favoriteAppsLoading } =
		useFavoriteApps();
	const { apps: allApps, loading: allAppsLoading } = useApps();
	const getAppPath = (app: App) =>
		app.userId === user?.id ? `/chat/${app.id}` : `/app/${app.id}`;

	const boards: Board[] = [];

	const normalizedSearchQuery = searchQuery.toLowerCase().trim();
	const trimmedSearchQuery = searchQuery.trim();
	const isSearching = normalizedSearchQuery.length > 0;

	const favoriteAppIds = React.useMemo(
		() => new Set(favoriteApps.map((app) => app.id)),
		[favoriteApps],
	);

	const favoriteSearchResults = React.useMemo(() => {
		if (!normalizedSearchQuery) return [];

		return favoriteApps.filter((app) =>
			app.title.toLowerCase().includes(normalizedSearchQuery),
		);
	}, [favoriteApps, normalizedSearchQuery]);

	const appSearchResults = React.useMemo(() => {
		if (!normalizedSearchQuery) return [];

		return allApps.filter(
			(app) =>
				!favoriteAppIds.has(app.id) &&
				!app.isFavorite &&
				app.title.toLowerCase().includes(normalizedSearchQuery),
		);
	}, [allApps, favoriteAppIds, normalizedSearchQuery]);

	const appsWithoutBookmarks = React.useMemo(
		() =>
			recentApps.filter(
				(app) => !favoriteAppIds.has(app.id) && !app.isFavorite,
			),
		[recentApps, favoriteAppIds],
	);

	const showBookmarksSection = favoriteApps.length > 0;

	const showAppsSection =
		isSearching || appsWithoutBookmarks.length > 0 || moreAvailable;

	const bookmarkSearchEmptyMessage = `No bookmarks found for "${trimmedSearchQuery}"`;

	const appSearchEmptyMessage =
		allApps.length === 0
			? 'No apps yet'
			: favoriteSearchResults.length > 0
				? `No other apps found for "${trimmedSearchQuery}"`
				: `No apps found for "${trimmedSearchQuery}"`;

	const getVisibilityIcon = (visibility: App['visibility']) => {
		switch (visibility) {
			case 'private':
				return <LockKeyIcon className="size-3.5" weight="duotone" />;
			case 'team':
				return <UsersThreeIcon className="size-3.5" weight="duotone" />;
			case 'board':
			case 'public':
				return (
					<GlobeHemisphereWestIcon
						className="size-3.5"
						weight="duotone"
					/>
				);
		}
	};

	return (
		<Sidebar data-mode="dark" className="text-white [--sidebar-bg:#0b0b0d] [--sidebar-active-bg:rgb(255_255_255/0.1)]">
			<Sidebar.Header
				className={cn(
					'h-12',
					isCollapsed ? 'justify-center px-0' : 'px-3',
				)}
			>
				{isCollapsed ? (
					<div className="relative flex size-9 items-center justify-center">
						<BrandLogo className="size-8 transition-opacity group-hover/sidebar:opacity-0 group-focus-within/sidebar:opacity-0" />
						<Sidebar.Trigger
							aria-label="Open sidebar"
							className="absolute inset-0 flex size-9 items-center justify-center opacity-0 transition-opacity group-hover/sidebar:opacity-100 group-focus-within/sidebar:opacity-100"
						/>
					</div>
				) : (
					<div className="flex w-full min-w-0 items-center gap-2.5">
						<Link
							to="/"
							className="flex min-w-0 flex-1 items-center gap-2.5 text-kumo-strong"
						>
							<BrandLogo className="size-8" />
							<BrandName className="min-w-0 flex-1 truncate text-sm" />
						</Link>
						<Sidebar.Trigger
							aria-label="Collapse sidebar"
							className="ml-auto shrink-0"
						/>
					</div>
				)}
			</Sidebar.Header>

			<div className="shrink-0 px-[11px] py-3 group-not-data-[state=collapsed]/sidebar:px-3.5">
				{isCollapsed ? (
					<div className="flex flex-col items-center gap-1">
						{pathname !== '/' && (
							<OrangeButton
								shape="square"
								aria-label="New build"
								title="New build"
								onClick={() => navigate('/')}
								className="size-8!"
								icon={
									<PlusIcon
										className="size-4"
										weight="bold"
									/>
								}
							/>
						)}
						<Button
							shape="square"
							size="base"
							variant="ghost"
							id="discover-link"
							aria-label="Discover"
							title="Discover"
							aria-current={
								pathname === '/discover' ? 'page' : undefined
							}
							onClick={() => navigate('/discover')}
							className={cn(
								'text-kumo-subtle hover:text-kumo-default',
								pathname === '/discover' &&
									'bg-(--sidebar-active-bg) text-kumo-default',
							)}
							icon={<CompassIcon className="size-4" />}
						/>
						<Button
							shape="square"
							size="base"
							variant="ghost"
							aria-label="Jack, websites"
							title="Jack, websites"
							onClick={() => navigate('/')}
							className={cn(pathname === '/' && 'bg-(--sidebar-active-bg)')}
							icon={<BrandFace face="caesar" className="size-5" />}
						/>
						<Button
							shape="square"
							size="base"
							variant="ghost"
							aria-label="John, ads"
							title="John, ads"
							onClick={() => navigate('/john')}
							className={cn(pathname === '/john' && 'bg-(--sidebar-active-bg)')}
							icon={<BrandFace face="louie" className="size-5" />}
						/>
						<Button
							shape="square"
							size="base"
							variant="ghost"
							aria-label="Maria, support"
							title="Maria, support"
							onClick={() => navigate('/jack')}
							className={cn(pathname === '/jack' && 'bg-(--sidebar-active-bg)')}
							icon={<BrandFace face="jack" className="size-5" />}
						/>
						<Button
							shape="square"
							size="base"
							variant="ghost"
							aria-label="Anni, WhatsApp"
							title="Anni, WhatsApp"
							onClick={() => navigate('/anni')}
							className={cn(pathname === '/anni' && 'bg-(--sidebar-active-bg)')}
							icon={<BrandFace face="anni" className="size-5" />}
						/>
					</div>
				) : (
					<div className="flex flex-col gap-1.5">
						<Sidebar.Menu className="gap-y-1.5">
							{pathname !== '/' && (
								<OrangeButton
									icon={
										<PlusIcon
											className="size-4"
											weight="bold"
										/>
									}
									title="New build"
									onClick={() => {
										navigate('/');
									}}
									className="h-8! w-full justify-start text-sm"
								>
									New build
								</OrangeButton>
							)}

							<Sidebar.MenuButton
								active={pathname === '/discover'}
								icon={
									<CompassIcon
										weight="duotone"
										className="size-4 -mr-1"
									/>
								}
								id="discover-link"
								tooltip="Discover"
								onClick={() => navigate('/discover')}
							>
								Discover
							</Sidebar.MenuButton>
							<div className="font-label mt-3 px-2 text-[11px] text-kumo-subtle">
								Your team
							</div>
							<Sidebar.MenuButton
								className="text-sm"
								active={pathname === '/'}
								icon={<BrandFace face="caesar" className="size-7 -mr-1 ring-1 ring-white/15" />}
								id="jack-builder-link"
								tooltip="Jack, websites"
								onClick={() => navigate('/')}
							>
								Jack · Websites and apps
							</Sidebar.MenuButton>
							<Sidebar.MenuButton
								className="text-sm"
								active={pathname === '/john'}
								icon={<BrandFace face="louie" className="size-7 -mr-1 ring-1 ring-white/15" />}
								id="louie-link"
								tooltip="John, ads"
								onClick={() => navigate('/john')}
							>
								John · Ads and posts
							</Sidebar.MenuButton>
							<Sidebar.MenuButton
								className="text-sm"
								active={pathname === '/jack'}
								icon={<BrandFace face="jack" className="size-7 -mr-1 ring-1 ring-white/15" />}
								id="jack-link"
								tooltip="Maria, support"
								onClick={() => navigate('/jack')}
							>
								Maria · Customer chat
							</Sidebar.MenuButton>
							<Sidebar.MenuButton
								className="text-sm"
								active={pathname === '/anni'}
								icon={<BrandFace face="anni" className="size-7 -mr-1 ring-1 ring-white/15" />}
								id="anni-link"
								tooltip="Anni, WhatsApp"
								onClick={() => navigate('/anni')}
							>
								Anni · WhatsApp chats
							</Sidebar.MenuButton>
							<Sidebar.MenuButton
								className="text-sm"
								active={pathname === '/grow'}
								icon={<PairFaces left="leo" right="rita" />}
								id="grow-link"
								tooltip="Leo and Rita, growth"
								onClick={() => navigate('/grow')}
							>
								Leo and Rita · Grow
							</Sidebar.MenuButton>
							<Sidebar.MenuButton
								className="text-sm"
								active={pathname === '/zoya'}
								icon={<GuestFace person="zoya" />}
								id="zoya-link"
								tooltip="Zoya, brand designer"
								onClick={() => navigate('/zoya')}
							>
								Zoya · Logo and designs
							</Sidebar.MenuButton>
							<Sidebar.MenuButton
								className="text-sm"
								active={pathname === '/arjun'}
								icon={<GuestFace person="arjun" />}
								id="arjun-link"
								tooltip="Arjun, accounts"
								onClick={() => navigate('/arjun')}
							>
								Arjun · Bills and GST
							</Sidebar.MenuButton>
							<div className="font-label mt-3 px-2 text-[11px] text-kumo-subtle">
								Your business
							</div>
							<Sidebar.MenuButton
								className="text-sm"
								active={pathname === '/leads'}
								icon={<RoundIcon Icon={AddressBookIcon} />}
								id="leads-link"
								tooltip="All your leads"
								onClick={() => navigate('/leads')}
							>
								Leads
							</Sidebar.MenuButton>
							<Sidebar.MenuButton
								className="text-sm"
								active={pathname === '/team'}
								icon={<RoundIcon Icon={StorefrontIcon} />}
								id="team-link"
								tooltip={teamLabel}
								onClick={() => navigate('/team')}
							>
								{teamLabel}
							</Sidebar.MenuButton>
							<Sidebar.MenuButton
								className="text-sm"
								active={pathname === '/wardrobe'}
								icon={<RoundIcon Icon={TShirtIcon} />}
								id="wardrobe-link"
								tooltip="Outfits"
								onClick={() => navigate('/wardrobe')}
							>
								Wardrobe
							</Sidebar.MenuButton>
						</Sidebar.Menu>

						{user && (
							<div className="px-0.5">
								<InputGroup>
									<InputGroup.Addon>
										<MagnifyingGlassIcon className="size-4 text-kumo-subtle" />
									</InputGroup.Addon>
									<InputGroup.Input
										aria-label="Search apps"
										placeholder="Search apps"
										value={searchQuery}
										onChange={(event) =>
											setSearchQuery(event.target.value)
										}
									/>
								</InputGroup>
							</div>
						)}
					</div>
				)}
			</div>

			<Sidebar.Content>
				{!isCollapsed && showBookmarksSection && (
					<Sidebar.Group>
						<Sidebar.GroupLabel>
							<span className="font-label text-[11px]">
								Bookmarked
							</span>
						</Sidebar.GroupLabel>
						<Sidebar.Menu>
							{isSearching ? (
								favoriteAppsLoading ? (
									<Sidebar.MenuItem>
										<div className="px-3 py-3 text-sm text-kumo-subtle">
											Searching bookmarks...
										</div>
									</Sidebar.MenuItem>
								) : favoriteSearchResults.length > 0 ? (
									favoriteSearchResults.map((app) => (
										<AppMenuItem
											key={app.id}
											app={app}
											appPath={getAppPath(app)}
											active={
												pathname === getAppPath(app)
											}
											onClick={() =>
												navigate(getAppPath(app))
											}
											variant="bookmarked"
											isCollapsed={isCollapsed}
											getVisibilityIcon={
												getVisibilityIcon
											}
										/>
									))
								) : (
									<Sidebar.MenuItem>
										<div className="px-3 py-3 text-sm text-kumo-subtle">
											{bookmarkSearchEmptyMessage}
										</div>
									</Sidebar.MenuItem>
								)
							) : (
								favoriteApps.map((app) => (
									<AppMenuItem
										key={app.id}
										app={app}
										appPath={getAppPath(app)}
										active={pathname === getAppPath(app)}
										onClick={() =>
											navigate(getAppPath(app))
										}
										variant="bookmarked"
										isCollapsed={isCollapsed}
										getVisibilityIcon={getVisibilityIcon}
									/>
								))
							)}
						</Sidebar.Menu>
					</Sidebar.Group>
				)}

				{!isCollapsed && showAppsSection && (
					<Sidebar.Group>
						<Sidebar.GroupLabel>
							<span className="font-label text-[11px]">
								Apps
							</span>
						</Sidebar.GroupLabel>
						<Sidebar.Menu>
							{isSearching ? (
								allAppsLoading ? (
									<Sidebar.MenuItem>
										<div className="px-3 py-3 text-sm text-kumo-subtle">
											Searching apps...
										</div>
									</Sidebar.MenuItem>
								) : appSearchResults.length > 0 ? (
									appSearchResults.map((app) => (
										<AppMenuItem
											key={app.id}
											app={app}
											appPath={getAppPath(app)}
											active={
												pathname === getAppPath(app)
											}
											onClick={() =>
												navigate(getAppPath(app))
											}
											isCollapsed={isCollapsed}
											getVisibilityIcon={
												getVisibilityIcon
											}
										/>
									))
								) : (
									<Sidebar.MenuItem>
										<div className="px-3 py-3 text-sm text-kumo-subtle">
											{appSearchEmptyMessage}
										</div>
									</Sidebar.MenuItem>
								)
							) : (
								<>
									{appsWithoutBookmarks.map((app) => (
										<AppMenuItem
											key={app.id}
											app={app}
											appPath={getAppPath(app)}
											active={
												pathname === getAppPath(app)
											}
											onClick={() =>
												navigate(getAppPath(app))
											}
											isCollapsed={isCollapsed}
											getVisibilityIcon={
												getVisibilityIcon
											}
										/>
									))}
									{moreAvailable && (
										<Sidebar.MenuButton
											active={pathname === '/apps'}
											icon={CaretRightIcon}
											tooltip="View all apps"
											onClick={() => navigate('/apps')}
										>
											View all apps
										</Sidebar.MenuButton>
									)}
								</>
							)}
						</Sidebar.Menu>
					</Sidebar.Group>
				)}

				{!isCollapsed && boards.length > 0 && (
					<>
						<Sidebar.Separator />
						<Sidebar.Group>
							<Sidebar.Menu>
								<Sidebar.MenuItem>
									<Sidebar.Collapsible defaultOpen>
										<Sidebar.CollapsibleTrigger
											render={
												<Sidebar.MenuButton
													icon={UsersThreeIcon}
												>
													My boards
													<Sidebar.MenuChevron />
												</Sidebar.MenuButton>
											}
										/>
										<Sidebar.CollapsibleContent>
											<Sidebar.MenuSub>
												{boards.map((board) => (
													<Sidebar.MenuSubButton
														key={board.id}
														onClick={() =>
															navigate(
																`/boards/${board.slug}`,
															)
														}
													>
														<span className="flex min-w-0 flex-col gap-0.5">
															<span className="truncate">
																{board.name}
															</span>
															<span className="truncate text-xs font-normal text-kumo-subtle">
																{
																	board.memberCount
																}{' '}
																members /{' '}
																{board.appCount}{' '}
																apps
															</span>
														</span>
													</Sidebar.MenuSubButton>
												))}
												<Sidebar.MenuSubButton
													onClick={() =>
														navigate('/boards')
													}
												>
													Browse all boards
												</Sidebar.MenuSubButton>
											</Sidebar.MenuSub>
										</Sidebar.CollapsibleContent>
									</Sidebar.Collapsible>
								</Sidebar.MenuItem>
							</Sidebar.Menu>
						</Sidebar.Group>
					</>
				)}
			</Sidebar.Content>

			<Sidebar.Footer className="h-auto p-3">
				<div className="flex w-full min-w-0 flex-col gap-2">
					{showCloudflareCta && (
						<OrangeButton
							onClick={handleCloudflareCta}
							aria-label={cloudflareCtaLabel}
							title={cloudflareCtaLabel}
							shape={isCollapsed ? 'square' : 'base'}
							className={cn(
								isCollapsed
									? 'size-8! shrink-0 self-center'
									: 'h-8! w-full justify-start gap-2 text-sm',
							)}
							icon={
								<CloudflareLogo
									variant="glyph"
									color="white"
									className="size-6 shrink-0"
								/>
							}
						>
							{!isCollapsed ? (
								<span className="truncate text-xs">
									{cloudflareCtaLabel}
								</span>
							) : null}
						</OrangeButton>
					)}
					<div
						className={cn(
							'flex min-w-0 w-full items-center gap-2',
							isCollapsed && 'flex-col',
						)}
					>
						{user && (
							<div className="min-w-0 flex-1">
								<AuthButton
									display="sidebar"
									className={cn(
										'w-full',
										isCollapsed &&
											'size-9 flex-none justify-center px-0',
									)}
								/>
							</div>
						)}
						<SkinPicker className="size-9 shrink-0 rounded-lg hover:bg-white/10" />
						<ThemeToggle
							align="end"
							className="size-9 shrink-0 rounded-lg"
						/>
					</div>
				</div>
			</Sidebar.Footer>
		</Sidebar>
	);
}
