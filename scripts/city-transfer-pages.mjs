import { readFile } from 'node:fs/promises';

const { cities } = JSON.parse(await readFile(new URL('./seo-transfer-cities.json', import.meta.url), 'utf8'));
const englishCities = JSON.parse(await readFile(new URL('./transfer-cities-en.json', import.meta.url), 'utf8'));
const destinationMedia = JSON.parse(await readFile(new URL('./transfer-destination-media.json', import.meta.url), 'utf8'));

export const cityTransferPath = id => `airport-transfers/${id}`;
export const hasCityTransferPage = (lang, id) => lang === 'ru' || (lang === 'en' && Object.hasOwn(englishCities, id));

const transferCoverOverrides = {
  catalog: {
    src: '/assets/transfers/editorial/arrival-black-mpv.jpg',
    alt: {
      en: 'Black minivan', ru: 'Чёрный минивэн', es: 'Monovolumen negro', pt: 'Monovolume preto', cn: '黑色商务车',
    },
    illustrated: true,
  },
  cities: {
    shenzhen: { src: '/assets/transfers/editorial/arrival-silver-mpv.jpg', alt: 'Серебристый минивэн', illustrated: true },
    shanghai: { src: '/assets/transfers/editorial/arrival-black-van.jpg', alt: 'Чёрный минивэн', illustrated: true },
  },
};
const coverCaptions = {
  en: ['Example transfer vehicle', 'Illustration based on a vehicle photo'],
  ru: ['Пример автомобиля для трансфера', 'Иллюстрация на основе фото автомобиля'],
  es: ['Ejemplo de vehículo para el traslado', 'Ilustración a partir de una foto del vehículo'],
  pt: ['Exemplo de veículo para o transfer', 'Ilustração baseada numa fotografia do veículo'],
  cn: ['接送车辆示例', '根据车辆照片制作的示意图'],
};
const vehiclePhotos = {
  1: ['Чёрный минивэн, вид спереди', 'Пример минивэна'],
  2: ['Чёрный минивэн, вид спереди и сбоку', 'Пример минивэна'],
  3: ['Тёмный минивэн, вид сзади', 'Пример минивэна'],
  4: ['Передние сиденья и приборная панель', 'Передняя часть салона'],
  5: ['Кресла в салоне, вид через открытую дверь', 'Пассажирские кресла'],
  6: ['Светлая машина у входа в здание', 'Пример автомобиля'],
  7: ['Белый седан, вид спереди и сбоку', 'Пример седана'],
  9: ['Светлая машина, вид спереди', 'Пример автомобиля'],
  10: ['Тёмный седан, вид спереди', 'Пример седана'],
  11: ['Тёмная машина на крытой парковке', 'Пример автомобиля'],
  13: ['Светлый минивэн, вид спереди и сбоку', 'Пример минивэна'],
  14: ['Пассажирские кресла минивэна, вид через открытую боковую дверь', 'Пассажирский салон минивэна'],
  15: ['Тёмный минивэн на открытой парковке', 'Пример минивэна'],
  16: ['Тёмный седан, вид спереди и сбоку', 'Пример седана'],
  17: ['Светлый минивэн, вид сзади и сбоку', 'Пример минивэна'],
  18: ['Вид на передние сиденья и панель управления из салона', 'Салон, вид с пассажирского ряда'],
  19: ['Чёрный минивэн, вид спереди и сбоку', 'Пример минивэна'],
  20: ['Длинный чёрный минивэн на открытой парковке', 'Пример минивэна'],
  21: ['Светлые автомобили вдоль здания', 'Примеры автомобилей'],
  23: ['Тёмный минивэн рядом с деревьями', 'Пример минивэна'],
  24: ['Светлый минивэн у входа в здание', 'Пример минивэна'],
  25: ['Тёмный минивэн на подъездной дороге', 'Пример минивэна'],
};

function realVehicle(number, vehiclePhoto) {
  const [alt, caption] = vehiclePhotos[number];
  return { src: vehiclePhoto(number), alt, caption };
}

export function transferCatalogMedia(lang) {
  const media = transferCoverOverrides.catalog;
  return { ...media, alt: media.alt[lang], caption: coverCaptions[lang][1] };
}

export function transferHero({ content, media, lang, escape }) {
  const caption = media.illustrated ? coverCaptions[lang][1] : media.caption;
  return `<header class="search-transfer-hero"><div class="search-wrap search-transfer-hero-inner">
    <div class="search-transfer-hero-copy">${content}</div>
    <figure class="search-transfer-media">
      <img src="${escape(media.src)}" alt="${escape(media.alt)}" fetchpriority="high" decoding="async" />
      <figcaption>${escape(caption)}</figcaption>
    </figure>
  </div></header>`;
}

function photoFigure({ src, alt, caption }, escape, className = '') {
  return `<figure${className ? ` class="${className}"` : ''}>
    <img src="${escape(src)}" alt="${escape(alt)}" loading="lazy" decoding="async" />${caption ? `
    <figcaption>${escape(caption)}</figcaption>` : ''}
  </figure>`;
}

const relatedTourSlugs = {
  shenzhen: ['shenzhen-city-tour', 'Экскурсия по Шэньчжэню с русскоязычным гидом'],
  changsha: ['changsha-city-tour', 'Экскурсия по Чанше'],
  guangzhou: ['guangzhou-city-tour', 'Экскурсия по Гуанчжоу'],
  guilin: ['yangshuo-karst-and-bamboo-rafting', 'Экскурсия по Яншо'],
  hangzhou: ['hangzhou-west-lake-and-tea', 'Экскурсия по Ханчжоу'],
  zhangjiajie: ['zhangjiajie-four-day-tour', 'Четырёхдневный тур по Чжанцзяцзе'],
};

function englishTransferPage({ id, path, transferRate, transferAddons, transferRoundTrips, heroMedia, page, pathFor, bookingFor, escape, legalLinks, relatedBand, whatsapp }) {
  const lang = 'en';
  const { name, title, airport, note } = englishCities[id];
  const [rate, capacity] = transferRate.split(' · ');
  const fare = rate.split(' ')[0];
  const parent = { name: 'Airport transfers in China', url: pathFor(lang, 'airport-transfers') };
  const booking = bookingFor(lang, 'transfer', id);
  const media = { ...heroMedia, alt: 'Example transfer vehicle', caption: 'Example transfer vehicle' };
  const roundTripTitle = [name, transferRoundTrips[id][lang], name].join(' → ');
  const addons = [
    { key: 'driver-day', title: 'Private car and driver for the day', text: 'Arrange a pick-up and stops at addresses you agree with us in advance.' },
    { key: 'sightseeing-round-trip', title: roundTripTitle, text: 'Arrange a return trip with a private driver. We’ll confirm your pick-up address, stop and return time.' },
  ].map(({ key, title, text }) => {
    const { hours, price } = transferAddons[key];
    return `<li><div class="search-addon-copy">
      <h3>${escape(title)}</h3>
      <p class="search-addon-rate"><strong>US$${escape(price)}</strong> per vehicle · ${escape(hours)} hours</p>
      <p>${escape(text)}</p>
      <a class="search-addon-action" href="${bookingFor(lang, 'transfer', id, key)}">Request this option <span aria-hidden="true">→</span></a>
    </div></li>`;
  }).join('\n');
  const hero = transferHero({ lang, media, escape, content: `<h1>${escape(title)}</h1>
    <p class="search-lead">Book a private, one-way transfer from the airport to your hotel or another agreed address in ${escape(name)}.</p>
    <p class="search-price search-transfer-price">${escape(transferRate)}</p>
    <div class="search-transfer-actions">
      <a class="search-button" href="${booking}">Request a transfer</a>
      <a class="search-addon-jump" href="${escape(whatsapp)}" target="_blank" rel="noopener">Message us on WhatsApp</a>
    </div>` });
  const description = `Book a private pick-up at ${airport}. ${rate} for ${capacity}, with drop-off at your hotel or an agreed address.`;
  const body = `<article class="search-transfer">
    ${hero}
    <div class="search-wrap search-transfer-content">
      <section class="search-transfer-airport">
        <h2>Where we meet you</h2>
        <p class="search-airport-name">${escape(airport)}</p>
        <p>${escape(note)}</p>
      </section>
      <section class="search-transfer-requirements">
        <h2>What the fare covers</h2>
        <p>${escape(fare)} covers one vehicle with a driver for ${escape(capacity)}. It includes a one-way journey from the airport to your agreed address.</p>
        <p>We confirm the meeting point and waiting time before the transfer. If your flight changes, let us know the flight number and updated arrival time.</p>
      </section>
      <section class="search-transfer-addons">
        <h2>Optional trips with a driver</h2>
        <p>These are priced separately. We’ll confirm the route and vehicle availability when you enquire.</p>
        <ul>${addons}</ul>
      </section>
      <section class="search-transfer-requirements">
        <h2>What to include in your request</h2>
        <ul class="search-itinerary">
          <li>Your arrival airport, flight number, and arrival date and time.</li>
          <li>Your hotel name and address. Add the Chinese address if you have it.</li>
          <li>The number of travellers and bags. Mention any large luggage or child seats needed.</li>
        </ul>
        <div class="search-conditions">${legalLinks(lang)}</div>
      </section>
    </div>
  </article>
  ${relatedBand('Airport transfers in other cities', `<li><a href="${parent.url}">Browse all airport transfer cities <span aria-hidden="true">→</span></a></li>`, 'search-related-links')}`;
  return [pathFor(lang, path), page({ lang, path, title, description, photo: heroMedia.src, body, parent, availableLanguages: ['en', 'ru'] })];
}

export function renderCityTransferPages({ transfers, transferRate, transferAddons, transferRoundTrips, page, pathFor, bookingFor, escape, translate, vehiclePhoto, legalLinks, relatedBand, whatsapp }) {
  const lang = 'ru';
  const parent = { name: 'Трансферы из аэропортов Китая', url: pathFor(lang, 'airport-transfers') };
  const availableIds = new Set(transfers.map(city => city.id));
  const missing = transfers.filter(city => !cities[city.id]).map(city => city.id);
  const unexpected = Object.keys(cities).filter(id => !availableIds.has(id));
  if (missing.length || unexpected.length || availableIds.size !== transfers.length) {
    throw new Error(`City transfer inventory differs from the homepage. Missing details: ${missing.join(', ')}. Extra details: ${unexpected.join(', ')}.`);
  }
  for (const id of Object.keys(englishCities)) {
    if (!availableIds.has(id)) throw new Error(`English airport transfer has no matching city: ${id}`);
  }

  const [rate, capacity] = translate(transferRate, lang).split(' · ');
  const [fare, ...fareDetails] = rate.split(' ');
  const covers = [19, 24, 21, 20, 13, 25, 23, 17, 7, 10];
  const details = [14, 4, 17, 18, 6, 3, 5, 15, 2, 1, 16, 11, 9, 23, 25, 24, 20, 13, 7];
  const featured = { shenzhen: [13, 14], wuxi: [19, 18], beijing: [10, 16], shanghai: [25, 23] };
  const pairKey = ([cover, detail]) => `${Math.min(cover, detail)}/${Math.max(cover, detail)}`;
  const usedPairs = new Set(Object.values(featured).map(pairKey));
  const coverPairs = details.flatMap((_, cycle) => covers.map((cover, i) => [cover, details[(i + 3 * cycle) % details.length]]))
    .filter(pair => {
      const key = pairKey(pair);
      if (pair[0] === pair[1] || usedPairs.has(key)) return false;
      usedPairs.add(key);
      return true;
    });
  if (coverPairs.length < transfers.length) throw new Error('Insufficient vehicle photo combinations');
  let photoIndex = 0;
  return transfers.flatMap(({ id }) => {
    const info = cities[id];
    const path = cityTransferPath(id);
    const [cover, detail] = featured[id] ?? coverPairs[photoIndex++];
    const coverVehicle = realVehicle(cover, vehiclePhoto);
    const detailVehicle = realVehicle(detail, vehiclePhoto);
    const heroMedia = transferCoverOverrides.cities[id] ?? coverVehicle;
    const attraction = destinationMedia[id];
    const galleryMedia = [heroMedia.illustrated && coverVehicle, !attraction && detailVehicle].filter(Boolean);
    const title = info.title ?? `Трансфер из аэропорта — ${info.name}`;
    const metaTitle = info.metaTitle ?? `${info.name} — трансфер из аэропорта до отеля`;
    const description = info.description ?? `${metaTitle}. Индивидуальная поездка на 1–5 пассажиров. Укажите рейс и адрес, чтобы запросить трансфер на сайте Chieasy Travel.`;
    const intro = info.intro ?? 'Частная поездка из аэропорта до отеля или другого согласованного адреса.';
    const airports = ['beijing', 'shanghai', 'chengdu', 'dongguan'].includes(id) ? 'Аэропорты прилёта' : 'Аэропорт прилёта';
    const tour = relatedTourSlugs[id];
    const nextLinks = [[parent.url, 'Все трансферы из аэропортов Китая']];
    if (tour) nextLinks.unshift([pathFor(lang, `tours/${tour[0]}`), tour[1]]);
    if (id === 'wuxi') nextLinks.unshift([pathFor(lang, cityTransferPath('suzhou')), 'Трансфер из Шофана в Сучжоу']);
    const related = nextLinks.map(([href, label]) => `<li><a href="${href}">${escape(label)}<span aria-hidden="true">→</span></a></li>`).join('');
    const roundTripTitle = [info.name, transferRoundTrips[id][lang], info.name].join(' → ');
    const addonOffers = [
      {
        key: 'driver-day',
        title: 'Автомобиль с водителем на день',
        text: 'Седан или минивэн для поездок по городу. Водитель заберёт вас из отеля или аэропорта и отвезёт по согласованным адресам.',
        action: 'Добавить машину на день',
        media: attraction && detailVehicle,
      },
      {
        key: 'sightseeing-round-trip',
        title: roundTripTitle,
        text: 'Частная поездка с водителем туда и обратно. Согласуем адрес подачи, остановку и время возвращения.',
        action: 'Добавить поездку',
        media: attraction,
      },
    ].map(({ key, title, text, action, media }) => {
      const { hours, price } = transferAddons[key];
      return `<li>${media ? `
          ${photoFigure({ src: media.src, alt: media.alt }, escape, 'search-addon-media')}` : ''}
          <div class="search-addon-copy">
            <h3>${escape(title)}</h3>
            <p class="search-addon-rate"><strong>$${escape(price)}</strong> за машину · ${escape(hours)} часов</p>
            <p>${escape(text)}</p>
            <a class="search-addon-action" href="${bookingFor(lang, 'transfer', id, key)}">${escape(action)} <span aria-hidden="true">→</span></a>
          </div>
          </li>`;
    }).join('\n          ');
    const body = `<article class="search-transfer">
    ${transferHero({ media: heroMedia, lang, escape, content: `<h1>${escape(title)}</h1>
      <p class="search-lead">${escape(intro)}</p>
      <p class="search-price search-transfer-price"><strong class="search-fare">${escape(fare)}</strong> <small>${escape(fareDetails.join(' '))} · ${escape(capacity)}</small></p>
      <div class="search-transfer-actions">
        <a class="search-button" href="${bookingFor(lang, 'transfer', id)}">Запросить трансфер</a>
        <a class="search-addon-jump" href="https://wa.me/79173679853" target="_blank" rel="noopener">Написать в WhatsApp</a>
      </div>
      <p class="search-book-note"><a href="#transfer-details">Условия трансфера</a> · <a href="#transfer-addons">Дополнительные услуги</a></p>` })}
    <div class="search-wrap search-transfer-content">
      <section class="search-transfer-airport${galleryMedia.length ? ' search-transfer-airport--with-media' : ''}">
        <div><h2>${airports}</h2><p class="search-airport-name">${escape(info.airport)}</p><p>${escape(info.note)}</p></div>
        ${galleryMedia.length ? `<div class="search-transfer-photos">${galleryMedia.map(media => photoFigure(media, escape)).join('')}</div>` : ''}
      </section>
      <section class="search-transfer-requirements" id="transfer-details">
        <h2>Тариф и условия трансфера</h2>
        <ul class="search-itinerary">
          <li><strong>Поездка.</strong> ${escape(fare)} за одну машину с водителем на ${escape(capacity)}. В стоимость входит поездка в одну сторону из аэропорта до отеля или другого согласованного адреса.</li>
          <li><strong>Багаж.</strong> Сообщите, сколько у вас чемоданов. Для коляски, спортивного снаряжения и другого крупного багажа укажите размеры. Подберём машину с учётом багажа и числа пассажиров.</li>
          <li><strong>Встреча и ожидание.</strong> До подтверждения поездки согласуем место встречи в аэропорту и сколько времени водитель будет ждать. Если рейс задержали или перенесли, напишите нам номер рейса и новое время прилёта.</li>
        </ul>
      </section>
      <section class="search-transfer-addons" id="transfer-addons">
        <h2>Дополнительные услуги</h2>
        <p>Оплачиваются отдельно от трансфера. Маршрут и наличие машины подтвердим по заявке.</p>
        <ul>${addonOffers}</ul>
      </section>
      <section class="search-transfer-requirements"><h2>Что указать в заявке</h2>
        <ul class="search-itinerary">
          <li>Номер рейса, дату и время прилёта по билету.</li>
          <li>Название отеля и адрес. Если есть, добавьте его на китайском.</li>
          <li>Число пассажиров и чемоданов. Если нужно детское кресло, сообщите об этом заранее.</li>
        </ul>
        <div class="search-conditions">${legalLinks(lang)}</div>
      </section>
    </div>
  </article>
  ${relatedBand('Другие предложения', related, 'search-related-links')}`;
    const hasEnglishPage = hasCityTransferPage('en', id);
    const availableLanguages = hasEnglishPage ? ['en', 'ru'] : ['ru'];
    const russianPage = [pathFor(lang, path), page({ lang, path, title, metaTitle, description, photo: heroMedia.src, body, availableLanguages, parent })];
    if (!hasEnglishPage) return [russianPage];

    return [russianPage, englishTransferPage({ id, path, transferRate: translate(transferRate, 'en'), transferAddons, transferRoundTrips, heroMedia, page, pathFor, bookingFor, escape, legalLinks, relatedBand, whatsapp })];
  });
}
