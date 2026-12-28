import { describe, expect, it } from "vitest";
import { priceCartItems, type PricingProductInput } from "@/lib/pricing";
import { calculateShippingCost, type ShippingZoneRecord } from "@/lib/shipping";

const arielProduct: PricingProductInput = {
  id: "prod-ariel",
  sku: "T010026",
  name: "ARIEL CAPSULAS PODS",
  slug: "ariel-capsulas-pods",
  presentation: "57 cápsulas",
  retailPrice: 16487,
  wholesalePrice: 14590,
  wholesaleMinQty: 6,
  stockQty: 118,
  isInStock: true,
  isPurchasable: true,
  primaryImageUrl: "",
  categoryIds: ["cat-detergente"],
  priceTiers: [{ minQty: 12, unitPrice: 14006, label: "Caja 12+ un.", isActive: true }],
};

const quixProduct: PricingProductInput = {
  id: "prod-quix",
  sku: "T020006",
  name: "D. QUIX LAVALOZA 200ML",
  slug: "d-quix-lavaloza-200ml",
  presentation: "200 ML",
  retailPrice: 667,
  wholesalePrice: 590,
  wholesaleMinQty: 6,
  stockQty: 492,
  isInStock: true,
  isPurchasable: true,
  primaryImageUrl: "",
  categoryIds: ["cat-limpieza"],
};

const policy = {
  defaultMinQty: 6,
  defaultCartThreshold: 60000,
  merchantApproved: false,
};

describe("Motor Servidor de Precios Mayoristas", () => {
  it("aplica precio detalle por debajo de 6 unidades y bajo $60.000", () => {
    const res = priceCartItems([{ product: arielProduct, quantity: 2 }], policy);
    expect(res.lines[0].appliedUnitPrice).toBe(16487);
    expect(res.lines[0].pricingReason).toBe("DETAIL");
    expect(res.lines[0].unitsToWholesale).toBe(4);
    expect(res.wholesaleUnlockedByCart).toBe(false);
  });

  it("activa precio mayorista al llevar 6 unidades del mismo producto", () => {
    const res = priceCartItems([{ product: arielProduct, quantity: 6 }], policy);
    expect(res.lines[0].appliedUnitPrice).toBe(14590);
    expect(res.lines[0].pricingReason).toBe("WHOLESALE_QTY");
    expect(res.wholesaleSavings).toBe((16487 - 14590) * 6);
  });

  it("activa escala superior al llevar 12+ unidades", () => {
    const res = priceCartItems([{ product: arielProduct, quantity: 12 }], policy);
    expect(res.lines[0].appliedUnitPrice).toBe(14006);
    expect(res.lines[0].pricingReason).toBe("VOLUME_TIER");
  });

  it("desbloquea precio mayorista en todo el carro cuando supera $60.000 aunque lleve 1 unidad de otro SKU", () => {
    const res = priceCartItems(
      [
        { product: arielProduct, quantity: 4 }, // 4 * 16487 = 65.948 >= 60.000
        { product: quixProduct, quantity: 1 },
      ],
      policy
    );
    expect(res.wholesaleUnlockedByCart).toBe(true);
    expect(res.lines[0].appliedUnitPrice).toBe(14590);
    expect(res.lines[1].appliedUnitPrice).toBe(590);
  });

  it("aplica descuento porcentual de cupón mayorista solo cuando cumple monto mínimo", () => {
    const coupon = {
      code: "ALMACEN5",
      discountType: "PERCENT" as const,
      discountValue: 5,
      minOrderAmount: 80000,
      onlyWholesale: true,
      isActive: true,
      usedCount: 0,
    };

    const res = priceCartItems([{ product: arielProduct, quantity: 6 }], policy, coupon);
    expect(res.subtotal).toBe(14590 * 6); // 87.540 >= 80.000
    expect(res.couponDiscount).toBe(Math.round(87540 * 0.05));
    expect(res.totalBeforeShipping).toBe(87540 - res.couponDiscount);
  });
});

describe("Calculadora Logística de Despachos en Chile", () => {
  const zones: ShippingZoneRecord[] = [
    {
      code: "RM_CONCHALI",
      regionCode: "RM",
      regionName: "Región Metropolitana",
      comuna: "Conchalí",
      baseCost: 2500,
      perKgCost: 0,
      perLiterCost: 0,
      freeAbove: 100000,
      minOrderAmount: 20000,
      estimatedDays: "24 hrs",
      isActive: true,
    },
    {
      code: "REGIONES_GENERAL",
      regionCode: "CL",
      regionName: "Regiones",
      comuna: "",
      baseCost: 9990,
      perKgCost: 200,
      perLiterCost: 0,
      freeAbove: 350000,
      minOrderAmount: 50000,
      estimatedDays: "3-6 días",
      isActive: true,
    },
  ];

  it("cobra tarifa exacta en Conchalí y aplica despacho gratis sobre $100.000", () => {
    const belowFree = calculateShippingCost({
      deliveryMethod: "DISPATCH",
      regionCode: "RM",
      comuna: "Conchalí",
      subtotal: 45000,
      totalWeightKg: 5,
      totalVolumeLiters: 5,
      zones,
    });
    expect(belowFree.eligible).toBe(true);
    expect(belowFree.cost).toBe(2500);
    expect(belowFree.amountToFreeShipping).toBe(55000);

    const free = calculateShippingCost({
      deliveryMethod: "DISPATCH",
      regionCode: "RM",
      comuna: "Conchalí",
      subtotal: 120000,
      totalWeightKg: 10,
      totalVolumeLiters: 10,
      zones,
    });
    expect(free.eligible).toBe(true);
    expect(free.isFreeShipping).toBe(true);
    expect(free.cost).toBe(0);
  });

  it("bloquea despacho cuando está bajo el mínimo configurado y permite retiro en bodega $0", () => {
    const blocked = calculateShippingCost({
      deliveryMethod: "DISPATCH",
      regionCode: "RM",
      comuna: "Conchalí",
      subtotal: 10000,
      totalWeightKg: 2,
      totalVolumeLiters: 2,
      zones,
    });
    expect(blocked.eligible).toBe(false);

    const pickup = calculateShippingCost({
      deliveryMethod: "PICKUP",
      subtotal: 10000,
      totalWeightKg: 2,
      totalVolumeLiters: 2,
      zones,
    });
    expect(pickup.eligible).toBe(true);
    expect(pickup.cost).toBe(0);
  });
});
