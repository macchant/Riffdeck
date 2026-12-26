// Register after the page's catch-all mock. Keep browser tests fully offline.
module.exports = page => page.route(/\/(styles\/[\w-]+\.css|assets\/fonts\/[\w-]+\.woff2)$/, route => {
  const url = new URL(route.request().url());
  if (!['localhost', '127.0.0.1'].includes(url.hostname)) return route.abort();
  return route.fulfill({path:url.pathname.slice(1)});
});
