---
category: Components
title: Table
toc: content
---

# Table

An enhanced wrapper around Ant Design Table featuring live column resizing, column/group dragging, handle-less flat & tree row dragging, and declarative column-aligned summaries.

## Demos

<code src="./demo/basic.tsx" title="Resize, sort, and reorder columns" description="Drag a header’s right edge to resize it, click Name to sort rows, or drag headers to reorder; the Status column sets lockPosition: true to lock its position."></code>

<code src="./demo/column-group.tsx" title="Grouped resize, parent swap & nesting into groups" description="Resize leaf columns in real time (parent groups resize with them; press Esc to cancel), switch drag modes for parent-group swapping or nesting leaves into other groups, and compare group-level lockPosition: true with custom canDrop rules."></code>

<code src="./demo/row-drag.tsx" title="Flat & tree row drag sorting" description="No drag handle column — hovering rows reveals move or not-allowed cursor. Supports real-time vertical sorting in flat mode and subtree nesting with auto-expand in tree mode, alongside column resize and column drag."></code>

<code src="./demo/summary.tsx" title="Declarative summary bar" description="Declare summary directly on columns (built-in sum/avg/count/min/max or custom renderers) or configure multi-row page subtotals and server totals via summaryConfig.rows — auto-aligned with column drag, visibility, groups, fixed columns, and row selection."></code>

## API

### Table

Inherits all props from [Ant Design Table](https://ant.design/components/table#api), with the following extensions:

| Prop                | Description                                                                                                                                                    | Type                                | Default     |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- | ----------- |
| prefixCls           | Custom component CSS prefix                                                                                                                                    | `string`                            | `htd-table` |
| columnResize        | Resize columns from the header edge. Set `resizable: false` on a column to disable it.                                                                         | `boolean`                           | `false`     |
| columnDrag          | Enable header drag reordering. Set `lockPosition: true` on a column or group to lock its position; pass options for `sibling` / `tree` modes and custom rules. | `boolean \| ColumnDragOptions`      | `false`     |
| rowDrag             | Enable handle-less row drag sorting; pass options for `tree` mode and custom rules.                                                                            | `boolean \| RowDragOptions`         | `false`     |
| onRowDragEnd        | Called when a row drop commits, providing the immutable `nextDataSource`.                                                                                      | `(event: RowDragEndEvent) => void`  | —           |
| summaryConfig       | Declarative column-aligned summary bar config; native `summary` takes precedence when provided.                                                                | `boolean \| TableSummaryConfig`     | —           |
| columnState         | Controlled column state in display order; supports `parentKey` for dynamic group membership.                                                                   | `TableColumnState`                  | —           |
| defaultColumnState  | Initial uncontrolled column state.                                                                                                                             | `TableColumnState`                  | —           |
| onColumnStateChange | Called when a resize, reorder, or group change is committed.                                                                                                   | `(state: TableColumnState) => void` | —           |

### ColumnDragOptions

Set `lockPosition: true` on a column or group to lock its position in the current layout. Saved column order and group membership are preserved. A locked group locks all its current children. Locking a single child prevents dragging the whole group, but the group can still accept drops that leave the child in place. The default is `false`.

| Prop            | Description                                                                                                                               | Type                                      | Default        |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------- | -------------- |
| mode            | Preset drag mode: `same-group`, `sibling` (parent group swap), or `tree` (nest into groups).                                              | `'same-group' \| 'sibling' \| 'tree'`     | `'same-group'` |
| maxDepth        | Maximum allowed header nesting depth.                                                                                                     | `number`                                  | `Infinity`     |
| allowEmptyGroup | Whether dragging out the last visible child of a group is allowed.                                                                        | `boolean`                                 | `false`        |
| canDrag         | Custom predicate controlling whether a header node can start dragging (runs after `fixed` and column `lockPosition: true`).               | `(node: ColumnDragNode) => boolean`       | —              |
| canDrop         | Custom predicate controlling whether `source` can drop on `target` (`before`/`after`/`inside`; cannot bypass `lockPosition: true` locks). | `(context: ColumnDropContext) => boolean` | —              |
| onDragEnd       | Called after a drop commits a new column state.                                                                                           | `(context: ColumnDropContext) => void`    | —              |

### RowDragOptions

| Prop            | Description                                                                                     | Type                                   | Default      |
| --------------- | ----------------------------------------------------------------------------------------------- | -------------------------------------- | ------------ |
| mode            | Row drag mode: `flat` (real-time vertical swap) or `tree` (cross-level subtree & nesting).      | `'flat' \| 'tree'`                     | `'flat'`     |
| childrenKey     | Tree children field name.                                                                       | `string`                               | `'children'` |
| maxDepth        | Maximum allowed tree depth (accounts for the dragged subtree's height).                         | `number`                               | `Infinity`   |
| autoExpandDelay | Delay (ms) before auto-expanding a collapsed parent row on hover; `false` disables it.          | `number \| false`                      | `500`        |
| canDrag         | Custom predicate controlling whether a row can start dragging (`false` shows `not-allowed`).    | `(node: RowDragNode) => boolean`       | —            |
| canDrop         | Custom predicate controlling whether `source` can drop on `target` (`before`/`after`/`inside`). | `(context: RowDropContext) => boolean` | —            |
| onDragEnd       | Called after a valid drop commits (includes immutable `nextDataSource`).                        | `(event: RowDragEndEvent) => void`     | —            |

### TableSummaryConfig

| Prop          | Description                                                                                        | Type                           | Default      |
| ------------- | -------------------------------------------------------------------------------------------------- | ------------------------------ | ------------ |
| fixed         | Pin summary bar: `true` / `'bottom'` pins to bottom, `'top'` pins to top, `false` scrolls inline.  | `boolean \| 'top' \| 'bottom'` | `false`      |
| treeScope     | Tree aggregation scope: `'top'` (root rows), `'leaf'` (leaf rows), or `'all'` (every node).        | `'top' \| 'leaf' \| 'all'`     | `'top'`      |
| childrenKey   | Tree children field name (defaults to `expandable.childrenColumnName` or `'children'`).            | `string`                       | `'children'` |
| showWhenEmpty | Whether to keep rendering the summary bar when `dataSource` is empty.                              | `boolean`                      | `false`      |
| label         | Fallback label rendered in the first visible column in single-row mode.                            | `ReactNode`                    | —            |
| rows          | Multi-row summary definitions (supports `'auto'` column aggregation and `'values'` server totals). | `SummaryRowConfig[]`           | —            |

> Leaf columns support `summary?: 'sum' | 'avg' | 'count' | 'min' | 'max' | ColumnSummaryConfig | ((ctx) => ReactNode) | ReactNode`. Any visible column declaring `summary` automatically enables the summary bar without manual `Table.Summary.Cell` index math.
