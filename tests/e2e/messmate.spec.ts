import { test, expect, type Page } from "@playwright/test";

const PASSWORD = "Messmate@123";
const STUDENT = "aarav@messmate.test";
const ADMIN = "admin@messmate.test";

type Meal = "Breakfast" | "Lunch" | "Dinner";

/** One meal card on /menu, addressed by its heading. */
function mealCard(page: Page, meal: Meal) {
  return page
    .locator("article")
    .filter({ has: page.getByRole("heading", { name: meal, exact: true }) });
}

/**
 * Signs in and, when `expected` is given, waits for the post-login redirect.
 * Server actions navigate on the client, so without this a following `goto`
 * can race the redirect and land back on the page we just left.
 */
async function signIn(
  page: Page,
  email: string,
  password = PASSWORD,
  expected: RegExp | null = null,
) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  if (expected) await expect(page).toHaveURL(expected);
}

/** Today in India, matching the app's own date logic. */
function todayISO(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

async function signOut(page: Page) {
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login$/);
}

test.describe("authentication", () => {
  test("valid student credentials open today's menu", async ({ page }) => {
    await signIn(page, STUDENT, PASSWORD, /\/menu$/);

    await expect(
      page.getByRole("heading", { name: "Sunrise Hostel Mess" }),
    ).toBeVisible();
  });

  test("valid admin credentials open the admin console", async ({ page }) => {
    await signIn(page, ADMIN, PASSWORD, /\/admin$/);

    await expect(
      page.getByRole("heading", { name: "How the kitchen is doing" }),
    ).toBeVisible();
  });

  test("invalid credentials are rejected without signing in", async ({ page }) => {
    await signIn(page, STUDENT, "WrongPassword123");

    await expect(page).toHaveURL(/\/login$/);
    await expect(
      page.getByText("That email and password combination is not correct."),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Welcome back" }),
    ).toBeVisible();
  });
});

test.describe("student menu", () => {
  test("today's menu loads all three meals with their dishes", async ({ page }) => {
    await signIn(page, STUDENT, PASSWORD, /\/menu$/);

    for (const meal of ["Breakfast", "Lunch", "Dinner"] as Meal[]) {
      const card = mealCard(page, meal);
      await expect(card).toBeVisible();
      // A served meal is rateable and lists its dishes.
      await expect(card.getByRole("button", { name: "Rate 1 star" })).toBeVisible();
      await expect(card.locator("ul li").first()).toBeVisible();
    }

    await expect(mealCard(page, "Lunch").getByText("Dal Tadka")).toBeVisible();
  });

  test("a rating is saved against its own meal", async ({ page }) => {
    // A fresh student proves the rating is new; the meal still has other people's.
    await page.goto("/signup");
    await page.getByLabel("Full name").fill("E2E Rater");
    await page
      .getByLabel("Email")
      .fill(`e2e-rater-${Date.now()}@messmate.test`);
    await page.getByLabel("Password").fill("Testing@123");
    await page.getByRole("button", { name: "Create account" }).click();

    // Signup no longer asks for a mess: the picker comes straight after it.
    await expect(page).toHaveURL(/\/join-mess$/);
    await page
      .locator("li")
      .filter({ hasText: "Sunrise Hostel Mess" })
      .getByRole("button", { name: "Join" })
      .click();
    await expect(page).toHaveURL(/\/menu$/);

    const lunch = mealCard(page, "Lunch");
    await expect(lunch.getByText("Tap to rate")).toBeVisible();

    const averageLine = lunch.locator("p").filter({ hasText: /\d\.\d · \d+ ratings?/ });
    const before = await averageLine.innerText();

    await lunch.getByRole("button", { name: "Rate 4 stars" }).click();
    await expect(lunch.getByText("You rated 4/5")).toBeVisible();
    // The meal's own aggregate moved because of this rating.
    await expect(averageLine).not.toHaveText(before);

    // Survives a reload, and the other meals are untouched.
    await page.reload();
    await expect(mealCard(page, "Lunch").getByText("You rated 4/5")).toBeVisible();
    await expect(mealCard(page, "Breakfast").getByText("Tap to rate")).toBeVisible();
    await expect(mealCard(page, "Dinner").getByText("Tap to rate")).toBeVisible();
  });
});

test.describe("admin visibility", () => {
  test("feedback written by a student shows up in the admin table", async ({
    page,
  }) => {
    const comment =
      "E2E feedback: the dal needs more salt and the roti came out cold.";

    await signIn(page, STUDENT, PASSWORD, /\/menu$/);
    const lunch = mealCard(page, "Lunch");
    await lunch.getByLabel("Your comment on this meal").fill(comment);
    await lunch.getByRole("button", { name: "Save comment" }).click();
    await expect(lunch.getByText("Saved")).toBeVisible();

    await signOut(page);
    await signIn(page, ADMIN, PASSWORD, /\/admin$/);
    await page.goto("/admin/feedback");

    await expect(
      page.getByRole("heading", { name: "Every comment, in one place" }),
    ).toBeVisible();
    const row = page.locator("tr").filter({ hasText: comment });
    await expect(row).toBeVisible();
    await expect(row).toContainText("Aarav Sharma");
  });

  test("a student report reaches the admin inbox and can be triaged", async ({
    page,
  }) => {
    const description =
      "E2E report: the serving counter was not wiped between meals.";

    await signIn(page, STUDENT, PASSWORD, /\/menu$/);
    await page.goto("/report");
    await expect(
      page.getByRole("heading", { name: "Report a problem" }),
    ).toBeVisible();

    await page.getByLabel("What is it about?").selectOption("hygiene");
    await page.getByLabel("What happened?").fill(description);
    await page.getByRole("button", { name: "Send report" }).click();
    await expect(page.getByText("Report received.")).toBeVisible();

    await signOut(page);
    await signIn(page, ADMIN, PASSWORD, /\/admin$/);
    await page.goto("/admin/reports");

    const item = page.locator("li").filter({ hasText: description });
    await expect(item).toBeVisible();

    await item.getByRole("combobox").selectOption("resolved");
    await item.getByRole("button", { name: "Update" }).click();

    // The new status is persisted, not just selected in the form.
    await page.reload();
    const updated = page.locator("li").filter({ hasText: description });
    await expect(updated.getByRole("combobox")).toHaveValue("resolved");
    await expect(
      updated.locator("span.chip").filter({ hasText: "Resolved" }),
    ).toBeVisible();
  });
});

test.describe("menu manager", () => {
  test("a meal can be hidden and restored without losing its ratings", async ({
    page,
  }) => {
    const today = todayISO();

    await signIn(page, ADMIN, PASSWORD, /\/admin$/);
    await page.goto("/admin/menu");

    await page.getByRole("button", { name: `Hide lunch on ${today}` }).click();
    await expect(
      page.getByRole("heading", { name: "Hidden meals" }),
    ).toBeVisible();

    await page.getByRole("button", { name: "Restore" }).first().click();
    await expect(
      page.getByRole("heading", { name: "Hidden meals" }),
    ).toHaveCount(0);

    // The restored meal is served again, with the ratings it already had.
    await signOut(page);
    await signIn(page, STUDENT, PASSWORD, /\/menu$/);
    const lunch = mealCard(page, "Lunch");
    await expect(lunch).toBeVisible();
    await expect(lunch.getByText(/\d · \d+ ratings?/)).toBeVisible();
  });

  test("next week can be filled from this week's menus", async ({ page }) => {
    await signIn(page, ADMIN, PASSWORD, /\/admin$/);
    await page.goto("/admin/menu");

    await page.getByRole("button", { name: "Copy last week" }).click();
    await expect(
      page.getByText(/Copied \d+ meals? from last week\./),
    ).toBeVisible();
  });
});

test.describe("moderation and notifications", () => {
  test("a hidden comment disappears from the public mess page", async ({
    page,
  }) => {
    const comment = `E2E moderation ${Date.now()}: the rice was cold again.`;

    await signIn(page, STUDENT, PASSWORD, /\/menu$/);
    const lunch = mealCard(page, "Lunch");
    await lunch.getByLabel("Your comment on this meal").fill(comment);
    await lunch.getByRole("button", { name: "Save comment" }).click();
    await expect(lunch.getByText("Saved")).toBeVisible();

    await signOut(page);
    await signIn(page, ADMIN, PASSWORD, /\/admin$/);
    await page.goto("/admin/feedback");

    const row = page.locator("tr").filter({ hasText: comment });
    await row.getByRole("button", { name: "Hide" }).click();
    await expect(
      page.locator("tr").filter({ hasText: comment }),
    ).toContainText("Hidden from public");

    // The public mess page no longer shows the student's words.
    await page.goto("/messes/sunrise");
    await expect(page.getByText(comment)).toHaveCount(0);
  });

  test("a report status change reaches the student as a notification", async ({
    page,
  }) => {
    const description = `E2E notify ${Date.now()}: the water dispenser leaks.`;

    await signIn(page, STUDENT, PASSWORD, /\/menu$/);
    await page.goto("/report");
    await page.getByLabel("What is it about?").selectOption("hygiene");
    await page.getByLabel("What happened?").fill(description);
    await page.getByRole("button", { name: "Send report" }).click();
    await expect(page.getByText("Report received.")).toBeVisible();

    await signOut(page);
    await signIn(page, ADMIN, PASSWORD, /\/admin$/);
    await page.goto("/admin/reports");

    const item = page.locator("li").filter({ hasText: description });
    await item.getByRole("combobox").selectOption("resolved");
    await item.getByRole("button", { name: "Update" }).click();

    await signOut(page);
    await signIn(page, STUDENT, PASSWORD, /\/menu$/);
    await page.goto("/notifications");

    await expect(
      page.getByRole("heading", { name: "Notifications" }),
    ).toBeVisible();
    // More than one of this student's reports may already be resolved, so
    // check that the notification exists rather than that it is the only one.
    await expect(
      page.getByText("Report resolved", { exact: true }).first(),
    ).toBeVisible();
  });
});

test.describe("mobile", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("the menu is usable on a phone", async ({ page }) => {
    await signIn(page, STUDENT, PASSWORD, /\/menu$/);

    await expect(
      page.getByRole("heading", { name: "Sunrise Hostel Mess" }),
    ).toBeVisible();
    await expect(page.locator("article")).toHaveCount(3);
    await expect(
      mealCard(page, "Lunch").getByRole("button", { name: "Rate 1 star" }),
    ).toBeVisible();
  });
});

test.describe("joining a mess", () => {
  test("a new account can set up its own mess and run it", async ({ page }) => {
    const stamp = Date.now();
    const email = `e2e-founder-${stamp}@messmate.test`;
    const messName = `E2E Kitchen ${stamp}`;

    await page.goto("/signup");
    await page.getByLabel("Full name").fill("Mess Founder");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill("Founder@12345");
    await page.getByRole("button", { name: "Create account" }).click();

    // Signing up no longer asks for a mess: the picker follows the account.
    await expect(page).toHaveURL(/\/join-mess$/);
    await expect(
      page.getByRole("heading", { name: "Pick your mess" }),
    ).toBeVisible();

    // Every field is filled each time: a server action resets uncontrolled
    // inputs, so a retry cannot rely on what the previous attempt typed.
    const setUpMess = async (name: string) => {
      await page.getByLabel("Mess name").fill(name);
      await page.getByLabel("Location").fill("Warje, Pune");
      await page.getByLabel("Price per meal (₹)").fill("70");
      await page.getByRole("button", { name: "Set up my mess" }).click();
    };

    // A listed name is refused, so an existing mess cannot be impersonated.
    await setUpMess("  Sunrise   Hostel Mess ");
    await expect(page.getByText(/already listed/)).toBeVisible();

    // A fresh name goes through, and whoever sets it up runs it.
    await setUpMess(messName);
    await expect(page).toHaveURL(/\/admin$/);
    // The console header names the mess they now run (the audit card mentions it
    // too, hence the exact match).
    await expect(page.getByText(messName, { exact: true })).toBeVisible();

    // The new mess is what the public directory lists.
    await page.goto("/messes");
    await expect(page.getByText(messName).first()).toBeVisible();
  });
});

test.describe("access control", () => {
  test("a signed-in student cannot open the admin console", async ({ page }) => {
    await signIn(page, STUDENT, PASSWORD, /\/menu$/);

    await page.goto("/admin");
    await expect(page).toHaveURL(/\/menu$/);
    await expect(
      page.getByRole("heading", { name: "How the kitchen is doing" }),
    ).toHaveCount(0);

    await page.goto("/admin/feedback");
    await expect(page).toHaveURL(/\/menu$/);
    await expect(
      page.getByRole("heading", { name: "Every comment, in one place" }),
    ).toHaveCount(0);
  });

  test("a signed-out visitor is sent to the login page", async ({ page }) => {
    await page.goto("/menu");
    await expect(page).toHaveURL(/\/login$/);
  });
});

test.describe("access", () => {
  test("an admin can create a student account that works immediately", async ({
    page,
  }) => {
    const email = `e2e-access-${Date.now()}@messmate.test`;
    const password = "Access@12345";

    await signIn(page, ADMIN, PASSWORD, /\/admin$/);
    await page.goto("/admin/access");

    await expect(
      page.getByRole("heading", { name: "Who can sign in" }),
    ).toBeVisible();

    await page.getByLabel("Full name").fill("Access Student");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Temporary password").fill(password);
    await page.getByRole("button", { name: "Create access" }).click();

    await expect(
      page.getByText(/Access created for Access Student/),
    ).toBeVisible();

    await signOut(page);
    await signIn(page, email, password, /\/menu$/);
    await expect(
      page.getByRole("heading", { name: "Sunrise Hostel Mess" }),
    ).toBeVisible();
  });

  // Last on purpose: it locks the shared student account while it runs.
  test("a locked-out student can be unlocked by the admin", async ({ page }) => {
    await page.goto("/login");

    for (let attempt = 0; attempt < 8; attempt += 1) {
      await signIn(page, STUDENT, "WrongPassword123");
    }

    // The ninth attempt is refused before the password is even checked.
    await signIn(page, STUDENT, PASSWORD);
    await expect(page.getByText(/Too many failed attempts/)).toBeVisible();

    await signIn(page, ADMIN, PASSWORD, /\/admin$/);
    await page.goto("/admin/access");

    const row = page.locator("li").filter({ hasText: STUDENT });
    await expect(row).toContainText(/Locked/);
    await row.getByRole("button", { name: "Unlock" }).click();

    await expect(
      page.locator("li").filter({ hasText: STUDENT }),
    ).toContainText("No failed sign-ins");

    await signOut(page);
    await signIn(page, STUDENT, PASSWORD, /\/menu$/);
    await expect(
      page.getByRole("heading", { name: "Sunrise Hostel Mess" }),
    ).toBeVisible();
  });
});
