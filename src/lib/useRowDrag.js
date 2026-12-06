import { useEffect, useRef, useState } from "react";

// Drag and drop ordering of table rows (RP1-304 / RP1-306), mouse and touch alike (pointer events, so no
// HTML5 drag that phones do not support). Put `bodyRef` on the <tbody>, `rowProps(row)` on each <tr> and
// `handleProps(row)` on the grip button. While a row is dragged the list re-orders live; on release
// `onDrop(ids)` gets the ids in the new order. `onDrop` returns a promise: when it fails the rows go back.
export function useRowDrag(rows, { enabled, onDrop }) {
  const bodyRef = useRef(null);
  const [order, setOrder] = useState(null); // ids while dragging / saving; null = the rows as given
  const [dragId, setDragId] = useState(null);
  const startOrder = useRef(null);

  // New rows from the server replace a local order.
  useEffect(() => {
    setOrder(null);
  }, [rows]);

  const byId = new Map(rows.map((row) => [row.id, row]));
  const shown = order ? order.map((id) => byId.get(id)).filter(Boolean) : rows;

  const moveTo = (clientY) => {
    const body = bodyRef.current;
    if (!body || !dragId) return;
    const elements = Array.from(body.querySelectorAll("[data-drag-id]"));
    const others = elements.filter((element) => element.dataset.dragId !== dragId);
    let at = others.findIndex((element) => {
      const rect = element.getBoundingClientRect();
      return clientY < rect.top + rect.height / 2;
    });
    if (at < 0) at = others.length;
    const ids = others.map((element) => element.dataset.dragId);
    ids.splice(at, 0, dragId);
    setOrder((current) => (current && current.join() === ids.join() ? current : ids));
  };

  const finish = async () => {
    const before = startOrder.current;
    const after = order ?? before;
    setDragId(null);
    startOrder.current = null;
    if (!before || !after || before.join() === after.join()) return;
    try {
      await onDrop(after);
    } catch {
      setOrder(null); // back to the server's order
    }
  };

  const handleProps = (row) => ({
    disabled: !enabled,
    style: { touchAction: "none" },
    onPointerDown: (event) => {
      if (!enabled || event.button > 0) return;
      event.preventDefault();
      event.currentTarget.setPointerCapture?.(event.pointerId);
      startOrder.current = shown.map((item) => item.id);
      setOrder(startOrder.current);
      setDragId(row.id);
    },
    onPointerMove: (event) => {
      if (dragId === row.id) moveTo(event.clientY);
    },
    onPointerUp: () => {
      if (dragId === row.id) finish();
    },
    onPointerCancel: () => {
      if (dragId !== row.id) return;
      setDragId(null);
      setOrder(null);
      startOrder.current = null;
    },
  });

  const rowProps = (row) => ({ "data-drag-id": row.id });

  return { bodyRef, rows: shown, dragId, handleProps, rowProps };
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
