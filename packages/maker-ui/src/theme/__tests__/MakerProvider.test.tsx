import { useTheme } from '@mui/material/styles';
import { render, screen } from '@testing-library/react';
import type { JSX } from 'react';
import { describe, expect, it } from 'vitest';
import { MakerProvider } from '../MakerProvider';
import { makerTokens } from '../tokens';

function styleText(): string {
  return Array.from(document.querySelectorAll('style'))
    .map((node) => node.textContent ?? '')
    .join('\n');
}

function PageToken(): JSX.Element {
  const theme = useTheme();
  return <span data-testid="token">{theme.maker.surface.page}</span>;
}

describe('MakerProvider', () => {
  it('renders its children', () => {
    render(
      <MakerProvider>
        <p>Hello</p>
      </MakerProvider>,
    );
    expect(screen.getByText('Hello')).toBeInTheDocument();
  });

  it('gives children the Maker theme', () => {
    render(
      <MakerProvider>
        <PageToken />
      </MakerProvider>,
    );
    expect(screen.getByTestId('token')).toHaveTextContent(makerTokens.surface.page);
  });

  it('styles every scrollbar with the Maker scrollbar tokens', () => {
    render(<MakerProvider>x</MakerProvider>);
    const css = styleText();
    expect(css).toMatch(/::-webkit-scrollbar\s*\{[^}]*width:\s*8px/);
    expect(css).toMatch(/::-webkit-scrollbar-thumb\s*\{[^}]*background-color:\s*#C2BEB4/i);
  });

  it('paints the body with surface.page', () => {
    render(<MakerProvider>x</MakerProvider>);
    expect(getComputedStyle(document.body).backgroundColor).toBe('rgb(252, 246, 236)');
  });

  it('declares no self-served font face by default, so nothing requests a missing file', () => {
    render(<MakerProvider>x</MakerProvider>);
    expect(styleText()).not.toContain('InterVariable.woff2');
  });

  it('injects the font faces from a custom base url', () => {
    render(<MakerProvider baseUrl="/static/type">x</MakerProvider>);
    expect(styleText()).toContain('/static/type/InterVariable.woff2');
  });
});
