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

export function renderCityTransferPages({ transfers, transferRate, transferPhoto, page, pathFor, bookingFor, escape, translate }) {
  const lang = 'ru';
  const parent = { name: 'Трансферы из аэропортов Китая', url: pathFor(lang, 'airport-transfers') };
  const availableIds = new Set(transfers.map(city => city.id));
  const missing = transfers.filter(city => !cities[city.id]).map(city => city.id);
  const unexpected = Object.keys(cities).filter(id => !availableIds.has(id));
  if (missing.length || unexpected.length || availableIds.size !== transfers.length) {
    throw new Error(`City transfer inventory differs from the homepage. Missing details: ${missing.join(', ')}. Extra details: ${unexpected.join(', ')}.`);
  }

  const rate = escape(translate(transferRate, lang));
  return transfers.map(({ id }) => {
    const info = cities[id];
    const path = cityTransferPath(id);
    const photo = info.photo || transferPhoto;
    const title = info.title ?? `${info.name} — трансфер из аэропорта до отеля`;
    const description = info.description ?? `${title}. Индивидуальная поездка на 1–5 пассажиров. Укажите рейс и адрес, чтобы запросить трансфер на сайте Chieasy Travel.`;
    const intro = info.intro ?? 'Частная поездка из аэропорта до отеля или другого согласованного адреса.';
    const airports = ['beijing', 'shanghai', 'chengdu', 'dongguan'].includes(id) ? 'Аэропорты прилёта' : 'Аэропорт прилёта';
    const tour = relatedTourSlugs[id];
    const relatedTour = tour ? `<li><a href="${pathFor(lang, `tours/${tour[0]}`)}">${escape(tour[1])}</a></li>` : '';
    const body = `<article>
    <div class="search-tour-hero">
      <div class="search-tour-heading">
        <h1>${escape(title)}</h1>
        <p class="search-lead">${escape(intro)}</p>
        <div class="search-book">
          <p class="search-price">${rate}</p>
          <p class="search-book-note">Команда подтвердит маршрут, наличие машины и место встречи по вашей заявке.</p>
          <a class="search-button" href="${bookingFor(lang, 'transfer', id)}">Запросить трансфер</a>
        </div>
      </div>
      <img class="search-hero-photo" src="${escape(photo)}" alt="" width="900" height="563" fetchpriority="high" />
    </div>
    <div class="search-details">
      <section><h2>${airports}</h2><p>${escape(info.airport)}</p><p>${escape(info.note)}</p></section>
      <section><h2>Что указать в заявке</h2>
        <ul class="search-itinerary">
          <li>Номер рейса, дату и время прилёта по билету.</li>
          <li>Название отеля и адрес. Если есть, добавьте его на китайском.</li>
          <li>Число пассажиров и чемоданов. Укажите, если нужно детское кресло, есть коляска или крупный багаж.</li>
        </ul>
      </section>
    </div>
  </article>
  <section class="search-related"><h2>Другие поездки</h2><ul><li><a href="${parent.url}">Все трансферы из аэропортов Китая</a></li>${relatedTour}</ul></section>`;
    return [pathFor(lang, path), page({ lang, path, title, metaTitle: info.metaTitle, description, photo: transferPhoto, body, availableLanguages: [lang], parent })];
  });
}
