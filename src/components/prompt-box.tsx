import { type FormEvent, type ReactNode, type RefObject, useRef, useState } from 'react';
import { toast } from 'sonner';
import { ArrowRightIcon } from '@phosphor-icons/react';
import { cn } from '@cloudflare/kumo';
import { ImageAttachmentPreview } from '@/components/image-attachment-preview';
import { ImageUploadButton } from '@/components/image-upload-button';
import { CreditsBanner } from '@/components/credits-banner';
import { OrangeButton } from '@/components/shared/OrangeButton';
import { useTypewriterPlaceholder } from '@/hooks/use-typewriter-placeholder';
import type { ImageAttachment } from '@/api-types';
import { type UsageSummary } from '@/hooks/use-limits';
import { readDocumentText, type UploadRules } from '@/lib/upload-sources';
import { MaterialTray, type OwnerMaterial } from '@/components/material-tray';

const MAX_WORDS = 4000;

/** Pictures the owner gives Jack for the website: any format the browser opens, made web-sized before upload. */
const MATERIAL_PICTURES: UploadRules = { accept: ['image/*'], maxBytes: 25 * 1024 * 1024, multiple: true };
const countWords = (text: string): number => {
	return text
		.trim()
		.split(/\s+/)
		.filter((word) => word.length > 0).length;
};

interface DragHandlers {
	onDragEnter: (e: React.DragEvent) => void;
	onDragLeave: (e: React.DragEvent) => void;
	onDragOver: (e: React.DragEvent) => void;
	onDrop: (e: React.DragEvent) => void;
}

export interface PromptBoxProps {
	// Core
	value: string;
	onChange: (value: string) => void;
	onSubmit: () => void;

	// Placeholder
	placeholder?: string;
	animatedPlaceholder?: boolean;
	placeholderPhrases?: string[];

	// Images
	images: ImageAttachment[];
	onAddImages: (files: File[]) => void;
	onRemoveImage: (id: string) => void;
	isProcessing?: boolean;
	compactImagePreview?: boolean;

	// Drag and drop
	isDragging: boolean;
	dragHandlers: DragHandlers;

	// State
	disabled?: boolean;
	submitDisabled?: boolean;

	// CreditsBanner
	limitsData?: UsageSummary | null;
	onConnectCloudflare?: () => void;

	// Layout
	variant?: 'compact' | 'expanded';

	// Slots
	leftActions?: ReactNode;
	rightActions?: ReactNode;
	submitIcon?: ReactNode;
	/** Content tucked behind the top of the input box (compact variant only). */
	aboveContent?: ReactNode;

	// Text limits
	maxWords?: number;

	/** The owner's logo, photos, catalog and brand kit for Jack. When given, attachments go here instead of into the text. */
	material?: OwnerMaterial;

	// Refs
	formRef?: RefObject<HTMLFormElement | null>;

	// Styling
	className?: string;
}

export function PromptBox({
	value,
	onChange,
	onSubmit,
	placeholder = '',
	animatedPlaceholder = false,
	placeholderPhrases = [],
	images,
	onAddImages,
	onRemoveImage,
	isProcessing = false,
	compactImagePreview = false,
	isDragging,
	dragHandlers,
	disabled = false,
	submitDisabled = false,
	limitsData,
	onConnectCloudflare,
	variant = 'compact',
	leftActions,
	rightActions,
	submitIcon,
	aboveContent,
	maxWords,
	material,
	formRef,
	className,
}: PromptBoxProps) {
	const internalTextareaRef = useRef<HTMLTextAreaElement>(null);
	const typewriterText = useTypewriterPlaceholder(
		placeholderPhrases,
		animatedPlaceholder,
	);

	const resolvedPlaceholder = animatedPlaceholder
		? `${placeholder}${typewriterText}`
		: placeholder;

	const wordLimit = maxWords ?? MAX_WORDS;
	const latest = useRef(value);
	latest.current = value;
	const [reading, setReading] = useState(false);

	/** Reads an attached document and adds its words to the request, so Jack builds from it. */
	const addDocuments = async (files: File[]) => {
		const file = files[0];
		if (!file) return;
		setReading(true);
		try {
			const { text, note } = await readDocumentText(file);
			if (!text) {
				toast.error(note || 'That file could not be read.');
			} else {
				const joined = `${latest.current.trim()}${latest.current.trim() ? '\n\n' : ''}From ${file.name}:\n${text}`;
				const words = joined.split(/\s+/).filter(Boolean);
				onChange(words.length > wordLimit ? words.slice(0, wordLimit).join(' ') : joined);
				toast.success(words.length > wordLimit ? `Added the start of ${file.name}. It was too long to add all of it.` : `Added what ${file.name} says.`);
			}
		} catch {
			// the API client already shows the reason
		}
		setReading(false);
	};

	const handleTextChange = (newValue: string) => {
		if (maxWords !== undefined) {
			const newWordCount = countWords(newValue);
			if (newWordCount > wordLimit) return;
		}
		onChange(newValue);
	};

	const hasMaterial = Boolean(material?.items.some((m) => m.status === 'ready'));
	const cannotSend = (!value.trim() && !hasMaterial) || Boolean(material?.busy);

	const handleSubmit = (e: FormEvent) => {
		e.preventDefault();
		if (!cannotSend) onSubmit();
	};

	const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
		if (e.key === 'Enter' && !e.shiftKey) {
			e.preventDefault();
			if (!cannotSend) onSubmit();
		}
	};

	const attach = (
		<ImageUploadButton
			onFilesSelected={material ? material.addPictures : onAddImages}
			onDocumentsSelected={(files) => (material ? material.addDocuments(files) : void addDocuments(files))}
			pictureRules={material ? MATERIAL_PICTURES : undefined}
			disabled={disabled || isProcessing || reading}
		/>
	);
	const tray = material ? <MaterialTray items={material.items} onRemove={material.remove} /> : null;

	const isCompact = variant === 'compact';
	const maxHeight = isCompact ? 120 : 300;
	const borderRadius = isCompact ? 12 : 18;

	const autoResize = (el: HTMLTextAreaElement) => {
		el.style.height = '0px';
		el.style.height =
			Math.min(Math.max(el.scrollHeight, isCompact ? 40 : 0), maxHeight) +
			'px';
	};

	const dragOverlay = isDragging && (
		<div className="absolute inset-0 flex items-center justify-center bg-brand/10 backdrop-blur-sm rounded-xl z-50 pointer-events-none">
			<p className="text-kumo-brand font-medium">{material ? 'Drop pictures or documents here' : 'Drop images here'}</p>
		</div>
	);

	if (isCompact) {
		return (
			<div className={cn('flex flex-col', className)} {...dragHandlers}>
				{aboveContent}
				<CreditsBanner
					limitsData={limitsData}
					onConnectCloudflare={onConnectCloudflare}
				>
					<div className="min-h-10 rounded-xl transition-all duration-200 bg-bg-4 dark:bg-kumo-elevated border box-border">
						{tray && <div className="px-2 pt-2">{tray}</div>}
						<form ref={formRef} onSubmit={handleSubmit}>
							<div className="relative flex min-h-10 items-center">
								{dragOverlay}
								{images.length > 0 && (
									<div className="mb-2">
										<ImageAttachmentPreview
											images={images}
											onRemove={onRemoveImage}
											compact={compactImagePreview}
										/>
									</div>
								)}
								<textarea
									value={value}
									onChange={(e) => {
										handleTextChange(e.target.value);
										autoResize(e.currentTarget);
									}}
									onKeyDown={handleKeyDown}
									disabled={disabled}
									placeholder={resolvedPlaceholder}
									rows={1}
									className="w-full bg-transparent rounded-xl px-3 pr-32 py-3 text-sm leading-5 ring-0 outline-none text-text-primary placeholder:text-text-primary/50! disabled:opacity-50 disabled:cursor-not-allowed resize-none overflow-y-auto no-scrollbar min-h-10 max-h-[120px] group"
									style={{
										height: '40px',
										minHeight: '40px',
									}}
									ref={(textarea) => {
										(
											internalTextareaRef as React.MutableRefObject<HTMLTextAreaElement | null>
										).current = textarea;
										if (textarea) autoResize(textarea);
									}}
								/>
								<div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-2">
									{rightActions}
									{attach}
									<OrangeButton
										type="submit"
										shape="square"
										size="sm"
										disabled={
											cannotSend ||
											disabled ||
											submitDisabled
										}
										aria-label="Send message"
										title="Send message"
										icon={
											submitIcon ?? (
												<ArrowRightIcon className="size-4" />
											)
										}
									/>
								</div>
							</div>
						</form>
					</div>
				</CreditsBanner>
			</div>
		);
	}

	// Expanded variant
	return (
		<CreditsBanner
			limitsData={limitsData}
			onConnectCloudflare={onConnectCloudflare}
			className={cn('w-full z-10', className)}
			radius={borderRadius}
		>
			<div
				className="w-full rounded-[18px] bg-bg-4 dark:bg-kumo-elevated cursor-text border transition-all duration-200 shadow-sm"
				onClick={(e) => {
					const target = e.target as HTMLElement;
					if (
						target.closest(
							'button, a, input, textarea, select, label, [role="button"]',
						)
					) {
						return;
					}
					internalTextareaRef.current?.focus();
				}}
			>
				<form
					ref={formRef}
					onSubmit={handleSubmit}
					className="flex z-10 flex-col w-full min-h-[136px] bg-bg-4 ring-0 dark:bg-kumo-elevated rounded-[18px] p-4 transition-all duration-200"
				>
					<div
						className={cn(
							'flex-1 flex flex-col relative',
							isDragging &&
								'ring-2 ring-brand ring-offset-2 rounded-lg',
						)}
						{...dragHandlers}
					>
						{dragOverlay}
						<textarea
							className="w-full resize-none ring-0 z-20 outline-0 placeholder:text-text-primary/60 text-text-primary group"
							value={value}
							placeholder={resolvedPlaceholder}
							autoFocus
							ref={(textarea) => {
								(
									internalTextareaRef as React.MutableRefObject<HTMLTextAreaElement | null>
								).current = textarea;
								if (textarea) autoResize(textarea);
							}}
							onChange={(e) => {
								handleTextChange(e.target.value);
								autoResize(e.currentTarget);
							}}
							onInput={(e) =>
								autoResize(
									e.currentTarget as HTMLTextAreaElement,
								)
							}
							onKeyDown={handleKeyDown}
							disabled={disabled}
						/>
						{tray && <div className="mt-3">{tray}</div>}
						{images.length > 0 && (
							<div className="mt-3">
								<ImageAttachmentPreview
									images={images}
									onRemove={onRemoveImage}
									compact={compactImagePreview}
								/>
							</div>
						)}
					</div>
					<div
						className={cn(
							'flex items-center mt-4 pt-1',
							leftActions ? 'justify-between' : 'justify-end',
						)}
					>
						{leftActions}
						<div
							className={cn(
								'flex items-center gap-2',
								leftActions && 'ml-4',
							)}
						>
							{rightActions}
							{attach}
							<OrangeButton
								type="submit"
								shape="square"
								size="sm"
								disabled={
									cannotSend || disabled || submitDisabled
								}
								aria-label="Send message"
								title="Send message"
								className="size-7!"
								icon={
									submitIcon ?? (
										<ArrowRightIcon className="size-5" />
									)
								}
							/>
						</div>
					</div>
				</form>
			</div>
		</CreditsBanner>
	);
}
