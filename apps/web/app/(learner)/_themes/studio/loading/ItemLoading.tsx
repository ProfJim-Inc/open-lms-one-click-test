import { PageHeader } from '@open-lms/maker-ui';
import type { JSX } from 'react';
import { PageStack } from '../../../../admin/_ui/parts';
import { StepsRow } from '../../../_course/AfterItem.styles';
import { Description, Lines, Panel as Card } from '../../../_course/CourseView.styles';
import { Column, Head, Items, Panel as List, RowBox, Split } from '../../../_course/Outline.styles';
import { CoverBox } from '../../../_course/Video.styles';
import { Panel } from '../Panel';
import ui from '../ui.module.css';
import styles from './loading.module.css';
import { Line, Shape, Times } from './pieces';

const LISTED = 4;
/** What is under a video, unseen: it wraps as it will once it is there. */
const RULES = [
  'It is completed once you have watched all of it.',
  'Only time the video really plays counts. Skipping ahead or playing faster adds none.',
] as const;

/** A video or a package. A page elsewhere has a lower card, but starts at the same place. */
function PlayerShape(): JSX.Element {
  return (
    <Card>
      <CoverBox>
        <Shape className={styles.start} />
      </CoverBox>
      <Lines>
        {RULES.map((rule) => (
          <p key={rule}>
            <Shape isText>{rule}</Shape>
          </p>
        ))}
      </Lines>
    </Card>
  );
}

function ListShape(): JSX.Element {
  return (
    <List>
      <Head>
        <h2>
          <Line width="110px" />
        </h2>
      </Head>
      <Items>
        <Times count={LISTED}>
          <li>
            <RowBox>
              <Shape className={ui.number} />
              <span className={ui.text}>
                <Line width="80%" />
                <Line width="50%" />
              </span>
            </RowBox>
          </li>
        </Times>
      </Items>
    </List>
  );
}

/** The shared player's page: the same parts, with nothing in them. */
export function ItemLoading(): JSX.Element {
  return (
    <Panel>
      <PageStack>
        <PageHeader
          breadcrumbs={
            <span className={styles.back}>
              <Line width="120px" />
            </span>
          }
          title={<Line width="50%" />}
          description={<Line width="180px" />}
        />
        <Split>
          <Column>
            <Description as="div">
              <Line width="60%" />
            </Description>
            <PlayerShape />
            <StepsRow as="div">
              <Shape className={styles.step} />
              <Shape className={styles.step} />
            </StepsRow>
          </Column>
          <ListShape />
        </Split>
      </PageStack>
    </Panel>
  );
}
