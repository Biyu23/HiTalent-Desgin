import { CloseCircleFilled } from '@ant-design/icons';
import clsx from 'clsx';
import type { IPreviewerProps } from 'dumi';
import { useLiveDemo, useLocation } from 'dumi';
import PreviewerActions from 'dumi/theme/slots/PreviewerActions';
import type { FC } from 'react';
import React, { useRef } from 'react';
import './index.less';

const Previewer: FC<IPreviewerProps> = (props) => {
  const demoContainer = useRef<HTMLDivElement>(null);
  const { hash } = useLocation();
  const link = `#${props.asset.id}`;

  const {
    node: liveDemoNode,
    error: liveDemoError,
    loading: liveDemoLoading,
    setSource: setLiveDemoSource,
  } = useLiveDemo(props.asset.id, {
    iframe: Boolean(props.iframe || props._live_in_iframe),
    containerRef: demoContainer,
  });

  const iframeHeight =
    typeof props.iframe === 'number' || typeof props.iframe === 'string'
      ? Number(props.iframe)
      : undefined;

  return (
    <div
      id={props.asset.id}
      className={clsx(
        'dumi-default-previewer',
        'htd-doc-previewer',
        props.className,
      )}
      style={props.style}
      data-debug={props.debug || undefined}
      data-active={hash === link || undefined}
    >
      <div
        className="dumi-default-previewer-demo htd-doc-previewer-demo"
        style={{ background: props.background }}
        data-compact={props.compact || undefined}
        data-transform={props.transform || undefined}
        data-iframe={props.iframe || undefined}
        data-error={Boolean(liveDemoError) || undefined}
        data-loading={liveDemoLoading || undefined}
        ref={demoContainer}
      >
        {props.iframe ? (
          <iframe
            title={props.title || props.asset.id}
            style={iframeHeight ? { height: iframeHeight } : undefined}
            src={props.demoUrl}
          />
        ) : (
          liveDemoNode || props.children
        )}
      </div>

      {liveDemoError && (
        <div className="dumi-default-previewer-demo-error htd-doc-previewer-error">
          <CloseCircleFilled />
          <span>{liveDemoError.toString()}</span>
        </div>
      )}

      <div className="dumi-default-previewer-meta htd-doc-previewer-meta">
        {(props.title || props.description || props.debug) && (
          <div className="dumi-default-previewer-desc htd-doc-previewer-desc">
            {(props.title || props.debug) && (
              <h5>
                <a href={link}>
                  {props.debug && (
                    <strong className="htd-doc-previewer-debug-tag">
                      DEV ONLY
                    </strong>
                  )}
                  {props.title}
                </a>
              </h5>
            )}
            {props.description && (
              <div
                className="markdown htd-doc-previewer-desc-text"
                dangerouslySetInnerHTML={{ __html: props.description }}
              />
            )}
          </div>
        )}

        <PreviewerActions
          {...props}
          onSourceChange={setLiveDemoSource}
          demoContainer={
            props.iframe
              ? (demoContainer.current?.firstElementChild as HTMLIFrameElement)
              : demoContainer.current!
          }
        />
      </div>
    </div>
  );
};

export default Previewer;
