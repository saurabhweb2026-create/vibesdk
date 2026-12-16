export interface CheckoutSuccess {
	razorpay_payment_id: string;
	razorpay_subscription_id?: string;
	razorpay_order_id?: string;
	razorpay_signature: string;
}

declare global {
	interface Window {
		Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
	}
}

/** Loads the Razorpay checkout script once. False when it could not be loaded. */
export function loadRazorpay(): Promise<boolean> {
	if (window.Razorpay) return Promise.resolve(true);
	return new Promise((resolve) => {
		const script = document.createElement('script');
		script.src = 'https://checkout.razorpay.com/v1/checkout.js';
		script.onload = () => resolve(true);
		script.onerror = () => resolve(false);
		document.body.appendChild(script);
	});
}
