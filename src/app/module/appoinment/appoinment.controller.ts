import { NextFunction, Request, Response } from "express";
import { catchAsync } from "../../utils/catchAsync";
import { sendResponse } from "../../utils/sendResponse";
import httpStatus from "http-status";
import { AppointmentService } from "./appoinment.service";
const bookAppointment =catchAsync(async(req:Request, res:Response, next:NextFunction)=> {
    const payload = req.body;
    const user = req.user!; 
    const result = await AppointmentService.bookAppointment(payload, user);
    sendResponse(res, {
        statusCode: httpStatus.OK,
        success: true,  
        message: "Appointment booked successfully",
        data: result,
    })
})

const bookAppointmentCallback =catchAsync(async(req:Request, res:Response, next:NextFunction)=> {
    console.log(req.query, "req.query")
    const { excutedPaymentResult, redirectUrl } = await AppointmentService.bookAppointmentCallback(req.query);
    res.redirect(redirectUrl);

    console.log(excutedPaymentResult, "excutedPaymentResult")
    // sendResponse(res, {
    //     statusCode: httpStatus.OK,
    //     success: true,  
    //     message: "Appointment callback handled successfully",
    //     data: excutedPaymentResult,
    // })
})


export const AppointmentController = {
    bookAppointment,
    bookAppointmentCallback
}