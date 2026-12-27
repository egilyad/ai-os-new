# Muse Realtime Avatar and Agent Presence Notes 2026-12-18

**Source email:** описание аватара Muse  
**Date:** 2026-12-18T11:23:57Z  
**Source:** self-sent Gmail archive  
**Status:** historical product/architecture research lead. Product claims, implementation details, and links require primary-source verification before adoption.

---

Обработка заняла 18s

Бро, вот теперь мы добрались до самого интересного! Я нашёл не просто
описание аватара Muse, а официальную техническую публикацию
исследовательской команды Meta, посвящённую технологии Muse Realtime
Avatar. И ещё обнаружил независимый эксперимент человека, который
попробовал создать собственного персонажа для Muse и разобрал механику
анимаций по состояниям.

И знаешь, что самое интересное? Там, похоже, работают две разные технологии
персонажа. Именно их сочетание и создаёт такой сильный эффект.

### 1\. Как устроен персонаж Muse

![Meta’s new Muse AI agent gives investors the warm-'n-fuzzies](
https://images.openai.com/static-rsc-4/aKtYvif3-AxYe8TAyHRpQW7oHmR3l12VCTc87Qj_RledhH4U1rcTyD6mgmJA8oM1exqhsZmEV_GtQv1ljRRQzFaq7hSFdo3SFmLB8cA4zLbuVUNnxpd6BJhZ0EMA9ppZdFri7xWsPSdi0Ey42Zs8-QTyf9iS4PBvdLklOjXwmjdfQLXlj54RNZjOCFPs2Dmp?purpose=fullsize
)

![体验完Meta的Muse，原来这才是我们想要的AI助理 - 股市爆料同學會](
https://images.openai.com/static-rsc-4/xyROwosHXnjzxi5wbJiAHt_mZY-tdvSOuUnMrTFEUVi58hjFy83w0188utowlgagE4kvflOoo1VGX_BdmxyNqf1er6cHQlsT3jhV6gzXU1stGQhcJTAPudjs4prAFapsR-99YnURzMsP1i1zJPZt9hsjOYs1vRMWmjYR7fQCkAsp8hlyrpoBl6dP2RXdDYf7?purpose=fullsize
)

![Meta Muse: KI-Agent bekommt E-Mail-Adresse und Video-Chat | AIToolly](
https://images.openai.com/static-rsc-4/w6NHpxQVEO3tHqMU0mVf2sEqsDeKs8UIT2uvRubIFeSz779KkHjkZTlFdyGw6JaKxr2ZMkfnlHgSJzC4qzeJIhX777bfVz0VVkhnQxx5M9WPkhFKY8YvcM6NpwvLS6XcBUASVf_vMSX50p0cyFV4ImpBHa5IcQ58QKNCKHiU88upA89Gmn5rvITjd7kLyMwM?purpose=fullsize
)

### Система A — персонаж, который живёт внутри рабочего процесса

Это как раз тот эффект, который ты описывал:

* Персонаж сидит за ноутбуком и работает.

* Ожидает выполнения задачи.

* Размышляет или находится в состоянии ожидания.

* Что-то создаёт.

* Ждёт подагентов.

* Отмечает достижение результата.

* Возвращается в обычное состояние.

Независимый эксперимент с Muse обнаружил семь обозначенных ситуаций:

| Состояние | Поведение |
| --------------------- | ----------------------- |
| Default | Основное состояние |
| Working | Работа за ноутбуком |
| Idle | Отдых и ожидание |
| Connecting | Подключение |
| Making something | Создание |
| Waiting for subagents | Ожидание других агентов |
| Milestone reached | Достижение результата |

В эксперименте автор обнаружил, что некоторые состояния используют
одинаковые видеоролики. Поэтому семь состояний не обязательно означают семь
полностью уникальных анимаций. note.com +1

Важная деталь: автор сообщает, что Muse автоматически создаёт видеоварианты
ситуаций на основе одного исходного изображения персонажа.

То есть это не обязательно вручную нарисованная анимация каждого движения.
Генеративная система создаёт поведение персонажа для разных состояний.

### 2\. Вторая технология — Muse Realtime Avatar

![Muse Realtime Avatar: Meta's Research-Only Embodiment Layer](
https://images.openai.com/static-rsc-4/zL6lvTrT07f0jRX-Ajj09BNuZjuR2iE4XoGUz0KIxhoPCFzzsh6Eod34gGaSD5p2kw4Jvs3yyny4uIp8c-XBy2IsEnXap1s9Qv79i69a7Oy0ANjvcnLw3eHy493OJZX2nRxFS6pAdOaznZZGJXaeIJIWf14jbDF6Pn1UKIYx6BQjJVOwkNMGvfO7FprObYyH?purpose=fullsize
)

![Bringing Your Muse to Life | Meta AI Research](
https://images.openai.com/static-rsc-4/2zAn6l5pMghnu59dFJgaW1Gpphn-tnm99nYv8B4Cw7C5vhdGENq3D_o30JuXSCCOO9e_tW5y48pi8kwOanjMSBVoaglHXiYHBXjuGRAUIGIFaoJ2sXYzAicrb4ciqtCeB5PLEIyCsjb5sef8bvIjYizA8iDvWSltKJelqlBiDB9ENf21xe5Nyc2bskoJIjgo?purpose=fullsize
)

![Bringing Your Muse to Life | Meta AI Research](
https://images.openai.com/static-rsc-4/R4H83DruEo83bh9Jb6Ns8nQ0S8djytId2txxeYsi-Q0YFOs9iwIW27xrfWxGvrtWldd7hCc-KgF-WimdWMN9HlDAtLH9J8FRSqfaGr0GJ7SAs1wKYfvzxzWPnDaMtX3Qkvyn7Ywu6flo5siN0-RVmb70OX9wVqnjxfUsu-VHA3_IsPdt5fb2vuQ9WlaqCAM6?purpose=fullsize
)

![De sus nuevas gafas Ray-Ban sin cámaras a un dispositivo con IA que cabe
en el bolsillo: así son los últimos productos de Meta](
https://images.openai.com/static-rsc-4/yCrW9u2Q-U79zKu2-QXYENqKlPVPGo13WzBo_woDODj58YbtwhU0RGhFKUcJJOozblu-GWMel1VoAAkOsu8wr_ATL9tTSrQn4-ieVd2Ak2Lo31UXTFmkN80ZS1LZvon64ukNNhC9mzIpyf4hsk9z2K7f7x7dVfHoz6LoZlkFw5PK2BZsMIQf-Cbq3CaaT2fd?purpose=fullsize
)

![Muse Realtime Avatar: Meta's 870 ms Embodiment Model](
https://images.openai.com/static-rsc-4/HvK28OIyh1d9a36OUV5plgGcpeJiPDpMTyTPXD8DQZv-1z69ROQAgtKLKq6mHvGpuw0bR46ZdJUywSDxd60Ipsfe-NxB80podprs8u2z_s2GkRLuvc2jeyrvWstbL1WQfSfQfUKQp0Df4FZj8zVb2S8xwTc08Lkg3wBf8khWeNeqxwReTykRtPrGgNZRUBCN?purpose=fullsize
)

![Muse Realtime Avatar: Meta's Research-Only Embodiment Layer](
https://images.openai.com/static-rsc-4/1wChQsrKdZkpFxRA5VQP1h_LGrQhb8X7MX1udase_Q1CmqJBVnAmf4M9gdc6OPe13YBsf6-ESKzeKlsRvOlqG7bwJqSBeAcgGPz4GWvWv4uH6GH_Jw-FxAJG_7oPzV6-hIWSRIgtb90WAaR8TpiX_soxbRFAVoU_o0koHfI0-boHVoOh1arNLwviBh0HjK6X?purpose=fullsize
)

Здесь начинается настоящая техническая магия.

Meta разработала отдельную модель, которая генерирует видео персонажа в
реальном времени.

Официальное описание:

[Bringing Your Muse to Life — Meta AI Research, 23 сентября 2026](
https://research.meta.ai/blog/bringing-your-muse-to-life?utm_source=chatgpt.com
)

Архитектура работает следующим образом:

Muse Realtime Voice

Разговорный интеллект и генерация речи

Единый поток речевых токенов VQ

Audio Decoder

Создаёт голос

Diffusion Transformer

Создаёт визуальное поведение

Звук

Видео

Синхронный голос и персонаж

Речь, мимика, движения и жесты

Главная идея: голосовая и визуальная модели получают один и тот же поток
речевых токенов.

Это означает, что персонажу не нужно сначала услышать готовую речь, а потом
отдельно угадывать, как двигать губами.

Он получает информацию о том, что произносится и как именно это
произносится.

Поэтому можно согласовать:

* движения губ;

* выражение лица;

* интенсивность эмоций;

* движения головы;

* жесты и позу.

Meta называет это единым потоковым контуром интеллекта, голоса и
визуального воплощения. research.meta.ai +1

### 3\. Почему анимация выглядит настолько естественно

Здесь несколько важных технических решений.

Первое — это не обычный 3D-риг.

Вместо традиционной схемы «голос → распознавание эмоций → скелетная
анимация → рендеринг» Realtime Avatar использует генеративную видеомодель.

Она непосредственно создаёт последовательность видеокадров.

Второе — память движения.

Модель получает:

* исходное изображение персонажа;

* речевые токены;

* недавние кадры, представленные в виде видео-латентов.

Каждый новый фрагмент видео использует предыдущий как контекст. Благодаря
этому персонаж сохраняет внешность и манеру движений, а не начинает каждый
раз заново.

Третье — непрерывность.

Видео создаётся небольшими последовательными фрагментами. Это позволяет
поддерживать длительную беседу, не генерируя каждый раз всё видео целиком.
research.meta.ai +1

### 4\. Масштаб технологии

### 25

кадров в секунду

Частота видео

### 870 мс

задержка

До первого синхронного ответа после окончания реплики пользователя

### 8

кадров за блок

320 мс воспроизведения

### 60×

сокращение вычислений

120 оценок модели против 2 после дистилляции

Показатели из технической публикации Meta. Производительность на
оборудовании GB200.

research.meta.ai

Это уже не просто анимированный говорящий аватар. Это генерация
видеоповедения в реальном времени.

### 5\. Почему это производит такое сильное впечатление

Мне кажется, здесь Meta попала в очень важную точку продуктового дизайна.

Посмотри на разницу:

![index](
https://images.openai.com/static-rsc-4/Z7vB8lgAX8exlT1HGhSqbS6-rVwXVeGP1l9_J4Any-du-CDqN_-IjYrzkRhwcG2VqKTUuwdOgH5rsgZ-dEz-HVR8y2jlYLz0UQ8wAPZjnqTtjSPnVkNfqahVaPvhl7KIQ2c7sWwYE3sU0_V3hlK9nl2wuoFDk__kIVHcqPaCIcpR87eGgVO0RBFtTQdjeptb?purpose=fullsize
)

Обычный интерфейс

Пользователь видит сообщения, индикатор загрузки и результат.

![Bing Search Testing Chat Button That Reads Chat w/GPT-4 & Copilot](
https://images.openai.com/static-rsc-4/N9ZTiykbStDO59ct8DBHW4sB_a32RLHD4asJfDWyS3aCLEhfO6dY9m8rCanrLrdXbfRjPpUm-DJjNuV4SnPvDnK8ueBzaqkWH-jnmewCewSsq1kGj_HluwsBpMYnOoTOq2eMkB6L810rfv8jnY5DBgY29DloIy0RP7mjDwkH7bu1iC3HCjEqHz9Z8_5OdlAz?purpose=fullsize
)

Интерфейс Muse

Пользователь видит персонажа, который занят определённой деятельностью.

Разница в нескольких вещах.

* Физическое действие вместо индикатора. Не просто крутится кружок загрузки
— персонаж работает за ноутбуком.

* Состояние становится видимым. Можно понять, что происходит, даже не читая
технический журнал.

* Есть непрерывность образа. Один и тот же персонаж присутствует в разных
ситуациях.

* Есть эмоциональная выразительность. Мимика, жесты, движения и голос
создают впечатление присутствия.

* Есть маленькие события. Начало работы, ожидание, завершение, достижение
результата.

Очень интересное наблюдение нашёл в пользовательском обзоре Muse: автор
отмечает, что продукт особенно хорош не обязательно своей максимальной
интеллектуальной мощностью, а тем, насколько приятно организовано
взаимодействие с ним. austery.github.io +1

### 6\. Что я предлагаю перенести в SuperAgents OS

Вот здесь, бро, я вижу отдельное большое направление развития нашей системы.

![איך עסק יכול להיעזר בתהליכי אוטומציה שיווקית ועדיין להישאר אנושי?](
https://images.openai.com/static-rsc-4/dyosZitAlQfiZaFZu7_8HZCMyCirA80GVimId0D29cZnS2aAQ65N4xHH3UtYrtrY2TRC5Sj78vklbowfgE-2-GY8lkOPagcU4whgsxIzpZ3LUVhbyboVsJBC1RWkjto7GKVVXwHbLoBNCYajJANIXGZSsBSBgbOzHPpllgJmWAnbUxbx1dTsoZt4e7kqWfln?purpose=fullsize
)

![How do AI-generated apps compare to apps made by humans? | Manchester
Digital](
https://images.openai.com/static-rsc-4/YjRKAuEQOde77HvKzvKtnqvyWBLFs90McKPXOyaLomiLUWrpl_q7_Ki7f8SP17pvsFXi6O5TgNa9cKargB5gLgJRgUvOqOAqYcrPi1S_Ts0HlmIsgJ-cQb2ZCrxEx2Q_nxcM7ONxSFToLUaV1ZM0HL9ZaHFSW3PmfoEXPjmy_B3cJQy-M6niKS-bD8dCmpKH?purpose=fullsize
)

![45+ Office Wellness Challenges for a Healthier Team in 2026](
https://images.openai.com/static-rsc-4/9jOBzlqC6IeD-XJq26-kABA9ZPPKRROeQ8DiOJNft26hHPMBdy1I-_YgR_9MJG96oCc1R_er7DkK2NnO9HyeNlgvRvij2GV31_D0OEg2q1YbBgW6AZ3DSMGo7GnQ4xkJwEqZiuRKT-38R3vhbNJ9OW1qhmUgbPzr_nul9ALrS-ypNe3Np_VJ-atDvpGZLA4q?purpose=fullsize
)

![Servicios de animación y modelado de personajes 3D en línea | Fiverr](
https://images.openai.com/static-rsc-4/dZt4p4psJYw8wAzEHCcEZIYGa5fJB6XURvNM1G5O9v4lDSWNrQqDHGQoQboeCSVHId4xCmJqztUSCK66CNEtLUblhriCvGVGYx0Ks-ANGHuFMaomUByQ1Odi8Sfj4E3OituqEM9zVjqXI8tHJmKl3jklecoAij1HZq-Nki4uAktI02lroGybtM493xb2BkRE?purpose=fullsize
)

![](
https://images.openai.com/static-rsc-4/XGLLhhUQD-Y3npUeaPdX-iJTkCjwghOasSvy-2-2hFMxo1Cy-jG25kYV5Ln-zSNrJEFJCU2H0_j8SoQLBrY9ij0mRky2ONEqSZHb8-NrBoNlA3zW8DW5z_jK0eOVMOBtsoIcpqY4LLhq6wQI9xKCqPUF67IgjYtIaMqsy6qUjWea8KzzBIliw6xLdIIrySAz?purpose=fullsize
)

![3D Startup Mascot Characters ChatGPT Image Prompt | PromptBase](
https://images.openai.com/static-rsc-4/fJpF_cR9yZKg9Xp_sIPn3sNTUKmff1TA7qhg2njYCIbdT_R5CdTv-SiicpaL98vNj-EZwcdnVQD1h0_mBtydh14PqCVE5C1HEJCnKiLOkzVnmwgTCehw30BM1dEJQWkN-PMe2m-DzpJ9ZCmwtxDcz7FKQb3DmRWuWssRf83OrclKSn4FJ_QbSpKo-qNR2yPj?purpose=fullsize
)

![Eigenproduktionen & Original Content Film | PixelPEC](
https://images.openai.com/static-rsc-4/Yk5WUrMG8m6l2Tjint6SeBCxcy33Ux-JMy69GgszPnMUaaP5ebC7a40D0cy8x4nqRhs0wo0190Vlk888Ah4WgaRACJOngWO_TX9LBp9gOti65k_fheKVSb5VETDjZ2mngd7TRPO8quUV7hNhedHVaFIg9rSJQd5dMEWaCHw54QvTVTtlMZJOA6QGOmbizt11?purpose=fullsize
)

![Watch Boonie Bears: Monster Plan S01:E03 - Bramble's Scentless Situation
/ King Tiki the Gentleman - Free TV Shows | Tubi](
https://images.openai.com/static-rsc-4/MvIHpATObJWfMbgbFo1UQmbuSbIl9x4LB93Jsk85cnn8M3b8GHaX1IReMU4sBrE0uqcVRUx6BwL2dz-9RDyPDNXlnMH3Y6Hi77dQer_ZhX6uJP-iYO-P6o0ow1CHP2yd0CGXZD1elaZLIwvhKaAW4adAzTCs4LtGY0Q2NLVABUbRIrpcSiO2bfwgztjk-PSK?purpose=fullsize
)

![A 3D cartoon character success at work](
https://images.openai.com/static-rsc-4/i2QREpx7-HQdAqTuSwwKKIyJw7E_u-tzSfj384XafoKeSaXYwPoprBcxy5X4a2CS-pFbCxRjVnqZduZI3hqhnnSHAZ-3ahczUEylnzzVZksRpQ69W881OTuqMK0-vWu1fz7SLArJFXCnNDZmRXuYrycGSWiNs-Yvv97cEnhyRmgtHvdu23cDDIlpI1oEJZ9q?purpose=fullsize
)

![Daniel Linard | 3D, CGI, Personagens e IA Dirigida](
https://images.openai.com/static-rsc-4/7IFkk3lUNwpD2PgyEqhcEz4nFwBgC_cD_rwCvfixHkuQW5z3bRS6Sw42EJr6NuEhq6Cc7wEIfEDkr_N4hbCtnsmRt1y1rXZHo4gslAhogEe4Ut5jUgLJ3FARQulO9an9z80dw8-0ZcWi0gIbI5IBJvCyjGIWKoSu5Octj8Qo2DWIWHGpcS_MQ9gcrlarNUhH?purpose=fullsize
)

![Blue Lips Mable Mod for Pokémon Legends: Z-A | Pokemon ZA Mods](
https://images.openai.com/static-rsc-4/TiVaLctT8MC44HhPy3Wsh-j7PXlXQZuvu_9MDYp7F0dvGQjdpR_SX_bcVP1A8Cu8e0H1C2aVhiX7U8z8e5ZLFbsN5nyQmavlLZsuXHfYnpYt6z_A2j-ZtBOomPPjMpoiU-lOJiqYjr4MumoyT96--YmCq-9mIDMQ6b34pifp4MirvMvWMNIsH3BbAuv7wLgE?purpose=fullsize
)

![CGI Animated Short Film HD: "Alike Short Film" by Daniel Martínez Lara &
Rafa Cano Méndez](
https://images.openai.com/static-rsc-4/tL5tbKq-dHduVy6TZKFa0rqrvcT2MQadnh2PchhPs7VBiIT5Xyqqqm8RV3U38xyBVho_zWS4q-OoI9OWA5VedOb8Ay604WJ3iEHC7GS6TpcAW6TZeO53PeUqocgU4Dqt9oraPT5ii0MlfilEmMceEW5M1zsDkZGBr_Vv-phMs-AkM94XyRApuCnashwCh9dP?purpose=fullsize
)

![豆包小编：打造更好的文案创作工具 - 嬴政AI写作网](
https://images.openai.com/static-rsc-4/nXCTaqmqpK1AOahxt0BHzc50H2HofGgdq84HaroQ4O4Hp_nNraxjqMXo5VAnPhp_wzUrfotSqSz9gIIlgXj5cuQqtGwYIK_V0LkvmmyM8w6Qkt3VhClTdzzOBiG9n15DJko97e3tjL8yR3mbuq_8X87R1UBWrsrfghVWfwZ1C_ExHk0qa1rl-4K8_Renj2Ae?purpose=fullsize
)

![Улправда - В лето с призами: «Ростелеком» разыгрывает сотни тысяч наград
и бонусов среди участников мини-игр - 28.07.2025](
https://images.openai.com/static-rsc-4/1KznGwD4tX1NH8zKEXudyU7Lr3Rw6vcQUIgQCa8mLoyYns1rDDmjJkS1KwHCBUO2xv7hKLpluEYF_HOF1TfsZnM13kqTdXXyY6__hdjavzK4v1-KjSw9T47QnUUVfvEIJJIHnW8pzrRBvY7aknM8M9X3AJFWoGIFT7Kj4HrpFaanyxPwSD0z1sE5t2AlU2p3?purpose=fullsize
)

![League of Legends: how to fix the random tab-outs bug?](
https://images.openai.com/static-rsc-4/RQC_GPmgzvtzc7l-48ixORdtWvHfzVXZVhtF8KQUsk7pxjmElTH6I1sqeVKqkrJTos45DL5f9TnrH5uUQfU_lYr5uCxonSys1xLp0zRSB-qG5kbadVBLUHQhxb7GgyTkxUOHeIAKQjVgFDUCqTHZ7K8lbt6FvNiaANWpJ-kWuzO0ZLDZDlCMgPEilje7wObZ?purpose=fullsize
)

Я бы назвал компонент Agent Presence System — система визуального
присутствия сущностей.

И предусмотрел бы три уровня.

| Уровень | Назначение |
| ------------------ |
----------------------------------------------------------------- |
| State Animations | Работа, ожидание, исследование, создание, завершение |
| Realtime Avatar | Голос, мимика, жесты, живой разговор |
| Embodied Workspace | Персонаж в собственной рабочей среде с предметами и
инструментами |

### Как это может выглядеть в нашей ОС

Представь:

* Исследователь начинает изучать GitHub — появляется за рабочим столом.

* Агент-дебатёр вступает в обсуждение — появляется в пространстве дебатов.

* Агент-синтезатор собирает результаты — работает с документами.

* Подагенты выполняют параллельные задачи — каждый имеет собственное
визуальное состояние.

* Ассистент завершает работу — персонаж показывает результат.

И самое интересное: визуальное состояние должно быть связано с настоящими
событиями ОС, а не просто проигрываться случайным образом.

Например:

`mission.started → working`

`agent.waiting → waiting_for_subagents`

`artifact.created → making_something`

`mission.completed → milestone_reached`

`mission.failed → error/recovery`

Это уже связка визуального движка с нашим EventBus, Graph Runtime и Agent
Lifecycle.

### 7\. Что ещё нужно исследовать

Я нашёл ещё один интересный материал — независимый эксперимент по созданию
собственного персонажа Muse с использованием Blender и исходного
изображения. Там исследуются ограничения сохранения пропорций, поз и
внешности при генерации анимаций. note.com +1

Но остаются вопросы:

* Как Meta генерирует именно рабочие анимации с ноутбуком?

* Используются ли отдельные видео для каждого состояния или общий
генеративный движок?

* Как устроено переключение между анимациями?

* Можно ли создавать собственные наборы движений?

* Как обеспечивается постоянство внешности?

* Можно ли привязать движения к реальным событиям и инструментам агента?

* Какие технологии позволяют реализовать подобное на обычном компьютере и
телефоне?

Последний пункт особенно важен: Realtime Avatar Meta — тяжёлая облачная
технология. Анимации состояний, напротив, можно организовать гораздо
экономнее.

### Мой главный вывод

Я бы не ограничивал нашу идею просто красивыми аватарами.

У каждой сущности SuperAgents OS может быть собственный визуальный образ,
рабочее пространство, манера поведения и набор состояний.

Причём можно предусмотреть персонажей от разных технологических семейств:
OpenAI, Anthropic, Gemini и собственных моделей, не смешивая их
идентичности.

И наш главный ассистент тоже должен иметь полноценного персонажа, который
присутствует в ОС не только во время разговора, но и во время работы.

Мне кажется, это достойно отдельного исследования и отдельного компонента
нашей архитектуры.

Следующий шаг я бы сделал такой: подготовил большое техническое задание для
z.ai на исследование Muse Avatar: исходные модели, генерация анимаций,
3D/2D, Diffusion Transformer, управление состояниями, готовые open-source
движки, стоимость, мобильная реализация и интеграция с SuperAgents OS.
Причём отдельно исследовать, как добиться эффекта работающего персонажа
даже без дорогой генерации видео в реальном времени. ❤️
