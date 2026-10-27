import { test, expect } from "@playwright/test";
import { books } from "../src/lib/books";

test("full-window Solibrary navigation, search, and persistent demo cart", async ({ page }, testInfo) => {
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.goto("/");
  await expect(page).toHaveTitle("Solibrary — Step inside a world of books");
  await expect(page.getByRole("link", { name: "Solibrary home" })).toBeVisible();
  await expect(page.locator("canvas")).toBeVisible();
  expect(await page.locator(".library-shell").boundingBox()).toEqual({ x: 0, y: 0, width: 1440, height: 1000 });
  expect(await page.evaluate(() => document.documentElement.scrollHeight === window.innerHeight)).toBe(true);
  const position = page.getByRole("slider", { name: "Position in library" });
  await page.mouse.move(720, 450);
  await page.mouse.wheel(0, 100);
  await expect(position).toHaveValue("0.022");
  await page.screenshot({ path: testInfo.outputPath("solibrary-entrance.png") });
  await page.getByRole("button", { name: "Walk to Art & Design" }).click();
  await expect(position).toHaveValue("0.28");
  const library = page.locator(".library-scene");
  await library.focus();
  await page.keyboard.press("ArrowDown");
  await expect(position).toHaveValue("0.305");
  await page.getByRole("button", { name: "Walk to Travel & Nature" }).click();
  await expect(position).toHaveValue("0.78");
  await expect(page.locator(".aisle-card h2")).toHaveText("Travel & Nature");
  await page.getByRole("button", { name: "Search books", exact: true }).click();
  await page.getByPlaceholder("Search by title, author, or collection…").fill("Rick Rubin");
  await expect(page.locator(".search-result")).toHaveCount(1);
  await page.locator(".search-result").click();
  await expect(page.getByRole("dialog")).toContainText("The Creative Act");
  await page.getByRole("button", { name: "Add to your bag" }).click();
  await page.getByRole("button", { name: "Close dialog" }).click();
  await page.reload();
  await page.getByRole("button", { name: "Your bag 1" }).click();
  await expect(page.locator(".cart-item")).toContainText("The Creative Act");
  await page.getByRole("button", { name: "Add one The Creative Act" }).click();
  await expect(page.locator(".cart-summary")).toContainText("$64.00");
  await page.getByRole("button", { name: "Complete demo order" }).click();
  await expect(page.getByRole("heading", { name: "Your demo order is complete." })).toBeVisible();
  expect(errors).toEqual([]);
});

test("mobile collection filters and empty search remain usable", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  expect(await page.locator(".library-shell").boundingBox()).toEqual({ x: 0, y: 0, width: 390, height: 844 });
  await page.getByRole("button", { name: "All books", exact: true }).click();
  await page.getByRole("group", { name: "Filter books by collection" }).getByRole("button", { name: "Literature", exact: true }).click();
  await expect(page.locator(".book-card")).toHaveCount(books.filter(book => book.section === "Literature").length);
  await page.getByRole("button", { name: "View The Little Prince by Antoine de Saint-Exupéry" }).click();
  await expect(page.getByRole("dialog")).toContainText("The Little Prince");
  await page.getByRole("button", { name: "Close dialog" }).click();
  await page.getByRole("button", { name: "Search books", exact: true }).click();
  await page.getByPlaceholder("Search by title, author, or collection…").fill("unfindable-title");
  await expect(page.getByRole("heading", { name: "No books on this shelf yet." })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test("horizontal shelf browsing stays over the room and returns to the same journey", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Walk to Mind & Living" }).click();
  const position = page.getByRole("slider", { name: "Position in library" });
  await expect(position).toHaveValue("0.53");
  await page.getByRole("button", { name: "Explore this shelf" }).click();
  await expect(page.locator(".book-card")).toHaveCount(books.filter(book => book.section === "Mind & Living").length);
  await page.getByRole("combobox", { name: "Sort books" }).selectOption("price");
  await expect(page.locator(".book-card").first()).toContainText("The Book of Tea");
  await page.getByRole("button", { name: "View The Book of Tea by Kakuzō Okakura" }).click();
  await page.getByRole("button", { name: "Back to the shelf" }).click();
  await expect(page.getByRole("heading", { name: "A shelf for every curiosity." })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(position).toHaveValue("0.53");
  await page.getByRole("button", { name: "Return to the library entrance" }).click();
  await expect(position).toHaveValue("0");
});

test("walk into both side aisles through the shelf openings", async ({ page }) => {
  await page.goto("/");
  const position = page.getByRole("slider", { name: "Position in library" });
  await page.mouse.move(720, 450);
  await page.mouse.wheel(1200, 0);
  await expect(page.locator(".header-location")).toContainText("RIGHT AISLE");
  await page.mouse.wheel(0, 100);
  await expect(position).toHaveValue("0.022");
  await page.mouse.wheel(-2400, 0);
  await expect(page.locator(".header-location")).toContainText("LEFT AISLE");
  await page.getByRole("button", { name: "Return to the library entrance" }).click();
  await expect(page.locator(".header-location")).toContainText("CENTRAL AISLE");
  await page.mouse.wheel(0, 420);
  await page.mouse.wheel(1200, 0);
  await expect(page.locator(".header-location")).toContainText("CENTRAL AISLE");
});

test("individual shelf spines open their own books", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("canvas")).toBeVisible();
  await page.mouse.move(1030, 565);
  await page.waitForTimeout(500);
  await page.mouse.move(1031, 565);
  await expect.poll(() => page.evaluate(() => document.body.style.cursor)).toBe("pointer");
  await page.mouse.click(1031, 565);
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.getByRole("dialog")).toContainText("Literature");
  const firstTitle = await page.locator("#dialog-title").textContent();
  await page.getByRole("button", { name: "Close dialog" }).click();
  await page.mouse.move(900, 565);
  await page.waitForTimeout(500);
  await page.mouse.move(901, 565);
  await expect.poll(() => page.evaluate(() => document.body.style.cursor)).toBe("pointer");
  await page.mouse.click(901, 565);
  await expect(page.getByRole("dialog")).toBeVisible();
  expect(await page.locator("#dialog-title").textContent()).not.toBe(firstTitle);
});

test("requested authors' books appear in search and the collection", async ({ page }) => {
  expect(new Set(books.map(book => book.id)).size).toBe(books.length);
  expect(new Set(books.map(book => `${book.author}:${book.title}`)).size).toBe(books.length);
  await page.goto("/");
  await page.getByRole("button", { name: "Search books", exact: true }).click();
  const search = page.getByPlaceholder("Search by title, author, or collection…");
  for (const author of ["Irvin D. Yalom", "Fyodor Dostoevsky", "Haruki Murakami", "Elif Shafak", "Fredrik Backman"]) {
    await search.fill(author);
    await expect(page.locator(".search-result")).toHaveCount(books.filter(book => book.author === author).length);
  }
  await search.fill("The Brothers Karamazov");
  await page.locator(".search-result").click();
  await expect(page.getByRole("dialog")).toContainText("Fyodor Dostoevsky");
  await expect(page.getByRole("dialog")).not.toContainText("0 pages");
});
