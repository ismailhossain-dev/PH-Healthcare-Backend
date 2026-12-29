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
        message: "Appointment Payment Initiated Successfully",
        data: result,
    })
})
//If payment failed then same failed payment again will can payment
const payAppointment =catchAsync(async(req:Request, res:Response, next:NextFunction)=> {
    const payload = req.body;
    const user = req.user!; 
    const result = await AppointmentService.payAppointment(payload, user);
    sendResponse(res, {
        statusCode: httpStatus.OK,
        success: true,  
        message: "Appointment Payment Initiated Successfully",
        data: result,
    })
})

// If appontemnt successfully book then automatically call the function 
const bookAppointmentCallback =catchAsync(async(req:Request, res:Response, next:NextFunction)=> {
    console.log(req.query, "req.query")
    const { redirectUrl } = await AppointmentService.bookAppointmentCallback(req.query);
    res.redirect(redirectUrl);

    // sendResponse(res, {
    //     statusCode: httpStatus.OK,
    //     success: true,  
    //     message: "Appointment callback handled successfully",
    //     data: excutedPaymentResult,
    // })
})

const cancelAppointment =catchAsync(async(req:Request, res:Response, next:NextFunction)=> {
    const payload = req.body;
    const user = req.user!; 
    const result = await AppointmentService.cancelAppointment(payload);
    sendResponse(res, {
        statusCode: httpStatus.OK,
        success: true,  
        message: "Appointment Cancelled And Refunded  Successfully",
        data: result,
    })
})


export const AppointmentController = {
    bookAppointment,
    bookAppointmentCallback,
    payAppointment,
    cancelAppointment
}