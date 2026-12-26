# SuperAgents OS — Dev Hub

Открытый центр разработки проекта, публикуемый вместе с GitHub Pages.

## Разделы
- Overview — состояние проекта и основные метрики.
- GitHub — репозиторий, Issues, Pull Requests и Actions.
- Development — архитектура, компоненты и документация.
- AI Research — исследования моделей и агентных систем.
- Promotion — публичные обновления и публикации.
- Ideas & Experiments — гипотезы, прототипы и задачи.
- Activity Log — последние коммиты.

## Техническая схема
Это статический сайт без собственного backend. Динамические показатели читаются из публичного GitHub REST API; API-ключи и авторизация не используются. Контент документации остаётся в GitHub и открытой Wiki.

## Дизайн
Единая светлая палитра SuperAgents OS: бумажный фон `#FAF9F5`, кремовые поверхности `#F4F2EC`, графитовый текст `#141413`, терракотовый акцент `#D97757`.

## Публикация
GitHub Pages: `/website/dev-hub/`

## Публичные инженерные данные

- [Component Registry](./component-registry.html) — поиск и фильтрация по восьми компонентным паспортам.
- [Component snapshot](./data/components.json) — опубликованный срез статусов из `src/component-registry/registry.ts`.
- [Development Map](./DEVELOPMENT_MAP.md) — текущие направления и правила ведения статусов.
- [Research Protocol](./RESEARCH_PROTOCOL.md) — единый формат исследований и экспериментов.

### Правило актуальности

Канонический источник компонентных статусов — `src/component-registry/registry.ts`. JSON в `data/components.json` — публичный snapshot, а не второй источник истины. При изменении паспортов snapshot обновляется в том же изменении. Статус `verified` допустим только при наличии фактического результата соответствующих проверок.

- [Contribution Protocol](./CONTRIBUTION_PROTOCOL.md) — единый формат входящих материалов от людей и ИИ.
- [Submit contribution](https://github.com/egilyad/ai-os-new/issues/new?template=dev-hub-contribution.yml) — публичная GitHub Issue Form.
- [Records](./records/README.md) — шаблон долговременных записей аудитов, исследований, экспериментов и решений.
