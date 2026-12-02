import {
  ArrowLeftOutlined,
  ArrowRightOutlined,
  ClockCircleOutlined,
  EditOutlined,
} from '@ant-design/icons';
import {
  Link,
  useIntl,
  useLocation,
  useRouteMeta,
  useSidebarData,
  useSiteData,
} from 'dumi';
import type { FC } from 'react';
import React, { useEffect, useMemo, useState } from 'react';
import './index.less';

interface NavItem {
  title: string;
  link: string;
}

const ContentFooter: FC = () => {
  const { pathname } = useLocation();
  const sidebar = useSidebarData();
  const { themeConfig } = useSiteData();
  const { frontmatter } = useRouteMeta();
  const intl = useIntl();
  const [isoLastUpdated, setIsoLastUpdated] = useState('');
  const [lastUpdated, setLastUpdated] = useState('');

  const showEditLink = Boolean(themeConfig.editLink && frontmatter.filename);
  const showLastUpdated = Boolean(
    themeConfig.lastUpdated && frontmatter.lastUpdated,
  );

  const { prev, next } = useMemo<{ prev?: NavItem; next?: NavItem }>(() => {
    if (!sidebar) return {};
    const items = sidebar.reduce<NavItem[]>(
      (ret, group) => ret.concat(group.children),
      [],
    );
    const current = items.findIndex((item) => item.link === pathname);
    if (current < 0) return {};
    return {
      prev: items[current - 1],
      next: items[current + 1],
    };
  }, [pathname, sidebar]);

  useEffect(() => {
    if (showLastUpdated && frontmatter.lastUpdated) {
      setIsoLastUpdated(new Date(frontmatter.lastUpdated).toISOString());
      setLastUpdated(
        new Intl.DateTimeFormat(undefined, {
          dateStyle: 'short',
          timeStyle: 'short',
        }).format(frontmatter.lastUpdated),
      );
    }
  }, [showLastUpdated, frontmatter.lastUpdated]);

  if (!showLastUpdated && !showEditLink && !prev && !next) {
    return null;
  }

  return (
    <footer className="dumi-default-content-footer htd-doc-content-footer">
      {(showLastUpdated || showEditLink) && (
        <dl className="htd-doc-content-footer-meta">
          {showLastUpdated && (
            <dd>
              <ClockCircleOutlined />
              <span className="htd-doc-mobile-hidden">
                {intl.formatMessage({ id: 'content.footer.last.updated' })}
              </span>
              <time dateTime={isoLastUpdated}>{lastUpdated}</time>
            </dd>
          )}
          {showEditLink && (
            <dd>
              <a
                target="_blank"
                rel="noreferrer"
                href={intl.formatMessage(
                  { id: '$internal.edit.link' },
                  { filename: frontmatter.filename },
                )}
              >
                <EditOutlined />
                {intl.formatMessage({ id: 'content.footer.actions.edit' })}
              </a>
            </dd>
          )}
        </dl>
      )}

      {(prev || next) && (
        <nav className="htd-doc-content-footer-nav">
          {prev ? (
            <Link
              to={prev.link}
              className="htd-doc-pager-card"
              data-prev="true"
            >
              <small>
                <ArrowLeftOutlined />
                {intl.formatMessage({ id: 'content.footer.actions.previous' })}
              </small>
              <span>{prev.title}</span>
            </Link>
          ) : (
            <span />
          )}

          {next ? (
            <Link
              to={next.link}
              className="htd-doc-pager-card"
              data-next="true"
            >
              <small>
                {intl.formatMessage({ id: 'content.footer.actions.next' })}
                <ArrowRightOutlined />
              </small>
              <span>{next.title}</span>
            </Link>
          ) : (
            <span />
          )}
        </nav>
      )}
    </footer>
  );
};

export default ContentFooter;
