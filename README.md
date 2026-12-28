# Новогодний квиз «Мой 2026»

Живой семейный квиз: слайды на ТВ, ответы с телефонов.

```bash
npm install
npm run dev        # http://localhost:5173/#/screen
npm test           # подсчёт баллов
npm run build
npm run contrast   # проверка контраста тем (AA ≥ 4.5:1)
```

Режим «Прогон» (`#/rehearsal`): ← → — листать, `T` — таймер, `O` — обзор всех экранов, `F` — полный экран.

Редактор (только в `npm run dev`): http://localhost:5173/#/editor. Сохраняет в `content/private/`, копии прошлых версий — в `content/private/backups/`.

Контент: `content/private/quiz.json` и `content/private/images/`. Эта папка не коммитится, резервную копию делайте сами. На GitHub лежит только `content/demo/`.

## Игра

- Экран на ТВ: `npm run dev` на ноутбуке → http://localhost:5173/#/screen (PIN, «Начать»). ← → листают, `F` — полный экран.
- Пульт: https://matbeyka2003.github.io/ny-quiz/#/host — код комнаты и PIN. Ноутбук должен быть включён всю игру.
- Гости: QR на экране (`#/play`).
- Репетиция с несколькими игроками в одном браузере: `#/play?room=1234&as=1`, `&as=2`, …
- Правила базы: содержимое `database.rules.json` вставить в Firebase → Realtime Database → Rules → Publish.
