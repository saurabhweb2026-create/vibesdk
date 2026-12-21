import { SUPPORTED_IMAGE_MIME_TYPES, MAX_IMAGE_SIZE_BYTES } from '@/api-types';
import { PaperclipIcon } from '@phosphor-icons/react';
import { Button } from '@cloudflare/kumo';
import { UploadSourceMenu } from '@/components/upload-sources';
import { DOCUMENT_TYPES, MAX_DOCUMENT_BYTES, type UploadRules } from '@/lib/upload-sources';

export interface ImageUploadButtonProps {
	onFilesSelected: (files: File[]) => void;
	/** Documents whose words should be read into the request. Leave out to take pictures only. */
	onDocumentsSelected?: (files: File[]) => void;
	/** Overrides which pictures are taken and how large they may be. */
	pictureRules?: UploadRules;
	disabled?: boolean;
	multiple?: boolean;
	className?: string;
	iconClassName?: string;
}

/** The attach button of the prompt box: pictures from this device, the camera or Google Drive, and documents. */
export function ImageUploadButton({ onFilesSelected, onDocumentsSelected, pictureRules, disabled = false, multiple = true, className = '' }: ImageUploadButtonProps) {
	return (
		<UploadSourceMenu
			rules={pictureRules ?? { accept: SUPPORTED_IMAGE_MIME_TYPES, maxBytes: MAX_IMAGE_SIZE_BYTES, multiple }}
			onFiles={onFilesSelected}
			disabled={disabled}
			extra={onDocumentsSelected ? { label: 'Document (PDF, Word, Excel, PowerPoint)', rules: { accept: DOCUMENT_TYPES, maxBytes: MAX_DOCUMENT_BYTES, multiple: Boolean(pictureRules) }, onFiles: onDocumentsSelected } : undefined}
			trigger={(open) => (
				<Button
					type="button"
					variant="outline"
					size="sm"
					shape="square"
					onClick={open}
					disabled={disabled}
					className={className}
					aria-label="Attach a picture or document"
					title="Attach a picture or document"
				>
					<PaperclipIcon weight="duotone" className="text-kumo-subtle size-4.5" />
				</Button>
			)}
		/>
	);
}
