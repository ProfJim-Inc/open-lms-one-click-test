import 'server-only';
import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { loadMe, type Me } from '../../_api/me';
import { SIGN_IN_PATH, SIGN_OUT_PATH } from '../../_auth/session';
import { ADMIN_SECTIONS, entryByKey, type AdminSectionKey } from '../_menu/menu';
import { ADMIN_TITLE } from '../_ui/brand';
import { PageNotFound, PageRefused } from '../_ui/pages';
import type { ShellEntry } from '../_ui/shell-model';
import { STATE_COPY } from '../_ui/state-copy';
import { StaleShellState } from '../_ui/StaleShellState';
import { decidePage, decideSection, type AdminState } from './decide';
import { nameOf } from './shell-data';

export interface AdminPageContext {
  me: Me;
  /** The person's display name, else their email. */
  name: string;
  /** This page's menu entry. What the menu shows comes from the shell: `useShellMenu`. */
  entry: ShellEntry;
}

function refused(state: AdminState): ReactNode {
  return <StaleShellState state={state} signInPath={SIGN_IN_PATH} signOutPath={SIGN_OUT_PATH} />;
}

function contextFor(me: Me, key: string): AdminPageContext {
  const { label, path, icon, summary } = entryByKey(key);
  return { me, name: nameOf(me), entry: { key, label, path, icon, summary } };
}

/**
 * Declares an admin page. Every page under `app/admin/(shell)` is exported through this, so
 * none can render before `/me` says the person is signed in and holds the page's permission.
 * The layout checks too, but Next.js does not run a layout again when moving between pages.
 */
export function adminPage<Props = unknown>(
  key: string,
  render: (context: AdminPageContext, props: Props | undefined) => ReactNode,
) {
  const entry = entryByKey(key);
  // Next.js passes a page its `params` and `searchParams`; they go on to the page untouched.
  return async function AdminPage(props?: Props): Promise<ReactNode> {
    const decision = decidePage(await loadMe(), entry);
    if (decision.kind === 'state') {
      return refused(decision.state);
    }
    if (decision.kind === 'page_refused') {
      return <PageRefused label={entry.label} />;
    }
    return render(contextFor(decision.me, key), props);
  };
}

/**
 * The page for an address nothing lives at: the same check first, then "not found". It draws
 * the page itself: thrown from under the shell's loading state, `notFound()` would leave the
 * HTML with only the loading placeholder.
 */
export function adminNotFoundPage() {
  return async function AdminNotFoundPage(): Promise<ReactNode> {
    const decision = decidePage(await loadMe(), null);
    return decision.kind === 'state' ? refused(decision.state) : <PageNotFound />;
  };
}

/**
 * The page at a section's own address, such as `/admin/settings`. A section has no screen of
 * its own, so this goes where the rail's item for it goes: the first of its pages the person may
 * open. A person who may open none is told so, as on any page they may not open.
 */
export function adminSectionPage(key: AdminSectionKey) {
  return async function AdminSectionPage(): Promise<ReactNode> {
    const decision = decideSection(await loadMe(), key);
    if (decision.kind === 'state') {
      return refused(decision.state);
    }
    if (decision.kind === 'page_refused') {
      return <PageRefused label={ADMIN_SECTIONS[key].label} />;
    }
    return redirect(decision.path);
  };
}

const REFUSED_TITLE = 'No access';
const NOT_FOUND_TITLE = 'Page not found';
// Written out in full: a title template in the shell layout would skip the page beside it.
const titled = (name: string): { title: string } => ({ title: `${name} · ${ADMIN_TITLE}` });

/** For a page below a menu entry's own, which has a name and a rule of its own. */
export interface PageTitle {
  name: string;
  /** What the page itself asks for, on top of the entry's permission. */
  mayOpen: (me: Me) => boolean;
}

/**
 * The browser-tab title of a page, as its `generateMetadata`. It goes through the same check,
 * so the name of a page is only shown to a person who may open it. Pass null for the page of
 * an address nothing lives at.
 */
export function adminTitle(key: string | null, page?: PageTitle) {
  const entry = key === null ? null : entryByKey(key);
  return async function generateMetadata(): Promise<{ title: string }> {
    const decision = decidePage(await loadMe(), entry);
    if (decision.kind === 'state') {
      return titled(STATE_COPY[decision.state.kind].title);
    }
    if (decision.kind === 'page_refused' || page?.mayOpen(decision.me) === false) {
      return titled(REFUSED_TITLE);
    }
    return titled(page?.name ?? entry?.label ?? NOT_FOUND_TITLE);
  };
}

/** The same for a section's own address: its name only for a person it leads somewhere. */
export function adminSectionTitle(key: AdminSectionKey) {
  return async function generateMetadata(): Promise<{ title: string }> {
    const decision = decideSection(await loadMe(), key);
    if (decision.kind === 'state') {
      return titled(STATE_COPY[decision.state.kind].title);
    }
    return titled(decision.kind === 'go' ? ADMIN_SECTIONS[key].label : REFUSED_TITLE);
  };
}
