import { Router } from "express";
import { AppointmentController } from "./appoinment.controller";
import { auth } from "../../middleware/checkAuth";
import { Role } from "../../../generated/prisma/enums";

const router = Router();
router.post("/book-appointment",auth(Role.PATIENT), AppointmentController.bookAppointment);
router.post("/pay-appointment",auth(Role.PATIENT), AppointmentController.payAppointment);
router.post("/cancel-appointment",auth(Role.PATIENT, Role.ADMIN, Role.SUPER_ADMIN), AppointmentController.cancelAppointment);

//Book appoinment callback url  and connect with bkash payment gateway in apppointment.service.ts file

router.get(
  "/book-appointment/payment/callback",
  AppointmentController.bookAppointmentCallback,
);
export const appointmentRoutes = router;
