const { bundle } = require("@remotion/bundler");
const { selectComposition, renderStill, openBrowser } = require("@remotion/renderer");
const path = require("node:path");
(async () => {
  const serveUrl = await bundle({ entryPoint: path.resolve("src/index.jsx") });
  const puppeteerInstance = await openBrowser("chrome");
  try {
    const common = { serveUrl, puppeteerInstance };
    const composition = await selectComposition({ ...common, id: "AMRNetSim" });
    for (const sec of [5, 14, 30, 42, 52, 64, 76, 87]) {
      await renderStill({
        ...common,
        composition,
        frame: sec * 24,
        output: "out/" + sec + ".png",
        scale: Number(process.env.SCALE || 1),
      });
      console.log("Frame at " + sec + " s");
    }
  } finally {
    await puppeteerInstance.close({ silent: true });
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
