
const PAYPAL_API = "https://api-m.paypal.com";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const clientId = process.env.PAYPAL_CLIENT_ID;
  const clientSecret = process.env.PAYPAL_CLIENT_SECRET;
  const amount = process.env.PAYPAL_AMOUNT_USD;

  if (!clientId || !clientSecret || !amount) {
    return res.status(500).json({
      error: "PayPal configuration is incomplete"
    });
  }

  if (!/^\d+(\.\d{1,2})?$/.test(amount) || Number(amount) <= 0) {
    return res.status(500).json({
      error: "Invalid payment amount"
    });
  }

  try {
    const auth = Buffer.from(
      `${clientId}:${clientSecret}`
    ).toString("base64");

    const tokenResponse = await fetch(
      `${PAYPAL_API}/v1/oauth2/token`,
      {
        method: "POST",
        headers: {
          Authorization: `Basic ${auth}`,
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

    const orderResponse = await fetch(
      `${PAYPAL_API}/v2/checkout/orders`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${tokenData.access_token}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          intent: "CAPTURE",
          purchase_units: [{
            description: "Mautamu Data - 1-minute access",
            amount: {
              currency_code: "USD",
              value: amount
            }
          }]
        })
      }
    );

    const orderData = await orderResponse.json();

    if (!orderResponse.ok) {
      return res.status(502).json({
        error: "PayPal could not create the order"
      });
    }

    return res.status(200).json({
      id: orderData.id
    });

  } catch (error) {
    return res.status(500).json({
      error: "Server error creating PayPal order"
    });
  }
}
