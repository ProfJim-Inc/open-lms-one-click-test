import { describe, expect, it } from 'vitest';
import { aTool } from '../../../../../../../test/outside-tools';
import { checkTool, fieldsOf, valuesOf, type ToolValues } from '../form';

const TYPED: ToolValues = {
  name: ' Practice coach ',
  loginUrl: ' https://tool.example.org/login ',
  targetLinkUri: 'https://tool.example.org/launch',
  redirectUris: '',
  keyKind: 'jwks_url',
  keyUrl: 'https://tool.example.org/jwks',
  keyText: '',
  allowedFields: [],
};
const bodyOf = (values: ToolValues, tool = null as Parameters<typeof checkTool>[1]) => {
  const checked = checkTool(values, tool);
  return checked.ok ? checked.body : checked.fields;
};

describe('a new tool', () => {
  it('starts with nothing the tool may know', () => {
    expect(valuesOf(null).allowedFields).toEqual([]);
  });

  it('is sent as it was typed, with the launch address as its only redirect', () => {
    expect(bodyOf(TYPED)).toEqual({
      name: 'Practice coach',
      loginUrl: 'https://tool.example.org/login',
      targetLinkUri: TYPED.targetLinkUri,
      redirectUris: [TYPED.targetLinkUri],
      key: { kind: 'jwks_url', url: TYPED.keyUrl },
      custom: {},
      allowedFields: [],
    });
  });

  it('takes one redirect from each line, once', () => {
    const redirectUris =
      'https://a.example.org/x\n\n https://b.example.org/y \nhttps://a.example.org/x';
    expect(bodyOf({ ...TYPED, redirectUris })).toMatchObject({
      redirectUris: ['https://a.example.org/x', 'https://b.example.org/y'],
    });
  });

  it('sends only the kind of key that was chosen', () => {
    const pasted = { ...TYPED, keyKind: 'public_key', keyText: ' a key ' } as const;
    expect(bodyOf(pasted)).toMatchObject({ key: { kind: 'public_key', key: 'a key' } });
  });

  it('names every field that is wrong, and not the redirect that was left empty', () => {
    expect(bodyOf(valuesOf(null))).toEqual(['name', 'loginUrl', 'targetLinkUri', 'keyUrl']);
    expect(bodyOf({ ...TYPED, keyKind: 'public_key' })).toEqual(['keyText']);
    expect(bodyOf({ ...TYPED, redirectUris: 'tool.example.org' })).toEqual(['redirectUris']);
  });
});

describe('a tool that is there', () => {
  it('is shown as it is saved', () => {
    const tool = aTool({ redirectUris: ['https://a.example.org/x', 'https://b.example.org/y'] });
    expect(valuesOf(tool)).toMatchObject({
      name: 'Practice coach',
      redirectUris: 'https://a.example.org/x\nhttps://b.example.org/y',
      keyKind: 'jwks_url',
    });
  });

  it('keeps its pasted key unless a new one is pasted', () => {
    const tool = aTool({ keyUrl: null });
    const values = valuesOf(tool);
    expect(values).toMatchObject({ keyKind: 'public_key', keyText: '' });
    expect(bodyOf(values, tool)).not.toHaveProperty('key');
    expect(bodyOf({ ...values, keyText: 'new' }, tool)).toMatchObject({ key: { key: 'new' } });
  });

  it('needs a key when it goes from an address to a pasted one', () => {
    const tool = aTool();
    expect(bodyOf({ ...valuesOf(tool), keyKind: 'public_key' }, tool)).toEqual(['keyText']);
  });

  it('leaves alone what the form does not show', () => {
    expect(bodyOf(valuesOf(aTool()), aTool())).not.toHaveProperty('custom');
  });
});

it('reads the fields from the paths the API names', () => {
  expect(fieldsOf(['body.key.url', 'redirectUris', 'body.loginUrl', 'other'])).toEqual([
    'loginUrl',
    'redirectUris',
    'keyUrl',
  ]);
  expect(fieldsOf(['key.key'])).toEqual(['keyText']);
});
