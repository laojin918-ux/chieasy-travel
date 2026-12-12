import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const SITE_URL = 'https://chieasytravel.com';
const LOCALES = {
  en: { path: '/', tag: 'en', name: 'English' },
  ru: { path: '/ru/', tag: 'ru', name: 'Русский' },
  es: { path: '/es/', tag: 'es', name: 'Español' },
  pt: { path: '/pt/', tag: 'pt', name: 'Português' },
  cn: { path: '/zh-cn/', tag: 'zh-CN', name: '简体中文' },
};
const EDITORIAL = JSON.parse(readFileSync(new URL('./home-editorial-copy.json', import.meta.url), 'utf8'));
const ALTERNATES = '<!-- home language alternates -->';
const VOID_TAGS = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr']);
const TRANSLATED_ATTRIBUTES = ['alt', 'aria-label', 'placeholder', 'title'];
const URL_ATTRIBUTES = ['action', 'href', 'poster', 'src'];
const NAMED_ENTITIES = { amp: '&', apos: "'", gt: '>', ldquo: '“', lt: '<', mdash: '—', nbsp: '\u00a0', ndash: '–', quot: '"', rdquo: '”', rsquo: '’' };
const TOKENS = /<!--[^]*?-->|<(script|style|noscript)\b(?:[^>"']|"[^"]*"|'[^']*')*>[^]*?<\/\1\s*>|<(?:[^<>"']|"[^"]*"|'[^']*')*>|[^<]+|</gi;
const TAG = /^<([\w-]+)((?:[^>"']|"[^"]*"|'[^']*')*)>/;
const ATTRIBUTES = /(\s+)([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;

function decode(value) {
  return value.replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi, (entity, key) => {
    if (!key.startsWith('#')) return NAMED_ENTITIES[key] ?? entity;
    const code = /^#x/i.test(key) ? parseInt(key.slice(2), 16) : Number(key.slice(1));
    return code <= 0x10ffff ? String.fromCodePoint(code) : entity;
  });
}

function encode(value) {
  return String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}

function readAttributes(source) {
  return Object.fromEntries([...source.matchAll(ATTRIBUTES)].map(([, , key, double, single, bare]) => [key, decode(double ?? single ?? bare ?? '')]));
}

function writeTag(match, name, changes) {
  const remaining = new Map(Object.entries(changes));
  let attributes = match[2].replace(ATTRIBUTES, (original, whitespace, key) => {
    if (!remaining.has(key)) return original;
    const value = remaining.get(key);
    remaining.delete(key);
    if (value === null) return '';
    return value === true ? `${whitespace}${key}` : `${whitespace}${key}="${encode(value)}"`;
  });
  const extra = [...remaining].filter(([, value]) => value !== null).map(([key, value]) => value === true ? ` ${key}` : ` ${key}="${encode(value)}"`).join('');
  attributes = attributes.replace(/\s*\/?$/, end => extra + end);
  return `<${name}${attributes}>`;
}

export function readHomeCopy(client) {
  const section = (start, end) => {
    const from = client.indexOf(`  const ${start} =`);
    const to = client.indexOf(`  const ${end} =`, from);
    if (from < 0 || to < 0) throw new Error(`Homepage translation source is missing ${start} or ${end}`);
    return client.slice(from, to);
  };
  return runInNewContext(`${section('META_TRANSLATIONS', 'originalTextNodes')}
${section('legalDocuments', 'legalModal')}
({ metadata: META_TRANSLATIONS, text: TRANSLATIONS, placeholders: PLACEHOLDER_TRANSLATIONS,
   links: LANGUAGE_LINKS, price: LANGUAGE_PRICE_TEXT, payments: LANGUAGE_PAYMENT_TEXT, legal: legalDocuments });`, {}, { timeout: 500 });
}

function rootPath(url) {
  return /^(?:assets\/|\.\/assets\/|style\.css(?:[?#]|$)|script\.js(?:[?#]|$)|favicon\.ico(?:[?#]|$))/.test(url) ? `/${url.replace(/^\.\//, '')}` : url;
}

function translateHome(html, lang, copy, transferRoundTrips, routePreviews) {
  const locale = LOCALES[lang];
  const address = SITE_URL + locale.path;
  const prefix = locale.path.slice(0, -1);
  const translate = text => lang === 'en' ? text : EDITORIAL[text]?.[lang] ?? copy.text[lang]?.[text] ?? text;
  const localeLinks = copy.links[lang] ?? copy.links.en;
  const price = copy.price[lang] ?? copy.price.en;
  const cityIndex = Object.keys(LOCALES).indexOf(lang);
  const stack = [];
  const metadata = copy.metadata[lang];
  const alternates = [ALTERNATES, ...Object.values(LOCALES).map(({ path, tag }) => `  <link rel="alternate" hreflang="${tag}" href="${SITE_URL}${path}" />`), `  <link rel="alternate" hreflang="x-default" href="${SITE_URL}/" />`, ALTERNATES].join('\n');
  const previews = routePreviews?.[lang];
  const previewData = previews && !['en', 'ru'].includes(lang)
    ? `  <script type="application/json" id="localized-route-previews">${JSON.stringify(previews).replace(/</g, '\\u003c')}</script>\n`
    : '';

  const source = html.replace(/^\s*<!-- home language alternates -->[^]*?<!-- home language alternates -->\r?\n/gm, '');
  return [...source.matchAll(TOKENS)].map(([token, rawElement]) => {
    const closing = /^<\/([\w-]+)/.exec(token);
    if (closing) {
      const frame = stack.pop();
      if (closing[1] === 'head') return `  ${alternates}\n${previewData}${token}`;
      if (frame?.name === closing[1] && frame.outputName !== frame.name) return `</${frame.outputName}>`;
      return token;
    }

    const tag = TAG.exec(token);
    if (!tag) {
      const key = token.trim();
      const frame = stack.at(-1);
      if (!key || !frame || key.startsWith('<') || frame.languageSwitcher) return token;
      if (frame.name === 'title') return encode(metadata.title);
      const original = decode(key);
      const replacement = frame.text ?? translate(original);
      frame.text = undefined;
      return replacement === original ? token : token.replace(key, () => encode(replacement));
    }

    const name = tag[1];
    if (name.startsWith('!')) return token;
    const attrs = readAttributes(tag[2]);
    if (name === 'link' && attrs.rel === 'alternate' && attrs.hreflang) return '';
    if (lang !== 'en' && name === 'meta' && ['yandex-verification', 'google-site-verification'].includes(attrs.name)) return '';
    const languageSwitcher = attrs.class?.split(/\s+/).includes('lang-switch') || stack.at(-1)?.languageSwitcher;
    const city = attrs['data-city-search']?.split('|')[cityIndex]?.trim() || stack.at(-1)?.city;
    const frame = { name, outputName: name, languageSwitcher, city };
    if (city && attrs.class?.split(/\s+/).includes('transfer-city-name')) frame.text = city;
    if (!rawElement && !VOID_TAGS.has(name) && !tag[2].endsWith('/')) stack.push(frame);
    const changes = {};
    if (name === 'html') Object.assign(changes, { lang: locale.tag, 'data-home-locale': lang });
    if (name === 'link' && attrs.rel === 'canonical') changes.href = address;
    if (name === 'input' && attrs.name === 'page-language') changes.value = locale.tag;
    if (attrs['data-transfer-id']) changes['data-transfer-round-trip'] = transferRoundTrips[attrs['data-transfer-id']][lang];
    if (name === 'meta') {
      const value = {
        description: metadata.description,
        'og:title': metadata.title,
        'og:description': metadata.description,
        'og:url': address,
      }[attrs.name || attrs.property];
      if (value) changes.content = value;
    }

    for (const attr of TRANSLATED_ATTRIBUTES) {
      if (!attrs[attr]) continue;
      const value = attr === 'placeholder' ? EDITORIAL[attrs[attr]]?.[lang] ?? copy.placeholders[lang]?.[attrs[attr]] ?? translate(attrs[attr]) : translate(attrs[attr]);
      if (value !== attrs[attr]) changes[attr] = value;
    }
    if (lang !== 'en') {
      for (const attr of URL_ATTRIBUTES) {
        if (attrs[attr] && rootPath(attrs[attr]) !== attrs[attr]) changes[attr] = rootPath(attrs[attr]);
      }
      if (attrs.srcset) changes.srcset = attrs.srcset.replace(/(^|,\s*)((?:\.\/)?assets\/[^\s,]+)/g, (_, lead, url) => lead + rootPath(url));
      if (attrs.style && attrs.style.includes('url(')) {
        const style = attrs.style.replace(/(url\(["']?)((?:\.\/)?assets\/)/g, (_, lead, url) => lead + rootPath(url));
        if (style !== attrs.style) changes.style = style;
      }
      if (name === 'form') Object.assign(changes, { 'data-netlify': null, 'netlify-honeypot': null });
    }
    if (Object.hasOwn(attrs, 'data-school-link')) changes.href = localeLinks.school;
    if (Object.hasOwn(attrs, 'data-video-link')) changes.href = localeLinks.video ?? copy.links.en.video;
    if (Object.hasOwn(attrs, 'data-payment-link')) {
      changes.href = localeLinks.payment;
      frame.text = copy.payments[lang] ?? copy.payments.en;
    }
    if (attrs['data-search-path']) changes.href = prefix + attrs['data-search-path'];
    if (attrs['data-hide-lang']) changes.hidden = attrs['data-hide-lang'].split(/\s+/).includes(lang) ? true : null;
    if (attrs['data-price-text']) frame.text = price[attrs['data-price-text']];
    if (attrs['data-i18n']) frame.text = translate(attrs['data-i18n']);
    if (attrs['data-legal-key']) {
      const legal = copy.legal[attrs['data-legal-key']]?.localDocs;
      if (legal?.[lang] || legal?.en) changes.href = rootPath(legal[lang] || legal.en);
    }
    if (Object.hasOwn(attrs, 'data-booking-consent-link')) {
      changes.href = `/assets/legal/personal-data-consent-${lang === 'ru' ? 'ru' : 'eu'}.html`;
    }
    if (languageSwitcher && (name === 'a' || name === 'button') && LOCALES[attrs['data-lang']]) {
      const item = LOCALES[attrs['data-lang']];
      const current = item.path === locale.path;
      const classes = (attrs.class || '').split(/\s+/).filter(value => value && value !== 'active');
      if (current) classes.push('active');
      Object.assign(changes, {
        type: null,
        href: item.path,
        hreflang: item.tag,
        lang: item.tag,
        'aria-label': item.name,
        class: classes.join(' ') || null,
        'aria-current': current ? 'page' : null,
      });
      frame.outputName = 'a';
    }
    return Object.keys(changes).length ? writeTag(tag, frame.outputName, changes) + token.slice(tag[0].length) : token;
  }).join('');
}

export function localizeHomePages({ html, copy, transferRoundTrips, routePreviews }) {
  return Object.entries(LOCALES).map(([lang, { path }]) => [path, translateHome(html, lang, copy, transferRoundTrips, routePreviews)]);
}
