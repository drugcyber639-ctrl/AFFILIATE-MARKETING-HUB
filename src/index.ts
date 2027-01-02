import "dotenv/config";
import express from "express";
import { Bot, InlineKeyboard, webhookCallback } from "grammy";
import { Pool } from "pg";
import { createHmac, timingSafeEqual, createHash } from "node:crypto";

const token = process.env.BOT_TOKEN;
const webhookSecret = process.env.WEBHOOK_SECRET;
const port = Number(process.env.PORT || 10000);
const renderUrl = process.env.RENDER_EXTERNAL_URL?.replace(/\/$/, "");
const adminChatId = process.env.ADMIN_CHAT_ID;
const databaseUrl = process.env.DATABASE_URL;
const adminDashboardPassword = process.env.ADMIN_DASHBOARD_PASSWORD;
const db = databaseUrl ? new Pool({ connectionString: databaseUrl, ssl: { rejectUnauthorized: false }, max: 5 }) : null;

type Enquiry = { step: number; answers: string[] };
const enquiries = new Map<number, Enquiry>();
const questions = [
  "1/5 What is your business name?",
  "2/5 What type of business do you run? (For example: restaurant, shop, hotel, school or real estate.)",
  "3/5 Which country is your business in?",
  "4/5 What should the bot do? (For example: take orders, accept bookings, show products or answer customer questions.)",
  "5/5 What is your approximate budget and best contact method? You can write both in one message."
];

async function beginEnquiry(ctx: { chat: { id: number }; reply: (text: string) => Promise<unknown> }) {
  enquiries.set(ctx.chat.id, { step: 0, answers: [] });
  await ctx.reply("🤖 Let’s prepare your custom Telegram bot request. I’ll ask five short questions.\n\n" + questions[0] + "\n\nSend /cancel to stop.");
}

if (!token) {
  throw new Error("BOT_TOKEN is required. Add it to your hosting environment variables.");
}
if (!webhookSecret || !/^[A-Za-z0-9_-]{1,256}$/.test(webhookSecret)) {
  throw new Error("WEBHOOK_SECRET is required and must contain 1-256 letters, numbers, underscores or hyphens.");
}

const bot = new Bot(token);
const app = express();

// Serve the public marketplace homepage alongside the Telegram webhook.
app.use(express.static("public"));

// Telegram sends webhook updates as JSON. Parse the request body before
// grammY's Express adapter reads req.body.
app.use(express.json({ limit: "32kb" }));

const mainMenu = () =>
  new InlineKeyboard()
    .text("🔥 Hot deals", "deals").text("🛍️ Products", "products").row()
    .text("🗂️ Categories", "categories").text("🤖 Custom bots", "custombots").row()
    .text("✨ AI tools", "aitools").text("💼 Services", "services").row()
    .text("💵 Pricing", "pricing").text("📁 Portfolio", "portfolio").row()
    .text("📩 Contact", "contact").text("ℹ️ About", "about");

const welcome =
  "🌍 Welcome to Smart Affiliate Hub!\n\n" +
  "Discover useful products, digital tools and services, or enquire about a custom Telegram bot for your business.\n\n" +
  "Choose an option below to get started.";

bot.command("start", async (ctx) => {
  await ctx.reply(welcome, { reply_markup: mainMenu() });
});

bot.command("admin", async (ctx) => {
  const sender = ctx.from;
  if (!sender || !adminChatId || !/^-?\d+$/.test(adminChatId) || ctx.chat.id !== Number(adminChatId)) {
    await ctx.reply("This command is for the bot administrator only.");
    return;
  }
  await ctx.reply("Admin verified. Your numeric Telegram chat ID is: " + ctx.chat.id + "\n\nKeep this number private. We will add it to Render as ADMIN_CHAT_ID so customer enquiries can reach you.");
});
bot.command("custombots", async (ctx) => {
  await beginEnquiry(ctx);
});

bot.command("cancel", async (ctx) => {
  enquiries.delete(ctx.chat.id);
  await ctx.reply("Your enquiry has been cancelled. You can restart anytime with /custombots.");
});

bot.command("help", async (ctx) => {
  await ctx.reply(
    "Use the menu to explore the marketplace or learn about our custom bot services. " +
    "For assistance, choose Contact."
  );
});

bot.command("about", async (ctx) => {
  await ctx.reply(
    "Smart Affiliate Hub brings together product and software recommendations and custom Telegram bot development. " +
    "Some future marketplace links may be affiliate links; any such links will be clearly identified."
  );
});

bot.command("deals", async (ctx) => {
  await ctx.reply(featuredOfferMessage, { reply_markup: nubiaProductMenu() });
});
const nubiaReferralLink = "https://intl.nubia.com/?ref=mze1njm&utm_source=inhouse&utm_medium=affiliate&utm_campaign=mze1njm";
const nubiaProductMenu = () =>
  new InlineKeyboard()
    .url("📱 Explore nubia official store", nubiaReferralLink).row()
    .url("🌐 Browse Smart Affiliate Hub", "https://italywe.online/products.html").row()
    .text("⬅️ Main menu", "back_main");

const featuredOfferMessage =
  "🔥 FEATURED PARTNER: nubia\\n\\nExplore nubia's official smartphone range and check current products, prices and availability on the brand's website.\\n\\nBrowse our catalogue: https://italywe.online/products.html\\n\\nAffiliate disclosure: Smart Affiliate Hub may earn a commission from qualifying purchases through our referral link.";

bot.command("products", async (ctx) => {
  await ctx.reply(
    "🛍️ FEATURED PARTNER: nubia\n\nExplore nubia's official smartphone range, product details and availability.\n\nSmart Affiliate Hub may earn a commission from qualifying purchases made through our referral link.",
    { reply_markup: nubiaProductMenu() }
  );
});
const categoryMenu = () =>
  new InlineKeyboard()
    .text("📱 Electronics & Technology", "cat_tech").row()
    .text("👗 Fashion & Beauty", "cat_fashion").row()
    .text("🏡 Home & Lifestyle", "cat_home").row()
    .text("🤖 AI Tools & Software", "cat_ai").row()
    .text("🎓 Courses & Learning", "cat_learning").row()
    .text("📚 Digital Products", "cat_digital").row()
    .text("⬅️ Main menu", "back_main");

bot.command("categories", async (ctx) => {
  await ctx.reply("🗂️ Explore our marketplace categories. Listings will appear after we verify the products and merchant links.", { reply_markup: categoryMenu() });
});
bot.command("aitools", async (ctx) => {
  await ctx.reply("✨ Our AI tools directory is coming soon. We will add verified tools, pricing information and referral disclosures.", { reply_markup: mainMenu() });
});
bot.command("services", async (ctx) => {
  await ctx.reply("💼 Planned services: custom Telegram bots, shop/catalogue bots, booking bots, customer-support automation and integrations.", { reply_markup: mainMenu() });
});
bot.command("pricing", async (ctx) => {
  await ctx.reply("💵 Custom bot pricing is quoted after we understand the features, integrations and ongoing support required. Contact us for a project estimate.", { reply_markup: mainMenu() });
});
bot.command("portfolio", async (ctx) => {
  await ctx.reply("📁 Demonstrations will be published here after our sample bots are built and tested.", { reply_markup: mainMenu() });
});
bot.command("contact", async (ctx) => {
  await ctx.reply("📩 To enquire, reply with your business name, country, the type of bot you need and the features you want. Please do not send passwords, API tokens or payment-card details.");
});

bot.callbackQuery("about", async (ctx) => {
  await ctx.answerCallbackQuery();
  await ctx.reply("Smart Affiliate Hub combines a global discovery marketplace with custom Telegram bot development. Affiliate relationships will be disclosed where applicable.");
});
bot.callbackQuery("contact", async (ctx) => {
  await ctx.answerCallbackQuery();
  await ctx.reply("📩 Tell us your business name, country, desired bot type and required features. Never send passwords, API tokens or payment-card details.");
});
bot.callbackQuery("custombots", async (ctx) => {
  await ctx.answerCallbackQuery();
  if (!ctx.chat) {
    await ctx.reply("Please open this bot in a private chat to start your custom bot enquiry.");
    return;
  }
  await beginEnquiry({ chat: { id: ctx.chat.id }, reply: (text) => ctx.reply(text) });
});
bot.callbackQuery("pricing", async (ctx) => {
  await ctx.answerCallbackQuery();
  await ctx.reply("💵 Pricing depends on features, integrations and support. Contact us for a tailored estimate.");
});
bot.callbackQuery("portfolio", async (ctx) => {
  await ctx.answerCallbackQuery();
  await ctx.reply("📁 Demonstrations will be added after sample bots are built and tested.");
});
bot.callbackQuery("back_main", async (ctx) => {
  await ctx.answerCallbackQuery();
  await ctx.reply(welcome, { reply_markup: mainMenu() });
});

const categoryDescriptions: Record<string, string> = {
  cat_tech: "📱 Electronics & Technology\\n\\nFeatured partner: nubia. Explore smartphones and check current products and availability on the official store.\\n\\nBrowse: https://italywe.online/products.html",
  cat_fashion: "👗 Fashion & Beauty\n\nExplore clothing, shoes, accessories, skincare and beauty products. Verified listings are coming soon.",
  cat_home: "🏡 Home & Lifestyle\n\nExplore home essentials, kitchen items, décor and everyday lifestyle products. Verified listings are coming soon.",
  cat_ai: "🤖 AI Tools & Software\n\nExplore AI assistants, productivity tools, business software and useful subscriptions. Verified listings are coming soon.",
  cat_learning: "🎓 Courses & Learning\n\nExplore online courses, professional skills and learning resources. Verified listings are coming soon.",
  cat_digital: "📚 Digital Products\n\nExplore ebooks, templates, design assets and other digital resources. Verified listings are coming soon."
};

bot.callbackQuery(/^cat_(tech|fashion|home|ai|learning|digital)$/, async (ctx) => {
  await ctx.answerCallbackQuery();
  const description = categoryDescriptions[ctx.callbackQuery.data];
  await ctx.reply(description + "\n\nUse /categories to explore another category.", { reply_markup: categoryMenu() });
});

bot.callbackQuery(["deals", "products", "categories", "aitools", "services"], async (ctx) => {
  await ctx.answerCallbackQuery();
  if (ctx.callbackQuery.data === "categories") {
    await ctx.reply("🗂️ Choose a category:", { reply_markup: categoryMenu() });
    return;
  }
  if (ctx.callbackQuery.data === "products") {
    await ctx.reply(
      "🛍️ FEATURED PARTNER: nubia\n\nExplore nubia's official smartphone range, product details and availability.\n\nBrowse the catalogue: https://italywe.online/products.html\n\nSmart Affiliate Hub may earn a commission from qualifying purchases made through our referral link.",
      { reply_markup: nubiaProductMenu() }
    );
    return;
  }
  if (ctx.callbackQuery.data === "deals") {
    await ctx.reply(featuredOfferMessage, { reply_markup: nubiaProductMenu() });
    return;
  }
  await ctx.reply("This section is being prepared. We will publish verified listings and useful details here.");
});

bot.on("message:text", async (ctx) => {
  const sender = ctx.from;
  if (!sender) return;
  const enquiry = enquiries.get(ctx.chat.id);
  if (!enquiry || ctx.message.text.startsWith("/")) return;

  const answer = ctx.message.text.trim();
  if (!answer) {
    await ctx.reply("Please enter an answer, or send /cancel to stop.");
    return;
  }

  enquiry.answers.push(answer);
  enquiry.step += 1;

  if (enquiry.step < questions.length) {
    await ctx.reply(questions[enquiry.step]);
    return;
  }

  enquiries.delete(ctx.chat.id);
  const username = sender.username ? "@" + sender.username : "Not provided";
  const summary =
    "📥 NEW CUSTOM BOT ENQUIRY\n\n" +
    "Customer: " + (sender.first_name || "Telegram user") + "\n" +
    "Telegram: " + username + "\n" +
    "Chat ID: " + ctx.chat.id + "\n\n" +
    "Business: " + enquiry.answers[0] + "\n" +
    "Business type: " + enquiry.answers[1] + "\n" +
    "Country: " + enquiry.answers[2] + "\n" +
    "Requested features: " + enquiry.answers[3] + "\n" +
    "Budget/contact: " + enquiry.answers[4];

  if (adminChatId && /^-?\d+$/.test(adminChatId)) {
    try {
      await bot.api.sendMessage(Number(adminChatId), summary);
      await ctx.reply("✅ Thank you! Your request has been sent to our team. We’ll contact you about the next steps.");
    } catch (error) {
      console.error("Could not notify admin about enquiry:", error);
      await ctx.reply("Your answers were received, but our team notification failed. Please try again later or use /contact.");
    }
  } else {
    console.log(summary);
    await ctx.reply("✅ Thank you! Your answers have been received. Our team notification is being configured; please check back soon.");
  }
});

bot.catch((err) => {
  console.error("Telegram bot error:", err.error);
});


// Admin dashboard authentication. The password is supplied only through Render env vars.
const adminCookieName = "sah_admin";
const loginAttempts = new Map<string, { count: number; resetAt: number }>();
function safeEqualText(a: string, b: string): boolean {
  const ah = createHash("sha256").update(a).digest();
  const bh = createHash("sha256").update(b).digest();
  return timingSafeEqual(ah, bh);
}
function signAdminSession(expiry: number): string {
  const payload = String(expiry);
  const signature = createHmac("sha256", adminDashboardPassword || "").update(payload).digest("hex");
  return payload + "." + signature;
}
function validAdminSession(cookieHeader: string | undefined): boolean {
  if (!adminDashboardPassword || !cookieHeader) return false;
  const pair = cookieHeader.split(";").map(v => v.trim()).find(v => v.startsWith(adminCookieName + "="));
  if (!pair) return false;
  const value = decodeURIComponent(pair.slice(adminCookieName.length + 1));
  const [expiryText, signature] = value.split(".");
  const expiry = Number(expiryText);
  if (!Number.isSafeInteger(expiry) || expiry < Date.now() || !signature) return false;
  const expected = createHmac("sha256", adminDashboardPassword).update(expiryText).digest("hex");
  return safeEqualText(signature, expected);
}
function requireAdmin(req: express.Request, res: express.Response, next: express.NextFunction) {
  if (!validAdminSession(req.headers.cookie)) {
    res.status(401).json({ ok: false, message: "Admin sign-in required." });
    return;
  }
  next();
}
function validProductInput(body: any): boolean {
  if (!body || typeof body !== "object") return false;
  const fields = ["name", "description", "category", "merchant", "affiliateUrl"];
  if (fields.some(key => typeof body[key] !== "string")) return false;
  if (!body.name.trim() || body.name.length > 160 || body.description.length > 2000 ||
      !body.category.trim() || body.category.length > 80 || !body.merchant.trim() ||
      body.merchant.length > 120 || body.affiliateUrl.length > 2048) return false;
  try {
    const url = new URL(body.affiliateUrl);
    if (url.protocol !== "https:" && url.protocol !== "http:") return false;
    if (url.username || url.password) return false;
  } catch { return false; }
  return true;
}
app.post("/api/admin/login", (req, res) => {
  if (!adminDashboardPassword) {
    res.status(503).json({ ok: false, message: "Admin dashboard password is not configured in hosting settings." });
    return;
  }
  const ip = req.ip || "unknown";
  const now = Date.now();
  const attempt = loginAttempts.get(ip);
  if (attempt && attempt.resetAt > now && attempt.count >= 8) {
    res.status(429).json({ ok: false, message: "Too many sign-in attempts. Try again in 15 minutes." });
    return;
  }
  const state = !attempt || attempt.resetAt <= now ? { count: 0, resetAt: now + 15 * 60 * 1000 } : attempt;
  state.count += 1;
  loginAttempts.set(ip, state);
  const password = typeof req.body?.password === "string" ? req.body.password : "";
  if (!safeEqualText(password, adminDashboardPassword)) {
    res.status(401).json({ ok: false, message: "Incorrect password." });
    return;
  }
  loginAttempts.delete(ip);
  const expiry = Date.now() + 8 * 60 * 60 * 1000;
  res.cookie(adminCookieName, signAdminSession(expiry), {
    httpOnly: true, secure: true, sameSite: "strict", path: "/", maxAge: 8 * 60 * 60 * 1000
  });
  res.json({ ok: true });
});
app.post("/api/admin/logout", requireAdmin, (_req, res) => {
  res.clearCookie(adminCookieName, { httpOnly: true, secure: true, sameSite: "strict", path: "/" });
  res.json({ ok: true });
});
app.get("/api/admin/session", requireAdmin, (_req, res) => res.json({ ok: true }));
app.get("/api/admin/products", requireAdmin, async (_req, res) => {
  if (!db) { res.status(503).json({ ok: false, message: "Database is unavailable." }); return; }
  try {
    const result = await db.query('SELECT id, name, description, category, merchant, affiliate_url AS "affiliateUrl", active, created_at AS "createdAt", updated_at AS "updatedAt" FROM products ORDER BY created_at DESC');
    res.json({ ok: true, products: result.rows });
  } catch (error) {
    console.error("Admin product list failed:", error);
    res.status(500).json({ ok: false, message: "Could not load products." });
  }
});
app.post("/api/admin/products", requireAdmin, async (req, res) => {
  if (!db) { res.status(503).json({ ok: false, message: "Database is unavailable." }); return; }
  if (!validProductInput(req.body)) { res.status(400).json({ ok: false, message: "Check the product fields and use a valid HTTP or HTTPS affiliate URL." }); return; }
  try {
    const b = req.body;
    const result = await db.query('INSERT INTO products (name, description, category, merchant, affiliate_url, active) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id, name, description, category, merchant, affiliate_url AS "affiliateUrl", active', [b.name.trim(), b.description.trim(), b.category.trim().toLowerCase(), b.merchant.trim(), b.affiliateUrl.trim(), b.active !== false]);
    res.status(201).json({ ok: true, product: result.rows[0] });
  } catch (error) {
    console.error("Admin product create failed:", error);
    res.status(500).json({ ok: false, message: "Could not create product." });
  }
});
app.patch("/api/admin/products/:id", requireAdmin, async (req, res) => {
  if (!db) { res.status(503).json({ ok: false, message: "Database is unavailable." }); return; }
  const productId = String(req.params.id);
  if (!/^\d+$/.test(productId) || !validProductInput(req.body) || typeof req.body.active !== "boolean") {
    res.status(400).json({ ok: false, message: "Invalid product details or ID." }); return;
  }
  try {
    const b = req.body;
    const result = await db.query('UPDATE products SET name=$1, description=$2, category=$3, merchant=$4, affiliate_url=$5, active=$6, updated_at=NOW() WHERE id=$7 RETURNING id, name, description, category, merchant, affiliate_url AS "affiliateUrl", active', [b.name.trim(), b.description.trim(), b.category.trim().toLowerCase(), b.merchant.trim(), b.affiliateUrl.trim(), b.active, productId]);
    if (!result.rowCount) { res.status(404).json({ ok: false, message: "Product not found." }); return; }
    res.json({ ok: true, product: result.rows[0] });
  } catch (error) {
    console.error("Admin product update failed:", error);
    res.status(500).json({ ok: false, message: "Could not update product." });
  }
});

app.get("/health", (_req, res) => {
  res.status(200).json({ ok: true, service: "Smart Affiliate Hub", databaseConfigured: Boolean(db) });
});

app.get("/api/products", async (_req, res) => {
  if (!db) { res.status(503).json({ ok: false, message: "Product catalogue database is not configured." }); return; }
  try {
    const result = await db.query('SELECT id, name, description, category, merchant, affiliate_url AS "affiliateUrl" FROM products WHERE active = TRUE ORDER BY created_at DESC');
    res.json({ ok: true, products: result.rows });
  } catch (error) {
    console.error("Product catalogue query failed:", error);
    res.status(500).json({ ok: false, message: "Could not load products." });
  }
});

app.post("/telegram/webhook", webhookCallback(bot, "express", { secretToken: webhookSecret }));

async function start() {
  if (db) {
    await db.query("CREATE TABLE IF NOT EXISTS products (id BIGSERIAL PRIMARY KEY, name TEXT NOT NULL, description TEXT NOT NULL, category TEXT NOT NULL, merchant TEXT NOT NULL, affiliate_url TEXT NOT NULL, active BOOLEAN NOT NULL DEFAULT TRUE, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW())");
    await db.query("INSERT INTO products (name, description, category, merchant, affiliate_url) SELECT $1, $2, $3, $4, $5 WHERE NOT EXISTS (SELECT 1 FROM products WHERE merchant = $4 AND name = $1)", ["Explore nubia smartphones", "Explore the official smartphone range, product specifications and current availability.", "electronics", "nubia", nubiaReferralLink]);
    console.log("PostgreSQL connected; product catalogue schema is ready.");
  } else { console.warn("DATABASE_URL is not set; product API will be unavailable."); }
  app.listen(port, "0.0.0.0", async () => {
    console.log(`Smart Affiliate Hub server listening on port ${port}`);
    if (renderUrl) {
      const webhookUrl = `${renderUrl}/telegram/webhook`;
      await bot.api.setWebhook(webhookUrl, { secret_token: webhookSecret });
      console.log("Telegram webhook configured.");
    } else { console.warn("RENDER_EXTERNAL_URL is not set; webhook was not configured. Set it on Render."); }
  });
}

start().catch((error) => {
  console.error("Startup failed:", error);
  process.exit(1);
});
