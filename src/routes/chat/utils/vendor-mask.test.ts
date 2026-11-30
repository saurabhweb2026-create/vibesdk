import { describe, expect, it } from 'vitest';
import { maskDeep, maskVendorNames, skillLabel } from './vendor-mask';
import { getToolSummary } from './tool-display';

describe('maskVendorNames', () => {
	it('hides platform and provider names', () => {
		expect(maskVendorNames('Deploying to Cloudflare Workers with wrangler')).not.toMatch(/cloudflare|wrangler/i);
		expect(maskVendorNames('Store it in a Durable Object or D1')).toBe('Store it in a storage or database');
		expect(maskVendorNames('Powered by Claude and Gemini')).toBe('Powered by AI and AI');
	});

	it('leaves ordinary text alone', () => {
		expect(maskVendorNames('Writing src/App.tsx')).toBe('Writing src/App.tsx');
	});

	it('masks strings nested in values', () => {
		expect(maskDeep({ a: ['cloudflare'], b: 2 })).toEqual({ a: ['the platform'], b: 2 });
	});
});

describe('skill names', () => {
	it('shows a friendly label instead of the skill id', () => {
		expect(skillLabel('cloudflare-bundler-apps')).toBe('build guide');
		expect(skillLabel('theme-freelancer')).toBe('freelancer theme');
		expect(getToolSummary({ name: 'activate_skill', status: 'success', timestamp: 1, args: { skill: 'cloudflare-bundler-apps' } })).toBe('Loaded skill build guide');
	});
});
