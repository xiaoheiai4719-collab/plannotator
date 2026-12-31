/**
 * The execution checklist widget's window (#1412). Pi draws at most 10 lines
 * of a widget (`InteractiveMode.MAX_WIDGET_LINES`) and cuts the rest with
 * "... (widget truncated)", so past item 10 the widget used to stop showing
 * what the agent works on. The widget now shows 10 items that keep the next
 * open item in view: the first 10 until that item is past them, then a window
 * that ends on it, moving down one item as steps complete, and the last 10
 * once everything is done.
 *
 * UI only: the result feeds `ctx.ui.setWidget`, never a message or a prompt.
 */

/** Pi's widget line cap. */
export const PI_WIDGET_MAX_LINES = 10;

export function checklistWindow<T extends { completed: boolean }>(
	items: readonly T[],
	maxLines: number = PI_WIDGET_MAX_LINES,
): T[] {
	if (items.length <= maxLines) return [...items];
	const next = items.findIndex((item) => !item.completed);
	const end = next === -1 ? items.length : Math.max(maxLines, next + 1);
	return items.slice(end - maxLines, end);
}

export type OmpChecklistMode = "compact" | "full" | "hide";

/** OMP is a Bun host; use its terminal-column measure, not UTF-16 length.
 * The conservative fallback keeps rows bounded even outside that runtime.
 */
function columnWidth(text: string): number {
	const bun = (globalThis as { Bun?: { stringWidth(text: string): number } }).Bun;
	return bun?.stringWidth(text) ?? text.length * 2;
}

function fitRow(text: string, width: number): string {
	if (width <= 0) return "";
	const line = text.replace(/\s+/g, " ");
	if (columnWidth(line) <= width) return line;
	const ellipsis = "…";
	const available = width - columnWidth(ellipsis);
	if (available < 0) return "";
	let result = "";
	let columns = 0;
	for (const { segment } of new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(line)) {
		const size = columnWidth(segment);
		if (columns + size > available) break;
		result += segment;
		columns += size;
	}
	return result + ellipsis;
}

/** OMP wraps line-array widgets after applying its ten-item cap. A rows
 * component instead gets the actual dock width on every render, including
 * after a resize. Keep its compact mode to two physical rows, and make the
 * expanded window fit one row per item even on narrow panes.
 */
export function ompChecklistRows(
	items: readonly { step: number; text: string; completed: boolean }[],
	mode: Exclude<OmpChecklistMode, "hide">,
	width: number,
): string[] {
	if (width <= 0 || items.length === 0) return [];
	const row = (item: (typeof items)[number]) =>
		`${item.completed ? "☑" : "☐"} ${item.text}`;
	if (mode === "full") return checklistWindow(items).map(item => fitRow(row(item), width));
	const done = items.filter(item => item.completed).length;
	const current = items.find(item => !item.completed);
	const rows = [`${done}/${items.length} complete`];
	if (current) rows.push(row(current));
	return rows.map(line => fitRow(line, width));
}
