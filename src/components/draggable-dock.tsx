import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';

interface Props {
	storageKey: string;
	/** Classes that place the dock until the owner moves it. */
	defaultClassName: string;
	className?: string;
	children: ReactNode;
}

interface Point {
	x: number;
	y: number;
}

const MARGIN = 10;
const DRAG_THRESHOLD = 6;

const clamp = (value: number, min: number, max: number): number => Math.min(Math.max(value, min), Math.max(min, max));

function readSaved(key: string): Point | null {
	try {
		const raw = JSON.parse(localStorage.getItem(key) ?? 'null') as Partial<Point> | null;
		return raw && Number.isFinite(raw.x) && Number.isFinite(raw.y) ? { x: raw.x as number, y: raw.y as number } : null;
	} catch {
		return null;
	}
}

/** A floating control the owner can drag anywhere; it glides to the nearest side and remembers where it was left. */
export function DraggableDock({ storageKey, defaultClassName, className = '', children }: Props) {
	const box = useRef<HTMLDivElement>(null);
	const [pos, setPos] = useState<Point | null>(() => readSaved(storageKey));
	const [dragging, setDragging] = useState(false);
	const [gliding, setGliding] = useState(false);
	const drag = useRef<{ startX: number; startY: number; originX: number; originY: number; moved: boolean; id: number } | null>(null);

	const fit = useCallback((p: Point): Point => {
		const el = box.current;
		const w = el?.offsetWidth ?? 0;
		const h = el?.offsetHeight ?? 0;
		return { x: clamp(p.x, MARGIN, window.innerWidth - w - MARGIN), y: clamp(p.y, MARGIN, window.innerHeight - h - MARGIN) };
	}, []);

	useEffect(() => {
		const onResize = () => setPos((p) => (p ? fit(p) : p));
		onResize();
		window.addEventListener('resize', onResize);
		return () => window.removeEventListener('resize', onResize);
	}, [fit]);

	const onDown = (e: ReactPointerEvent<HTMLDivElement>) => {
		if (e.button !== 0 || !box.current) return;
		const rect = box.current.getBoundingClientRect();
		drag.current = { startX: e.clientX, startY: e.clientY, originX: rect.left, originY: rect.top, moved: false, id: e.pointerId };
	};

	const onMove = (e: ReactPointerEvent<HTMLDivElement>) => {
		const d = drag.current;
		if (!d || d.id !== e.pointerId) return;
		const dx = e.clientX - d.startX;
		const dy = e.clientY - d.startY;
		if (!d.moved) {
			if (Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
			d.moved = true;
			setGliding(false);
			setDragging(true);
			box.current?.setPointerCapture(e.pointerId);
		}
		setPos(fit({ x: d.originX + dx, y: d.originY + dy }));
	};

	const onUp = (e: ReactPointerEvent<HTMLDivElement>) => {
		const d = drag.current;
		drag.current = null;
		if (!d?.moved) return;
		box.current?.releasePointerCapture(e.pointerId);
		setDragging(false);
		// The click that follows a drag must not press the button inside.
		const swallow = (ev: MouseEvent) => ev.stopPropagation();
		window.addEventListener('click', swallow, { capture: true, once: true });
		window.setTimeout(() => window.removeEventListener('click', swallow, true), 0);
		const el = box.current;
		if (!el) return;
		const rect = el.getBoundingClientRect();
		const toRight = rect.left + rect.width / 2 > window.innerWidth / 2;
		const snapped = fit({ x: toRight ? window.innerWidth - rect.width - MARGIN : MARGIN, y: rect.top });
		setGliding(true);
		setPos(snapped);
		try {
			localStorage.setItem(storageKey, JSON.stringify(snapped));
		} catch {
			// remembering the spot is a convenience only
		}
	};

	return (
		<div
			ref={box}
			onPointerDown={onDown}
			onPointerMove={onMove}
			onPointerUp={onUp}
			onPointerCancel={onUp}
			className={`fixed z-[70] touch-none select-none ${pos ? '' : defaultClassName} ${dragging ? 'cursor-grabbing' : 'cursor-grab'} ${className}`}
			style={{
				...(pos ? { left: pos.x, top: pos.y } : {}),
				transition: gliding ? 'left 280ms cubic-bezier(0.22, 1, 0.36, 1), top 280ms cubic-bezier(0.22, 1, 0.36, 1)' : undefined,
				transform: dragging ? 'scale(1.06)' : undefined,
				filter: dragging ? 'drop-shadow(0 12px 24px rgba(139,240,196,0.35))' : undefined,
			}}
		>
			{children}
		</div>
	);
}
