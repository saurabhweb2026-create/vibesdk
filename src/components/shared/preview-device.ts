import { Monitor, Tablet, Smartphone, type LucideIcon } from 'lucide-react';

export type PreviewDevice = 'desktop' | 'tablet' | 'mobile';

export interface PreviewDeviceOption {
	id: PreviewDevice;
	label: string;
	icon: LucideIcon;
	/** Frame width in CSS pixels; null fills the panel. */
	width: number | null;
}

export const PREVIEW_DEVICES: readonly PreviewDeviceOption[] = [
	{ id: 'desktop', label: 'Desktop view', icon: Monitor, width: null },
	{ id: 'tablet', label: 'Tablet view', icon: Tablet, width: 820 },
	{ id: 'mobile', label: 'Mobile view', icon: Smartphone, width: 390 },
];

export const previewDeviceWidth = (device: PreviewDevice): number | null =>
	PREVIEW_DEVICES.find((option) => option.id === device)?.width ?? null;
