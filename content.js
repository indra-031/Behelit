// ============================================================
//  BEHELIT v2.6 - DOM XSS Detector
//  با فیلتر لاگ‌های تکراری و تست
// ============================================================

console.log('⚔️ Behelit content script loaded!');

// === وضعیت ON/OFF ===
let isEnabled = true;

// === کش برای جلوگیری از لاگ تکراری ===
const sentLogs = new Set();

// === بارگذاری وضعیت ===
function loadState() {
  chrome.storage.local.get(['behelitEnabled'], (result) => {
    isEnabled = result.behelitEnabled !== false;
    console.log(`🔘 Behelit is ${isEnabled ? 'ENABLED' : 'DISABLED'}`);
    if (isEnabled) {
      scanPage();
    }
  });
}

// === ارسال لاگ با جلوگیری از تکراری ===
function sendLog(data) {
  // 1. فیلتر کردن لاگ‌های تست (param-tester)
  if (data.value && data.value.includes('BEHELIT_TEST_MARKER')) return;
  if (data.payload && data.payload.includes('BEHELIT_TEST_MARKER')) return;

  // 2. ساخت کلید یکتا برای جلوگیری از تکراری
  const key = [
    data.type || '',
    data.sink || '',
    data.param || '',
    data.payload || '',
    data.snippet ? data.snippet.substring(0, 50) : ''
  ].join('|');

  if (sentLogs.has(key)) return;
  sentLogs.add(key);

  // 3. ارسال به background
  chrome.runtime.sendMessage({
    type: 'logSink',
    data: {
      ...data,
      url: window.location.href
    }
  });
}

// === Hook کردن Sinkها ===
function setupHooks() {
  // innerHTML
  const innerHTMLDesc = Object.getOwnPropertyDescriptor(Element.prototype, 'innerHTML');
  Object.defineProperty(Element.prototype, 'innerHTML', {
    set: function(value) {
      if (typeof value === 'string' && isEnabled) {
        sendLog({ type: 'innerHTML', element: this.tagName, value: value.substring(0, 100) });
      }
      return innerHTMLDesc.set.call(this, value);
    },
    get: function() { return innerHTMLDesc.get.call(this); }
  });

  // document.write
  const originalWrite = document.write;
  document.write = function(html) {
    if (typeof html === 'string' && isEnabled) {
      sendLog({ type: 'document.write', value: html.substring(0, 100) });
    }
    return originalWrite.call(document, html);
  };

  // eval
  const originalEval = window.eval;
  window.eval = function(code) {
    if (typeof code === 'string' && isEnabled) {
      sendLog({ type: 'eval', value: code.substring(0, 100) });
    }
    return originalEval.call(window, code);
  };

  // setTimeout (string)
  const originalSetTimeout = window.setTimeout;
  window.setTimeout = function(handler, timeout, ...args) {
    if (typeof handler === 'string' && isEnabled) {
      sendLog({ type: 'setTimeout (string)', value: handler.substring(0, 100) });
    }
    return originalSetTimeout.call(this, handler, timeout, ...args);
  };

  // setInterval (string)
  const originalSetInterval = window.setInterval;
  window.setInterval = function(handler, interval, ...args) {
    if (typeof handler === 'string' && isEnabled) {
      sendLog({ type: 'setInterval (string)', value: handler.substring(0, 100) });
    }
    return originalSetInterval.call(this, handler, interval, ...args);
  };

  console.log('⚔️ Behelit hooks installed!');
}

// === دریافت پیلودها ===
function getPayloads() {
  if (typeof window.BEHELIT_PAYLOADS !== 'undefined' && window.BEHELIT_PAYLOADS.length > 0) {
    console.log(`✅ Behelit: Loaded ${window.BEHELIT_PAYLOADS.length} payloads`);
    return window.BEHELIT_PAYLOADS;
  }
  if (typeof BEHELIT_PAYLOADS !== 'undefined' && BEHELIT_PAYLOADS.length > 0) {
    console.log(`✅ Behelit: Loaded ${BEHELIT_PAYLOADS.length} payloads`);
    return BEHELIT_PAYLOADS;
  }
  console.warn('⚠️ Behelit: No payloads found!');
  return ['<img src=x onerror=alert(1)>'];
}

// === اسکن صفحه ===
async function scanPage() {
  if (!isEnabled) {
    console.log('⏸️ Behelit is disabled. Skipping scan.');
    return;
  }

  console.log('🔍 Behelit: Scanning for DOM XSS patterns...');
  
  let allCode = '';
  const scripts = document.scripts;
  
  for (let script of scripts) {
    if (script.src) {
      try {
        const response = await fetch(script.src);
        if (response.ok) {
          const code = await response.text();
          allCode += '\n' + code;
        }
      } catch (e) {
        // ignore
      }
    } else {
      allCode += '\n' + (script.textContent || script.innerText);
    }
  }

  const payloads = getPayloads();
  console.log(`📦 Behelit: ${payloads.length} payloads available`);
  analyzeCode(allCode, payloads);
}

// === تحلیل کد ===
function analyzeCode(code, payloads) {
  let found = 0;

  // الگوی 1: document.write + location.search
  if (/document\.write\s*\(/i.test(code) && /location\.(search|hash|href)/i.test(code)) {
    const param = extractParam(code);
    const payload = getPayloadForContext(code, payloads);
    const pocWith = buildPOC(param, payload, true);
    const pocWithout = buildPOC(param, payload, false);

    sendLog({
      type: '⚠️ VULNERABILITY DETECTED',
      sink: 'document.write',
      source: 'location.search',
      param: param,
      payload: payload,
      pocWithParams: pocWith,
      pocWithoutParams: pocWithout,
      snippet: code.substring(0, 200).trim()
    });
    found++;
    console.log(`🔴 Behelit: Found document.write + location.search (param: ${param})`);
  }

  // الگوی 2: innerHTML/outerHTML + location.search
  if (/(innerHTML|outerHTML)\s*=/i.test(code) && /location\.(search|hash|href)/i.test(code)) {
    const param = extractParam(code);
    const payload = getPayloadForContext(code, payloads);
    const pocWith = buildPOC(param, payload, true);
    const pocWithout = buildPOC(param, payload, false);

    sendLog({
      type: '⚠️ VULNERABILITY DETECTED',
      sink: 'innerHTML/outerHTML',
      source: 'location.search',
      param: param,
      payload: payload,
      pocWithParams: pocWith,
      pocWithoutParams: pocWithout,
      snippet: code.substring(0, 200).trim()
    });
    found++;
    console.log(`🔴 Behelit: Found innerHTML/outerHTML + location.search (param: ${param})`);
  }

  // الگوی 3: eval + location.hash
  if (/eval\s*\(/i.test(code) && /location\.hash/i.test(code)) {
    const param = 'hash';
    const payload = getPayloadForContext(code, payloads);
    const pocWith = buildPOC(param, payload, true);
    const pocWithout = buildPOC(param, payload, false);

    sendLog({
      type: '⚠️ VULNERABILITY DETECTED',
      sink: 'eval',
      source: 'location.hash',
      param: param,
      payload: payload,
      pocWithParams: pocWith,
      pocWithoutParams: pocWithout,
      snippet: code.substring(0, 200).trim()
    });
    found++;
    console.log(`🔴 Behelit: Found eval + location.hash (param: ${param})`);
  }

  // به‌روزرسانی Badge
  chrome.runtime.sendMessage({ type: 'updateBadge', count: found });

  if (found > 0) {
    console.log(`✅ Behelit: Found ${found} DOM XSS vulnerability pattern(s)!`);
  } else {
    console.log('ℹ️ Behelit: No DOM XSS patterns found in this page.');
  }
}

// === استخراج نام پارامتر ===
function extractParam(code) {
  let match = code.match(/\.get\s*\(\s*['"]([^'"]+)['"]\s*\)/i);
  if (match) return match[1];
  
  if (/split\s*\(['"]=[ '"]/i.test(code)) return 'first_param';
  
  match = code.match(/URLSearchParams\s*\([^)]*\)\s*\.get\s*\(\s*['"]([^'"]+)['"]\s*\)/i);
  if (match) return match[1];
  
  return 'unknown_param';
}

// === انتخاب پیلود بر اساس کانتکست ===
function getPayloadForContext(code, payloads) {
  if (!payloads || payloads.length === 0) {
    return '<img src=x onerror=alert(1)>';
  }

  // اگر داخل select/option است
  if (/select|option/i.test(code)) {
    const p = payloads.find(p => typeof p === 'string' && (p.includes('</select>') || p.includes('</option>')));
    if (p) return p;
  }

  // اگر داخل attribute است
  if (/\"\s*\+\s*\w+\s*\+\s*\"/i.test(code)) {
    const p = payloads.find(p => typeof p === 'string' && p.includes('onerror=') && p.includes('"'));
    if (p) return p;
  }

  return payloads[0] || '<img src=x onerror=alert(1)>';
}

// === ساخت POC ===
function buildPOC(param, payload, withExisting) {
  const baseUrl = window.location.href.split('?')[0].split('#')[0];
  
  if (withExisting) {
    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.has(param)) {
      urlParams.set(param, payload);
    } else {
      urlParams.append(param, payload);
    }
    return baseUrl + '?' + urlParams.toString();
  } else {
    return baseUrl + '?' + param + '=' + encodeURIComponent(payload);
  }
}

// === گوش دادن به تغییرات ON/OFF ===
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'toggleBehelit') {
    isEnabled = message.enabled;
    chrome.storage.local.set({ behelitEnabled: isEnabled });
    console.log(`🔘 Behelit ${isEnabled ? 'ENABLED' : 'DISABLED'}`);
    
    if (isEnabled) {
      // پاک کردن کش لاگ‌ها برای اسکن مجدد
      sentLogs.clear();
      setTimeout(scanPage, 500);
    }
    sendResponse({ success: true });
  }
});

// === راه‌اندازی ===
setupHooks();
loadState();