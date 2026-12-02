import type { RefObject } from 'react';
import { Expand } from 'lucide-react';
import { HeaderButton, HeaderToggleButton } from '@/components/shared/header-actions';
import { PREVIEW_DEVICES, type PreviewDevice } from '@/components/shared/preview-device';

export interface BaseHeaderActionsProps {
	containerRef: RefObject<HTMLElement | null>;
	/** When set, shows the desktop, tablet and mobile view switches. */
	previewDevice?: PreviewDevice;
	onPreviewDeviceChange?: (device: PreviewDevice) => void;
}

export function BaseHeaderActions({
	containerRef,
	previewDevice,
	onPreviewDeviceChange,
}: BaseHeaderActionsProps) {
	return (
		<>
			{previewDevice && onPreviewDeviceChange &&
				PREVIEW_DEVICES.map(({ id, label, icon }) => (
					<HeaderToggleButton
						key={id}
						icon={icon}
						title={label}
						active={previewDevice === id}
						onClick={() => onPreviewDeviceChange(id)}
					/>
				))}
			<HeaderButton
				icon={Expand}
				onClick={() => containerRef.current?.requestFullscreen()}
				title="Fullscreen"
				iconOnly
			/>
		</>
	);
}
