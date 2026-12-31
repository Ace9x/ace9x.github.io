(function () {
  function absolute(value) {
    try {
      return new URL(value, window.location.href).href;
    } catch (error) {
      return value;
    }
  }
  const canonical = document.querySelector('link[rel="canonical"]');
  if (canonical && canonical.getAttribute("href")) {
    canonical.setAttribute("href", absolute(canonical.getAttribute("href")));
  }
  document.querySelectorAll('meta[property="og:url"], meta[property="og:image"]').forEach((node) => {
    const value = node.getAttribute("content");
    if (value) node.setAttribute("content", absolute(value));
  });
})();
