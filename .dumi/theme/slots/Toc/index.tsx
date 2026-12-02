import {
  history,
  Link,
  useLocation,
  useRouteMeta,
  useSiteData,
  useTabMeta,
} from 'dumi';
import type { FC } from 'react';
import React, { useEffect, useMemo, useState } from 'react';
import './index.less';

const Toc: FC = () => {
  const { pathname, search, hash } = useLocation();
  const meta = useRouteMeta();
  const tabMeta = useTabMeta();
  const { loading } = useSiteData();
  const [activeId, setActiveId] = useState<string>('');

  const items = useMemo(() => {
    const toc = tabMeta ? tabMeta.toc : meta.toc;
    return toc.filter(({ depth }) => depth > 1 && depth < 4);
  }, [meta, tabMeta]);

  useEffect(() => {
    if (loading || !items.length) {
      setActiveId('');
      return;
    }

    const updateActive = () => {
      const header = document.querySelector('.dumi-default-header');
      const offset = (header ? header.clientHeight : 64) + 32;
      let current = items[0].id;

      for (const item of items) {
        const el = document.getElementById(item.id);
        if (!el) continue;
        if (el.getBoundingClientRect().top <= offset) {
          current = item.id;
        } else {
          break;
        }
      }

      setActiveId(current);
    };

    const rafId = window.requestAnimationFrame(updateActive);
    window.addEventListener('scroll', updateActive, { passive: true });
    window.addEventListener('resize', updateActive, { passive: true });

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', updateActive);
      window.removeEventListener('resize', updateActive);
    };
  }, [pathname, search, loading, items]);

  if (!items.length) return null;

  return (
    <ul className="dumi-default-toc htd-doc-toc">
      {items.map((item) => {
        const link = `${search}#${encodeURIComponent(item.id)}`;
        const isActive = activeId === item.id;

        return (
          <li key={item.id} data-depth={item.depth}>
            <Link
              to={link}
              title={item.title}
              className={isActive ? 'active' : undefined}
              onClickCapture={() => {
                setActiveId(item.id);
                if (decodeURIComponent(hash).slice(1) === item.id) {
                  history.replace(`${pathname}${search}`);
                }
              }}
            >
              {item.title}
            </Link>
          </li>
        );
      })}
    </ul>
  );
};

export default Toc;
