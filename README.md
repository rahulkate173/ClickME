# ClickME

AI-powered multimodal voice assistant Chrome extension for hands-free web navigation and browser automation.

## System Architecture

![ClickME Browser Extension System Architecture](assests/system_architecture.png)

- **Browser Client (`apps/extension`)**: Chrome extension (WXT + React side panel, MV3 background service worker, content scripts) handling voice capture/playback, DOM extraction, browser actions, and tab/navigation state.
- **Cloud Proxy (`apps/server`)**: Backend API proxy protecting API keys and routing chat, agent, transcription token, and TTS requests over HTTPS and WebSocket.
- **External Services**:
  - **Speech Recognition**: AssemblyAI or Gradium
  - **Reasoning & Action Planning**: Gemini or Grok
  - **Text-to-Speech**: ElevenLabs

## Workspace Structure

```text
clickme/
├── apps/
│   ├── extension/   # Chrome extension (WXT + React sidepanel)
│   └── server/      # Backend proxy & AI agent server
└── packages/
    ├── ai-core/       # LLM providers, prompt builder, intent parser
    ├── browser-core/  # Tabs, DOM extraction, page observer, URL manager
    ├── browser-tools/ # Tool registry, executor, validator, action tools
    ├── messaging/     # Extension message types, router, client
    ├── shared/        # Shared types, constants, schemas
    └── voice/         # Audio capture, STT stream, TTS player, session
```

## Setup

1. Copy `.env.example` to `.env` and fill in your provider API keys.
2. Install workspace dependencies:
   ```bash
   pnpm install
   ```
3. Run development servers:
   ```bash
   pnpm dev
   ```
