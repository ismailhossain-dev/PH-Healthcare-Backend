import { NextFunction, Request, Response } from "express";
import { catchAsync } from "../../utils/catchAsync";
import { UserServices } from "./user.service";
import { sendResponse } from "../../utils/sendResponse";
import httpStatus from "http-status";

const uploadProfileImage = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    if (!req.file) {
      throw new Error("No file uploaded.. ");
    }
    const userId = req.user?.userId;
    const result = await UserServices.uploadProfileImage(
      req.file?.buffer,
      userId as string,
    );
    sendResponse(res, {
      statusCode: httpStatus.OK,
      message: "Profile image uploaded successfully",
      success: true,
      data: result,
    });
  },
);

export const UserController = {
  uploadProfileImage,
};
