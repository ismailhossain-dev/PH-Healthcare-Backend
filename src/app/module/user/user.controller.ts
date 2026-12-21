import { NextFunction, Request, Response } from "express";
import { catchAsync } from "../../utils/catchAsync";
import { UserServices } from "./user.service";
import { sendResponse } from "../../utils/sendResponse";
import httpStatus from "http-status";

const uploadProfileImage = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    console.log(req.file, "File received:");
    const result = await UserServices.uploadProfileImage();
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
