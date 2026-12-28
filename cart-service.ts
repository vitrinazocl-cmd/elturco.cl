import { prisma, ensureSqliteWal } from "./prisma";
import { getOrCreateCartTokenFromRequest, type SessionUser } from "./auth";
import { getStorefrontConfig } from "./catalog-service";
import { priceCartItems, type PricedCartSummary, type PricingProductInput } from "./pricing";

export async function getOrCreateActiveCart(
  req: Request,
  user: SessionUser | null,
  isHttps = false
): Promise<{ cart: { id: string; token: string; couponCode: string }; setCookieHeader?: string }> {
  await ensureSqliteWal();
  const { token: cookieToken, setCookieHeader } = getOrCreateCartTokenFromRequest(req, isHttps);

  if (user) {
    let userCart = await prisma.cart.findFirst({
      where: { userId: user.id },
      orderBy: { updatedAt: "desc" },
    });

    const anonCart = await prisma.cart.findUnique({
      where: { token: cookieToken },
      include: { items: true },
    });

    if (!userCart) {
      if (anonCart && !anonCart.userId) {
        userCart = await prisma.cart.update({
          where: { id: anonCart.id },
          data: { userId: user.id },
        });
      } else {
        userCart = await prisma.cart.create({
          data: { token: `usr-${user.id}-${Date.now()}`, userId: user.id },
        });
      }
    } else if (anonCart && anonCart.id !== userCart.id && !anonCart.userId && anonCart.items.length > 0) {
      for (const item of anonCart.items) {
        await prisma.cartItem.upsert({
          where: { cartId_productId: { cartId: userCart.id, productId: item.productId } },
          update: { quantity: { increment: item.quantity } },
          create: { cartId: userCart.id, productId: item.productId, quantity: item.quantity },
        });
      }
      await prisma.cart.delete({ where: { id: anonCart.id } }).catch(() => {});
    }

    return { cart: userCart, setCookieHeader };
  }

  let cart = await prisma.cart.findUnique({ where: { token: cookieToken } });
  if (!cart) {
    cart = await prisma.cart.create({ data: { token: cookieToken } });
  }
  return { cart, setCookieHeader };
}

export interface HydratedCartPayload {
  cartId: string;
  summary: PricedCartSummary;
  totalWeightKg: number;
  totalVolumeLiters: number;
  suggestions: Array<{
    id: string;
    sku: string;
    slug: string;
    name: string;
    presentation: string;
    retailPrice: number;
    wholesalePrice: number;
    wholesaleMinQty: number;
    primaryImageUrl: string;
    brandName: string;
    categoryName: string;
  }>;
}

export async function loadHydratedCart(
  req: Request,
  user: SessionUser | null,
  isHttps = false,
  cartOverride?: { id: string; token: string; couponCode: string }
): Promise<{ payload: HydratedCartPayload; setCookieHeader?: string }> {
  await ensureSqliteWal();
  const resolved = cartOverride
    ? { cart: cartOverride, setCookieHeader: undefined }
    : await getOrCreateActiveCart(req, user, isHttps);
  const { cart, setCookieHeader } = resolved;
  const config = await getStorefrontConfig();

  const fullCart = await prisma.cart.findUnique({
    where: { id: cart.id },
    include: {
      items: {
        orderBy: { createdAt: "asc" },
        include: {
          product: {
            include: {
              categories: { include: { category: true } },
              priceTiers: { where: { isActive: true } },
            },
          },
        },
      },
    },
  });

  const items = fullCart?.items ?? [];
  const customPricesMap = new Map<string, number>();

  if (user && items.length > 0) {
    const customPrices = await prisma.customerProductPrice.findMany({
      where: {
        userId: user.id,
        productId: { in: items.map((i) => i.productId) },
      },
    });
    for (const cp of customPrices) {
      customPricesMap.set(cp.productId, cp.customPrice);
    }
  }

  const pricingItems = items.map((item) => {
    const p = item.product;
    const maxCatPromo = p.categories.reduce(
      (max, c) => Math.max(max, c.category.promoDiscountPct || 0),
      0
    );

    const input: PricingProductInput = {
      id: p.id,
      sku: p.sku,
      name: p.name,
      slug: p.slug,
      presentation: p.presentation,
      retailPrice: p.retailPrice,
      wholesalePrice: p.wholesalePrice,
      wholesaleMinQty: p.wholesaleMinQty,
      salePrice: p.salePrice,
      saleActive: p.saleActive,
      boxQty: p.boxQty,
      boxPrice: p.boxPrice,
      stockQty: p.stockQty,
      isInStock: p.isInStock,
      isPurchasable: p.isPurchasable,
      primaryImageUrl: p.primaryImageUrl,
      categoryIds: p.categories.map((c) => c.categoryId),
      categoryPromoPct: maxCatPromo,
      priceTiers: p.priceTiers,
      customMerchantPrice: customPricesMap.get(p.id) ?? null,
    };

    return { product: input, quantity: item.quantity };
  });

  const coupon = fullCart?.couponCode
    ? await prisma.coupon.findUnique({ where: { code: fullCart.couponCode } })
    : null;

  const summary = priceCartItems(
    pricingItems,
    {
      defaultMinQty: config.defaultMinQty,
      defaultCartThreshold: config.defaultCartThreshold,
      merchantApproved: user?.wholesaleStatus === "APPROVED",
      merchantExtraDiscountPct: user?.wholesaleDiscountPct ?? 0,
    },
    coupon
      ? {
          code: coupon.code,
          discountType: coupon.discountType as "PERCENT" | "FIXED",
          discountValue: coupon.discountValue,
          minOrderAmount: coupon.minOrderAmount,
          onlyWholesale: coupon.onlyWholesale,
          isActive: coupon.isActive,
          maxUses: coupon.maxUses,
          usedCount: coupon.usedCount,
          startsAt: coupon.startsAt,
          endsAt: coupon.endsAt,
        }
      : null
  );

  const totalWeightKg = items.reduce(
    (sum, it) => sum + (it.product.weightKg || 0.5) * it.quantity,
    0
  );
  const totalVolumeLiters = items.reduce(
    (sum, it) => sum + (it.product.volumeLiters || 1) * it.quantity,
    0
  );

  const cartProductIds = items.map((i) => i.productId);
  const cartCatSlugs = new Set(
    items.flatMap((i) => i.product.categories.map((c) => c.category.slug))
  );

  const complementarySlugs = cartCatSlugs.has("detergente")
    ? ["limpieza", "papeleria", "bolsas"]
    : cartCatSlugs.has("papeleria")
      ? ["limpieza", "detergente", "perfumeria"]
      : ["detergente", "limpieza", "papeleria"];

  const suggestionsRaw = await prisma.product.findMany({
    where: {
      id: { notIn: cartProductIds.length > 0 ? cartProductIds : ["_none_"] },
      status: "ACTIVE",
      isPurchasable: true,
      isInStock: true,
      categories: { some: { category: { slug: { in: complementarySlugs } } } },
    },
    take: 4,
    orderBy: [{ isBestSeller: "desc" }, { isFeatured: "desc" }, { wholesalePrice: "asc" }],
    include: { brand: true, categories: { include: { category: true } } },
  });

  const suggestions = suggestionsRaw.map((p) => ({
    id: p.id,
    sku: p.sku,
    slug: p.slug,
    name: p.name,
    presentation: p.presentation,
    retailPrice: p.retailPrice,
    wholesalePrice: p.wholesalePrice,
    wholesaleMinQty: p.wholesaleMinQty,
    primaryImageUrl: p.primaryImageUrl,
    brandName: p.brand?.name || "",
    categoryName: p.categories[0]?.category.name || "Aseo",
  }));

  return {
    payload: {
      cartId: cart.id,
      summary,
      totalWeightKg: Number(totalWeightKg.toFixed(2)),
      totalVolumeLiters: Number(totalVolumeLiters.toFixed(2)),
      suggestions,
    },
    setCookieHeader,
  };
}
