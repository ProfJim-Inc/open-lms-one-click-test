import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { formPostPage } from '../form-post.js';

const sha256 = (text: string) => createHash('sha256').update(text).digest('base64');

describe('formPostPage', () => {
  it('posts every field to the address and allows only its own script and that origin', async () => {
    const page = await formPostPage({
      action: 'https://tool.example.test/launch?x=1&y=2',
      fields: { id_token: 'a.b.c', state: 'st' },
      frameAncestors: ['https://lms.example.test'],
    });
    expect(page.html).toContain(
      '<form method="post" action="https://tool.example.test/launch?x=1&amp;y=2"',
    );
    expect(page.html).toContain('<input type="hidden" name="id_token" value="a.b.c">');
    expect(page.html).toContain('<input type="hidden" name="state" value="st">');
    const script = /<script>([^<]*)<\/script>/.exec(page.html)?.[1] ?? '';
    expect(script).not.toBe('');
    expect(page.contentSecurityPolicy).toBe(
      [
        "default-src 'none'",
        `script-src 'sha256-${sha256(script)}'`,
        "base-uri 'none'",
        'frame-ancestors https://lms.example.test',
      ].join('; '),
    );
  });

  it('escapes every value, so a state cannot end the attribute or the page', async () => {
    const page = await formPostPage({
      action: 'https://tool.example.test/launch',
      fields: { state: `"><script>alert(1)</script>'&` },
      frameAncestors: [],
    });
    expect(page.html).toContain(
      'value="&quot;&gt;&lt;script&gt;alert(1)&lt;/script&gt;&#39;&amp;"',
    );
    expect(page.html.match(/<script>/g)).toHaveLength(1);
    expect(page.contentSecurityPolicy).toContain("frame-ancestors 'none'");
  });

  it('gives the headers that keep the id_token out of caches and referrers', async () => {
    const page = await formPostPage({ action: 'https://t.test/', fields: {}, frameAncestors: [] });
    expect(page.headers).toEqual({
      'Content-Security-Policy': page.contentSecurityPolicy,
      'Cache-Control': 'no-store',
      'Referrer-Policy': 'no-referrer',
    });
  });

  it('keeps working without scripts, with a button to press', async () => {
    const page = await formPostPage({
      action: 'https://tool.example.test/launch',
      fields: {},
      frameAncestors: [],
    });
    expect(page.html).toMatch(/<noscript><button type="submit">Continue<\/button><\/noscript>/);
  });

  it.each(['javascript:alert(1)', 'data:text/html,x', 'ftp://tool.example.test/', '/relative'])(
    'refuses to post to %s',
    async (action) => {
      await expect(formPostPage({ action, fields: {}, frameAncestors: [] })).rejects.toThrow(
        'http',
      );
    },
  );

  it('refuses a frame ancestor that would widen the policy', async () => {
    for (const ancestor of ['*', "'self'; script-src *", 'https://a.test/path']) {
      await expect(
        formPostPage({ action: 'https://t.test/', fields: {}, frameAncestors: [ancestor] }),
      ).rejects.toThrow('origin');
    }
  });

  it('refuses a field name that is not plain', async () => {
    await expect(
      formPostPage({ action: 'https://t.test/', fields: { 'a"b': 'x' }, frameAncestors: [] }),
    ).rejects.toThrow('field');
  });
});
