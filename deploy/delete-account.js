// The credential is used only by the existing authenticated deletion action.
// Keep it out of links, support messages, logs, browser storage and the DOM after use.
(() => {
  const form = document.getElementById('delete-account');
  const field = document.getElementById('account-code');
  const status = document.getElementById('status');
  const submit = form.querySelector('button');
  const zh = document.documentElement.lang === 'zh-CN';
  const say = (en, cn) => zh ? cn : en;
  function clear() {
    field.value = '';
    form.reset();
  }
  window.addEventListener('pagehide', clear);
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (submit.disabled || !form.reportValidity()) return;
    submit.disabled = true;
    const body = JSON.stringify({action:'delete', token:field.value});
    clear();
    status.dataset.error = 'false';
    status.textContent = say('Deleting account…','正在删除账号…');
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    try {
      const res = await fetch(document.body.dataset.api, {
        method:'POST', headers:{'Content-Type':'application/json'}, body,
        credentials:'omit', cache:'no-store', redirect:'error', referrerPolicy:'no-referrer', signal:controller.signal,
      });
      if (res.status === 401) {
        status.dataset.error = 'true';
        status.textContent = say('Account not found. Check the key or whether the account was already deleted.','找不到账号，请核对密钥或确认账号是否已删除。');
        return;
      }
      if (!res.ok || (await res.json())?.deleted !== true) throw Error();
      form.hidden = true;
      status.textContent = say('Account and owned route deleted. Local trips remain.','已删除账号及本人拥有的云路线。本机行程保留。');
    } catch {
      status.dataset.error = 'true';
      status.textContent = say('Deletion could not be confirmed. Check your connection and try again.','无法确认是否已删除。请检查网络后重试。');
    } finally {
      clearTimeout(timer);
      submit.disabled = false;
    }
  });
})();
