import { createPaymentIntent, getPaymentCapabilities } from "../../lib/payments";
import { prisma, ensureSqliteWal } from "../../lib/prisma";

function readNetlifyEnv(key: string): string {
  const netlifyEnv = (globalThis as { Netlify?: { env?: { get?: (k: string) => string | undefined } } }).Netlify?.env;
  if (netlifyEnv?.get) {
    return netlifyEnv.get(key) || "";
  }
  return process.env[key] || "";
}

/**
 * Netlify Function dedicada para pasarelas chilenas:
 * - Transbank Webpay Plus (webpay3gint.transbank.cl / webpay3g.transbank.cl)
 * - Getnet Santander Chile (checkout.getnet.cl)
 * - Mercado Pago Chile (api.mercadopago.com)
 */
export default async (req: Request) => {
  await ensureSqliteWal();
  const url = new URL(req.url);

  if (req.method === "GET") {
    return Response.json({
      service: "elturco-payments-gateway",
      capabilities: getPaymentCapabilities(),
      envStatus: {
        webpayConfigured: Boolean(readNetlifyEnv("WEBPAY_COMMERCE_CODE") && readNetlifyEnv("WEBPAY_API_KEY")),
        getnetConfigured: Boolean(readNetlifyEnv("GETNET_LOGIN") && readNetlifyEnv("GETNET_SECRET_KEY")),
        mercadoPagoConfigured: Boolean(readNetlifyEnv("MERCADOPAGO_ACCESS_TOKEN")),
      },
    });
  }

  if (req.method === "POST") {
    const body = (await req.json()) as {
      orderNumber?: string;
      method?: "TRANSFERENCIA_RETIRO" | "WEBPAY_SANDBOX" | "GETNET_SANDBOX" | "MERCADOPAGO_SANDBOX";
    };

    if (!body.orderNumber || !body.method) {
      return Response.json({ error: "orderNumber y method son requeridos." }, { status: 400 });
    }

    const order = await prisma.order.findUnique({ where: { orderNumber: body.orderNumber } });
    if (!order) {
      return Response.json({ error: "Orden no encontrada." }, { status: 404 });
    }

    const intent = createPaymentIntent(body.method, order.orderNumber, order.total);
    return Response.json({
      orderNumber: order.orderNumber,
      amountClp: order.total,
      paymentIntent: intent,
      returnUrl: `${url.origin}/seguimiento.html?order=${encodeURIComponent(order.orderNumber)}`,
    });
  }

  return Response.json({ error: "Método no permitido." }, { status: 405 });
};
