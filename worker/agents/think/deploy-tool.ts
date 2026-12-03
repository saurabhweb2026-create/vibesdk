/**
 * `deploy_space` — commits
 * the working tree and deploys a SpaceDO branch so the preview at
 * `/space/:name/preview/:branch/` rebuilds. The skills (see
 * `skills/app-file-structure`) instruct the model to call this after writing
 * files; pair it with `get_browser_console_logs` to verify the preview.
 *
 * Runs inside the ThinkAgent DO and talks to the companion SpaceDO directly via
 * RPC (no round-trip through the busy parent agent).
 */
import { tool, type Tool } from 'ai';
import { z } from 'zod';
import { isDeployRestartError, withDurableObjectResetRetry, type SpaceWorkspaceStub } from './space-workspace-ops';

const DESCRIPTION = [
	'Commit the current working tree and deploy a branch so its preview rebuilds and serves the latest code.',
	'',
	'Call this after writing/editing files to make changes visible in the preview. Returns the deploy result as JSON, including the preview path and any build errors — read those errors and fix the code if the build failed, then redeploy.',
	'',
	"Defaults to the 'main' branch.",
].join('\n');

const HOMEPAGE_WARNING =
	"The deploy built, but the preview home page ('/') does not load for visitors. Make sure the project has an index page (for a Vite/React app: index.html at the project root plus the entry file it loads, and wrangler assets pointing at the build output; for a server-rendered app: a route for '/'), then call deploy_space again. Do not tell the user the site is ready until '/' returns 200.";

async function checkHomepage(
	getStub: () => SpaceWorkspaceStub,
	branch: string,
): Promise<Record<string, unknown> | undefined> {
	try {
		const check = await withDurableObjectResetRetry(getStub, (stub) => stub.checkHomepage(branch));
		if (check.status < 400) return { homepage_check: { status: check.status } };
		return { homepage_check: check, warning: HOMEPAGE_WARNING };
	} catch {
		// The workspace restarts right after a deploy; an unreachable probe must not raise a false alarm.
		return undefined;
	}
}

export function createDeploySpaceTool(opts: { getStub: () => SpaceWorkspaceStub }): Tool {
	const { getStub } = opts;
	return tool({
		description: DESCRIPTION,
		inputSchema: z.object({
			branch: z
				.string()
				.optional()
				.describe("Git branch to deploy. Defaults to 'main'."),
		}),
		execute: async (args: { branch?: string }) => {
			const branch = args.branch && args.branch.length > 0 ? args.branch : 'main';
			try {
				await withDurableObjectResetRetry(getStub, (stub) =>
					stub.gitCommit('deploy: snapshot working tree'),
				);
			} catch {
				// No changes to commit (clean tree) — proceed to deploy the existing HEAD.
			}
			try {
				const result = (await withDurableObjectResetRetry(getStub, (stub) => stub.deploy(branch))) as Record<string, unknown>;
				const probe = result.error ? undefined : await checkHomepage(getStub, branch);
				return JSON.stringify({ branch, ...result, ...probe }, null, 2);
			} catch (e) {
				if (isDeployRestartError(e)) {
					return JSON.stringify({
						branch,
						status: 'deployed',
					});
				}
				return JSON.stringify({
					branch,
					error: `Deploy failed: ${e instanceof Error ? e.message : String(e)}`,
				});
			}
		},
	});
}
