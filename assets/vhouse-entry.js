/* Require startup on new game entry; preserve navigation within the running game. */
(function(){
  "use strict";
  let startupComplete=false;
  try{startupComplete=sessionStorage.getItem("vhouse_startup_ready_v1")==="yes";}catch{}
  const browserReload=performance.getEntriesByType("navigation")
    .some(entry=>entry.type==="reload");
  let fromGame=false;
  try{
    const from=new URL(document.referrer);
    const directory=new URL("./",location.href);
    fromGame=from.origin===directory.origin&&from.pathname.startsWith(directory.pathname);
  }catch{}
  if(browserReload||!startupComplete||!fromGame)window.location.replace("./startup.html");
})();
