import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  for (const width of [1400, 390]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    page.setDefaultTimeout(4000);
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    const click = (name) =>
      page.getByRole("button", { name, exact: true }).click();
    const go = async (name) => {
      if (width < 700) await click("Menu");
      await page.locator("nav").getByText(name, { exact: true }).click();
    };
    await page.goto("http://127.0.0.1:3187", { waitUntil: "networkidle" });
    await page.screenshot({ path: ".local/home" + width + ".png" });
    await click("Simular sem receitas");
    await page.getByText("Incluir receitas previstas").waitFor();
    await go("Fluxo de caixa");
    await page.locator(".picker button").first().click();
    await page.screenshot({ path: ".local/categories" + width + ".png" });
    await click("Desmarcar todas");
    assert.equal(await page.locator("input:checked").count(), 0);
    await page.getByText("Nenhuma categoria selecionada.").waitFor();
    await click("Marcar todas");
    assert.equal(await page.locator("input:checked").count(), 10);
    await click("Concluir");
    await click("Lançamento");
    await page.locator("[name=name]").fill("Compras de teste");
    await page.locator("[name=value]").fill("-19,99");
    await page.locator("[name=category]").selectOption("Casa");
    await click("Salvar");
    await click("Compras de teste");
    await page.locator("[name=name]").fill("Mercado local");
    await click("Salvar");
    await page.reload({ waitUntil: "networkidle" });
    await go("Fluxo de caixa");
    await page.getByLabel("Pesquisar").fill("19,99");
    await page.getByText("Mercado local").waitFor();
    assert.equal(await page.locator("tr.click").count(), 1);
    for (const s of [
      "Custos",
      "Categorias",
      "Recorrências",
      "Assinaturas",
      "Patrimônio",
      "Contas",
      "Configuração",
    ]) {
      await go(s);
      assert.equal(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        true,
        s,
      );
    }
    assert.deepEqual(errors, []);
    console.log(width, "ok");
    await page.close();
  }
} finally {
  await browser.close();
}
