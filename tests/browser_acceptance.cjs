// Optional end-to-end regression. Run against a disposable loopback workbench.
const { chromium } = require("playwright-core"),
  assert = require("node:assert/strict"),
  path = require("node:path");
const url = new URL(process.env.AMR_URL).href;
assert.equal(new URL(url).hostname, "127.0.0.1");
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME, args: ["--no-proxy-server"] });
  try {
    const p = await b.newPage({ viewport: { width: 1366, height: 768 } }),
      errors = [];
    console.log(b.version());
    p.setDefaultTimeout(8000);
    p.on("pageerror", (e) => {
      console.error(e);
      errors.push(e.message);
    });
    p.on("console", (m) => {
      if (m.type() === "error" && !m.text().includes("422")) errors.push(m.text());
    });
    p.on("dialog", (d) => d.accept());
    const shot = async (name) => {
      if (process.env.SHOTS) await p.screenshot({ path: path.join(process.env.SHOTS, name + ".png") });
    };
    const ready = (name) =>
      p.waitForFunction(
        (n) => document.querySelector("#preset").value === n && !document.querySelector("#run").disabled,
        name,
      );
    async function run() {
      const [res] = await Promise.all([
        p.waitForResponse((r) => r.url() === url + "api/run"),
        p.click("#run"),
      ]);
      const data = await res.json();
      assert(res.ok(), data.error);
      await p.locator("#result").waitFor();
      assert.match(data.log, /delivery_mismatches=0,same_schedule=1/);
      console.log(await p.inputValue("#preset"), await p.textContent("#numbers"));
      return data;
    }
    async function factor(v) {
      await p.fill("#factor", v);
      await p.locator("#factor").blur();
      assert(!(await p.isVisible("#result")));
    }
    await p.goto(url);
    await ready("warehouse");
    const box = await p.locator("#run").boundingBox();
    console.log("button bottom", box.y + box.height);
    assert(box.y + box.height <= 768);
    await shot("warehouse");
    assert.equal((await run()).events, 7920);
    await p.click("#cross");
    await ready("crossing");
    const cross = await run();
    assert.equal(cross.summary[1].received_copies, "37");
    const f = p.frameLocator("#replay");
    await f.locator("#first-loss").click();
    assert.match(await f.locator("#signal").filter({ hasText: "已选" }).innerText(), /#18.*-55/);
    await factor("0");
    assert.equal((await run()).summary[1].received_copies, "41");
    await p.click("#load");
    await ready("crossing");
    await p.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    const m = await p.locator("#map").boundingBox(),
      s = Math.min((m.width - 44) / 20, (m.height - 40) / 10),
      x = m.x + m.width / 2,
      y = m.y + m.height / 2 + 2 * s;
    const original = await p.inputValue("#dsl");
    await p.mouse.move(x, y);
    await p.mouse.down();
    await p.mouse.move(x + s, y);
    await p.mouse.up();
    assert.notEqual(await p.inputValue("#dsl"), original);
    await run();
    await p.locator(".advanced summary").first().click();
    await p.selectOption("#parameter", "dcf_idle_access");
    await p.fill("#value", "2");
    await p.click("#apply-param");
    await p.click("#run");
    await p.waitForFunction(() => document.querySelector("#run-state").textContent === "运行失败");
    assert.match(await p.innerText("#feedback"), /integer out of range: 2/);
    await p.click("#ack");
    await ready("reliable_lab");
    assert(Number((await run()).summary[1].retries) > 0);
    await f.locator("#protocol-summary").waitFor();
    await p.selectOption("#preset", "material_lab");
    await ready("material_lab");
    assert.equal((await run()).summary[1].weak_copies, "9");
    await factor("10");
    assert.equal((await run()).summary[1].weak_copies, "9");
    await factor("0");
    assert.equal((await run()).summary[1].weak_copies, "0");
    for (const name of ["contention_visible_sync", "contention_visible_stagger"]) {
      await p.selectOption("#preset", name);
      await ready(name);
      const sync = name.endsWith("_sync");
      assert.equal(await p.inputValue("#access"), "0");
      assert.equal((await run()).summary[1].received_copies, sync ? "740" : "800");
      await p.selectOption("#access", "1");
      assert.match(await p.inputValue("#dsl"), /set dcf_idle_access 1/);
      assert.equal((await run()).summary[1].received_copies, sync ? "0" : "800");
    }
    await p.goto(url + "experiments");
    await p.click("#start");
    const done = () =>
      p.waitForFunction(() => document.querySelector("#progress-label").textContent.includes("实验完成"));
    await done();
    assert.equal(await p.locator("#rows tr").count(), 6);
    console.log(await p.innerText("#contrast"));
    assert.match(await p.innerText("#contrast"), /百分点.*58[.]38.*58[.]00.*58[.]38/);
    await p.locator("#node-rows tr").first().waitFor();
    await p.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished)));
    await shot("experiments");
    await p.locator("#rows button").last().click();
    await p
      .locator("#detail-title")
      .filter({ hasText: /无货架.*可靠近邻单播/ })
      .waitFor();
    const [download] = await Promise.all([p.waitForEvent("download"), p.click("#csv")]);
    assert.equal(await download.failure(), null);
    const csv = require("node:fs")
      .readFileSync(await download.path(), "utf8")
      .trim()
      .split(/\r?\n/);
    assert.equal(csv.length, 7);
    assert.match(csv[0], /local_pdr/);
    await p.reload();
    await done();
    await p.goto(url + "contention");
    await shot("contention");
    for (const file of ["metrics", "summary", "matched"]) {
      const [artifact] = await Promise.all([
        p.waitForEvent("download"),
        p.click('a[href="/contention/' + file + '.csv"]'),
      ]);
      const archived =
        file === "matched" ? "mac-study-run-51301242873/comparison" : "contention-run-51295239744/" + file;
      const fs = require("node:fs");
      assert.deepEqual(fs.readFileSync(await artifact.path()), fs.readFileSync("docs/" + archived + ".csv"));
    }
    await p.locator('a[href*="preset=contention_"]').first().click();
    await p.waitForURL(/preset=contention_/);
    await p.waitForSelector("#run:enabled");
    await run();
    const replay = new URL(cross.replay, url).href;
    await p.goto(replay);
    await p.click("#first-ok");
    assert.match(await p.locator("#signal").filter({ hasText: "-40" }).innerText(), /-40/);
    await p.click("#first-loss");
    console.log(await p.locator("#signal").filter({ hasText: "-55" }).innerText());
    await shot("crossing");
    await p.click("#play");
    await p.click("#play");
    await p.click("#reset");
    await p.locator("#seek").press("End");
    await p.locator("#resolved").filter({ hasText: "41" }).waitFor();
    await p.setViewportSize({ width: 390, height: 844 });
    for (const route of [url, url + "experiments", url + "contention", replay]) {
      await p.goto(route);
      const width = await p.evaluate(() => document.documentElement.scrollWidth);
      console.log(route, width);
      assert(width <= 390);
    }
    if (process.env.OFFLINE) {
      await p.context().setOffline(true);
      await p.goto(require("node:url").pathToFileURL(process.env.OFFLINE).href);
      await p.click("#first-loss");
      assert.match(await p.locator("#signal").filter({ hasText: "-55" }).innerText(), /#18.*-55/);
    }
    assert.deepEqual(errors, []);
    console.log("PASS");
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
