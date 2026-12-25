import { Router } from "express";
import { AppointmentController } from "./appoinment.controller";

const router = Router();
router.post("/book-appointment", AppointmentController.bookAppointment);
export const appointmentRoutes = router;
