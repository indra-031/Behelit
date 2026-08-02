# Behelit

> **A lightweight Chrome Extension for discovering potential DOM XSS vulnerabilities directly in your browser.**

Behelit is a browser extension designed for security researchers, penetration testers, and bug bounty hunters. It helps identify potential **DOM-based Cross-Site Scripting (DOM XSS)** issues by monitoring user-controlled sources, dangerous sinks, and testing common payloads in real time.

---

## ✨ Features

* 🔍 Detect common DOM XSS sources
* ⚡ Monitor dangerous DOM sinks
* 🧪 Built-in payload testing
* 📌 Parameter discovery and testing
* 🌐 Works on the currently opened webpage
* 🎯 Lightweight and fast
* 🛡️ Designed for Bug Bounty and Web Security Research
* 🚀 No external services required

---

## 📂 Project Structure

```text
Behelit/
├── background.js
├── content.js
├── icons/
├── manifest.json
├── param-tester.js
├── payloads.js
├── popup.css
├── popup.html
└── popup.js
```

---

## 📦 Installation

1. Clone the repository.

```bash
git clone https://github.com/indra-031/Behelit.git
```

2. Open Chrome and navigate to:

```
chrome://extensions
```

3. Enable **Developer Mode**.

4. Click **Load unpacked**.

5. Select the **Behelit** project folder.

The extension is now ready to use.

---

## 🚀 Usage

1. Open any target website.
2. Click the **Behelit** extension icon.
3. Start scanning the current page.
4. Review discovered sources, sinks, and payload results.
5. Investigate potential DOM XSS findings manually.

---

## ⚠️ Disclaimer

Behelit is intended **only for authorized security testing, education, and research**.

Do **NOT** use this tool against systems without explicit permission.

The authors are not responsible for any misuse or damage caused by this software.

---

## 🤝 Contributing

Pull requests, bug reports, feature requests, and security improvements are welcome.

If you have ideas for improving DOM XSS detection, feel free to open an issue or submit a pull request.

---

## 📝 Roadmap

* Dynamic Taint Tracking
* Advanced Source/Sink Correlation
* React / Vue / Angular Support
* SPA Route Detection
* Automatic Payload Mutation
* Execution Confirmation
* DOM Clobbering Detection
* Trusted Types Detection
* JSON Report Export
* DevTools Integration

---

## ⭐ Support

If you find this project useful, consider giving it a ⭐ on GitHub.
