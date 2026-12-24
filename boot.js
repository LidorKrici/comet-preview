/* Runs before the first paint: decides whether the 3D journey can run, and backs out if one of its files fails to load. */
(function (d) {
  var calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  d.classList.add("js");
  if (!calm && !d.classList.contains("sub")) d.classList.add("live");
  if (!window.WebGL2RenderingContext) d.classList.remove("live");
  addEventListener("error", function (e) { if (e.target && e.target.tagName === "SCRIPT") d.classList.remove("live"); }, true);
})(document.documentElement);
