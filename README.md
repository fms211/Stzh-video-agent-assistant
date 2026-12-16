# Stzh · Video Agent Assistant

[简体中文](README.zh-CN.md)  ·  **[v1.40.2](package.json)**  ·  [Interactive tour](https://fms211.github.io/Stzh-video-agent-assistant/)  ·  [Downloads](https://github.com/fms211/Stzh-video-agent-assistant/releases/latest)  ·  [Videos](#video-walkthroughs)  ·  [Quick start](#quick-start)  ·  [Documentation](docs/README.md)  ·  [Update history](更新md/README.md)

Plan a short video from a brief, turn it into timed shots, and follow each generation task through to the gallery. Stzh keeps the script, camera directions, references and project memory together.

![Stzh creative workspace with conversation history, the central composer and project context](docs/images/workshop.jpg)

## Video walkthroughs

| Creative studio · 03:26 | Coze agent, knowledge base and workflows · 02:03 |
| --- | --- |
| [![Play the creative studio walkthrough](docs/images/workshop-tour.jpg)](https://fms211.github.io/Stzh-video-agent-assistant/watch/workshop/) | [![Play the Coze agent, knowledge base and workflow walkthrough](docs/images/coze-tour.jpg)](https://fms211.github.io/Stzh-video-agent-assistant/watch/coze/) |
| Sign in, set shot parameters, personalize the studio and follow a storyboard through tasks and the gallery. | Trace a camera move to its knowledge source, then explore montage, continuity, character-led montage and reference image workflows. |
| [▶ Watch online](https://fms211.github.io/Stzh-video-agent-assistant/watch/workshop/) · [Download MP4](https://github.com/fms211/Stzh-video-agent-assistant/releases/download/v1.40.2/stzh-workshop-tour.mp4) | [▶ Watch online](https://fms211.github.io/Stzh-video-agent-assistant/watch/coze/) · [Download MP4](https://github.com/fms211/Stzh-video-agent-assistant/releases/download/v1.40.2/stzh-coze-tour.mp4) |

Open either cover to watch the video, then choose a chapter in the player. Both recordings are in 1080p with Chinese captions and no audio.

## From a brief to a storyboard

> Film a lighthouse on the coast as daylight fades. Use three shots over eight seconds. Let the beam of light connect the cuts.

| Storyboard | Task center |
| --- | --- |
| [![Three shots with time, frame description and camera movement](docs/images/storyboard.jpg)](docs/images/storyboard.jpg) | [![Task queue with the progress and details of the lighthouse example](docs/images/tasks.jpg)](docs/images/tasks.jpg) |
| Check timing, framing and camera movement. | Inspect progress, history and returned results. |

[Explore the eight-second storyboard](https://fms211.github.io/Stzh-video-agent-assistant/#modes) in four creative modes. The tour uses sample data and three AI-generated stills. Live video generation requires an active backend and a configured provider with available credits.

| Creative mode | When to use it |
| --- | --- |
| Coze | Set style, camera movement, aspect ratio and duration. Attach references and track the task. |
| Single assistant | Refine a prompt or script with a connected language model. |
| Workflow | Run a sequence of steps, inspect saved results and resume interrupted work. |
| Collaboration | Assign roles, review a proposal together and send an approved brief to Coze. |

## Quick start

Install Git, npm and Node.js. For plugins and the full verification suite, use Node.js 25.9.0 on Windows x64. SQLite needs a native binding compatible with your Node.js version.

```bash
git clone --branch main https://github.com/fms211/Stzh-video-agent-assistant.git
cd Stzh-video-agent-assistant
npm ci
npm --prefix server ci
```

Create `.env.local` in the project root for the development server. On Windows, check that your editor saved the exact name without a `.txt` extension.

```dotenv
NEXT_PUBLIC_AGENT_BACKEND_URL=http://localhost:8080
```

Run this command twice to generate **two distinct secrets**. Store them in `server/.env.local` in place of the two placeholders. Keep them private and stable across restarts.

```bash
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

```dotenv
PORT=8080
JWT_SECRET=<first-random-value>
STZH_LLM_ENCRYPTION_KEY=<second-random-value>
STZH_MEDIA_EXECUTOR_ENABLED=0
```

Open two terminals in the project root. Start Express with `npm --prefix server start` in the first and the Web client with `npm run dev` in the second. Open [localhost:3000](http://localhost:3000) to explore as a guest or register a local account.

A personal model connection powers the single assistant. The example disables the media worker, so Coze video tasks stay queued. Review pending tasks, bot permissions and available credits before enabling the worker. [Server configuration](docs/guides/backend.md) · [Coze setup](docs/reference/coze.md)

For a same-origin deployment, set `NEXT_PUBLIC_AGENT_BACKEND_URL=` before building, then run `npm run build -- --webpack` and `npm --prefix server start`. Express serves the static export and API on [localhost:8080](http://localhost:8080). [Deployment](deploy/DEPLOY.md)

## Project guide

| Area | Source | Guide |
| --- | --- | --- |
| Studio | [Next.js and React](app/) | [Using the studio](docs/guides/usage.md) · [Interface design](docs/reference/design.md) |
| Server | [Express and SQLite](server/) | [API](docs/reference/api.md) · [Data and backups](docs/reference/database.md) |
| Knowledge | [Shared context](shared/studio-context/) · [Python RAG](rag-service/) | [Memory](docs/knowledge/studio-memory-api.md) · [Research and workflows](docs/reference/assistant.md) |
| Other clients | [Electron](electron/) · [Expo](Tszh-App/) | [Desktop](electron/README.md) · [Mobile](Tszh-App/README.md) |

## Development

Use `npm run release:check` to verify version consistency and `npm run release:verify` for lint, tests and the static build. Each delivery increments the patch number once, uses its own `fms688/vX.Y.Z` branch and returns to `main` through a checked pull request. [Release workflow](docs/guides/releases.md) · [Testing](docs/TESTING.md)

[Release history](https://github.com/fms211/Stzh-video-agent-assistant/releases) · [Pages and packaging](docs/guides/publishing.md) · [Reports, presentations and archived screenshots](docs/archive/README.md) · [Third-party notices](docs/third-party-notices/) · [Asset licenses](public/licenses/)

The repository has no project-wide license. Individual components and assets carry their own terms.
