import type { JSX } from 'react';
import styles from '../course.module.css';
import ui from '../ui.module.css';
import { ItemRow, Line, Shape, Times } from './pieces';

/** The items of each module. On a phone only the first one is open, as on a course just begun. */
const MODULES = [3, 2, 1] as const;
const FACTS = 2;

function AboutShape(): JSX.Element {
  return (
    <div className={styles.side}>
      <Shape isCover />
      <div className={styles.summary}>
        <Line width="90%" />
        <Line width="70%" />
      </div>
      <p className={styles.percent}>
        <Line width="90px" />
      </p>
      <Shape className={styles.steps}>
        <i />
      </Shape>
      <p className={styles.ends}>
        <Line width="80px" />
      </p>
      <dl className={styles.facts}>
        <Times count={FACTS}>
          <div>
            <dt>
              <Line width="60px" />
            </dt>
            <dd>
              <Line width="70px" />
            </dd>
          </div>
        </Times>
      </dl>
      <Shape className={`${ui.button} ${styles.go}`}>Continue</Shape>
    </div>
  );
}

function ModuleShape({ items, isOpen }: { items: number; isOpen: boolean }): JSX.Element {
  return (
    <div className={styles.module} data-open={isOpen}>
      <h2>
        <span className={styles.name}>
          <Line width="110px" />
        </span>
        <span className={styles.toggle}>
          <span className={ui.text}>
            <b>
              <Line width="110px" />
            </b>
            <span>
              <Line width="70px" />
            </span>
          </span>
        </span>
      </h2>
      <ul className={ui.rows}>
        <Times count={items}>
          <ItemRow className={styles.item} action={styles.act} />
        </Times>
      </ul>
    </div>
  );
}

/** A course made of modules. One of a single item opens in the player, which is not known yet. */
export function CourseLoading(): JSX.Element {
  return (
    <div className={`${ui.pane} ${styles.course}`}>
      <div className={styles.head}>
        <h1 className={ui.title}>
          <Line width="60%" />
        </h1>
        <div className={`${ui.pills} ${styles.filter}`}>
          <Shape className={ui.pill}>All</Shape>
          <Times count={MODULES.length}>
            <Shape className={ui.pill}>The module</Shape>
          </Times>
        </div>
      </div>
      <AboutShape />
      <div className={styles.modules}>
        {MODULES.map((items, index) => (
          <ModuleShape key={items} items={items} isOpen={index === 0} />
        ))}
      </div>
    </div>
  );
}
