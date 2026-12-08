/* Runs in <head>: the ecosystem is light-only, so pin light before first paint
   and drop any stored dark preference left over from older builds. */
(function () {
  try {
    var root = document.documentElement;
    root.setAttribute('data-theme', 'light');
    root.style.colorScheme = 'light';
    root.classList.remove('theme-dark');
    localStorage.removeItem('cosy.theme');
    localStorage.removeItem('cosy_theme');
    localStorage.removeItem('ce-theme');
  } catch (e) {}
})();
