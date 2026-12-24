(function () {
  'use strict';

  if (document.getElementById('sa-share-root')) return;

  var root = document.createElement('div');
  root.id = 'sa-share-root';
  root.innerHTML =
    '<div id="sa-share-menu" role="group" aria-label="Share this page" aria-hidden="true">' +
      '<button type="button" data-action="native">↗ <span>Share…</span></button>' +
      '<a data-share="whatsapp" target="_blank" rel="noopener noreferrer">🟢 <span>WhatsApp</span></a>' +
      '<a data-share="telegram" target="_blank" rel="noopener noreferrer">✈️ <span>Telegram</span></a>' +
      '<a data-share="facebook" target="_blank" rel="noopener noreferrer">ⓕ <span>Facebook</span></a>' +
      '<button type="button" data-action="copy">🔗 <span>Copy link</span></button>' +
      '<div id="sa-share-status" role="status" aria-live="polite"></div>' +
    '</div>' +
    '<button type="button" id="sa-share-toggle" aria-label="Share this page" aria-expanded="false" aria-controls="sa-share-menu">↗</button>';

  document.body.appendChild(root);

  var toggle = root.querySelector('#sa-share-toggle');
  var menu = root.querySelector('#sa-share-menu');
  var status = root.querySelector('#sa-share-status');
  function getPageData() {
    return { title: document.title, url: window.location.href };
  }

  function refreshShareLinks() {
    var page = getPageData();
    root.querySelector('[data-share="whatsapp"]').href =
      'https://wa.me/?text=' + encodeURIComponent(page.title + ' ' + page.url);
    root.querySelector('[data-share="telegram"]').href =
      'https://t.me/share/url?url=' + encodeURIComponent(page.url) + '&text=' + encodeURIComponent(page.title);
    root.querySelector('[data-share="facebook"]').href =
      'https://www.facebook.com/sharer/sharer.php?u=' + encodeURIComponent(page.url);
    return page;
  }

  function closeMenu() {
    menu.setAttribute('aria-hidden', 'true');
    toggle.setAttribute('aria-expanded', 'false');
  }

  function copyLink() {
    var page = refreshShareLinks();
    function success() { status.textContent = 'Link copied!'; }
    function fallback() {
      var field = document.createElement('textarea');
      field.value = page.url;
      field.setAttribute('readonly', '');
      field.style.position = 'fixed';
      field.style.opacity = '0';
      document.body.appendChild(field);
      field.select();
      var copied = false;
      try { copied = document.execCommand('copy'); } catch (_) {}
      document.body.removeChild(field);
      status.textContent = copied ? 'Link copied!' : 'Copy the page address from your browser.';
    }

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(page.url).then(success, fallback);
    } else {
      fallback();
    }
  }

  toggle.addEventListener('click', function () {
    var opening = menu.getAttribute('aria-hidden') === 'true';
    if (opening) refreshShareLinks();
    menu.setAttribute('aria-hidden', String(!opening));
    toggle.setAttribute('aria-expanded', String(opening));
  });

  root.querySelector('[data-action="copy"]').addEventListener('click', copyLink);
  root.querySelector('[data-action="native"]').addEventListener('click', function () {
    var page = refreshShareLinks();
    if (!navigator.share) { copyLink(); return; }
    navigator.share({ title: page.title, text: page.title, url: page.url }).catch(function (error) {
      if (error && error.name !== 'AbortError') status.textContent = 'Choose another sharing option.';
    });
  });

  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape') closeMenu();
  });
  document.addEventListener('click', function (event) {
    if (!root.contains(event.target)) closeMenu();
  });
})();
