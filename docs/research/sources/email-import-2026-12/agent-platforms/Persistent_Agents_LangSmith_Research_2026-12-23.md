# Persistent Agents LangSmith Research 2026-12-23

**Source email:** Постоянно работающие (Persistent) агенты  
**Date:** 2026-12-23T04:13:37Z  
**Source:** self-sent Gmail archive  
**Status:** historical research/design material; claims and implementation status are not independently verified by this import.

---

Постоянно работающие (Persistent) агенты: конспект, руководство и полный
транскрипт
Метаданные источника:

Видео: How to Build Persistent Agents with LangSmith
Канал: LangChain
Длительность: 18:44
Дата публикации: 22 декабря 2026 года
Официальные ресурсы из описания видео:
Build a persistent agent in LangSmith
Starter template на GitHub
White paper (блог LangChain)
Документация Deep Agents harness
Курсы на LangChain Academy
1. Краткий конспект видео (итоговый обзор)
Это видео от LangChain — «How to Build Persistent Agents with LangSmith»
(18:44, вышло 22 декабря 2026 года). В нём разбирается переход от
одноразовых агентов для отдельных задач к постоянно работающим (persistent)
агентам и послойно описывается архитектура LangSmith.
Четыре столпа persistent-агентов
Ориентация на цель (1:41): Работают на долгосрочный результат (например,
вырастить читаемость блога на 50%) в рамках множества запусков, а не просто
закрывают одну ограниченную задачу.
Постоянная работа / always on (2:39): Реагируют на три типа триггеров:
события из реального мира (письма, PR, тикеты), заданные разработчиком
расписания (cron) и самостоятельно назначенные расписания, когда агент
проактивно планирует себе будущие запуски.
Улучшение со временем (4:06): Память формируется из трёх источников: seed
(базовый контекст из существующих данных), dreaming (фоновая задача,
которая дистиллирует обратную связь и результаты прошлых запусков в
обновлённую память) и discovery (полезные факты, найденные по ходу работы).
Многопользовательский и мультиплатформенный режим (6:28): Работают прямо в
общих рабочих чатах (подстраиваясь под разных участников одного треда в
Slack) и сразу на нескольких поверхностях (Slack, почта, кастомные
приложения) с единым состоянием диалога.
Стек архитектуры (слой за слоем)
Харнесс Deep Agents (7:44): Включает выгрузку и суммаризацию контекста,
поиск инструментов (tool search), скиллы, middleware-ограничители
(guardrails), инструменты самопланирования, асинхронных субагентов, память
на базе файловой системы (удобна и для модели, и для просмотра человеком),
динамическую сборку контекста и стриминг.
Рантайм и сервер агентов LangSmith (11:04): Оборачивает харнесс в
отказоустойчивое выполнение (durable execution с восстановлением после
сбоев), чекпоинтинг для сколь угодно долгих пауз с участием человека
(human-in-the-loop), стандартные API для запусков и тредов, встроенные
cron-расписания и вебхуки, управление очередями/приоритетами и надёжный
стриминг.
LangSmith Managed Agents (13:45): Управляемые сервисы — песочницы
(выполнение кода, браузер, файловая система), двухуровневая память
(пользовательская + общая память агента для всех пользователей), событийные
каналы (Slack/Teams) и подключения к инструментам с учётом идентификации.
Оценка и трейсы (15:28): Эвалы для проверки соответствия целям, трейсы с
полной траекторией каждого запуска и LangSmith Engine («агент для инженерии
агентов»), который анализирует сбои и узкие места в трейсах и предлагает
исправления для харнесса.
Управление и идентификация (16:47): Детерминированные ограничения через
LLM-шлюз (контроль расходов и фолбэки моделей), kill switch для мгновенной
остановки, реестр агентов и шлюз инструментов, регулирующий, действует ли
агент от собственного имени или от имени конкретного пользователя.
2. Практическое руководство: как работать с persistent-агентами
Этот раздел расширяет идеи из видео и отвечает на практические вопросы: как
правильно ставить цели, как проектировать и запускать таких агентов и каких
ошибок избегать.
Как правильно ставить цели (Goal vs Task)
Главная ошибка при работе с persistent-агентами — ставить им одноразовые
команды вместо долгосрочной цели с понятными рамками.

Параметр
Одноразовая задача (Task)
Цель persistent-агента (Goal)
Горизонт
Один запуск (секунды/минуты)
Дни, недели, месяцы, множество запусков
Формулировка
«Напиши статью про X»
«Увеличить органический трафик блога на 50% за год»
Критерий завершения
Артефакт сдан
Измеримая метрика достигнута или цикл продолжается
Ответственность агента
Исполнитель конкретного шага
Владелец процесса: выбор шагов, планирование, рефлексия
Контроль человека
Проверка финального результата
Утверждение ключевых решений (HITL) и границ бюджета

Формула хорошей цели для persistent-агента (5 обязательных элементов):

Измеримый результат (Outcome + Metric): не «вести мой YouTube/блог», а
«готовить по 2 черновика сценариев в неделю, удерживая средний CTR выше X%»
или «поддерживать 0 просроченных PR старше 7 дней».
Допустимые действия (Scope & Tools): что агент может делать полностью
автономно (читать почту, искать, создавать черновики, планировать
напоминания), а что требует подтверждения.
Обязательные точки остановки (Human-in-the-loop): отправка сообщений
внешним людям, публикация контента, удаление данных, финансовые транзакции,
изменение прав доступа.
Лимиты ресурсов (Budgets): максимальный расход токенов/денег в день,
частота запусков, максимальное количество попыток при ошибке.
Условия эскалации и стоп-сигналы (Stop & Escalate): в каких случаях агент
обязан остановиться, не угадывать и спросить человека (например,
противоречивые данные, низкая уверенность, повторяющийся сбой API).
Как создавать persistent-агента по шагам (рабочий чек-лист)
Выбор цели: Выбери одну узкую повторяющуюся цель вместо «универсального
ассистента на всё». Начни с одного понятного контура (например: утренний
бриф по задачам и почте, мониторинг конкурентов, еженедельный аудит
репозитория).
Подготовка Seed-памяти (базовый фундамент):
Стиль общения и тон (примеры твоих реальных писем/постов).
Ключевые сущности: проекты, люди, роли, приоритеты, текущие цели.
Жёсткие запреты и правила безопасности (что никогда нельзя делать без
разрешения).
Проектирование файловой/структурированной памяти:
Лучше всего работают читаемые текстовые/Markdown-файлы или
структурированные разделы, разбитые на user memory (твои личные
предпочтения) и agent memory (общие выученные уроки системы).
Разделяй факты, предпочтения, активные проекты и временные гипотезы.
Настройка трёх типов триггеров:
События (event-driven): входящее письмо, вебхук, новый PR, сообщение в
канале.
Жёсткие расписания (cron): регулярные обзоры (ежедневный дайджест в 9:00,
еженедельный отчёт в пятницу).
Самопланирование (self-scheduling): дай агенту инструмент ставить себе
разовые или повторяющиеся напоминания, но обязательно ограничь максимальную
частоту запусков (rate limit).
Добавление слоя надёжности (Runtime):
Чекпоинтинг состояния, чтобы агент мог ждать твоего ответа часы или дни без
потери контекста.
Идемпотентность действий: при перезапуске после сбоя агент не должен
отправлять одно и то же письмо или создавать дубликат задачи.
Асинхронные субагенты: главный агент остаётся отзывчивым в чате, пока
фоновые воркеры делают долгое исследование или сборку данных.
Включение цикла «Dreaming» (самообучение):
Раз в день или раз в неделю запускай отдельный фоновый проход, который
читает логи/трейсы, твои правки и обратную связь.
Он должен формулировать короткие, проверяемые правила («пользователь
предпочитает более официальный тон в письмах партнёрам») и обновлять память
— желательно с возможностью для человека просматривать и откатывать
изменения.
Наблюдаемость и защита (Evals + Governance):
Логируй каждый шаг (трейсы): какие инструменты вызваны, что вернули,
сколько стоил запуск.
Поставь LLM-шлюз с дневным лимитом бюджета и автоматическим переключением
на резервную модель при сбое.
Обязательно предусмотри простой kill switch — одну кнопку или флаг, который
мгновенно останавливает все фоновые запуски и расписания агента.
Типичные ошибки при внедрении (и как их избежать)
Бесконечные циклы и сжигание бюджета: агент сам себе ставит задачи слишком
часто или бесконечно перепроверяет ошибку. Решение: жёсткий лимит шагов на
запуск, лимит бюджета в день, cooldown между самопланируемыми запусками.
Загрязнение памяти («memory drift»): в память попадают временные догадки,
устаревшие факты или галлюцинации, которые портят будущие запуски. Решение:
разделять «факт» и «гипотезу», регулярно ревизовать память, держать её в
читаемом человеком виде.
Слишком ранний полный автопилот: давать агенту право писать клиентам или
менять продакшн с первого дня. Решение: начинать с режима «подготовить
черновик -> человек одобряет» и расширять автономию только после серии
успешных эвалов и трейсов.
Отсутствие чёткой идентичности: когда агент использует общие права без
разграничения «от своего имени» vs «от имени пользователя», возникают риски
утечек в мультипользовательских чатах. Решение: явная привязка разрешений к
пользователю и шлюз инструментов (tool gateway).
Перегруженный контекст: загрузка всех документов, скиллов и истории сразу
ухудшает качество рассуждений. Решение: подгружать скиллы, инструменты
(tool search) и детали памяти только по требованию (on-demand), а старую
историю периодически сжимать.
Простой шаблон технического задания для запуска своего persistent-агента
Роль и главная цель (с метрикой): Person (например: «Ассистент по связям с
клиентами: удерживать время ответа до 15 минут, готовить качественные
черновики»)
Источники правды (где лежит Seed-контекст и документы): File
Триггеры (события / cron / можно ли ставить задачи самому): Вебхуки почты,
cron каждый рабочий день в 9:00, самопланирование с интервалом не чаще 1
раза в 2 часа
Зона автономии (делает сам): Поиск релевантных тикетов, классификация,
подготовка черновиков ответов, агрегация недельной статистики
Зона HITL (всегда спрашивает подтверждение): Отправка любого письма
контрагентам, изменение статуса сделки, удаление записей
Память: Личные стилистические предпочтения в user memory; шаблоны частых
ответов и словарь терминов в agent memory; запуск dreaming каждое
воскресенье в 23:00
Ограничения: Максимум $5 в сутки; лимит 15 шагов на одну итерацию;
немедленный стоп при 3 ошибках API подряд
Метрики оценки: Доля принятых человеком черновиков без существенных правок
(> 80%), отсутствие галлюцинаций по продукту
3. Главы видео (таймкоды)
0:00 — The shift to persistent agents
0:33 — How agents got here
1:41 — Pillar one: goal oriented
2:39 — Pillar two: always on
4:06 — Pillar three: improves over time
6:28 — Pillar four: multiplayer and multi-surface
7:44 — The Deep Agents harness
11:04 — The runtime and the LangSmith agent server
13:45 — Managed agent services
15:28 — Evals and traces in LangSmith
16:47 — Governance and agent identity
18:16 — How it all fits together
4. Полный оригинальный транскрипт видео (с таймкодами)
The shift to persistent agents
[00:00:00] The shift to persistent agents
[00:00:00] the industry is shifting to persistent agents openai just
released their end-of-ear report predicting that organizations will be
powered by persistent agents in 2027
[00:00:10] anthropic just released a white paper explaining how to build
always on agents you actually might already be familiar with persistent
agents personal agents like Muse
[00:00:20] Instinct Dots Grockbot and Claude Duet are all great examples at
Langchain we just wrote a white paper on how to build persistent agents
[00:00:30] so that's what this video is all about let's jump in
How agents got here
[00:00:33] How agents got here
all right so how did we get here back in November of 2022 Chat GPT was
released and that's the product that popularized
[00:00:40] the technology that is LLM and soon after that LM got these tool
calling capabilities and so that allowed models to actually take actions in
[00:00:50] the real world rather than just produce text and so that's
really when we saw the rise of agents being built and then after that there
was the release of reasoning
[00:01:00] models and this really enabled LLM to handle more complex
multi-step tasks and pushed agents in the direction of being able to do
more like real world
[00:01:10] work and then late last year we saw the emergence of coding
agents like Claude Code and Codeex and this really revolutionized how
software engineers
[00:01:20] did their work and then we saw the emergence of tools like
claude co-work that brought similar productivity benefits to other
industries and so now we are
[00:01:30] entering the era of persistent agents you might actually already
be familiar with some persistent agents for example personal agents like
news and instinct are great examples of
[00:01:40] persistent agents
Pillar one: goal oriented
[00:01:41] Pillar one: goal oriented
let's talk a little bit more about the four defining pillars of a
persistent agent the first is that they are goal oriented they work towards
ambitious
[00:01:50] goals that outlast any single run so how is a goal different
than a task well we used to give agents tasks a one-off task might be
something like write this
[00:02:00] article and so the agent would draft content maybe even do a
review pass and then submit this final document to you as completed and a
task represents a
[00:02:10] bounded action right but a goal is different so a goal would be
like grow the blog's readership with a specific metric target of 50% more
readers this
[00:02:20] year and that requires the agent to do a lot more work over a
longer period of time so for any given blog it needs to pick a topic draft
and review that post
[00:02:30] publish that blog reply to readers and so the goal represents
this desired outcome with more of ongoing responsibility for the agent
Pillar two: always on
[00:02:39] Pillar two: always on
the second pillar of a persistent agent is that it's always on it wakes up
and responds to real world events and can even schedule itself to run
rather than just responding
[00:02:50] to a human prompt diving into this in a bit more detail there
are a couple of different types of events that can be used to trigger one
of these always on agents the first is
[00:03:00] real world events so things like a new email in your inbox a new
pull request opened a customer support request coming in so even though the
agent isn't technically
[00:03:10] always on it sort of feels like it is because it's responding to
any important events that are happening in the real world the second is
preset developer schedules
[00:03:20] these are helpful when you have routine jobs that you want
agents to help you with an example for a software engineering agent might
be like a weekly stale PR sweep
[00:03:30] to keep repositories organized and the third and probably most
exciting one is agent set schedules a persistent agent actually has the
power to
[00:03:40] schedule runs for itself which is really the core of what makes
it what we would call proactive for example if I asked the agent that I use
at work
[00:03:50] for a daily brief on all of my customer calls it could schedule
a daily job Monday through Friday at 9:00 a.m to send me that brief in
general this is a really powerful
[00:04:00] pattern because it allows the agent to schedule its own jobs so
that it can complete tasks in service of a goal
Pillar three: improves over time
[00:04:06] Pillar three: improves over time
the third pillar of a persistent agent is that it improves
[00:04:10] over time persistent agents get better by learning from every
past run the primitive that we use to talk about improving over time is
called memory
[00:04:20] so much like humans have this pattern where they go through
experiences and then remember and learn things from them and then can use
that knowledge to enrich their
[00:04:30] future experiences agents have the same pattern so there are a
couple of sources that we can use to improve agent memory i think the most
helpful way to look at this
[00:04:40] is through the context of an actual example so let's say that I
have an executive assistant agent that I would like to help me with
replying to my emails so the first source of
[00:04:50] memory is what I'm going to call a seed and so the idea here is
that you want to set some foundations for important things that the agent
knows you might collect this from existing data
[00:05:00] so for this executive assistant it's important that the agent
understands my contacts in my email the voice that I use when sending
emails and maybe my current work
[00:05:10] and projects and so it can actually review my existing sent
emails to get a better understanding and build that memory foundation that
we call the seed all right so
[00:05:20] let's say a new email comes in the agent proposes a reply to
that email and let's say I actually don't love the reply i don't think it's
formal enough and so I give the agent
[00:05:30] some feedback to please revise the draft it revises accordingly
and then I approve that email to be sent and then let's say the outcome
here is actually pretty good i get a really positive
[00:05:40] reply from this email so even just with this pretty simple agent
interaction there's a lot that it can learn from and improve over time
right so whatever feedback I
[00:05:50] gave the agent about that email I would hope it would remember
for future emails and the fact that we got a positive reply from the email
is a good outcome that we should learn from and
[00:06:00] so the process of distilling these learnings from agent runs and
using that information for future runs is called dreaming and so this is a
like background job that updates
[00:06:10] memory one other thing I'll call out here is this discovery box
in the bottom right hand corner agents can also learn information on the
fly that maybe isn't directly related to the task at hand but
[00:06:20] is beneficial for the memory store and so that information can
also help power the dreaming life cycle
Pillar four: multiplayer and multi-surface
[00:06:28] Pillar four: multiplayer and multi-surface
all right and then the fourth pillar of a persistent agent is that it's
multiplayer
[00:06:30] and multi-urface and what does this really mean it means it can
work inside of the systems that a team already uses so adding a bit more
context here a
[00:06:40] lot of the settings that we do work in are multiplayer think
about your office there's lots of people collaborating in person or think
about a Slack channel in any given thread there's often
[00:06:50] lots of different employees having some conversation and so we
want agents to plug into these settings where work is naturally being done
let's consider on the left here this
[00:07:00] multiplayer Slack thread it's a Slack thread with a couple of
team members discussing a customer's renewal status and so Alice asks about
how much they're using the product
[00:07:10] and the agent gets back with some product usage stats and then
Bob a support engineer asks about their support history and so the agent is
able to serve these different personas in the same
[00:07:20] environment and then persistent agents are also multi-urface so
there's a lot of different places where we do work right slack email custom
apps and we want the agent
[00:07:30] to be able to be accessible in and access all of these it's
important that it has this shared thread state so the agent can have one
source of truth but
[00:07:40] then be available across these surfaces
The Deep Agents harness
[00:07:44] The Deep Agents harness
all right now that you understand the four pillars of a persistent agent
let's talk about how we build one so the first thing you need to build an
[00:07:50] agent is a harness an agent can be defined as a model plus a
harness and the job of a harness is to get the model the right context at
the right time for any
[00:08:00] given task and so there's lots of pieces of the deep agents
harness that contribute to these four pillars of a persistent agent so the
first pillar is that goal orientation that
[00:08:10] we talked about we build in things like summarization and
context offloading into the harness so that the agent can run for
[00:08:20] long periods of time without overflowing that context window
then we also add in features like tool search and support for skills so
that the agent can grab
[00:08:30] the right context and tools at the right time aga
