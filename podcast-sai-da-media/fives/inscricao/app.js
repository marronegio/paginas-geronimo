(function () {
  'use strict';

  /* =========================================================================
     CONFIGURACAO — e so isto que muda. Ver README.md desta pasta.
     Tudo que tem SUBSTITUIR precisa de valor real antes de subir.
     ========================================================================= */

  // Webhook da inscricao. Uma URL com SUBSTITUIR nao dispara (trava para placeholders).
  var WEBHOOKS = [
    // IGT (n8n): devolve headers CORS, aceita application/json.
    { url: 'https://webhook.igtcoaching.com.br/webhook/8a98947f-a768-4ce5-ab73-3838332777ec', mode: 'cors', ct: 'application/json' }
  ];

  // Pagina "Inscricao recebida!" (pasta obrigado/ ao lado deste arquivo).
  var THANKS_URL = 'obrigado/';

  var COUNTRIES = [
    { code: 'BR', dial: '+55', flag: '🇧🇷' }, { code: 'US', dial: '+1', flag: '🇺🇸' }, { code: 'CA', dial: '+1', flag: '🇨🇦' },
    { code: 'PT', dial: '+351', flag: '🇵🇹' }, { code: 'AR', dial: '+54', flag: '🇦🇷' }, { code: 'CL', dial: '+56', flag: '🇨🇱' },
    { code: 'CO', dial: '+57', flag: '🇨🇴' }, { code: 'PE', dial: '+51', flag: '🇵🇪' }, { code: 'UY', dial: '+598', flag: '🇺🇾' },
    { code: 'PY', dial: '+595', flag: '🇵🇾' }, { code: 'BO', dial: '+591', flag: '🇧🇴' }, { code: 'EC', dial: '+593', flag: '🇪🇨' },
    { code: 'VE', dial: '+58', flag: '🇻🇪' }, { code: 'MX', dial: '+52', flag: '🇲🇽' }, { code: 'ES', dial: '+34', flag: '🇪🇸' },
    { code: 'FR', dial: '+33', flag: '🇫🇷' }, { code: 'DE', dial: '+49', flag: '🇩🇪' }, { code: 'IT', dial: '+39', flag: '🇮🇹' },
    { code: 'GB', dial: '+44', flag: '🇬🇧' }, { code: 'IE', dial: '+353', flag: '🇮🇪' }, { code: 'NL', dial: '+31', flag: '🇳🇱' },
    { code: 'BE', dial: '+32', flag: '🇧🇪' }, { code: 'CH', dial: '+41', flag: '🇨🇭' }, { code: 'AT', dial: '+43', flag: '🇦🇹' },
    { code: 'SE', dial: '+46', flag: '🇸🇪' }, { code: 'NO', dial: '+47', flag: '🇳🇴' }, { code: 'DK', dial: '+45', flag: '🇩🇰' },
    { code: 'PL', dial: '+48', flag: '🇵🇱' }, { code: 'GR', dial: '+30', flag: '🇬🇷' }, { code: 'TR', dial: '+90', flag: '🇹🇷' },
    { code: 'ZA', dial: '+27', flag: '🇿🇦' }, { code: 'AE', dial: '+971', flag: '🇦🇪' }, { code: 'IN', dial: '+91', flag: '🇮🇳' },
    { code: 'CN', dial: '+86', flag: '🇨🇳' }, { code: 'JP', dial: '+81', flag: '🇯🇵' }, { code: 'AU', dial: '+61', flag: '🇦🇺' }
  ];

  /* ========================================================================= */

  var $ = function (sel, ctx) { return (ctx || document).querySelector(sel); };
  var $all = function (sel, ctx) { return Array.prototype.slice.call((ctx || document).querySelectorAll(sel)); };

  function pad(n) { return String(n).padStart(2, '0'); }

  // Mascara (XX) XXXXX-XXXX — so para o Brasil. Reconstruida do zero a cada
  // input, entao backspace, colar e digitar no meio funcionam sem logica de cursor.
  function formatBrPhone(raw) {
    var d = raw.replace(/\D/g, '').slice(0, 11);
    if (d.length === 0) return '';
    if (d.length <= 2) return '(' + d;
    if (d.length <= 7) return '(' + d.slice(0, 2) + ') ' + d.slice(2);
    return '(' + d.slice(0, 2) + ') ' + d.slice(2, 7) + '-' + d.slice(7);
  }

  // Aceita "@perfil", "perfil" ou o link do perfil colado; devolve so o nome.
  function cleanHandle(raw) {
    var v = raw.trim();
    var m = v.match(/instagram\.com\/([^/?#\s]+)/i);
    if (m) v = m[1];
    return v.replace(/^@+/, '').replace(/\s+/g, '');
  }

  // Nenhum parametro da URL pode se perder entre o anuncio e a pagina de obrigado.
  // O snapshot e tirado no carregamento e guardado na sessao: se algum pixel
  // limpar a query string, ou o visitante recarregar a pagina ja sem os
  // parametros, o redirect continua levando o rastreio completo.
  var PARAMS_KEY = 'fives:params';

  var incomingParams = (function () {
    var current = new URLSearchParams(window.location.search);
    var merged = new URLSearchParams(current.toString());
    try {
      new URLSearchParams(sessionStorage.getItem(PARAMS_KEY) || '').forEach(function (value, key) {
        if (!current.has(key)) merged.append(key, value);
      });
      sessionStorage.setItem(PARAMS_KEY, merged.toString());
    } catch (e) {}   // sessionStorage bloqueado: segue so com o que veio na URL
    return merged;
  })();

  function withForwardedParams(baseUrl) {
    try {
      var target = new URL(baseUrl, window.location.href);
      var own = new URLSearchParams(target.search);
      incomingParams.forEach(function (value, key) {
        if (!own.has(key)) target.searchParams.append(key, value);
      });
      return target.toString();
    } catch (e) {
      return baseUrl;   // qualquer erro: segue mesmo assim, nunca trava a inscricao
    }
  }

  var state = { country: 'BR', sent: false };

  // ----- validacao: cada campo com a propria mensagem, logo abaixo dele -----

  function setError(field, errId, msg) {
    var box = document.getElementById(errId);
    if (msg) {
      field.setAttribute('aria-invalid', 'true');
      box.textContent = msg;
      box.hidden = false;
    } else {
      field.removeAttribute('aria-invalid');
      box.textContent = '';
      box.hidden = true;
    }
  }

  var CHECKS = [
    {
      id: 'in-nome', err: 'err-nome',
      test: function (el) { return /\S{2,}\s+\S+/.test(el.value.trim()) ? '' : 'Digite seu nome e sobrenome.'; }
    },
    {
      id: 'in-email', err: 'err-email',
      test: function (el) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(el.value.trim()) ? '' : 'Digite um e-mail válido, como voce@email.com.'; }
    },
    {
      id: 'in-whatsapp', err: 'err-whatsapp',
      test: function (el) {
        var digits = el.value.replace(/\D/g, '');
        if (state.country === 'BR') return digits.length >= 10 ? '' : 'Digite seu WhatsApp com DDD.';
        return digits.length >= 6 ? '' : 'Digite seu WhatsApp completo, com o código de área.';
      }
    },
    {
      id: 'in-instagram', err: 'err-instagram',
      test: function (el) { return /^[A-Za-z0-9._]{1,30}$/.test(cleanHandle(el.value)) ? '' : 'Digite o seu @ do Instagram.'; }
    },
    {
      id: 'in-historia', err: 'err-historia',
      test: function (el) { return el.value.trim().length >= 10 ? '' : 'Conte em poucas linhas sua história com o podcast.'; }
    },
    {
      id: 'in-superfa', err: 'err-superfa',
      test: function (el) { return el.checked ? '' : 'Marque esta confirmação para enviar sua inscrição.'; }
    },
    {
      id: 'in-orlando', err: 'err-orlando',
      test: function (el) { return el.checked ? '' : 'Marque esta confirmação para enviar sua inscrição.'; }
    }
  ];

  function runCheck(c) {
    var el = document.getElementById(c.id);
    var msg = c.test(el);
    setError(el, c.err, msg);
    return msg ? el : null;
  }

  function validate() {
    var firstBad = null;
    CHECKS.forEach(function (c) {
      var bad = runCheck(c);
      if (bad && !firstBad) firstBad = bad;
    });
    if (firstBad) { firstBad.focus(); return false; }
    return true;
  }

  function submitForm() {
    if (state.sent) return;
    if (!validate()) return;

    var form = $('#inscricao');
    var phone = $('#in-whatsapp');
    var digits = phone.value.replace(/\D/g, '');
    var country = COUNTRIES.filter(function (c) { return c.code === state.country; })[0] || COUNTRIES[0];
    var params = incomingParams;   // mesmo snapshot que vai pro obrigado
    var today = new Date();

    var payload = {
      nome: $('#in-nome').value.trim().replace(/\s+/g, ' '),
      email: $('#in-email').value.trim(),
      whatsapp: country.dial + ' ' + phone.value.trim(),
      telefone: country.dial + digits,
      instagram: '@' + cleanHandle($('#in-instagram').value),
      historia: $('#in-historia').value.trim(),
      confirma_superfa: 'sim',
      confirma_orlando: 'sim',
      pagina: form.elements.pagina.value,
      form_name: form.elements.form_name.value,   // de qual pagina veio a inscricao
      utm_campaign: params.get('utm_campaign') || '',
      utm_medium: params.get('utm_medium') || '',
      utm_source: params.get('utm_source') || '',
      utm_content: params.get('utm_content') || '',
      utm_term: params.get('utm_term') || '',
      data: pad(today.getDate()) + '/' + pad(today.getMonth() + 1) + '/' + today.getFullYear()
    };
    var body = JSON.stringify(payload);

    // Fire-and-forget: falha de webhook nunca pode travar a inscricao.
    // keepalive:true e ESSENCIAL — sem ele o redirect abaixo cancela a request.
    WEBHOOKS.forEach(function (wh) {
      if (wh.url.indexOf('SUBSTITUIR') !== -1) return;
      try {
        fetch(wh.url, { method: 'POST', mode: wh.mode, headers: { 'Content-Type': wh.ct }, body: body, keepalive: true }).catch(function () {});
      } catch (e) {}
    });

    state.sent = true;
    var btn = $('.fs-form__submit');
    btn.disabled = true;
    $('.fs-btn__label', btn).textContent = 'Enviando sua inscrição…';
    window.location.href = withForwardedParams(THANKS_URL);
  }

  // ----- popup (<dialog>: Esc, foco preso e fundo inerte vem do navegador) -----

  var dialog = $('#popup');

  function openForm() {
    if (dialog.open) return;
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.setAttribute('open', '');
    dialog.scrollTop = 0;
    // No computador o cursor ja vai pro nome; no celular nao abre o teclado sozinho.
    if (window.matchMedia('(pointer: fine)').matches) $('#in-nome').focus();
  }

  function closeForm() {
    if (typeof dialog.close === 'function') dialog.close();
    else dialog.removeAttribute('open');
  }

  // ----- init -----
  function init() {
    // seletor de DDI — Brasil sempre primeiro (e o default)
    var sel = $('#in-ddi');
    sel.innerHTML = '';
    COUNTRIES.forEach(function (c) {
      var o = document.createElement('option');
      o.value = c.code;
      o.textContent = c.flag + ' ' + c.dial;   // "🇧🇷 +55"
      sel.appendChild(o);
    });
    sel.value = 'BR';

    var phone = $('#in-whatsapp');
    sel.addEventListener('change', function () {
      state.country = sel.value;
      phone.value = '';                                                    // mascara antiga nao vale mais
      phone.placeholder = sel.value === 'BR' ? '(00) 00000-0000' : 'Número com código de área';
      setError(phone, 'err-whatsapp', '');
    });
    phone.addEventListener('input', function () {
      if (state.country === 'BR') phone.value = formatBrPhone(phone.value); // fora do BR: entrada livre
    });

    // Quem ja errou um campo ve a mensagem sumir assim que corrige.
    CHECKS.forEach(function (c) {
      var el = document.getElementById(c.id);
      el.addEventListener(el.type === 'checkbox' ? 'change' : 'input', function () {
        if (el.getAttribute('aria-invalid') === 'true') runCheck(c);
      });
    });

    $all('[data-open]').forEach(function (el) { el.addEventListener('click', openForm); });
    $all('[data-close]').forEach(function (el) { el.addEventListener('click', closeForm); });
    // clique no fundo escuro fecha (o clique cai no proprio <dialog>, fora da caixa)
    dialog.addEventListener('click', function (ev) { if (ev.target === dialog) closeForm(); });

    // Link direto pro formulario: .../inscricao/#inscrever abre o popup.
    if (window.location.hash === '#inscrever') openForm();

    $('#inscricao').addEventListener('submit', function (ev) { ev.preventDefault(); submitForm(); });

    // Voltar do obrigado pelo botao do navegador (bfcache) nao pode deixar o form travado.
    var btn = $('.fs-form__submit');
    var label = $('.fs-btn__label', btn).textContent;
    window.addEventListener('pageshow', function (ev) {
      if (!ev.persisted) return;
      state.sent = false;
      btn.disabled = false;
      $('.fs-btn__label', btn).textContent = label;
    });

    // CTA fixo do celular: aparece sempre que o botao do topo esta fora da tela
    // (antes de chegar nele e depois de passar), entao sempre ha um botao a vista.
    var sticky = $('#sticky');
    var heroCta = $('#hero-cta');
    if (sticky && heroCta && 'IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        sticky.classList.toggle('is-on', !entries[0].isIntersecting);
      }).observe(heroCta);
    }
  }

  if (document.readyState !== 'loading') init();
  else document.addEventListener('DOMContentLoaded', init);
})();
