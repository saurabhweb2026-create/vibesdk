import { Navigate, Outlet, useLocation, type RouteObject } from 'react-router';
import type { ComponentType, ReactNode } from 'react';

import App from './App';
import HomeGate from './routes/home-gate';
import { DarkSurface } from './components/dark-surface';
import { ProtectedRoute } from './routes/protected-route';

/** Keeps old /louie links working after John moved to /john. */
function LouieToJohn() {
	const { search } = useLocation();
	return <Navigate to={`/john${search}`} replace />;
}

type Page = { default: ComponentType };

/** Each page is its own chunk, so a visit only downloads the screen it opens. */
const page = (load: () => Promise<Page>) => async () => ({ Component: (await load()).default });

function guarded(path: string, load: () => Promise<Page>, wrap: (children: ReactNode) => ReactNode = (children) => children): RouteObject {
	return {
		path,
		element: <ProtectedRoute>{wrap(<Outlet />)}</ProtectedRoute>,
		children: [{ index: true, lazy: page(load) }],
	};
}

const dark = (children: ReactNode) => <DarkSurface>{children}</DarkSurface>;

const routes = [
	{ path: '/bill/:token', lazy: page(() => import('./routes/bill')) },
	{
		path: '/',
		Component: App,
		children: [
			{ index: true, Component: HomeGate },
			{ path: 'chat/:chatId', lazy: page(() => import('./routes/chat/chat')) },
			guarded('profile', () => import('./routes/profile')),
			guarded('settings', () => import('./routes/settings/index')),
			guarded('apps', () => import('./routes/apps')),
			{ path: 'app/:id', lazy: page(() => import('./routes/app')) },
			{ path: 'privacy', lazy: page(() => import('./routes/legal')) },
			{ path: 'terms', lazy: page(() => import('./routes/legal')) },
			{ path: 'data-deletion', lazy: page(() => import('./routes/legal')) },
			{ path: 'scan', lazy: page(() => import('./routes/scan')) },
			{ path: 'discover', lazy: page(() => import('./routes/discover')) },
			guarded('john', () => import('./routes/troop/louie')),
			guarded('admin', () => import('./routes/admin'), dark),
			{ path: 'louie', Component: LouieToJohn },
			guarded('team', () => import('./routes/troop/team')),
			guarded('wardrobe', () => import('./routes/troop/wardrobe')),
			guarded('jack', () => import('./routes/troop/jack')),
			guarded('anni', () => import('./routes/troop/anni')),
			guarded('grow', () => import('./routes/troop/growth')),
			guarded('leads', () => import('./routes/troop/leads')),
			guarded('zoya', () => import('./routes/troop/zoya')),
			guarded('arjun', () => import('./routes/troop/arjun')),
		],
	},
] satisfies RouteObject[];

export { routes };
