import { Button, Checkbox, Segmented, Space, Tag, Typography } from 'antd';
import { Table } from 'hi-talent-design';
import React, { useMemo, useState } from 'react';
import { useDemoIntl } from '../../../demoIntl';
import type {
  ColumnDragMode,
  ColumnDragOptions,
  TableColumn,
  TableColumnState,
} from '../type';

interface EmployeeRecord {
  key: string;
  name: string;
  role: string;
  department: string;
  phone: string;
  email: string;
  status: 'active' | 'pending';
}

const MESSAGES = {
  'zh-CN': {
    'group.work': '工作信息',
    'group.contact': '联系方式',
    'col.name': '姓名',
    'col.role': '岗位',
    'col.department': '部门',
    'col.phone': '手机号',
    'col.email': '邮箱',
    'col.status': '状态',
    'status.active': '在职',
    'status.pending': '待入职',
    'data.name1': '林知行',
    'data.role1': '前端架构师',
    'data.dept1': '基础平台部',
    'data.name2': '陈思源',
    'data.role2': '交互设计师',
    'data.dept2': '体验设计部',
    'data.name3': '周明朗',
    'data.role3': '产品经理',
    'data.dept3': '人才增长部',
    'mode.sameGroup': '同组换位',
    'mode.sibling': '含父分组互换',
    'mode.tree': '自由拖入分组 (tree)',
    'rule.lockWork': '锁定「工作信息」分组 (lockPosition)',
    'rule.lockContact': '自定义规则：锁定「联系方式」不可移入',
    'action.reset': '重置列宽与结构',
    'label.state': '当前状态：',
  },
  'en-US': {
    'group.work': 'Work Info',
    'group.contact': 'Contact',
    'col.name': 'Name',
    'col.role': 'Role',
    'col.department': 'Department',
    'col.phone': 'Phone',
    'col.email': 'Email',
    'col.status': 'Status',
    'status.active': 'Active',
    'status.pending': 'Onboarding',
    'data.name1': 'Lin Zhixing',
    'data.role1': 'Frontend Architect',
    'data.dept1': 'Platform Engineering',
    'data.name2': 'Chen Siyuan',
    'data.role2': 'Interaction Designer',
    'data.dept2': 'Experience Design',
    'data.name3': 'Zhou Minglang',
    'data.role3': 'Product Manager',
    'data.dept3': 'Talent Growth',
    'mode.sameGroup': 'Same group',
    'mode.sibling': 'Parent group swap',
    'mode.tree': 'Tree (nest into group)',
    'rule.lockWork': 'Lock the Work Info group (lockPosition)',
    'rule.lockContact': 'Custom canDrop: block dropping into Contact',
    'action.reset': 'Reset widths & layout',
    'label.state': 'State: ',
  },
} as const;

const DEFAULT_WIDTHS: Record<string, number> = {
  name: 140,
  role: 180,
  department: 180,
  phone: 160,
  email: 220,
  status: 110,
};

export default function ColumnGroupTableDemo() {
  const { t } = useDemoIntl(MESSAGES);
  const [columnState, setColumnState] = useState<TableColumnState>([]);
  const [mode, setMode] = useState<ColumnDragMode>('tree');
  const [lockWork, setLockWork] = useState(false);
  const [lockContact, setLockContact] = useState(false);

  const columns = useMemo<TableColumn<EmployeeRecord>[]>(
    () => [
      {
        key: 'name',
        dataIndex: 'name',
        title: t('col.name'),
        width: DEFAULT_WIDTHS.name,
        fixed: 'left',
      },
      {
        key: 'work',
        title: t('group.work'),
        lockPosition: lockWork,
        children: [
          {
            key: 'role',
            dataIndex: 'role',
            title: t('col.role'),
            width: DEFAULT_WIDTHS.role,
            minWidth: 100,
          },
          {
            key: 'department',
            dataIndex: 'department',
            title: t('col.department'),
            width: DEFAULT_WIDTHS.department,
            minWidth: 100,
          },
        ],
      },
      {
        key: 'contact',
        title: t('group.contact'),
        children: [
          {
            key: 'phone',
            dataIndex: 'phone',
            title: t('col.phone'),
            width: DEFAULT_WIDTHS.phone,
            minWidth: 120,
          },
          {
            key: 'email',
            dataIndex: 'email',
            title: t('col.email'),
            width: DEFAULT_WIDTHS.email,
            minWidth: 140,
          },
        ],
      },
      {
        key: 'status',
        dataIndex: 'status',
        title: t('col.status'),
        width: DEFAULT_WIDTHS.status,
        fixed: 'right',
        resizable: false,
        render: (status: EmployeeRecord['status']) => (
          <Tag color={status === 'active' ? 'success' : 'processing'}>
            {status === 'active' ? t('status.active') : t('status.pending')}
          </Tag>
        ),
      },
    ],
    [lockWork, t],
  );

  const columnDragOptions = useMemo<ColumnDragOptions<EmployeeRecord>>(
    () => ({
      mode,
      maxDepth: 2,
      canDrop: lockContact
        ? ({ source, target, placement }) => {
            const targetGroup =
              placement === 'inside' ? target.key : target.parentKey;
            if (source.parentKey !== 'contact' && targetGroup === 'contact') {
              return false;
            }
            return true;
          }
        : undefined,
    }),
    [lockContact, mode],
  );

  const dataSource = useMemo<EmployeeRecord[]>(
    () => [
      {
        key: '1',
        name: t('data.name1'),
        role: t('data.role1'),
        department: t('data.dept1'),
        phone: '138-0000-1001',
        email: 'lin.zhixing@hitalent.cn',
        status: 'active',
      },
      {
        key: '2',
        name: t('data.name2'),
        role: t('data.role2'),
        department: t('data.dept2'),
        phone: '138-0000-1002',
        email: 'chen.siyuan@hitalent.cn',
        status: 'active',
      },
      {
        key: '3',
        name: t('data.name3'),
        role: t('data.role3'),
        department: t('data.dept3'),
        phone: '138-0000-1003',
        email: 'zhou.minglang@hitalent.cn',
        status: 'pending',
      },
    ],
    [t],
  );

  const labelMap: Record<string, string> = {
    name: t('col.name'),
    role: t('col.role'),
    department: t('col.department'),
    phone: t('col.phone'),
    email: t('col.email'),
    status: t('col.status'),
  };

  const displayState: TableColumnState = columnState.length
    ? columnState
    : Object.keys(DEFAULT_WIDTHS).map((key) => ({
        key,
        width: DEFAULT_WIDTHS[key],
      }));

  const summary = displayState
    .map((item) => {
      const groupSuffix =
        item.parentKey !== undefined ? `[→${item.parentKey ?? 'top'}]` : '';
      return `${labelMap[item.key] ?? item.key}${groupSuffix}: ${
        item.width ?? DEFAULT_WIDTHS[item.key]
      }px`;
    })
    .join(' / ');

  return (
    <Space direction="vertical" size={12} style={{ width: '100%' }}>
      <Space align="center" wrap>
        <Segmented
          size="small"
          value={mode}
          onChange={(next) => setMode(next as ColumnDragMode)}
          options={[
            { label: t('mode.sameGroup'), value: 'same-group' },
            { label: t('mode.sibling'), value: 'sibling' },
            { label: t('mode.tree'), value: 'tree' },
          ]}
        />
        <Checkbox
          checked={lockWork}
          onChange={(event) => setLockWork(event.target.checked)}
        >
          {t('rule.lockWork')}
        </Checkbox>
        <Checkbox
          checked={lockContact}
          onChange={(event) => setLockContact(event.target.checked)}
        >
          {t('rule.lockContact')}
        </Checkbox>
        <Button size="small" onClick={() => setColumnState([])}>
          {t('action.reset')}
        </Button>
      </Space>
      <Typography.Text type="secondary">
        {t('label.state')}
        {summary}
      </Typography.Text>
      <Table<EmployeeRecord>
        bordered
        rowKey="key"
        columns={columns}
        columnState={columnState}
        onColumnStateChange={setColumnState}
        columnResize
        columnDrag={columnDragOptions}
        scroll={{ x: 'max-content' }}
        style={{ maxWidth: 820 }}
        dataSource={dataSource}
        pagination={false}
      />
    </Space>
  );
}
