import { createStyles, css, keyframes } from 'antd-style';
import { useAntdPrefixCls } from '../../../configProvider/usePrefixCls';

const useTableStyles = createStyles(({ token }, antdPrefix: string = 'ant') => {
  // 落位后柔和闪亮确认：使用内阴影覆盖单元格而不覆盖主题底色/悬停态。
  const rowSettledPulse = keyframes`
      0% {
        box-shadow: inset 0 0 0 9999px ${token.colorPrimaryBg};
      }
      100% {
        box-shadow: inset 0 0 0 9999px transparent;
      }
    `;

  const rowSettledFirstCellPulse = keyframes`
      0% {
        box-shadow: inset 3px 0 0 ${token.colorPrimary},
          inset 0 0 0 9999px ${token.colorPrimaryBg};
      }
      100% {
        box-shadow: inset 3px 0 0 transparent,
          inset 0 0 0 9999px transparent;
      }
    `;

  return {
    draggableHeader: css`
      &&&& {
        cursor: move;
        user-select: none;
      }
    `,
    columnMoving: css`
      &&&& {
        transition: transform ${token.motionDurationMid}
          cubic-bezier(0.25, 1, 0.5, 1);
        will-change: transform;

        @media (prefers-reduced-motion: reduce) {
          transition: none;
        }
      }
    `,
    draggingColumn: css`
      position: relative;
      z-index: 0;
      opacity: 0.28;
    `,
    shiftingColumn: css`
      position: relative;
      z-index: 1;
    `,
    dropInside: css`
      &&&& {
        background-color: ${token.colorPrimaryBg};
        box-shadow: inset 0 0 0 ${token.lineWidthBold}px ${token.colorPrimary};
      }
    `,
    dropBefore: css`
      &&&& {
        box-shadow: inset 3px 0 0 ${token.colorPrimary};
      }

      .${antdPrefix}-table-rtl &&&& {
        box-shadow: inset -3px 0 0 ${token.colorPrimary};
      }
    `,
    dropAfter: css`
      &&&& {
        box-shadow: inset -3px 0 0 ${token.colorPrimary};
      }

      .${antdPrefix}-table-rtl &&&& {
        box-shadow: inset 3px 0 0 ${token.colorPrimary};
      }
    `,
    dragOverlay: css`
      display: flex;
      align-items: center;
      width: 100%;
      height: 100%;
      padding: 0 ${token.padding}px;
      box-sizing: border-box;
      border: ${token.lineWidth}px solid ${token.colorPrimaryBorder};
      border-radius: ${token.borderRadiusSM}px;
      background-color: ${token.colorBgElevated};
      color: ${token.colorText};
      font-size: ${token.fontSize}px;
      font-weight: 600;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      box-shadow: ${token.boxShadowSecondary};
      cursor: grabbing;
      pointer-events: none;
    `,
    resizableHeader: css`
      &&::before {
        display: none;
      }
    `,
    edge: css`
      position: absolute;
      inset-block: 0;
      inset-inline-end: 0;
      z-index: 10;
      width: ${token.sizeMS - token.sizeXXS}px;
      overflow: hidden;
      cursor: col-resize;
      touch-action: none;

      &::after {
        position: absolute;
        top: calc(50% - 0.8em);
        bottom: calc(50% - 0.8em);
        inset-inline-end: 0;
        width: ${token.lineWidth}px;
        background-color: ${token.colorBorderSecondary};
        transition: top ${token.motionDurationSlow} ${token.motionEaseOut},
          bottom ${token.motionDurationSlow} ${token.motionEaseOut},
          width ${token.motionDurationMid} ${token.motionEaseOut},
          background-color ${token.motionDurationMid} ${token.motionEaseOut};
        content: '';
      }

      .${antdPrefix}-table-bordered &::after {
        background-color: transparent;
      }

      &:hover::after,
      .${antdPrefix}-table-bordered &:hover::after {
        top: 0;
        bottom: 0;
        width: ${token.lineWidthBold}px;
        background-color: ${token.colorPrimary};
      }

      @media (prefers-reduced-motion: reduce) {
        &::after,
        .${antdPrefix}-table-bordered &::after,
        &:hover::after,
        .${antdPrefix}-table-bordered &:hover::after {
          transition: none;
        }
      }
    `,
    activeEdge: css`
      z-index: 11;

      &::after,
      .${antdPrefix}-table-bordered &::after {
        top: 0;
        bottom: 0;
        width: ${token.lineWidthBold}px;
        background-color: ${token.colorPrimary};
      }
    `,
    draggableRow: css`
      cursor: move;
      user-select: none;
    `,
    disabledDragRow: css`
      cursor: not-allowed;
    `,
    flatDraggingRow: css`
      box-shadow: ${token.boxShadowSecondary};

      &&&& > td {
        background-color: ${token.colorBgElevated};
      }
    `,
    treeRowInteractive: css`
      transition: transform 140ms cubic-bezier(0.22, 1, 0.36, 1),
        opacity 160ms ease;

      &&&& > td {
        transition: background-color 140ms ease, box-shadow 140ms ease;
      }

      @media (prefers-reduced-motion: reduce) {
        transition: none;

        &&&& > td {
          transition: none;
        }
      }
    `,
    treeDraggingRow: css`
      opacity: 0.38;

      &&&& > td {
        background-color: ${token.colorFillAlter};
      }
    `,
    rowGapUp: css`
      transform: translate3d(0, -2px, 0);

      @media (prefers-reduced-motion: reduce) {
        transform: none;
      }
    `,
    rowGapDown: css`
      transform: translate3d(0, 2px, 0);

      @media (prefers-reduced-motion: reduce) {
        transform: none;
      }
    `,
    rowDropBefore: css`
      &&&&
        > td:not(.${antdPrefix}-table-cell-fix-left):not(
          .${antdPrefix}-table-cell-fix-right
        ) {
        position: relative;
      }

      &&&& > td:first-child::before {
        position: absolute;
        top: -2px;
        inset-inline-start: var(--htd-row-drop-indent, 12px);
        z-index: 4;
        box-sizing: border-box;
        width: 6px;
        height: 6px;
        border: 2px solid ${token.colorPrimary};
        border-radius: 50%;
        background-color: ${token.colorBgContainer};
        pointer-events: none;
        content: '';
      }

      &&&& > td:first-child::after {
        position: absolute;
        top: 0;
        inset-inline-start: calc(var(--htd-row-drop-indent, 12px) + 5px);
        inset-inline-end: 0;
        z-index: 3;
        height: 2px;
        background-color: ${token.colorPrimary};
        pointer-events: none;
        content: '';
      }

      &&&& > td:not(:first-child)::after {
        position: absolute;
        top: 0;
        inset-inline: 0;
        z-index: 3;
        height: 2px;
        background-color: ${token.colorPrimary};
        pointer-events: none;
        content: '';
      }
    `,
    rowDropAfter: css`
      &&&&
        > td:not(.${antdPrefix}-table-cell-fix-left):not(
          .${antdPrefix}-table-cell-fix-right
        ) {
        position: relative;
      }

      &&&& > td:first-child::before {
        position: absolute;
        bottom: -2px;
        inset-inline-start: var(--htd-row-drop-indent, 12px);
        z-index: 4;
        box-sizing: border-box;
        width: 6px;
        height: 6px;
        border: 2px solid ${token.colorPrimary};
        border-radius: 50%;
        background-color: ${token.colorBgContainer};
        pointer-events: none;
        content: '';
      }

      &&&& > td:first-child::after {
        position: absolute;
        bottom: 0;
        inset-inline-start: calc(var(--htd-row-drop-indent, 12px) + 5px);
        inset-inline-end: 0;
        z-index: 3;
        height: 2px;
        background-color: ${token.colorPrimary};
        pointer-events: none;
        content: '';
      }

      &&&& > td:not(:first-child)::after {
        position: absolute;
        bottom: 0;
        inset-inline: 0;
        z-index: 3;
        height: 2px;
        background-color: ${token.colorPrimary};
        pointer-events: none;
        content: '';
      }
    `,
    rowDropInside: css`
      &&&& > td {
        background-color: ${token.colorPrimaryBg};
        box-shadow: inset 0 1px 0 ${token.colorPrimary},
          inset 0 -1px 0 ${token.colorPrimary};
      }

      &&&& > td:first-child {
        box-shadow: inset 3px 0 0 ${token.colorPrimary},
          inset 0 1px 0 ${token.colorPrimary},
          inset 0 -1px 0 ${token.colorPrimary};
      }

      &&&& > td:last-child {
        box-shadow: inset -2px 1px 0 ${token.colorPrimary},
          inset 0 -1px 0 ${token.colorPrimary};
      }
    `,
    rowDropSettled: css`
      &&&& > td {
        animation: ${rowSettledPulse} 680ms ease-out;
      }

      &&&& > td:first-child {
        animation: ${rowSettledFirstCellPulse} 680ms ease-out;
      }

      @media (prefers-reduced-motion: reduce) {
        &&&& > td,
        &&&& > td:first-child {
          animation: none;
        }
      }
    `,
    rowDragOverlay: css`
      display: inline-flex;
      align-items: center;
      gap: ${token.marginXS}px;
      max-width: 420px;
      padding: ${token.paddingXS}px ${token.paddingSM}px;
      border: ${token.lineWidth}px solid ${token.colorPrimaryBorder};
      border-radius: ${token.borderRadius}px;
      background-color: ${token.colorBgElevated};
      color: ${token.colorText};
      font-size: ${token.fontSize}px;
      box-shadow: ${token.boxShadowSecondary};
      cursor: grabbing;
      pointer-events: none;
      transition: border-color 140ms ease, background-color 140ms ease,
        box-shadow 140ms ease;

      @media (prefers-reduced-motion: reduce) {
        transition: none;
      }
    `,
    rowDragOverlayInside: css`
      border-color: ${token.colorPrimary};
    `,
    rowDragOverlayBlocked: css`
      border-color: ${token.colorErrorBorder};
      background-color: ${token.colorErrorBg};
      color: ${token.colorErrorText};
    `,
    rowDragOverlayBlockedIcon: css`
      flex: none;
      color: ${token.colorError};
      font-weight: 600;
      line-height: 1;
    `,
    rowDragOverlayLabel: css`
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    `,
    rowDragOverlayBadge: css`
      flex: none;
      padding: 0 6px;
      border-radius: ${token.borderRadiusSM}px;
      background-color: ${token.colorPrimaryBg};
      color: ${token.colorPrimary};
      font-size: ${token.fontSizeSM}px;
      font-weight: 600;
    `,
    rowDragOverlayAction: css`
      flex: none;
      max-width: 160px;
      overflow: hidden;
      padding: 1px 6px;
      border-radius: ${token.borderRadiusSM}px;
      background-color: ${token.colorPrimaryBg};
      color: ${token.colorPrimary};
      font-size: ${token.fontSizeSM}px;
      font-weight: 500;
      text-overflow: ellipsis;
      white-space: nowrap;
    `,
    summaryRow: css`
      font-weight: 500;
    `,
    summaryCell: css`
      &&& {
        background-color: ${token.colorFillAlter};
        font-variant-numeric: tabular-nums;
      }
    `,
    summaryCellContent: css`
      min-width: 0;
    `,
  };
});

/** 跟随全局 Antd 类名前缀生成样式。 */
export function useStyles() {
  return useTableStyles(useAntdPrefixCls());
}
