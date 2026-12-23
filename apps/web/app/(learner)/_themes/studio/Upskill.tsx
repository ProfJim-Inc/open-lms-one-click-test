'use client';

import { useState, type JSX } from 'react';
import {
  TOP_LEVEL,
  type Standing,
  type Upskill as UpskillData,
  type UpskillItem,
} from '../../_learning/model';
import { ShellLink } from '../../../admin/_ui/parts';
import ui from './ui.module.css';
import styles from './upskill.module.css';

const TABS = [
  { key: 'courses', label: 'Courses', empty: 'No courses here yet.' },
  { key: 'coaches', label: 'Coaches', empty: 'No coaches here yet.' },
  { key: 'roleplays', label: 'Roleplay', empty: 'No roleplays here yet.' },
  { key: 'assessments', label: 'Assessments', empty: 'No assessments here yet.' },
] as const;

function Item({ item, number }: { item: UpskillItem; number: number }): JSX.Element {
  const { title, text, href, action = 'Start' } = item;
  return (
    <li className={ui.row}>
      <span className={ui.number}>{number}</span>
      <span className={ui.text}>
        <b>{title}</b>
        {text === null ? null : <span>{text}</span>}
      </span>
      <ShellLink
        className={`${ui.button} ${ui.start}`}
        data-solid
        href={href}
        aria-label={`${action} ${title}`}
      >
        {action}
      </ShellLink>
    </li>
  );
}

function standingText({ level, target }: Standing): string {
  const now = level === null ? 'Level not measured yet' : `Level ${level} of ${TOP_LEVEL}`;
  return target === null ? now : `${now} · Target ${target}`;
}

/** Everything that helps with one skill, or is in one course, by kind. It opens on the first with items. */
export function Upskill({ upskill }: { upskill: UpskillData }): JSX.Element {
  const [tab, setTab] = useState<(typeof TABS)[number]>(
    () => TABS.find(({ key }) => upskill[key].length > 0) ?? TABS[0],
  );
  const items = upskill[tab.key];
  return (
    <div className={`${ui.pane} ${styles.upskill}`}>
      <header className={styles.head}>
        <div className={styles.name}>
          <h1>{upskill.title}</h1>
          {upskill.standing ? <p>{standingText(upskill.standing)}</p> : null}
        </div>
        <div className={`${ui.pills} ${styles.tabs}`} role="group" aria-label="Show">
          {TABS.map((each) => (
            <button
              key={each.key}
              type="button"
              className={ui.pill}
              aria-pressed={each === tab}
              onClick={() => setTab(each)}
            >
              {each.label}
            </button>
          ))}
        </div>
      </header>
      {items.length === 0 ? (
        <p className={ui.empty}>{tab.empty}</p>
      ) : (
        <ol className={ui.rows} aria-label={tab.label}>
          {items.map((item, index) => (
            <Item key={item.id} item={item} number={index + 1} />
          ))}
        </ol>
      )}
    </div>
  );
}
