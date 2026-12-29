import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// Lightweight .env.local loader so we don't need an extra dotenv dependency.
function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIdx = line.indexOf("=");
    if (eqIdx <= 0) continue;
    const key = line.slice(0, eqIdx).trim();
    let value = line.slice(eqIdx + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = value;
    }
  }
}

function generateQrToken(): string {
  // 24 random bytes -> 32 URL-safe characters (unguessable)
  return crypto.randomBytes(24).toString("base64url");
}

function requireEnv(name: string): string {
  const val = process.env[name]?.trim();
  if (!val) {
    throw new Error(
      `Missing ${name}. Please add it to .env.local before running npm run seed.`
    );
  }
  return val;
}

async function ensureAuthUser(
  admin: SupabaseClient,
  email: string,
  password: string,
  displayName: string
): Promise<string> {
  // Check existing users cleanly by listing (small demo user count)
  const { data: listData, error: listError } =
    await admin.auth.admin.listUsers({ page: 1, perPage: 200 });
  if (listError) throw listError;

  const existing = listData.users.find(
    (u) => u.email?.toLowerCase() === email.toLowerCase()
  );
  if (existing) {
    // Update password & metadata so re-seeding stays consistent with .env.local
    const { error: updateError } = await admin.auth.admin.updateUserById(
      existing.id,
      {
        password,
        email_confirm: true,
        user_metadata: { display_name: displayName },
      }
    );
    if (updateError) throw updateError;
    return existing.id;
  }

  const { data: created, error: createError } =
    await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { display_name: displayName },
    });
  if (createError || !created.user) {
    throw createError ?? new Error(`Failed to create user ${email}`);
  }
  return created.user.id;
}

interface SeedDish {
  slug: string;
  categorySlug: string;
  name_en: string;
  name_mr: string;
  name_hi: string;
  description_en: string;
  description_mr: string;
  description_hi: string;
  price_paise: number;
  is_veg: boolean;
  serving_vessel: "plate" | "bowl" | "glass";
  portion_size: string;
  serves_label: string;
  image_url: string;
  sort_order: number;
}

const DEMO_CATEGORIES = [
  {
    slug: "starters",
    name_en: "Starters",
    name_mr: "स्टार्टर्स",
    name_hi: "स्टार्टर",
    sort_order: 1,
  },
  {
    slug: "mains",
    name_en: "Mains",
    name_mr: "मुख्य जेवण",
    name_hi: "मुख्य व्यंजन",
    sort_order: 2,
  },
  {
    slug: "breads-rice",
    name_en: "Breads & Rice",
    name_mr: "रोटी आणि भात",
    name_hi: "रोटी और चावल",
    sort_order: 3,
  },
  {
    slug: "drinks-desserts",
    name_en: "Drinks & Desserts",
    name_mr: "पेये आणि गोड पदार्थ",
    name_hi: "पेय और मिठाई",
    sort_order: 4,
  },
];

const DEMO_DISHES: SeedDish[] = [
  {
    slug: "paneer-tikka",
    categorySlug: "starters",
    name_en: "Paneer Tikka",
    name_mr: "पनीर टिक्का",
    name_hi: "पनीर टिक्का",
    description_en:
      "Char-grilled cottage cheese cubes marinated in yogurt and tandoori spices with mint chutney.",
    description_mr:
      "दही आणि तंदुरी मसाल्यांत मुरवलेले कोळशावर भाजलेले पनीर, पुदिना चटणीसोबत.",
    description_hi:
      "दही और तंदूरी मसालों में भुने पनीर के टुकड़े, हरी पुदीना चटनी के साथ।",
    price_paise: 26000,
    is_veg: true,
    serving_vessel: "plate",
    portion_size: "6 pcs · 220 g",
    serves_label: "Serves 1–2",
    image_url: "/images/dishes/paneer-tikka.jpg",
    sort_order: 1,
  },
  {
    slug: "chicken-malai-kebab",
    categorySlug: "starters",
    name_en: "Chicken Malai Kebab",
    name_mr: "चिकन मलाई कबाब",
    name_hi: "चिकन मलाई कबाब",
    description_en:
      "Creamy, tender boneless chicken grilled gently with mild cardamom and cheese marinade.",
    description_mr:
      "वेलची आणि चीजच्या सौम्य मसाल्यात मुरवलेले मऊ, क्रीमी चिकन कबाब.",
    description_hi:
      "इलायची और चीज़ के हल्के मसाले में भुना मुलायम क्रीमी चिकन कबाब।",
    price_paise: 32000,
    is_veg: false,
    serving_vessel: "plate",
    portion_size: "6 pcs · 240 g",
    serves_label: "Serves 1–2",
    image_url: "/images/dishes/chicken-malai-kebab.jpg",
    sort_order: 2,
  },
  {
    slug: "kanda-bhaji",
    categorySlug: "starters",
    name_en: "Crispy Kanda Bhaji",
    name_mr: "कुरकुरीत कांदा भजी",
    name_hi: "कुरकुरी कांदा भजिया",
    description_en:
      "Kalyan-style crispy golden onion fritters served with fried green chilies and twin chutneys.",
    description_mr:
      "गरमागरम कुरकुरीत कांदा भजी, तळलेली हिरवी मिरची आणि दोन चटण्यांसोबत.",
    description_hi:
      "गरमागरम कुरकुरी प्याज़ की भजिया, तली हरी मिर्च और दो चटनियों के साथ।",
    price_paise: 14000,
    is_veg: true,
    serving_vessel: "plate",
    portion_size: "180 g",
    serves_label: "Serves 1–2",
    image_url: "/images/dishes/kanda-bhaji.jpg",
    sort_order: 3,
  },
  {
    slug: "dal-tadka",
    categorySlug: "mains",
    name_en: "Dal Tadka",
    name_mr: "डाळ तडका",
    name_hi: "दाल तड़का",
    description_en:
      "Slow-simmered yellow lentils finished with sizzling desi ghee, garlic, cumin, and red chili.",
    description_mr:
      "साजूक तूप, लसूण, जिरे आणि लाल मिरचीच्या खमंग फोडणीसह पिवळी डाळ.",
    description_hi:
      "देसी घी, लहसुन, जीरा और साबुत लाल मिर्च के तड़के वाली पीली दाल।",
    price_paise: 21000,
    is_veg: true,
    serving_vessel: "bowl",
    portion_size: "350 ml",
    serves_label: "Serves 2",
    image_url: "/images/dishes/dal-tadka.jpg",
    sort_order: 4,
  },
  {
    slug: "paneer-butter-masala",
    categorySlug: "mains",
    name_en: "Paneer Butter Masala",
    name_mr: "पनीर बटर मसाला",
    name_hi: "पनीर बटर मसाला",
    description_en:
      "Soft paneer simmered in silky tomato-cashew butter gravy with a touch of kasuri methi.",
    description_mr:
      "टोमॅटो-काजूच्या मऊ लोणीदार ग्रेव्हीत शिजवलेले ताजे पनीर.",
    description_hi:
      "टमाटर और काजू की मखमली बटर ग्रेवी में नरम पनीर के टुकड़े।",
    price_paise: 29000,
    is_veg: true,
    serving_vessel: "bowl",
    portion_size: "350 ml",
    serves_label: "Serves 2",
    image_url: "/images/dishes/paneer-butter-masala.jpg",
    sort_order: 5,
  },
  {
    slug: "chicken-kolhapuri",
    categorySlug: "mains",
    name_en: "Chicken Kolhapuri",
    name_mr: "चिकन कोल्हापुरी",
    name_hi: "चिकन कोल्हापुरी",
    description_en:
      "Bold Maharashtrian chicken curry slow-cooked with roasted coconut and Kolhapuri spices.",
    description_mr:
      "भाजलेले खोबरे आणि झणझणीत कोल्हापुरी मसाल्यातील अस्सल चिकन रस्सा.",
    description_hi:
      "भुने नारियल और तीखे कोल्हापुरी मसालों में पकी लाजवाब चिकन करी।",
    price_paise: 34000,
    is_veg: false,
    serving_vessel: "bowl",
    portion_size: "350 ml",
    serves_label: "Serves 2",
    image_url: "/images/dishes/chicken-kolhapuri.jpg",
    sort_order: 6,
  },
  {
    slug: "butter-garlic-naan",
    categorySlug: "breads-rice",
    name_en: "Butter Garlic Naan",
    name_mr: "बटर गार्लिक नान",
    name_hi: "बटर गार्लिक नान",
    description_en:
      "Tandoor-baked leavened flatbread brushed with melted butter, roasted garlic, and coriander.",
    description_mr:
      "तंदुरात भाजलेला मऊ नान, लोणी, लसूण आणि कोथिंबीरीसोबत.",
    description_hi:
      "तंदूर में सिंकी नरम नान, पिघले मक्खन, लहसुन और धनिया के साथ।",
    price_paise: 9000,
    is_veg: true,
    serving_vessel: "plate",
    portion_size: "2 pcs",
    serves_label: "Serves 1",
    image_url: "/images/dishes/butter-garlic-naan.jpg",
    sort_order: 7,
  },
  {
    slug: "veg-dum-biryani",
    categorySlug: "breads-rice",
    name_en: "Veg Dum Biryani",
    name_mr: "व्हेज दम बिर्याणी",
    name_hi: "वेज दम बिरयानी",
    description_en:
      "Fragrant layered saffron basmati rice cooked on dum with seasonal vegetables and raita.",
    description_mr:
      "केशरी बासमती तांदूळ आणि ताज्या भाज्यांची सुगंधी दम बिर्याणी, रायत्यासोबत.",
    description_hi:
      "केसरिया बासमती चावल और ताज़ी सब्ज़ियों की सुगंधित दम बिरयानी, रायते के साथ।",
    price_paise: 27000,
    is_veg: true,
    serving_vessel: "bowl",
    portion_size: "500 g",
    serves_label: "Serves 1–2",
    image_url: "/images/dishes/veg-dum-biryani.jpg",
    sort_order: 8,
  },
  {
    slug: "solkadhi",
    categorySlug: "drinks-desserts",
    name_en: "Solkadhi",
    name_mr: "सोलकढी",
    name_hi: "सोलकढ़ी",
    description_en:
      "Chilled Konkani digestive made with fresh coconut milk, kokum extract, garlic, and cumin.",
    description_mr:
      "ताजे नारळाचे दूध आणि कोकमापासून बनवलेली थंडगार कोकणी सोलकढी.",
    description_hi:
      "ताज़े नारियल दूध और कोकम से बनी ठंडी कोंकणी सोलकढ़ी।",
    price_paise: 8000,
    is_veg: true,
    serving_vessel: "glass",
    portion_size: "250 ml",
    serves_label: "Serves 1",
    image_url: "/images/dishes/solkadhi.jpg",
    sort_order: 9,
  },
  {
    slug: "gulab-jamun",
    categorySlug: "drinks-desserts",
    name_en: "Warm Gulab Jamun",
    name_mr: "गरम गुलाबजामुन",
    name_hi: "गरम गुलाब जामुन",
    description_en:
      "Two golden khoya dumplings soaked in warm cardamom-saffron syrup topped with pistachios.",
    description_mr:
      "वेलची आणि केशराच्या पाकात मुरवलेले दोन गरमागरम खव्याचे गुलाबजामुन.",
    description_hi:
      "इलायची और केसर की गरम चाशनी में डूबे दो मुलायम गुलाब जामुन।",
    price_paise: 11000,
    is_veg: true,
    serving_vessel: "bowl",
    portion_size: "2 pcs",
    serves_label: "Serves 1",
    image_url: "/images/dishes/gulab-jamun.jpg",
    sort_order: 10,
  },
];

async function upsertRestaurant(
  admin: SupabaseClient,
  payload: {
    slug: string;
    name: string;
    name_mr: string;
    name_hi: string;
    city: string;
    demo_upi_id: string;
  }
): Promise<string> {
  const { data, error } = await admin
    .from("restaurants")
    .upsert(payload, { onConflict: "slug" })
    .select("id")
    .single();
  if (error || !data) throw error ?? new Error(`Upsert restaurant failed: ${payload.slug}`);
  return data.id;
}

async function ensureDiningTables(
  admin: SupabaseClient,
  restaurantId: string,
  count: number
): Promise<{ table_number: number; label: string; qr_token: string }[]> {
  const { data: existing, error: fetchError } = await admin
    .from("dining_tables")
    .select("table_number, label, qr_token")
    .eq("restaurant_id", restaurantId)
    .order("table_number", { ascending: true });
  if (fetchError) throw fetchError;

  const existingByNum = new Map(
    (existing ?? []).map((row) => [row.table_number, row])
  );

  for (let num = 1; num <= count; num += 1) {
    if (!existingByNum.has(num)) {
      const qr_token = generateQrToken();
      const label = `Table ${num}`;
      const { error: insertError } = await admin.from("dining_tables").insert({
        restaurant_id: restaurantId,
        table_number: num,
        label,
        qr_token,
        is_active: true,
      });
      if (insertError) throw insertError;
      existingByNum.set(num, { table_number: num, label, qr_token });
    }
  }

  return Array.from(existingByNum.values()).sort(
    (a, b) => a.table_number - b.table_number
  );
}

async function main() {
  loadEnvLocal();

  const supabaseUrl = requireEnv("NEXT_PUBLIC_SUPABASE_URL");
  const serviceRoleKey = requireEnv("SUPABASE_SERVICE_ROLE_KEY");
  const ownerPassword = requireEnv("DEMO_OWNER_PASSWORD");
  const kitchenPassword = requireEnv("DEMO_KITCHEN_PASSWORD");
  const testBistroPassword =
    process.env.DEMO_TEST_BISTRO_PASSWORD?.trim() || ownerPassword;
  const appUrl = (
    process.env.NEXT_PUBLIC_APP_URL?.trim() || "http://localhost:3000"
  ).replace(/\/$/, "");

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  // 1. Primary Demo Restaurant: Sahyadri Spice Kitchen (Kalyan West)
  const sahyadriId = await upsertRestaurant(admin, {
    slug: "sahyadri-spice-kitchen",
    name: "Sahyadri Spice Kitchen",
    name_mr: "सह्याद्री स्पाईस किचन",
    name_hi: "सह्याद्रि स्पाइस किचन",
    city: "Kalyan West",
    demo_upi_id: "demo@upi",
  });

  const sahyadriOwnerId = await ensureAuthUser(
    admin,
    "owner@sahyadri.demo",
    ownerPassword,
    "Rajesh Deshmukh (Owner)"
  );
  const sahyadriKitchenId = await ensureAuthUser(
    admin,
    "kitchen@sahyadri.demo",
    kitchenPassword,
    "Kitchen Staff"
  );

  await admin.from("staff").upsert(
    [
      {
        restaurant_id: sahyadriId,
        user_id: sahyadriOwnerId,
        role: "owner",
        display_name: "Rajesh Deshmukh (Owner)",
      },
      {
        restaurant_id: sahyadriId,
        user_id: sahyadriKitchenId,
        role: "kitchen",
        display_name: "Kitchen Staff",
      },
    ],
    { onConflict: "restaurant_id,user_id" }
  );

  const sahyadriTables = await ensureDiningTables(admin, sahyadriId, 6);

  const categoryMap = new Map<string, string>();
  for (const cat of DEMO_CATEGORIES) {
    const { data, error } = await admin
      .from("categories")
      .upsert(
        { restaurant_id: sahyadriId, ...cat },
        { onConflict: "restaurant_id,slug" }
      )
      .select("id")
      .single();
    if (error || !data) throw error ?? new Error(`Failed category ${cat.slug}`);
    categoryMap.set(cat.slug, data.id);
  }

  for (const dish of DEMO_DISHES) {
    const categoryId = categoryMap.get(dish.categorySlug);
    if (!categoryId) throw new Error(`Missing category ${dish.categorySlug}`);
    const { error } = await admin.from("dishes").upsert(
      {
        restaurant_id: sahyadriId,
        category_id: categoryId,
        slug: dish.slug,
        name_en: dish.name_en,
        name_mr: dish.name_mr,
        name_hi: dish.name_hi,
        description_en: dish.description_en,
        description_mr: dish.description_mr,
        description_hi: dish.description_hi,
        price_paise: dish.price_paise,
        is_veg: dish.is_veg,
        serving_vessel: dish.serving_vessel,
        portion_size: dish.portion_size,
        serves_label: dish.serves_label,
        image_url: dish.image_url,
        is_sample_photo: true,
        is_available: true,
        sort_order: dish.sort_order,
      },
      { onConflict: "restaurant_id,slug" }
    );
    if (error) throw error;
  }

  // 2. Second Test Restaurant for cross-tenant RLS isolation tests (Phase 6)
  const bistroId = await upsertRestaurant(admin, {
    slug: "thane-test-bistro",
    name: "Thane Test Bistro",
    name_mr: "ठाणे टेस्ट बिस्ट्रो",
    name_hi: "ठाणे टेस्ट बिस्ट्रो",
    city: "Thane West",
    demo_upi_id: "testbistro@upi",
  });

  const bistroOwnerId = await ensureAuthUser(
    admin,
    "owner@thane-test.demo",
    testBistroPassword,
    "Thane Test Owner"
  );
  const bistroKitchenId = await ensureAuthUser(
    admin,
    "kitchen@thane-test.demo",
    testBistroPassword,
    "Thane Test Kitchen"
  );

  await admin.from("staff").upsert(
    [
      {
        restaurant_id: bistroId,
        user_id: bistroOwnerId,
        role: "owner",
        display_name: "Thane Test Owner",
      },
      {
        restaurant_id: bistroId,
        user_id: bistroKitchenId,
        role: "kitchen",
        display_name: "Thane Test Kitchen",
      },
    ],
    { onConflict: "restaurant_id,user_id" }
  );

  await ensureDiningTables(admin, bistroId, 2);

  const { data: bistroCat, error: bistroCatErr } = await admin
    .from("categories")
    .upsert(
      {
        restaurant_id: bistroId,
        slug: "test-items",
        name_en: "Test Items",
        name_mr: "चाचणी पदार्थ",
        name_hi: "टेस्ट आइटम",
        sort_order: 1,
      },
      { onConflict: "restaurant_id,slug" }
    )
    .select("id")
    .single();
  if (bistroCatErr || !bistroCat) throw bistroCatErr;

  await admin.from("dishes").upsert(
    [
      {
        restaurant_id: bistroId,
        category_id: bistroCat.id,
        slug: "test-misal-pav",
        name_en: "Test Misal Pav",
        name_mr: "टेस्ट मिसळ पाव",
        name_hi: "टेस्ट मिसल पाव",
        description_en: "Cross-tenant test dish — never visible to Sahyadri guests.",
        description_mr: "चाचणी पदार्थ.",
        description_hi: "टेस्ट डिश।",
        price_paise: 12000,
        is_veg: true,
        serving_vessel: "plate",
        portion_size: "1 plate",
        serves_label: "Serves 1",
        image_url: "",
        is_sample_photo: true,
        is_available: true,
        sort_order: 1,
      },
    ],
    { onConflict: "restaurant_id,slug" }
  );

  console.log("\nSeed complete!");
  console.log("Demo Restaurant: Sahyadri Spice Kitchen (6 tables, 4 categories, 10 dishes)");
  console.log("Test Restaurant: Thane Test Bistro (2 tables, 1 category, 1 dish)");
  console.log("\nGuest table QR URLs (random secret tokens):");
  for (const t of sahyadriTables) {
    console.log(`  Table ${t.table_number}: ${appUrl}/t/${t.qr_token}`);
  }
  console.log("\nStaff accounts created/updated:");
  console.log("  Owner:   owner@sahyadri.demo");
  console.log("  Kitchen: kitchen@sahyadri.demo");
  console.log("  Test R2: owner@thane-test.demo / kitchen@thane-test.demo");
}

main().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
