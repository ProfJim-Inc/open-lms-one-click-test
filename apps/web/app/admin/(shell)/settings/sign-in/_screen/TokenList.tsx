'use client';

import { Button, Lozenge } from '@open-lms/maker-ui';
import type { JSX } from 'react';
import type { ScimToken } from '@open-lms/contracts';
import { When } from '../../audit-log/_screen/When';
import * as C from '../_copy/sync';
import * as S from './styles';

export interface TokenListProps {
  tokens: readonly ScimToken[];
  /** A change is on its way: the rows stay, dimmed. */
  busy: boolean;
  onRevoke: (token: ScimToken) => void;
}

function Fact({ term, at }: { term: string; at: string }): JSX.Element {
  return (
    <span>
      {term} <When at={at} />
    </span>
  );
}

/** When a token was made, when a directory last used it, and when it was revoked. */
function TokenFacts({ token }: { token: ScimToken }): JSX.Element {
  return (
    <S.Facts>
      <Fact term={C.CREATED} at={token.createdAt} />
      {token.lastUsedAt === null ? (
        <span>{C.NEVER_USED}</span>
      ) : (
        <Fact term={C.LAST_USED} at={token.lastUsedAt} />
      )}
      {token.revokedAt === null ? null : <Fact term={C.REVOKED} at={token.revokedAt} />}
    </S.Facts>
  );
}

function TokenItem({ token, onRevoke }: Pick<TokenListProps, 'onRevoke'> & { token: ScimToken }) {
  const name = C.nameOf(token.label);
  const works = token.revokedAt === null;
  return (
    <S.Row>
      <S.TokenText>
        <S.NameLine>
          <S.Name>{name}</S.Name>
          <Lozenge tone={works ? 'success' : 'neutral'}>{works ? C.ACTIVE : C.REVOKED}</Lozenge>
        </S.NameLine>
        <TokenFacts token={token} />
      </S.TokenText>
      {works ? (
        <S.RowActions>
          <Button
            variant="secondary"
            size="sm"
            aria-label={C.revokeLabel(name)}
            onClick={() => onRevoke(token)}
          >
            {C.REVOKE.open}
          </Button>
        </S.RowActions>
      ) : null}
    </S.Row>
  );
}

/** The tokens, newest first as the API gives them. Never a secret: the API does not keep one. */
export function TokenList({ tokens, busy, onRevoke }: TokenListProps): JSX.Element {
  return (
    <S.WideRows aria-label={C.LIST_LABEL} aria-busy={busy || undefined}>
      {tokens.map((token) => (
        <TokenItem key={token.id} token={token} onRevoke={onRevoke} />
      ))}
    </S.WideRows>
  );
}
