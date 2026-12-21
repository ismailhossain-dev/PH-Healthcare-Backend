import { Router } from "express";
import { UserController } from "./user.controller";
import { upload } from "../../lib/multer";
import { auth } from "../../middleware/checkAuth";
import { Role } from "../../../generated/prisma/enums";

const router = Router();
router.patch("/profile-image",auth(Role.SUPER_ADMIN, Role.ADMIN, Role.PATIENT, Role.DOCTOR),upload.single("profileImage"), UserController.uploadProfileImage);

export const userRoutes = router;