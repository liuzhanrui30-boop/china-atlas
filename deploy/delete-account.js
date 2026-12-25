// A proof is used only for this deletion. Keep it out of URLs, storage and logs.
(() => {
  const byId = id => document.getElementById(id);
  const zh = document.documentElement.lang === 'zh-CN';
  const say = (en, cn) => zh ? cn : en;
  const methods = byId('methods'), google = byId('google-check'), start = byId('google-start');
  const keyForm = byId('key-check'), emailForm = byId('email-check'), codeForm = byId('code-check');
  const confirm = byId('delete-account'), status = byId('status'), warning = byId('subscription'), pass = byId('pass');
  const key = byId('account-code'), email = byId('email'), code = byId('code');
  let proof, challenge, googleClientId, busy = false, inactive = false;
  function show(text, error = false) {
    status.dataset.error = String(error);
    status.textContent = text;
  }
  function retrySignIn() {
    show(say('Couldn’t sign in. Try again.','登录未完成，请重试。'), true);
  }
  function paused() {
    if (proof?.token) return;
    clear();
    googleClientId = undefined;
    // Once Google has loaded, the private key form needs a fresh document.
    methods.hidden = !!window.google;
    google.hidden = !window.google;
    byId('google-button').hidden = start.hidden = emailForm.hidden = true;
    show(say('Sign-in is paused. Contact support to request deletion. Support will handle your request. You can still use your sign-in key.',
      '登录已暂停。请联系支持申请删除账号，客服会处理你的请求。仍可使用登录密钥。'), true);
  }
  function clear() {
    proof = challenge = undefined;
    key.value = email.value = code.value = '';
    confirm.reset();
    codeForm.hidden = confirm.hidden = warning.hidden = pass.hidden = true;
    byId('apple-subscription').hidden = byId('apple-pass').hidden = true;
  }
  window.addEventListener('pagehide', () => {
    inactive = true;
    clear();
  });
  window.addEventListener('pageshow', event => {
    if (event.persisted) window.location.reload();
  });
  byId('cancel').onclick = byId('other-method').onclick = () => {
    clear();
    window.location.reload();
  };
  async function post(data) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    try {
      const res = await fetch(document.body.dataset.api, {
        method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(data),
        credentials:'omit', cache:'no-store', redirect:'error', referrerPolicy:'no-referrer', signal:controller.signal,
      });
      if (res.status === 503) {
        const code = (await res.json().catch(() => null))?.code;
        if (code === 'sign_in_paused' || code === 'sign_in_retry') throw Error(code);
      }
      if (!res.ok) throw Error(String(res.status));
      const result = await res.json();
      if (inactive) throw Error();
      return result;
    } finally {
      clearTimeout(timer);
    }
  }
  async function run(task, deleting = false) {
    if (busy || inactive) return;
    busy = true;
    const controls = document.querySelectorAll('button, input');
    controls.forEach(el => { el.disabled = true; });
    show(deleting ? say('Deleting account…','正在删除账号…') : say('Checking…','正在核实…'));
    try {
      await task();
    } catch (error) {
      if (inactive) return;
      if (error.message === 'sign_in_paused') return paused();
      if (error.message === 'sign_in_retry') return retrySignIn();
      if (error.message === '401' && deleting) {
        clear();
        if (window.google) google.hidden = false;
        else methods.hidden = false;
      }
      if (error.message === '429') show(say('Too many requests. Try again later.','请求过多，请稍后再试。'), true);
      else if (error.message === '401') show(deleting
        ? say('Verification expired. Reload this page and verify again.','验证已过期，请刷新页面后重新验证。')
        : say('Account not verified. Check your sign-in details or request a new code.','账号验证失败，请检查登录信息或重新获取验证码。'), true);
      else show(deleting
        ? say('Deletion could not be confirmed. Check your connection and try again.','无法确认是否已删除。请检查网络后重试。')
        : say('Could not verify your account. Try again or contact support.','无法验证账号，请重试或联系支持。'), true);
    } finally {
      controls.forEach(el => { el.disabled = false; });
      busy = false;
    }
  }
  function submit(form, task, deleting = false) {
    form.addEventListener('submit', event => {
      event.preventDefault();
      if (!form.hidden && form.reportValidity()) return run(task, deleting);
    });
  }
  async function review(credentials) {
    const info = await post({action:'prepareDelete',...credentials});
    if (typeof info?.playMember !== 'boolean') throw Error();
    if (!credentials.token && !/^[a-f0-9]{64}$/.test(info.deletionToken)) throw Error();
    clear();
    proof = credentials.token ? {token:credentials.token} : {deletionToken:info.deletionToken};
    methods.hidden = google.hidden = true;
    warning.hidden = !info.playMember;
    pass.hidden = info.playPass !== true;
    byId('apple-subscription').hidden = info.appleSubscription !== true;
    byId('apple-pass').hidden = info.applePass !== true;
    confirm.hidden = false;
    show('');
    byId('review').focus();
  }
  submit(keyForm, () => {
    const token = key.value;
    key.value = '';
    return review({token});
  });
  submit(emailForm, async () => {
    const address = email.value.trim();
    challenge = undefined;
    code.value = '';
    codeForm.hidden = true;
    const {nonce} = await post({action:'challenge',provider:'email',email:address,language:zh?'zh':'en'});
    if (!/^[a-f0-9]{64}$/.test(nonce)) throw Error();
    challenge = {provider:'email',email:address,nonce};
    codeForm.hidden = false;
    show(say('Check your email. The code lasts 10 minutes.','请查看邮箱，验证码 10 分钟内有效。'));
  });
  email.addEventListener('input', () => {
    challenge = undefined;
    code.value = '';
    codeForm.hidden = true;
  });
  submit(codeForm, () => {
    if (!challenge) throw Error();
    const value = code.value;
    code.value = '';
    return review({...challenge,code:value});
  });
  submit(confirm, async () => {
    if (!proof) throw Error();
    const result = await post({action:'delete',...proof});
    if (result?.deleted !== true) throw Error();
    clear();
    show(say('Account and shared trip deleted. Local trips remain.','已删除账号和你创建的共享行程。本机行程仍保留。'));
    if (result.removeAppleAccess === true) {
      const guide = document.createElement('a');
      guide.href = 'https://support.apple.com/en-us/102571';
      guide.rel = 'noreferrer noopener';
      guide.textContent = say('How to remove Apple access','如何移除 Apple 授权');
      status.append(say(' In Apple Account settings, open Sign in with Apple. If China Atlas is listed, remove it.',
        '在 Apple 账户设置中打开“通过 Apple 登录”。如果列表中有 China Atlas，请将其移除。'), document.createElement('br'), guide);
    }
  }, true);

  // Clear and hide both private inputs before loading the third-party library.
  // Switching back uses a new document without that script.
  start.onclick = () => {
    if (!googleClientId || start.hidden || methods.hidden) return;
    return run(async () => {
      clear();
      methods.hidden = true;
      google.hidden = false;
      const {nonce} = await post({action:'challenge',provider:'google'});
      if (!/^[a-f0-9]{64}$/.test(nonce)) throw Error();
      await new Promise((resolve,reject) => {
        const script = document.createElement('script');
        script.src = 'https://accounts.google.com/gsi/client';
        script.async = true;
        const timer = setTimeout(() => reject(Error()), 15000);
        script.onload = () => { clearTimeout(timer); resolve(); };
        script.onerror = () => { clearTimeout(timer); reject(Error()); };
        document.head.appendChild(script);
      });
      if (inactive) return;
      const id = window.google.accounts.id;
      id.initialize({client_id:googleClientId, nonce, auto_select:false, ux_mode:'popup',
        callback:({credential}) => {
          if (google.hidden || !credential) return;
          return run(() => review({provider:'google',nonce,idToken:credential}));
        }});
      id.renderButton(byId('google-button'),{type:'standard',size:'large',locale:zh?'zh_CN':'en',width:200});
      show('');
    });
  };
  // No configured method, or no connection, leaves key verification and support.
  post({action:'deletionMethods'}).then(info => {
    if (info.signInPaused === true) return paused();
    emailForm.hidden = info.email !== true;
    if (typeof info.googleClientId === 'string' && info.googleClientId.trim()) {
      googleClientId = info.googleClientId;
      start.hidden = false;
    }
  }).catch(error => {
    if (!inactive && !busy && !proof && error.message === 'sign_in_retry') retrySignIn();
  });
})();
