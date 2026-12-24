type Point = { x: number; y: number };
type View = Point & { scale: number };
type Size = { width: number; height: number };
const home = (): View => ({ x: 0, y: 0, scale: 1 });
const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const middle = (a: Point, b: Point) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

/** 锚点是相对于视窗中心的坐标，缩放时保持它指向原先的棋盘位置。 */
export function zoomMapAt(view: View, target: number, anchor: Point): View {
  const scale = clamp(target, 1, 3.5);
  const ratio = scale / view.scale;
  return { scale, x: anchor.x + (view.x - anchor.x) * ratio, y: anchor.y + (view.y - anchor.y) * ratio };
}

export function boundMapView(view: View, viewport: Size, board: Size): View {
  const x = Math.max(0, (board.width * view.scale - viewport.width) / 2);
  const y = Math.max(0, (board.height * view.scale - viewport.height) / 2);
  return { scale: view.scale, x: clamp(view.x, -x, x) || 0, y: clamp(view.y, -y, y) || 0 };
}

export function createMapCamera(viewport: HTMLElement, world: HTMLElement, cancelTilePresses: () => void) {
  let view = home();
  let enabled = false, dragging = false, blockClick = false;
  let origin: Point | undefined;
  const pointers = new Map<number, Point>();

  const local = (p: Point) => {
    const rect = viewport.getBoundingClientRect();
    return { x: p.x - rect.left - rect.width / 2, y: p.y - rect.top - rect.height / 2 };
  };
  const redraw = () => {
    if (!enabled) return;
    view = boundMapView(view, { width: viewport.clientWidth, height: viewport.clientHeight },
      { width: world.offsetWidth, height: world.offsetHeight });
    world.style.transform = `translate(${view.x}px, ${view.y}px) scale(${view.scale})`;
    viewport.classList.toggle('is-zoomed', view.scale > 1);
  };
  const setEnabled = (active: boolean) => {
    enabled = active;
    pointers.clear();
    view = home();
    dragging = blockClick = false;
    origin = undefined;
    viewport.classList.remove('is-dragging', 'is-zoomed');
    if (active) viewport.tabIndex = 0;
    else {
      viewport.removeAttribute('tabindex');
      world.style.removeProperty('transform');
    }
  };
  const claimGesture = () => {
    if (dragging) return;
    dragging = blockClick = true;
    cancelTilePresses();
    viewport.classList.add('is-dragging');
    for (const id of pointers.keys()) viewport.setPointerCapture(id);
  };

  viewport.addEventListener('pointerdown', e => {
    if (!enabled || e.button !== 0) return;
    const point = { x: e.clientX, y: e.clientY };
    if (!pointers.size) { origin = point; blockClick = false; }
    pointers.set(e.pointerId, point);
    if (pointers.size > 1) {
      if (dragging) viewport.setPointerCapture(e.pointerId);
      else claimGesture();
    }
  }, true);
  viewport.addEventListener('pointermove', e => {
    const before = pointers.get(e.pointerId);
    if (!enabled || !before) return;
    const now = { x: e.clientX, y: e.clientY };
    const pair = [...pointers.keys()].slice(0, 2);
    pointers.set(e.pointerId, now);
    if (pair.length === 2) {
      if (!pair.includes(e.pointerId)) return;
      const other = pointers.get(pair.find(id => id !== e.pointerId)!)!;
      const from = middle(before, other), to = middle(now, other);
      view = zoomMapAt(view, view.scale * distance(now, other) / Math.max(1, distance(before, other)), local(from));
      view.x += to.x - from.x;
      view.y += to.y - from.y;
    } else {
      if (!dragging && (!origin || distance(now, origin) < 7)) return;
      const start = dragging ? before : origin!;
      claimGesture();
      view.x += now.x - start.x;
      view.y += now.y - start.y;
    }
    redraw();
  }, true);
  const endPointer = (e: PointerEvent) => {
    if (!pointers.delete(e.pointerId) || pointers.size) return;
    dragging = false;
    origin = undefined;
    viewport.classList.remove('is-dragging');
  };
  // Mouse may be released outside the viewport before a drag is claimed.
  window.addEventListener('pointerup', endPointer, true);
  window.addEventListener('pointercancel', endPointer, true);
  viewport.addEventListener('click', e => {
    if (enabled && blockClick && e.detail !== 0) { e.preventDefault(); e.stopImmediatePropagation(); }
  }, true);
  viewport.addEventListener('contextmenu', e => {
    if (enabled && dragging) { e.preventDefault(); e.stopImmediatePropagation(); }
  }, true);
  viewport.addEventListener('wheel', e => {
    if (!enabled || !e.deltaY) return;
    e.preventDefault();
    const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? viewport.clientHeight : 1;
    // A fast wheel step should not jump from the overview straight to maximum zoom.
    const delta = clamp(e.deltaY * unit, -100, 100);
    view = zoomMapAt(view, view.scale * Math.exp(-delta * .0024), local({ x: e.clientX, y: e.clientY }));
    redraw();
  }, { passive: false });
  viewport.addEventListener('keydown', e => {
    if (!enabled || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === '0' || e.key === 'Home') view = home();
    else if (e.key === '+' || e.key === '=' || e.key === '-') {
      view = zoomMapAt(view, view.scale * (e.key === '-' ? 1 / 1.25 : 1.25), { x: 0, y: 0 });
    } else return;
    e.preventDefault();
    redraw();
  });
  return { setEnabled, redraw, hasGesture: () => dragging };
}
