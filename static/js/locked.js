(function () {
  const box = document.getElementById('locked'), out = document.getElementById('countdown');
  const target = new Date(box.dataset.opens).getTime();
  function tick() {
    let s = Math.max(0, Math.floor((target - Date.now()) / 1000));
    if (s <= 0) { location.reload(); return; }
    const d = Math.floor(s / 86400); s -= d * 86400;
    const h = Math.floor(s / 3600); s -= h * 3600;
    const m = Math.floor(s / 60);
    out.textContent = (d ? d + (d === 1 ? ' day ' : ' days ') : '') + h + (h === 1 ? ' hour ' : ' hours ') + (d ? '' : m + (m === 1 ? ' minute' : ' minutes'));
  }
  tick(); setInterval(tick, 20000);
})();
