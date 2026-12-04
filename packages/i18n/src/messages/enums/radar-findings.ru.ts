import type { LocaleMessages } from '../../types.js';
import type { radarFindingEnumsEn } from './radar-findings.en.js';

export const radarFindingEnumsRu = {
  radarFinding: {
    submission_period_short:
      'Опубликовано {published}, срок {deadline}: {businessDays, plural, one {# рабочий день} few {# рабочих дня} many {# рабочих дней} other {# рабочего дня}} при минимуме {minimum}. {holidaysCounted, select, true {{holidays, plural, =0 {На период не приходится праздников ({country}).} one {Исключён # праздничный день ({country}).} few {Исключены # праздничных дня ({country}).} many {Исключено # праздничных дней ({country}).} other {Исключено # праздничного дня ({country}).}}} other {Праздники не учтены: у Pintell нет календаря праздников ({country}) на эти даты.}}{holidaysPending, select, true { Ещё не датированы и поэтому не исключены: {pendingHolidays}.} other {}}',
    submission_period_typo:
      'Дата публикации и срок совпадают ({deadline}): скорее всего, ошибка ввода даты. Проверьте срок в тексте.',
    deadline_date_differs: 'В тексте объявления: {text}; в поле срока Банка: {field}.',
    deadline_time_differs: 'Время расходится: в тексте объявления {text}; в поле Банка {field}.',
    reference_differs: 'В тексте объявления: {text}; в поле номера Банка: {field}.',
    contact_email_differs: 'В тексте объявления: {text}; в контактном поле Банка: {field}.',
    deadline_time_not_stated:
      'В поле Банка: {field}; в тексте объявления: {text}, время не указано.',
    webmail_contact: '{email} — адрес бесплатной почты, а не домен самой организации.',
    webmail_contact_buyer:
      'В других объявлениях этого заказчика указан адрес бесплатной почты: {emails} (объявлений: {notices}, последнее: {latest}). Уточните адрес у агентства и ничего не отправляйте на адрес, которого нет в этом объявлении.',
    amended_in_place: 'В тексте: «{marker}». Срок в тексте: {deadline}.',
    retender_method_change:
      'Объявлялось раз: {rounds} ({first} – {last}), методы: {methods}. По ходу конкуренция понижена.',
    retender_same_method: 'Объявлялось раз: {rounds} ({first} – {last}), методы: {methods}.',
    criteria_long_experience: 'Требуется долгий опыт: «{criterion}».',
    criteria_many_similar: 'Требуется много аналогичных заданий: «{criterion}».',
    criteria_country_experience: 'Требуется опыт только в одной стране: «{criterion}».',
    criteria_local_licence: 'Требуется местная лицензия или регистрация: «{criterion}».',
    criteria_turnover: 'Задан финансовый порог: «{criterion}».',
    criteria_buyer_reoi:
      'Запрос выражений заинтересованности этого заказчика ({notice}, {noticeDate}): «{criterion}».',
    regulations_older_edition:
      '{cited, select, Guidelines {Ссылается на Руководство по закупкам, действовавшее до Правил 2016 года.} other {Ссылается на редакцию Правил № {cited}; заказчик ранее указывал редакцию № {newer} ({newerDate}, {newerNotice}).}}',
    regulations_superseded_edition:
      'Объявление от {published} ссылается на редакцию Правил № {cited}; действующая — 7-я (сентябрь 2025). Это верно, если Соглашение о финансировании закрепляет старую редакцию: номера пунктов в ней могут отличаться от 7-й.',
    single_bid: 'Одно предложение: {winner} ({method}), {usd}.',
    lowest_bid_not_awarded:
      '{lowest} оценён в {lowestPrice}; победитель {winner} — {winnerPrice}, на {gap} дороже. {lowest} не значится отклонённым.',
    price_above_evaluated:
      'Оценено в {evaluated}, подписано на {signed}: на {uplift} больше. {converted, select, true {В долларах США по курсу на {rateDate}; в объявлении: {evaluatedPrinted} и {signedPrinted}.} other {}}',
    price_above_evaluated_tax:
      'Подписано на {uplift} выше оценённой цены ({evaluated} → {signed}): это размер ставки налога или тот же рост, что у других контрактов здесь. Скорее всего, налог не входил в оценку. {converted, select, true {В долларах США по курсу на {rateDate}; в объявлении: {evaluatedPrinted} и {signedPrinted}.} other {}}',
    price_above_evaluated_multiple:
      'Объявление печатает подписанную цену ровно в {multiple} раза выше оценённой ({evaluated} → {signed}). Скорее всего, ошибка записи: проверьте контракт. {converted, select, true {В долларах США по курсу на {rateDate}; в объявлении: {evaluatedPrinted} и {signedPrinted}.} other {}}',
    price_above_estimate:
      '{priceKind, select, evaluated {Оценённое предложение} other {Подписанная цена}} {price} при смете {estimate}: на {over} выше. {converted, select, true {В долларах США по курсу на {rateDate}; в объявлении цена {pricePrinted}, смета {estimatePrinted}.} other {}}',
    mass_rejection: 'Отклонено {rejected} из {bids} предложений. Указанные причины: {reasons}.',
    sanctioned_name_match:
      '{participant} ({role}) совпадает с «{listed}»: отстранён {sanctionedBy} ({period}). {debarredOnDate, select, true {В списке на дату контракта.} other {Не в списке на дату контракта.}} {barsBankTenders, select, true {} other {Запрещает ли это участие в тендерах Банка, не установлено.}}',
    sanctioned_name_similar:
      '{participant} ({role}) похож на «{listed}» (отстранён {sanctionedBy}). Человек должен подтвердить, что это та же фирма.',
    direct_selection_large: '{winner} выбран напрямую ({method}) на {usd}.',
    direct_selection_un_agency:
      '{winner}, агентство ООН, выбран напрямую ({method}) на {usd}: случай, который Правила допускают.',
    supplier_concentration:
      '{firm}: контрактов {wins} на {usd} — {share} суммы контрактов заказчика.',
    incumbent:
      '{firm}: контрактов здесь {wins}, {share} суммы. Повторные победы обычны: это для сведения.',
    direct_selection_share: 'Без конкуренции: {direct} из {awards} контрактов ({share}).',
    single_bid_share:
      'С единственным предложением: {single} из {awards} конкурентных контрактов ({share}); по контрактам Всемирного банка в стране — {peerShare}.',
    short_submission_share: 'Меньше 10 рабочих дней: {short} из {checked} EOI ({share}).',
    mass_rejection_share:
      'Отклонено большинство: {mass} из {awards} ценовых контрактов ({share}); по стране — {peerShare}.',
    retender_frequency:
      'Повторно объявлено пакетов: {families} из {advertised} объявлений ({share}) с {since}; с понижением метода: {dropped}.',
    isr_rating_downgrade:
      '{rating, select, pdo {Оценка цели} other {Оценка реализации}} снизилась: {previous} → {current} (отчёт № {sequence}, {archivedOn}).',
    isr_rating_unsatisfactory:
      '{rating, select, pdo {Оценка цели} other {Оценка реализации}}: {current} (отчёт № {sequence}, {archivedOn}).',
    disbursement_lag:
      '{loan}: освоено {percent} из {revised}, прошло {elapsed} срока; закрытие {closing}, {monthsLeft, plural, one {остался # месяц} few {осталось # месяца} many {осталось # месяцев} other {осталось # месяца}}.',
    closing_extension:
      '{loan}: закрытие перенесено с {original} на {revised}, на {months, plural, one {# месяц} few {# месяца} many {# месяцев} other {# месяца}} (реструктуризаций: {restructurings}; новых дат закрытия в прочитанных отчётах: {extensions}).',
    cancellation: '{loan}: отменено {cancelled} из {original} ({share}).',
    idle_financing:
      '{loan}: освоено {percent} из {revised} ({share} финансирования проекта), действует с {effective}.',
    team_lead_change:
      'Руководитель группы {previous} (отчёт от {previousIsr}) сменился на {current} (отчёт от {currentIsr}).',
    inspection_panel_case:
      'Дело «{case}» ({year}), стадия: {stage}.{matchedBy, select, name { Найдено по названию проекта ({country}): проверьте, что это именно этот проект.} other {}}',
    inspection_panel_document:
      'Банк указывает среди документов проекта «{docType}» ({date}): {title}.',
    inspection_panel_country:
      'По стране {country} ещё {cases, plural, one {# дело} few {# дела} many {# дел} other {# дела}} Инспекционной панели, ни одно не называет этот проект; последнее — «{latest}» ({latestYear}). Это контекст, не риск.',
  },
} satisfies LocaleMessages<typeof radarFindingEnumsEn>;
