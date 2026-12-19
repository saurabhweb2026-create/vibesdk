import { BaseController } from '../baseController';
import { getFoundingStatus, type FoundingStatus } from '../../../services/credits/founding';
import { RouteContext } from '../../types/route-context';
import { ApiResponse, ControllerResponse } from '../types';
import { createLogger } from '../../../logger';
import {
    BillingStatus,
    cancelUserSubscription,
    confirmPackPayment,
    confirmSubscriptionPayment,
    createRazorpayOrder,
    createRazorpaySubscription,
    getBillingStatus,
    getPacks,
    PaidPlanId,
} from '../../../services/credits/purchasedCredits';

interface OrderData {
    orderId: string;
    amount: number;
    currency: string;
    keyId: string;
    packId: string;
}

interface SubscribeData {
    subscriptionId: string;
    keyId: string;
    plan: PaidPlanId;
}

interface CancelData {
    result: 'cancelling' | 'nothing';
}

// Messages that are safe and useful to show to the person using the app.
const FRIENDLY_ERRORS = [
    'Unknown plan',
    'This plan is not available yet',
    'You are already on this plan',
    'You already have this with another plan',
    'Payment could not be verified',
    'Payment is still being processed',
];

export class PaymentsController extends BaseController {
    static logger = createLogger('PaymentsController');

    // Plan, credits, plans on offer and credit packs, in one call
    static async listPacks(_request: Request, env: Env, _ctx: ExecutionContext, context: RouteContext): Promise<ControllerResponse<ApiResponse<BillingStatus>>> {
        try {
            const user = context.user!;
            return PaymentsController.createSuccessResponse(await getBillingStatus(env, user.id));
        } catch (error) {
            this.logger.error('Error loading billing status:', error);
            return PaymentsController.createErrorResponse<BillingStatus>('Failed to load plans', 500);
        }
    }

    // Founding places taken and left; public, counts only
    static async founding(_request: Request, env: Env): Promise<ControllerResponse<ApiResponse<FoundingStatus>>> {
        try {
            return PaymentsController.createSuccessResponse(await getFoundingStatus(env));
        } catch (error) {
            this.logger.error('Error loading founding status:', error);
            return PaymentsController.createErrorResponse<FoundingStatus>('Failed to load founding places', 500);
        }
    }

    // Start a subscription for the chosen plan
    static async subscribe(request: Request, env: Env, _ctx: ExecutionContext, context: RouteContext): Promise<ControllerResponse<ApiResponse<SubscribeData>>> {
        try {
            const user = context.user!;
            const body = (await request.json()) as { plan?: string };
            const result = await createRazorpaySubscription(env, user.id, String(body.plan ?? ''));
            return PaymentsController.createSuccessResponse(result);
        } catch (error) {
            this.logger.error('Error creating subscription:', error);
            const message = error instanceof Error ? error.message : '';
            if (FRIENDLY_ERRORS.includes(message) || message.startsWith('Razorpay: ')) {
                return PaymentsController.createErrorResponse<SubscribeData>(message, 400);
            }
            return PaymentsController.createErrorResponse<SubscribeData>('Failed to start the subscription', 500);
        }
    }

    // Stop renewals at the end of the period already paid for
    static async cancel(request: Request, env: Env, _ctx: ExecutionContext, context: RouteContext): Promise<ControllerResponse<ApiResponse<CancelData>>> {
        try {
            const user = context.user!;
            const body = (await request.json()) as { plan?: string };
            const result = await cancelUserSubscription(env, user.id, String(body.plan ?? ''));
            return PaymentsController.createSuccessResponse({ result });
        } catch (error) {
            this.logger.error('Error cancelling subscription:', error);
            return PaymentsController.createErrorResponse<CancelData>('Failed to cancel the plan', 500);
        }
    }

    // Buy a one-time pack of extra credits
    static async createOrder(request: Request, env: Env, _ctx: ExecutionContext, context: RouteContext): Promise<ControllerResponse<ApiResponse<OrderData>>> {
        try {
            const user = context.user!;
            const body = (await request.json()) as { packId?: string };
            const pack = getPacks(env).find((p) => p.id === body.packId);
            if (!pack) {
                return PaymentsController.createErrorResponse<OrderData>('Unknown credit pack', 400);
            }
            const order = await createRazorpayOrder(env, user.id, pack);
            return PaymentsController.createSuccessResponse({ ...order, packId: pack.id });
        } catch (error) {
            this.logger.error('Error creating payment order:', error);
            return PaymentsController.createErrorResponse<OrderData>('Failed to start payment', 500);
        }
    }

    // Called right after the checkout window reports success: verifies the signature and switches the plan on
    static async confirm(request: Request, env: Env, _ctx: ExecutionContext, context: RouteContext): Promise<ControllerResponse<ApiResponse<{ plan: PaidPlanId }>>> {
        try {
            const user = context.user!;
            const body = (await request.json()) as { paymentId?: string; subscriptionId?: string; signature?: string };
            const plan = await confirmSubscriptionPayment(env, user.id, {
                paymentId: String(body.paymentId ?? ''),
                subscriptionId: String(body.subscriptionId ?? ''),
                signature: String(body.signature ?? ''),
            });
            return PaymentsController.createSuccessResponse({ plan });
        } catch (error) {
            this.logger.error('Error confirming subscription payment:', error);
            const message = error instanceof Error ? error.message : '';
            return PaymentsController.createErrorResponse<{ plan: PaidPlanId }>(FRIENDLY_ERRORS.includes(message) ? message : 'Could not confirm the payment', FRIENDLY_ERRORS.includes(message) ? 400 : 500);
        }
    }

    static async confirmPack(request: Request, env: Env, _ctx: ExecutionContext, context: RouteContext): Promise<ControllerResponse<ApiResponse<{ credits: number }>>> {
        try {
            const user = context.user!;
            const body = (await request.json()) as { paymentId?: string; orderId?: string; signature?: string };
            const credits = await confirmPackPayment(env, user.id, {
                paymentId: String(body.paymentId ?? ''),
                orderId: String(body.orderId ?? ''),
                signature: String(body.signature ?? ''),
            });
            return PaymentsController.createSuccessResponse({ credits });
        } catch (error) {
            this.logger.error('Error confirming pack payment:', error);
            const message = error instanceof Error ? error.message : '';
            return PaymentsController.createErrorResponse<{ credits: number }>(FRIENDLY_ERRORS.includes(message) ? message : 'Could not confirm the payment', FRIENDLY_ERRORS.includes(message) ? 400 : 500);
        }
    }
}
