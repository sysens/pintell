import type { LocaleMessages } from '../../types.js';
import type { tenderDetailEn } from './detail.en.js';

export const tenderDetailRu = {
  detail: {
    metaDescription: '{noticeType}, финансирует {bank}, {country}. Срок: {deadline}.',
    metaNoDeadline: 'срок не опубликован',
    breadcrumbHome: 'Главная',
    breadcrumbTenders: 'Тендеры',
    share: 'Поделиться',
    copied: 'Ссылка скопирована',
    copyFailed: 'Не удалось скопировать ссылку. Скопируйте её из адресной строки.',
    print: 'Печать',
    openSource: 'Открыть на {host}',
    posted: 'Опубликовано {date}',
    updated: 'Обновлено {date}',
    mirrored: 'Синхронизировано {time}',
    manualHint:
      'Внесён вручную специалистами Pintell: они добавляют тендеры, которых ещё нет в наших банковских источниках.',
  },
  deadline: {
    title: 'Срок подачи',
    localTime: '{date}, {time}',
    dateOnly: '{date}',
    zone: 'Часовой пояс: {zone}',
    precision: 'Точность: {precision}',
    viewerClock: 'Обратный отсчёт идёт по часам вашего устройства.',
  },
  preview: {
    title: 'Войдите, чтобы прочитать объявление полностью',
    lead: 'Тендеры доступны всем. Участники подтверждённой организации также видят:',
    body: 'Полный текст объявления',
    structured: 'Условия подачи, критерии оценки, ключевые эксперты и смета',
    contacts: 'Все контакты с оценкой их надёжности',
    tor: 'Как получить техническое задание (ToR)',
    project: 'Родительский проект и его документы',
    award: 'Итоги контракта со всеми участниками',
    compliance: 'Проверку соответствия по профилю вашей компании',
    signIn: 'Войти',
    register: 'Зарегистрировать организацию',
    pendingTitle: 'Полные сведения откроются после подтверждения организации',
    pendingBody:
      'Каждую новую организацию проверяет оператор. Вы увидите полное объявление сразу после подтверждения.',
    pendingLink: 'Посмотреть статус',
  },
  body: {
    empty: 'Объявление опубликовано без текста.',
  },
} as const satisfies LocaleMessages<typeof tenderDetailEn>;
