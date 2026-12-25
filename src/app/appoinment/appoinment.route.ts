import { Router } from "express";
import { AppointmentController } from "./appoinment.controller";

const router = Router();
router.post("/book-appointment", AppointmentController.bookAppointment);

//Book appoinment callback url 

router.get("/appointment/payment-callback", AppointmentController.bookAppointmentCallback);
export const appointmentRoutes = router;
