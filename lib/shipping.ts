export interface ShippingZoneRecord {
  code: string;
  regionCode: string;
  regionName: string;
  comuna: string;
  baseCost: number;
  perKgCost: number;
  perLiterCost: number;
  freeAbove: number | null;
  minOrderAmount: number;
  estimatedDays: string;
  isActive: boolean;
}

export interface ShippingCalculationInput {
  deliveryMethod: "DISPATCH" | "PICKUP";
  regionCode?: string;
  comuna?: string;
  subtotal: number;
  totalWeightKg: number;
  totalVolumeLiters: number;
  zones: ShippingZoneRecord[];
  globalFreeShippingThreshold?: number;
  globalMinDispatchAmount?: number;
  pickupEnabled?: boolean;
}

export interface ShippingCalculationResult {
  eligible: boolean;
  reasonIfBlocked: string | null;
  deliveryMethod: "DISPATCH" | "PICKUP";
  zoneCode: string;
  zoneLabel: string;
  cost: number;
  isFreeShipping: boolean;
  freeAbove: number | null;
  amountToFreeShipping: number | null;
  minOrderAmount: number;
  estimatedDays: string;
}

function normalizeStr(s: string | undefined): string {
  return (s || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();
}

export function calculateShippingCost(input: ShippingCalculationInput): ShippingCalculationResult {
  if (input.deliveryMethod === "PICKUP") {
    if (input.pickupEnabled === false) {
      return {
        eligible: false,
        reasonIfBlocked: "El retiro en bodega está temporalmente deshabilitado.",
        deliveryMethod: "PICKUP",
        zoneCode: "PICKUP_CONCHALI",
        zoneLabel: "Retiro en Bodega Central (Nueva Central 4431, Conchalí)",
        cost: 0,
        isFreeShipping: true,
        freeAbove: null,
        amountToFreeShipping: null,
        minOrderAmount: 0,
        estimatedDays: "Listo en 2 a 4 hrs hábiles tras confirmación",
      };
    }

    return {
      eligible: true,
      reasonIfBlocked: null,
      deliveryMethod: "PICKUP",
      zoneCode: "PICKUP_CONCHALI",
      zoneLabel: "Retiro en Bodega Central (Nueva Central 4431, Conchalí)",
      cost: 0,
      isFreeShipping: true,
      freeAbove: null,
      amountToFreeShipping: null,
      minOrderAmount: 0,
      estimatedDays: "Listo en 2 a 4 hrs hábiles tras confirmación",
    };
  }

  const activeZones = input.zones.filter((z) => z.isActive);
  const normRegion = normalizeStr(input.regionCode);
  const normComuna = normalizeStr(input.comuna);

  const matched =
    activeZones.find(
      (z) =>
        normalizeStr(z.regionCode) === normRegion &&
        z.comuna &&
        normalizeStr(z.comuna) === normComuna
    ) ||
    activeZones.find(
      (z) => normalizeStr(z.regionCode) === normRegion && (!z.comuna || z.comuna.trim() === "")
    ) ||
    activeZones.find((z) => z.code === "REGIONES_GENERAL");

  if (!matched) {
    return {
      eligible: false,
      reasonIfBlocked: "Selecciona una región y comuna válida con cobertura configurada.",
      deliveryMethod: "DISPATCH",
      zoneCode: "UNCONFIGURED",
      zoneLabel: "Cobertura por confirmar",
      cost: 0,
      isFreeShipping: false,
      freeAbove: null,
      amountToFreeShipping: null,
      minOrderAmount: input.globalMinDispatchAmount ?? 25000,
      estimatedDays: "Por coordinar con bodega",
    };
  }

  const minOrderAmount = Math.max(matched.minOrderAmount, input.globalMinDispatchAmount ?? 0);
  if (input.subtotal < minOrderAmount) {
    return {
      eligible: false,
      reasonIfBlocked: `Compra mínima para despacho en ${matched.comuna || matched.regionName}: $${minOrderAmount.toLocaleString("es-CL")}. Puedes elegir Retiro en Bodega sin mínimo.`,
      deliveryMethod: "DISPATCH",
      zoneCode: matched.code,
      zoneLabel: matched.comuna ? `${matched.comuna}, ${matched.regionName}` : matched.regionName,
      cost: 0,
      isFreeShipping: false,
      freeAbove: matched.freeAbove ?? input.globalFreeShippingThreshold ?? null,
      amountToFreeShipping: null,
      minOrderAmount,
      estimatedDays: matched.estimatedDays,
    };
  }

  const freeThreshold =
    matched.freeAbove != null
      ? matched.freeAbove
      : input.globalFreeShippingThreshold && input.globalFreeShippingThreshold > 0
        ? input.globalFreeShippingThreshold
        : null;

  const isFreeShipping = freeThreshold != null && input.subtotal >= freeThreshold;
  const weightSurcharge = Math.round(Math.max(0, input.totalWeightKg) * matched.perKgCost);
  const volumeSurcharge = Math.round(Math.max(0, input.totalVolumeLiters) * matched.perLiterCost);
  const cost = isFreeShipping ? 0 : Math.max(0, matched.baseCost + weightSurcharge + volumeSurcharge);

  const amountToFreeShipping =
    freeThreshold != null && !isFreeShipping ? Math.max(0, freeThreshold - input.subtotal) : null;

  return {
    eligible: true,
    reasonIfBlocked: null,
    deliveryMethod: "DISPATCH",
    zoneCode: matched.code,
    zoneLabel: matched.comuna ? `${matched.comuna}, ${matched.regionName}` : matched.regionName,
    cost,
    isFreeShipping,
    freeAbove: freeThreshold,
    amountToFreeShipping,
    minOrderAmount,
    estimatedDays: matched.estimatedDays,
  };
}
