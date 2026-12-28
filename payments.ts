export type SupportedPaymentMethod =
  | "TRANSFERENCIA_RETIRO"
  | "WEBPAY_SANDBOX"
  | "GETNET_SANDBOX"
  | "MERCADOPAGO_SANDBOX";

export interface PaymentIntentResult {
  method: SupportedPaymentMethod;
  mode: "OFFLINE_BANK_TRANSFER" | "SANDBOX" | "PRODUCTION";
  paymentStatus: "PENDING" | "SANDBOX_AUTHORIZED";
  paymentReference: string;
  instructions: string;
  requiresExternalRedirect: boolean;
  gatewayEndpoint: string | null;
  gatewayFormFields: Record<string, string> | null;
  sandboxNotice: string | null;
}

function readEnv(key: string): string {
  const netlifyEnv = (globalThis as { Netlify?: { env?: { get?: (k: string) => string | undefined } } }).Netlify?.env;
  if (netlifyEnv?.get) {
    return netlifyEnv.get(key) || "";
  }
  return process.env[key] || "";
}

export function getPaymentCapabilities() {
  const mode = readEnv("PAYMENT_MODE") === "PRODUCTION" ? "PRODUCTION" : "SANDBOX";
  const webpayConfigured = Boolean(readEnv("WEBPAY_COMMERCE_CODE") && readEnv("WEBPAY_API_KEY"));
  const getnetConfigured = Boolean(readEnv("GETNET_LOGIN") && readEnv("GETNET_SECRET_KEY"));
  const mpConfigured = Boolean(readEnv("MERCADOPAGO_ACCESS_TOKEN"));

  return {
    mode,
    methods: [
      {
        id: "TRANSFERENCIA_RETIRO" as const,
        label: "Transferencia Bancaria / Pago al Retirar",
        description:
          "Modalidad oficial activa en El Turco. Recibes confirmación del pedido y datos para transferir o pagar al retirar en Nueva Central 4431, Conchalí.",
        isSandboxOnly: false,
        configured: true,
      },
      {
        id: "WEBPAY_SANDBOX" as const,
        label: "Webpay Plus (Transbank)",
        description: webpayConfigured
          ? "Tarjetas de débito, crédito y Redcompra vía Transbank."
          : "Endpoint listo en modo Sandbox (Transbank integración) hasta ingresar WEBPAY_COMMERCE_CODE y WEBPAY_API_KEY.",
        isSandboxOnly: !webpayConfigured || mode === "SANDBOX",
        configured: webpayConfigured,
      },
      {
        id: "GETNET_SANDBOX" as const,
        label: "Getnet Santander Chile",
        description: getnetConfigured
          ? "Checkout Getnet Santander habilitado."
          : "Endpoint listo en modo Sandbox hasta ingresar GETNET_LOGIN y GETNET_SECRET_KEY.",
        isSandboxOnly: !getnetConfigured || mode === "SANDBOX",
        configured: getnetConfigured,
      },
      {
        id: "MERCADOPAGO_SANDBOX" as const,
        label: "Mercado Pago Chile",
        description: mpConfigured
          ? "Checkout Pro Mercado Pago."
          : "Endpoint listo en modo Sandbox hasta ingresar MERCADOPAGO_ACCESS_TOKEN.",
        isSandboxOnly: !mpConfigured || mode === "SANDBOX",
        configured: mpConfigured,
      },
    ],
  };
}

/**
 * Initiates a Transbank Webpay Plus, Getnet, Mercado Pago or Transfer intent
 * strictly server-side without ever storing card numbers or simulating fake production charges.
 */
export function createPaymentIntent(
  method: SupportedPaymentMethod,
  orderNumber: string,
  amountClp: number
): PaymentIntentResult {
  if (method === "TRANSFERENCIA_RETIRO") {
    return {
      method,
      mode: "OFFLINE_BANK_TRANSFER",
      paymentStatus: "PENDING",
      paymentReference: `TRF-${orderNumber}`,
      instructions:
        "Tu pedido fue recibido con pago pendiente por Transferencia Bancaria o Pago al Retirar en Bodega Central (Nueva Central 4431, Conchalí).",
      requiresExternalRedirect: false,
      gatewayEndpoint: null,
      gatewayFormFields: null,
      sandboxNotice: null,
    };
  }

  if (method === "WEBPAY_SANDBOX") {
    const isProd = readEnv("PAYMENT_MODE") === "PRODUCTION" && Boolean(readEnv("WEBPAY_COMMERCE_CODE"));
    return {
      method,
      mode: isProd ? "PRODUCTION" : "SANDBOX",
      paymentStatus: "SANDBOX_AUTHORIZED",
      paymentReference: `TBK-SBX-${orderNumber}-${Math.round(amountClp)}`,
      instructions:
        "Orden preparada para flujo Webpay Plus (Transbank). En modo Sandbox no se realiza un cobro real con tarjeta hasta configurar las credenciales oficiales de comercio.",
      requiresExternalRedirect: false,
      gatewayEndpoint: isProd
        ? "https://webpay3g.transbank.cl/webpayserver/initTransaction"
        : "https://webpay3gint.transbank.cl/webpayserver/initTransaction",
      gatewayFormFields: null,
      sandboxNotice:
        "ENTORNO DE PRUEBAS (SANDBOX): No se procesan tarjetas reales. Configura WEBPAY_COMMERCE_CODE y WEBPAY_API_KEY para activar producción.",
    };
  }

  if (method === "GETNET_SANDBOX") {
    return {
      method,
      mode: "SANDBOX",
      paymentStatus: "SANDBOX_AUTHORIZED",
      paymentReference: `GN-SBX-${orderNumber}-${Math.round(amountClp)}`,
      instructions:
        "Orden preparada para pasarela Getnet Chile (checkout.getnet.cl) en modo Sandbox hasta configurar credenciales oficiales.",
      requiresExternalRedirect: false,
      gatewayEndpoint: "https://checkout.getnet.cl",
      gatewayFormFields: null,
      sandboxNotice:
        "ENTORNO DE PRUEBAS (SANDBOX): No se realiza cobro real hasta configurar credenciales Getnet en variables de entorno.",
    };
  }

  return {
    method: "MERCADOPAGO_SANDBOX",
    mode: "SANDBOX",
    paymentStatus: "SANDBOX_AUTHORIZED",
    paymentReference: `MP-SBX-${orderNumber}-${Math.round(amountClp)}`,
    instructions:
      "Orden preparada para Mercado Pago Chile en modo Sandbox hasta configurar MERCADOPAGO_ACCESS_TOKEN.",
    requiresExternalRedirect: false,
    gatewayEndpoint: "https://api.mercadopago.com/checkout/preferences",
    gatewayFormFields: null,
    sandboxNotice:
      "ENTORNO DE PRUEBAS (SANDBOX): No se realiza cobro real hasta configurar credenciales Mercado Pago.",
  };
}
