import { openUpgrade } from '@/lib/upgrade';
/**
 * Unified API Client - Premium quality abstraction for all worker API calls
 * Provides type-safe methods for all endpoints with proper error handling
 * Features 401 response interception to trigger authentication modals
 */

import type { AgentId, PaidPlanId, PlanSpec, TeamMemberId } from 'shared/pricing';
import type{
	ApiResponse,
	AppsListData,
	PublicAppsData,
	FavoriteToggleData,
	CreateAppData,
	UpdateAppVisibilityData,
	AppDeleteData,
	AppDetailsData,
	AppStarToggleData,
	GitCloneTokenData,
	PreviewTokenData,
	UserAppsData,
	ProfileUpdateData,
	UserStatsData,
	UserActivityData,
	UserAnalyticsResponseData,
	AgentAnalyticsResponseData,
	ModelConfigsData,
	ModelConfigData,
	ModelConfigUpdateData,
	ModelConfigTestData,
	ModelConfigResetData,
	ModelConfigDefaultsData,
	ModelConfigDeleteData,
	ByokProvidersData,
	ModelConfigUpdate,
	ModelProvidersListData,
	ModelProviderCreateData,
	ModelProviderUpdateData,
	ModelProviderDeleteData,
	ModelProviderTestData,
	CreateProviderRequest,
	UpdateProviderRequest,
	TestProviderRequest,
	SecretTemplatesData,
	AgentConnectionData,
	AgentStreamingResponse,
	App,
	ActiveSessionsData,
	ApiKeysData,
	LinkedIdentitiesData,
	LoginResponseData,
	RegisterResponseData,
	ProfileResponseData,
	AuthProvidersResponseData,
	CsrfTokenResponseData,
	CloudflareConnectRequestData,
	CloudflareConnectResponseData,
	OAuthProvider,
	CodeGenArgs,
	AgentPreviewResponse,
	PlatformStatusData,
	RateLimitError,
	CapabilitiesData,
	VaultConfigResponse,
	VaultStatusResponse,
	ListAppTablesResponse,
	QueryAppTableResponse,
	WipeAppDatabaseResponse,
	ListAppBranchesResponse,

}	from '@/api-types';
import {
	RateLimitExceededError,
	SecurityError,
	SecurityErrorType,
} from '@/api-types';
import { toast } from 'sonner';

/**
 * Global auth modal trigger for 401 interception
 */
let globalAuthModalTrigger: ((context?: string) => void) | null = null;

export function setGlobalAuthModalTrigger(trigger: (context?: string) => void) {
	globalAuthModalTrigger = trigger;
}

/**
 * API Client Error class with proper error context
 */
export class ApiError extends Error {
	constructor(
		public status: number,
		public statusText: string,
		message: string,
		public endpoint: string,
	) {
		super(message);
		this.name = 'ApiError';
	}
}

/**
 * Base API client configuration
 */
interface ApiClientConfig {
	baseUrl?: string;
	defaultHeaders?: Record<string, string>;
}

/**
 * Request options for API calls
 */
interface RequestOptions {
	method?: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH';
	headers?: Record<string, string>;
	body?: unknown;
	credentials?: RequestCredentials;
	skipJsonParsing?: boolean; // Skip JSON parsing for streaming responses
}

/**
 * Pagination parameters for paginated endpoints
 */
interface PaginationParams {
	page?: number;
	limit?: number;
	sort?: string;
	order?: 'asc' | 'desc';
}

/**
 * User apps parameters with filtering and sorting
 */
interface UserAppsParams extends PaginationParams {
	period?: 'today' | 'week' | 'month' | 'all';
	framework?: string;
	search?: string;
	visibility?: 'private' | 'public' | 'team' | 'board';
	status?: 'generating' | 'completed';
	teamId?: string;
}

/**
 * Public apps parameters with filtering and sorting
 */
interface PublicAppsParams extends PaginationParams {
	period?: 'today' | 'week' | 'month' | 'all';
	framework?: string;
	search?: string;
	boardId?: string;
}

/**
 * Unified API Client class
 */
interface CSRFTokenInfo {
	token: string;
	expiresAt: number;
}

class ApiClient {
	private baseUrl: string;
	private defaultHeaders: Record<string, string>;
	private csrfTokenInfo: CSRFTokenInfo | null = null;
	private csrfTokenPromise: Promise<boolean> | null = null;

	constructor(config: ApiClientConfig = {}) {
		this.baseUrl = config.baseUrl || '';
		this.defaultHeaders = {
			'Content-Type': 'application/json',
			...config.defaultHeaders,
		};
	}

	/**
	 * Get authentication headers for API requests
	 */
	private async getAuthHeaders(): Promise<Record<string, string>> {
		const headers: Record<string, string> = {};

		// Add session token for anonymous users if not authenticated
		// This will be handled automatically by cookies/credentials for authenticated users
		const sessionToken = localStorage.getItem('anonymous_session_token');
		if (sessionToken && !document.cookie.includes('session=')) {
			headers['X-Session-Token'] = sessionToken;
		}

		// Add CSRF token for state-changing requests
		if (this.csrfTokenInfo && !this.isCSRFTokenExpired()) {
			headers['X-CSRF-Token'] = this.csrfTokenInfo.token;
		}

		// The Cloudflare OAuth token lives in an HttpOnly cookie. The browser
		// attaches it automatically on same-origin requests; there is nothing
		// for the API client to add.
		return headers;
	}

	/**
	 * Fetch CSRF token from server with expiration handling
	 */
	private async fetchCsrfToken(): Promise<boolean> {
		if (this.csrfTokenPromise) return this.csrfTokenPromise;
		this.csrfTokenPromise = this.fetchCsrfTokenUncached();
		try {
			return await this.csrfTokenPromise;
		} finally {
			this.csrfTokenPromise = null;
		}
	}

	private async fetchCsrfTokenUncached(): Promise<boolean> {
		try {
			const response = await fetch(`${this.baseUrl}/api/auth/csrf-token`, {
				method: 'GET',
				credentials: 'include',
			});

			if (response.ok) {
				const data: ApiResponse<CsrfTokenResponseData> = await response.json();
				if (data.data?.token) {
					const expiresIn = data.data.expiresIn || 7200; // Default 2 hours
					this.csrfTokenInfo = {
						token: data.data.token,
						expiresAt: Date.now() + (expiresIn * 1000)
					};
					return true;
				}
			}
			return false;
		} catch (error) {
			console.warn('Failed to fetch CSRF token:', error);
			return false;
		}
	}

	/**
	 * Public method to refresh CSRF token
	 * Should be called after authentication operations that rotate the token
	 */
	async refreshCsrfToken(): Promise<void> {
		await this.fetchCsrfToken();
	}

	/**
	 * Check if CSRF token is expired
	 */
	private isCSRFTokenExpired(): boolean {
		if (!this.csrfTokenInfo) return true;
		return Date.now() >= this.csrfTokenInfo.expiresAt;
	}

	/**
	 * Ensure CSRF token exists and is valid for state-changing requests
	 */
	private async ensureCsrfToken(method: string): Promise<boolean> {
		if (!['POST', 'PUT', 'DELETE', 'PATCH'].includes(method.toUpperCase())) {
			return true;
		}

		// Fetch new token if none exists or current one is expired
		if (!this.csrfTokenInfo || this.isCSRFTokenExpired()) {
			return await this.fetchCsrfToken();
		}

		return true;
	}

	/**
	 * Ensure session token exists for anonymous users
	 */
	private ensureSessionToken(): void {
		if (
			!localStorage.getItem('anonymous_session_token') &&
			!document.cookie.includes('session=')
		) {
			localStorage.setItem(
				'anonymous_session_token',
				crypto.randomUUID(),
			);
		}
	}

	/**
	 * Get authentication context message based on endpoint
	 */
	private getAuthContextForEndpoint(endpoint: string): string {
		if (endpoint.includes('/api/agent')) return 'to start building your website';
		if (endpoint.includes('/favorite')) return 'to favorite this app';
		if (endpoint.includes('/star')) return 'to star this app';
		// if (endpoint.includes('/fork')) return 'to fork this app';
		// if (endpoint.includes('/apps')) return 'to access your apps';
		if (endpoint.includes('/profile')) return 'to access your profile';
		if (endpoint.includes('/settings')) return 'to access settings';
		return 'to continue';
	}

	/**
	 * Check if endpoint should trigger auth modal on 401
	 * Auth checking endpoints should not auto-trigger modals
	 */
	private shouldTriggerAuthModal(endpoint: string): boolean {
		// Don't trigger modal for auth state checking endpoints
		if (endpoint === '/api/auth/profile') return false;
		if (endpoint === '/api/auth/providers') return false;
		if (endpoint === '/api/auth/sessions') return false;

		return true;
	}

	private async request<T>(
		endpoint: string,
		options: RequestOptions = {},
        noToast: boolean = false,
	): Promise<ApiResponse<T>> {
		const { data } = await this.requestRaw<T>(endpoint, options, false, noToast);
		if (!data) {
			throw new ApiError(
				500,
				'Internal Error',
				'Unexpected null response data',
				endpoint,
			);
		}
		return data;
	}

	private async requestRaw<T>(
		endpoint: string,
		options: RequestOptions = {},
		isRetry: boolean = false,
        noToast: boolean = false,
	): Promise<{ response: Response; data: ApiResponse<T> | null }> {
		this.ensureSessionToken();

		if (!await this.ensureCsrfToken(options.method || 'GET')) {
			throw new ApiError(
				500,
				'Internal Error',
				'Failed to obtain CSRF token',
				endpoint,
			);
		}

		const url = `${this.baseUrl}${endpoint}`;
		const authHeaders = await this.getAuthHeaders();
		const config: RequestInit = {
			method: options.method || 'GET',
			headers: {
				...this.defaultHeaders,
				...authHeaders,
				...options.headers,
			},
			credentials: options.credentials || 'include',
		};

		if (options.body instanceof Blob) {
			config.body = options.body;
		} else if (options.body) {
			config.body =
				typeof options.body === 'string'
					? options.body
					: JSON.stringify(options.body);
		}

		try {
			const response = await fetch(url, config);

			// For streaming responses, skip JSON parsing if response is ok
			if (options.skipJsonParsing && response.ok) {
				return { response, data: null };
			}

			const data = await response.json() as ApiResponse<T>;

			if (!response.ok) {
                // Token refresh happens transparently on the backend via the
                // HttpOnly cookie. A 401 here means the cookie is gone or the
                // session itself is invalid - no client-side refresh to attempt.

                if (
                    response.status === 401 &&
                    globalAuthModalTrigger &&
                    this.shouldTriggerAuthModal(endpoint)
                ) {
                    const authContext = this.getAuthContextForEndpoint(endpoint);
                    globalAuthModalTrigger(authContext);
                }

                const errorData = data.error;
                if (errorData && errorData.type) {
                    if (
                        errorData.type === SecurityErrorType.CSRF_VIOLATION &&
                        response.status === 403 &&
                        !isRetry
                    ) {
                        this.csrfTokenInfo = null;
                        return this.requestRaw(endpoint, options, true, noToast);
                    }
                    if (!noToast) {
                        toast.error(errorData.message);
                    }
                    switch (errorData.type) {
                        case SecurityErrorType.CSRF_VIOLATION:
                            break;
                        case SecurityErrorType.RATE_LIMITED:
                            // Handle rate limiting
                            console.log('Rate limited', errorData);
                            throw RateLimitExceededError.fromRateLimitError(errorData as unknown as RateLimitError);
                        default:
                            // Security error
                            throw new SecurityError(errorData.type, errorData.message);
                        }
                    }

                    throw new ApiError(
                        response.status,
                        response.statusText,
                        data.error?.message || data.message || 'Request failed',
                        endpoint,
                    );
			}

		    return { response, data };
		} catch (error) {
            console.error(error);
			if (error instanceof ApiError || error instanceof RateLimitExceededError || error instanceof SecurityError) {
				throw error;
			}
			throw new ApiError(
				0,
				'Network Error',
				error instanceof Error ? error.message : 'Unknown error',
				endpoint,
			);
		}
	}

	// ===============================
	// Platform Status API Methods
	// ===============================

	async getPlatformStatus(noToast: boolean = true): Promise<ApiResponse<PlatformStatusData>> {
		return this.request<PlatformStatusData>('/api/status', undefined, noToast);
	}

	// ===============================
	// Platform Capabilities API Methods
	// ===============================

	/**
	 * Get platform capabilities including available features
	 */
	async getCapabilities(noToast: boolean = true): Promise<ApiResponse<CapabilitiesData>> {
		return this.request<CapabilitiesData>('/api/capabilities', undefined, noToast);
	}

	// ===============================
	// Apps API Methods
	// ===============================

	/**
	 * Get all apps for the current user
	 */
	async getUserApps(): Promise<ApiResponse<AppsListData>> {
		return this.request<AppsListData>('/api/apps');
	}

	/**
	 * Get recent apps (last 10)
	 */
	async getRecentApps(): Promise<ApiResponse<AppsListData>> {
		return this.request<AppsListData>('/api/apps/recent');
	}

	/**
	 * Get favorite apps
	 */
	async getFavoriteApps(): Promise<ApiResponse<AppsListData>> {
		return this.request<AppsListData>('/api/apps/favorites');
	}

	/**
	 * Get public apps feed with pagination
	 */
	async getPublicApps(
		params?: PublicAppsParams,
	): Promise<ApiResponse<PublicAppsData>> {
		const queryParams = new URLSearchParams();
		if (params?.page) queryParams.set('page', params.page.toString());
		if (params?.limit) queryParams.set('limit', params.limit.toString());
		if (params?.sort) queryParams.set('sort', params.sort);
		if (params?.order) queryParams.set('order', params.order);
		if (params?.period) queryParams.set('period', params.period);
		if (params?.framework) queryParams.set('framework', params.framework);
		if (params?.search) queryParams.set('search', params.search);
		if (params?.boardId) queryParams.set('boardId', params.boardId);

		const endpoint = `/api/apps/public${queryParams.toString() ? `?${queryParams.toString()}` : ''}`;
		return this.request<PublicAppsData>(endpoint);
	}

	/**
	 * Create a new app
	 */
	async createApp(data: {
		title: string;
		description?: string;
	}): Promise<ApiResponse<CreateAppData>> {
		return this.request<CreateAppData>('/api/apps', {
			method: 'POST',
			body: data,
		});
	}

	/**
	 * Toggle favorite status of an app
	 */
	async toggleFavorite(
		appId: string,
	): Promise<ApiResponse<FavoriteToggleData>> {
		return this.request<FavoriteToggleData>(`/api/apps/${appId}/favorite`, {
			method: 'POST',
		});
	}

	/**
	 * Update app visibility
	 */
	async updateAppVisibility(
		appId: string,
		visibility: App['visibility'],
	): Promise<ApiResponse<UpdateAppVisibilityData>> {
		return this.request<UpdateAppVisibilityData>(
			`/api/apps/${appId}/visibility`,
			{
				method: 'PUT',
				body: { visibility },
			},
		);
	}

	/**
	 * Delete an app
	 */
	async deleteApp(appId: string): Promise<ApiResponse<AppDeleteData>> {
		return this.request<AppDeleteData>(`/api/apps/${appId}`, {
			method: 'DELETE',
		});
	}

	// ===============================
	// App View API Methods
	// ===============================

	/**
	 * Get detailed app information for viewing
	 */
	async getAppDetails(appId: string): Promise<ApiResponse<AppDetailsData>> {
		return this.request<AppDetailsData>(`/api/apps/${appId}`);
	}

	/**
	 * Toggle star status of an app (different from favorite)
	 */
	async toggleAppStar(
		appId: string,
	): Promise<ApiResponse<AppStarToggleData>> {
		return this.request<AppStarToggleData>(`/api/apps/${appId}/star`, {
			method: 'POST',
		});
	}

	/**
	 * Generate a short-lived token for git clone (private repos only)
	 */
	async generateGitCloneToken(
		appId: string,
	): Promise<ApiResponse<GitCloneTokenData>> {
		return this.request<GitCloneTokenData>(`/api/apps/${appId}/git/token`, {
			method: 'POST',
		});
	}

	/**
	 * Generate a short-lived owner-preview token so the owner can open a
	 * private deployed app's URL on a preview subdomain.
	 */
	async generatePreviewToken(
		appId: string,
	): Promise<ApiResponse<PreviewTokenData>> {
		return this.request<PreviewTokenData>(`/api/apps/${appId}/preview-token`, {
			method: 'POST',
		});
	}

	// /**
	//  * Fork an app
	//  */
    // DISABLED: Has been disabled for initial alpha release, for security reasons
	// async forkApp(appId: string): Promise<ApiResponse<ForkAppData>> {
	// 	return this.request<ForkAppData>(`/api/apps/${appId}/fork`, {
	// 		method: 'POST',
	// 	});
	// }

	// ===============================
	// User API Methods
	// ===============================

	/**
	 * Get user apps with pagination
	 */
	async getUserAppsWithPagination(
		params?: UserAppsParams,
	): Promise<ApiResponse<UserAppsData>> {
		const queryParams = new URLSearchParams();
		if (params?.page) queryParams.set('page', params.page.toString());
		if (params?.limit) queryParams.set('limit', params.limit.toString());
		if (params?.sort) queryParams.set('sort', params.sort);
		if (params?.order) queryParams.set('order', params.order);
		if (params?.period) queryParams.set('period', params.period);
		if (params?.framework) queryParams.set('framework', params.framework);
		if (params?.search) queryParams.set('search', params.search);
		if (params?.visibility)
			queryParams.set('visibility', params.visibility);
		if (params?.status) queryParams.set('status', params.status);
		if (params?.teamId) queryParams.set('teamId', params.teamId);

		const endpoint = `/api/user/apps${queryParams.toString() ? `?${queryParams.toString()}` : ''}`;
		return this.request<UserAppsData>(endpoint);
	}

	async createAgentSession(args: CodeGenArgs): Promise<AgentStreamingResponse> {
		try {
			const { response, data } = await this.requestRaw(
				'/api/agent',
				{
					method: 'POST',
					body: args,
					skipJsonParsing: true, // Don't parse JSON for streaming response
				},
				false,
				true,
			);

			// Check if response is ok
			if (!response.ok) {
				// Check if this is a usage limit error
				if (response.status === 429 && data?.error?.errorType === 'USAGE_LIMIT_EXCEEDED') {
					// Emit custom event for usage limit exceeded
					openUpgrade({ reason: 'credits' });
					window.dispatchEvent(new CustomEvent('usage-limit-exceeded', {
						detail: {
							message: data.error.message,
							exceededLimits: data.error.exceededLimits,
							hasUserToken: data.error.hasUserToken,
						}
					}));

					const errorMessage = data.error.message || 'Free tier limits exceeded';
					throw new Error(errorMessage);
				}

				// Parse error response if available
				const errorMessage = data?.error?.message || `Agent creation failed with status: ${response.status}`;
				throw new Error(errorMessage);
			}

			return {
				success: true,
				stream: response
			};
		} catch (error) {
			// Handle any network or parsing errors
			const errorMessage = error instanceof Error ? error.message : 'Failed to create agent session';
			toast.error(errorMessage);

            throw new Error(errorMessage);
		}
	}

	/**
	 * Update user profile
	 */
	async updateProfile(data: {
		displayName?: string;
		username?: string;
		bio?: string;
		timezone?: string;
		theme?: 'light' | 'dark' | 'system';
	}): Promise<ApiResponse<ProfileUpdateData>> {
		return this.request<ProfileUpdateData>('/api/user/profile', {
			method: 'PUT',
			body: data,
		});
	}

	// ===============================
	// Stats API Methods
	// ===============================

	/**
	 * Get user statistics
	 */
	async getUserStats(): Promise<ApiResponse<UserStatsData>> {
		return this.request<UserStatsData>('/api/stats');
	}

	/**
	 * Get user activity timeline
	 */
	async getUserActivity(): Promise<ApiResponse<UserActivityData>> {
		return this.request<UserActivityData>('/api/stats/activity');
	}

	// ===============================
	// Analytics API Methods
	// ===============================

	/**
	 * Get user analytics (AI Gateway costs and usage)
	 */
	async getUserAnalytics(
		userId: string,
		days?: number,
	): Promise<ApiResponse<UserAnalyticsResponseData>> {
		const queryParams = days ? `?days=${days}` : '';
		return this.request<UserAnalyticsResponseData>(
			`/api/user/${userId}/analytics${queryParams}`,
		);
	}

	/**
	 * Get agent analytics (AI Gateway costs and usage for specific app/chat)
	 */
	async getAgentAnalytics(
		agentId: string,
		days?: number,
	): Promise<ApiResponse<AgentAnalyticsResponseData>> {
		const queryParams = days ? `?days=${days}` : '';
		return this.request<AgentAnalyticsResponseData>(
			`/api/agent/${agentId}/analytics${queryParams}`,
		);
	}

	// ===============================
	// Model Config API Methods
	// ===============================

	/**
	 * Get all model configurations
	 */
	async getModelConfigs(): Promise<ApiResponse<ModelConfigsData>> {
		return this.request<ModelConfigsData>('/api/model-configs');
	}

	/**
	 * Get BYOK providers and available models
	 * @param agentAction - Optional agent action to filter models by constraints
	 */
	async getByokProviders(agentAction?: string): Promise<ApiResponse<ByokProvidersData>> {
		const endpoint = agentAction
			? `/api/model-configs/byok-providers?agentAction=${encodeURIComponent(agentAction)}`
			: '/api/model-configs/byok-providers';

		return this.request<ByokProvidersData>(endpoint);
	}

	/**
	 * Get BYOK templates for dynamic provider configuration
	 */
	async getBYOKTemplates(): Promise<ApiResponse<SecretTemplatesData>> {
		return this.request<SecretTemplatesData>(
			'/api/secrets/templates?category=byok',
		);
	}

	/**
	 * Reset model configuration to default
	 */
	async resetModelConfig(
		agentAction: string,
	): Promise<ApiResponse<ModelConfigResetData>> {
		return this.request<ModelConfigResetData>(
			`/api/model-configs/${agentAction}`,
			{
				method: 'DELETE',
			},
		);
	}

	/**
	 * Reset all model configurations to defaults
	 */
	async resetAllModelConfigs(): Promise<ApiResponse<ModelConfigResetData>> {
		return this.request<ModelConfigResetData>(
			'/api/model-configs/reset-all',
			{
				method: 'POST',
			},
		);
	}

	/**
	 * Get specific model configuration
	 */
	async getModelConfig(
		actionKey: string,
	): Promise<ApiResponse<ModelConfigData>> {
		return this.request<ModelConfigData>(`/api/model-configs/${actionKey}`);
	}

	/**
	 * Update model configuration
	 */
	async updateModelConfig(
		actionKey: string,
		config: ModelConfigUpdate,
	): Promise<ApiResponse<ModelConfigUpdateData>> {
		return this.request<ModelConfigUpdateData>(
			`/api/model-configs/${actionKey}`,
			{
				method: 'PUT',
				body: config,
			},
		);
	}

	/**
	 * Test model configuration
	 */
	async testModelConfig(
		actionKey: string,
		tempConfig?: ModelConfigUpdate,
	): Promise<ApiResponse<ModelConfigTestData>> {
		return this.request<ModelConfigTestData>('/api/model-configs/test', {
			method: 'POST',
			body: {
				agentActionName: actionKey,
				useUserKeys: true,
				...(tempConfig && { tempConfig }),
			},
		});
	}

	/**
	 * Reset all model configurations
	 */
	async resetAllConfigs(): Promise<ApiResponse<ModelConfigResetData>> {
		return this.request<ModelConfigResetData>(
			'/api/model-configs/reset-all',
			{
				method: 'POST',
			},
		);
	}

	/**
	 * Get default model configurations
	 */
	async getModelDefaults(): Promise<ApiResponse<ModelConfigDefaultsData>> {
		return this.request<ModelConfigDefaultsData>(
			'/api/model-configs/defaults',
		);
	}

	/**
	 * Delete model configuration
	 */
	async deleteModelConfig(
		actionKey: string,
	): Promise<ApiResponse<ModelConfigDeleteData>> {
		return this.request<ModelConfigDeleteData>(
			`/api/model-configs/${actionKey}`,
			{
				method: 'DELETE',
			},
		);
	}

	// ===============================
	// Model Providers API Methods
	// ===============================

	/**
	 * Get all custom model providers
	 */
	async getModelProviders(): Promise<ApiResponse<ModelProvidersListData>> {
		return this.request<ModelProvidersListData>('/api/user/providers');
	}

	/**
	 * Create a new custom model provider
	 */
	async createModelProvider(
		data: CreateProviderRequest,
	): Promise<ApiResponse<ModelProviderCreateData>> {
		return this.request<ModelProviderCreateData>('/api/user/providers', {
			method: 'POST',
			body: data,
		});
	}

	/**
	 * Update an existing model provider
	 */
	async updateModelProvider(
		providerId: string,
		data: UpdateProviderRequest,
	): Promise<ApiResponse<ModelProviderUpdateData>> {
		return this.request<ModelProviderUpdateData>(
			`/api/user/providers/${providerId}`,
			{
				method: 'PUT',
				body: data,
			},
		);
	}

	/**
	 * Delete a model provider
	 */
	async deleteModelProvider(
		providerId: string,
	): Promise<ApiResponse<ModelProviderDeleteData>> {
		return this.request<ModelProviderDeleteData>(
			`/api/user/providers/${providerId}`,
			{
				method: 'DELETE',
			},
		);
	}

	/**
	 * Test a model provider connection
	 */
	async testModelProvider(
		data: TestProviderRequest,
	): Promise<ApiResponse<ModelProviderTestData>> {
		return this.request<ModelProviderTestData>('/api/user/providers/test', {
			method: 'POST',
			body: data,
		});
	}

	// ===============================
	// Secrets API Methods
	// ===============================

	/**
	 * Get secret templates for BYOK providers
	 */
	async getSecretTemplates(): Promise<ApiResponse<SecretTemplatesData>> {
		return this.request<SecretTemplatesData>('/api/secrets/templates');
	}

	// ===============================
	// Vault API Methods
	// ===============================

	async getVaultStatus(): Promise<ApiResponse<VaultStatusResponse>> {
		return this.request<VaultStatusResponse>('/api/vault/status');
	}

	async getVaultConfig(): Promise<ApiResponse<{ config: VaultConfigResponse }>> {
		return this.request<{ config: VaultConfigResponse }>('/api/vault/config');
	}

	async setupVault(data: {
		kdfAlgorithm: 'argon2id' | 'webauthn-prf';
		kdfSalt: string;
		kdfParams?: { time: number; mem: number; parallelism: number };
		prfCredentialId?: string;
		prfSalt?: string;
		encryptedRecoveryCodes?: string;
		recoveryCodesNonce?: string;
		verificationBlob: string;
		verificationNonce: string;
	}): Promise<ApiResponse<{ success: boolean }>> {
		return this.request<{ success: boolean }>('/api/vault/setup', {
			method: 'POST',
			body: data,
		});
	}

	async resetVault(): Promise<ApiResponse<{ success: boolean }>> {
		return this.request<{ success: boolean }>('/api/vault/reset', {
			method: 'POST',
		});
	}

	/**
	 * Initiate GitHub OAuth authorization for user repository access
	 * This redirects to GitHub OAuth
	 */
	initiateGitHubOAuth(): void {
		const oauthUrl = new URL('/api/github-app/authorize', window.location.origin);
		window.location.href = oauthUrl.toString();
	}

	/**
	 * Initiate GitHub export with OAuth flow
	 * Returns authorization URL for redirect
	 */
	async initiateGitHubExport(data: {
		repositoryName: string;
		description?: string;
		isPrivate?: boolean;
		agentId: string;
	}): Promise<ApiResponse<{
		authUrl?: string;
		success?: boolean;
		repositoryUrl?: string;
		skippedOAuth?: boolean;
		alreadyExists?: boolean;
		existingRepositoryUrl?: string;
	}>> {
		return this.request('/api/github-app/export', {
			method: 'POST',
			body: data,
		});
	}

	/**
	 * Check remote repository status
	 */
	async checkRemoteStatus(data: {
		repositoryUrl: string;
		agentId: string;
	}): Promise<ApiResponse<{
		compatible: boolean;
		behindBy: number;
		aheadBy: number;
		divergedCommits: Array<{
			sha: string;
			message: string;
			author: string;
			date: string;
		}>;
	}>> {
		return this.request('/api/github-app/check-remote', {
			method: 'POST',
			body: data,
		});
	}

	// ===============================
	// Agent/CodeGen API Methods
	// ===============================
	/**
	 * Connect to existing agent
	 */
	async connectToAgent(
		agentId: string,
	): Promise<ApiResponse<AgentConnectionData>> {
		return this.request<AgentConnectionData>(
			`/api/agent/${agentId}/connect`,
		);
	}

	/**
	 * Deploy preview
	 */
	async deployPreview(
		agentId: string,
	): Promise<ApiResponse<AgentPreviewResponse>> {
		return this.request<AgentPreviewResponse>(
			`/api/agent/${agentId}/preview`,
		);
	}

	// ===============================
	// App Database (DB tab) API
	// ===============================

	/**
	 * List tables in the generated app's Durable Object SQLite storage
	 * for the current branch.
	 */
	async listAppTables(
		agentId: string,
		branch?: string,
	): Promise<ApiResponse<ListAppTablesResponse>> {
		const params = new URLSearchParams();
		if (branch) params.set('branch', branch);
		const qs = params.toString();
		return this.request<ListAppTablesResponse>(
			`/api/agent/${agentId}/db/tables${qs ? `?${qs}` : ''}`,
		);
	}

	/**
	 * List the branches of the app's workspace repo (for the Repo tab's
	 * branch selector). Read-only.
	 */
	async listAppBranches(
		agentId: string,
	): Promise<ApiResponse<ListAppBranchesResponse>> {
		return this.request<ListAppBranchesResponse>(
			`/api/agent/${agentId}/branches`,
		);
	}

	/**
	 * Read rows from a table inside the App's DO. Paginated, read-only.
	 */
	async queryAppTable(
		agentId: string,
		args: {
			table: string;
			limit?: number;
			offset?: number;
			orderBy?: string;
			orderDir?: 'asc' | 'desc';
			branch?: string;
		},
	): Promise<ApiResponse<QueryAppTableResponse>> {
		const params = new URLSearchParams();
		params.set('table', args.table);
		if (args.limit !== undefined) params.set('limit', String(args.limit));
		if (args.offset !== undefined) params.set('offset', String(args.offset));
		if (args.orderBy) params.set('orderBy', args.orderBy);
		if (args.orderDir) params.set('orderDir', args.orderDir);
		if (args.branch) params.set('branch', args.branch);
		return this.request<QueryAppTableResponse>(
			`/api/agent/${agentId}/db/query?${params.toString()}`,
		);
	}

	/**
	 * Drop every user table inside the App's Durable Object. The next
	 * request to the App recreates whatever schema its startup `CREATE
	 * TABLE IF NOT EXISTS` defines.
	 */
	async wipeAppDatabase(
		agentId: string,
		opts: { branch?: string } = {},
	): Promise<ApiResponse<WipeAppDatabaseResponse>> {
		const body: Record<string, unknown> = {};
		if (opts.branch) body.branch = opts.branch;
		return this.request<WipeAppDatabaseResponse>(
			`/api/agent/${agentId}/db/wipe`,
			{
				method: 'POST',
				body: JSON.stringify(body),
			},
		);
	}

	// ===============================
	// Session Management API Methods
	// ===============================

	/**
	 * Get active user sessions
	 */
	async getActiveSessions(): Promise<ApiResponse<ActiveSessionsData>> {
		return this.request<ActiveSessionsData>('/api/auth/sessions');
	}

	/**
	 * Revoke a specific session
	 */
	async revokeSession(
		sessionId: string,
	): Promise<ApiResponse<{ message: string }>> {
		return this.request<{ message: string }>(
			`/api/auth/sessions/${sessionId}`,
			{
				method: 'DELETE',
			},
		);
	}

	// ===============================
	// API Keys Management Methods
	// ===============================

	/**
	 * Get user API keys
	 */
	async getApiKeys(): Promise<ApiResponse<ApiKeysData>> {
		return this.request<ApiKeysData>('/api/auth/api-keys');
	}

	/**
	 * Create a new API key
	 */
	async createApiKey(data: {
		name: string;
	}): Promise<
		ApiResponse<{
			key: string;
			keyPreview: string;
			name: string;
			message: string;
		}>
	> {
		return this.request<{
			key: string;
			keyPreview: string;
			name: string;
			message: string;
		}>('/api/auth/api-keys', {
			method: 'POST',
			body: data,
		});
	}

	/**
	 * Revoke an API key
	 */
	async revokeApiKey(
		keyId: string,
	): Promise<ApiResponse<{ message: string }>> {
		return this.request<{ message: string }>(
			`/api/auth/api-keys/${keyId}`,
			{
				method: 'DELETE',
			},
		);
	}

	// ===============================
	// Authentication API Methods
	// ===============================

	/**
	 * Login with email and password
	 */
	async loginWithEmail(credentials: {
		email: string;
		password: string;
	}): Promise<ApiResponse<LoginResponseData>> {
		return this.request<LoginResponseData>('/api/auth/login', {
			method: 'POST',
			body: credentials,
		});
	}

	/**
	 * Email a one-time sign-in code
	 */
	async requestEmailCode(email: string): Promise<ApiResponse<{ sent: boolean }>> {
		return this.request<{ sent: boolean }>('/api/auth/email-code/request', {
			method: 'POST',
			body: { email },
		});
	}

	/**
	 * Sign in with an emailed one-time code
	 */
	async verifyEmailCode(email: string, code: string): Promise<ApiResponse<LoginResponseData>> {
		return this.request<LoginResponseData>('/api/auth/email-code/verify', {
			method: 'POST',
			body: { email, code },
		});
	}

	/**
	 * Register a new user
	 */
	async register(data: {
		email: string;
		password: string;
		name?: string;
	}): Promise<ApiResponse<RegisterResponseData>> {
		return this.request<RegisterResponseData>('/api/auth/register', {
			method: 'POST',
			body: data,
		});
	}

	/**
	 * Get CSRF token
	 */
	async getCsrfToken(): Promise<ApiResponse<CsrfTokenResponseData>> {
		return this.request<CsrfTokenResponseData>('/api/auth/csrf-token');
	}

	/**
	 * Get current user profile
	 */
	async getProfile(noToast: boolean = false): Promise<ApiResponse<ProfileResponseData>> {
		return this.request<ProfileResponseData>('/api/auth/profile', undefined, noToast);
	}

	/**
	 * Logout current user
	 */
	async logout(): Promise<ApiResponse<{ message: string }>> {
		return this.request<{ message: string }>('/api/auth/logout', {
			method: 'POST',
		});
	}

	/**
	 * Get available authentication providers
	 */
	async getAuthProviders(): Promise<ApiResponse<AuthProvidersResponseData>> {
		return this.request<AuthProvidersResponseData>('/api/auth/providers');
	}

	/**
	 * Initiate OAuth flow (redirects to provider)
	 */
	initiateOAuth(provider: OAuthProvider, redirectUrl?: string): void {
		const oauthUrl = new URL(
			`/api/auth/oauth/${provider}`,
			window.location.origin,
		);
		if (redirectUrl) {
			oauthUrl.searchParams.set('redirect_url', redirectUrl);
		}

		// Redirect to OAuth provider
		window.location.href = oauthUrl.toString();
	}

	/**
	 * Get the current user's linked OAuth identities
	 */
	async getLinkedIdentities(): Promise<ApiResponse<LinkedIdentitiesData>> {
		return this.request<LinkedIdentitiesData>('/api/auth/identities');
	}

	/**
	 * Unlink an OAuth provider from the current user
	 */
	async unlinkProvider(
		provider: OAuthProvider,
	): Promise<ApiResponse<{ message: string }>> {
		return this.request<{ message: string }>(
			`/api/auth/identities/${provider}`,
			{
				method: 'DELETE',
			},
		);
	}

	/**
	 * Initiate an authenticated account-link flow (redirects to provider)
	 */
	initiateProviderLink(provider: OAuthProvider): void {
		const linkUrl = new URL(
			`/api/auth/link/${provider}`,
			window.location.origin,
		);
		window.location.href = linkUrl.toString();
	}

	// ===============================
	// Usage Limits API Methods
	// ===============================

	/**
	 * Get user's usage limits and Cloudflare credits
	 */
	async getLimitsUsage(): Promise<ApiResponse<any>> {
		return this.request<any>('/api/limits/usage');
	}
	
	// ===============================
	// Credit pack payments (Razorpay)
	// ===============================

		async getBillingStatus(): Promise<ApiResponse<BillingStatusData>> {
		return this.request<BillingStatusData>('/api/payments/status');
	}

	/** Founding places taken and left, for the public pages. */
	async getFoundingStatus(): Promise<ApiResponse<FoundingStatusData>> {
		return this.request<FoundingStatusData>('/api/founding');
	}

	async createSubscription(plan: PaidPlanId): Promise<ApiResponse<SubscribeData>> {
		return this.request<SubscribeData>('/api/payments/subscribe', { method: 'POST', body: { plan } });
	}

	async cancelSubscription(plan: PaidPlanId): Promise<ApiResponse<{ result: 'cancelling' | 'nothing' }>> {
		return this.request<{ result: 'cancelling' | 'nothing' }>('/api/payments/cancel', { method: 'POST', body: { plan } });
	}

	async confirmSubscription(paymentId: string, subscriptionId: string, signature: string): Promise<ApiResponse<{ plan: PaidPlanId }>> {
		return this.request<{ plan: PaidPlanId }>('/api/payments/confirm', { method: 'POST', body: { paymentId, subscriptionId, signature } });
	}

	async confirmPack(paymentId: string, orderId: string, signature: string): Promise<ApiResponse<{ credits: number }>> {
		return this.request<{ credits: number }>('/api/payments/confirm-pack', { method: 'POST', body: { paymentId, orderId, signature } });
	}

	async getAdminOverview(): Promise<ApiResponse<{ overview: AdminOverviewData; logins: AdminLogin[] }>> {
		return this.request<{ overview: AdminOverviewData; logins: AdminLogin[] }>('/api/admin/overview');
	}

	async getAdminUsers(query: string, offset: number): Promise<ApiResponse<{ users: AdminUserRow[]; total: number }>> {
		return this.request<{ users: AdminUserRow[]; total: number }>(`/api/admin/users?q=${encodeURIComponent(query)}&offset=${offset}`);
	}

	async getAdminAppPreview(appId: string): Promise<ApiResponse<{ url: string }>> {
		return this.request<{ url: string }>(`/api/admin/apps/${encodeURIComponent(appId)}/preview`);
	}

	async getAdminUser(id: string): Promise<ApiResponse<{ detail: AdminUserDetail }>> {
		return this.request<{ detail: AdminUserDetail }>(`/api/admin/users/${encodeURIComponent(id)}`);
	}

	async createCreditOrder(packId: string): Promise<ApiResponse<CreditOrderData>> {
		return this.request<CreditOrderData>('/api/payments/order', { method: 'POST', body: { packId } });
	}

	// ===============================
	// Troop: John (ads) and Maria (support)
	// ===============================

	async scanSite(link: string): Promise<ApiResponse<BroScan>> {
		return this.request<BroScan>('/api/scan', { method: 'POST', body: { link } });
	}

	async leoPlan(appId: string, filters: LeoFilters): Promise<ApiResponse<LeoPlan>> {
		return this.request<LeoPlan>(`/api/growth/${encodeURIComponent(appId)}/leo`, { method: 'POST', body: filters });
	}

	async ritaReviews(appId: string, reviews: string, tone: 'warm' | 'formal' | 'short'): Promise<ApiResponse<RitaReviewReport>> {
		return this.request<RitaReviewReport>(`/api/growth/${encodeURIComponent(appId)}/rita/reviews`, { method: 'POST', body: { reviews, tone } });
	}

	async ritaReply(appId: string, review: string, rating: number | null): Promise<ApiResponse<RitaReply>> {
		return this.request<RitaReply>(`/api/growth/${encodeURIComponent(appId)}/rita/reply`, { method: 'POST', body: { review, rating } });
	}

	async ritaWatch(appId: string, competitors: string[]): Promise<ApiResponse<RitaWatch>> {
		return this.request<RitaWatch>(`/api/growth/${encodeURIComponent(appId)}/rita/watch`, { method: 'POST', body: { competitors } });
	}

	async saveScan(scan: BroScan): Promise<ApiResponse<{ siteId: string; brand: PlanBrand }>> {
		const { name, url, about, tone, audience, products, colors } = scan;
		return this.request<{ siteId: string; brand: PlanBrand }>('/api/scan/save', { method: 'POST', body: { name, url, about, tone, audience, products, colors } });
	}

	async getTroopAchievements(): Promise<ApiResponse<TroopAchievement[]>> {
		return this.request<TroopAchievement[]>('/api/troop/achievements');
	}

	async getOwnerLeads(): Promise<ApiResponse<{ leads: OwnerLead[] }>> {
		return this.request<{ leads: OwnerLead[] }>('/api/troop/leads');
	}

	async getTroopToday(): Promise<ApiResponse<TroopToday>> {
		return this.request<TroopToday>('/api/troop/today');
	}

	async getTroopSites(includeBusinesses = false): Promise<ApiResponse<TroopSitesData>> {
		return this.request<TroopSitesData>(includeBusinesses ? '/api/troop/sites?businesses=1' : '/api/troop/sites');
	}

	async addTroopBusiness(name: string, url: string, about: string): Promise<ApiResponse<TroopSite>> {
		return this.request<TroopSite>('/api/troop/business', { method: 'POST', body: { name, url, about } });
	}

	async getMetaStatus(): Promise<ApiResponse<MetaStatus>> {
		return this.request<MetaStatus>('/api/meta/status');
	}

	async getMetaConnectUrl(mode: 'post' | 'ads' | 'wa' = 'post'): Promise<ApiResponse<{ url: string }>> {
		return this.request<{ url: string }>(mode === 'post' ? '/api/meta/connect' : `/api/meta/connect?ads=${mode === 'wa' ? 'wa' : '1'}`);
	}

	async autoConnectAnni(number: string, appId: string): Promise<ApiResponse<AnniStatus>> {
		return this.request<AnniStatus>('/api/anni/auto-connect', { method: 'POST', body: { number, appId } });
	}

	async writeCaption(appId: string, note: string): Promise<ApiResponse<{ caption: string; headline: string; cta: string }>> {
		return this.request<{ caption: string; headline: string; cta: string }>(`/api/plan/${encodeURIComponent(appId)}/caption`, { method: 'POST', body: { note } });
	}

	async requestEdit(
		appId: string,
		body: { kind: 'image' | 'video'; instruction: string; seconds: number; image?: string; width?: number; height?: number },
	): Promise<ApiResponse<EditRequestResult>> {
		return this.request<EditRequestResult>(`/api/plan/${encodeURIComponent(appId)}/edit-request`, { method: 'POST', body });
	}

	async suggestEdits(appId: string, facts: EditFacts): Promise<ApiResponse<EditPlan>> {
		return this.request<EditPlan>(`/api/plan/${encodeURIComponent(appId)}/edit-options`, { method: 'POST', body: facts });
	}

	async getOnboarding(): Promise<ApiResponse<OnboardingData>> {
		return this.request<OnboardingData>('/api/onboarding');
	}

	async recommendTeam(goals: string[]): Promise<ApiResponse<{ recommended: AgentId[] }>> {
		return this.request<{ recommended: AgentId[] }>('/api/onboarding/recommend', { method: 'POST', body: { goals } });
	}

	async saveOnboarding(need: string, agents: AgentId[]): Promise<ApiResponse<OnboardingData>> {
		return this.request<OnboardingData>('/api/onboarding', { method: 'POST', body: { need, agents } });
	}

	async startTrial(agent: AgentId): Promise<ApiResponse<OnboardingData>> {
		return this.request<OnboardingData>('/api/onboarding/trial', { method: 'POST', body: { agent } });
	}

	async getMetaAds(): Promise<ApiResponse<{ ads: MetaAdRow[] }>> {
		return this.request<{ ads: MetaAdRow[] }>('/api/meta/ads');
	}

	async launchMetaAd(body: MetaAdRequest): Promise<ApiResponse<{ ad: MetaAdRow }>> {
		return this.request<{ ad: MetaAdRow }>('/api/meta/ads', { method: 'POST', body });
	}

	async getAnniStatus(): Promise<ApiResponse<AnniStatus>> {
		return this.request<AnniStatus>('/api/anni/status');
	}

	async connectAnni(body: { phoneNumberId: string; accessToken: string; appId: string }): Promise<ApiResponse<AnniStatus>> {
		return this.request<AnniStatus>('/api/anni/connect', { method: 'POST', body });
	}

	async disconnectAnni(): Promise<ApiResponse<{ ok: boolean }>> {
		return this.request<{ ok: boolean }>('/api/anni/connection', { method: 'DELETE' });
	}

	async setAnniAutoReply(on: boolean): Promise<ApiResponse<{ ok: boolean }>> {
		return this.request<{ ok: boolean }>('/api/anni/auto-reply', { method: 'POST', body: { on } });
	}

	async getAnniChat(id: string): Promise<ApiResponse<{ messages: AnniMessage[] }>> {
		return this.request<{ messages: AnniMessage[] }>(`/api/anni/chats/${encodeURIComponent(id)}`);
	}

	async replyAnniChat(id: string, text: string): Promise<ApiResponse<{ ok: boolean }>> {
		return this.request<{ ok: boolean }>(`/api/anni/chats/${encodeURIComponent(id)}/reply`, { method: 'POST', body: { text } });
	}

	async disconnectMeta(): Promise<ApiResponse<{ ok: boolean }>> {
		return this.request<{ ok: boolean }>('/api/meta/connection', { method: 'DELETE' });
	}

	async getSocialStatus(): Promise<ApiResponse<SocialStatus>> {
		return this.request<SocialStatus>('/api/social/status');
	}

	async connectSocial(platform: ConnectPlatform): Promise<ApiResponse<{ url: string }>> {
		return this.request<{ url: string }>(`/api/social/connect/${platform}`);
	}

	async disconnectSocial(platform: ConnectPlatform): Promise<ApiResponse<{ ok: boolean }>> {
		return this.request<{ ok: boolean }>(`/api/social/connection/${platform}`, { method: 'DELETE' });
	}

	async writePlatformCaptions(appId: string, text: string, video: boolean): Promise<ApiResponse<PlatformCaptions>> {
		return this.request<PlatformCaptions>('/api/social/captions', { method: 'POST', body: { appId, text, video } });
	}

	/** A lasting public address for the picture or video, and the business link, for share buttons. */
	async prepareShare(appId: string, media: { image?: string; videoId?: string }): Promise<ApiResponse<{ url: string; link: string }>> {
		return this.request<{ url: string; link: string }>('/api/social/media', { method: 'POST', body: { appId, ...media } });
	}

	async postSocial(body: SocialPostRequest): Promise<ApiResponse<{ posts: SocialPostRow[] }>> {
		return this.request<{ posts: SocialPostRow[] }>('/api/social/post', { method: 'POST', body });
	}

	async getNetworkAds(): Promise<ApiResponse<{ ads: NetworkAdRow[] }>> {
		return this.request<{ ads: NetworkAdRow[] }>('/api/social/ads');
	}

	async getYouTubeVideos(): Promise<ApiResponse<{ videos: ChannelVideo[] }>> {
		return this.request<{ videos: ChannelVideo[] }>('/api/social/youtube-videos');
	}

	async writeNetworkAd(appId: string, kind: AdKind, goal: string): Promise<ApiResponse<{ copy: AdCopy; link: string }>> {
		return this.request<{ copy: AdCopy; link: string }>('/api/social/ads/write', { method: 'POST', body: { appId, kind, goal } });
	}

	async launchNetworkAd(body: NetworkAdRequest): Promise<ApiResponse<{ ad: NetworkAdRow }>> {
		return this.request<{ ad: NetworkAdRow }>('/api/social/ads', { method: 'POST', body });
	}

	async setNetworkAdRunning(id: string, running: boolean): Promise<ApiResponse<{ ad: NetworkAdRow }>> {
		return this.request<{ ad: NetworkAdRow }>(`/api/social/ads/${encodeURIComponent(id)}/running`, { method: 'POST', body: { running } });
	}

	async getNetworkAdResults(id: string): Promise<ApiResponse<AdResults>> {
		return this.request<AdResults>(`/api/social/ads/${encodeURIComponent(id)}/results`);
	}

	async postToMeta(body: MetaPostRequest): Promise<ApiResponse<{ post: MetaPostRow }>> {
		return this.request<{ post: MetaPostRow }>('/api/meta/post', { method: 'POST', body });
	}

	async cancelMetaPost(id: string): Promise<ApiResponse<{ ok: boolean }>> {
		return this.request<{ ok: boolean }>(`/api/meta/post/${encodeURIComponent(id)}`, { method: 'DELETE' });
	}

	async getPlan(appId: string): Promise<ApiResponse<PlanData>> {
		return this.request<PlanData>(`/api/plan/${encodeURIComponent(appId)}`);
	}

	async learnBrand(appId: string, link: string): Promise<ApiResponse<{ brand: PlanBrand }>> {
		return this.request<{ brand: PlanBrand }>(`/api/plan/${encodeURIComponent(appId)}/brand`, { method: 'POST', body: { link } });
	}

	async saveBrand(appId: string, edits: Pick<PlanBrand, 'about' | 'tone' | 'audience' | 'products' | 'upiId'>): Promise<ApiResponse<{ brand: PlanBrand }>> {
		return this.request<{ brand: PlanBrand }>(`/api/plan/${encodeURIComponent(appId)}/brand`, { method: 'PUT', body: edits });
	}

	async generatePlan(appId: string, focus: string): Promise<ApiResponse<PlanData>> {
		return this.request<PlanData>(`/api/plan/${encodeURIComponent(appId)}/generate`, { method: 'POST', body: { focus } });
	}

	async editPlanItem(id: string, body: { caption?: string; day?: string; skip?: boolean }): Promise<ApiResponse<{ ok: boolean }>> {
		return this.request<{ ok: boolean }>(`/api/plan/item/${encodeURIComponent(id)}`, { method: 'PATCH', body });
	}

	async remakePlanItem(appId: string, id: string, instruction: string): Promise<ApiResponse<{ item: PlanItem }>> {
		return this.request<{ item: PlanItem }>(`/api/plan/${encodeURIComponent(appId)}/item/${encodeURIComponent(id)}/remake`, { method: 'POST', body: { instruction } });
	}

	async approvePlanItem(id: string, body: { message: string; target: MetaTarget; image?: string; video?: string }): Promise<ApiResponse<{ item: PlanItem }>> {
		return this.request<{ item: PlanItem }>(`/api/plan/item/${encodeURIComponent(id)}/approve`, { method: 'POST', body });
	}

	async getDomain(appId: string): Promise<ApiResponse<{ domain: DomainState | null }>> {
		return this.request<{ domain: DomainState | null }>(`/api/domains/${encodeURIComponent(appId)}`);
	}

	async connectDomain(appId: string, hostname: string): Promise<ApiResponse<{ domain: DomainState }>> {
		return this.request<{ domain: DomainState }>(`/api/domains/${encodeURIComponent(appId)}`, { method: 'POST', body: { hostname } });
	}

	async searchDomainShop(q: string): Promise<ApiResponse<{ offers: DomainOffer[]; freeYear: boolean; practice: boolean }>> {
		return this.request<{ offers: DomainOffer[]; freeYear: boolean; practice: boolean }>(`/api/domain-shop/search?q=${encodeURIComponent(q)}`);
	}

	async buyDomain(appId: string, domain: string, contact: RegistrantContact): Promise<ApiResponse<DomainBuyResult>> {
		return this.request<DomainBuyResult>('/api/domain-shop/buy', { method: 'POST', body: { appId, domain, contact } });
	}

	async confirmDomainPayment(paymentId: string, orderId: string, signature: string): Promise<ApiResponse<{ domain: OwnedDomain }>> {
		return this.request<{ domain: OwnedDomain }>('/api/domain-shop/confirm', { method: 'POST', body: { paymentId, orderId, signature } });
	}

	async getMyDomains(): Promise<ApiResponse<{ domains: OwnedDomain[] }>> {
		return this.request<{ domains: OwnedDomain[] }>('/api/domain-shop/mine');
	}

	async removeDomain(appId: string): Promise<ApiResponse<{ ok: boolean }>> {
		return this.request<{ ok: boolean }>(`/api/domains/${encodeURIComponent(appId)}`, { method: 'DELETE' });
	}

	async generateLouieImage(body: { appId: string; prompt: string; style?: string; pick?: number }): Promise<ApiResponse<{ image: string; logo?: string }>> {
		return this.request<{ image: string; logo?: string }>('/api/louie/image', { method: 'POST', body });
	}

	async generateLouieAds(body: LouieRequest): Promise<ApiResponse<LouiePack>> {
		return this.request<LouiePack>('/api/louie/generate', { method: 'POST', body });
	}

	async askCouncil(appId: string, question: string): Promise<ApiResponse<CouncilResult>> {
		return this.request<CouncilResult>('/api/louie/council', { method: 'POST', body: { appId, question } });
	}

	async getLouiePacks(appId: string): Promise<ApiResponse<{ packs: LouiePack[] }>> {
		return this.request<{ packs: LouiePack[] }>(`/api/louie/packs?appId=${encodeURIComponent(appId)}`);
	}

	async getTeam(): Promise<ApiResponse<TeamData>> {
		return this.request<TeamData>('/api/team');
	}

	async renameTeamMember(agentId: TeamMemberId, name: string): Promise<ApiResponse<{ name: string }>> {
		return this.request<{ name: string }>('/api/team/name', { method: 'PUT', body: { agentId, name } });
	}

	async buyItem(itemId: string): Promise<ApiResponse<{ ok: boolean }>> {
		return this.request<{ ok: boolean }>('/api/team/wardrobe/buy', { method: 'POST', body: { itemId } });
	}

	async wearItem(agentId: TeamMemberId, slot: WardrobeSlot, itemId: string | null): Promise<ApiResponse<{ ok: boolean }>> {
		return this.request<{ ok: boolean }>('/api/team/wardrobe/wear', { method: 'POST', body: { agentId, slot, itemId } });
	}

	/** Studio-quality speech for a teammate; null when the studio voice is not set up or busy. */
	async speakAudio(text: string, lang: string, speaker: VoiceSpeaker): Promise<Blob | null> {
		try {
			const { response } = await this.requestRaw<unknown>('/api/voice/speak', { method: 'POST', body: { text, lang, speaker }, skipJsonParsing: true }, false, true);
			return response.ok ? await response.blob() : null;
		} catch {
			return null;
		}
	}

	async getWhatsAppLine(): Promise<ApiResponse<WhatsAppLineStatus>> {
		return this.request<WhatsAppLineStatus>('/api/admin/whatsapp-line', {}, true);
	}

	async connectWhatsAppLine(): Promise<ApiResponse<WhatsAppLineStatus>> {
		return this.request<WhatsAppLineStatus>('/api/admin/whatsapp-line/connect', { method: 'POST' }, true);
	}

	async getOwnerWhatsApp(): Promise<ApiResponse<OwnerWhatsAppData>> {
		return this.request<OwnerWhatsAppData>('/api/me/whatsapp', {}, true);
	}

	async saveOwnerWhatsApp(number: string): Promise<ApiResponse<OwnerWhatsAppData>> {
		return this.request<OwnerWhatsAppData>('/api/me/whatsapp', { method: 'POST', body: { number } }, true);
	}

	async removeOwnerWhatsApp(): Promise<ApiResponse<OwnerWhatsAppData>> {
		return this.request<OwnerWhatsAppData>('/api/me/whatsapp', { method: 'DELETE' }, true);
	}

	/** Sends one recorded request (WAV) and returns what was said. */
	async getAccounts(appId: string): Promise<ApiResponse<AccountsData>> {
		return this.request<AccountsData>(`/api/accounts/${encodeURIComponent(appId)}`, { method: 'GET' });
	}

	async saveBusinessContact(appId: string, contact: BusinessContact): Promise<ApiResponse<BusinessContact>> {
		return this.request<BusinessContact>(`/api/accounts/${encodeURIComponent(appId)}/contact`, { method: 'POST', body: contact });
	}

	async draftBill(appId: string, said: string): Promise<ApiResponse<BillDraft>> {
		return this.request<BillDraft>(`/api/accounts/${encodeURIComponent(appId)}/draft`, { method: 'POST', body: { said } });
	}

	async createBill(appId: string, bill: BillInput): Promise<ApiResponse<Bill>> {
		return this.request<Bill>(`/api/accounts/${encodeURIComponent(appId)}/bills`, { method: 'POST', body: bill });
	}

	async getBooks(appId: string, month: string): Promise<ApiResponse<BooksData>> {
		return this.request<BooksData>(`/api/accounts/${encodeURIComponent(appId)}/books?month=${encodeURIComponent(month)}`);
	}

	async addExpense(appId: string, body: ExpenseInput): Promise<ApiResponse<Expense>> {
		return this.request<Expense>(`/api/accounts/${encodeURIComponent(appId)}/expenses`, { method: 'POST', body });
	}

	async deleteExpense(id: string): Promise<ApiResponse<{ ok: boolean }>> {
		return this.request<{ ok: boolean }>(`/api/expenses/${encodeURIComponent(id)}`, { method: 'DELETE' });
	}

	/** Arjun reads a receipt photo into an expense to check and save. */
	async readReceipt(appId: string, photo: Blob): Promise<ApiResponse<Partial<ExpenseInput>>> {
		return this.request<Partial<ExpenseInput>>(`/api/accounts/${encodeURIComponent(appId)}/receipt`, { method: 'POST', body: photo, headers: { 'Content-Type': photo.type || 'image/jpeg' } });
	}

	async addBillPayment(id: string, body: { amount: number; method: PaymentMethod; note: string }): Promise<ApiResponse<{ paid: number; balance: number; payments: BillPayment[] }>> {
		return this.request<{ paid: number; balance: number; payments: BillPayment[] }>(`/api/bills/${encodeURIComponent(id)}/payments`, { method: 'POST', body });
	}

	async setBillStatus(id: string, status: BillStatus): Promise<ApiResponse<{ ok: boolean }>> {
		return this.request<{ ok: boolean }>(`/api/bills/${encodeURIComponent(id)}/status`, { method: 'POST', body: { status } });
	}

	async getPublicBill(token: string): Promise<ApiResponse<PublicBill>> {
		return this.request<PublicBill>(`/api/public/bills/${encodeURIComponent(token)}`, { method: 'GET' }, true);
	}

	async makeBrandKit(appId: string, logoColours: string[] = []): Promise<ApiResponse<BrandKit>> {
		return this.request<BrandKit>(`/api/design/${encodeURIComponent(appId)}/kit`, { method: 'POST', body: { logoColours } });
	}

	async makeLogoIdeas(appId: string, style: LogoStyle, wish: string, mode: 'symbol' | 'full' = 'symbol', colours: string[] = []): Promise<ApiResponse<{ images: string[] }>> {
		return this.request<{ images: string[] }>(`/api/design/${encodeURIComponent(appId)}/logos`, { method: 'POST', body: { style, wish, mode, colours } });
	}

	/** Changes a logo the way the owner asks. */
	async refineLogo(appId: string, image: string, instruction: string): Promise<ApiResponse<{ image: string }>> {
		return this.request<{ image: string }>(`/api/design/${encodeURIComponent(appId)}/refine`, { method: 'POST', body: { image, instruction } });
	}

	/** A photograph for behind a design's words. */
	async makeDesignBackground(appId: string, body: { wish: string; width: number; height: number; colours: string[] }): Promise<ApiResponse<{ image: string }>> {
		return this.request<{ image: string }>(`/api/design/${encodeURIComponent(appId)}/background`, { method: 'POST', body });
	}

	async writeDesign(appId: string, kind: DesignKind, wish: string): Promise<ApiResponse<DesignCopy>> {
		return this.request<DesignCopy>(`/api/design/${encodeURIComponent(appId)}/write`, { method: 'POST', body: { kind, wish } });
	}

	/** Which extra upload sources this site has set up. */
	async getUploadConfig(): Promise<ApiResponse<UploadConfigData>> {
		return this.request<UploadConfigData>('/api/uploads/config', { method: 'GET' }, true);
	}

	/** Reads the words from a document the user attached. */
	async readUpload(file: File, length: 'short' | 'full' = 'short'): Promise<ApiResponse<DocumentTextData>> {
		return this.request<DocumentTextData>(`/api/uploads/read${length === 'full' ? '?length=full' : ''}`, { method: 'POST', body: file, headers: { 'Content-Type': file.type || 'application/octet-stream', 'X-File-Name': encodeURIComponent(file.name) } });
	}

	/** John's video library: raw clips, his edits and the approved ones. */
	async getVideos(appId: string): Promise<ApiResponse<VideoLibraryData>> {
		return this.request<VideoLibraryData>(`/api/videos/${encodeURIComponent(appId)}`);
	}

	/** Uploads a video with progress, which large phone clips need. */
	async uploadVideo(appId: string, file: Blob, meta: VideoUploadMeta, onProgress: (done: number) => void): Promise<VideoRow> {
		await this.ensureCsrfToken('POST');
		const headers = await this.getAuthHeaders();
		return new Promise<VideoRow>((resolve, reject) => {
			const xhr = new XMLHttpRequest();
			xhr.open('POST', `${this.baseUrl}/api/videos/${encodeURIComponent(appId)}`);
			xhr.withCredentials = true;
			for (const [k, v] of Object.entries(headers)) xhr.setRequestHeader(k, v);
			xhr.setRequestHeader('Content-Type', file.type || 'video/mp4');
			xhr.setRequestHeader('X-Video-Meta', encodeURIComponent(JSON.stringify(meta)));
			xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
			xhr.onload = () => {
				try {
					const body = JSON.parse(xhr.responseText) as ApiResponse<{ video: VideoRow }>;
					if (xhr.status >= 200 && xhr.status < 300 && body.data?.video) resolve(body.data.video);
					else reject(new Error(body.error?.message ?? body.message ?? 'The video could not be saved'));
				} catch {
					reject(new Error(xhr.status === 413 ? 'That video is too large' : 'The video could not be saved'));
				}
			};
			xhr.onerror = () => reject(new Error('The upload stopped. Check your connection and try again.'));
			xhr.send(file);
		});
	}

	async updateVideo(id: string, change: { for?: 'post' | 'ad' | 'both' | null; title?: string }): Promise<ApiResponse<{ ok: boolean }>> {
		return this.request<{ ok: boolean }>(`/api/videos/item/${encodeURIComponent(id)}`, { method: 'POST', body: change });
	}

	async deleteVideo(id: string): Promise<ApiResponse<{ ok: boolean }>> {
		return this.request<{ ok: boolean }>(`/api/videos/item/${encodeURIComponent(id)}`, { method: 'DELETE' });
	}

	/** Every spoken word in a video's sound (16 kHz WAV) with its timing. */
	async captionVideo(wav: Blob, lang = ''): Promise<ApiResponse<{ words: CaptionWordData[] }>> {
		const query = lang ? `?lang=${encodeURIComponent(lang)}` : '';
		return this.request<{ words: CaptionWordData[] }>(`/api/video-captions${query}`, { method: 'POST', body: wav, headers: { 'Content-Type': 'audio/wav' } });
	}

	/** Keeps a picture for the website and says what it shows. */
	async uploadAsset(file: Blob, name: string): Promise<ApiResponse<UploadedAssetData>> {
		return this.request<UploadedAssetData>('/api/uploads/asset', { method: 'POST', body: file, headers: { 'Content-Type': file.type || 'image/jpeg', 'X-File-Name': encodeURIComponent(name) } });
	}

	async transcribeSpeech(audio: Blob, lang = ''): Promise<ApiResponse<SpeechTranscript>> {
		const query = lang ? `?lang=${encodeURIComponent(lang)}` : '';
		return this.request<SpeechTranscript>(`/api/voice/transcribe${query}`, { method: 'POST', body: audio, headers: { 'Content-Type': 'audio/wav' } }, true);
	}

	async voiceTurn(text: string, history: VoiceHistoryTurn[], opts: { speaker: VoiceSpeaker; lang: string; page?: string }): Promise<ApiResponse<VoiceTurn>> {
		return this.request<VoiceTurn>('/api/voice/turn', { method: 'POST', body: { text, history, ...opts } }, true);
	}

	async getSkins(): Promise<ApiResponse<SkinData>> {
		return this.request<SkinData>('/api/skins');
	}

	async buySkin(skinId: string): Promise<ApiResponse<{ ok: boolean }>> {
		return this.request<{ ok: boolean }>('/api/skins/buy', { method: 'POST', body: { skinId } });
	}

	async equipSkin(skinId: string): Promise<ApiResponse<{ ok: boolean }>> {
		return this.request<{ ok: boolean }>('/api/skins/equip', { method: 'POST', body: { skinId } });
	}

	async giveBonus(agentId: TeamMemberId, amount: number): Promise<ApiResponse<{ reply: string }>> {
		return this.request<{ reply: string }>('/api/team/bonus', { method: 'POST', body: { agentId, amount } });
	}

	async getJackSetup(appId: string): Promise<ApiResponse<JackSetupData>> {
		return this.request<JackSetupData>(`/api/jack/bot?appId=${encodeURIComponent(appId)}`);
	}

	/** Maria reads the website again and says what she learned. */
	async learnSite(appId: string): Promise<ApiResponse<{ learned: MariaLearned | null }>> {
		return this.request<{ learned: MariaLearned | null }>('/api/jack/learn', { method: 'POST', body: { appId } });
	}

	async saveJackSetup(body: JackSaveRequest): Promise<ApiResponse<{ saved: boolean }>> {
		return this.request<{ saved: boolean }>('/api/jack/bot', { method: 'PUT', body });
	}

	// ===============================
	// Cloudflare Account API Methods
	// ===============================

	/**
	 * Set user's selected Cloudflare account and gateway
	 */
	async setCloudflareSelection(accountId: string, gatewayId: string): Promise<ApiResponse<{ message: string }>> {
		return this.request<{ message: string }>('/api/cloudflare/selection', {
			method: 'PUT',
			body: { accountId, gatewayId },
		});
	}

	async connectCloudflare(returnUrl?: string): Promise<ApiResponse<CloudflareConnectResponseData>> {
		const body: CloudflareConnectRequestData = { returnUrl };
		return this.request<CloudflareConnectResponseData>('/api/cloudflare/connect', {
			method: 'POST',
			body,
		}, true);
	}

	/**
	 * Disconnect the user's Cloudflare OAuth session by clearing the HttpOnly
	 * token cookie on the server.
	 */
	async disconnectCloudflare(): Promise<ApiResponse<{ message: string }>> {
		return this.request<{ message: string }>('/api/cloudflare/connection', {
			method: 'DELETE',
		});
	}

	/**
	 * Get the user's resolved AI Gateway usage preference.
	 */
	async getAiGatewayPreference(): Promise<ApiResponse<{ enabled: boolean; isExplicit: boolean }>> {
		return this.request<{ enabled: boolean; isExplicit: boolean }>('/api/cloudflare/ai-gateway-preference');
	}

	/**
	 * Set whether the user's own AI Gateway is used for inference.
	 */
	async setAiGatewayPreference(enabled: boolean): Promise<ApiResponse<{ enabled: boolean; isExplicit: boolean }>> {
		return this.request<{ enabled: boolean; isExplicit: boolean }>('/api/cloudflare/ai-gateway-preference', {
			method: 'PUT',
			body: { enabled },
		});
	}
}

// Export singleton instance
export const apiClient = new ApiClient();

// Export class for testing/custom instances
export { ApiClient };


export type { AgentId, PaidPlanId, TeamMemberId } from 'shared/pricing';
export type BillingStatusData = {
	plan: 'free' | PaidPlanId;
	status: 'none' | 'active' | 'cancelling';
	periodEnd: number | null;
	subscriptions: Array<{ plan: PaidPlanId; status: 'active' | 'cancelling'; subscriptionId: string | null; periodEnd: number | null }>;
	access: Record<AgentId, boolean>;
	balance: number;
	plans: Array<PlanSpec & { available: boolean }>;
	packs: Array<{ id: string; label: string; credits: number; priceInr: number }>;
	media: { picturesLeft: number; reelsLeft: number; picturesIncluded: number; reelsIncluded: number };
	ledger: Array<{ delta: number; reason: string; at: number }>;
	canLaunch: boolean;
	founding: boolean;
};
export type WhatsAppLineStatus = { settings: { phoneId: boolean; number: boolean; token: boolean; businessId: boolean; appSecret: boolean }; displayNumber: string | null; verifiedName: string | null; connected: boolean; webhookUrl: string; error: string | null };
export type OwnerWhatsAppData = { number: string | null; verified: boolean; available: boolean; chatLink: string | null; teamNumber: string | null };
export type SpeechTranscript = { text: string; lang: string | null };
export type FoundingStatusData = { limit: number; taken: number; left: number };
export type OwnerLead = { siteId: string; siteTitle: string; contact: string; note: string; source: 'chat' | 'form' | 'whatsapp'; createdAt: number };
export type WebSource = { title: string; url: string };
export type LeoFilters = { area: string; reach: 'nearby' | 'city' | 'india' | 'online'; goal: 'walk-ins' | 'orders' | 'bulk' | 'repeat' | 'corporate'; budget: 'free' | 'small' };
export type LeoLead = { name: string; kind: 'group' | 'event' | 'marketplace' | 'partner' | 'directory' | 'community' | 'influencer'; where: string; when: string; why: string; action: string; fit: number; link: string };
export type LeoPlan = {
	filters: LeoFilters;
	leads: LeoLead[];
	sources: WebSource[];
	idealCustomer: { who: string; problems: string[]; whereTheyAre: string[] };
	channels: Array<{ name: string; why: string; firstStep: string }>;
	searches: string[];
	partners: Array<{ type: string; pitch: string }>;
	messages: Array<{ channel: string; text: string }>;
	research: string;
};
export type RitaReply = { reply: string; sentiment: 'positive' | 'mixed' | 'negative'; ownerNote: string };
export type RitaCompetitor = { name: string; priceLevel: string; offers: string[]; strengths: string[]; weaknesses: string[]; customersSay: string };
export type RitaWatch = { notes: string; competitors: RitaCompetitor[]; ourEdge: string[]; ideas: string[]; sources: WebSource[] };
export type RitaReviewReply = { excerpt: string; sentiment: 'positive' | 'mixed' | 'negative'; priority: 1 | 2 | 3; reply: string; ownerNote: string };
export type RitaReviewReport = { counts: { positive: number; mixed: number; negative: number }; praise: string[]; complaints: string[]; fixes: string[]; replies: RitaReviewReply[] };
export type BroScan = {
	url: string;
	name: string;
	tagline: string;
	about: string;
	tone: string;
	audience: string;
	category: string;
	colors: string[];
	logo: string;
	products: Array<{ name: string; price: string }>;
	gaps: Array<{ id: string; title: string; why: string; lossPct: [number, number] }>;
	estimate: { enquiriesLow: number; enquiriesHigh: number; valueLowInr: number; valueHighInr: number; assumptions: string[] } | null;
};
export type TroopAchievement = { id: string; title: string; text: string; earned: boolean };
export type TroopToday = {
	streak: number;
	waitingPosts: number;
	scheduledPosts: number;
	nextPostAt: number | null;
	newLeads: number;
	lastPost: { message: string; likes: number | null; comments: number | null; publishedAt: number } | null;
	teamMissedYou: boolean;
	festival: { name: string; inDays: number } | null;
};
export type AdminOverviewData = {
	users: { total: number; today: number; week: number; active24h: number; active7d: number };
	plans: Array<{ plan: string; count: number }>;
	revenue: { subscriptionsInr: number; topUpsInr: number };
	sites: { total: number; public: number };
	meta: { connected: number };
	creditsUsed: number;
	returns: Array<{ day: number; eligible: number; returned: number }>;
};
export type AdminLogin = { at: number; email: string; name: string; device: string };
export type AdminUserRow = { id: string; email: string; name: string; provider: string; verified: boolean; createdAt: number; lastActiveAt: number | null; sites: number; plans: string[]; credits: number };
export type AdminUserDetail = {
	user: AdminUserRow;
	apps: Array<{ id: string; title: string; visibility: string; createdAt: number }>;
	logins: Array<{ at: number; device: string; lastSeen: number | null }>;
	ledger: Array<{ delta: number; reason: string; at: number }>;
	posts: number;
	chats: number;
};
export type SubscribeData = { subscriptionId: string; keyId: string; plan: PaidPlanId };
export type CreditOrderData = { orderId: string; amount: number; currency: string; keyId: string; packId: string };

export type TroopSite = { id: string; title: string; description: string | null; originalPrompt: string; status: string; url: string | null };
export type TroopSitesData = { access: Record<AgentId, boolean>; required: boolean; sites: TroopSite[] };
export type LouieRequest = { appId: string; goal: string; budgetInr: number; audience?: string; location?: string; tone?: string; offer?: string; formats?: string[] };
export type LouieAdContent = {
	summary: string;
	audience: string[];
	googleSearch: { headlines: string[]; descriptions: string[]; keywords: string[] };
	metaAds: Array<{ primaryText: string; headline: string; cta: string }>;
	socialPosts: Array<{ caption: string; hashtags: string[] }>;
	whatsappMessage: string;
	budgetPlan: Array<{ channel: string; sharePercent: number; why: string }>;
	firstWeek: string[];
	hashtags?: { broad: string[]; niche: string[]; local: string[] };
	videoScripts?: Array<{ title: string; hook: string; scenes: string[]; shots?: Array<{ seconds: number; text: string; imagePrompt?: string }>; voiceover: string; cta: string }>;
	creatives?: Array<{ format: string; visual: string; imagePrompt?: string; overlayText: string; caption: string }>;
};
export type LouiePack = { id: string; appId: string; goal: string | null; budgetInr: number | null; createdAt: number; content: LouieAdContent };
export type MetaTarget = 'facebook' | 'instagram' | 'both';
export type MetaPostRow = { id: string; appId: string; target: MetaTarget; message: string; hasImage: boolean; hasVideo: boolean; status: 'scheduled' | 'publishing' | 'posted' | 'failed' | 'cancelled'; scheduledAt: number | null; publishedAt: number | null; error: string | null; likes: number | null; comments: number | null; shares: number | null };
export type MetaStatus = { configured: boolean; connected: boolean; pageName: string | null; instagramName: string | null; permissionsGranted: boolean; adsReady: boolean; adAccountName: string | null; posts: MetaPostRow[] };
export type EditMethodId = 'reshape' | 'look' | 'text' | 'trim' | 'mute' | 'caption';
export type EditOption = { id: EditMethodId; label: string; what: string; why: string; recommended: boolean };
export type EditPlan = { greeting: string; options: EditOption[] };
export type BusinessContact = { legalName: string; phone: string; email: string; address: string; state: string; gstin: string };
export type BillKind = 'invoice' | 'quote';
export type BillStatus = 'unpaid' | 'paid' | 'cancelled';
export type BillItemInput = { name: string; hsn: string; qty: number; rate: number; gst: number };
export type BillItem = BillItemInput & { taxable: number; tax: number };
export type BillInput = {
	kind: BillKind;
	customerName: string;
	customerPhone: string;
	customerAddress: string;
	customerGstin: string;
	customerState: string;
	items: BillItemInput[];
	notes: string;
	dueDate: string;
};
/** Amounts are in paise. */
export type Bill = Omit<BillInput, 'items'> & {
	id: string;
	siteId: string;
	number: string;
	items: BillItem[];
	sameState: boolean;
	taxed: boolean;
	subtotal: number;
	tax: number;
	total: number;
	status: BillStatus;
	createdAt: number;
	paidAt: number | null;
	shareToken: string;
};
export type PublicBill = Bill & { business: BusinessContact & { name: string; upiId: string } };
export type AccountsData = { contact: BusinessContact; bills: Bill[]; upiId: string; paid: Record<string, number> };
export type PaymentMethod = 'upi' | 'cash' | 'bank' | 'card' | 'other';
export type BillPayment = { id: string; billId: string; amount: number; method: PaymentMethod; note: string; paidAt: number };
export type Expense = { id: string; date: string; vendor: string; vendorGstin: string; category: string; amount: number; gst: number; note: string; receiptUrl: string; createdAt: number };
export type ExpenseInput = { date: string; vendor: string; vendorGstin: string; category: string; amount: number; gst: number; note: string; receiptUrl: string };
export type MonthSummary = {
	month: string;
	sales: { invoices: number; taxable: number; cgst: number; sgst: number; igst: number; total: number };
	byRate: Array<{ rate: number; taxable: number; tax: number }>;
	collected: number;
	expenses: { count: number; amount: number; itc: number; byCategory: Array<{ category: string; amount: number }> };
	gstPayable: number;
	outstanding: number;
	overdue: Array<{ id: string; number: string; customer: string; phone: string; due: string; balance: number; days: number }>;
	topCustomers: Array<{ name: string; total: number }>;
	lastSixMonths: Array<{ month: string; sales: number; expenses: number }>;
};
export type BooksData = { summary: MonthSummary; expenses: Expense[]; categories: string[] };
export type BillDraft = Pick<BillInput, 'customerName' | 'customerPhone' | 'customerState' | 'items' | 'notes' | 'kind'>;
export type BrandKit = {
	palette: Array<{ hex: string; name: string; use: string }>;
	headingFont: string;
	bodyFont: string;
	tagline: string;
	taglines?: string[];
	voice: string;
	dos?: string[];
	donts?: string[];
};
export type DesignKind = 'flyer' | 'menu' | 'card' | 'poster' | 'post' | 'story' | 'banner';
export type LogoStyle = 'modern' | 'minimal' | 'luxury' | 'bold' | 'classic' | 'vintage' | 'playful' | 'handmade';
export type DesignCopy = { headline: string; subline: string; lines: Array<{ text: string; price: string }>; badge: string; cta: string };

export type UploadConfigData = { drive: { clientId: string; apiKey: string; appId: string } | null };
export type DocumentTextData = { name: string; text: string; note: string };
export type AssetKind = 'logo' | 'product' | 'food' | 'menu' | 'catalog-page' | 'brand-kit' | 'storefront' | 'interior' | 'team' | 'work-sample' | 'screenshot' | 'photo';
export type VideoStage = 'raw' | 'edited' | 'approved';
export type VideoRow = {
	id: string;
	appId: string;
	stage: VideoStage;
	title: string;
	bytes: number;
	seconds: number;
	width: number;
	height: number;
	parentId: string | null;
	approvedFor: 'post' | 'ad' | 'both' | null;
	url: string;
	createdAt: number;
};
export type VideoLibraryData = { videos: VideoRow[]; limits: { rawMb: number; editedMb: number; maxSeconds: number; videos: number; totalMb: number } };
export type VideoUploadMeta = { stage: 'raw' | 'edited'; title: string; seconds: number; width: number; height: number; parentId: string | null };
export type CaptionWordData = { word: string; start: number; end: number };
export type UploadedAssetData = { name: string; url: string; kind: AssetKind; caption: string; text: string; colors: string[] };

/** What John will do for a request typed or spoken in the upload studio; `image` is the AI-edited photo when there is one. */
export type EditRequestResult = {
	reply: string;
	shape: 'square' | 'portrait' | 'story' | null;
	look: 'bright' | 'warm' | 'cool' | 'mono' | 'vivid' | null;
	headline: string | null;
	cta: string | null;
	trim: { start: number; end: number } | null;
	mute: boolean;
	aiEdit: string | null;
	image: string | null;
};
export type EditFacts = { kind: 'image' | 'video'; note: string; width: number; height: number; seconds: number };
export type OnboardingData = { onboarded: boolean; need: string; agents: AgentId[]; trials: Partial<Record<AgentId, number>>; recommended: string[] };
export type MetaAdRow = { id: string; appId: string; message: string; dailyBudget: number; days: number; status: 'active' | 'failed'; campaignId: string | null; error: string | null; createdAt: number };
export type MetaAdRequest = { appId: string; message: string; image: string; dailyBudget: number; days: number; whatsappNumber: string; ageMin?: number; ageMax?: number; videoId?: string };
export type AnniChat = { id: string; waId: string; name: string; source: 'ad' | 'direct'; adHeadline: string | null; needsHuman: boolean; lastMessage: string; lastAt: number; unread: number };
export type AnniMessage = { id: string; from: 'customer' | 'anni' | 'team'; body: string; at: number };
export type AnniStatus = { connected: boolean; displayNumber: string | null; appId: string | null; autoReply: boolean; webhookUrl: string; verifyToken: string | null; chats: AnniChat[] };
export type PlanBrand = { url: string; about: string; tone: string; audience: string; colors: string[]; products: Array<{ name: string; price: string }>; images?: string[]; logo?: string; upiId?: string };
export type ReelStyle = { mood: 'chill' | 'upbeat' | 'beat' | 'desi' | 'warm'; layout: 'bold' | 'subtitle' | 'lowerthird' | 'headline'; hook: string };
export type PlanShot = { seconds: number; text: string; imagePrompt: string; camera?: 'push' | 'pull' | 'left' | 'right' };
export type PlanItem = {
	id: string;
	appId: string;
	day: string;
	kind: 'image' | 'reel';
	idea: string;
	caption: string;
	imagePrompt: string;
	overlay: string;
	shots: PlanShot[];
	style: ReelStyle | null;
	cta: string;
	status: 'draft' | 'approved' | 'posted' | 'failed' | 'skipped';
	scheduledAt: number | null;
	error: string | null;
};
export type PlanData = { brand: PlanBrand | null; items: PlanItem[]; siteLink: string };
export type SocialPlatform = 'linkedin' | 'threads' | 'youtube' | 'gbp';
export type AdNetwork = 'google_ads' | 'linkedin_ads';
export type ConnectPlatform = SocialPlatform | AdNetwork;
export type SocialStatus = { available: ConnectPlatform[]; accounts: Array<{ platform: ConnectPlatform; name: string; connectedAt: number }> };
export type AdKind = 'google_search' | 'youtube' | 'linkedin';
export type AdCopy = { headlines: string[]; longHeadline: string; descriptions: string[]; keywords: string[] };
export type NetworkAdRequest = { appId: string; kind: AdKind; copy: AdCopy; dailyBudget: number; days: number; youtubeVideoId?: string; logo?: string };
export type NetworkAdRow = {
	id: string;
	appId: string;
	kind: AdKind;
	title: string;
	dailyBudget: number;
	currency: string;
	days: number;
	status: 'active' | 'paused' | 'failed';
	campaign: string | null;
	error: string | null;
	createdAt: number;
};
export type AdResults = { impressions: number; clicks: number; spent: number };
export type ChannelVideo = { id: string; title: string; thumbnail: string };
export type CaptionPlatform = 'linkedin' | 'x' | 'threads' | 'pinterest' | 'whatsapp' | 'telegram' | 'youtube' | 'google';
export type PlatformCaptions = { captions: Record<CaptionPlatform, string>; youtubeTitle: string };
export type SocialPostRequest = { appId: string; platforms: SocialPlatform[]; texts: Partial<Record<SocialPlatform, string>>; image?: string; videoId?: string; title?: string };
export type SocialPostRow = { id: string; platform: SocialPlatform; status: 'posted' | 'failed'; url: string | null; error: string | null; createdAt: number };
export type MetaPostRequest = { appId: string; message: string; target: MetaTarget; image?: string; video?: string; videoId?: string; scheduleAt?: number };
export type DomainOffer = { domain: string; available: boolean; priceInr: number | null; renewalInr: number | null; free: boolean; note: string };
export type RegistrantContact = { name: string; organization?: string; email: string; phone: string; street: string; city: string; state: string; postalCode: string };
export type OwnedDomain = { domain: string; appId: string; status: 'awaiting_payment' | 'registering' | 'succeeded' | 'failed' | 'refunded'; free: boolean; renewalInr: number; expiresAt: number | null; error: string | null };
export type DomainBuyResult =
	| { kind: 'pay'; orderId: string; amount: number; currency: string; keyId: string; domain: string }
	| { kind: 'done'; domain: OwnedDomain };
export type DomainState = { hostname: string; status: 'pending' | 'active' | 'failed'; records: Array<{ type: 'CNAME' | 'TXT'; name: string; value: string }>; note: string };
export type SkinData = { balance: number; skins: Array<{ id: string; name: string; price: number }>; owned: string[]; active: string };
export type CouncilResult = {
	question: string;
	seated: Array<{ advisor: string; lens: string; take: string; bottomLine: string }>;
	disagreements: Array<{ conflict: string; tradeoff: string; test: string }>;
	recommendation: string;
	doNext: string[];
	tripwire: string;
};
export type VoiceSpeaker = 'bob' | 'jack' | 'john' | 'maria' | 'anni' | 'leo' | 'rita' | 'zoya' | 'arjun';
export type VoiceHistoryTurn = { role: 'user' | 'assistant'; content: string; speaker?: VoiceSpeaker };
export type VoiceTurn = {
	speaker: VoiceSpeaker;
	joined: boolean;
	reply: string;
	lang: string;
	action: {
		type: 'none' | 'build' | 'open' | 'edit' | 'go' | 'bill' | 'money' | 'gst' | 'summary' | 'remind' | 'tasks' | 'cancel' | 'wardrobe' | 'back' | 'end';
		who: VoiceSpeaker | '';
		tool: string;
		task: string;
		outfit: string;
		/** Page to open for this action. */
		path: string;
	};
	/** What a job done on the spot came back with, to show and read out. */
	result: string;
};
export type WardrobeSlot = 'set';
export type WardrobeItem = { id: string; slot: WardrobeSlot; name: string; price: number; color: string; perk: string };
export type TeamMember = {
	id: TeamMemberId;
	name: string;
	role: string;
	wearing: Partial<Record<WardrobeSlot, string>>;
	xp: number;
	level: number;
	nextLevelXp: number | null;
	morale: number;
	story: string[];
};
export type TeamData = {
	canCustomize: boolean;
	balance: number;
	members: TeamMember[];
	items: WardrobeItem[];
	owned: string[];
	bonusAmounts: number[];
};
export type JackTurn = { role: 'user' | 'assistant'; content: string };
export type JackSetupData = {
	appId: string;
	businessName: string;
	knowledge: string;
	tone: string;
	greeting: string;
	enabled: boolean;
	embedSnippet: string;
	conversations: Array<{ visitorId: string; lastAt: number; needsHuman: boolean; turns: JackTurn[] }>;
	leads: Array<{ visitorId: string; contact: string; note: string; createdAt: number }>;
	learned: MariaLearned | null;
};
export type MariaLearned = {
	stats: { offerings: number; faqs: number; hasHours: boolean; hasContact: boolean };
	learnedAt: number;
	greeting: string;
	teaser: string;
	suggestions: string[];
	preview: string;
};
export type JackSaveRequest = { appId: string; businessName: string; knowledge: string; tone: string; greeting: string; enabled: boolean };
