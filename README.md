# Наш бюджет

Планировщик накоплений на двоих: на что копим, успеваем ли к сроку, сколько откладывать в месяц, сколько каждому на личное (пропорционально доходу). План по месяцам, обзор с графиками, калькулятор целей. Работает на телефоне и ПК, синхронизируется через Supabase.

## Как устроено

- `app/` — статический сайт (HTML + CSS + JS, без сборки)
- `.github/workflows/pages.yml` — деплой на GitHub Pages при пуше в `main`
- `supabase/schema.sql` — таблица для общих данных

Все данные лежат одной JSON-записью в таблице `budget`. Изменения сохраняются автоматически и приходят на второе устройство в реальном времени. Копия хранится и в браузере, поэтому без интернета всё открывается.

## Настройка

1. **GitHub Pages:** Settings → Pages → Source: **GitHub Actions**.
2. **Supabase:**
   - создать проект;
   - SQL Editor → выполнить `supabase/schema.sql`;
   - Authentication → Users → Add user: общий email и пароль;
   - Authentication → Sign In / Providers → выключить «Allow new users to sign up».
3. **Ключи:** Settings → Secrets and variables → Actions → вкладка **Variables** → добавить `SUPABASE_URL` и `SUPABASE_ANON_KEY` (Project Settings → API в Supabase). Потом перезапустить workflow (Actions → Deploy to GitHub Pages → Run workflow).
   Вместо этого можно вписать ключи прямо в `app/config.js`.

Без ключей приложение работает в локальном режиме: данные хранятся только в текущем браузере.

## На телефоне

Откройте сайт → «Поделиться» → «На экран Домой» (iOS) или меню → «Добавить на главный экран» (Android). Откроется как приложение.

## Локальный запуск

```bash
cd app && python3 -m http.server 8000
```

## Тесты (Playwright, Python)

```bash
pip install playwright && playwright install chromium
# локальный режим: копия app/ с пустым config.js на :8765
mkdir -p /tmp/t && cp -r app/* /tmp/t && printf "export const SUPABASE_URL = '';\nexport const SUPABASE_ANON_KEY = '';\n" > /tmp/t/config.js
(cd /tmp/t && python3 -m http.server 8765 &) ; (cd app && python3 -m http.server 8766 &)
python3 tests/test_local.py   # функционал, мобилка + ПК
python3 tests/test_cloud.py   # вход, синхронизация, сбой сети (Supabase подменяется)
```
