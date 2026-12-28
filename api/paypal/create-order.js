
const PAYPAL_API = "https://api-m.sandbox.paypal.com";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({
      error: "Method not allowed"
    });
  }

  const clientId = process.env.PAYPAL_CLIENT_ID;
  const clientSecret = process.env.PAYPAL_CLIENT_SECRET;

  if (!clientId || !clientSecret) {
    return res.status(500).json({
      error: "PayPal credentials are missing"
    });
  }

  try {
    // Get PayPal access token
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
        error: "Could not authenticate with PayPal"
      });
    }

    // Create fixed demo order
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
          purchase_units: [
            {
              description: "Software subscription demo",
              amount: {
                currency_code: "USD",
                value: "1.00"
              }
            }
          ]
        })
      }
    );

    const orderData = await orderResponse.json();

    if (!orderResponse.ok) {
      return res.status(502).json({
        error: "Could not create PayPal order"
      });
    }

    return res.status(200).json(orderData);

  } catch (error) {
    return res.status(500).json({
      error: "Server error while creating PayPal order"
    });
  }
}
