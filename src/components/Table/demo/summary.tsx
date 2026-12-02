import { Segmented, Space, Switch, Typography } from 'antd';
import { Table } from 'hi-talent-design';
import React, { useMemo, useState } from 'react';
import { useDemoIntl } from '../../../demoIntl';
import type {
  SummaryTreeScope,
  TableColumn,
  TableColumnState,
  TableSummaryConfig,
} from '../type';

interface MetricRow {
  key: string;
  team: string;
  candidates: number;
  interviews: number;
  offers: number;
  avgCycle: number;
  children?: MetricRow[];
}

const MESSAGES = {
  'zh-CN': {
    'mode.single': '单行快捷（列级）',
    'mode.multi': '双行（小计 + 后端总计）',
    'scope.top': '仅顶层 (top)',
    'scope.leaf': '仅叶子 (leaf)',
    'scope.all': '全部节点 (all)',
    'fixed.bottom': '吸底',
    'fixed.top': '吸顶',
    'toggle.selection': '选择列',
    'toggle.hideInterviews': '隐藏「面试数」',
    hint: '拖动列头、隐藏列或开关复选框列时，汇总行按可见列自动对齐并同步滑动，无需手写 cell index。',
    'col.team': '团队',
    'group.funnel': '招聘漏斗',
    'col.candidates': '候选人',
    'col.interviews': '面试数',
    'col.offers': 'Offer 数',
    'col.passRate': '转化率',
    'col.avgCycle': '平均周期',
    'unit.days': ' 天',
    'summary.total': '合计',
    'summary.page': '本页小计',
    'summary.server': '全部总计（服务端）',
    'summary.items': '项',
    'team.us': '北美研发部',
    'team.usFe': '前端架构组',
    'team.usBe': '基础服务组',
    'team.apac': '亚太增长部',
    'team.apacData': '数据平台组',
    'team.apacDesign': '体验设计组',
    'team.hq': '总部职能团队',
  },
  'en-US': {
    'mode.single': 'Single row (column)',
    'mode.multi': 'Multi-row (page + server)',
    'scope.top': 'Top only',
    'scope.leaf': 'Leaves only',
    'scope.all': 'All nodes',
    'fixed.bottom': 'Fix bottom',
    'fixed.top': 'Fix top',
    'toggle.selection': 'Row selection',
    'toggle.hideInterviews': 'Hide Interviews',
    hint: 'Summary cells stay aligned and glide in sync as you reorder columns, hide columns, or toggle row selection — no manual cell index needed.',
    'col.team': 'Team',
    'group.funnel': 'Hiring Funnel',
    'col.candidates': 'Candidates',
    'col.interviews': 'Interviews',
    'col.offers': 'Offers',
    'col.passRate': 'Offer Rate',
    'col.avgCycle': 'Avg Cycle',
    'unit.days': 'd',
    'summary.total': 'Total',
    'summary.page': 'Page Subtotal',
    'summary.server': 'Grand Total (Server)',
    'summary.items': 'rows',
    'team.us': 'North America R&D',
    'team.usFe': 'Frontend Platform',
    'team.usBe': 'Core Backend',
    'team.apac': 'APAC Growth',
    'team.apacData': 'Data Engineering',
    'team.apacDesign': 'Product Design',
    'team.hq': 'HQ Operations',
  },
} as const;

const INITIAL_COLUMN_STATE: TableColumnState = [
  { key: 'team', visible: true },
  { key: 'candidates', visible: true },
  { key: 'interviews', visible: true },
  { key: 'offers', visible: true },
  { key: 'passRate', visible: true },
  { key: 'avgCycle', visible: true },
];

export default function SummaryTableDemo() {
  const { t } = useDemoIntl(MESSAGES);
  const [summaryMode, setSummaryMode] = useState<'single' | 'multi'>('single');
  const [treeScope, setTreeScope] = useState<SummaryTreeScope>('top');
  const [fixedPos, setFixedPos] = useState<'bottom' | 'top'>('bottom');
  const [showSelection, setShowSelection] = useState(true);
  const [selectedRowKeys, setSelectedRowKeys] = useState<React.Key[]>(['us']);
  const [columnState, setColumnState] =
    useState<TableColumnState>(INITIAL_COLUMN_STATE);

  const [dataSource, setDataSource] = useState<MetricRow[]>(() => [
    {
      key: 'us',
      team: t('team.us'),
      candidates: 120,
      interviews: 48,
      offers: 15,
      avgCycle: 14.5,
      children: [
        {
          key: 'us-fe',
          team: t('team.usFe'),
          candidates: 70,
          interviews: 28,
          offers: 9,
          avgCycle: 13.0,
        },
        {
          key: 'us-be',
          team: t('team.usBe'),
          candidates: 50,
          interviews: 20,
          offers: 6,
          avgCycle: 16.0,
        },
      ],
    },
    {
      key: 'apac',
      team: t('team.apac'),
      candidates: 96,
      interviews: 42,
      offers: 18,
      avgCycle: 11.5,
      children: [
        {
          key: 'apac-data',
          team: t('team.apacData'),
          candidates: 56,
          interviews: 24,
          offers: 10,
          avgCycle: 12.0,
        },
        {
          key: 'apac-design',
          team: t('team.apacDesign'),
          candidates: 40,
          interviews: 18,
          offers: 8,
          avgCycle: 11.0,
        },
      ],
    },
    {
      key: 'hq',
      team: t('team.hq'),
      candidates: 34,
      interviews: 14,
      offers: 7,
      avgCycle: 9.0,
    },
  ]);

  const hideInterviews = useMemo(
    () =>
      columnState.some(
        (item) => item.key === 'interviews' && item.visible === false,
      ),
    [columnState],
  );

  const toggleInterviewsColumn = (hidden: boolean) => {
    setColumnState((prev) =>
      prev.map((item) =>
        item.key === 'interviews' ? { ...item, visible: !hidden } : item,
      ),
    );
  };

  const columns = useMemo<TableColumn<MetricRow>[]>(
    () => [
      {
        key: 'team',
        dataIndex: 'team',
        title: t('col.team'),
        width: 210,
        fixed: 'left',
        hideable: false,
        // 单行模式下动态展示口径内统计条数；双行模式下由行 label 自动展示
        summary: ({ records, rowKey }) =>
          rowKey === 'page'
            ? `${t('summary.page')} (${records.length} ${t('summary.items')})`
            : `${t('summary.total')} (${records.length} ${t('summary.items')})`,
      },
      {
        key: 'funnel',
        title: t('group.funnel'),
        children: [
          {
            key: 'candidates',
            dataIndex: 'candidates',
            title: t('col.candidates'),
            width: 120,
            align: 'right',
            summary: 'sum',
          },
          {
            key: 'interviews',
            dataIndex: 'interviews',
            title: t('col.interviews'),
            width: 120,
            align: 'right',
            summary: 'sum',
          },
          {
            key: 'offers',
            dataIndex: 'offers',
            title: t('col.offers'),
            width: 120,
            align: 'right',
            summary: 'sum',
          },
        ],
      },
      {
        key: 'passRate',
        title: t('col.passRate'),
        width: 120,
        align: 'right',
        render: (_, record) =>
          record.candidates
            ? `${((record.offers / record.candidates) * 100).toFixed(1)}%`
            : '-',
        // 加权转化率 = 总 Offer / 总候选人，避免简单平均失真
        summary: ({ records }) => {
          const totalCandidates = records.reduce(
            (acc, item) => acc + item.candidates,
            0,
          );
          const totalOffers = records.reduce(
            (acc, item) => acc + item.offers,
            0,
          );
          return totalCandidates
            ? `${((totalOffers / totalCandidates) * 100).toFixed(1)}%`
            : '-';
        },
      },
      {
        key: 'avgCycle',
        dataIndex: 'avgCycle',
        title: t('col.avgCycle'),
        width: 130,
        align: 'right',
        render: (value: number) => `${value.toFixed(1)}${t('unit.days')}`,
        summary: {
          type: 'avg',
          format: (value) => `${value.toFixed(1)}${t('unit.days')}`,
        },
      },
    ],
    [t],
  );

  const summaryConfig = useMemo<TableSummaryConfig<MetricRow>>(
    () => ({
      fixed: fixedPos,
      treeScope,
      ...(summaryMode === 'multi'
        ? {
            rows: [
              { key: 'page', label: t('summary.page'), mode: 'auto' },
              {
                key: 'server',
                label: t('summary.server'),
                values: {
                  candidates: 1280,
                  interviews: 512,
                  offers: 192,
                  passRate: '15.0%',
                  avgCycle: `12.4${t('unit.days')}`,
                },
              },
            ],
          }
        : {}),
    }),
    [fixedPos, summaryMode, t, treeScope],
  );

  return (
    <Space direction="vertical" size={12} style={{ width: '100%' }}>
      <Space wrap align="center" size={[12, 8]}>
        <Segmented
          size="small"
          value={summaryMode}
          onChange={(val) => setSummaryMode(val as 'single' | 'multi')}
          options={[
            { label: t('mode.single'), value: 'single' },
            { label: t('mode.multi'), value: 'multi' },
          ]}
        />
        <Segmented
          size="small"
          value={treeScope}
          onChange={(val) => setTreeScope(val as SummaryTreeScope)}
          options={[
            { label: t('scope.top'), value: 'top' },
            { label: t('scope.leaf'), value: 'leaf' },
            { label: t('scope.all'), value: 'all' },
          ]}
        />
        <Segmented
          size="small"
          value={fixedPos}
          onChange={(val) => setFixedPos(val as 'bottom' | 'top')}
          options={[
            { label: t('fixed.bottom'), value: 'bottom' },
            { label: t('fixed.top'), value: 'top' },
          ]}
        />
        <Space size={6}>
          <Typography.Text>{t('toggle.selection')}</Typography.Text>
          <Switch
            size="small"
            checked={showSelection}
            onChange={setShowSelection}
          />
        </Space>
        <Space size={6}>
          <Typography.Text>{t('toggle.hideInterviews')}</Typography.Text>
          <Switch
            size="small"
            checked={hideInterviews}
            onChange={toggleInterviewsColumn}
          />
        </Space>
      </Space>
      <Typography.Text type="secondary">{t('hint')}</Typography.Text>
      <Table<MetricRow>
        bordered
        rowKey="key"
        columns={columns}
        dataSource={dataSource}
        columnState={columnState}
        onColumnStateChange={setColumnState}
        columnResize
        columnDrag={{ mode: 'sibling' }}
        rowDrag={{ mode: 'tree' }}
        onRowDragEnd={({ nextDataSource }) => setDataSource(nextDataSource)}
        rowSelection={
          showSelection
            ? {
                selectedRowKeys,
                onChange: setSelectedRowKeys,
                fixed: true,
              }
            : undefined
        }
        expandable={{ defaultExpandedRowKeys: ['us', 'apac'] }}
        summaryConfig={summaryConfig}
        scroll={{ x: 900, y: 260 }}
        pagination={false}
      />
    </Space>
  );
}
