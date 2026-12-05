Clementine.createApp({
  id: "biomarkers",
  name: "BioMarkers",
  shell: { version: "v1.0", logo: ic("drop") },

  state: {
    refs: [],
    metrics: [],
    monitored: [],
    ui: freshUi()
  },

  persist: {
    key: "biomarkers:data",
    version: 1,
    ephemeral: ["ui"],
    migrate: (old) => normalizeState(old)
  },

  seed() {
    return {
      refs: Clementine.clone(DEFAULT_REFS),
      metrics: Clementine.clone(DEFAULT_METRICS),
      monitored: [...DEFAULT_MONITORED]
    };
  },

  sync: {
    merge: Clementine.sync.mergeById
  },

  render: {
    toolbar({ state, html }) {
      return renderToolbar(state, html);
    },
    main({ state, html }) {
      const tab = state.ui.tab || "monitor";
      if (tab === "refs") return renderReferencesView(state, html);
      if (tab === "log") return renderLogView(state, html);
      return renderMonitorView(state, html);
    }
  },

  actions: appActions
});