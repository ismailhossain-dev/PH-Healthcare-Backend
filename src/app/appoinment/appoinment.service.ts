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
        callbackURL: `${config.bkash_callback_url}/appointment/payment-callback`,//if bkash payment successfull or failed then hit this url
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

const bookAppointmentCallback = async () => {
    return {
        success:true,
        message:"Bkash payment callback url hit successfully"
    }
}
export const AppointmentService = {
  bookAppointment,
  bookAppointmentCallback
};
