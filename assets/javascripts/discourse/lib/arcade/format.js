import I18n from "discourse-i18n";

export function formatScore(score) {
  return Number(score).toLocaleString(I18n.currentBcp47Locale);
}
