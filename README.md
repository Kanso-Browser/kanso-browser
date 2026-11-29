<div align="center">
  <table>
    <tr>
      <td width="140" align="center">
        <img src="https://avatars.githubusercontent.com/u/361922042?s=200&v=4" width="120" />
      </td>
      <td>
        <strong>Kanso</strong>
        <br />
        A minimalist desktop web browser for Windows focused on privacy, directness, and low overhead.
        <br /><br />
        <img src="https://img.shields.io/badge/status-alpha-orange?style=flat-square" />
        <img src="https://img.shields.io/badge/platform-Windows-0078D4?style=flat-square&logo=windows" />
        <img src="https://img.shields.io/badge/built_with-Rust_&_Tauri_v2-orange?style=flat-square&logo=rust" />
        <img src="https://img.shields.io/badge/RAM-~266_MB-2ea44f?style=flat-square" />
        <br /><br />
        <a href="https://github.com/Kanso-Browser/kanso-browser/releases/latest">
          <img src="https://img.shields.io/badge/Download-Windows-18181b?style=for-the-badge&logo=windows&logoColor=white" />
        </a>
        <a href="https://github.com/Kanso-Browser/web">
          <img src="https://img.shields.io/badge/Website-Kanso_Web-27272a?style=for-the-badge&logo=astro&logoColor=white" />
        </a>
        <a href="https://github.com/Kanso-Browser/kanso-browser/issues">
          <img src="https://img.shields.io/badge/Support-Issues-27272a?style=for-the-badge&logo=github&logoColor=white" />
        </a>
        <br /><br />
        <sub>Minimal software. Maximum focus.</sub>
      </td>
    </tr>
  </table>
</div>

## How it works

Kanso splits the interface and actual page rendering across native Windows WebView2 instances coordinated by a Rust backend. A React frontend manages the browser chrome, state stores, and IPC calls through `browserApi`, while webviews are positioned and hidden dynamically as tabs change or internal views open.

Internal pages such as `kanso://newtab`, `kanso://history`, `kanso://downloads`, `kanso://bookmarks`, and `kanso://settings` run inside the React app and hide native webviews when active. Address bar input resolves directly to URLs, local hosts, or configured search engines without routing queries through third-party suggestion proxies unless explicitly enabled, and favicons are fetched straight from the site origin when available.

The omnibox suggestions overlay is mounted as a separate Tauri webview identified by label so the overlay bundle stays isolated from the main browser stores and resizes to fit its rows.

## Stack

- **Desktop & native shell:** Rust, Tauri v2, WebView2
- **Frontend:** React, TypeScript, Zustand

## Running locally

Install frontend dependencies and start the Tauri development environment from the repository root:

```bash
npm install
npm run tauri dev

# To build a production bundle:
npm run tauri build
```

Requires Rust, Node.js, and the Microsoft Edge WebView2 runtime on Windows.