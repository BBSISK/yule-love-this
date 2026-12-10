(function () {
  const box = document.getElementById('agree');
  const targets = document.querySelectorAll('.needs-agree');
  const hidden = document.getElementById('magic-agree');
  function sync() {
    targets.forEach(function (t) {
      t.setAttribute('aria-disabled', box.checked ? 'false' : 'true');
      if (t.tagName === 'BUTTON') t.disabled = !box.checked;
    });
    hidden.value = box.checked ? '1' : '';
  }
  box.addEventListener('change', sync);
  targets.forEach(function (t) {
    t.addEventListener('click', function (e) { if (!box.checked) { e.preventDefault(); box.focus(); } });
  });
  sync();
})();
