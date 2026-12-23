/**
 * Fills a template as Keycloak's FreeMarker would, for the few parts our templates use: comments,
 * <#ftl>, <#assign> of a string, and ${…} with a name, a text or a call. Anything else throws.
 * It shows what a template says; only a real Keycloak proves that FreeMarker accepts it.
 */
const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const escapeHtml = (text) => text.replace(/[&<>"']/g, (character) => ENTITIES[character]);
const DIRECTIVE = /<#--[^]*?-->|<#(\w+)([^>]*)>/g;
const ONLY_DIRECTIVES = /^[ \t]*((?:<#--[^]*?-->|<#[^>]*>)[ \t]*)+\r?\n/gm;
const ARGUMENT = /(?:"[^"]*"|\([^()]*\)|[^,()"])+/g;

function look(path, scope) {
  const found = path.split('.').reduce((from, name) => from?.[name], scope);
  if (found === undefined) {
    throw new Error(`The template uses ${path}, which it is not given`);
  }
  return found;
}

function valueOf(expression, scope) {
  const text = /^"([^"]*)"$/.exec(expression);
  if (text) {
    return fill(text[1], scope, String);
  }
  const call = /^(\w+)\((.*)\)$/s.exec(expression);
  if (call) {
    const given = call[2].match(ARGUMENT) ?? [];
    return look(call[1], scope)(...given.map((each) => valueOf(each.trim(), scope)));
  }
  return look(expression, scope);
}

const fill = (template, scope, escape) =>
  template.replace(/\$\{([^}]*)\}/g, (_, expression) =>
    escape(String(valueOf(expression.trim(), scope))),
  );

export function render(template, given) {
  const scope = { ...given };
  const plain = /^<#ftl output_format="plainText">/.test(template);
  // As FreeMarker does, a line that holds only directives leaves no empty line behind.
  const directives = template.match(DIRECTIVE) ?? [];
  for (const directive of directives) {
    const [, name, rest] = /^<#(\w+)?([^]*?)>$/.exec(directive);
    const assigned = /^\s+(\w+)\s*=\s*("[^"]*")$/.exec(rest);
    if (name === 'assign' && assigned) {
      scope[assigned[1]] = valueOf(assigned[2], scope);
    } else if (name && name !== 'ftl') {
      throw new Error(`The stand-in cannot run ${directive}`);
    }
  }
  const body = template.replace(ONLY_DIRECTIVES, '').replace(DIRECTIVE, '');
  return fill(body, scope, plain ? String : escapeHtml);
}
