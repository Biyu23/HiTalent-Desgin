import { NavLink, useLocation, useRouteMeta, useSidebarData } from 'dumi';
import Toc from 'dumi/theme/slots/Toc';
import type { FC } from 'react';
import React from 'react';
import './index.less';

const splitSidebarTitle = (
  title: string,
): { primary: string; secondary?: string } => {
  const match = title.match(
    /^([A-Za-z][A-Za-z0-9._-]*)\s+([\u4e00-\u9fff].*)$/,
  );
  if (!match) {
    return { primary: title };
  }
  return { primary: match[1], secondary: match[2] };
};

const Sidebar: FC = () => {
  const { pathname } = useLocation();
  const meta = useRouteMeta();
  const sidebar = useSidebarData();

  if (!sidebar) return null;

  const visibleGroups = sidebar.filter((group) => group.children.length > 0);
  if (!visibleGroups.length) return null;

  return (
    <nav
      className="dumi-default-sidebar htd-doc-sidebar"
      onClick={(event) => event.stopPropagation()}
    >
      {visibleGroups.map((group, index) => (
        <dl
          className="dumi-default-sidebar-group"
          key={group.title || String(index)}
        >
          {group.title && <dt>{group.title}</dt>}
          {group.children.map((child) => {
            const { primary, secondary } = splitSidebarTitle(child.title);
            return (
              <dd key={child.link}>
                <NavLink to={child.link} title={child.title} end>
                  <span className="htd-doc-sidebar-label">
                    <span className="htd-doc-sidebar-primary">{primary}</span>
                    {secondary && (
                      <span className="htd-doc-sidebar-secondary">
                        {secondary}
                      </span>
                    )}
                  </span>
                </NavLink>
                {child.link === pathname && meta.frontmatter.toc === 'menu' && (
                  <Toc />
                )}
              </dd>
            );
          })}
        </dl>
      ))}
    </nav>
  );
};

export default Sidebar;
