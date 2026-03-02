(function(){
  // Provide global safe storage helpers and default API_BASE_URL
  function isLocalStorageAvailable(){
    try{
      if(!window || !window.localStorage) return false;
      const ls = window.localStorage;
      ls.setItem('__safe_test__','1'); ls.removeItem('__safe_test__');
      return true;
    }catch(e){
      return false;
    }
  }

  const LS_OK = isLocalStorageAvailable();

  window.safeGet = function(k){
    try{ if(!LS_OK) return null; return localStorage.getItem(k);}catch(e){console.warn('[safeGet]',e);return null}
  };
  window.safeSet = function(k,v){
    try{ if(!LS_OK) return; localStorage.setItem(k,v);}catch(e){console.warn('[safeSet]',e)}
  };
  window.safeRemove = function(k){
    try{ if(!LS_OK) return; localStorage.removeItem(k);}catch(e){console.warn('[safeRemove]',e)}
  };

  // Default API_BASE_URL: prefer server-injected value (/config.js), then API_CONFIG, else use page origin
  (function(){
    // if server already provided API_BASE_URL (via /config.js) we keep it
    if (typeof window.API_BASE_URL !== 'undefined' && window.API_BASE_URL) {
      return;
    }
    try{
      const cfgRaw = window.safeGet ? window.safeGet('API_CONFIG') : null;
      let cfg = {};
      if(cfgRaw){ try{ cfg = JSON.parse(cfgRaw); }catch(e){ cfg = {}; }}
      if(!cfg.API_HOST && !cfg.API_PORT && !cfg.API_SCHEME){
        window.API_BASE_URL = window.location.origin;
      } else {
        const scheme = cfg.API_SCHEME || window.location.protocol.replace(':','') || 'http';
        const host = cfg.API_HOST || window.location.hostname || 'localhost';
        const port = cfg.API_PORT || window.location.port || 3001;
        window.API_BASE_URL = `${scheme}://${host}:${port}`;
      }
    }catch(e){ window.API_BASE_URL = window.location.origin; }
  })();

  // global unhandledrejection logging
  window.addEventListener && window.addEventListener('unhandledrejection', function(ev){
    console.error('[unhandledrejection]', ev.reason);
  });
})();
