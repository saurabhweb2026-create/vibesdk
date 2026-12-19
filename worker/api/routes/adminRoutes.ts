import { Hono } from 'hono';
import { AppEnv } from '../../types/appenv';
import { AdminController } from '../controllers/admin/controller';
import { adaptController } from '../honoAdapter';
import { AuthConfig, setAuthLevel } from '../../middleware/auth/routeAuth';

export function setupAdminRoutes(app: Hono<AppEnv>): void {
	// Signed in is not enough: every handler also checks the owner allowlist and answers 404 to anyone else.
	app.get('/api/admin/whatsapp-line', setAuthLevel(AuthConfig.authenticated), adaptController(AdminController, AdminController.whatsappLine));
	app.post('/api/admin/whatsapp-line/connect', setAuthLevel(AuthConfig.authenticated), adaptController(AdminController, AdminController.connectWhatsappLine));
	app.get('/api/admin/overview', setAuthLevel(AuthConfig.authenticated), adaptController(AdminController, AdminController.overview));
	app.get('/api/admin/users', setAuthLevel(AuthConfig.authenticated), adaptController(AdminController, AdminController.users));
	app.get('/api/admin/users/:id', setAuthLevel(AuthConfig.authenticated), adaptController(AdminController, AdminController.user));
	app.get('/api/admin/apps/:id/preview', setAuthLevel(AuthConfig.authenticated), adaptController(AdminController, AdminController.preview));
}
