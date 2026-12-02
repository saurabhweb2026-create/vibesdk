import { BaseHeaderActions } from '@/components/shared/BaseHeaderActions';
import type { HeaderActionsProps } from '../../core/types';

export function AppHeaderActions({
	previewRef,
	previewDevice,
	onPreviewDeviceChange,
}: HeaderActionsProps) {
	return (
		<BaseHeaderActions
			containerRef={previewRef}
			previewDevice={previewDevice}
			onPreviewDeviceChange={onPreviewDeviceChange}
		/>
	);
}
