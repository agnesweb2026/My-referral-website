const PAYPAL_API = "https://api-m.paypal.com";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({
      error: "Method not allowed"
    });
  }

  const { orderID } = req.body || {};

  if (!orderID || !/^[A-Z0-9]{10,36}$/.test(orderID)) {
    return res.status(400).json({
      error: "Invalid order ID"
    });
  }

  const clientId = process.env.PAYPAL_CLIENT_ID;
  const clientSecret = process.env.PAYPAL_CLIENT_SECRET;
  const expectedAmount = process.env.PAYPAL_AMOUNT_USD;

  if (!clientId || !clientSecret || !expectedAmount) {
    return res.status(500).json({
      error: "PayPal configuration missing"
    });
  }

  try {
    const credentials = Buffer.from(
      `${clientId}:${clientSecret}`
    ).toString("base64");

    const tokenResponse = await fetch(
      `${PAYPAL_API}/v1/oauth2/token`,
      {
        method: "POST",
        headers: {
          Authorization: `Basic ${credentials}`,
          "Content-Type": "application/x-www-form-urlencoded"
        },
        body: "grant_type=client_credentials"
      }
    );

    const tokenData = await tokenResponse.json();

    if (!tokenResponse.ok) {
      return res.status(502).json({
        error: "PayPal authentication failed"
      });
    }

    const captureResponse = await fetch(
      `${PAYPAL_API}/v2/checkout/orders/${encodeURIComponent(orderID)}/capture`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${tokenData.access_token}`,
          "Content-Type": "application/json"
        },
        body: "{}"
      }
    );

    const captureData = await captureResponse.json();

    if (!captureResponse.ok) {
      return res.status(502).json({
        error: "Payment capture failed"
      });
    }

    const purchaseUnit = captureData.purchase_units?.[0];
    const capture = purchaseUnit?.payments?.captures?.[0];

    if (
      captureData.status !== "COMPLETED" ||
      capture?.status !== "COMPLETED" ||
      capture?.amount?.currency_code !== "USD" ||
      capture?.amount?.value !== expectedAmount
    ) {
      return res.status(400).json({
        error: "Payment not verified"
      });
    }

    return res.status(200).json({
      success: true,
      status: "COMPLETED",
      orderID: captureData.id,
      captureID: capture.id
    });

  } catch (error) {
    return res.status(500).json({
      error: "Server error"
    });
  }
}
