// Checks on AI-written text for customers: it may only repeat offers, prices and promises the owner gave.

const OFFER_WORDS = /\b(?:(?<!feel )free|discount\w*|percent off|cashback|coupon\w*|complimentary|lowest price|money back)\b|\d+\s?%/gi;
const PROMISE_WORDS = /\b(refund\w*|discount\w*|compensat\w*|(?<!feel )free|voucher\w*|coupon\w*|money back)\b/i;
const RUPEES = /(?:rs\.?|₹|inr)\s*([\d,]+)/gi;

const digits = (v: string): string => v.replace(/[^\d]/g, '');

export const wordCount = (text: string): number => text.split(/\s+/).filter(Boolean).length;

/** True when the text mentions an offer word (free, discount, a percentage) that the brief never uses. */
export function inventsOffer(text: string, brief: string): boolean {
	const known = brief.toLowerCase();
	return [...text.matchAll(OFFER_WORDS)].some((m) => !known.includes(m[0].toLowerCase()));
}

/** True when the text states a rupee amount that is not in the brief. */
export function inventsPrice(text: string, brief: string): boolean {
	// Owners often write prices without a currency ("Haircut: 400"), so every number in the brief counts as known.
	const known = new Set([...brief.matchAll(/\d[\d,]*/g)].map((m) => digits(m[0])));
	return [...text.matchAll(RUPEES)].some((m) => !known.has(digits(m[1])));
}

/** True when a public reply promises a refund, discount, voucher or free service. */
export const makesPromise = (text: string): boolean => PROMISE_WORDS.test(text);
