---
category: Components
title: Table 增强表格
toc: content
---

# Table 增强表格

基于 Ant Design Table 封装的增强表格组件，支持列宽实时调整、表头/分组拖拽、平铺与树形行拖拽及声明式汇总栏。

## 代码演示

<code src="./demo/basic.tsx" title="列宽、排序与拖动" description="拖动表头右边缘调整列宽，点击姓名排序，直接拖动表头调整列顺序；状态列设 lockPosition: true 锁定位置。"></code>

<code src="./demo/column-group.tsx" title="分组列调宽、父分组互换与跨组移入" description="叶子列支持实时调宽（父分组宽度联动，按 Esc 取消）；切换 mode 可体验同组换位、父分组整块互换、将叶子列拖入其他分组成为子列，以及对比分组 lockPosition: true 锁位与 canDrop 自定义规则。"></code>

<code src="./demo/row-drag.tsx" title="平铺与树形行拖拽" description="无拖动手柄，移入行显示可拖或禁止光标；支持平铺实时换位与树形整棵子树跨级拖入、悬停自动展开折叠父行，并与列宽/列拖拽共存。"></code>

<code src="./demo/summary.tsx" title="声明式汇总栏" description="在列定义直接配置 summary（内置 sum/avg/count/min/max、自定义渲染），或通过 summaryConfig.rows 配置多行小计与后端全量总计；自动对齐列拖拽、列显隐、分组、固定列与选择列偏移。"></code>

## API

### Table

继承 [Ant Design Table](https://ant.design/components/table-cn#api) 的所有原生属性，并扩展以下配置：

| 属性                | 说明                                                                                                               | 类型                                | 默认值      |
| ------------------- | ------------------------------------------------------------------------------------------------------------------ | ----------------------------------- | ----------- |
| prefixCls           | 自定义组件类名前缀                                                                                                 | `string`                            | `htd-table` |
| columnResize        | 拖动表头边缘调整列宽，单列可设 `resizable: false`                                                                  | `boolean`                           | `false`     |
| columnDrag          | 拖动表头重排，单列或分组列可设 `lockPosition: true` 锁定位置；传配置对象可切换 `sibling` / `tree` 模式并自定义规则 | `boolean \| ColumnDragOptions`      | `false`     |
| rowDrag             | 启用整行拖拽（无手柄）；传配置对象可开启 `tree` 模式与自定义规则                                                   | `boolean \| RowDragOptions`         | `false`     |
| onRowDragEnd        | 行拖拽有效落位后触发，提供不可变生成的 `nextDataSource`                                                            | `(event: RowDragEndEvent) => void`  | —           |
| summaryConfig       | 声明式汇总栏配置（按可见列自动对齐）；传原生 `summary` 时优先使用原生                                              | `boolean \| TableSummaryConfig`     | —           |
| columnState         | 受控列状态，数组顺序即列顺序；支持 `parentKey` 表达动态父分组归属                                                  | `TableColumnState`                  | —           |
| defaultColumnState  | 非受控初始列状态                                                                                                   | `TableColumnState`                  | —           |
| onColumnStateChange | 松手提交新宽度、顺序或父分组变化时触发                                                                             | `(state: TableColumnState) => void` | —           |

### ColumnDragOptions

叶子列和分组列均支持 `lockPosition`，默认关闭。开启后会锁定当前布局中的位置，保留 `columnState` 已保存的列序和分组。锁定分组会锁定当前组内所有列。仅锁定某个子列时，其父组不能整体拖起，但仍可接收不会移动该子列的拖入操作。

| 属性            | 说明                                                                                                     | 类型                                      | 默认值         |
| --------------- | -------------------------------------------------------------------------------------------------------- | ----------------------------------------- | -------------- |
| mode            | 拖拽预设模式：`same-group`（同组叶子）、`sibling`（含父分组同级互换）、`tree`（可移入分组）              | `'same-group' \| 'sibling' \| 'tree'`     | `'same-group'` |
| maxDepth        | 允许的最大表头嵌套层级                                                                                   | `number`                                  | `Infinity`     |
| allowEmptyGroup | 是否允许移出分组的最后一个可见子列                                                                       | `boolean`                                 | `false`        |
| canDrag         | 自定义节点是否可发起拖拽（在 `fixed` 与列级 `lockPosition: true` 之后执行，仅作进一步收紧）              | `(node: ColumnDragNode) => boolean`       | —              |
| canDrop         | 自定义落点判定（`placement` 为 `'before' \| 'after' \| 'inside'`；无法绕过 `lockPosition: true` 位置锁） | `(context: ColumnDropContext) => boolean` | —              |
| onDragEnd       | 成功落位并提交状态后的回调                                                                               | `(context: ColumnDropContext) => void`    | —              |

### RowDragOptions

| 属性            | 说明                                                                  | 类型                                   | 默认值       |
| --------------- | --------------------------------------------------------------------- | -------------------------------------- | ------------ |
| mode            | 行拖拽模式：`flat`（平铺实时换位）或 `tree`（树形跨级与移入成为子行） | `'flat' \| 'tree'`                     | `'flat'`     |
| childrenKey     | 树形子节点字段名                                                      | `string`                               | `'children'` |
| maxDepth        | 树形模式允许的最大嵌套层级（连同被拖子树高度一并校验）                | `number`                               | `Infinity`   |
| autoExpandDelay | 树形模式下悬停折叠父行自动展开的毫秒数；`false` 关闭                  | `number \| false`                      | `500`        |
| canDrag         | 自定义某行是否允许拖动；返回 `false` 时移入显示 `not-allowed`         | `(node: RowDragNode) => boolean`       | —            |
| canDrop         | 自定义落点判定（`placement` 为 `'before' \| 'after' \| 'inside'`）    | `(context: RowDropContext) => boolean` | —            |
| onDragEnd       | 有效落位后触发（含 `nextDataSource`）                                 | `(event: RowDragEndEvent) => void`     | —            |

### TableSummaryConfig

| 属性          | 说明                                                                           | 类型                           | 默认值       |
| ------------- | ------------------------------------------------------------------------------ | ------------------------------ | ------------ |
| fixed         | 汇总栏固定位置：`true` / `'bottom'` 吸底，`'top'` 吸顶，`false` 随表体滚动     | `boolean \| 'top' \| 'bottom'` | `false`      |
| treeScope     | 树形数据前端聚合统计口径：`top`（仅顶层）/ `leaf`（仅叶子）/ `all`（全节点）   | `'top' \| 'leaf' \| 'all'`     | `'top'`      |
| childrenKey   | 树形子节点字段名；缺省时依次读取 `expandable.childrenColumnName`、`'children'` | `string`                       | `'children'` |
| showWhenEmpty | 空数据时是否仍展示汇总栏                                                       | `boolean`                      | `false`      |
| label         | 单行快捷模式下，首列未配置 `column.summary` 时的默认标签                       | `ReactNode`                    | —            |
| rows          | 多行汇总配置（支持复用列规则的 `'auto'` 行与后端总计 `'values'` 行）           | `SummaryRowConfig[]`           | —            |

> 叶子列支持配置 `summary?: 'sum' | 'avg' | 'count' | 'min' | 'max' | ColumnSummaryConfig | ((ctx) => ReactNode) | ReactNode`，只要任意可见列声明了 `summary` 即自动启用单行汇总，无需手动计算 `Table.Summary.Cell` 的 `index`。
