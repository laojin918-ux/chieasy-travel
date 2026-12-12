import { readFile } from 'node:fs/promises';

const { cities } = JSON.parse(await readFile(new URL('./seo-transfer-cities.json', import.meta.url), 'utf8'));

export const cityTransferPath = id => `airport-transfers/${id}`;

const relatedTourSlugs = {
  shenzhen: ['shenzhen-city-tour', 'Экскурсия по Шэньчжэню с русскоязычным гидом'],
  changsha: ['changsha-city-tour', 'Экскурсия по Чанше'],
  guangzhou: ['guangzhou-city-tour', 'Экскурсия по Гуанчжоу'],
  guilin: ['yangshuo-karst-and-bamboo-rafting', 'Экскурсия по Яншо'],
  hangzhou: ['hangzhou-west-lake-and-tea', 'Экскурсия по Ханчжоу'],
  zhangjiajie: ['zhangjiajie-four-day-tour', 'Четырёхдневный тур по Чжанцзяцзе'],
};

const nearbyExamples = {
  shenzhen: 'Дапэнская крепость или побережье Цзяочанвэй',
  shanghai: 'старинный город на каналах Чжуцзяцзяо',
  guangzhou: 'старинный город Шавань в районе Паньюй',
  chengdu: 'Дуцзянъянь',
  hangzhou: 'озеро Циншаньху',
};

export function renderCityTransferPages({ transfers, transferRate, transferAddons, page, pathFor, bookingFor, escape, translate, vehiclePhoto, legalLinks }) {
  const lang = 'ru';
  const parent = { name: 'Трансферы из аэропортов Китая', url: pathFor(lang, 'airport-transfers') };
  const availableIds = new Set(transfers.map(city => city.id));
  const missing = transfers.filter(city => !cities[city.id]).map(city => city.id);
  const unexpected = Object.keys(cities).filter(id => !availableIds.has(id));
  if (missing.length || unexpected.length || availableIds.size !== transfers.length) {
    throw new Error(`City transfer inventory differs from the homepage. Missing details: ${missing.join(', ')}. Extra details: ${unexpected.join(', ')}.`);
  }

  const [rate, capacity] = translate(transferRate, lang).split(' · ');
  const [fare, ...fareDetails] = rate.split(' ');
  const covers = [19, 24, 21, 20, 13, 25, 23, 12, 22, 7, 10];
  const details = [14, 4, 17, 18, 8, 6, 3, 5, 15, 2, 1, 16, 11, 9, 23, 25, 24, 20, 12];
  const featured = { shenzhen: [13, 14], wuxi: [19, 18], beijing: [10, 16], shanghai: [24, 23] };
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
  return transfers.map(({ id }) => {
    const info = cities[id];
    const path = cityTransferPath(id);
    const [cover, detail] = featured[id] ?? coverPairs[photoIndex++];
    const photo = vehiclePhoto(cover);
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
    const example = nearbyExamples[id];
    const addonOffers = [
      {
        key: 'driver-day',
        title: 'Автомобиль с водителем на день',
        text: 'Седан или минивэн для поездок по городу. Водитель заберёт вас из отеля или аэропорта и отвезёт по согласованным адресам.',
        action: 'Добавить машину на день',
      },
      {
        key: 'sightseeing-round-trip',
        title: id === 'beijing' ? 'К Великой Китайской стене и обратно' : 'Поездка к достопримечательности и обратно',
        text: id === 'beijing'
          ? 'Выберите Мутяньюй или Бадалин. Водитель привезёт вас из отеля, подождёт во время прогулки и отвезёт обратно.'
          : `Водитель отвезёт вас к выбранному месту, дождётся окончания прогулки и отвезёт обратно.${example ? ` Пример направления — ${example}.` : ''}`,
        action: 'Добавить поездку',
      },
    ].map(({ key, title, text, action }) => {
      const { hours, price } = transferAddons[key];
      return `<li>
            <h3>${escape(title)}</h3>
            <p class="search-addon-rate"><strong>$${escape(price)}</strong> за машину · ${escape(hours)} часов</p>
            <p>${escape(text)}</p>
            <a href="${bookingFor(lang, 'transfer', id, key)}">${escape(action)} <span aria-hidden="true">→</span></a>
          </li>`;
    }).join('\n          ');
    const body = `<article class="search-transfer">
    <header class="search-offer-header">
      <h1>${escape(title)}</h1>
      <p class="search-lead">${escape(intro)}</p>
      <dl class="search-offer-facts"><div><dt>Пассажиры</dt><dd>${escape(capacity)}</dd></div><div><dt>Формат</dt><dd>Индивидуальный трансфер</dd></div></dl>
    </header>
    <div class="search-offer-layout">
      <aside class="search-reservation" aria-label="Заявка на трансфер">
        <p class="search-price"><strong class="search-fare">${escape(fare)}</strong> <small>${escape(fareDetails.join(' '))}</small></p>
        <a class="search-button" href="${bookingFor(lang, 'transfer', id)}">Запросить трансфер</a>
        <p class="search-book-note">Уточним наличие машины и место встречи после заявки.</p>
        <a class="search-addon-jump" href="#transfer-addons">Дополнительные услуги</a>
        <div class="search-conditions">${legalLinks(lang)}</div>
      </aside>
      <div class="search-offer-main">
        <section class="search-transfer-airport"><h2>${airports}</h2><p class="search-airport-name">${escape(info.airport)}</p><p>${escape(info.note)}</p></section>
        <figure class="search-transfer-photos">
          <div class="search-transfer-image-grid">
            <img class="search-hero-photo" src="${photo}" alt="" decoding="async" />
            <img class="search-hero-detail" src="${vehiclePhoto(detail)}" alt="" loading="lazy" decoding="async" />
          </div>
          <figcaption>Примеры автомобилей</figcaption>
        </figure>
        <section class="search-transfer-addons" id="transfer-addons">
          <h2>Дополнительные услуги</h2>
          <p>Оплачиваются отдельно от трансфера. Маршрут и наличие машины подтвердим по заявке.</p>
          <ul>${addonOffers}</ul>
        </section>
        <section class="search-transfer-requirements"><h2>Что указать в заявке</h2>
          <ul class="search-itinerary">
            <li>Номер рейса, дату и время прилёта по билету.</li>
            <li>Название отеля и адрес. Если есть, добавьте его на китайском.</li>
            <li>Число пассажиров и чемоданов. Укажите, если нужно детское кресло, есть коляска или крупный багаж.</li>
          </ul>
        </section>
      </div>
    </div>
  </article>
  <section class="search-related search-related-links"><h2>Другие предложения</h2><ul>${related}</ul></section>`;
    return [pathFor(lang, path), page({ lang, path, title, metaTitle, description, photo, body, availableLanguages: [lang], parent })];
  });
}
