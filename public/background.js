chrome.runtime.onInstalled.addListener(() => {
  // The extension has no background work. This worker exists so tooling and
  // Chrome can report a stable extension context.
});
