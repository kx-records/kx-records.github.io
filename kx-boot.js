/* KX boot: runs in <head> before first paint. Sets state classes only.
   Everything is failsafed so a broken effect can never hide the site. */
(function () {
  var d = document.documentElement;
  d.classList.add("js");
  var reduce = false;
  try { reduce = matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) {}
  try {
    var p = location.pathname;
    var isHome = p === "/" || /\/index\.html$/.test(p);
    if (!reduce) {
      if (sessionStorage.getItem("kx-nav")) d.classList.add("kx-arriving");
      else if (isHome && !sessionStorage.getItem("kx-booted")) d.classList.add("kx-booting");
    }
    sessionStorage.setItem("kx-booted", "1");
  } catch (e) {}
  // Failsafes: never leave the page covered or invisible.
  setTimeout(function () { d.classList.remove("kx-arriving", "kx-booting"); }, 3500);
  setTimeout(function () { d.classList.add("kx-reveal-all"); }, 5000);
})();
