import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';
import { cityTransferPath, renderCityTransferPages, transferCatalogMedia, transferHero } from './city-transfer-pages.mjs';
import { localizeHomePages, readHomeCopy } from './localize-home.mjs';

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

const [home, client, copyFile, guideFile, routeFile, serviceFile, offerFile, transferRoundTripFile] = await Promise.all([
  readFile(join(site, 'index.html'), 'utf8'),
  readFile(join(site, 'script.js'), 'utf8'),
  readFile(join(scriptsDir, 'search-copy.json'), 'utf8'),
  readFile(join(scriptsDir, 'shenzhen-guide-copy.json'), 'utf8'),
  readFile(join(scriptsDir, 'routes-ru.json'), 'utf8'),
  readFile(join(scriptsDir, 'services-ru.json'), 'utf8'),
  readFile(join(scriptsDir, 'offer-details.json'), 'utf8'),
  readFile(join(scriptsDir, 'transfer-round-trips.json'), 'utf8'),
]);
const copy = JSON.parse(copyFile);
const homeCopy = readHomeCopy(client);
const shenzhenGuide = JSON.parse(guideFile);
const routeOffers = JSON.parse(routeFile);
const serviceOffers = JSON.parse(serviceFile);
const offerDetails = JSON.parse(offerFile);
const destinationPhoto = name => `/assets/editorial/destinations/${name}.jpg`;

const tourPhotos = {
  127432: destinationPhoto('public-shenzhen-bay-night'),
  133640: destinationPhoto('public-yangshuo-li-river'),
  133644: destinationPhoto('public-hangzhou-west-lake'),
  133382: destinationPhoto('public-furong-waterfall'),
};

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
    photo: tourPhotos[id] ||
      `/${readPart(card, /<img src="\/?(assets\/excursions\/[^"/]+)"/, 'tour photo')}`,
    itinerary: programDays.length ? programDays : programParagraphs,
    multiDay: programDays.length > 0,
    logistics,
  };
});
if (tours.length !== Object.keys(tourSlugs).length) throw new Error('Tour slugs and the live catalog do not match');
const transfers = [...home.matchAll(/<button[^>]*class="transfer-city"[^>]*data-transfer-id="([a-z0-9-]+)"[^>]*>[\s\S]*?<span class="transfer-city-name">([^<]+)<\/span>[\s\S]*?<\/button>/g)]
  .map(([, id, label]) => ({ id, label: text(label) }));
if (!transfers.length || new Set(transfers.map(city => city.id)).size !== transfers.length) throw new Error('Transfer IDs should be present and unique');
const roundTripLocales = ['ru', 'en', 'es', 'pt', 'cn'];
const roundTripDestinations = JSON.parse(transferRoundTripFile);
const transferRoundTrips = Object.fromEntries(transfers.map(({ id }) => {
  const names = roundTripDestinations[id];
  if (!Array.isArray(names) || names.length !== roundTripLocales.length || names.some(name => typeof name !== 'string' || !name.trim())) {
    throw new Error(`Missing translated round-trip destination for ${id}`);
  }
  return [id, Object.fromEntries(roundTripLocales.map((lang, index) => [lang, names[index]]))];
}));
if (Object.keys(roundTripDestinations).length !== transfers.length) throw new Error('Round-trip destinations should match the transfer cities');
const transferRate = classText(home, 'p', 'transfer-rate');
const transferAddons = Object.fromEntries([...home.matchAll(/value="(driver-day|sightseeing-round-trip)" data-price-usd="(\d+)" data-duration-hours="(\d+)"/g)]
  .map(([, id, price, hours]) => [id, { price, hours }]));
if (Object.keys(transferAddons).length !== 2) throw new Error('Missing airport transfer add-ons');
const vehiclePhoto = number => `/assets/transfers/vehicle-${String(number).padStart(2, '0')}.jpg`;
const tourHeroDescriptions = {
  127432: { en: 'Shenzhen Bay skyline at dusk', ru: 'Вечерние небоскрёбы у залива Шэньчжэня', es: 'Perfil urbano de la bahía de Shenzhen al atardecer', pt: 'Panorama da baía de Shenzhen ao entardecer', cn: '暮色中的深圳湾天际线' },
  134396: { en: 'Ilya in front of the young Mao Zedong monument at Orange Isle', ru: 'Илья у памятника молодому Мао Цзэдуну на Оранжевом острове', es: 'Ilya ante el monumento al joven Mao Zedong en la Isla de las Naranjas', pt: 'Ilya diante do monumento ao jovem Mao Zedong na Ilha das Laranjas', cn: '伊利亚站在橘子洲青年毛泽东雕像前' },
  133345: { en: 'Historic building on a tree-lined street in Guangzhou', ru: 'Историческое здание на тенистой улице Гуанчжоу', es: 'Edificio histórico en una calle arbolada de Cantón', pt: 'Edifício histórico numa rua arborizada de Cantão', cn: '广州绿树掩映的街道与历史建筑' },
  133640: { en: 'Boats on the Li River among the karst peaks of Yangshuo', ru: 'Лодки на реке Ли среди карстовых гор Яншо', es: 'Barcas en el río Li entre las montañas kársticas de Yangshuo', pt: 'Barcos no rio Li entre as montanhas cársicas de Yangshuo', cn: '漓江上的船只与阳朔喀斯特山峰' },
  133644: { en: 'Boats on West Lake and Baochu Pagoda in Hangzhou', ru: 'Лодки на озере Сиху и пагода Баочу в Ханчжоу', es: 'Barcas en el Lago del Oeste y la pagoda Baochu en Hangzhou', pt: 'Barcos no Lago Oeste e o pagode Baochu, em Hangzhou', cn: '杭州西湖的游船与保俶塔' },
  133382: { en: 'Waterfall beneath the houses of Furong Ancient Town', ru: 'Водопад под домами старого города Фужун', es: 'Cascada bajo las casas del casco antiguo de Furong', pt: 'Cascata sob as casas da vila antiga de Furong', cn: '芙蓉古镇吊脚楼下的瀑布' },
};
const offerPhoto = offer => offer.slug === 'private-driver-china' ? vehiclePhoto(24) : offer.photo;
const offerPhotoDescriptions = {
  'inside-shenzhen': 'Илья на набережной Шэньчжэня на закате',
  'first-time-in-china': 'Небоскрёбы Пудуна с набережной Бунд в Шанхае',
  'avatar-mountains': 'Каменные столбы Чжанцзяцзе',
  'china-nature': 'Река Юйлун и карстовые горы Яншо в тумане',
  'south-china-golden-triangle': 'Огни Гонконга с гавани Виктория на закате',
  'historical-china': 'Зал Высшей гармонии в Запретном городе в Пекине',
  'sacred-mountains': 'Северная вершина горы Хуашань',
  'cyber-china': 'Огни вечернего Чунцина',
  'china-content-creator': 'Съёмка на фоне вечерних огней Чунцина',
  'china-gastro-tour': 'Китайские блюда на столе',
  'inner-mongolia': 'Юрты и пасущиеся лошади в степях Внутренней Монголии',
  'yunnan-explorer': 'Монастырь у воды на фоне гор в Юньнани',
  'china-travel-consultation': 'Илья даёт интервью на туристическом мероприятии',
  'custom-china-itinerary': 'Корабль Минхуа в квартале Sea World в Шэкоу, Шэньчжэнь',
  'private-driver-china': 'Пример автомобиля с водителем',
  'xinjiang-road-trip': 'Автомобиль на дороге среди гор и равнин Синьцзяна',
  'helicopter-flights-china': 'Вертолёт над скалами Чжанцзяцзе',
  'private-boats-china': 'Лодки у карстовых гор на реке Ли между Гуйлинем и Яншо',
  'hotels-china': 'Номер с панорамным окном и видом на горы',
  'event-logistics-china': 'Участники мероприятия на открытой площадке',
  'china-travel-experiences': 'Рассвет над горами Хуаншань в провинции Аньхой',
  'waterfall-hotels-china': 'Водопад Хуангошу в провинции Гуйчжоу',
  'inner-mongolia-horse-riding': 'Табун лошадей в степи Хулун-Буира, Внутренняя Монголия',
  'yangshuo-river-boat': 'Бамбуковый плот у карстовых гор в Яншо',
  'chongqing-night-views': 'Зрители смотрят вечернее световое шоу над Чунцином',
};
const catalogPhotos = {
  routes: { src: destinationPhoto('public-tianmen-mountain'), alt: 'Вид сверху на скалы и лес горы Тяньмэнь в Чжанцзяцзе' },
  services: { src: destinationPhoto('public-jinshanling-great-wall'), alt: 'Великая Китайская стена на участке Цзиньшаньлин' },
  tours: {
    src: destinationPhoto('yangshuo-li-river'),
    alt: { en: 'Boats on the Li River in Yangshuo County', ru: 'Лодки на реке Ли в уезде Яншо', es: 'Barcas en el río Li, en el condado de Yangshuo', pt: 'Barcos no rio Li, no condado de Yangshuo', cn: '阳朔县漓江上的船只' },
  },
};

const pathFor = (lang, path) => `${language[lang].folder}/${path}/`;
const homepageFor = lang => `${language[lang].folder}/`;
const bookingFor = (lang, service, id, addon) => `/#book/${lang}/${service}/${id}${addon ? `/${addon}` : ''}`;
const tourPath = (lang, tour) => pathFor(lang, `tours/${tour.slug}`);
const brand = 'Chieasy Travel';
const shenzhenTransferPath = pathFor('ru', cityTransferPath('shenzhen'));
const shenzhenGuidePath = pathFor('ru', 'tours/shenzhen-city-tour');
const shenzhenCustomTourPath = pathFor('ru', `routes/${routeOffers.find(offer => offer.routeId === 'shenzhen-guide').slug}`);
const russianOnly = ['ru'];
const russianOfferSections = {
  routes: {
    title: 'Маршруты путешествий по Китаю',
    nav: 'Маршруты',
    intro: 'Выберите маршрут по своим интересам. Мы адаптируем порядок городов, переезды и остановки под ваши даты и темп.',
  },
  services: {
    title: 'Услуги для путешествия по Китаю',
    nav: 'Услуги',
    intro: 'Подготовимся к поездке вместе: разберём маршрут на консультации, подберём транспорт и жильё или организуем отдельное впечатление.',
  },
};

function navigation(lang, path, availableLanguages) {
  const pack = copy[lang];
  const switcher = availableLanguages.map(code => {
    const { name, tag } = language[code];
    const current = code === lang ? ' aria-current="page"' : '';
    return `<a href="${pathFor(code, path)}" lang="${tag}" hreflang="${tag}"${current}>${name}</a>`;
  }).join('\n      ');
  const navLink = (section, label) => {
    const active = path === section ? ' aria-current="page"' : path.startsWith(`${section}/`) ? ' aria-current="true"' : '';
    return `<a href="${pathFor(lang, section)}"${active}>${escape(label)}</a>`;
  };
  const additionalLinks = lang === 'ru' ? Object.entries(russianOfferSections).map(([section, labels]) => {
    return `\n      ${navLink(section, labels.nav)}`;
  }).join('') : '';
  return `<header class="search-header"><div class="search-wrap search-header-inner">
    <a class="search-brand" href="${homepageFor(lang)}">${brand}</a>
    <nav class="search-nav" aria-label="${escape(offerDetails.labels[lang].nav)}">
      ${navLink('tours', lang === 'ru' ? 'Экскурсии' : pack.catalog)}
      ${navLink('airport-transfers', lang === 'ru' ? 'Трансферы' : pack.transfers)}${additionalLinks}
    </nav>
    ${availableLanguages.length > 1 ? `<details class="search-languages">
      <summary aria-label="${escape(pack.language)}: ${language[lang].name}">${language[lang].name}</summary>
      <div class="search-language-options">
      ${switcher}
      </div>
    </details>` : ''}
  </div></header>`;
}

function breadcrumb(lang, path, title, parent) {
  const pack = copy[lang];
  const items = [{ name: pack.home, url: homepageFor(lang) }];
  if (parent) items.push(parent);
  items.push({ name: title, url: pathFor(lang, path) });
  const markup = items.map(({ name, url }, index) => {
    if (index === items.length - 1) return `<li aria-current="page">${escape(name)}</li>`;
    return `<li><a href="${url}">${escape(name)}</a></li>`;
  }).join('');
  return {
    markup: `<nav class="search-breadcrumb" aria-label="${escape(pack.breadcrumb)}"><ol>${markup}</ol></nav>`,
    ld: { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: items.map((item, index) => ({
      '@type': 'ListItem', position: index + 1, name: item.name, item: origin + item.url,
    })) },
  };
}

function legalLinks(lang) {
  const labels = offerDetails.labels[lang];
  const documentLanguage = lang === 'ru' ? 'ru' : 'en';
  const terms = lang === 'ru' ? 'offer-ru' : 'terms-eu';
  const policy = lang === 'ru' ? 'refund-ru' : 'refund-eu';
  return `<a href="/assets/legal/${terms}.html" hreflang="${documentLanguage}">${escape(labels.terms)}</a>
  <a href="/assets/legal/${policy}.html" hreflang="${documentLanguage}">${escape(labels.refund)}</a>`;
}

function russianContactLinks() {
  const whatsapp = readPart(home, /<a class="social-link" href="(https:\/\/wa\.me\/[^"]+)"/, 'WhatsApp contact');
  const telegram = readPart(home, /<a class="social-link" href="(https:\/\/t\.me\/[^"]+)"/, 'Telegram contact');
  return `<div class="search-contact-links">
    <a href="${escape(whatsapp)}">WhatsApp</a>
    <a href="${escape(telegram)}">Telegram</a>
  </div>`;
}

function page({ lang, path, title, metaTitle = title, description, photo, body, parent, availableLanguages = codes }) {
  const pack = copy[lang];
  const canonical = origin + pathFor(lang, path);
  const headTitle = `${metaTitle} | ${brand}`;
  const crumb = breadcrumb(lang, path, title, parent);
  const alternates = availableLanguages.length > 1 ? availableLanguages.map(code => `  <link rel="alternate" hreflang="${language[code].tag}" href="${origin}${pathFor(code, path)}" />`) : [];
  if (availableLanguages.includes('en')) alternates.push(`  <link rel="alternate" hreflang="x-default" href="${origin}${pathFor('en', path)}" />`);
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
  <meta property="og:image" content="${escape(new URL(photo, origin).href)}" />
  <link rel="stylesheet" href="/assets/signature.css?v=platinum" />
  <link rel="stylesheet" href="/assets/search-pages.css?v=booking-release" />
  <script type="application/ld+json">${JSON.stringify(crumb.ld).replace(/</g, '\\u003c')}</script>
</head>
<body class="search-page">
${navigation(lang, path, availableLanguages)}
<main class="search-main" id="top">
  <div class="search-crumb-band"><div class="search-wrap">${crumb.markup}</div></div>
  ${body}
</main>
<footer class="search-footer"><div class="search-wrap search-footer-inner">
  <a class="search-footer-brand" href="${homepageFor(lang)}">${brand}</a>
  <div class="search-footer-links">
    <a href="${pathFor(lang, 'tours')}">${escape(pack.catalog)}</a>
    <a href="${pathFor(lang, 'airport-transfers')}">${escape(pack.transfers)}</a>
    ${legalLinks(lang)}
  </div>
</div></footer>
</body>
</html>
`;
}

function tourPrice(tour, lang) {
  return `${escape(translate(tour.price, lang))} <small>${escape(translate(tour.unit, lang))}</small>`;
}

function heroPhoto({ src, alt = '', caption, variant = 'landscape' }) {
  const upperCrop = ['/assets/images/founder-interview.jpg', '/assets/excursions/134396.jpg'].includes(src);
  return `<figure class="search-hero-media search-hero-media--${variant}${upperCrop ? ' search-hero-media--upper' : ''}">
      <img class="search-hero-photo" src="${escape(src)}" alt="${escape(alt)}" fetchpriority="high" decoding="async" />${caption ? `
      <figcaption class="search-hero-caption">${escape(caption)}</figcaption>` : ''}
    </figure>`;
}

function introBand(content, variant = 'offer') {
  return `<header class="search-intro-band search-intro-band--${variant}"><div class="search-wrap">
      ${content}
    </div></header>`;
}

function photoDimensions(src) {
  const { size: [width, height] } = offerDetails.photos[src];
  return `width="${width}" height="${height}"`;
}

function destinationHero(photo) {
  return heroPhoto(photo)
    .replace('<img class="search-hero-photo" ', `<img class="search-hero-photo" ${photoDimensions(photo.src)} `);
}

function relatedBand(title, items, className = '') {
  return `<section class="search-related-band ${className}"><div class="search-wrap search-related"><h2>${escape(title)}</h2><ul>${items}</ul></div></section>`;
}

function tourFacts(tour, lang) {
  const labels = offerDetails.labels[lang];
  const [duration, group] = translate(tour.duration, lang).split(' · ');
  const entries = [
    [labels.duration, duration],
    [labels.group, group],
    [labels.language, labels.russian],
    [labels.format, translate(tour.type, lang)],
  ];
  return `<dl class="search-offer-facts">${entries.map(([label, value]) => `<div><dt>${escape(label)}</dt><dd>${escape(value)}</dd></div>`).join('')}</dl>`;
}

function tourCosts(tour, lang) {
  const details = offerDetails.costs[tour.id];
  if (!details) return '';
  const labels = offerDetails.labels[lang];
  return `<section class="search-costs"><dl>${Object.entries(details).map(([field, value]) =>
    `<div><dt>${escape(labels[field])}</dt><dd>${escape(value[lang])}</dd></div>`).join('')}</dl></section>`;
}

function tourGallery(tour, lang) {
  const gallery = offerDetails.galleries[tour.id]?.filter(({ src }) => tour.photo !== src);
  if (!gallery?.length) return '';
  return `<section class="search-gallery">
    <h2>${escape(offerDetails.labels[lang].gallery)}</h2>
    <div class="search-gallery-grid">${gallery.map(({ src, caption }) => `<figure>
      <img src="${escape(src)}" alt="" ${photoDimensions(src)} loading="lazy" decoding="async" />
      <figcaption>${escape(caption[lang])}</figcaption>
    </figure>`).join('')}</div>
  </section>`;
}

function tourPage(tour, lang) {
  const pack = copy[lang];
  const labels = offerDetails.labels[lang];
  const local = key => escape(translate(tour[key], lang));
  const originalTitle = translate(tour.title, lang);
  const guide = lang === 'ru' && tour.id === '127432' ? shenzhenGuide : null;
  const title = guide?.title || originalTitle;
  const itinerary = guide ? guide.program.map(({heading, text}) => `<p><strong>${escape(heading)}.</strong> ${escape(text)}</p>`).join('') : tour.multiDay
    ? `<ol class="search-itinerary">${tour.itinerary.map(day => `<li>${escape(translate(day, lang))}</li>`).join('')}</ol>`
    : tour.itinerary.map(stop => `<p>${escape(translate(stop, lang))}</p>`).join('');
  const priceNote = tour.priceNote ? `\n          <p class="search-book-note">${local('priceNote')}</p>` : '';
  const related = tours.filter(item => item.id !== tour.id).map(item => `<li><a href="${tourPath(lang, item)}">${escape(translate(item.title, lang))}</a></li>`).join('');
  const guideDetails = guide ? `<p>${escape(guide.organizer)}</p><p>${escape(guide.booking)}</p>` : `<p>${escape(pack.meetingByArrangement)}</p>`;
  const tourName = guide ? `<p class="search-facts">${escape(originalTitle)}</p>` : '';
  const guideReviews = guide ? `<p class="search-book-note"><a href="${escape(guide.reviews.url)}">${escape(guide.reviews.label)}</a></p>` : '';
  const personalAlternative = guide ? `<section>
    <h2>Хотите провести день с Ильёй?</h2>
    <p>В авторском формате экскурсию проводит лично Илья. Он подбирает программу под ваши интересы. Стоимость согласуем по запросу.</p>
    <p><a href="${shenzhenCustomTourPath}">Смотреть авторский день «Шэньчжэнь изнутри»</a></p>
  </section>` : '';
  const localLinks = guide ? relatedBand('Транспорт в Шэньчжэне', `<li><a href="${shenzhenTransferPath}">${escape(guide.transferLink)}</a></li>`) : '';
  const body = `<article class="search-tour">
    ${destinationHero({ src: tour.photo, alt: tourHeroDescriptions[tour.id][lang] })}
    ${introBand(`<p class="search-eyebrow">${local('city')}</p>
      <h1>${escape(title)}</h1>${tourName}
      <p class="search-lead">${guide ? escape(guide.intro) : local('teaser')}</p>
      ${tourFacts(tour, lang)}`)}
    <div class="search-wrap search-offer-layout">
      <aside class="search-reservation" aria-label="${escape(guide?.cta || pack.book)}">
        <p class="search-price">${tourPrice(tour, lang)}</p>${priceNote}
        <a class="search-button" href="${bookingFor(lang, 'tour', tour.id)}"><span class="search-button-price">${local('price')}</span><span>${escape(guide?.cta || pack.book)}</span></a>
        <p class="search-book-note">${escape(labels.requested)}</p>
        ${guide ? russianContactLinks() : ''}
        ${guideReviews}
        <div class="search-conditions">${legalLinks(lang)}</div>
      </aside>
      <div class="search-offer-main">
        <div class="search-details">
          <section><h2>${escape(guide?.programHeading || pack.program)}</h2>${itinerary}</section>
          <section><h2>${escape(guide?.practicalHeading || pack.practicalDetails)}</h2><p>${guide ? escape(guide.practical) : local('logistics')}</p>${guideDetails}</section>
          ${tourCosts(tour, lang)}
          ${personalAlternative}
          ${tourGallery(tour, lang)}
        </div>
      </div>
    </div>
  </article>${localLinks}
  ${relatedBand(pack.relatedTours, related)}`;
  return page({ lang, path: `tours/${tour.slug}`, title, metaTitle: guide?.metaTitle, description: guide?.metaDescription || pack.tourMeta[tour.id], photo: tour.photo, body,
    parent: { name: pack.catalog, url: pathFor(lang, 'tours') } });
}

function catalogPage(lang) {
  const pack = copy[lang];
  const labels = offerDetails.labels[lang];
  const hero = { src: catalogPhotos.tours.src, alt: catalogPhotos.tours.alt[lang] };
  const cards = tours.map(tour => {
    const local = key => escape(translate(tour[key], lang));
    return `<article class="search-card">
      <a href="${tourPath(lang, tour)}">
        <img src="${escape(tour.photo)}" alt="${escape(tourHeroDescriptions[tour.id][lang])}" ${photoDimensions(tour.photo)} loading="lazy" />
        <div class="search-card-content"><p class="search-eyebrow">${local('city')}</p><h2>${local('title')}</h2>
          <p class="search-facts">${local('duration')} · ${escape(labels.russian)}</p><p>${local('teaser')}</p>
          <p class="search-price">${tourPrice(tour, lang)}</p>
          <span class="search-card-action">${escape(labels.view)} <span aria-hidden="true">→</span></span></div>
      </a>
    </article>`;
  }).join('\n    ');
  return page({ lang, path: 'tours', title: pack.catalog, description: pack.catalogMeta, photo: hero.src,
    body: `${destinationHero(hero)}
    ${introBand(`<h1>${escape(pack.catalog)}</h1><p class="search-lead">${escape(pack.catalogIntro)}</p>`, 'catalog')}
    <div class="search-catalog-band"><div class="search-wrap search-cards">${cards}</div></div>` });
}

function transferPage(lang) {
  const pack = copy[lang];
  const media = transferCatalogMedia(lang);
  const cities = transfers.map(city => ({ ...city, name: translate(city.label, lang) }));
  cities.sort((first, second) => first.name.localeCompare(second.name, language[lang].tag));
  const cityLinks = cities.map(city => {
    const href = lang === 'ru' ? pathFor(lang, cityTransferPath(city.id)) : bookingFor(lang, 'transfer', city.id);
    const label = lang === 'ru' ? `Трансфер из аэропорта · ${city.name}` : pack.transferAction.replace('{city}', city.name);
    return `<li id="${city.id}"><a href="${href}" aria-label="${escape(label)}">${escape(city.name)}<span aria-hidden="true">→</span></a></li>`;
  }).join('\n      ');
  return page({ lang, path: 'airport-transfers', title: pack.transferTitle, description: pack.transferMeta, photo: media.src,
    body: `${transferHero({ media, lang, escape, content: `<h1>${escape(pack.transferTitle)}</h1>
      <p class="search-lead">${escape(pack.transferIntro)}</p>
      <p class="search-price search-transfer-price">${escape(translate(transferRate, lang))}</p>
      <div class="search-transfer-actions"><a class="search-button" href="#transfer-cities">${escape(pack.transferCities)}</a></div>
      <p class="search-book-note">${escape(pack.transferNote)}</p>
      <div class="search-conditions">${legalLinks(lang)}</div>` })}
    <section class="search-related-band" id="transfer-cities"><div class="search-wrap search-related"><h2>${escape(pack.transferCities)}</h2>
      <ul class="search-city-list">${cityLinks}</ul></div></section>` });
}

function russianOfferPage(section, offer) {
  const lang = 'ru';
  const sectionCopy = russianOfferSections[section];
  const photo = offerPhoto(offer);
  const isConsultation = offer.slug === 'china-travel-consultation';
  const ctaHref = isConsultation ? homeCopy.links.ru.payment : offer.routeId ? `/#route/ru/${offer.routeId}` : offer.cta.href;
  const ctaTarget = isConsultation ? ' target="_blank" rel="noopener"' : '';
  const sections = offer.details.map(({ heading, text }) => `<section><h2>${escape(heading)}</h2><p>${escape(text)}</p></section>`).join('\n    ');
  const variant = offer.slug === 'private-driver-china' ? 'vehicle' : offer.slug === 'hotels-china' ? 'portrait' : 'landscape';
  const caption = {
    'private-driver-china': 'Пример автомобиля',
    'waterfall-hotels-china': 'Хуангошу — пример природной локации для поездки',
  }[offer.slug];
  const cover = photo ? destinationHero({ src: photo, alt: offerPhotoDescriptions[offer.slug], caption, variant }) : '';
  const requestNote = isConsultation
    ? '<p class="search-book-note">После оплаты <a href="https://wa.me/79173679853" target="_blank" rel="noopener">напишите в WhatsApp</a>, чтобы выбрать время консультации.</p>'
    : `<p class="search-book-note">${escape(offerDetails.labels[lang].requested)}</p>`;
  const insideShenzhen = offer.routeId === 'shenzhen-guide';
  const teamTour = insideShenzhen ? tours.find(tour => tour.id === '127432') : null;
  const teamAlternative = teamTour ? `<section>
    <h2>Обзорная экскурсия с гидом команды</h2>
    <p>Индивидуальная поездка на автомобиле с русскоязычным гидом. ${escape(translate(teamTour.duration, lang))} · ${tourPrice(teamTour, lang)}.</p>
    <p><a href="${shenzhenGuidePath}">Смотреть программу экскурсии команды</a></p>
  </section>` : '';
  const relatedShenzhen = insideShenzhen ? relatedBand('Транспорт в Шэньчжэне', `<li><a href="${shenzhenTransferPath}">Трансфер из аэропорта Баоань</a></li>`) : '';
  const body = `<article class="search-standalone-offer">
    ${cover}
    ${introBand(`<h1>${escape(offer.title)}</h1><p class="search-lead">${escape(offer.intro)}</p>`)}
    <div class="search-wrap search-offer-layout">
      <aside class="search-reservation" aria-label="${escape(offer.cta.label)}">
        ${offer.priceLabel ? `<p class="search-book-note"><strong>${escape(offer.priceLabel)}</strong></p>` : ''}
        <a class="search-button" href="${escape(ctaHref)}"${ctaTarget}>${escape(offer.cta.label)}</a>
        ${requestNote}
        ${insideShenzhen ? russianContactLinks() : ''}
        <div class="search-conditions">${legalLinks(lang)}</div>
      </aside>
      <div class="search-offer-main"><div class="search-details">${sections}${teamAlternative}</div></div>
    </div>
  </article>${relatedShenzhen}`;
  return page({ lang, path: `${section}/${offer.slug}`, title: offer.title, description: offer.description, photo: photo || '/assets/chieasy-logo.jpg', body,
    parent: { name: sectionCopy.nav, url: pathFor(lang, section) }, availableLanguages: russianOnly });
}

function offerCatalog(section, offers) {
  const lang = 'ru';
  const labels = russianOfferSections[section];
  const hero = catalogPhotos[section];
  const tiles = offers.map(offer => {
    const src = offerPhoto(offer);
    const alt = offerPhotoDescriptions[offer.slug];
    const photo = src ? `\n    <img src="${escape(src)}" alt="${escape(alt)}" ${photoDimensions(src)} loading="lazy" />` : '';
    return `<article class="search-card"><a href="${pathFor(lang, `${section}/${offer.slug}`)}">${photo}
    <div class="search-card-content"><h2>${escape(offer.title)}</h2><p>${escape(offer.description)}</p></div></a></article>`;
  }).join('\n');
  const body = `${destinationHero(hero)}${introBand(`<h1>${escape(labels.title)}</h1><p class="search-lead">${escape(labels.intro)}</p>`, 'catalog')}
    <div class="search-catalog-band"><div class="search-wrap search-cards">${tiles}</div></div>`;
  return page({ lang, path: section, title: labels.title, description: labels.intro,
    photo: hero.src, body, availableLanguages: russianOnly });
}

const pages = localizeHomePages({ html: home, copy: homeCopy, transferRoundTrips });
for (const lang of codes) {
  pages.push([pathFor(lang, 'tours'), catalogPage(lang)], [pathFor(lang, 'airport-transfers'), transferPage(lang)]);
  for (const tour of tours) pages.push([tourPath(lang, tour), tourPage(tour, lang)]);
}

for (const [section, offers] of [['routes', routeOffers], ['services', serviceOffers]]) {
  pages.push([pathFor('ru', section), offerCatalog(section, offers)]);
  for (const offer of offers) pages.push([pathFor('ru', `${section}/${offer.slug}`), russianOfferPage(section, offer)]);
}
pages.push(...renderCityTransferPages({ transfers, transferRate, transferAddons, transferRoundTrips, page, pathFor, bookingFor, escape, translate, vehiclePhoto, legalLinks, relatedBand }));
if (new Set(pages.map(([url]) => url)).size !== pages.length) throw new Error('Duplicate canonical page URL');

async function save(relative, content) {
  const target = join(site, relative);
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, content.replace(/[ \t]+$/gm, ''), 'utf8');
}
const sitemap = pages.map(([path]) => `  <url><loc>${origin}${path}</loc></url>`).join('\n');
await Promise.all([
  ...pages.map(([path, html]) => save(`${path.slice(1)}index.html`, html)),
  save('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${sitemap}\n</urlset>\n`),
  save('robots.txt', `User-agent: *\nAllow: /\n\nSitemap: ${origin}/sitemap.xml\n`),
]);
console.log(`Built ${pages.length} pages and a sitemap with ${pages.length} URLs.`);
