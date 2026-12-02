import { useRouteMeta, useSidebarData, useSiteData } from 'dumi';
import type { FC, ReactNode } from 'react';
import React from 'react';

const Content: FC<{ children: ReactNode }> = (props) => {
  const sidebar = useSidebarData();
  const { themeConfig } = useSiteData();
  const { frontmatter } = useRouteMeta();

  return (
    <div
      className="dumi-default-content"
      data-no-sidebar={!sidebar || frontmatter.sidebar === false || undefined}
      data-no-footer={themeConfig.footer === false || undefined}
    >
      {props.children}
    </div>
  );
};

export default Content;
