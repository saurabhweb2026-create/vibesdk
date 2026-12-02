import type { RefObject } from 'react';
import { BaseHeaderActions } from '@/components/shared/BaseHeaderActions';
import type { PreviewDevice } from '@/components/shared/preview-device';

interface PreviewHeaderActionsProps {
	previewRef: RefObject<HTMLIFrameElement | null>;
	previewDevice: PreviewDevice;
	onPreviewDeviceChange: (device: PreviewDevice) => void;
}

export function PreviewHeaderActions({
	previewRef,
	previewDevice,
	onPreviewDeviceChange,
}: PreviewHeaderActionsProps) {
	return (
		<BaseHeaderActions
			containerRef={previewRef}
			previewDevice={previewDevice}
			onPreviewDeviceChange={onPreviewDeviceChange}
		/>
	);
}
