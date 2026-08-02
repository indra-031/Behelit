// ============================================================
//  BEHELIT - Parameter Tester (با blob URL)
//  تست پیلودها در iframe با صفحه خالی و بدون لاگ قبلی
// ============================================================

console.log('⚔️ Behelit Parameter Tester started!');

// === Send log to background ===
function sendLog(data) {
  chrome.runtime.sendMessage({
    type: 'logSink',
    data: {
      ...data,
      url: window.location.href
    }
  });
}

// === Get console payloads ===
function getConsolePayloads() {
  if (typeof window.BEHELIT_PAYLOADS_CONSOLE !== 'undefined' && window.BEHELIT_PAYLOADS_CONSOLE.length > 0) {
    console.log(`✅ Behelit: Loaded ${window.BEHELIT_PAYLOADS_CONSOLE.length} console payloads`);
    return window.BEHELIT_PAYLOADS_CONSOLE;
  }
  return ['<img src=x onerror=console.log("BEHELIT_DETECTED")>'];
}

// === Convert console payload to alert for POC ===
function getAlertPayload(consolePayload) {
  if (typeof window.BEHELIT_PAYLOADS_ALERT !== 'undefined') {
    let index = window.BEHELIT_PAYLOADS_CONSOLE.indexOf(consolePayload);
    if (index !== -1 && window.BEHELIT_PAYLOADS_ALERT[index]) {
      return window.BEHELIT_PAYLOADS_ALERT[index];
    }
  }
  return consolePayload.replace(/console\.log\(["']BEHELIT_DETECTED["']\)/g, 'alert("BEHELIT")');
}

// === Extract REAL parameters from URL ===
function extractRealParams() {
  let params = [];
  let urlParams = new URLSearchParams(window.location.search);
  for (let [key] of urlParams) {
    if (/^[a-zA-Z0-9_\-]+$/.test(key)) {
      params.push(key);
    }
  }
  console.log(`🔍 Behelit: Found ${params.length} parameter(s):`, params);
  return params;
}

// === Create blob URL with test page ===
function createTestPage(payload) {
  const html = `
<!DOCTYPE html>
<html>
<head></head>
<body>
  <div id="test"></div>
  <script>
    // Override console.log to detect
    const originalLog = console.log;
    console.log = function(msg) {
      if (typeof msg === 'string' && msg.includes('BEHELIT_DETECTED')) {
        window.parent.postMessage({ type: 'BEHELIT_DETECTED', payload: '${payload}' }, '*');
      }
      originalLog.apply(console, arguments);
    };

    // Test payload
    try {
      // 1. innerHTML
      document.getElementById('test').innerHTML = \`${payload}\`;
    } catch(e) {}
    try {
      // 2. eval
      eval(\`${payload}\`);
    } catch(e) {}
    try {
      // 3. setTimeout
      setTimeout(\`${payload}\`, 10);
    } catch(e) {}
    try {
      // 4. document.write
      document.write(\`${payload}\`);
    } catch(e) {}
    try {
      // 5. createElement
      let script = document.createElement('script');
      script.textContent = \`${payload}\`;
      document.head.appendChild(script);
    } catch(e) {}
  <\/script>
</body>
</html>
  `;
  return URL.createObjectURL(new Blob([html], { type: 'text/html' }));
}

// === Test a single param + payload ===
async function testParamWithPayload(param, payload) {
  return new Promise((resolve) => {
    let iframe = document.createElement('iframe');
    iframe.style.display = 'none';
    iframe.sandbox = 'allow-scripts allow-same-origin';
    document.body.appendChild(iframe);

    let detected = false;
    let detectedPayload = null;

    // Listen for messages from iframe
    const messageHandler = (event) => {
      if (event.data && event.data.type === 'BEHELIT_DETECTED') {
        detected = true;
        detectedPayload = payload;
        console.log(`🔔 Behelit: Detected in iframe! Payload: ${payload.substring(0, 50)}...`);
        window.removeEventListener('message', messageHandler);
        resolve({
          sink: 'console.log',
          payload: getAlertPayload(payload),
          detectedPayload: payload,
          param: param
        });
        iframe.remove();
      }
    };
    window.addEventListener('message', messageHandler);

    // Load test page
    let blobUrl = createTestPage(payload);
    iframe.src = blobUrl;

    // Clean up blob URL after load
    iframe.onload = function() {
      URL.revokeObjectURL(blobUrl);
    };

    // Timeout after 3 seconds
    setTimeout(() => {
      window.removeEventListener('message', messageHandler);
      if (!detected) {
        resolve(null);
      }
      iframe.remove();
    }, 3000);
  });
}

// === Main scan ===
async function scanAllParams() {
  chrome.storage.local.get(['behelitEnabled'], async function(result) {
    const enabled = result.behelitEnabled !== false;
    if (!enabled) {
      console.log('🔘 Behelit Parameter Tester is DISABLED');
      return;
    }
    await runScan();
  });
}

async function runScan() {
  console.log('🚀 Behelit: Starting parameter scan...');

  let params = extractRealParams();
  if (params.length === 0) {
    console.log('ℹ️ No real parameters found. Skipping.');
    chrome.runtime.sendMessage({ type: 'updateBadge', count: 0 });
    return;
  }

  let payloads = getConsolePayloads();
  if (!payloads || payloads.length === 0) {
    console.error('❌ No payloads available!');
    return;
  }

  console.log(`⚡ Testing ${params.length} params × ${payloads.length} payloads...`);

  let found = [];
  let baseUrl = window.location.href.split('?')[0].split('#')[0];

  for (let param of params) {
    let paramVulnerable = false;
    
    for (let payload of payloads) {
      if (paramVulnerable) break;
      
      try {
        let result = await testParamWithPayload(param, payload);
        if (result) {
          let urlParams = new URLSearchParams(window.location.search);
          urlParams.set(param, result.payload);
          
          found.push({
            param: param,
            payload: result.payload,
            detectedPayload: result.detectedPayload,
            sink: result.sink,
            pocWith: baseUrl + '?' + urlParams.toString(),
            pocWithout: baseUrl + '?' + param + '=' + encodeURIComponent(result.payload)
          });
          
          console.log(`🔴 VULNERABLE: ${param} + ${result.payload.substring(0, 50)}...`);
          paramVulnerable = true;
          break;
        }
      } catch(e) {
        // Silent fail
      }
    }
  }

  if (found.length > 0) {
    for (let v of found) {
      sendLog({
        type: '⚠️ VULNERABILITY DETECTED (Parameter Test)',
        sink: v.sink,
        source: 'location.search',
        param: v.param,
        payload: v.payload,
        pocWithParams: v.pocWith,
        pocWithoutParams: v.pocWithout,
        snippet: `Parameter "${v.param}" with payload: ${v.payload.substring(0, 80)}`
      });
    }
    chrome.runtime.sendMessage({ type: 'updateBadge', count: found.length });
    console.log(`✅ Found ${found.length} vulnerable parameter(s)!`);
  } else {
    console.log('ℹ️ No vulnerabilities found in parameters.');
    chrome.runtime.sendMessage({ type: 'updateBadge', count: 0 });
  }
}

// Run
if (document.readyState === 'complete') {
  scanAllParams();
} else {
  window.addEventListener('load', scanAllParams);
}