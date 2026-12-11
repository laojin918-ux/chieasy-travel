import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';

// The homepage owns the inventory, prices and translated program text.
// This build renders the same offers as standalone HTML for visitors and crawlers.
const scriptsDir = dirname(fileURLToPath(import.meta.url));
const site = resolve(scriptsDir, '..');
const origin = 'https://chieasytravel.com';
const language = {
  en: { folder: '', tag: 'en', name: 'English' },
  ru: { folder: '/ru', tag: 'ru', name: 'Русский' },
  es: { folder: '/es', tag: 'es', name: 'Español' },
  pt: { folder: '/pt', tag: 'pt', name: 'Português' },
  cn: { folder: '/zh-cn', tag: 'zh-CN', name: '简体中文' },
};
const codes = Object.keys(language);
const tourSlugs = {
  127432: 'shenzhen-city-tour',
  134396: 'changsha-city-tour',
  133345: 'guangzhou-city-tour',
  133640: 'yangshuo-karst-and-bamboo-rafting',
  133644: 'hangzhou-west-lake-and-tea',
  133382: 'zhangjiajie-four-day-tour',
};

const [home, client, copyFile] = await Promise.all([
  readFile(join(site, 'index.html'), 'utf8'),
  readFile(join(site, 'script.js'), 'utf8'),
  readFile(join(scriptsDir, 'search-copy.json'), 'utf8'),
]);
const copy = JSON.parse(copyFile);

function dictionary(name) {
  const match = client.match(new RegExp(`const ${name} = (\\{[\\s\\S]*?\\n  \\});`));
  if (!match) throw new Error(`Missing ${name}`);
  return JSON.parse(match[1].replace(/,(\s*\n\s*[}\]])/g, '$1'));
}
const tourTranslations = dictionary('EXCURSION_TRANSLATIONS');
const bookingTranslations = dictionary('DIRECT_BOOKING_TRANSLATIONS');
function translate(text, lang) {
  return bookingTranslations[lang]?.[text] || tourTranslations[lang]?.[text] || text;
}

const entities = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", '#39': "'", '#x27': "'" };
function text(content) {
  return content.replace(/<[^>]+>/g, '').replace(/&([#a-zA-Z0-9]+);/g, (entity, name) => entities[name] ?? entity).trim();
}
function escape(content) {
  return String(content).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}
function readPart(source, pattern, field, optional = false) {
  const match = source.match(pattern);
  if (!match && !optional) throw new Error(`Missing ${field}`);
  return match?.[1] ?? '';
}
function classText(source, tag, klass, optional = false) {
  return text(readPart(source, new RegExp(`<${tag} class="${klass}"[^>]*>([\\s\\S]*?)</${tag}>`), klass, optional));
}
function captureAll(source, tag) {
  return [...source.matchAll(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, 'g'))].map(match => text(match[1]));
}

const tours = [...home.matchAll(/<article class="excursion-card" id="excursion-(\d+)"[^>]*>([\s\S]*?)<\/article>/g)].map(([, id, card]) => {
  const slug = tourSlugs[id];
  if (!slug) throw new Error(`Choose a stable URL for tour ${id}`);
  const programSection = readPart(card, /<details class="excursion-details">([\s\S]*?)<\/details>/, 'tour itinerary');
  const programDays = captureAll(programSection, 'li');
  const programParagraphs = captureAll(programSection, 'p');
  const logistics = programParagraphs.pop();
  const price = readPart(card, /<p class="excursion-price">([\s\S]*?)<\/p>/, 'tour price');
  return {
    id,
    slug,
    title: text(readPart(card, /<h3[^>]*>([\s\S]*?)<\/h3>/, 'tour heading')),
    city: classText(card, 'span', 'excursion-city'),
    type: classText(card, 'p', 'excursion-type'),
    duration: classText(card, 'p', 'excursion-meta'),
    teaser: classText(card, 'p', 'excursion-teaser'),
    price: text(readPart(price, /<strong>([^<]+)<\/strong>/, 'price amount')),
    unit: text(readPart(price, /<span>([^<]+)<\/span>/, 'price unit')),
    priceNote: classText(card, 'p', 'excursion-price-note', true),
    photo: `/${readPart(card, /<img src="(assets\/excursions\/[^"/]+)"/, 'tour photo')}`,
    itinerary: programDays.length ? programDays : programParagraphs,
    multiDay: programDays.length > 0,
    logistics,
  };
});
if (tours.length !== Object.keys(tourSlugs).length) throw new Error('Tour slugs and the live catalog do not match');
const transfers = [...home.matchAll(/<button[^>]*class="transfer-city"[^>]*data-transfer-id="([a-z0-9-]+)"[^>]*>[\s\S]*?<span class="transfer-city-name">([^<]+)<\/span>[\s\S]*?<\/button>/g)]
  .map(([, id, label]) => ({ id, label: text(label) }));
if (!transfers.length || new Set(transfers.map(city => city.id)).size !== transfers.length) throw new Error('Transfer IDs should be present and unique');
const transferRate = text(readPart(home, /<figcaption>([^<]+)<\/figcaption>/, 'transfer rate'));
const transferPhoto = '/assets/excursions/133884.jpg';

const pathFor = (lang, path) => `${language[lang].folder}/${path}/`;
const homepageFor = lang => lang === 'en' ? '/' : `/#language/${lang}`;
const bookingFor = (lang, service, id) => `/#book/${lang}/${service}/${id}`;
const tourPath = (lang, tour) => pathFor(lang, `tours/${tour.slug}`);
const brand = 'Chieasy Travel';

function navigation(lang, path) {
  const pack = copy[lang];
  const switcher = codes.map(code => {
    const { name, tag } = language[code];
    const current = code === lang ? ' aria-current="page"' : '';
    return `<a href="${pathFor(code, path)}" lang="${tag}" hreflang="${tag}"${current}>${name}</a>`;
  }).join('\n      ');
  return `<header class="search-header"><div class="search-wrap search-header-inner">
    <a class="search-brand" href="${homepageFor(lang)}"><img src="/assets/chieasy-logo.jpg" alt="" width="42" height="42" />${brand}</a>
    <nav class="search-nav" aria-label="${escape(pack.catalog)}">
      <a href="${pathFor(lang, 'tours')}">${escape(pack.catalog)}</a>
      <a href="${pathFor(lang, 'airport-transfers')}">${escape(pack.transfers)}</a>
    </nav>
    <nav class="search-languages" aria-label="${escape(pack.language)}">
      ${switcher}
    </nav>
  </div></header>`;
}

function breadcrumb(lang, path, title, nested) {
  const pack = copy[lang];
  const items = [{ name: pack.home, url: '/' }];
  if (nested) items.push({ name: pack.catalog, url: pathFor(lang, 'tours') });
  items.push({ name: title, url: pathFor(lang, path) });
  const markup = items.map(({ name, url }, index) => {
    if (index === items.length - 1) return `<li aria-current="page">${escape(name)}</li>`;
    return `<li><a href="${url === '/' ? homepageFor(lang) : url}">${escape(name)}</a></li>`;
  }).join('');
  return {
    markup: `<nav class="search-breadcrumb" aria-label="${escape(pack.breadcrumb)}"><ol>${markup}</ol></nav>`,
    ld: { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: items.map((item, index) => ({
      '@type': 'ListItem', position: index + 1, name: item.name, item: origin + item.url,
    })) },
  };
}

function page({ lang, path, title, description, photo, body, nested = false }) {
  const pack = copy[lang];
  const canonical = origin + pathFor(lang, path);
  const headTitle = `${title} | ${brand}`;
  const crumb = breadcrumb(lang, path, title, nested);
  const alternates = codes.map(code => `  <link rel="alternate" hreflang="${language[code].tag}" href="${origin}${pathFor(code, path)}" />`);
  alternates.push(`  <link rel="alternate" hreflang="x-default" href="${origin}${pathFor('en', path)}" />`);
  return `<!doctype html>
<html lang="${language[lang].tag}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escape(headTitle)}</title>
  <meta name="description" content="${escape(description)}" />
  <link rel="canonical" href="${canonical}" />
${alternates.join('\n')}
  <link rel="icon" href="/assets/chieasy-logo.jpg" />
  <meta property="og:type" content="website" />
  <meta property="og:title" content="${escape(headTitle)}" />
  <meta property="og:description" content="${escape(description)}" />
  <meta property="og:url" content="${canonical}" />
  <meta property="og:image" content="${origin}${photo}" />
  <link rel="stylesheet" href="/style.css" />
  <link rel="stylesheet" href="/assets/search-pages.css" />
  <script type="application/ld+json">${JSON.stringify(crumb.ld).replace(/</g, '\\u003c')}</script>
</head>
<body class="search-page">
${navigation(lang, path)}
<main class="search-wrap search-main" id="top">
  ${crumb.markup}
  ${body}
</main>
<footer class="search-footer"><div class="search-wrap search-footer-inner">
  <a href="${homepageFor(lang)}">${brand}</a>
  <a href="${pathFor(lang, 'tours')}">${escape(pack.catalog)}</a>
  <a href="${pathFor(lang, 'airport-transfers')}">${escape(pack.transfers)}</a>
</div></footer>
</body>
</html>
`;
}

function tourPrice(tour, lang) {
  return `${escape(translate(tour.price, lang))} <small>${escape(translate(tour.unit, lang))}</small>`;
}

function tourPage(tour, lang) {
  const pack = copy[lang];
  const local = key => escape(translate(tour[key], lang));
  const title = translate(tour.title, lang);
  const itinerary = tour.multiDay
    ? `<ol class="search-itinerary">${tour.itinerary.map(day => `<li>${escape(translate(day, lang))}</li>`).join('')}</ol>`
    : tour.itinerary.map(stop => `<p>${escape(translate(stop, lang))}</p>`).join('');
  const priceNote = tour.priceNote ? `\n          <p class="search-book-note">${local('priceNote')}</p>` : '';
  const related = tours.filter(item => item.id !== tour.id).map(item => `<li><a href="${tourPath(lang, item)}">${escape(translate(item.title, lang))}</a></li>`).join('');
  const body = `<article>
    <div class="search-tour-hero">
      <div class="search-tour-heading">
        <p class="search-eyebrow">${local('city')}</p>
        <h1>${escape(title)}</h1>
        <p class="search-facts">${local('type')} · ${local('duration')}</p>
        <p class="search-lead">${local('teaser')}</p>
        <div class="search-book">
          <p class="search-price">${tourPrice(tour, lang)}</p>${priceNote}
          <a class="search-button" href="${bookingFor(lang, 'tour', tour.id)}">${escape(pack.book)}</a>
        </div>
      </div>
      <img class="search-hero-photo" src="${tour.photo}" alt="${local('city')}" width="900" height="563" fetchpriority="high" />
    </div>
    <div class="search-details">
      <section><h2>${escape(pack.program)}</h2>${itinerary}</section>
      <section><h2>${escape(pack.practicalDetails)}</h2><p>${local('logistics')}</p><p>${escape(pack.meetingByArrangement)}</p></section>
    </div>
  </article>
  <section class="search-related"><h2>${escape(pack.relatedTours)}</h2><ul>${related}</ul></section>`;
  return page({ lang, path: `tours/${tour.slug}`, title, description: pack.tourMeta[tour.id], photo: tour.photo, body, nested: true });
}

function catalogPage(lang) {
  const pack = copy[lang];
  const cards = tours.map(tour => {
    const local = key => escape(translate(tour[key], lang));
    return `<article class="search-card">
      <a href="${tourPath(lang, tour)}">
        <img src="${tour.photo}" alt="" width="900" height="563" loading="lazy" />
        <div class="search-card-content"><p class="search-eyebrow">${local('city')}</p><h2>${local('title')}</h2>
          <p class="search-facts">${local('duration')}</p><p>${local('teaser')}</p>
          <p class="search-price">${tourPrice(tour, lang)}</p></div>
      </a>
    </article>`;
  }).join('\n    ');
  return page({ lang, path: 'tours', title: pack.catalog, description: pack.catalogMeta, photo: tours[0].photo,
    body: `<h1>${escape(pack.catalog)}</h1><p class="search-lead search-catalog-intro">${escape(pack.catalogIntro)}</p>
    <div class="search-cards">${cards}</div>` });
}

function transferPage(lang) {
  const pack = copy[lang];
  const cities = transfers.map(city => ({ ...city, name: translate(city.label, lang) }));
  cities.sort((first, second) => first.name.localeCompare(second.name, language[lang].tag));
  const cityLinks = cities.map(city => `<li id="${city.id}"><a href="${bookingFor(lang, 'transfer', city.id)}" aria-label="${escape(pack.transferAction.replace('{city}', city.name))}">${escape(city.name)}<span aria-hidden="true">→</span></a></li>`).join('\n      ');
  return page({ lang, path: 'airport-transfers', title: pack.transferTitle, description: pack.transferMeta, photo: transferPhoto,
    body: `<div class="search-tour-hero">
    <div class="search-tour-heading"><h1>${escape(pack.transferTitle)}</h1>
      <p class="search-lead">${escape(pack.transferIntro)}</p><p class="search-price">${escape(translate(transferRate, lang))}</p>
      <p class="search-book-note">${escape(pack.transferNote)}</p><a class="search-button" href="#transfer-cities">${escape(pack.transferCities)}</a>
    </div><img class="search-hero-photo" src="${transferPhoto}" width="900" height="563" alt="" fetchpriority="high" />
  </div>
  <section class="search-related" id="transfer-cities"><h2>${escape(pack.transferCities)}</h2>
    <ul class="search-city-list">${cityLinks}</ul></section>` });
}

const pages = [];
for (const lang of codes) {
  pages.push([pathFor(lang, 'tours'), catalogPage(lang)], [pathFor(lang, 'airport-transfers'), transferPage(lang)]);
  for (const tour of tours) pages.push([tourPath(lang, tour), tourPage(tour, lang)]);
}

async function save(relative, content) {
  const target = join(site, relative);
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, content, 'utf8');
}
const sitemap = ['/', ...pages.map(([path]) => path)].map(path => `  <url><loc>${origin}${path}</loc></url>`).join('\n');
await Promise.all([
  ...pages.map(([path, html]) => save(`${path.slice(1)}index.html`, html)),
  save('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${sitemap}\n</urlset>\n`),
  save('robots.txt', `User-agent: *\nAllow: /\n\nSitemap: ${origin}/sitemap.xml\n`),
]);
console.log(`Built ${pages.length} search pages and a sitemap with ${pages.length + 1} URLs.`);
