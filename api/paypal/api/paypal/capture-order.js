const PAYPAL_API = "https://api-m.paypal.com";

async function getAccessToken() {
  const clientId = process.env.PAYPAL_CLIENT_ID;
  const secret = process.env.PAYPAL_CLIENT_SECRET;

  if (!clientId || !secret) {
    throw new Error("PayPal credentials are missing");
  }

  const auth = Buffer.from(`${clientId}:${secret}`).toString("base64");

  const response = await fetch(`${PAYPAL_API}/v1/oauth2/token`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${auth}`,
      "Content-Type": "application/x-www-form-urlencoded"
    },
    body: "grant_type=client_credentials"
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error("PayPal authentication failed");
  }

  return data.access_token;
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const orderID = req.body?.orderID;
    const expectedAmount = process.env.PAYPAL_AMOUNT_USD;

    if (
      typeof orderID !== "string" ||
      !/^[A-Z0-9-]+$/i.test(orderID) ||
      !expectedAmount
    ) {
      return res.status(400).json({
        error: "Invalid order information"
      });
    }

    const token = await getAccessToken();

    // Check the order before capturing it.
    const checkResponse = await fetch(
      `${PAYPAL_API}/v2/checkout/orders/${encodeURIComponent(orderID)}`,
      {
        headers: {
          Authorization: `Bearer ${token}`
        }
      }
    );

    const order = await checkResponse.json();

    if (!checkResponse.ok) {
      return res.status(400).json({
        error: "Unable to verify order"
      });
    }

    const purchase = order.purchase_units?.[0];

    if (
      order.status !== "APPROVED" ||
      purchase?.amount?.currency_code !== "USD" ||
      purchase?.amount?.value !== expectedAmount
    ) {
      return res.status(400).json({
        error: "Order verification failed"
      });
    }

    // Capture the approved order.
    const captureResponse = await fetch(
      `${PAYPAL_API}/v2/checkout/orders/${encodeURIComponent(orderID)}/capture`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
          "PayPal-Request-Id": `capture-${orderID}`
        },
        body: JSON.stringify({})
      }
    );

    const captureData = await captureResponse.json();

    if (!captureResponse.ok) {
      return res.status(400).json({
        error: "Payment capture failed",
        details: captureData
      });
    }

    const capture =
      captureData.purchase_units?.[0]?.payments?.captures?.[0];

    if (
      captureData.status !== "COMPLETED" ||
      capture?.status !== "COMPLETED" ||
      capture?.amount?.currency_code !== "USD" ||
      capture?.amount?.value !== expectedAmount
    ) {
      return res.status(400).json({
        error: "Payment was not verified"
      });
    }

    return res.status(200).json({
      success: true,
      status: "COMPLETED",
      transactionId: capture.id,
      amount: capture.amount.value,
      currency: capture.amount.currency_code
    });

  } catch (error) {
    return res.status(500).json({
      error: error.message
    });
  }
}
