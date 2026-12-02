import { AlignLeftOutlined } from '@ant-design/icons';
import { ConfigProvider, theme as antdTheme } from 'antd';
import {
  Helmet,
  useIntl,
  useLocale,
  useLocation,
  useOutlet,
  usePrefersColor,
  useRouteMeta,
  useSidebarData,
  useSiteData,
} from 'dumi';
import Content from 'dumi/theme/slots/Content';
import ContentFooter from 'dumi/theme/slots/ContentFooter';
import Features from 'dumi/theme/slots/Features';
import Footer from 'dumi/theme/slots/Footer';
import Header from 'dumi/theme/slots/Header';
import Hero from 'dumi/theme/slots/Hero';
import Sidebar from 'dumi/theme/slots/Sidebar';
import Toc from 'dumi/theme/slots/Toc';
import type { FC } from 'react';
import React, { useEffect, useMemo, useState } from 'react';
import './index.less';

const DocLayout: FC = () => {
  const intl = useIntl();
  const locale = useLocale();
  const outlet = useOutlet();
  const sidebar = useSidebarData();
  const { hash, pathname } = useLocation();
  const { loading, hostname } = useSiteData();
  const [color] = usePrefersColor();
  const [activateSidebar, setActivateSidebar] = useState(false);
  const { frontmatter: fm } = useRouteMeta();

  const showSidebar = fm.sidebar !== false && Boolean(sidebar?.length);
  const isDark = color === 'dark';

  const antdThemeConfig = useMemo(
    () => ({
      algorithm: isDark ? antdTheme.darkAlgorithm : antdTheme.defaultAlgorithm,
      token: {
        colorPrimary: isDark ? '#1668dc' : '#1677ff',
      },
    }),
    [isDark],
  );

  // 路由切换时收起移动端侧栏抽屉
  useEffect(() => {
    setActivateSidebar(false);
  }, [pathname]);

  // 异步 chunk 就绪后平滑定位锚点，避开吸顶顶栏
  useEffect(() => {
    const id = hash.replace('#', '');
    if (!id || loading) return;

    const timer = window.setTimeout(() => {
      const elm = document.getElementById(decodeURIComponent(id));
      if (elm) {
        const top = elm.getBoundingClientRect().top + window.pageYOffset - 84;
        window.scrollTo({
          top: Math.max(0, top),
          behavior: 'smooth',
        });
      }
    }, 16);

    return () => window.clearTimeout(timer);
  }, [loading, hash]);

  const tocLabel = locale.id === 'en-US' ? 'On this page' : '本页目录';

  return (
    <ConfigProvider theme={antdThemeConfig}>
      <div
        className="dumi-default-doc-layout htd-doc-layout"
        data-mobile-sidebar-active={activateSidebar || undefined}
        onClick={() => setActivateSidebar(false)}
      >
        <Helmet>
          <html lang={intl.locale.replace(/-.+$/, '')} />
          {fm.title && <title>{fm.title}</title>}
          {fm.title && <meta property="og:title" content={fm.title} />}
          {fm.description && (
            <meta name="description" content={fm.description} />
          )}
          {fm.description && (
            <meta property="og:description" content={fm.description} />
          )}
          {fm.keywords && (
            <meta name="keywords" content={fm.keywords.join(',')} />
          )}
          {fm.keywords &&
            fm.keywords.map((keyword) => (
              <meta key={keyword} property="article:tag" content={keyword} />
            ))}
          {hostname && <link rel="canonical" href={hostname + pathname} />}
        </Helmet>

        <Header />
        <Hero />
        <Features />

        {showSidebar && (
          <div className="dumi-default-doc-layout-mobile-bar htd-doc-mobile-bar">
            <button
              type="button"
              className="dumi-default-sidebar-btn htd-doc-sidebar-btn"
              onClick={(ev) => {
                ev.stopPropagation();
                setActivateSidebar((v) => !v);
              }}
            >
              <AlignLeftOutlined />
              <span>{intl.formatMessage({ id: 'layout.sidebar.btn' })}</span>
            </button>
          </div>
        )}

        <main className={showSidebar ? 'htd-doc-main-with-sidebar' : undefined}>
          {showSidebar && <Sidebar />}
          <Content>
            <article className="htd-doc-article">{outlet}</article>
            <ContentFooter />
            <Footer />
          </Content>
          {fm.toc === 'content' && (
            <aside
              className="dumi-default-doc-layout-toc-wrapper htd-doc-toc-wrapper"
              aria-label={tocLabel}
            >
              <h4>{tocLabel}</h4>
              <Toc />
            </aside>
          )}
        </main>
      </div>
    </ConfigProvider>
  );
};

export default DocLayout;
