# Stzh·video agent assistant

**One workspace for creative briefs, AI conversations and production tracking.**

[简体中文](README.zh-CN.md) · **Version 1.40** · [Historical release and acceptance notes](docs/releases/v1.40.en.md)

Stzh brings creative briefs, reference files, project memory and production results together for short-video creators. The `fms688/v1.40` branch includes four agent appearances, orbit rings that follow the conversation, a pinnable parameter drawer and improved workflow recovery. [Update and verification notes](更新md/2026-12-16-01-工坊与工作流同步复测.md)

![October 2026 preview of the 1.40 workspace](docs/releases/images/v1.40/current-web/welcome.jpg)

## Features: what you can do

- **Coze creation** supports style, camera movement, duration, aspect ratio, reference files, project memory, task tracking, history recovery, retries and export. The parameter drawer retracts after about five seconds of inactivity. Hover, click or use the keyboard to reopen it, or pin it for continuous access. Conversations display Markdown, code, tables and media.
- **Single assistant:** discuss ideas and refine prompts with your own model connection; retain history, summaries and drafts, inspect request context and export Markdown.
- **Workflows and research:** creative, optimization, research and script chains with step results and recovery records. Style research starts with a plan for confirmation; a separate workbench retains sources, execution and reports. Project plugins can contribute tools and workflows.
- **Role collaboration:** select a project, role team and economy/standard/deep budget; discuss and review a brief, edit the final instruction and hand it to Coze. Role cards contain prompts, capabilities, default models and enabled states; runs retain history.
- **Model and role center:** presets for MiMo, DeepSeek, OpenAI, Anthropic, Qwen, SiliconFlow, OpenRouter and custom services; separate website/API URLs, model discovery and selection, output/context limits, save and cancel. Secrets are encrypted server-side; connections are account-scoped. A website URL is not a model-list API.
- **Memory and context:** project notes, user/project memories, enabled states, temporary exclusions and request inspection across account, project and session boundaries. Default `shadow` mode observes context; it does not imply enforced injection. Check the configured rollout mode.
- **Tasks, notifications and devices:** queued/running/paused/completed/failed states, filters, pause/cancel/requeue, WebSocket updates and polling reconciliation, plus phone pairing. APIs exist; the complete mobile experience is not accepted yet.
- **Statistics and gallery:** daily/weekly/monthly successful-media trends and activity calendar; image/video filtering, existing result preview and download. Text-only tasks do not count as media; old playback depends on source URL availability.
- **Plugins:** discovery, source installation, permissions, account library, project activation and recovery diagnostics. System-trusted registrations and account packages are distinct; third-party integrations require their own configuration and checks.
- **History retention:** automatic cleanup is off by default. When explicitly enabled, it removes only expired conversations for the current account, protecting the current conversation and unfinished-task records. Works, memories, research and collaboration records remain; offline or unconfirmed workflow sessions are retained.
- **Appearance** includes four agent designs and orbit rings that track the conversation area. Adjust orbit colors and motion, glass surfaces, wallpaper and typography. Keyboard focus recovery and reduced motion settings are available.

## Feature screenshots

These 23 screenshots show the isolated demo from October 3, 2026. They use sample conversations, roles and tasks. The December branch adds the new motion and parameter drawer. [Screenshot details and dimensions](docs/releases/images/v1.40/current-web/README.md) · [October 1 archive](docs/releases/images/v1.40/features/README.md)

<details open>
<summary>Creation: four modes, research plans and collaboration results</summary>

![Coze storyboard discussion and history](docs/releases/images/v1.40/current-web/coze.jpg)
![Assistant creative notes](docs/releases/images/v1.40/current-web/assistant.jpg)
![Workflow selection and project entry](docs/releases/images/v1.40/current-web/workflow.jpg)
![Editable research-plan workbench](docs/releases/images/v1.40/current-web/research.jpg)
![Project team and collaboration budget](docs/releases/images/v1.40/current-web/collaboration.jpg)
![Collaboration final instruction and risks](docs/releases/images/v1.40/current-web/collaboration-result.jpg)

</details>

<details>
<summary>Management: models, roles, plugins, memory and account</summary>

![Provider presets and model form](docs/releases/images/v1.40/current-web/models.jpg)
![Personal roles and editing entry](docs/releases/images/v1.40/current-web/roles.jpg)
![Plugin discovery and installation entry](docs/releases/images/v1.40/current-web/plugins.jpg)
![Memory management and shadow notice](docs/releases/images/v1.40/current-web/memory.jpg)
![Login and registration entry](docs/releases/images/v1.40/current-web/login.jpg)

</details>

<details>
<summary>Results and appearance: tasks, statistics, gallery and settings</summary>

![Tasks and selected details](docs/releases/images/v1.40/current-web/tasks.jpg)
![Frequency statistics and legend](docs/releases/images/v1.40/current-web/statistics.jpg)
![Image gallery and download entry](docs/releases/images/v1.40/current-web/gallery.jpg)
![Asset preview dialog](docs/releases/images/v1.40/current-web/gallery-preview.jpg)
![Themes and preview](docs/releases/images/v1.40/current-web/appearance.jpg)
![Liquid-glass parameters](docs/releases/images/v1.40/current-web/glass.jpg)
![Galaxy pointer-interaction parameters](docs/releases/images/v1.40/current-web/galaxy.jpg)
![Border-glow controls and preview](docs/releases/images/v1.40/current-web/glow.jpg)
![Glass-cube waiting controls](docs/releases/images/v1.40/current-web/loader.jpg)
![Export format and timestamps](docs/releases/images/v1.40/current-web/export-settings.jpg)
![History retention and protected scope](docs/releases/images/v1.40/current-web/retention.jpg)

</details>

## Stack and integration flow

```text
Web / Electron / Expo clients
 → Express API + JWT → SQLite, attachments, task executor, WebSocket
 → model adapters / LangGraph collaboration / research runtime / project plugins
 → Coze Bot & workflows / OpenAI-compatible or Anthropic models / optional Python RAG
 → text, storyboards, prompts, media URLs → conversation, tasks, statistics, gallery, export
```

| Layer | Technology and purpose |
|---|---|
| Web | Next.js **16.3.8** static export, React **19.2.4**, TypeScript, Tailwind CSS 4; React Aria Components and Lucide |
| Visuals / content | Motion, GSAP / @gsap/react; Three.js, React Three Fiber / Drei, OGL; react-markdown, remark-gfm, rehype-highlight / sanitize. React Bits / Aceternity are visual and attributed implementation references |
| Backend / security / data | Node.js, Express 5, CORS, dotenv; SQLite / better-sqlite3, JWT / jsonwebtoken, bcryptjs, Node crypto AES-256-GCM; Multer uploads, ws realtime, Undici HTTP |
| Orchestration / plugins / export | @langchain/langgraph state graphs, custom TaskRuntime and research runtime, plugin subprocesses; AJV contracts, semver / tar / yauzl packages; qrcode pairing; the repository report script uses docx, which is not a Web DOCX/PPT export feature |
| Downstream | Coze Bot / Workflow APIs, OpenAI-compatible and Anthropic Messages providers; research search/page-reading depends on configured adapters or plugins and their quotas |
| Optional RAG | Python, FastAPI / Uvicorn, ChromaDB, Sentence Transformers / BAAI bge-large-zh-v1.5; pandas, openpyxl, python-docx; retrieval, Wiki organization, configured MQE / HyDE |
| Desktop / mobile | Electron 35, electron-builder; Expo 56, React Native 0.85, Expo Router, AsyncStorage, WebView, camera/notification/gesture/safe-area components and Capacitor Android dependencies. Source availability is not installer or mobile acceptance |
| Development / checks | npm lockfiles, Node test runner, Playwright dependency, ESLint 9, TypeScript and Next builds; separate native-browser acceptance records |

All direct dependencies and exact versions: [Web](package.json), [server](server/package.json), [mobile](Tszh-App/package.json), [RAG](rag-service/requirements.txt) and lockfiles. `hello-agents-fms/` contains reference material; it is not needed to start Web.

## Clone, configure and run

Use Git and npm with Node.js 22.18 or later. Verification used Node.js 25.9.0 on Windows x64. The SQLite dependency needs a native binding that matches your Node.js version and platform. Installation may require compiler tools. Python is optional for RAG.

```bash
git clone --branch fms688/v1.40 https://github.com/fms211/Stzh-video-agent-assistant.git
cd Stzh-video-agent-assistant
npm ci
npm --prefix server ci
```

1. Create root `.env.local`:

```dotenv
NEXT_PUBLIC_AGENT_BACKEND_URL=http://localhost:8080
```

2. Run this command **twice** and place distinct values in `server/.env.local`. Both secrets require at least 32 characters. Keep them stable to preserve sessions and decrypt stored model keys.

```bash
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

```dotenv
JWT_SECRET=first-generated-value
STZH_LLM_ENCRYPTION_KEY=second-generated-value
PORT=8080
STZH_MEDIA_EXECUTOR_ENABLED=0
# Only needed for real Coze execution; never put secrets in NEXT_PUBLIC variables
# COZE_API_TOKEN=your-token
# COZE_BOT_ID=your-published-bot-id
# COZE_BASE_URL=https://api.coze.cn
```

3. Start two terminals; open **http://localhost:3000**:

```bash
# Terminal 1
npm --prefix server start
# Terminal 2
npm run dev
```

For local account/history acceptance, set `STZH_MEDIA_EXECUTOR_ENABLED=0` in the server environment before startup. This process will not claim `video.generate` tasks or start that worker’s attachment-cleanup timer. `0/false/off` disables it; `1/true/on` enables it. Unset preserves existing startup behavior (missing Coze configuration still disables it); invalid values disable it with a diagnostic reason. This startup gate does not cancel active tasks or stop other processes; assistant, research and plugin calls remain separate. Restart the relevant service after changing the setting.

Optional weather: configure `QWEATHER_API_HOST`, `QWEATHER_API_KEY`, `QWEATHER_LOCATION` and `QWEATHER_CITY` only in `server/.env.local`. The browser reads `/api/weather`; missing configuration displays weather unavailable. The legacy source credential was exposed and must be revoked/replaced by its owner. Local acceptance disables weather requests; this change has not been live-provider tested.

4. Register and sign in → select provider/API/key in the model center → fetch and select model → save → choose workspace mode/project/parameters → submit → inspect tasks and gallery. Coze requires publication, permissions and quota; without a configured executor, queued tasks will not generate media. A fresh clone has no developer accounts or historical database.

**Static deployment:** `output: export` produces `out/`, served by Express. Do not use `npm start` (`next start`) for this export. Set root `.env.local` to `NEXT_PUBLIC_AGENT_BACKEND_URL=` (blank), remove any stale shell variable of that name, then:

```bash
npm run build -- --webpack
npm --prefix server start
```

Open **http://localhost:8080**. For separate hosts, set the reachable HTTPS API URL before building; public-variable changes require rebuilding. Default database: `server/stzh.db`; `STZH_DATA_DIR` selects another directory. Changing ports or fixture databases does not migrate accounts. 18080/18081 are developer preview ports, not clone defaults.

<details>
<summary>Optional: RAG, desktop and mobile source entry points</summary>

Adjust `KB_ROOT` and model-cache paths in `rag-service/ingest.py` and `retriever.py` to your machine: current source contains developer paths. Initial model downloads need network, storage and memory; real corpus and performance require separate acceptance.

```powershell
python -m venv .venv
# Windows; on macOS/Linux: source .venv/bin/activate
.\.venv\Scripts\Activate.ps1
python -m pip install -r rag-service/requirements.txt
npm run rag:ingest
npm run rag:start
```

RAG listens on 5000; set backend `STZH_RAG_URL=http://127.0.0.1:5000` when needed. Configure HyDE model URL/name/key through its environment variables.

```bash
# Build Web first as above
npm run electron:dev
# Windows: prepare the Electron-ABI SQLite binding before packaging
npm run electron:build
# Existing mobile source; further development is indefinitely deferred
cd Tszh-App
npm ci
npm start
```

Electron requires a matching SQLite binding under server/native/electron-v<ABI>/better_sqlite3.node; Node binaries cannot replace it and no automatic preparation script is provided. Expo devices need a reachable backend and permissions; the mobile package version is 1.0.0. See [Electron](electron/README.md), [mobile](Tszh-App/README.md) and [RAG](rag-service/RAG学习笔记.md). These optional installation flows are not validated in this update.

</details>

## Development status, checks and remaining work

**December 16, 2026** · A clean export of the proposed Git tree passed 748 frontend and 397 server tests with `npm run test:p0` after installation from both lockfiles. The Webpack build and TypeScript checks passed. ESLint reported 0 errors and 164 warnings. [Resources, verification and rollback](更新md/2026-12-16-01-工坊与工作流同步复测.md)

**2026-10-04:** History cleanup now rejects late message/list/upload responses. Main's technical guides have been reconciled into the development branch; draft PR #1 has no merge conflict and remains unmerged. Ordinary frontend/backend review and a developer handoff are provided. The formal security-plugin report failed to seal and is not an acceptance result.

| Dated 2026-10-04 check | Actual scope/result |
|---|---|
| Focused regression | **43/43 passed**, including five deletion-race cases; no new full-suite claim |
| Build | Production and same-origin Webpack preview builds passed; the initial default build contained a development API URL and was not deployed |
| API smoke | **26 passed** on a separate synthetic local database; no real model/media calls |
| Browser smoke | Five pages at1440/960/390:15 root layout checks; four modes, Escape focus and authenticated refresh passed; representative screenshots reviewed |
| Original preview |18080 updated; HTML and21 static resources match the frozen build; nine histories unchanged, database integrity ok, media executor off |

[Handoff and module status](docs/handoffs/stage4-web-20261004.md) · [Ordinary review and tool failure](docs/reviews/stage4-web-20261004.md) · [Current evidence](docs/releases/evidence/v1.40/stage4-20261004-closeout.json) · [Draft PR #1](https://github.com/fms211/Stzh-video-agent-assistant/pull/1).

Earlier test counts and wider theme/text checks retain their dated scope in [batch61](更新md/2026-10-04-61-工作流排版与天气凭据保护.md) and the historical release notes. Reproduce with `npm run build -- --webpack`, `npm run test:p0`, or `npm --prefix server test`. Read-only smoke needs a separately prepared local environment and test credentials: [validation guide](docs/TESTING.md). Do not run it against a production service with media execution enabled.

- **Project scope** covers the local Web and non-Coze functionality accepted on October 10, 2026. Later work includes validating Coze and video generation, integrating individual and collaborative creation, and improving plugins. New Electron installers were cancelled and mobile work is deferred.
- **Runtime scope** uses `shadow` memory by default. Live providers, third-party tools, physical mobile devices and metered media generation require separate validation.
- **Optional resources** include local font packs and the Windows service profile. New installations can use system fonts and the standard Web and server commands above. [Local prerequisites](更新md/2026-12-16-01-工坊与工作流同步复测.md)

## Source map and licensing

`app/` Web · `server/` API/tasks/plugins · `shared/` contracts/context · `rag-service/` retrieval · `electron/` desktop · `Tszh-App/` mobile · `test/` and `server/test/` regression · `docs/releases/` evidence.

[Memory API](docs/knowledge/studio-memory-api.md) · [1.40 changes and rollback](更新md/2026-10-01-15-Web1.40视觉交互与发布.md). Current technical guides are indexed in [documentation navigation](docs/README.md), [backend setup](BACKEND_SETUP.md) and [usage](USAGE.md); historical releases, research and phase records keep their original scope. Third-party notices: `public/licenses/`, `docs/third-party-notices/`. There is no project-wide root license; unrestricted redistribution of all source should not be assumed.
