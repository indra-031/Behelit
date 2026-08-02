// ============================================================
//  BEHELIT - Background Service Worker
//  با جلوگیری از لاگ تکراری (حافظه دائمی)
// ============================================================

// === کش برای جلوگیری از لاگ تکراری (دائمی) ===
const sentLogs = new Set();
const MAX_LOG_ENTRIES = 1000; // حداکثر تعداد کلیدهای ذخیره شده

// === گوش دادن به پیام‌ها ===
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  // === دریافت و ذخیره لاگ ===
  if (message.type === 'logSink') {
    const logData = message.data;
    
    // ساخت کلید یکتا برای تشخیص تکراری
    const key = [
      logData.type || '',
      logData.sink || '',
      logData.param || '',
      logData.payload || '',
      logData.url || '',
      logData.snippet ? logData.snippet.substring(0, 30) : ''
    ].join('|');

    // اگر کلید قبلاً ارسال شده بود، نادیده بگیر
    if (sentLogs.has(key)) {
      console.log(`⏭️ Behelit: Skipping duplicate log for ${logData.param || 'unknown'}`);
      return; // لاگ ارسال نشه
    }

    // اضافه کردن به کش
    sentLogs.add(key);
    
    // اگر کش زیاد شد، قدیمی‌ها رو پاک کن
    if (sentLogs.size > MAX_LOG_ENTRIES) {
      const iterator = sentLogs.values();
      for (let i = 0; i < sentLogs.size - MAX_LOG_ENTRIES; i++) {
        sentLogs.delete(iterator.next().value);
      }
    }

    // ذخیره در storage
    chrome.storage.local.get(['logs'], (result) => {
      let logs = result.logs || [];
      if (logs.length > 500) logs.shift(); // حداکثر ۵۰۰ لاگ
      
      logs.push({
        ...logData,
        timestamp: new Date().toISOString(),
        sender: sender.tab ? sender.tab.id : null
      });
      
      chrome.storage.local.set({ logs: logs });
    });
    return;
  }

  // === دریافت لاگ‌ها برای پاپ‌آپ ===
  if (message.type === 'getLogs') {
    chrome.storage.local.get(['logs'], (result) => {
      sendResponse({ logs: result.logs || [] });
    });
    return true; // برای پاسخ غیرهمزمان
  }

  // === به‌روزرسانی Badge ===
  if (message.type === 'updateBadge') {
    const count = message.count || 0;
    chrome.action.setBadgeText({ text: count > 0 ? String(count) : '' });
    chrome.action.setBadgeBackgroundColor({ color: '#ff0000' });
    return;
  }

  // === پاک کردن حافظه (وقتی Clear Logs می‌زنی) ===
  if (message.type === 'clearMemory') {
    sentLogs.clear();
    console.log('🧹 Behelit: Memory cleared');
    return;
  }
});

// === وقتی اکستنشن نصب یا آپدیت میشه ===
chrome.runtime.onInstalled.addListener(() => {
  console.log('⚔️ Behelit installed/updated');
  sentLogs.clear(); // پاک کردن کش
});