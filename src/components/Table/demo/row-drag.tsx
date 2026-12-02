import { Button, Segmented, Space, Tag, Typography } from 'antd';
import { Table } from 'hi-talent-design';
import React, { useMemo, useState } from 'react';
import { useDemoIntl } from '../../../demoIntl';
import type { RowDragMode, RowDragOptions, TableColumn } from '../type';

interface OrgNode {
  key: string;
  name: string;
  owner: string;
  locked?: boolean;
  children?: OrgNode[];
}

const MESSAGES = {
  'zh-CN': {
    'mode.flat': '平铺行排序 (flat)',
    'mode.tree': '树形整子树拖拽 (tree)',
    'col.name': '模块 / 团队',
    'col.owner': '负责人',
    'col.tag': '拖拽状态',
    'tag.draggable': '可拖拽',
    'tag.locked': '已锁定',
    'action.reset': '重置数据',
    'hint.flat':
      '移入行显示移动光标（锁定行显示禁止光标），直接上下拖动实时换位。',
    'hint.tree':
      '拖动整行可跨级移动子树；悬停目标行上/下边缘插入同级，悬停中间成为子项，悬停折叠行 500ms 自动展开。',
    'last.move': '最近一次移动：',
    'node.platform': '基础平台部',
    'node.fe': '前端架构组',
    'node.design': '组件体验组',
    'node.infra': '工程效能组',
    'node.growth': '人才增长部',
    'node.recruit': '招聘中台组',
    'node.archive': '历史归档（锁定）',
  },
  'en-US': {
    'mode.flat': 'Flat row sort',
    'mode.tree': 'Tree subtree drag',
    'col.name': 'Team / Module',
    'col.owner': 'Owner',
    'col.tag': 'Draggable',
    'tag.draggable': 'Draggable',
    'tag.locked': 'Locked',
    'action.reset': 'Reset data',
    'hint.flat':
      'Hover any row to see its drag cursor (locked rows show not-allowed); drag vertically to reorder.',
    'hint.tree':
      'Drag rows across levels; hover top/bottom edges to insert before/after, center to nest inside, or hold over collapsed rows to auto-expand.',
    'last.move': 'Last move: ',
    'node.platform': 'Platform Engineering',
    'node.fe': 'Frontend Architecture',
    'node.design': 'Design Systems',
    'node.infra': 'Developer Productivity',
    'node.growth': 'Talent Growth',
    'node.recruit': 'Recruiting Core',
    'node.archive': 'Archive (Locked)',
  },
} as const;

function createFlatData(
  t: (key: keyof (typeof MESSAGES)['zh-CN']) => string,
): OrgNode[] {
  return [
    { key: 'fe', name: t('node.fe'), owner: 'Lin Zhixing' },
    { key: 'design', name: t('node.design'), owner: 'Chen Siyuan' },
    { key: 'infra', name: t('node.infra'), owner: 'Zhou Minglang' },
    { key: 'recruit', name: t('node.recruit'), owner: 'Wang Qiao' },
    { key: 'archive', name: t('node.archive'), owner: 'System', locked: true },
  ];
}

function createTreeData(
  t: (key: keyof (typeof MESSAGES)['zh-CN']) => string,
): OrgNode[] {
  return [
    {
      key: 'platform',
      name: t('node.platform'),
      owner: 'Lin Zhixing',
      children: [
        { key: 'fe', name: t('node.fe'), owner: 'Lin Zhixing' },
        { key: 'design', name: t('node.design'), owner: 'Chen Siyuan' },
      ],
    },
    {
      key: 'growth',
      name: t('node.growth'),
      owner: 'Zhou Minglang',
      children: [
        { key: 'recruit', name: t('node.recruit'), owner: 'Wang Qiao' },
        { key: 'infra', name: t('node.infra'), owner: 'Li Hang' },
      ],
    },
    {
      key: 'archive',
      name: t('node.archive'),
      owner: 'System',
      locked: true,
    },
  ];
}

export default function RowDragTableDemo() {
  const { t } = useDemoIntl(MESSAGES);
  const [mode, setMode] = useState<RowDragMode>('tree');
  const [flatData, setFlatData] = useState<OrgNode[]>(() => createFlatData(t));
  const [treeData, setTreeData] = useState<OrgNode[]>(() => createTreeData(t));
  const [lastMove, setLastMove] = useState<string>('');

  const columns = useMemo<TableColumn<OrgNode>[]>(
    () => [
      { key: 'name', dataIndex: 'name', title: t('col.name'), width: 260 },
      { key: 'owner', dataIndex: 'owner', title: t('col.owner'), width: 180 },
      {
        key: 'tag',
        dataIndex: 'locked',
        title: t('col.tag'),
        width: 140,
        render: (locked?: boolean) => (
          <Tag color={locked ? 'default' : 'processing'}>
            {locked ? t('tag.locked') : t('tag.draggable')}
          </Tag>
        ),
      },
    ],
    [t],
  );

  const rowDragOptions = useMemo<RowDragOptions<OrgNode>>(
    () => ({
      mode,
      maxDepth: 3,
      canDrag: ({ record }) => !record.locked,
      canDrop: ({ target, placement }) => {
        // 锁定节点既不能拖起，也不允许被移入成为父节点。
        if (target.record.locked && placement === 'inside') return false;
        return true;
      },
      onDragEnd: ({ source, target, placement, nextDataSource }) => {
        if (mode === 'flat') setFlatData(nextDataSource);
        else setTreeData(nextDataSource);
        setLastMove(
          `${source.record.name} -> ${placement} ${target.record.name}`,
        );
      },
    }),
    [mode],
  );

  const handleReset = () => {
    setFlatData(createFlatData(t));
    setTreeData(createTreeData(t));
    setLastMove('');
  };

  return (
    <Space direction="vertical" size={12} style={{ width: '100%' }}>
      <Space align="center" wrap>
        <Segmented
          size="small"
          value={mode}
          onChange={(next) => {
            setMode(next as RowDragMode);
            setLastMove('');
          }}
          options={[
            { label: t('mode.flat'), value: 'flat' },
            { label: t('mode.tree'), value: 'tree' },
          ]}
        />
        <Button size="small" onClick={handleReset}>
          {t('action.reset')}
        </Button>
      </Space>
      <Typography.Text type="secondary">
        {mode === 'flat' ? t('hint.flat') : t('hint.tree')}
        {lastMove ? `（${t('last.move')}${lastMove}）` : ''}
      </Typography.Text>
      <Table<OrgNode>
        key={mode}
        rowKey="key"
        columns={columns}
        dataSource={mode === 'flat' ? flatData : treeData}
        columnResize
        columnDrag
        rowDrag={rowDragOptions}
        expandable={{ defaultExpandedRowKeys: ['platform'] }}
        pagination={false}
      />
    </Space>
  );
}
