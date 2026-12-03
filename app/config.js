// Ключи Supabase. Оба публичные (anon key защищён политиками RLS).
// Если оставить пустыми — приложение работает в локальном режиме (данные только в этом браузере).
// При деплое через GitHub Actions файл перезаписывается из Repository variables
// SUPABASE_URL и SUPABASE_ANON_KEY, если они заданы.
export const SUPABASE_URL = '';
export const SUPABASE_ANON_KEY = '';
