document.addEventListener('DOMContentLoaded', () => {
  const logsList = document.getElementById('logs-list');
  const logCount = document.getElementById('log-count');
  const clearBtn = document.getElementById('clearBtn');
  const injectBtn = document.getElementById('injectBtn');
  const payloadInput = document.getElementById('payloadInput');
  const injectStatus = document.getElementById('injectStatus');
  const payloadSelect = document.getElementById('payloadSelect');
  const downloadBtn = document.getElementById('downloadBtn');
  const toggleBtn = document.getElementById('toggleBtn');
  const statusText = document.getElementById('statusText');

  // === Initialize toggle button state ===
  function updateToggleButton() {
    chrome.storage.local.get(['behelitEnabled'], function(result) {
      const enabled = result.behelitEnabled !== false;
      toggleBtn.textContent = enabled ? '🔴 OFF' : '🟢 ON';
      toggleBtn.className = enabled ? 'btn-on' : 'btn-off';
      statusText.textContent = enabled ? 'ENABLED' : 'DISABLED';
      statusText.style.color = enabled ? '#3fb950' : '#f85149';
    });
  }

  // === Listen for storage changes (if status changes from elsewhere) ===
  chrome.storage.onChanged.addListener((changes) => {
    if (changes.behelitEnabled) {
      updateToggleButton();
    }
  });

  // === Toggle Behelit ON/OFF ===
  toggleBtn.addEventListener('click', () => {
    chrome.storage.local.get(['behelitEnabled'], function(result) {
      const current = result.behelitEnabled !== false;
      const newState = !current;
      chrome.storage.local.set({ behelitEnabled: newState }, function() {
        updateToggleButton();
        // Notify all tabs about status change
        chrome.tabs.query({}, function(tabs) {
          for (let tab of tabs) {
            chrome.tabs.sendMessage(tab.id, { 
              type: 'toggleBehelit', 
              enabled: newState 
            }).catch(() => {});
          }
        });
      });
    });
  });

  // === Populate payload dropdown ===
  if (typeof window.BEHELIT_PAYLOADS !== 'undefined' && window.BEHELIT_PAYLOADS.length > 0) {
    window.BEHELIT_PAYLOADS.forEach((p, index) => {
      const option = document.createElement('option');
      option.value = p;
      option.textContent = p.length > 40 ? p.substring(0, 37) + '...' : p;
      payloadSelect.appendChild(option);
    });
    payloadSelect.addEventListener('change', () => {
      payloadInput.value = payloadSelect.value;
    });
    if (window.BEHELIT_PAYLOADS.length > 0) {
      payloadInput.value = window.BEHELIT_PAYLOADS[0];
      payloadSelect.value = window.BEHELIT_PAYLOADS[0];
    }
  } else {
    console.warn('⚠️ Behelit: payloads.js not loaded properly');
  }

  // === Load logs ===
  function loadLogs() {
    chrome.runtime.sendMessage({ type: 'getLogs' }, (response) => {
      const logs = response.logs || [];
      logCount.textContent = `Total logs: ${logs.length}`;

      if (logs.length === 0) {
        logsList.innerHTML = '<div class="empty-msg">No logs recorded yet.</div>';
        return;
      }

      logsList.innerHTML = logs.slice().reverse().map((log, index) => {
        let isVuln = log.type && log.type.includes('VULNERABILITY');
        
        let pocHtml = '';
        if (isVuln) {
          let withParams = log.pocWithParams || log.pocWith || log.poc || '';
          let withoutParams = log.pocWithoutParams || log.pocWithout || '';
          let payload = log.payload || '';
          
          pocHtml = `
            <div class="poc-section">
              ${payload ? `<div class="payload-used">🧪 Payload: <code>${escapeHTML(payload)}</code></div>` : ''}
              ${withParams ? `
                <div class="poc-link">
                  🔗 <strong>With existing params:</strong>
                  <a href="${escapeHTML(withParams)}" target="_blank">${escapeHTML(withParams)}</a>
                </div>
              ` : ''}
              ${withoutParams ? `
                <div class="poc-link">
                  🔗 <strong>Without params:</strong>
                  <a href="${escapeHTML(withoutParams)}" target="_blank">${escapeHTML(withoutParams)}</a>
                </div>
              ` : ''}
            </div>
          `;
        }

        let snippetHtml = log.snippet ? `<div class="snippet">${escapeHTML(log.snippet)}</div>` : '';
        let valueHtml = log.value ? `<div class="log-value">${escapeHTML(log.value)}</div>` : '';

        return `
          <div class="log-item ${isVuln ? 'vuln-item' : ''}">
            <span class="badge ${isVuln ? 'vuln-badge' : ''}">${escapeHTML(log.type)}</span>
            <div class="log-detail">
              <div class="log-url">${escapeHTML(log.url || 'Unknown URL')}</div>
              ${log.sink ? `<div class="log-sink-source">🔴 Sink: ${escapeHTML(log.sink)} | Source: ${escapeHTML(log.source || 'N/A')}</div>` : ''}
              ${log.param ? `<div class="log-extra">Parameter: ${escapeHTML(log.param)}</div>` : ''}
              ${valueHtml}
              ${pocHtml}
              ${snippetHtml}
              <div class="log-time">${new Date(log.timestamp).toLocaleString()}</div>
            </div>
          </div>
        `;
      }).join('');
    });
  }

  // === Download logs ===
  function downloadLogs() {
    chrome.runtime.sendMessage({ type: 'getLogs' }, (response) => {
      const logs = response.logs || [];
      if (logs.length === 0) {
        alert('No logs to download!');
        return;
      }

      const data = {
        exportedAt: new Date().toISOString(),
        totalLogs: logs.length,
        logs: logs,
        extension: 'Behelit v2.0'
      };

      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `behelit-logs-${Date.now()}.json`;
      a.click();
      URL.revokeObjectURL(url);
    });
  }

  // === Utility: Escape HTML ===
  function escapeHTML(str) {
    if (!str) return '';
    return str.replace(/[&<>"]/g, function(m) {
      if (m === '&') return '&amp;';
      if (m === '<') return '&lt;';
      if (m === '>') return '&gt;';
      if (m === '"') return '&quot;';
      return m;
    });
  }

  // === Event Listeners ===
clearBtn.addEventListener('click', () => {
  chrome.storage.local.set({ logs: [] }, () => {
    loadLogs();
    chrome.action.setBadgeText({ text: '' });
    
    // پاک کردن حافظه background
    chrome.runtime.sendMessage({ type: 'clearMemory' });
    
    // ریست کردن حافظه content scripts
    chrome.tabs.query({}, function(tabs) {
      for (let tab of tabs) {
        chrome.tabs.sendMessage(tab.id, { type: 'resetMemory' }).catch(() => {});
      }
    });
  });
});

  downloadBtn.addEventListener('click', downloadLogs);

  injectBtn.addEventListener('click', () => {
    const payload = payloadInput.value.trim();
    if (!payload) {
      injectStatus.textContent = '❌ Please enter a payload!';
      return;
    }

    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      const tabId = tabs[0].id;
      chrome.scripting.executeScript({
        target: { tabId: tabId },
        func: (p) => {
          document.body.innerHTML += p;
          console.log('Behelit: Manual payload injected:', p);
        },
        args: [payload]
      }, () => {
        injectStatus.textContent = '✅ Payload injected! Check logs.';
        setTimeout(loadLogs, 500);
      });
    });
  });

  // === Initial load ===
  updateToggleButton();
  loadLogs();
  setInterval(loadLogs, 3000);
});