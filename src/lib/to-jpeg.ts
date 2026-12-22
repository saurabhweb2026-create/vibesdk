/** Instagram only accepts JPEG pictures, so every picture is re-encoded before it is sent. */
export async function toJpegDataUrl(source: string): Promise<string> {
	const img = new Image();
	img.src = source;
	await img.decode();
	const canvas = document.createElement('canvas');
	canvas.width = img.naturalWidth;
	canvas.height = img.naturalHeight;
	const ctx = canvas.getContext('2d');
	if (!ctx) throw new Error('Could not prepare the picture');
	ctx.fillStyle = '#ffffff';
	ctx.fillRect(0, 0, canvas.width, canvas.height);
	ctx.drawImage(img, 0, 0);
	return canvas.toDataURL('image/jpeg', 0.92);
}
