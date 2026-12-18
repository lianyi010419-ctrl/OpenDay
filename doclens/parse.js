process.once("message", async ({ title, raw }) => {
  try {
    let text = "";
    if (/\.pdf$/i.test(title)) {
      if (Buffer.from(raw.slice(0, 5)).toString() !== "%PDF-") throw Error();
      const pdf = await import("pdfjs-dist/legacy/build/pdf.mjs");
      const doc = await pdf.getDocument({
        data: raw,
        isEvalSupported: false,
        useSystemFonts: false,
      }).promise;
      if (doc.numPages > 200) throw Error();
      for (let i = 1; i <= doc.numPages; i++) {
        const page = await doc.getPage(i),
          line = (await page.getTextContent()).items
            .map((s) => s.str)
            .join("")
            .trim();
        if (line) text += "第 " + i + " 页\n" + line + "\n\n";
      }
    } else if (/\.docx$/i.test(title)) {
      const { default: mammoth } = await import("mammoth");
      text = (await mammoth.extractRawText({ buffer: Buffer.from(raw) })).value;
    } else {
      text = new TextDecoder("utf-8", { fatal: true }).decode(raw);
      if (text.includes("\0")) throw Error();
    }
    if (text.length > 500000) throw Error();
    process.send({
      body: text.trim(),
      state: text.trim()
        ? "READY"
        : /pdf$/i.test(title)
          ? "NEEDS_OCR"
          : "FAILED",
    });
  } catch {
    process.send({ state: "FAILED", body: "" });
  }
  setImmediate(() => { if (process.connected) process.disconnect() });
});

