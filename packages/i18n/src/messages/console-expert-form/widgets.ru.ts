import type { LocaleMessages } from '../../types.js';
import type { expertFormWidgetsEn } from './widgets.en.js';

export const expertFormWidgetsRu = {
  termPicker: {
    placeholder: 'Найдите или добавьте',
    searching: 'Поиск…',
    typeToSearch: 'Начните вводить для поиска.',
    noMatch: 'Совпадений нет.',
    add: 'Добавить «{name}»',
    adding: 'Добавление «{name}»…',
    remove: 'Удалить {name}',
    usage: '{count, plural, one {# профиль} few {# профиля} many {# профилей} other {# профиля}}',
  },
  editor: {
    toolbar: 'Форматирование текста',
    bold: 'Полужирный',
    italic: 'Курсив',
    bulletList: 'Маркированный список',
    orderedList: 'Нумерованный список',
    link: 'Ссылка',
    undo: 'Отменить',
    redo: 'Повторить',
    linkAddress: 'Адрес ссылки',
    linkHint: 'Адреса http, https или mailto.',
    linkInvalid: 'Введите адрес http://, https:// или mailto:.',
    applyLink: 'Применить',
    removeLink: 'Убрать ссылку',
    loading: 'Загрузка редактора…',
  },
  photo: {
    choose: 'Выбрать фотографию',
    replace: 'Заменить фотографию',
    remove: 'Удалить фотографию',
    hint: 'JPEG, PNG или WebP, до {size} МБ.',
    uploading: 'Загрузка… {percent}%',
    progress: 'Ход загрузки фотографии',
    cancel: 'Отменить загрузку',
    cancelled: 'Загрузка отменена.',
    uploaded: 'Фотография загружена. Она будет прикреплена при сохранении профиля.',
    removed: 'Фотография будет удалена при сохранении профиля.',
    wrongType: 'Выберите изображение JPEG, PNG или WebP.',
    tooLarge: 'Файл больше {size} МБ.',
    empty: 'Файл пуст.',
    rejected: 'Хранилище отклонило загрузку (HTTP {status}). Попробуйте ещё раз.',
    network: 'Загрузка прервалась. Проверьте соединение и попробуйте ещё раз.',
    noPhoto: 'Нет фотографии',
  },
  duplicate: {
    checking: 'Проверка на дубликаты…',
    clear: 'Дубликатов не найдено.',
    failed: 'Не удалось проверить дубликаты. При сохранении сервер всё равно отклонит дубликат.',
    retry: 'Проверить снова',
    title:
      '{count, plural, one {В каталоге уже есть # совпадающий эксперт} few {В каталоге уже есть # совпадающих эксперта} many {В каталоге уже есть # совпадающих экспертов} other {В каталоге уже есть # совпадающего эксперта}}',
    description:
      'Профиль LinkedIn принадлежит одному эксперту. Откройте существующий профиль и обновите его вместо добавления копии.',
    nameTitle:
      '{count, plural, one {В каталоге уже есть # эксперт с таким именем} few {В каталоге уже есть # эксперта с таким именем} many {В каталоге уже есть # экспертов с таким именем} other {В каталоге уже есть # эксперта с таким именем}}',
    nameDescription:
      'У двух людей может быть одно имя. Откройте профиль и убедитесь, что это не тот же человек; если это другой эксперт, сохраните.',
    matchedOn: 'Совпадение: {fields}',
    matchName: 'имя',
    matchLinkedin: 'адрес LinkedIn',
    noCategory: 'Без категории',
    open: 'Открыть существующий профиль',
  },
} satisfies LocaleMessages<typeof expertFormWidgetsEn>;
