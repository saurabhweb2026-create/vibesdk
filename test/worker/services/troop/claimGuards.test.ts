import { describe, expect, it } from 'vitest';
import { inventsContact, inventsOffer, inventsPrice, makesPromise, wordCount } from '../../../../worker/services/troop/claimGuards';

const brief = 'Business: Glow Studio\nProducts and prices: Bridal HD makeup: Rs 15,000; Party makeup: Rs 3,500';

describe('claim guards', () => {
	it('flags offers the brief does not mention', () => {
		expect(inventsOffer('Get a free consultation today', brief)).toBe(true);
		expect(inventsOffer('Book now and save 20% this week', brief)).toBe(true);
		expect(inventsOffer('Feel free to message us to book', brief)).toBe(false);
		expect(inventsOffer('We offer bridal makeup in Indiranagar', brief)).toBe(false);
	});

	it('allows offers the owner wrote', () => {
		expect(inventsOffer('Ask about our free trial class', 'Free trial class every Sunday')).toBe(false);
	});

	it('flags rupee amounts that are not in the brief', () => {
		expect(inventsPrice('Bridal makeup from Rs 15,000', brief)).toBe(false);
		expect(inventsPrice('Party makeup at ₹3500', brief)).toBe(false);
		expect(inventsPrice('Bridal makeup from Rs 9,999', brief)).toBe(true);
		expect(inventsPrice('A haircut is Rs 400', 'Haircut: 400')).toBe(false);
	});

	it('flags promises in public replies', () => {
		expect(makesPromise('We will give you a full refund')).toBe(true);
		expect(makesPromise('Your next visit is free')).toBe(true);
		expect(makesPromise('Please feel free to message us')).toBe(false);
	});

	it('flags emails, phones and links that are not in the brief', () => {
		const withContact = 'Website: https://www.naturals.in/\nCall 98765 43210';
		expect(inventsContact('Email us at info@naturals.in', withContact)).toBe(true);
		expect(inventsContact('Visit https://www.naturals.in/book', withContact)).toBe(false);
		expect(inventsContact('Call +91 98765 43210', withContact)).toBe(false);
		expect(inventsContact('Call 90000 11111', withContact)).toBe(true);
		expect(inventsContact('Please message us here', withContact)).toBe(false);
	});

	it('counts words', () => {
		expect(wordCount('  one two   three ')).toBe(3);
	});
});
