(function () {
  const data = JSON.parse(document.getElementById('ylt-data').textContent).card;
  const host = document.getElementById('card-host');
  const after = document.getElementById('after-open');
  let counted = false;
  const card = YLT.renderCard(host, data, {
    onOpen: function () {
      after.classList.add('show');
      if (!counted) {
        counted = true;
        try { navigator.sendBeacon(host.dataset.openedUrl); } catch (e) { /* the counter is a nicety */ }
      }
    },
  });
  document.getElementById('replay').addEventListener('click', function () {
    after.classList.remove('show');
    card.replay();
  });
})();
