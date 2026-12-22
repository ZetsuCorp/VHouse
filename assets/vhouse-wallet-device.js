// Run during HTML parsing, before any page can cache the wallet provider.
(() => {
  "use strict";
  const mobile = navigator.userAgentData?.mobile ||
    /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  if (!mobile) return;
  // Same-origin parser-blocking script keeps the first wallet lookup synchronous.
  document.write('<script src="assets/vhouse-mobile-phantom.js"><\/script>');
})();
