<img src="https://frontend-cdn.perplexity.ai/_agi_assets/marketing/hub/brand/logos/2026-10-21/perplexity-horizontal-lockup-offblack.png" style="height:48px;margin-right:32px"/>

# AgentPark, обновление 23 декабря\*: визуальная доска для мультиагентов, графовые воркфлоу, группы с ролями, зависимостями и проверкой результата . Найди этот гитхаб

Это репозиторий **GShenLin/AgentPark**: [github.com/GShenLin/AgentPark](https://github.com/GShenLin/AgentPark)

Он совпадает с вашим описанием по всем пунктам.

- **Визуальная доска.** AgentPark — визуальное рабочее пространство для агентов. Оно запускается на вашей машине и открывается в браузере. На одной доске можно объединять разные модели и среды выполнения агентов, например Codex и Claude Code.[^1_1]
- **Графовые воркфлоу.** Выходы узлов соединяются со входами, и результаты передаются дальше по цепочке. Есть узлы вроде триггеров, цикла, событий и сохранения файла.[^1_1]
- **Группы с ролями, зависимостями и проверкой.** Если выделить нескольких агентов и нажать **G**, создаётся группа с общей целью, ролями участников и задачами. У задач есть исполнитель, зависимости от других задач, статус и подтверждение проверки.[^1_2][^1_1]

Последняя активность в репозитории была 15 декабря 2026 года. Тогда запускалась сборка релиза ACP-бинарника для тега v0.1.0. Проект также указан в каталоге клиентов Agent Client Protocol, страница которого датирована 23 декабря.[^1_3][^1_4]

Не путайте его с одноимённым коммерческим продуктом AgentPark, который описан как командное пространство с каналами и «корпоративным мозгом». К этому репозиторию он не относится.[^1_5]

<span style="display:none">[^1_10][^1_6][^1_7][^1_8][^1_9]</span>

<div align="center">⁂</div>

[^1_1]: https://github.com/GShenLin/AgentPark

[^1_2]: https://github.com/GShenLin/AgentPark/tree/refs/heads/main

[^1_3]: https://github.com/GShenLin/AgentPark/actions

[^1_4]: https://agentclientprotocol.com/get-started/clients

[^1_5]: https://www.everydev.ai/tools/agentpark/llms.txt

[^1_6]: https://agentclientprotocol.com/get-started/clients.md

[^1_7]: https://arxiv.org/html/2609.17320

[^1_8]: https://www.gappsy.com/tools/agentpark/

[^1_9]: https://github.com/topics/multiagent

[^1_10]: https://github.com/topics/agent-orchestration


---

# ////Форк чатов (Fork) и Git work trees [02:04]

Любой локальный диалог можно «форкнуть», сохранив всю историю до выбранного момента и задав новое направление — исходный чат остается нетронутым [02:22].//// О чем это?

Это фрагмент таймкодов или конспекта видео, скорее всего обзора инструмента для работы с ИИ-агентами. На отметке 02:04 начинается раздел про две связанные возможности.

**Форк чата (Fork).** Это копия диалога с агентом, снятая на выбранном моменте. В копии сохраняется вся история до этого места, и дальше вы ведёте разговор в новом направлении. Исходный чат не меняется. Так можно попробовать другой подход к задаче, не потеряв прежний ход обсуждения и не засоряя его. Это похоже на создание ветки в Git, только для переписки.

**Git worktrees.** Это встроенная возможность Git: у одного репозитория может быть сразу несколько рабочих папок. В каждой открыта своя ветка, а история коммитов общая. В связке с форками это даёт каждому ответвлённому чату или агенту собственную копию кода. Агенты могут параллельно пробовать разные решения и не мешать друг другу правками в файлах. Удачный вариант потом сливают в основную ветку, а остальные выбрасывают.

Заголовок объединяет эти две функции, потому что форк разделяет разговор, а worktree разделяет код. Вместе они позволяют безопасно экспериментировать с несколькими вариантами решения одновременно.

Если названия видео или инструмента вы не знаете, пришлите ссылку или больше текста, и я уточню детали.

---

# Google в anti-gravity разработали это сейчас

Да, в Google Antigravity такая функция есть. Судя по документации, форк чатов и Git worktrees там работают так же, как в вашем фрагменте.

## Форк чата

Форк создаёт из существующего диалога новый независимый разговор. В нём можно проверить другой подход, сравнить две реализации рядом или вернуться к более раннему шагу. Исходная ветка при этом не меняется.[^3_1]

- **В приложении.** Меню Fork Conversation доступно после завершённого хода агента. Баннер «Forked from» открывает сравнение двух веток рядом.[^3_1]
- **В CLI.** Команда `/fork` копирует историю диалога до текущего хода в новую сессию. Вернуться назад можно через `/resume` с ID исходного разговора.[^3_2]
- **Между проектами.** Команда `/fork <project_id>` продолжает копию диалога в другом проекте.[^3_3]


## Git worktrees

Если папка проекта — Git-репозиторий, форк можно сделать в новом worktree. Antigravity создаёт его от текущего коммита и копирует туда незакоммиченные изменения. Исходная папка остаётся нетронутой.[^3_1]

Worktree попадает в копию вместе со всеми правками, в том числе сделанными после форкнутого хода. Файлы к тому моменту он не откатывает.[^3_1]

Обычный форк в CLI клонирует только историю диалога, но не локальный Git-checkout. Поэтому для изоляции файлов нужны ветки Git или stash.[^3_2]

Режим New Worktree Mode создаёт отдельные worktrees для каждой сессии агента, чтобы параллельные агенты не конфликтовали.[^3_3]

## Про слово «сейчас»

Функция не совсем новая. Гайд, который в основном про форки, датирован 25 ноября 2026 года, и там они уже описаны. Свежие релизы Antigravity добавили другое:[^3_4]

- мобильное приложение для Android и iOS, 21 декабря;[^3_5]
- темы оформления и Remote Agents на бесплатном тарифе, версии 2.42–2.43;[^3_6][^3_7]
- Agent View в CLI, 17 декабря.[^3_8]

В журнале изменений самая свежая версия приложения — v2.43.1 от 24 декабря.[^3_9]

<span style="display:none">[^3_10][^3_11][^3_12][^3_13][^3_14][^3_15]</span>

<div align="center">⁂</div>

[^3_1]: https://antigravity.google/docs/fork/

[^3_2]: https://antigravity.google/docs/cli/conversations/

[^3_3]: https://antigravity.google/docs/projects/

[^3_4]: https://flaviocopes.com/antigravity/

[^3_5]: https://antigravity.google/blog/antigravity-mobile/

[^3_6]: https://9to5google.com/2026/12/20/google-antigravity-custom-themes-remote-agents/

[^3_7]: https://antigravity.google/changelog

[^3_8]: https://antigravity.google/blog/

[^3_9]: https://antigravity.google/docs/changelog/

[^3_10]: https://codelabs.developers.google.com/getting-started-google-antigravity

[^3_11]: https://antigravity.google/docs/features/

[^3_12]: https://antigravity.google/

[^3_13]: https://antigravity.google/docs/commands/btw/

[^3_14]: https://antigravity.google/docs/changelog.md

[^3_15]: https://antigravity.google/docs/settings/


---

# Хм но эта крутая штука и что в md фаеле сохраняется?

В Antigravity в md-файлах сохраняются «артефакты» агента. Это не сама переписка, а документы о его работе. Вы могли иметь в виду другое, например файлы AgentPark, но я отвечаю про Antigravity.

## Какие md-файлы создаются

- **`implementation_plan.md`** — технический план изменений. Агент пишет его до правок кода, чтобы вы могли просмотреть и прокомментировать план.[^4_1][^4_2]
- **`task.md`** — чек-лист задач.[^4_3][^4_4]
- **`walkthrough.md`** — итоговый отчёт после выполнения и проверки задачи. В нём описано, что изменилось, что проверялось и какие получились результаты.[^4_5]
- **`proposal.md`** — тоже встречается среди артефактов.[^4_3]

Если вы просите доработки в том же разговоре, агент обновляет существующий `walkthrough.md`, а не создаёт второй файл. Скриншоты и записи экрана агент кладёт в папку артефактов разговора и вставляет в `walkthrough.md` через Markdown-ссылки.[^4_5]

## Где они лежат

У каждого разговора своя папка. По описанию из сторонних источников путь такой: `~/.gemini/antigravity/brain/<conversation-id>/*.md`. Рядом с файлами лежат служебные `.metadata.json` и `.resolved`. Это сохранённая история работы, а не стенограмма диалога. Сама переписка хранится отдельно, в базе разговоров.[^4_6][^4_3]

## Связь с форком

Форк копирует историю диалога, а не локальный Git-checkout. Поэтому md-артефакты, планы и отчёты, помогают понять, что уже сделано в ветке. Файлы проекта изолирует только worktree.[^4_7]

Артефакты можно открыть в боковой панели через карточку Walkthrough или экспортировать в PDF. В CLI они открываются командой `/artifact` или сочетанием Ctrl+R.[^4_8][^4_5]

<span style="display:none">[^4_10][^4_11][^4_12][^4_13][^4_14][^4_15][^4_16][^4_9]</span>

<div align="center">⁂</div>

[^4_1]: https://antigravity.google/docs/implementation-plan.md

[^4_2]: https://github.com/hamodywe/antigravity-mastery-handbook

[^4_3]: https://jazzyalex.github.io/agent-sessions/guides/antigravity-cli-local-history.html

[^4_4]: https://tuts.alexmercedcoder.dev/2026/2026-03-ctx-09-context-management-strategies-for-google-antigravity-a-compl/

[^4_5]: https://antigravity.google/docs/walkthrough/

[^4_6]: https://antigravity.google/docs/cli/conversations.md

[^4_7]: https://antigravity.google/docs/cli/conversations/

[^4_8]: https://antigravity.google/docs/artifacts/

[^4_9]: https://antigravity.google/docs/cli/artifacts/

[^4_10]: https://dev.to/iromin/antigravity-cli-tutorial-series-part-2-conversations-conversations-and-conversations-j39

[^4_11]: https://codelabs.developers.google.com/getting-started-google-antigravity/index.lab.md

[^4_12]: https://www.scribd.com/document/979541556/Antigravity

[^4_13]: https://antigravity.google/llms.txt

[^4_14]: https://raw.githubusercontent.com/tfriedel/antigravity_prompts/main/README.md

[^4_15]: https://antigravity.google/docs/artifacts.md

[^4_16]: https://antigravity.google/docs/fork/


---

# А сложно такое сделать своим агентам такую функцию форк чата в md на гитхаб ?

Нет, это несложно, если делать минимальный вариант. Он занимает от нескольких часов до пары дней, а трудности начинаются только с изоляцией файлов и слиянием результатов.

## Простая схема

1. **История как файл.** Каждый диалог хранится в `conversations/<id>.md` или `.jsonl`. Для каждого хода записываются роль, текст и вызовы инструментов. Для агентов лучше JSONL, а `.md` можно генерировать для чтения человеком.
2. **Форк как копирование.** Берёте первые N ходов, записываете их в новый файл и добавляете в шапку `forked_from: <id>` и `fork_turn: N`. Исходный файл не трогаете.
3. **Хранение в Git.** Каждый форк становится веткой или отдельным файлом с коммитом. Тогда `git diff` и `git log` показывают, чем ветки отличаются. Через GitHub API или `git push` история синхронизируется между устройствами.
```
1. **Изоляция кода.** Для каждого форка делаете `git worktree add ../fork-<id> -b fork/<id>`. Агент работает в своей папке и не конфликтует с другими.
```

1. **Итоговый отчёт.** В конце агент пишет `walkthrough.md`: что сделал, что проверил, какой результат. Это то же, что делает Antigravity.

## Что сложнее

- **Размер контекста.** Длинную историю нужно сжимать или обрезать, иначе форк упрётся в лимит модели.
- **Секреты.** В историях оказываются токены и ключи. Перед пушем на GitHub их нужно вычищать, а репозиторий лучше держать приватным.
- **Откат файлов.** Worktree создаётся от текущего состояния. Чтобы вернуть код на момент форкнутого хода, нужно сохранять хеш коммита в каждом ходе.
- **Слияние веток диалога.** Это нужно редко. Обычно из форка берут итоговый diff и отчёт, а не историю.
- **Конфликты при параллельной записи.** Если два агента пишут в один файл, нужны отдельные файлы или ветки на каждого.

Для AgentPark или любой своей системы начните с трёх вещей: копирование истории до хода N, поле `forked_from` и worktree на форк. Остальное добавляется по мере необходимости.

---

# Покажи пример кода для форка jsonl диалога

Ниже рабочий пример на Python без внешних зависимостей. Он форкает JSONL-диалог на ходе N и при желании создаёт Git worktree.

```python
import json, subprocess, uuid, time
from pathlib import Path

DIR = Path("conversations")


def load(conv_id):
    path = DIR / f"{conv_id}.jsonl"
    with path.open(encoding="utf-8") as f:
        return [json.loads(line) for line in f if line.strip()]


def save(conv_id, records):
    DIR.mkdir(exist_ok=True)
    path = DIR / f"{conv_id}.jsonl"
    with path.open("w", encoding="utf-8") as f:
        for r in records:
            f.write(json.dumps(r, ensure_ascii=False) + "\n")


def fork(src_id, upto_turn, note="", worktree=False, repo="."):
    """Копирует ходы [0..upto_turn] в новый диалог. Исходный не меняется."""
    records = load(src_id)
    header, turns = records[0], records[1:]
    if not 0 <= upto_turn < len(turns):
        raise ValueError(f"turn must be 0..{len(turns) - 1}")

    new_id = uuid.uuid4().hex[:8]
    new_header = {
        "type": "header",
        "id": new_id,
        "forked_from": src_id,
        "fork_turn": upto_turn,
        "created": time.time(),
        "note": note,
    }

    if worktree:
        branch = f"fork/{new_id}"
        path = f"../fork-{new_id}"
        base = turns[upto_turn].get("commit", "HEAD")
        subprocess.run(
            ["git", "-C", repo, "worktree", "add", path, "-b", branch, base],
            check=True,
        )
        new_header.update(branch=branch, worktree=path)

    save(new_id, [new_header] + turns[: upto_turn + 1])
    return new_id


def append(conv_id, role, content, commit=None):
    rec = {"type": "turn", "role": role, "content": content, "ts": time.time()}
    if commit:
        rec["commit"] = commit
    with (DIR / f"{conv_id}.jsonl").open("a", encoding="utf-8") as f:
        f.write(json.dumps(rec, ensure_ascii=False) + "\n")


def to_markdown(conv_id):
    out = []
    for r in load(conv_id):
        if r["type"] == "header":
            out.append(f"# Conversation {r['id']}")
            if "forked_from" in r:
                out.append(f"_Forked from `{r['forked_from']}` at turn {r['fork_turn']}_")
        else:
            out.append(f"\n**{r['role']}**: {r['content']}")
    return "\n".join(out)
```


## Пример использования

```python
save("main", [{"type": "header", "id": "main", "created": time.time()}])
append("main", "user", "Сделай REST API для задач")
append("main", "assistant", "План: FastAPI + SQLite", commit="abc123")
append("main", "user", "Добавь авторизацию через JWT")

new_id = fork("main", upto_turn=1, note="Попробовать Flask", worktree=True)
append(new_id, "user", "Давай лучше на Flask")

print(to_markdown(new_id))
```


## Как это устроено

- **Формат.** Первая строка файла — заголовок с метаданными, дальше идёт по одной записи на ход. Дописывать в конец удобно, и в Git такие файлы дают чистые diff.
- **Неизменность.** Исходный файл только читается, поэтому форк его не меняет.
- **Связь с кодом.** В записи хода можно хранить поле `commit`. Тогда worktree создаётся от коммита того хода, а не от текущего состояния. Это решает проблему отката файлов.
- **Метаданные.** Поля `forked_from` и `fork_turn` позволяют потом построить дерево форков.
- **Синхронизация.** Для GitHub достаточно `git add conversations/ && git commit && git push`. Секреты перед этим стоит вычистить.

Код не проверялся запуском. Для worktree нужен Git-репозиторий с хотя бы одним коммитом, а `abc123` в примере надо заменить на реальный хеш.

---

# Добавить сохранение истории в md формат

Ниже дополнение к предыдущему коду. Оно сохраняет `.md`-копию диалога после каждой записи и при форке. Код не проверялся запуском.

```python
def md_path(conv_id):
    return DIR / f"{conv_id}.md"


def to_markdown(conv_id):
    lines = []
    for r in load(conv_id):
        if r["type"] == "header":
            lines += [
                "---",
                f"id: {r['id']}",
                f"created: {time.strftime('%Y-%m-%d %H:%M:%S', time.localtime(r['created']))}",
            ]
            if "forked_from" in r:
                lines += [
                    f"forked_from: {r['forked_from']}",
                    f"fork_turn: {r['fork_turn']}",
                ]
            if r.get("branch"):
                lines.append(f"branch: {r['branch']}")
            if r.get("note"):
                lines.append(f"note: {r['note']}")
            lines += ["---", "", f"# Диалог {r['id']}", ""]
            if "forked_from" in r:
                lines += [
                    f"> Форк от [`{r['forked_from']}`]({r['forked_from']}.md), ход {r['fork_turn']}",
                    "",
                ]
        else:
            role = "Пользователь" if r["role"] == "user" else "Агент"
            ts = time.strftime("%H:%M:%S", time.localtime(r["ts"]))
            commit = f" · `{r['commit'][:7]}`" if r.get("commit") else ""
            lines += [f"## {role} · {ts}{commit}", "", r["content"], ""]
    return "\n".join(lines)


def export_md(conv_id):
    md_path(conv_id).write_text(to_markdown(conv_id), encoding="utf-8")
    return md_path(conv_id)
```

Теперь надо вызывать экспорт при каждом изменении. Замените две функции на эти версии:

```python
def append(conv_id, role, content, commit=None, sync_md=True):
    rec = {"type": "turn", "role": role, "content": content, "ts": time.time()}
    if commit:
        rec["commit"] = commit
    with (DIR / f"{conv_id}.jsonl").open("a", encoding="utf-8") as f:
        f.write(json.dumps(rec, ensure_ascii=False) + "\n")
    if sync_md:
        export_md(conv_id)


def fork(src_id, upto_turn, note="", worktree=False, repo="."):
    records = load(src_id)
    header, turns = records[0], records[1:]
    if not 0 <= upto_turn < len(turns):
        raise ValueError(f"turn must be 0..{len(turns) - 1}")

    new_id = uuid.uuid4().hex[:8]
    new_header = {
        "type": "header", "id": new_id, "forked_from": src_id,
        "fork_turn": upto_turn, "created": time.time(), "note": note,
    }
    if worktree:
        branch, path = f"fork/{new_id}", f"../fork-{new_id}"
        base = turns[upto_turn].get("commit", "HEAD")
        subprocess.run(
            ["git", "-C", repo, "worktree", "add", path, "-b", branch, base],
            check=True,
        )
        new_header.update(branch=branch, worktree=path)

    save(new_id, [new_header] + turns[: upto_turn + 1])
    export_md(new_id)
    return new_id
```

Для главного диалога после `save("main", ...)` один раз вызовите `export_md("main")`.

## Что получится

Файл `conversations/<id>.md` будет таким:

```markdown
---
id: 3f9a1c2b
created: 2026-12-24 12:18:00
forked_from: main
fork_turn: 1
branch: fork/3f9a1c2b
note: Попробовать Flask
---

# Диалог 3f9a1c2b

> Форк от [`main`](main.md), ход 1

## Пользователь · 12:18:05

Сделай REST API для задач

## Агент · 12:18:09 · `abc123`

План: FastAPI + SQLite
```


## Что учесть

- **Источник правды.** JSONL остаётся основным файлом, а `.md` пересоздаётся из него. Так проще, чем разбирать Markdown обратно.
- **Ссылки.** Форк ссылается на родителя относительной ссылкой, поэтому на GitHub по ней можно перейти между файлами.
- **Разметка в тексте.** Если ответы агента содержат свои заголовки или блоки кода, они вложатся в ваш файл. Для надёжности можно оборачивать содержимое в `<details>` или экранировать заголовки.
- **Коммит.** Добавьте в Git оба файла: `git add conversations/*.jsonl conversations/*.md`. В `.md` на GitHub удобно читать историю, а в `.jsonl` удобно делать diff.

---

# А может есть такой плагин для гпт или гимини приложений ?

Да. Форк в ChatGPT встроен, а экспорт в Markdown для ChatGPT и Gemini делают расширения для браузера. Единого плагина «форк плюс сохранение в md на GitHub» я не нашёл.

## Форк чата

- **ChatGPT.** Функция встроена. Наведите курсор на сообщение, нажмите «More actions» (⋯) и выберите «Branch in new chat». Откроется отдельный разговор с этого места, а оригинал останется. Функция появилась в веб-версии 4 сентября 2025 года. В общих проектах ChatGPT можно ветвить и чужие чаты.[^8_1][^8_2]
- **Gemini.** Встроенного форка в результатах нет. Обходной путь: экспортировать чат и вставить нужную часть в новый разговор.


## Экспорт в Markdown

Это расширения для Chrome из магазина, и все они от сторонних разработчиков.


| Что нужно | Расширение |
| :-- | :-- |
| ChatGPT → GitHub одним нажатием | [ChatGPT Exporter](https://chromewebstore.google.com/detail/chatgpt-exporter/geafjnnpafgniemfjbhennjehaicllhk): коммитит `.md` в выбранный репозиторий [^8_3] |
| ChatGPT с ветками | [thekester/chatgpt-export](https://github.com/thekester/chatgpt-export): экспорт в Markdown, HTML или ZIP, включая ветки и регенерации [^8_4] |
| Gemini → Markdown | [Gemini to Markdown](https://chromewebstore.google.com/detail/gemini-to-markdown/cbeenfaigfdkdeijelochfhhnbmbdokc): весь разговор или отдельные ответы, в том числе отчёты Deep Research [^8_5] |
| Gemini и AI Studio | [SaveChat for Gemini](https://chromewebstore.google.com/detail/savechat-for-gemini-expor/blndbnmpkgfoopgmcejnhdnepfejgipe): Markdown, PDF, JSON, CSV, TXT [^8_6] |
| Gemini в Obsidian или Notion | [Gemini Chat Exporter](https://chromewebstore.google.com/detail/gemini-chat-exporter/jikhdabdpjcmpbidbldhfgojbkgoinfh): рассчитан на заметки и базы знаний [^8_7] |

Для Gemini автоматической отправки на GitHub я не нашёл. Скачанный `.md` придётся класть в репозиторий вручную или скриптом.

## Что учесть

Расширения читают страницу чата и получают доступ к вашим переписке и аккаунту. Перед установкой проверьте отзывы и права. Для приватных чатов безопаснее взять открытый код, как у thekester/chatgpt-export, и репозиторий на GitHub держать приватным.

<span style="display:none">[^8_10][^8_11][^8_12][^8_13][^8_14][^8_15][^8_8][^8_9]</span>

<div align="center">⁂</div>

[^8_1]: https://help.openai.com/en/articles/6825453

[^8_2]: https://help.openai.com/en/articles/10169521-projects-in-chatgpt

[^8_3]: https://chromewebstore.google.com/detail/chatgpt-exporter/geafjnnpafgniemfjbhennjehaicllhk?hl=en

[^8_4]: https://github.com/thekester/chatgpt-export

[^8_5]: https://chromewebstore.google.com/detail/gemini-to-markdown/cbeenfaigfdkdeijelochfhhnbmbdokc

[^8_6]: https://chromewebstore.google.com/detail/savechat-for-gemini-expor/blndbnmpkgfoopgmcejnhdnepfejgipe

[^8_7]: https://chromewebstore.google.com/detail/gemini-chat-exporter/jikhdabdpjcmpbidbldhfgojbkgoinfh

[^8_8]: https://chromewebstore.google.com/detail/export-gemini-to-markdown/jajnnfmgjbkcipcdmdihdgpiokdkojfc

[^8_9]: https://chromewebstore.google.com/detail/gemini-chat-exporter/jeljphodifjgpkcplmjcophjbbnkmmfn

[^8_10]: https://chromewebstore.google.com/detail/export-gemini-chats-to-pd/mnkfcjabmgaogabglcepaoaipgkbmjjg?hl=en

[^8_11]: https://chromewebstore.google.com/detail/chat-export-prompts-for-g/gpeccfjgbdbjajjofjjojljgmkfihaab

[^8_12]: https://chromewebstore.google.com/detail/gemini-exporter-extension/dnkciilpipolijhiljbfcaagdnheheeg

[^8_13]: https://chromewebstore.google.com/detail/gemini-exporter-save-to-m/jdcppmpbkajjiddecmohlhoogafbahhp

[^8_14]: https://chromewebstore.google.com/detail/gemini-exporter-gemini-ch/fggpnllcccjdcoebaobnnmahhikahcoh

[^8_15]: https://chromewebstore.google.com/detail/ai-chat-exporter-gemini-t/jfepajhaapfonhhfjmamediilplchakk

