import { useEffect, useRef, useState } from "react";
import { api } from "./api";
import { useApi } from "./useApi";

const EASE = "cubic-bezier(0.2, 0.8, 0.2, 1)";
const SLIDE_MS = 200;

// The nearest box that scrolls up and down (the page layout's main area, or the window).
const scrollBoxOf = (element) => {
  for (let node = element?.parentElement; node; node = node.parentElement) {
    const { overflowY } = getComputedStyle(node);
    if ((overflowY === "auto" || overflowY === "scroll") && node.scrollHeight > node.clientHeight) return node;
  }
  return document.scrollingElement;
};

// Drag and drop ordering of table rows (RP1-304 / RP1-306), mouse and touch alike (pointer events, so no
// HTML5 drag that phones do not support). Put `bodyRef` on the <tbody>, `rowProps(row)` on each <tr>,
// `rowClass(row)` in its className and `handleProps(row)` on the grip button.
// How it moves (like the usual sortable lists): while dragging nothing is re-ordered in React. The held row follows
// the pointer pixel by pixel (a transform) and the rows it passes slide out of its way (a CSS transition). On release
// the row eases into its slot, then the new order is set and `onDrop(ids)` saves it (when that fails the rows go back).
// The page scrolls near the top and bottom edge, so a row can go anywhere; Esc cancels.
export function useRowDrag(rows, { enabled, onDrop }) {
  const bodyRef = useRef(null);
  const [order, setOrder] = useState(null); // ids after a drop, until the server's rows come back
  const [dragId, setDragId] = useState(null);
  const [droppedId, setDroppedId] = useState(null); // the row just dropped: flashes, then settles
  const drag = useRef(null); // the measurements of the drag in progress
  const onDropRef = useRef(onDrop);
  onDropRef.current = onDrop;

  // New rows from the server replace a local order.
  useEffect(() => {
    setOrder(null);
  }, [rows]);

  const byId = new Map(rows.map((row) => [row.id, row]));
  const shown = order ? order.map((id) => byId.get(id)).filter(Boolean) : rows;

  // The dropped row flashes for a moment.
  useEffect(() => {
    if (!droppedId) return undefined;
    const timer = setTimeout(() => setDroppedId(null), 1200);
    return () => clearTimeout(timer);
  }, [droppedId]);

  useEffect(() => {
    const state = drag.current;
    if (!dragId || !state) return undefined;
    const { elements, from, tops, heights, held } = state;
    const body = bodyRef.current;
    const scroller = scrollBoxOf(body);
    const gap = heights[from];
    let pointerY = state.startY;
    let target = from;
    let frame = 0;
    let finished = false;

    const { cursor, userSelect } = document.body.style;
    document.body.style.cursor = "grabbing";
    document.body.style.userSelect = "none";
    elements.forEach((element, index) => {
      element.style.willChange = "transform";
      element.style.transition = index === from ? "none" : `transform ${SLIDE_MS}ms ${EASE}`;
    });

    // Lay the rows out for the pointer: the held row under it, the rows it passed moved by its height.
    const layout = () => {
      const offset = pointerY - body.getBoundingClientRect().top - state.startOffset; // in table terms, so scrolling counts
      const minimum = -tops[from];
      const maximum = tops[tops.length - 1] + heights[heights.length - 1] - tops[from] - gap;
      const dy = Math.max(minimum, Math.min(maximum, offset));
      held.style.transform = `translateY(${dy}px)`;
      const center = tops[from] + dy + gap / 2;
      target = from;
      elements.forEach((element, index) => {
        if (index === from) return;
        const middle = tops[index] + heights[index] / 2;
        let shift = 0;
        if (index > from && center > middle) shift = -gap;
        if (index < from && center < middle) shift = gap;
        if (shift < 0) target = Math.max(target, index);
        if (shift > 0) target = Math.min(target, index);
        element.style.transform = shift ? `translateY(${shift}px)` : "";
      });
    };

    const tick = () => {
      const edge = 70;
      const step = pointerY < edge ? -14 : pointerY > window.innerHeight - edge ? 14 : 0;
      if (step && scroller) {
        scroller.scrollBy(0, step);
        layout();
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);

    const clear = () => {
      elements.forEach((element) => {
        element.style.transition = "none";
        element.style.transform = "";
        element.style.willChange = "";
      });
      // Back to the classes' own transitions on the next frame (after the new order is drawn).
      requestAnimationFrame(() => elements.forEach((element) => (element.style.transition = "")));
    };

    const finish = (save) => {
      if (finished) return;
      finished = true;
      cancelAnimationFrame(frame);
      const ids = elements.map((element) => element.dataset.dragId);
      const moved = save && target !== from;
      if (moved) ids.splice(target, 0, ids.splice(from, 1)[0]);
      // Ease the held row into its slot (or back home), then show the new order without any jump.
      let slot = 0;
      if (moved && target > from) for (let i = from + 1; i <= target; i += 1) slot += heights[i];
      if (moved && target < from) for (let i = target; i < from; i += 1) slot -= heights[i];
      held.style.transition = `transform ${SLIDE_MS}ms ${EASE}`;
      held.style.transform = `translateY(${slot}px)`;
      if (!moved) elements.forEach((element, index) => index !== from && (element.style.transform = ""));
      setTimeout(() => {
        clear();
        drag.current = null;
        setDragId(null);
        if (!moved) return;
        setOrder(ids);
        setDroppedId(held.dataset.dragId);
        Promise.resolve(onDropRef.current(ids)).catch(() => setOrder(null)); // back to the server's order
      }, SLIDE_MS);
    };

    const onMove = (event) => {
      event.preventDefault();
      pointerY = event.clientY;
      layout();
    };
    const onUp = () => finish(true);
    const onCancel = () => finish(false);
    const onKey = (event) => event.key === "Escape" && finish(false);

    window.addEventListener("pointermove", onMove, { passive: false });
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
    window.addEventListener("keydown", onKey);
    return () => {
      cancelAnimationFrame(frame);
      document.body.style.cursor = cursor;
      document.body.style.userSelect = userSelect;
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
      window.removeEventListener("keydown", onKey);
    };
  }, [dragId]);

  const handleProps = (row) => ({
    disabled: !enabled,
    style: { touchAction: "none" },
    onPointerDown: (event) => {
      const body = bodyRef.current;
      if (!enabled || dragId || !body || event.button > 0) return;
      event.preventDefault();
      const elements = Array.from(body.querySelectorAll("[data-drag-id]"));
      const from = elements.findIndex((element) => element.dataset.dragId === row.id);
      if (from < 0) return;
      const origin = body.getBoundingClientRect().top;
      const rects = elements.map((element) => element.getBoundingClientRect());
      drag.current = {
        elements,
        from,
        held: elements[from],
        tops: rects.map((rect) => rect.top - origin),
        heights: rects.map((rect) => rect.height),
        startY: event.clientY,
        startOffset: event.clientY - origin,
      };
      setDragId(row.id);
    },
  });

  const rowProps = (row) => ({ "data-drag-id": row.id });

  // The class of a row: lifted while dragged, a green flash just after the drop.
  const rowClass = (row, normal = "") =>
    row.id === dragId
      ? "relative z-10 scale-[1.01] bg-emerald-50 shadow-lg"
      : row.id === droppedId
        ? "bg-emerald-100/70 transition-colors duration-1000"
        : `transition-colors duration-1000 ${normal}`;

  return { bodyRef, rows: shown, dragId, handleProps, rowProps, rowClass };
}

// The order endpoints (`PUT <path>/order`) want every id in the new order, but a list shows one page: the ids of
// the whole list are read (unfiltered, in the saved order), the page's part is swapped for its new order and sent.
export async function saveListOrder(api, path, pageIds, start) {
  const all = [];
  for (let page = 1; ; page += 1) {
    const result = await api.get(path, { page, perPage: 100 });
    all.push(...(result?.data ?? []).map((row) => row.id));
    if (page >= (result?.meta?.totalPages ?? 1)) break;
  }
  const before = all.slice(start, start + pageIds.length);
  if (before.length !== pageIds.length || before.some((id) => !pageIds.includes(id))) {
    throw new Error("The list changed in the meantime. It has been reloaded: please drag again.");
  }
  return api.put(`${path}/order`, { ids: [...all.slice(0, start), ...pageIds, ...all.slice(start + pageIds.length)] });
}

// A new order waiting for approval (Master Data approval On): `{ requestNo }` or null. While one waits the backend
// refuses another reorder, so the page shows it and turns the handles off. `page` is the approval page name
// (e.g. "Budget Head"); a failed read (no access to approvals) counts as none waiting.
export function usePendingOrder(resource, page, deps = []) {
  const answer = useApi(
    () =>
      api
        .get("/approvals", { module: "master", status: "pending", search: page, perPage: 50 })
        .then((result) => (result?.data ?? []).find((item) => item.resource === resource && item.recordId === "order") ?? null)
        .catch(() => null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [resource, page, ...deps],
  );
  return { pending: answer.data ?? null, reload: answer.reload };
}
