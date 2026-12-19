/* PNG output has its own destination and does not mark the Document saved. */
(() => {
  "use strict";
  function create({ window, document, capture, documentName, text, prepare = async () => {} }) {
    async function encode(region, pixelsPerMm, includes) {
      await prepare(includes);
      const bitmap = capture(region, pixelsPerMm, includes);
      return new Promise((resolve, reject) => bitmap.toBlob(value => value ? resolve(value)
        : reject(new Error(text("PNG画像を生成できませんでした", "Could not create the PNG image"))), "image/png"));
    }
    async function copy(region, pixelsPerMm, includes) {
      const clipboard = window.navigator?.clipboard;
      if (typeof clipboard?.write !== "function" || typeof window.ClipboardItem !== "function") {
        throw new Error(text("この環境ではPNGをクリップボードにコピーできません", "PNG clipboard access is unavailable in this environment"));
      }
      // Submit the write during the click, before fonts, images and encoding finish.
      const image = encode(region, pixelsPerMm, includes);
      async function writeImage() {
        const item = new window.ClipboardItem({ "image/png": image });
        await clipboard.write([item]);
      }
      try {
        await Promise.all([image, writeImage()]);
      } catch (error) {
        if (error?.name === "NotAllowedError") {
          throw new Error(text("ブラウザでクリップボードへの書き込みを許可してください", "Allow clipboard access in your browser"));
        }
        throw error;
      }
    }
    async function save(region, pixelsPerMm) {
      const name = `${window.DocumentFiles.safeDownloadBaseName(documentName())}.png`;
      let handle = null;
      if (typeof window.showSaveFilePicker === "function") {
        handle = await window.showSaveFilePicker({ suggestedName: name, types: [{ description: "PNG", accept: { "image/png": [".png"] } }] });
      }
      const blob = await encode(region, pixelsPerMm);
      if (handle) {
        await window.DocumentFiles.writeJot2DFile(handle, blob);
        return "saved";
      }
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = name;
      document.body.append(link);
      try { link.click(); } finally {
        link.remove();
        window.setTimeout(() => window.URL.revokeObjectURL(url), 1000);
      }
      return "download";
    }
    return Object.freeze({ save, copy });
  }
  window.PngFile = Object.freeze({ create });
})();
