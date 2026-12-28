# Новогодний квиз «Мой 2026»

Живой семейный квиз: слайды на ТВ, ответы с телефонов.

```bash
npm install
npm run dev        # http://localhost:5173/#/screen
npm run build
npm run contrast   # проверка контраста тем (AA ≥ 4.5:1)
```

Режим «Прогон»: ← → — листать, `T` — таймер, `O` — обзор всех экранов, `F` — полный экран.

Редактор (только в `npm run dev`): http://localhost:5173/#/editor. Сохраняет в `content/private/`, копии прошлых версий — в `content/private/backups/`.

Контент: `content/private/quiz.json` и `content/private/images/`. Эта папка не коммитится, резервную копию делайте сами. На GitHub лежит только `content/demo/`.
