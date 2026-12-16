export default defineContentScript({
  matches: ['<all_urls>'],
  main() {
    console.log('ClickMe content script loaded');
  },
});
