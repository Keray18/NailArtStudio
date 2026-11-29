import { PrismaClient } from "@prisma/client";
import { SEED_CATEGORIES, SEED_COLLECTIONS, SEED_PRODUCTS } from "../src/data/seedData";
import bcrypt from "bcryptjs";
import dotenv from "dotenv";
import path from "path";

dotenv.config({ path: path.resolve(process.cwd(), ".env") });

if (!process.env.DATABASE_URL) {
  process.env.DATABASE_URL =
    process.env.POSTGRES_PRISMA_DATABASE_URL ||
    process.env.POSTGRES_PRISMA_URL ||
    process.env.POSTGRES_URL ||
    process.env.POSTGRES_DATABASE_URL ||
    process.env.STORAGE_URL;
}

const prisma = new PrismaClient();

export async function runDemonstrationSeed() {
  console.log("\n=======================================================");
  console.log("  THE NAIL LOUNGE — DEMONSTRATION DATA INITIALIZATION");
  console.log("=======================================================\n");

  // 1. Initialize StoreSettings in TEST mode
  console.log("1. Initializing StoreSettings (Demonstration / TEST mode)...");
  await prisma.storeSettings.upsert({
    where: { id: "default" },
    update: {
      orderMode: "TEST",
      minOrderMerchandiseSubtotal: 999.00,
      deliveryRatePerKg: 60.00,
      deliveryBillingMethod: "CEIL_KG",
      packagingWeightGrams: 100,
      deliveryRulesApproved: true,
      merchantUpiVpa: "demo-merchant@okhdfcbank",
      merchantUpiName: "The Nail Lounge (Demo)",
      supportEmail: "demo@thenaillounge.in",
      supportPhone: "+91 98765 00000",
      supportWhatsapp: "+91 98765 00000",
    },
    create: {
      id: "default",
      orderMode: "TEST",
      minOrderMerchandiseSubtotal: 999.00,
      deliveryRatePerKg: 60.00,
      deliveryBillingMethod: "CEIL_KG",
      packagingWeightGrams: 100,
      deliveryRulesApproved: true,
      merchantUpiVpa: "demo-merchant@okhdfcbank",
      merchantUpiName: "The Nail Lounge (Demo)",
      supportEmail: "demo@thenaillounge.in",
      supportPhone: "+91 98765 00000",
      supportWhatsapp: "+91 98765 00000",
    },
  });
  console.log("   ✓ StoreSettings configured (TEST mode, ₹999 min order, ₹60/kg delivery)");

  // 2. Categories
  console.log("2. Upserting Categories...");
  const categoryMap = new Map<string, string>();
  for (const c of SEED_CATEGORIES) {
    const record = await prisma.category.upsert({
      where: { slug: c.slug },
      update: { name: c.name, description: c.description, sortOrder: c.sortOrder, isActive: true },
      create: { name: c.name, slug: c.slug, description: c.description, sortOrder: c.sortOrder, isActive: true },
    });
    categoryMap.set(c.slug, record.id);
  }
  console.log(`   ✓ ${SEED_CATEGORIES.length} categories active.`);

  // 3. Collections
  console.log("3. Upserting Collections...");
  const collectionMap = new Map<string, string>();
  for (const col of SEED_COLLECTIONS) {
    const colRecord = await prisma.collection.upsert({
      where: { slug: col.slug },
      update: {
        name: col.name,
        tagline: col.tagline,
        description: col.description,
        bannerImageUrl: col.bannerImageUrl,
        isFeatured: col.isFeatured,
        sortOrder: col.sortOrder,
        isActive: true,
      },
      create: {
        name: col.name,
        slug: col.slug,
        tagline: col.tagline,
        description: col.description,
        bannerImageUrl: col.bannerImageUrl,
        isFeatured: col.isFeatured,
        sortOrder: col.sortOrder,
        isActive: true,
      },
    });
    collectionMap.set(col.slug, colRecord.id);
  }
  console.log(`   ✓ ${SEED_COLLECTIONS.length} collections active.`);

  // 4. Products, Variants, Inventory & Images
  console.log("4. Seeding Demonstration Products & Inventory...");
  let count = 0;
  for (const p of SEED_PRODUCTS) {
    const categoryId = categoryMap.get(p.categorySlug) || Array.from(categoryMap.values())[0];

    const product = await prisma.product.upsert({
      where: { sku: p.sku },
      update: {
        name: p.name,
        slug: p.slug,
        shortDescription: p.shortDescription,
        description: p.description,
        categoryId,
        basePrice: p.basePrice,
        compareAtPrice: p.compareAtPrice ?? null,
        isFeatured: p.isFeatured ?? false,
        isActive: true,
        isPublished: true,
        packageContents: p.packageContents ? p.packageContents.join("\n") : null,
        applicationGuide: p.applicationGuide ? p.applicationGuide.join("\n") : null,
        removalGuide: p.removalGuide ? p.removalGuide.join("\n") : null,
      },
      create: {
        sku: p.sku,
        name: p.name,
        slug: p.slug,
        shortDescription: p.shortDescription,
        description: p.description,
        categoryId,
        basePrice: p.basePrice,
        compareAtPrice: p.compareAtPrice ?? null,
        isFeatured: p.isFeatured ?? false,
        isActive: true,
        isPublished: true,
        packageContents: p.packageContents ? p.packageContents.join("\n") : null,
        applicationGuide: p.applicationGuide ? p.applicationGuide.join("\n") : null,
        removalGuide: p.removalGuide ? p.removalGuide.join("\n") : null,
      },
    });

    // Collection mappings
    if (p.collections && p.collections.length > 0) {
      for (const colSlug of p.collections) {
        const colId = collectionMap.get(colSlug);
        if (colId) {
          await prisma.collectionProduct.upsert({
            where: {
              collectionId_productId: {
                collectionId: colId,
                productId: product.id,
              },
            },
            update: {},
            create: {
              collectionId: colId,
              productId: product.id,
              sortOrder: 0,
            },
          });
        }
      }
    }

    // Variants & Inventory
    for (let vi = 0; vi < p.variants.length; vi++) {
      const v = p.variants[vi];
      const weightGrams = v.weightGrams || (p.categorySlug === "nail-tools" ? 180 : p.categorySlug === "application-kits" ? 110 : 45);

      const variant = await prisma.productVariant.upsert({
        where: { sku: v.sku },
        update: {
          title: v.title,
          price: v.price,
          compareAtPrice: v.compareAtPrice ?? null,
          weightGrams,
          isAvailable: true,
          isPublished: true,
          sortOrder: vi,
        },
        create: {
          productId: product.id,
          sku: v.sku,
          title: v.title,
          price: v.price,
          compareAtPrice: v.compareAtPrice ?? null,
          weightGrams,
          isAvailable: true,
          isPublished: true,
          sortOrder: vi,
        },
      });

      await prisma.productInventory.upsert({
        where: { variantId: variant.id },
        update: {
          quantity: v.stock > 0 ? v.stock : 25,
          reservedQuantity: 0,
          lowStockThreshold: 3,
        },
        create: {
          variantId: variant.id,
          quantity: v.stock > 0 ? v.stock : 25,
          reservedQuantity: 0,
          lowStockThreshold: 3,
        },
      });
    }

    // Images
    await prisma.productImage.deleteMany({ where: { productId: product.id } });
    for (let imgi = 0; imgi < p.images.length; imgi++) {
      const img = p.images[imgi];
      await prisma.productImage.create({
        data: {
          productId: product.id,
          url: img.url,
          publicId: `tnl_demo/${p.slug}_${imgi + 1}`,
          altText: img.altText || product.name,
          isPrimary: img.isPrimary ?? imgi === 0,
          sortOrder: imgi,
        },
      });
    }
    count++;
  }
  console.log(`   ✓ ${count} demonstration products seeded with images and inventory.`);

  // 5. Ensure single administrator exists
  console.log("5. Provisioning Administrator Account...");
  const existingAdmin = await prisma.adminAccount.findFirst();
  const demoAdminUser = "admin";
  const demoAdminPass = "NailLoungeDemo2026!";
  const salt = await bcrypt.genSalt(12);
  const passwordHash = await bcrypt.hash(demoAdminPass, salt);

  if (existingAdmin) {
    await prisma.adminAccount.update({
      where: { id: existingAdmin.id },
      data: {
        username: demoAdminUser,
        passwordHash,
        isActive: true,
        updatedAt: new Date(),
      },
    });
    console.log(`   ✓ Administrator updated with demo credentials: '${demoAdminUser}'`);
  } else {
    await prisma.adminAccount.create({
      data: {
        username: demoAdminUser,
        passwordHash,
        isActive: true,
      },
    });
    console.log(`   ✓ Administrator provisioned: '${demoAdminUser}'`);
  }

  console.log("\n=======================================================");
  console.log("  DEMONSTRATION INITIALIZATION COMPLETE!");
  console.log("  Store Mode: TEST");
  console.log("  Total Products: " + count);
  console.log("  Admin Username: admin");
  console.log("  Admin Password: NailLoungeDemo2026!");
  console.log("=======================================================\n");

  await prisma.$disconnect();
}

if (require.main === module) {
  runDemonstrationSeed().catch((err) => {
    console.error("Demonstration seed failed:", err);
    process.exit(1);
  });
}
