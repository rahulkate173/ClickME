# Click Me (and Clicky for Browser) v1

**Click Me** (featuring **Clicky for Browser**) is an AI-powered multimodal voice assistant designed to automate web navigation and browser interactions hands-free through spoken commands, real-time screen understanding, and intelligent model reasoning.

---

## 🏗️ Architecture & Workflow

The system integrates speech processing, visual viewport context, and LLM reasoning to execute web actions:

![alt text](assests\v1_architecture.png)

### Core Components
| Component | Technology / Source | Role & Function |
| :--- | :--- | :--- |
| **Voice Model (STT)** | Speech-to-Text Engine | Captures user audio commands and transcribes them into structured text instructions. |
| **Multimodal Model** | Gemini Flash / Pro | Processes transcribed speech alongside visual window context to reason about next steps. |
| **Visual Context** | Window Screenshot | Feeds the current browser viewport state to the model for precise UI element detection. |
| **System Prompt** | Custom Instructions | Defines agent behavior, safety guardrails, output formatting, and tool-calling constraints. |

---

## ✨ Key Features

* 🎙️ **Voice-Driven Control:** Issue natural language commands to navigate and interact with web pages without manual input.
* 🖥️ **Real-Time Screen Understanding:** Analyzes live screenshots of the browser window to locate buttons, forms, and interactive elements.
* 🤖 **Gemini-Powered Reasoning:** Leverages multimodal capabilities to interpret UI state and determine the correct sequence of browser actions.
* ⚡ **Modular Design:** Easily extensible system prompts and tool definitions for custom browser automation tasks.

---
