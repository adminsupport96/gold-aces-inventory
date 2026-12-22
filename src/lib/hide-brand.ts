/** Hide brand (22 Dec 2026): each device remembers its own choice, like dark mode, so a phone handed to a seller does not say Gold Aces. */
export const HIDE_BRAND_KEY = "hide-brand";
/** Run in the page before it is painted. */
export const HIDE_BRAND_SCRIPT = `try{if(localStorage.getItem("${HIDE_BRAND_KEY}"))document.documentElement.dataset.hideBrand=""}catch{}`;
/** A tab's title without the name: "Car Inventory · Gold Aces" is "Car Inventory", and the name alone is "Home". */
export const titleWithoutBrand = (title: string): string => title.replace(/(^|\s*·\s*)Gold Aces$/, "") || "Home";
