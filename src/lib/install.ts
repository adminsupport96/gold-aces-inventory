/** Run in the page before anything else: the browser says once, early, that the app can be installed; it is kept until someone presses Install app. */
export const INSTALL_SCRIPT = `addEventListener("beforeinstallprompt",function(e){e.preventDefault();window.installPrompt=e;dispatchEvent(new Event("installable"))});addEventListener("appinstalled",function(){window.installPrompt=null;dispatchEvent(new Event("installable"))})`;

/** How to add the app to the home screen by hand, where the browser offers no button (every iPhone, some Android browsers). */
export const installSteps = (userAgent: string, touchPoints = 0): string[] =>
  /iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && touchPoints > 1)
    ? ["Open this page in Safari.", "Tap Share.", "Tap Add to Home Screen, then Add."]
    : ["Open this page in Chrome.", "Tap the ⋮ menu.", "Tap Add to Home screen, then Install."];
