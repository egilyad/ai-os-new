# OpenAlly Android Agent Comparison 2026-12-26

**Source email:** OpenAlly  
**Date:** 2026-12-26T15:33:52Z  
**Source:** self-sent Gmail archive  
**Status:** historical research lead; claims and versions are not independently verified in this import.

---

О, OpenAlly — очень интересный проект для сравнения с нашим SuperAgents OS!
Особенно сейчас, когда мы обсуждаем мобильную часть.

![OpenAlly.ai Agent for Android - Personal AI for your phone. 19+ chat
apps, any model. | Product Hunt Launch Dashboard](
https://images.openai.com/static-rsc-4/h0bC4tPUQ_9XUTGizXY9p7KMpdeNT6L-xUYyeDLAg2rS42gJbfKmFpCS94pjS5xsIGKJh3K3WuZ1O69g12k-yqgD9jBFSE1yFGN3gaDR9vcWcm2lYiBKrUQH7tradOVJdbUEzg5FIQJ1iS323KklqK_6_4Sf28ibp16wApLUKQGCTJx3JwI1NtaQBCB5Aq2Z?purpose=fullsize
)

* [Google Play — OpenAlly](
https://play.google.com/store/apps/details?id=openally.ai&utm_source=chatgpt.com
)

* [Официальный сайт](https://openally.ai/?utm_source=chatgpt.com)

* [Версии для разных платформ](
https://openally.ai/download?utm_source=chatgpt.com)

### Что у них есть

* Персональные агенты с индивидуальными разрешениями.

* Более 20 AI-провайдеров.

* Локальное хранение данных.

* База знаний, документы и память.

* Конструктор приложений и сайтов.

* Интеграции с мессенджерами.

* Управление Android через отдельный модуль Aster.

* Продолжение работы между телефоном и Mac. Apps on Google Play +1

### Особенно интересно — Aster

Это отдельный open-source помощник для управления экраном Android. Он умеет
выполнять повторяемые сценарии, возвращать управление пользователю на
чувствительных этапах и останавливать выполнение.

Архитектурно это очень похоже на наш подход с Browser Gateway, ApprovalGate
и Take Control. OpenAlly

### Сравнение с SuperAgents OS

| Возможность | OpenAlly | SuperAgents OS |
| -------------------- | ------------------ | -------------------------- |
| Мультиагентность | Есть | Есть |
| Выбор моделей | Есть | Есть |
| Локальное хранение | Есть | Есть |
| База знаний | Есть | Есть |
| Управление браузером | Частично | В разработке |
| Управление Android | Aster | Планируется |
| Граф компонентов | Не подтверждено | Есть |
| Когнитивные процессы | Не подтверждено | Ключевая концепция |
| Дебаты агентов | Не подтверждено | Есть |
| Роли и идентичности | Есть специализация | Более глубокая архитектура |

Мой вывод: это уже не просто очередной чат с ИИ, а потенциально близкий
конкурент по направлению развития.

Но главное отличие нашей ОС — когнитивная архитектура, взаимодействие
сущностей, роли, дебаты и исследовательская среда.

Я бы отдельно изучил их Aster, архитектуру мобильного приложения и
GitHub-репозитории. Возможно, там найдутся полезные open-source компоненты
для нашей мобильной части.

Само приложение *OpenAlly* <https://openally.ai/download> (от разработчика
Satyajit Pradhan / Matterward Labs Private Limited) имеет *закрытый
исходный код* — публичного репозитория основного клиента нет.

При этом открыт репозиторий их Android-компаньона, который OpenAlly
использует для локального управления экраном и автоматизации на устройстве:

   - *satyajiit/aster-mcp* <https://github.com/satyajiit/aster-mcp> —
   MCP-сервер и Android-приложение *Aster* для управления телефоном через
   AI-агентов (чтение иерархии UI, скриншоты, тапы/свайпы, доступ к
   уведомлениям/SMS/файлам). С OpenAlly оно общается локально через Android
   Binder IPC, а для безопасности внутри реализованы Kill Switch,
   PackagePolicyGuard (блок банковских приложений) и ExpectedPackageGuard.
   - Профиль автора и компании: *github.com/satyajiit*
   <https://github.com/satyajiit> и страница open-source проектов
   Matterward Labs <https://matterwardlabs.com/open-source>.

*Не перепутайте:* на GitHub существует одноимённая организация
*github.com/OpenAlly* <https://github.com/OpenAlly> — это несвязанный
проект (альянс Node.js/TypeScript-библиотек вроде loki, sigyn и httpie).

Хотите сравнить архитектуру и фичи OpenAlly (плюс Aster) с вашим *SuperAgents
OS*?
Да, и вот Aster — действительно очень интересная находка для SuperAgents
OS. Особенно потому, что у нас уже есть направление мобильной интеграции.

Я проверил репозиторий: [Aster MCP — GitHub](
https://github.com/satyajiit/aster-mcp?utm_source=chatgpt.com). Лицензия
MIT. Основной клиент OpenAlly и Aster — отдельные приложения. GitHub +1

### 1\. Что у них интересного

![安利一个原生安卓支持MCP的AI助手 - 开发调优 - LINUX DO](
https://images.openai.com/static-rsc-4/0Kfuy62lvfHQtanKGCjx-J5T9oSDBfVSOo_OwdF3gbJaFX_W8pogvbRQ1cbQ_Gh4eQl7tv4Nl4xPcTGZ3srOxc-wdaokTbhSAXKrtskksH82SXfpBofksQ9IcQ5CDNu8Jy8uKOKxNDriRcmoE2gn8MJvEYSVusLwuJ7Kz27eBiW3iwJdpeqBempgFR6L5-cR?purpose=fullsize
)

Aster написан на:

* Kotlin;

* Jetpack Compose;

* Android Accessibility Service;

* Room;

* Hilt;

* Ktor;

* MCP Kotlin SDK.

Поддерживает Android 8 и выше.

### 2\. Их архитектура

У них реализованы три способа подключения:

* WebSocket — удалённое управление.

* Local MCP — управление через MCP-сервер на телефоне.

* Binder IPC — прямое взаимодействие двух Android-приложений без сети.

Последний вариант особенно интересен для нашей мобильной ОС. GitHub

### 3\. Что стоит изучить для SuperAgents OS

| Компонент Aster | Ценность для нас |
| --------------------- | ---------------- |
| Binder IPC | Очень высокая |
| Локальный MCP | Очень высокая |
| Kill Switch | Очень высокая |
| PackagePolicyGuard | Очень высокая |
| Запись сценариев | Высокая |
| Companion Face | Высокая |
| Accessibility Service | Высокая |
| Device Registry | Высокая |
| Журнал действий | Высокая |

### 4\. Сравнение архитектур

OpenAlly + Aster:

* AI-агенты;

* управление телефоном;

* локальные инструменты;

* автоматизация;

* разрешения и контроль.

SuperAgents OS:

* когнитивная архитектура;

* реестр компонентов;

* идентичности и роли;

* дебаты;

* исследовательская среда;

* граф взаимодействий;

* браузерные агенты;

* управление устройствами как отдельный слой.

### 5\. Что я предлагаю

Не заменять наш выбранный OpenPhoneUse, а изучить оба проекта как
потенциальные основы мобильного модуля.

Особенно внимательно посмотреть:

* [Архитектуру Aster](
https://github.com/satyajiit/aster-mcp?utm_source=chatgpt.com)

* [Документацию подключения](
https://aster.matterwardlabs.com/setup/?utm_source=chatgpt.com)

* [Описание трёх транспортов](
https://satyajiit.dev/writing/aster-android-transports/?utm_source=chatgpt.com
)

Возможно, нам вообще не придётся разрабатывать весь Android-движок с нуля.

Aster под MIT, поэтому его можно рассматривать как основу отдельного Device
Gateway с сохранением лицензии и авторства.

Я бы добавил Aster в список кандидатов на архитектурный аудит мобильной
части, не меняя пока основной репозиторий и не отвлекаясь от стабилизации
SuperAgents OS.
