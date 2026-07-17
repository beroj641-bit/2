/**
 * app.js
 *
 * Главная логика Telegram Mini App.
 * Отвечает за:
 * - получение telegram_id
 * - запрос статуса заявки
 * - редирект на нужную страницу
 * - отправку анкеты
 *
 * Не содержит бизнес-логики.
 */

/**
 * === НАСТРОЙКА ===
 */
const BASE_API_URL =
  window.__ENV && window.__ENV.API_BASE ? window.__ENV.API_BASE : '/api/gas';

/**
 * Получение Telegram WebApp
 */
function getTelegram() {
  return window.Telegram && window.Telegram.WebApp
    ? window.Telegram.WebApp
    : null;
}

/**
 * Получение telegram_id пользователя
 */
function getTelegramUser() {
  const tg = getTelegram();
  if (!tg) return null;

  return tg.initDataUnsafe && tg.initDataUnsafe.user
    ? tg.initDataUnsafe.user
    : null;
}

/**
 * Получение текущей страницы (blank, pending, accepted и т.д.)
 */
function getCurrentPage() {
  const path = window.location.pathname;
  const file = path.split('/').pop() || '';
  return file.replace('.html', '');
}

/**
 * Редирект на страницу статуса
 */
function redirectToStatus(status) {
  const map = {
    blank: 'blank.html',
    pending: 'pending.html',
    accepted: 'accepted.html',
    rejected: 'rejected.html',
    banned: 'banned.html',
  };

  const target = map[status];
  if (!target) return;

  if (!window.location.pathname.endsWith(target)) {
    window.location.replace(target);
  }
}

/**
 * Запрос статуса заявки у backend
 */
async function fetchStatus(telegramId) {
  const url =
    BASE_API_URL +
    '?action=status&telegram_id=' +
    encodeURIComponent(telegramId) +
    '&t=' +
    Date.now();

  const res = await fetch(url, { method: 'GET', cache: 'no-store' });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    console.error('Status request failed:', res.status, text);
    throw new Error('status_fetch_failed');
  }

  let json;
  try {
    json = await res.json();
  } catch (err) {
    console.error('Status response parse failed:', err);
    throw new Error('status_parse_failed');
  }

  if (json.status !== 'ok') {
    console.error('Status response error:', json);
    throw new Error('status_fetch_failed');
  }

  return json.data.status;
}

/**
 * Отправка анкеты
 */
async function submitApplication(data) {
  const url = BASE_API_URL + '?action=submit';

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify(data),
    cache: 'no-store',
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    console.error('Submit request failed:', res.status, text);
    alert('Ошибка отправки заявки. Попробуйте позже.');
    throw new Error('submit_failed');
  }

  let json;
  try {
    json = await res.json();
  } catch (err) {
    console.error('Submit response parse failed:', err);
    alert('Ошибка отправки заявки. Попробуйте позже.');
    throw new Error('submit_parse_failed');
  }

  if (json.status !== 'ok') {
    console.error('Submit response error:', json);
    alert('Ошибка отправки заявки. Попробуйте позже.');
    throw new Error(json.error || 'submit_failed');
  }

  return json.data.status;
}

/**
 * Инициализация Mini App
 */
async function initApp() {
  const tg = getTelegram();
  if (tg) {
    try {
      tg.ready();
      tg.expand();
    } catch (_) {}
  }

  const user = getTelegramUser();
  if (!user || !user.id) {
    return;
  }

  const telegramId = user.id;
  const currentPage = getCurrentPage();

  // Если не страница анкеты — проверяем статус и редиректим
  if (currentPage !== 'blank') {
    try {
      const status = await fetchStatus(telegramId);
      redirectToStatus(status);
    } catch (err) {
      console.error('Status check failed:', err);
    }
    return;
  }

  // Логика страницы blank (форма)
  const submitBtn = document.querySelector('[data-submit-application]');
  if (!submitBtn) return;

  submitBtn.addEventListener('click', async () => {
    submitBtn.disabled = true;

    try {
      const formData = {};
      document
        .querySelectorAll('input[name], textarea[name]')
        .forEach((el) => {
          if (el.type === 'checkbox') {
            formData[el.name] = el.checked;
          } else {
            formData[el.name] = el.value;
          }
        });

      const payload = {
        telegram_id: telegramId,
        telegram_username: user.username || '',
        ...formData,
      };

      const status = await submitApplication(payload);
      redirectToStatus(status);
    } catch (err) {
      submitBtn.disabled = false;
      console.error(err);
    }
  });
}

/**
 * Старт
 */
document.addEventListener('DOMContentLoaded', initApp);
