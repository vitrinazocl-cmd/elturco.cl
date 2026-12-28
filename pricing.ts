export interface PricingProductInput {
  id: string;
  sku: string;
  name: string;
  slug: string;
  presentation: string;
  retailPrice: number;
  wholesalePrice: number;
  wholesaleMinQty: number;
  salePrice?: number | null;
  saleActive?: boolean;
  boxQty?: number | null;
  boxPrice?: number | null;
  stockQty: number;
  isInStock: boolean;
  isPurchasable: boolean;
  primaryImageUrl: string;
  categoryIds: string[];
  categoryPromoPct?: number;
  priceTiers?: Array<{ minQty: number; unitPrice: number; label: string; isActive: boolean }>;
  customMerchantPrice?: number | null;
}

export interface WholesalePolicyInput {
  defaultMinQty: number;
  defaultCartThreshold: number;
  merchantApproved: boolean;
  merchantExtraDiscountPct?: number;
}

export interface CouponInput {
  code: string;
  discountType: "PERCENT" | "FIXED";
  discountValue: number;
  minOrderAmount: number;
  onlyWholesale: boolean;
  isActive: boolean;
  maxUses?: number | null;
  usedCount: number;
  startsAt?: Date | null;
  endsAt?: Date | null;
}

export type PricingReason =
  | "CUSTOM_MERCHANT"
  | "BOX_PRICE"
  | "VOLUME_TIER"
  | "WHOLESALE_QTY"
  | "CART_THRESHOLD"
  | "APPROVED_MERCHANT"
  | "PROMO_SALE"
  | "CATEGORY_PROMO"
  | "DETAIL";

export interface PricedCartLine {
  productId: string;
  sku: string;
  name: string;
  slug: string;
  presentation: string;
  primaryImageUrl: string;
  quantity: number;
  stockQty: number;
  isInStock: boolean;
  retailUnitPrice: number;
  wholesaleUnitPrice: number;
  appliedUnitPrice: number;
  pricingReason: PricingReason;
  pricingLabel: string;
  lineSubtotal: number;
  lineRetailTotal: number;
  lineSavings: number;
  unitsToWholesale: number;
  nextTierHint: string | null;
}

export interface PricedCartSummary {
  lines: PricedCartLine[];
  itemCount: number;
  totalUnits: number;
  retailSubtotal: number;
  subtotal: number;
  wholesaleSavings: number;
  couponCode: string;
  couponDiscount: number;
  couponMessage: string | null;
  totalBeforeShipping: number;
  wholesaleUnlockedByCart: boolean;
  amountToCartWholesale: number;
  cartThreshold: number;
}

function getEffectiveRetailUnit(p: PricingProductInput): number {
  let price = Math.max(0, Math.round(p.retailPrice));
  if (p.saleActive && p.salePrice && p.salePrice > 0 && p.salePrice < price) {
    price = Math.round(p.salePrice);
  }
  if (p.categoryPromoPct && p.categoryPromoPct > 0 && p.categoryPromoPct <= 70) {
    const discounted = Math.round(price * (1 - p.categoryPromoPct / 100));
    if (discounted > 0 && discounted < price) {
      price = discounted;
    }
  }
  return price;
}

function getEffectiveWholesaleUnit(p: PricingProductInput, policy: WholesalePolicyInput): number {
  let price = Math.max(0, Math.round(p.wholesalePrice));
  if (p.saleActive && p.salePrice && p.salePrice > 0 && p.salePrice < price) {
    price = Math.round(p.salePrice);
  }
  if (policy.merchantApproved && policy.merchantExtraDiscountPct && policy.merchantExtraDiscountPct > 0) {
    const extra = Math.round(price * (1 - Math.min(policy.merchantExtraDiscountPct, 50) / 100));
    if (extra > 0 && extra < price) {
      price = extra;
    }
  }
  return price;
}

export function priceCartItems(
  items: Array<{ product: PricingProductInput; quantity: number }>,
  policy: WholesalePolicyInput,
  coupon?: CouponInput | null,
  now: Date = new Date()
): PricedCartSummary {
  const cleanItems = items.filter((it) => it.quantity > 0 && it.product.isPurchasable);
  const threshold = Math.max(0, policy.defaultCartThreshold);

  let tentativeRetailSum = 0;
  let tentativeWholesaleSum = 0;
  for (const { product, quantity } of cleanItems) {
    tentativeRetailSum += getEffectiveRetailUnit(product) * quantity;
    tentativeWholesaleSum += getEffectiveWholesaleUnit(product, policy) * quantity;
  }

  const wholesaleUnlockedByCart =
    policy.merchantApproved || (threshold > 0 && (tentativeRetailSum >= threshold || tentativeWholesaleSum >= threshold));

  const lines: PricedCartLine[] = cleanItems.map(({ product, quantity }) => {
    const minQty = Math.max(1, product.wholesaleMinQty || policy.defaultMinQty || 6);
    const retailUnitPrice = Math.max(0, Math.round(product.retailPrice));
    const effectiveRetail = getEffectiveRetailUnit(product);
    const baseWholesale = getEffectiveWholesaleUnit(product, policy);

    let appliedUnitPrice = effectiveRetail;
    let pricingReason: PricingReason = "DETAIL";
    let pricingLabel = "Precio Detalle";

    if (product.saleActive && product.salePrice && product.salePrice < retailUnitPrice && effectiveRetail === product.salePrice) {
      pricingReason = "PROMO_SALE";
      pricingLabel = "Precio Oferta";
    } else if (product.categoryPromoPct && product.categoryPromoPct > 0 && effectiveRetail < retailUnitPrice) {
      pricingReason = "CATEGORY_PROMO";
      pricingLabel = `Promo Categoría (-${product.categoryPromoPct}%)`;
    }

    if (quantity >= minQty) {
      if (baseWholesale < appliedUnitPrice) {
        appliedUnitPrice = baseWholesale;
        pricingReason = "WHOLESALE_QTY";
        pricingLabel = `Mayorista (${minQty}+ un.)`;
      }
    } else if (policy.merchantApproved) {
      if (baseWholesale < appliedUnitPrice) {
        appliedUnitPrice = baseWholesale;
        pricingReason = "APPROVED_MERCHANT";
        pricingLabel = "Comerciante Mayorista";
      }
    } else if (wholesaleUnlockedByCart) {
      if (baseWholesale < appliedUnitPrice) {
        appliedUnitPrice = baseWholesale;
        pricingReason = "CART_THRESHOLD";
        pricingLabel = `Mayorista (pedido >= $${threshold.toLocaleString("es-CL")})`;
      }
    }

    if (product.boxQty && product.boxQty > 1 && product.boxPrice && quantity >= product.boxQty) {
      const boxUnit = Math.round(product.boxPrice / product.boxQty);
      if (boxUnit > 0 && boxUnit < appliedUnitPrice) {
        appliedUnitPrice = boxUnit;
        pricingReason = "BOX_PRICE";
        pricingLabel = `Precio Caja (${product.boxQty}+ un.)`;
      }
    }

    const activeTiers = (product.priceTiers || [])
      .filter((t) => t.isActive && t.minQty > 0 && t.unitPrice > 0)
      .sort((a, b) => a.minQty - b.minQty);

    for (const tier of activeTiers) {
      if (quantity >= tier.minQty && tier.unitPrice < appliedUnitPrice) {
        appliedUnitPrice = Math.round(tier.unitPrice);
        pricingReason = "VOLUME_TIER";
        pricingLabel = tier.label || `Escala ${tier.minQty}+ un.`;
      }
    }

    if (product.customMerchantPrice && product.customMerchantPrice > 0 && product.customMerchantPrice < appliedUnitPrice) {
      appliedUnitPrice = Math.round(product.customMerchantPrice);
      pricingReason = "CUSTOM_MERCHANT";
      pricingLabel = "Precio Convenio Cliente";
    }

    const lineSubtotal = appliedUnitPrice * quantity;
    const lineRetailTotal = retailUnitPrice * quantity;
    const lineSavings = Math.max(0, lineRetailTotal - lineSubtotal);
    const unitsToWholesale =
      wholesaleUnlockedByCart || quantity >= minQty ? 0 : Math.max(0, minQty - quantity);

    const nextTier = activeTiers.find((t) => t.minQty > quantity && t.unitPrice < appliedUnitPrice);
    const nextTierHint = nextTier
      ? `Lleva ${nextTier.minQty - quantity} más para bajar a $${nextTier.unitPrice.toLocaleString("es-CL")} c/u`
      : unitsToWholesale > 0
        ? `Agrega ${unitsToWholesale} un. más para precio mayorista ($${baseWholesale.toLocaleString("es-CL")} c/u)`
        : null;

    return {
      productId: product.id,
      sku: product.sku,
      name: product.name,
      slug: product.slug,
      presentation: product.presentation,
      primaryImageUrl: product.primaryImageUrl,
      quantity,
      stockQty: product.stockQty,
      isInStock: product.isInStock,
      retailUnitPrice,
      wholesaleUnitPrice: baseWholesale,
      appliedUnitPrice,
      pricingReason,
      pricingLabel,
      lineSubtotal,
      lineRetailTotal,
      lineSavings,
      unitsToWholesale,
      nextTierHint,
    };
  });

  const itemCount = lines.length;
  const totalUnits = lines.reduce((acc, l) => acc + l.quantity, 0);
  const retailSubtotal = lines.reduce((acc, l) => acc + l.lineRetailTotal, 0);
  const subtotal = lines.reduce((acc, l) => acc + l.lineSubtotal, 0);
  const wholesaleSavings = Math.max(0, retailSubtotal - subtotal);
  const amountToCartWholesale = wholesaleUnlockedByCart ? 0 : Math.max(0, threshold - subtotal);

  let couponDiscount = 0;
  let couponMessage: string | null = null;
  let appliedCouponCode = "";

  if (coupon && coupon.code) {
    const withinDates =
      (!coupon.startsAt || now >= coupon.startsAt) && (!coupon.endsAt || now <= coupon.endsAt);
    const underMaxUses = coupon.maxUses == null || coupon.usedCount < coupon.maxUses;

    if (!coupon.isActive || !withinDates || !underMaxUses) {
      couponMessage = "El cupón no está vigente o alcanzó su límite de usos.";
    } else if (coupon.onlyWholesale && !wholesaleUnlockedByCart && wholesaleSavings === 0) {
      couponMessage = "Este cupón es exclusivo para pedidos mayoristas.";
    } else if (subtotal < coupon.minOrderAmount) {
      couponMessage = `Monto mínimo para el cupón: $${coupon.minOrderAmount.toLocaleString("es-CL")}.`;
    } else {
      appliedCouponCode = coupon.code.toUpperCase();
      if (coupon.discountType === "PERCENT") {
        couponDiscount = Math.round((subtotal * Math.min(coupon.discountValue, 90)) / 100);
      } else {
        couponDiscount = Math.min(subtotal, Math.max(0, coupon.discountValue));
      }
      couponMessage = `Cupón ${appliedCouponCode} aplicado (-$${couponDiscount.toLocaleString("es-CL")}).`;
    }
  }

  const totalBeforeShipping = Math.max(0, subtotal - couponDiscount);

  return {
    lines,
    itemCount,
    totalUnits,
    retailSubtotal,
    subtotal,
    wholesaleSavings,
    couponCode: appliedCouponCode,
    couponDiscount,
    couponMessage,
    totalBeforeShipping,
    wholesaleUnlockedByCart,
    amountToCartWholesale,
    cartThreshold: threshold,
  };
}
