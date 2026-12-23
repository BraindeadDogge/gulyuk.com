(function (AP) {
  // Called by the Vue component once the markup is in the page; teardown() (ui/figure.js) undoes it when the reader leaves.
  AP.boot = function () {
    AP.teardown(); AP.initFigures(); AP.initNav(); AP.initTrack();
    // One figure failing must not take the rest of the page down with it.
    AP.chapters.forEach((mount) => { try { mount(); } catch (e) { console.error('essay figure failed to start', e); } });
  };
})(globalThis.AP = globalThis.AP || {});
