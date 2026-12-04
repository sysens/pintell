import type { LocaleMessages } from '../../types.js';
import type { tenderRadarClearEn } from './radar-clear.en.js';

const LINES =
  '{lines, plural, one {# линия финансирования} few {# линии финансирования} many {# линий финансирования} other {# линии финансирования}}';

export const tenderRadarClearRu = {
  radarClear: {
    submission_period:
      'Рабочих дней с {published} по {deadline}: {businessDays} при минимуме {minimum}.',
    deadline_text: 'Текст и поле срока совпадают: {textDate}.',
    reference_text: 'В тексте нет номера, отличного от {reference}.',
    contact_email_text: 'В тексте нет адреса, противоречащего {email}.',
    webmail_contact:
      '{emails, plural, one {Прочитан # контактный адрес} few {Прочитано # контактных адреса} many {Прочитано # контактных адресов} other {Прочитано # контактного адреса}}; ни одного на бесплатной почте, в других объявлениях заказчика тоже.',
    amendment: 'Текст объявления не называет изменений или продления.',
    retender:
      'Нет более раннего объявления этого пакета — под тем же номером или под номером, который заказчик продолжил при том же названии (…-3 → -4, …-002 → …-002/1), — без контракта между ними.',
    restrictive_criteria:
      'В прочитанных запросах выражений заинтересованности сужающих требований не найдено.',
    regulations_edition:
      'Указанная редакция: {edition}; не старше той, что заказчик указывал раньше.',
    single_bid:
      '{bids, plural, one {# предложение} few {# разных предложения} many {# разных предложений} other {# разных предложения}} при конкурентном методе.',
    lowest_bid_not_awarded:
      '{evaluated, plural, =0 {Других оценённых предложений для сравнения нет.} one {Ещё # оценённое предложение, не дешевле победителя.} few {Ещё # оценённых предложения, ни одно не дешевле победителя.} many {Ещё # оценённых предложений, ни одно не дешевле победителя.} other {Ещё # оценённого предложения, ни одно не дешевле победителя.}}',
    price_above_evaluated: 'Подписано за {signed} при оценённой цене {evaluated}: в пределах 5%.',
    price_above_estimate: '{price} при смете {estimate}: в пределах 20%.',
    mass_rejection: 'Отклонено {rejected} из {bids} предложений.',
    sanctioned_participant:
      '{participants, plural, one {# участник или член} few {# участника и члена} many {# участников и членов} other {# участника и члена}} сверено с {listEntries} записями списка; совпадений нет.{listedFromCountry, select, null {} other { Записей из страны объявления: {listedFromCountry}.}}',
    direct_selection: '{usd}: ниже порога 100 000 долл. США.',
    supplier_concentration:
      '{awards, plural, one {# контракт с ценой} few {# контракта с ценой} many {# контрактов с ценой} other {# контракта с ценой}} у {firms} фирм; ни одна не выигрывала дважды.',
    direct_selection_share: 'Без конкуренции {direct} из {awards} контрактов ({share}).',
    single_bid_share:
      'Одно предложение в {single} из {awards} конкурентных контрактов ({share}; по стране {peerShare}).',
    short_submission_share: 'Короткий срок у {short} из {checked} EOI ({share}).',
    mass_rejection_share:
      'Большинство предложений отклонено в {mass} из {awards} ценовых контрактов ({share}).',
    retender_frequency: 'С {since} ни один пакет не объявлялся повторно; объявлений: {advertised}.',
    sanctioned_participants:
      'Проверены участники и члены {awards} прошлых контрактов ({participants}); совпадений нет.{listedFromCountry, select, null {} other { Записей из страны проекта: {listedFromCountry}.}}',
    award_anomalies: 'Проверки контрактов прошли по {awards} прошлым контрактам; отмеченных нет.',
    isr_rating:
      'Отчёт № {sequence} от {archivedOn}: ни одна оценка не упала, ни одна не ниже Moderately Unsatisfactory.',
    disbursement_lag: `В последнем отчёте ${LINES}; ни одна не отстаёт от срока.`,
    closing_extension: `В последнем отчёте ${LINES}; ни одна дата закрытия не перенесена.`,
    cancellation: `В последнем отчёте ${LINES}; частичных отмен нет.`,
    idle_financing: `В последнем отчёте ${LINES}; нет линий старше года с освоением меньше 5%.`,
    team_lead_change: 'Смены нет в {reports} отчётах; в последнем: {leaders}.',
    inspection_panel:
      'Ни одно из {cases} дел Инспекционной панели не называет {project} или его страну, и Банк не указывает для него документов Панели.',
  },
} satisfies LocaleMessages<typeof tenderRadarClearEn>;
