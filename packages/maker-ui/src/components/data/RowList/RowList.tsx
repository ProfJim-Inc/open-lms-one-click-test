import type { ElementType, JSX } from 'react';
import { ChevronRightIcon } from '../../../icons';
import {
  Chevron,
  IconTile,
  ListItem,
  ListRoot,
  Row,
  RowMain,
  RowMeter,
  Text,
  Value,
} from './RowList.styles';
import type { RowListItem, RowListProps } from './RowList.types';

/** The element a row renders as: a link with `href`, a button with `onClick`, else plain. */
function rowElement(item: RowListItem, linkComponent: ElementType) {
  if (item.href) {
    return { as: linkComponent, href: item.href, onClick: item.onClick };
  }
  return item.onClick
    ? { as: 'button' as const, type: 'button' as const, onClick: item.onClick }
    : {};
}

function RowContent({ item, interactive }: { item: RowListItem; interactive: boolean }) {
  return (
    <>
      {item.icon ? (
        <IconTile aria-hidden="true" data-tone={item.iconTone ?? 'neutral'}>
          {item.icon}
        </IconTile>
      ) : null}
      <RowMain>
        <Text>
          <b>{item.title}</b>
          {item.caption ? <small>{item.caption}</small> : null}
          {item.meter === undefined ? null : <RowMeter value={item.meter} />}
        </Text>
        {item.badge}
        {item.value === undefined ? null : <Value data-row-value="">{item.value}</Value>}
      </RowMain>
      {interactive ? (
        <Chevron aria-hidden="true">
          <ChevronRightIcon size={16} />
        </Chevron>
      ) : null}
    </>
  );
}

/** v14 `.rows`: titled rows with an optional tile, caption, meter, badge and value; links or buttons. */
export function RowList({ items, linkComponent = 'a', ...rest }: RowListProps): JSX.Element {
  return (
    <ListRoot {...rest}>
      {items.map((item) => {
        const interactive = Boolean(item.href || item.onClick);
        return (
          <ListItem key={item.key}>
            <Row {...rowElement(item, linkComponent)} data-interactive={interactive}>
              <RowContent item={item} interactive={interactive} />
            </Row>
          </ListItem>
        );
      })}
    </ListRoot>
  );
}
