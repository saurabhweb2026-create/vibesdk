import qrcode from 'qrcode-generator';

const RUPEES = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Paise as rupees, like ₹1,234.50. */
export const formatPaise = (paise: number): string => RUPEES.format(paise / 100);

/** A UPI payment link; phones open it in GPay, PhonePe, Paytm or any UPI app. */
export function upiLink(upiId: string, payee: string, paise: number, note: string): string {
	const params = new URLSearchParams({ pa: upiId, pn: payee.slice(0, 50), am: (paise / 100).toFixed(2), cu: 'INR', tn: note.slice(0, 60) });
	return `upi://pay?${params.toString()}`;
}

/** A QR code as an SVG string, drawn from the code's own modules so it stays sharp when printed. */
export function qrSvg(text: string, size = 168): string {
	const qr = qrcode(0, 'M');
	qr.addData(text);
	qr.make();
	const count = qr.getModuleCount();
	const quiet = 4;
	const cells = count + quiet * 2;
	let path = '';
	for (let r = 0; r < count; r++) {
		for (let c = 0; c < count; c++) {
			if (qr.isDark(r, c)) path += `M${c + quiet} ${r + quiet}h1v1h-1z`;
		}
	}
	return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${cells} ${cells}" width="${size}" height="${size}" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/><path d="${path}" fill="#000"/></svg>`;
}
