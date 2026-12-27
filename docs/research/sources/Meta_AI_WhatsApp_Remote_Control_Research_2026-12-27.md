# Meta AI WhatsApp — Android remote control and approval plane

**Период источника:** 2026-12-27  
**Статус:** research map из переписки; никакой проект из списка не проверен в этом документе.

## 1. Задача

Телефон может быть не только самостоятельным агентом, но и безопасным пультом для агентов, работающих на Windows/Linux/macOS. В переписке выделены три семейства:
- чат-пульты: сессии разных coding agents в одном списке;
- approval inbox: подтверждение конкретной команды/diff/action;
- self-hosted remote control: собственная сеть, без обязательного облачного relay.

## 2. Ссылки, упомянутые в подборке

### Чат-пульты и agent companions
- [yetone/alma](https://github.com/yetone/alma) — упоминался как единый мобильный интерфейс для coding-agent сессий.
- [stablyai/orca](https://github.com/stablyai/orca)
- [pingdotgg/t3code](https://github.com/pingdotgg/t3code)
- [happier-dev/happier](https://github.com/happier-dev/happier)
- [henrikekblad/codelight](https://github.com/henrikekblad/codelight)
- [DIYgod/pinky](https://github.com/DIYgod/pinky)
- [agegr/pi-web](https://github.com/agegr/pi-web)

### Approval inbox / risk confirmation
- [gethandup/handup](https://github.com/gethandup/handup)
- [henrikekblad/codelight](https://github.com/henrikekblad/codelight)
- [unupunct/LAN-Wake-Manager](https://github.com/unupunct/LAN-Wake-Manager)

### Self-hosted / network-first
- [almogdepaz/wolfpack](https://github.com/almogdepaz/wolfpack)
- [loppo-llc/kojo](https://github.com/loppo-llc/kojo)
- [blamechris/chroxy](https://github.com/blamechris/chroxy)
- [JeremiahM37/lectern](https://github.com/JeremiahM37/lectern)
- [matacoder/deckaway](https://github.com/matacoder/deckaway)
- [get-agent-hub/agent-hub](https://github.com/get-agent-hub/agent-hub)
- [habom2310/agenthub](https://github.com/habom2310/agenthub)
- [avidullu/agent-sessions](https://github.com/avidullu/agent-sessions)
- [MrUversky/devhub-core](https://github.com/MrUversky/devhub-core)

## 3. Общие архитектурные элементы, которые следует проверять

- Device pairing: QR-подключение и проверка доверенного устройства.
- Transport: локальная сеть / VPN / Tailscale / relay; явно указать, где заканчивается end-to-end encryption.
- Session protocol: сообщения, вложения, статус агента, reconnect и multi-host.
- Approval: показывать точную команду, diff и последствия; Allow once / Deny / session-scoped approval.
- Identity: agent/session/device IDs не должны выводиться из display name.
- Permissions: отдельные полномочия для чтения, запуска команд, файловой записи, commit/push и системных действий.
- Audit: неизменяемый журнал кто, когда, с какого устройства и что разрешил.
- Takeover: возможность остановить автоматическое выполнение и продолжить управление вручную.

## 4. Не переносить из рекламных описаний как факты

Упоминания E2E, отсутствия облака, Windows-поддержки, биометрии, безопасности туннеля и количества поддерживаемых агентов — только claims из исходной переписки. Их нужно проверить по коду, документации и threat model.

## 5. Связанные материалы

- [Полный каталог источников](./Meta_AI_WhatsApp_Complete_Source_Index_2026-12-27.md)
- [Android cognitive agents](./Meta_AI_WhatsApp_Android_Research_2026-12-27.md)
- [PC Cognitive OS и computer-use](./Meta_AI_WhatsApp_PC_Cognitive_OS_2026-12-27.md)
