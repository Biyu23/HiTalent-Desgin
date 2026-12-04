import { Tag } from 'antd';
import { Table } from 'hi-talent-design';
import React from 'react';
import { useDemoIntl } from '../../../demoIntl';
import type { TableColumn } from '../type';

interface MemberRecord {
  key: string;
  name: string;
  role: string;
  department: string;
  status: 'active' | 'pending';
}

const MESSAGES = {
  'zh-CN': {
    'col.name': '姓名',
    'col.role': '岗位',
    'col.department': '部门',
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
  },
  'en-US': {
    'col.name': 'Name',
    'col.role': 'Role',
    'col.department': 'Department',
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
  },
} as const;

export default function BasicTableDemo() {
  const { t, locale } = useDemoIntl(MESSAGES);
  const columns: TableColumn<MemberRecord>[] = [
    {
      key: 'name',
      dataIndex: 'name',
      title: t('col.name'),
      width: 180,
      sorter: (left, right) => left.name.localeCompare(right.name, locale),
    },
    { key: 'role', dataIndex: 'role', title: t('col.role'), width: 220 },
    {
      key: 'department',
      dataIndex: 'department',
      title: t('col.department'),
      width: 200,
    },
    {
      key: 'status',
      dataIndex: 'status',
      title: t('col.status'),
      width: 140,
      lockPosition: true,
      render: (status: MemberRecord['status']) => (
        <Tag color={status === 'active' ? 'success' : 'processing'}>
          {status === 'active' ? t('status.active') : t('status.pending')}
        </Tag>
      ),
    },
  ];

  const dataSource: MemberRecord[] = [
    {
      key: '1',
      name: t('data.name1'),
      role: t('data.role1'),
      department: t('data.dept1'),
      status: 'active',
    },
    {
      key: '2',
      name: t('data.name2'),
      role: t('data.role2'),
      department: t('data.dept2'),
      status: 'active',
    },
    {
      key: '3',
      name: t('data.name3'),
      role: t('data.role3'),
      department: t('data.dept3'),
      status: 'pending',
    },
  ];

  return (
    <Table<MemberRecord>
      rowKey="key"
      columns={columns}
      columnDrag
      columnResize
      scroll={{ x: 'max-content' }}
      style={{ maxWidth: 740 }}
      dataSource={dataSource}
      pagination={false}
    />
  );
}
