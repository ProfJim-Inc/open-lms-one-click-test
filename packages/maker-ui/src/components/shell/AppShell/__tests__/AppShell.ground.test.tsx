import { describe, expect, it } from 'vitest';
import { renderMaker } from '../../../../test/render';
import { AppShell } from '../AppShell';
import { EXAMPLE_NAV } from '../appShellExampleData';

const shellRoot = (container: HTMLElement) =>
  container.querySelector('[data-layout]') as HTMLElement;

describe('AppShell ground', () => {
  it('paints the Maker ground pattern behind the page when given its image', () => {
    const { container } = renderMaker(
      <AppShell nav={EXAMPLE_NAV} navMode="rail" ground="/brand/maker-ground.webp">
        <p>Body</p>
      </AppShell>,
    );
    const root = shellRoot(container);
    expect(root).toHaveAttribute('data-ground', 'pattern');
    expect(root.style.getPropertyValue('--maker-ground-image')).toBe(
      'url("/brand/maker-ground.webp")',
    );
  });

  it('paints soft light and asks for no picture with `wash`', () => {
    const { container } = renderMaker(
      <AppShell nav={EXAMPLE_NAV} navMode="rail" ground="wash">
        <p>Body</p>
      </AppShell>,
    );
    const root = shellRoot(container);
    expect(root).toHaveAttribute('data-ground', 'wash');
    expect(root.style.getPropertyValue('--maker-ground-image')).toBe('');
  });

  it('leaves the page plain without one', () => {
    const { container } = renderMaker(
      <AppShell nav={EXAMPLE_NAV} navMode="rail">
        <p>Body</p>
      </AppShell>,
    );
    expect(shellRoot(container)).not.toHaveAttribute('data-ground');
  });
});
