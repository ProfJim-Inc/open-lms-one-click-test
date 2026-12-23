import type { JSX } from 'react';
import type { NoticeProps } from '../types';
import { EmptyCard } from './EmptyCard';

export function Notice(props: NoticeProps): JSX.Element {
  return <EmptyCard icon="clock" level={1} {...props} />;
}
