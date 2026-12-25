import config from "../config";
import { getBkashIdToken } from "../lib/bkash";

const bookAppointment = async () => {
  const bkashIdToken = await getBkashIdToken();
  if (!bkashIdToken) {
    throw new Error("No Bkash Access Token Found.");
  }
  //tokenized-checkout/payment/create from Tokenized Without Agreement > Create Payment
  const bkashCreatePayment = await fetch(
    `${config.bkash_base_url}/tokenized-checkout/payment/create`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        Authorization: bkashIdToken,
        "X-App-Key": config.bkash_app_key,
      },
      body: JSON.stringify({
        //take number from google and password: 12121, otp:123456
        payerReference: "01770618575", //user email or phone number
        callbackURL: `${config.bkash_callback_url}/appointment/book-appointment/payment/callback`, //if bkash payment successfull or failed then hit this url
        amount: "1200",
        currency: "BDT",
        intent: "sale",
        merchantInvoiceNumber: "test001",
        subMerchantName: "Test",
        merchantAssociationInfo: "MI05MID54RF09123456789",
      }),
    },
  );

  const bkashCreatePaymentResult = await bkashCreatePayment.json();
  return bkashCreatePaymentResult;
};

const bookAppointmentCallback = async (query: Record<string, any>) => {
  const payloadId = query.paymentID;
  if (!payloadId) {
    throw new Error("Payment Id Missing!.");
  }

  const status = query.status;

  if (!status) {
    throw new Error("Payment Status Missing!.");
  }

  const bkashIdToken = await getBkashIdToken();

  if (!bkashIdToken) {
    throw new Error("No Bkash Access Token Found.");
  }

  //tokenized-checkout/payment/execute api from Tokenized Without Agreement>Execute Payment
  const excutedPayment = await fetch(
    `${config.bkash_base_url}/tokenized-checkout/payment/execute`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        Authorization: bkashIdToken,
        "X-App-Key": config.bkash_app_key,
      },
      body: JSON.stringify({
        paymentID: payloadId,
      }),
    },
  );

  const excutedPaymentResult = await excutedPayment.json();

  if(status === "success"){
    return {
        excutedPaymentResult,
        redirectUrl: `${config.frontend_url}/dashboard/my-appointments?status=success`,
    }
  }

  if(status === "failure"){
    return {
        excutedPaymentResult,
        redirectUrl: `${config.frontend_url}/dashboard/my-appointments?status=failure`,
    }
  }

  if(status === "cancel"){
    return {
        excutedPaymentResult,
        redirectUrl: `${config.frontend_url}/dashboard/my-appointments?status=cancel`,
    }
  }


  return {
    excutedPaymentResult,
    redirectUrl: `${config.frontend_url}/dashboard/my-appointments`,
  };
};

export const AppointmentService = {
  bookAppointment,
  bookAppointmentCallback,
};
