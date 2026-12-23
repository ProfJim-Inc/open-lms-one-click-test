import { afterEach, describe, expect, it } from 'vitest';
import { firstField, tabbables, trapTarget } from '../focusables';

function mount(html: string): HTMLElement {
  const root = document.createElement('div');
  root.innerHTML = html;
  document.body.appendChild(root);
  return root;
}

afterEach(() => {
  document.body.innerHTML = '';
});

describe('tabbables', () => {
  it('lists enabled, tabbable controls in DOM order', () => {
    const root = mount(`
      <button id="a">A</button>
      <button id="b" disabled>B</button>
      <a id="c" href="#x">C</a>
      <a id="d">no href</a>
      <input id="e" />
      <input id="f" type="hidden" />
      <div id="g" tabindex="0">G</div>
      <div id="h" tabindex="-1">H</div>
      <div inert><button id="i">I</button></div>
      <div hidden><button id="j">J</button></div>
      <textarea id="k"></textarea>
    `);
    expect(tabbables(root).map((el) => el.id)).toEqual(['a', 'c', 'e', 'g', 'k']);
  });
});

describe('firstField', () => {
  it('finds the first enabled form field', () => {
    const root = mount(`<button>X</button><input disabled /><select id="s"></select><input />`);
    expect(firstField(root)?.id).toBe('s');
  });

  it('is null when there is no field', () => {
    expect(firstField(mount('<button>X</button>'))).toBeNull();
  });
});

describe('trapTarget', () => {
  it.each([
    [3, 2, false, 0],
    [3, 0, true, 2],
    [3, -1, false, 0],
    [3, -1, true, 2],
    [3, 1, false, null],
    [3, 1, true, null],
    [1, 0, false, 0],
  ] as const)('count %i at %i shift=%s → %s', (count, index, shift, target) => {
    expect(trapTarget(count, index, shift)).toBe(target);
  });
});

describe('tabbables: controls a layout hides', () => {
  it('leaves out what is not drawn, so focus never goes to it', () => {
    const root = document.createElement('div');
    root.innerHTML = '<button id="close"></button><button id="save"></button>';
    const close = root.querySelector('#close') as HTMLElement;
    close.checkVisibility = () => false;
    expect(tabbables(root).map((el) => el.id)).toEqual(['save']);
  });
});
