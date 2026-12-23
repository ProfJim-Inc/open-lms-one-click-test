'use client';

import { Skeleton, SkeletonGroup } from '@open-lms/maker-ui';
import { Fragment, type CSSProperties, type JSX, type ReactNode } from 'react';
import ui from '../ui.module.css';
import styles from './loading.module.css';

/** The only thing a screen reader hears. Its boxes take no part in the layout, so the page's own do. */
export function LoadingPage({ children }: { children: ReactNode }): JSX.Element {
  return (
    <SkeletonGroup loading label="page" className={styles.page} fallback={children}>
      {null}
    </SkeletonGroup>
  );
}

/** A line of text, as tall as the text around it makes it. */
export function Line({ width }: { width: CSSProperties['width'] }): JSX.Element {
  return (
    <span className={styles.line}>
      <Skeleton variant="text" width={width} height="0.7em" />
    </span>
  );
}

interface ShapeProps {
  /** The page's own class, which gives the size. */
  className?: string;
  /** The words the real one holds, unseen, where they decide how wide it is. */
  children?: ReactNode;
  isCover?: boolean;
  /** Around a sentence, which may take more than one line. */
  isText?: boolean;
}

/** A button, a picture or anything else the page gives a size of its own. */
export function Shape(props: ShapeProps): JSX.Element {
  const { className = '', children, isCover, isText } = props;
  return (
    <span className={`${className} ${styles.shape}`} data-cover={isCover} data-text={isText}>
      <Skeleton height="100%" radius={0} />
      {children}
    </span>
  );
}

/** The same thing a number of times. */
export function Times({ count, children }: { count: number; children: ReactNode }): JSX.Element {
  return (
    <>
      {Array.from({ length: count }, (_, index) => (
        <Fragment key={index}>{children}</Fragment>
      ))}
    </>
  );
}

interface ItemRowProps {
  className?: string;
  /** The page's own class for the button. */
  action?: string;
}

/** An item of a list: its number, two lines of text and a button. */
export function ItemRow({ className = '', action = '' }: ItemRowProps): JSX.Element {
  return (
    <li className={`${ui.row} ${className}`}>
      <Shape className={ui.number} />
      <span className={ui.text}>
        <b>
          <Line width="60%" />
        </b>
        <span>
          <Line width="35%" />
        </span>
      </span>
      <Shape className={`${ui.button} ${ui.start} ${action}`}>Start</Shape>
    </li>
  );
}
