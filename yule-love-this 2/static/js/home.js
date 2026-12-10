(function () {
  const data = JSON.parse(document.getElementById('ylt-data').textContent);
  const card = YLT.renderCard(document.getElementById('demo-card'), data.demo);
  // Show, don't tell: the demo card opens itself a moment after the page loads.
  setTimeout(function () { card.open(); }, 1100);
})();
