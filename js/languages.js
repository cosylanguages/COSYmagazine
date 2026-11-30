/*
 * Canonical language coverage for COSYmagazine.
 *
 * English, French and Russian are full A0–C2 editions. Italian and Greek run to
 * B2. The remaining languages are the teachers' own A0–A1 / A2 learning track.
 *
 * The browser reads this as window.COSY_LANGUAGES; the build scripts require it.
 */
(function (root, factory) {
  const languages = factory();
  if (typeof module === 'object' && module.exports) module.exports = languages;
  else root.COSY_LANGUAGES = languages;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  return {
    en: { name: 'English', flag: '🇬🇧', levels: 'A0–C2', edition: true },
    fr: { name: 'Français', flag: '🇫🇷', levels: 'A0–C2', edition: true },
    ru: { name: 'Русский', flag: '🇷🇺', levels: 'A0–C2', edition: true },
    it: { name: 'Italiano', flag: '🇮🇹', levels: 'A0–B2', edition: false },
    el: { name: 'Ελληνικά', flag: '🇬🇷', levels: 'A0–B2', edition: false },
    es: { name: 'Español', flag: '🇪🇸', levels: 'A0–A1 / A2', edition: false },
    de: { name: 'Deutsch', flag: '🇩🇪', levels: 'A0–A1 / A2', edition: false },
    pt: { name: 'Português', flag: '🇵🇹', levels: 'A0–A1 / A2', edition: false },
    hy: { name: 'Հայերեն', flag: '🇦🇲', levels: 'A0–A1 / A2', edition: false },
    ka: { name: 'ქართული', flag: '🇬🇪', levels: 'A0–A1 / A2', edition: false },
    tt: { name: 'Татарча', flag: '🌐', levels: 'A0–A1 / A2', edition: false },
    ba: { name: 'Башҡортса', flag: '🌐', levels: 'A0–A1 / A2', edition: false },
    br: { name: 'Brezhoneg', flag: '🌐', levels: 'A0–A1 / A2', edition: false },
    cv: { name: 'Чӑвашла', flag: '🌐', levels: 'A0–A1 / A2', edition: false }
  };
});
