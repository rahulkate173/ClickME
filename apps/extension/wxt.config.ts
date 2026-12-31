import { defineConfig } from 'wxt';

export default defineConfig({
  extensionApi: 'chrome',
  modules: ['@wxt-dev/module-react'],
  manifest: {
    name: 'ClickME — Voice Browser Agent',
    short_name: 'ClickME',
    description:
      'Voice-first autonomous browser agent that plans and executes multi-step web tasks.',
    version: '0.1.0',
    permissions: ['sidePanel', 'tabs', 'activeTab', 'scripting', 'storage', 'webNavigation'],
    host_permissions: ['<all_urls>'],
    icons: {
      16: 'icon/16.png',
      32: 'icon/32.png',
      48: 'icon/48.png',
      128: 'icon/128.png',
    },
    action: {
      default_title: 'Open ClickME',
    },
    side_panel: {
      default_path: 'sidepanel.html',
    },
    commands: {
      _execute_action: {
        suggested_key: {
          default: 'Alt+Shift+C',
          mac: 'Command+Shift+C',
        },
        description: 'Open the ClickME Side Panel',
      },
      'toggle-mic': {
        suggested_key: {
          default: 'Alt+Shift+M',
          mac: 'Command+Shift+M',
        },
        description: 'Toggle ClickME Voice Microphone',
      },
    },
  },
});
