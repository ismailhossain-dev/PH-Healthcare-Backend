import {
  AppointmentStatus,
  PaymentStatus,
} from "../../../generated/prisma/enums";
import config from "../../config";
import { getBkashIdToken } from "../../lib/bkash";
import { prisma } from "../../lib/prisma";
import { RequestUser } from "../../middleware/checkAuth";

const bookAppointment = async (payload: any, user: RequestUser) => {
  const transactionResult = await prisma.$transaction(async (tx) => {
    //business logic
    const appointment = await tx.appointment.create({
      data: {
        status: AppointmentStatus.PENDING,
      },
    });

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
          payerReference: user.email, //user email or phone number
          callbackURL: `${config.bkash_callback_url}/appointment/book-appointment/payment/callback`, //if bkash payment successfull or failed then hit this url
          amount: "1200",
          currency: "BDT",
          intent: "sale",
          // merchantInvoiceNumber: "test001",
          merchantInvoiceNumber: appointment.id,
          subMerchantName: "Test",
          merchantAssociationInfo: "MI05MID54RF09123456789",
        }),
      },
    );

    const bkashCreatePaymentResult = await bkashCreatePayment.json();

    // Payment Model Create
    await tx.payment.create({
      data: {
        merchantInvoiceNumber: bkashCreatePaymentResult.merchantInvoiceNumber,
        appointmentId: appointment.id,
        amount: "1200",
        gateWayResponse: bkashCreatePaymentResult,
        bkashPaymentId: bkashCreatePaymentResult.paymentID,
        payerReference: user.email,
      },
    });

    return bkashCreatePaymentResult.bkashURL;
  });
  return transactionResult;
};

//If payment failed then same failed payment again will can payment
const payAppointment = async (payload: any, user: RequestUser) => {
  const appointmentId = payload.appointmentId;
  const existingAppointment = await prisma.appointment.findUnique({
    where: {
      id: appointmentId,
    },
  });

  if (!existingAppointment) {
    throw new Error("Appointment Does Not Exists");
  }

  if (existingAppointment.status !== "PENDING") {
    throw new Error("Appointment is Not Pending.");
  }

  // if(existingAppointment.status === "CANCELLED" || existingAppointment.status ==="ONGOING" || existingAppointment.status ==="COMPLETED" ){
  //   const appointmentStatus =  existingAppointment.status
  //   throw new Error (`Appontment is already ${appointmentStatus.toUpperCase}`)

  // }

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
        payerReference: user.email, //user email or phone number
        callbackURL: `${config.bkash_callback_url}/appointment/book-appointment/payment/callback`, //if bkash payment successfull or failed then hit this url
        amount: "1200",
        currency: "BDT",
        intent: "sale",
        // merchantInvoiceNumber: "test001",
        merchantInvoiceNumber: existingAppointment.id,
        subMerchantName: "Test",
        merchantAssociationInfo: "MI05MID54RF09123456789",
      }),
    },
  );

  const bkashCreatePaymentResult = await bkashCreatePayment.json();

  // Payment Update ..
  await prisma.payment.update({
    where: {
      appointmentId: existingAppointment.id
    },

    data: {
      merchantInvoiceNumber: bkashCreatePaymentResult.merchantInvoiceNumber,
      gateWayResponse: bkashCreatePaymentResult,
      bkashPaymentId: bkashCreatePaymentResult.paymentID,
    },
  });

  return bkashCreatePaymentResult;
};

//if book appointment then automatically call the function ...
const bookAppointmentCallback = async (query: Record<string, any>) => {
  const transactionResult = await prisma.$transaction(async (tx) => {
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

    if (status === "success") {
      await tx.appointment.update({
        where: {
          id: excutedPaymentResult.merchantInvoiceNumber,
        },
        data: {
          status: AppointmentStatus.CONFIRMED,
        },
      });

      await tx.payment.update({
        where: {
          appointmentId: excutedPaymentResult.merchantInvoiceNumber,
        },
        data: {
          status: PaymentStatus.PAID,
          bkashTrxId: excutedPaymentResult.trxID,
          paidAt: excutedPaymentResult.paymentExecuteTime,
          gateWayResponse: excutedPaymentResult,
        },
      });
      return {
        excutedPaymentResult,
        redirectUrl: `${config.frontend_url}/dashboard/my-appointments?status=success`,
      };
    } else if (status === "failure") {
      await tx.payment.update({
        where: {
          appointmentId: excutedPaymentResult.merchantInvoiceNumber,
        },
        data: {
          status: PaymentStatus.FAILED,
          gateWayResponse: excutedPaymentResult,
        },
      });
      return {
        redirectUrl: `${config.frontend_url}/dashboard/my-appointments?status=failure`,
      };
    } else if (status === "cancel") {
      await tx.payment.update({
        where: {
          appointmentId: excutedPaymentResult.merchantInvoiceNumber,
        },
        data: {
          status: PaymentStatus.CANCELED,
          gateWayResponse: excutedPaymentResult,
        },
      });
      return {
        excutedPaymentResult,
        redirectUrl: `${config.frontend_url}/dashboard/my-appointments?status=cancel`,
      };
    } else {
      return {
        excutedPaymentResult,
        redirectUrl: `${config.frontend_url}/dashboard/my-appointments?error="payment-failed"`,
      };
    }
  });

  return transactionResult;
};

export const AppointmentService = {
  bookAppointment,
  bookAppointmentCallback,
  payAppointment,
};
