import { Router } from "express";
import { AppointmentController } from "./appoinment.controller";

const router = Router();
router.post("/book-appointment", AppointmentController.bookAppointment);

//Book appoinment callback url  and connect with bkash payment gateway in apppointment.service.ts file

router.get(
  "/book-appointment/payment/callback",
  AppointmentController.bookAppointmentCallback,
);
export const appointmentRoutes = router;
