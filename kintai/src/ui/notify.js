/* =========================================================
 * ui/notify.js — ブラウザ通知（Notification API）の薄いラッパー
 *
 * 注意: これはアプリを開いている間、端末内で通知を表示する仕組みである。
 * 「アプリを完全に閉じていても届く」本当のプッシュ通知には、VAPID鍵と
 * プッシュ送信用のサーバーが必要（Supabase等のバックエンド導入後に対応）。
 * ========================================================= */

export function notifySupported() {
  return typeof Notification !== 'undefined';
}

export function notifyPermission() {
  return notifySupported() ? Notification.permission : 'unsupported';
}

export async function requestNotifyPermission() {
  if (!notifySupported()) return 'unsupported';
  return Notification.requestPermission();
}

export async function showNotification(title, body, tag) {
  if (!notifySupported() || Notification.permission !== 'granted') return;
  try {
    const reg = navigator.serviceWorker && await navigator.serviceWorker.getRegistration();
    if (reg) {
      reg.showNotification(title, { body, tag, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png' });
    } else {
      new Notification(title, { body, tag, icon: 'icons/icon-192.png' });
    }
  } catch {
    // 通知の表示に失敗しても、打刻等の本来の操作には影響させない
  }
}

/**
 * getMessages() が返す配列を定期的に再評価し、新しく発生したものだけ通知する。
 * 配列の要素は文字列、または重複判定用のキーを本文と分けたい場合は { key, text } を渡せる
 * （例: 同じ文面になり得る申請の通知を、申請IDで区別したい場合など）。
 * 戻り値は setInterval を止めるための解除関数。
 */
export function watchReminders(getMessages, { intervalMs = 30000, title = '勤怠管理システム', tagPrefix = 'kintai' } = {}) {
  const notified = new Set();
  const tick = () => {
    if (notifyPermission() !== 'granted') return;
    for (const m of getMessages()) {
      const key = typeof m === 'string' ? m : m.key;
      const text = typeof m === 'string' ? m : m.text;
      if (notified.has(key)) continue;
      notified.add(key);
      showNotification(title, text, `${tagPrefix}:${key}`);
    }
  };
  tick();
  const id = setInterval(tick, intervalMs);
  return () => clearInterval(id);
}
