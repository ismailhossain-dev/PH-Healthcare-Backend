import bcrypt from "bcryptjs";
import type { JwtPayload, SignOptions } from "jsonwebtoken";
import {
  AuthProvider,
  Role,
  UserStatus,
} from "../../../generated/prisma/enums";
import config from "../../config";
import { prisma } from "../../lib/prisma";
import { jwtUtils } from "../../utils/jwt";
import type {
  IForgetPasswordPayload,
  IGoogleLoginPayload,
  ILoginUserPayload,
  IRegisterPatientPayload,
  IRequestUser,
  IResetPassword,
  IVerifyEamilPayload,
} from "./auth.interface";
import { TokenPayload } from "google-auth-library";
import crypto from "crypto";
import { googleClient } from "../../lib/googleAuth";
import { redisClient } from "../../lib/redis";
import { transporter } from "../../lib/nodeMailer";
import ejs, { name } from "ejs";
import path from "path";
const registerPatient = async (payload: IRegisterPatientPayload) => {
  const { name, password, patient: patientData } = payload;
  const email = payload.email.trim().toLowerCase();

  const isUserExists = await prisma.user.findUnique({
    where: { email },
  });

  if (isUserExists) {
    throw new Error("User with this email already exists");
  }

  const hashedPassword = await bcrypt.hash(
    password,
    Number(config.bcrypt_salt_rounds),
  );

  const expirationSeconds = 5 * 60;

  // used redis
  const otpKey = `patient-registration-otp:${email}`;
  const otpValue = crypto.randomInt(100000, 1000000).toString();
  await redisClient.set(otpKey, otpValue, {
    expiration: {
      type: "EX",
      value: expirationSeconds, // 5 minutes
    },
  });
  const patientRegistrationKey = `patient-registration-data:${email}`;
  const redisUserDataPayload = {
    name,
    email,
    password: hashedPassword,
    patient: patientData,
  };

  await redisClient.set(
    patientRegistrationKey,
    JSON.stringify(redisUserDataPayload),
    {
      expiration: {
        type: "EX",
        value: expirationSeconds, // 5 minutes
      },
    },
  );

  //Ejs tempelete
  const tempeletePath = path.join(
    process.cwd(),
    "src/app/templates/registration-user-otp.ejs",
  );
  const tempeleteData = {
    name,
    email,
    OTP: otpValue,
    expretionMinutes: expirationSeconds / 60,
  };
  const html = await ejs.renderFile(tempeletePath, tempeleteData);

  //  send otp in email
  await transporter.sendMail({
    from: config.email_sender,
    to: email,
    subject: "Email Verification",
    html,
  });

  // saved data in verifyPatientEmail func
};

const verifyPatientEmail = async (payload: IVerifyEamilPayload) => {
  const otp = payload.otp;
  const email = payload.email.trim().toLowerCase();

  // Check existing user
  const isUserExists = await prisma.user.findUnique({
    where: { email },
  });

  if (isUserExists) {
    throw new Error("User Already Exists");
  }

  // Get OTP from Redis
  const otpKey = `patient-registration-otp:${email}`;
  const redisOtp = await redisClient.get(otpKey);
  if (!redisOtp || redisOtp !== otp) {
    throw new Error("Invalid OTP");
  }

  // Get patient registration data
  const patientRegistrationKey = `patient-registration-data:${email}`;

  const redisPatientData = await redisClient.get(patientRegistrationKey);

  if (!redisPatientData) {
    throw new Error("Patient Registration Data Not Found");
  }

  const patientPayload: IRegisterPatientPayload = JSON.parse(redisPatientData);

  // Verify OTP belongs to this email
  if (patientPayload.email.trim().toLowerCase() !== email) {
    throw new Error("Email Does Not Match");
  }

  // Create verified patient
  const createdUser = await prisma.user.create({
    data: {
      name: patientPayload.name,
      email: email,
      password: patientPayload.password,
      role: Role.PATIENT,
      status: UserStatus.ACTIVE,
      emailVerified: true,
      patient: {
        create: {
          name: patientPayload.name,
          email: email,
          contactNumber: patientPayload.patient?.contactNumber || "",
        },
      },
    },
    omit: { password: true },
    include: { patient: true },
  });

  // Delete Redis data after successful registration
  await redisClient.del([otpKey, patientRegistrationKey]);

  //Ejs tempelete
  const tempeletePath = path.join(
    process.cwd(),
    "src/app/templates/patient-welcome-email.ejs",
  );
  const tempeleteData = {
    name: createdUser.name,
  };
  const html = await ejs.renderFile(tempeletePath, tempeleteData);

  //  send otp in email
  await transporter.sendMail({
    from: config.email_sender,
    to: email,
    subject: "Welcome to PH HealtCare System",
    html,
  });

  //----------

  const { patient, ...user } = createdUser;

  const jwtPayload = {
    userId: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
  };

  const accessToken = jwtUtils.createToken(
    jwtPayload,
    config.jwt_access_secret,
    config.jwt_access_expires_in as SignOptions,
  );

  const refreshToken = jwtUtils.createToken(
    jwtPayload,
    config.jwt_refresh_secret,
    config.jwt_refresh_expires_in as SignOptions,
  );

  return {
    user,
    patient,
    accessToken,
    refreshToken,
  };
};

const loginUser = async (payload: ILoginUserPayload) => {
  const { password } = payload;
  const email = payload.email.trim().toLowerCase();

  const user = await prisma.user.findUnique({
    where: { email },
  });

  if (!user) {
    throw new Error("User not found");
  }

  if (user.status === UserStatus.BLOCKED) {
    throw new Error("User is blocked");
  }

  //if user email have but password not found so it is google login user
  if (password === null && user.googleId !== null) {
    throw new Error(
      "User Already Has Account Register With Google. Try To Login With Google.",
    );
  }

  if (user.isDeleted || user.status === UserStatus.DELETED) {
    throw new Error("User is deleted");
  }

  const isPasswordMatched = await bcrypt.compare(
    password,
    user.password as string,
  );

  if (!isPasswordMatched) {
    throw new Error("Invalid credentials");
  }

  const jwtPayload = {
    userId: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
  };

  const accessToken = jwtUtils.createToken(
    jwtPayload,
    config.jwt_access_secret,
    config.jwt_access_expires_in as SignOptions,
  );

  const refreshToken = jwtUtils.createToken(
    jwtPayload,
    config.jwt_refresh_secret,
    config.jwt_refresh_expires_in as SignOptions,
  );

  return {
    accessToken,
    refreshToken,
  };
};

const getMe = async (user: IRequestUser) => {
  const isUserExists = await prisma.user.findUnique({
    where: {
      id: user.userId,
    },
    include: {
      patient: true,
    },
    omit: {
      password: true,
    },
  });

  if (!isUserExists) {
    throw new Error("User not found");
  }

  return isUserExists;
};

const refreshToken = async (token: string) => {
  const verifiedRefreshToken = jwtUtils.verifyToken(
    token,
    config.jwt_refresh_secret,
  );

  if (!verifiedRefreshToken.success || !verifiedRefreshToken.data) {
    throw new Error(
      config.node_env === "development"
        ? verifiedRefreshToken.error
        : "Invalid refresh token",
    );
  }

  const data = verifiedRefreshToken.data as JwtPayload;

  const user = await prisma.user.findUnique({
    where: { id: data.userId },
  });

  if (!user || user.isDeleted || user.status !== UserStatus.ACTIVE) {
    throw new Error("User is inactive or not found");
  }

  const jwtPayload = {
    userId: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
  };

  const accessToken = jwtUtils.createToken(
    jwtPayload,
    config.jwt_access_secret,
    config.jwt_access_expires_in as SignOptions,
  );

  const refreshToken = jwtUtils.createToken(
    jwtPayload,
    config.jwt_refresh_secret,
    config.jwt_refresh_expires_in as SignOptions,
  );

  return {
    accessToken,
    refreshToken,
  };
};

// Google Login

const googleLogin = async (payload: IGoogleLoginPayload) => {
  let googleIdTokenPayload: TokenPayload | null | undefined = null;
  try {
    const ticket = await googleClient.verifyIdToken({
      idToken: payload.idToken,
      audience: config.google_client_id,
    });

    googleIdTokenPayload = ticket.getPayload();
  } catch (error) {
    console.log("Google ID Token Verification Failed", error);
    throw new Error("Invalid Or Expired Google Id Token");
  }

  if (!googleIdTokenPayload) {
    throw new Error("Invalid Or Expired Google Id Token");
  }

  if (!googleIdTokenPayload.email) {
    throw new Error("Google Email Not Found");
  }
  if (!googleIdTokenPayload.name) {
    throw new Error("Google Email User Name Not Found");
  }

  const ifPatientExistWithGoogleAuth = await prisma.user.findUnique({
    where: {
      email: googleIdTokenPayload.email,
      role: Role.PATIENT,
      googleId: googleIdTokenPayload.sub,
    },
  });

  let user = ifPatientExistWithGoogleAuth;

  if (!ifPatientExistWithGoogleAuth) {
    const ifPatientExistWithCredentials = await prisma.user.findUnique({
      where: {
        email: googleIdTokenPayload.email,
        role: Role.PATIENT,
        authProvider: AuthProvider.CREDENTIALS,
      },
    });

    if (ifPatientExistWithCredentials) {
      if (!ifPatientExistWithCredentials.emailVerified) {
        throw new Error("Email Not Verified");
      }

      if (ifPatientExistWithCredentials.status === UserStatus.BLOCKED) {
        throw new Error("User Is Blocked");
      }

      if (
        ifPatientExistWithCredentials.isDeleted ||
        ifPatientExistWithCredentials.status === UserStatus.DELETED
      ) {
        throw new Error("User Is Deleted");
      }

      user = await prisma.user.update({
        where: {
          id: ifPatientExistWithCredentials.id,
        },

        data: {
          googleId: googleIdTokenPayload.sub,
        },
      });
    } else {
      // Google Register
      user = await prisma.user.create({
        data: {
          name: googleIdTokenPayload.name,
          email: googleIdTokenPayload.email,
          role: Role.PATIENT,
          googleId: googleIdTokenPayload.sub,
          authProvider: AuthProvider.GOOGLE,
          emailVerified: true,
          patient: {
            create: {
              name: googleIdTokenPayload.name,
              email: googleIdTokenPayload.email,
            },
          },
        },
      });

      //Ejs tempelete
      const tempeletePath = path.join(
        process.cwd(),
        "src/app/templates/patient-welcome-email.ejs",
      );
      const tempeleteData = {
        name: user.name,
      };
      const html = await ejs.renderFile(tempeletePath, tempeleteData);

      //  send otp in email
      await transporter.sendMail({
        from: config.email_sender,
        to: user.email,
        subject: "Welcome to PH HealtCare System",
        html,
      });
    }
  }

  if (!user) {
    throw new Error("User Not Found");
  }

  if (user.status === UserStatus.BLOCKED) {
    throw new Error("User Is Blocked");
  }

  if (user.isDeleted || user.status === UserStatus.DELETED) {
    throw new Error("User Is Deleted");
  }

  const jwtPayload = {
    userId: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
  };

  const accessToken = jwtUtils.createToken(
    jwtPayload,
    config.jwt_access_secret,
    config.jwt_access_expires_in as SignOptions,
  );

  const refreshToken = jwtUtils.createToken(
    jwtPayload,
    config.jwt_refresh_secret,
    config.jwt_refresh_expires_in as SignOptions,
  );

  return {
    accessToken,
    refreshToken,
  };
};

const forgetPassword = async (payload: IForgetPasswordPayload) => {
  const { email } = payload;
  const isUserExists = await prisma.user.findUnique({
    where: {
      email,
    },
  });

  if (!isUserExists) {
    throw new Error("User Does Not Exist");
  }

  if (isUserExists.status === "BLOCKED") {
    throw new Error("User is Blocked");
  }

  if (!isUserExists.emailVerified) {
    throw new Error("User Not Verified!");
  }

  if (isUserExists.isDeleted || isUserExists.status === "DELETED") {
    throw new Error("User is Deleted");
  }

  if (isUserExists.authProvider === "GOOGLE") {
    throw new Error("User Has Account with Google");
  }

  const otp = crypto.randomInt(100000, 1000000).toString();
  // used redis
  const key = `forget-password-otp:${otp}`;

  const expirationSeconds = 5 * 60;
  await redisClient.set(key, otp, {
    expiration: {
      type: "EX",
      value: expirationSeconds, // 5 minutes
    },
  });
  //Ejs tempelete
  const tempeletePath = path.join(
    process.cwd(),
    "src/app/templates/forgot-password.ejs",
  );
  const tempeleteData = {
    name: isUserExists.name,
    OTP: otp,
    expretionMinutes: expirationSeconds / 60,
  };
  const html = await ejs.renderFile(tempeletePath, tempeleteData);

  //  send otp in email
  await transporter.sendMail({
    from: config.email_sender,
    to: isUserExists.email,
    subject: "Forgot Password",
    // text: `Your OTP is ${otp}`
    // html: `<h1>Your OTP is ${otp}</h1>`,
    html,
  });
};

const resetPassword = async (payload: IResetPassword) => {
  const { email, newPassword, otp } = payload;
  const isUserExists = await prisma.user.findUnique({
    where: {
      email,
    },
  });

  if (!isUserExists) {
    throw new Error("User Does Not Exist");
  }

  if (isUserExists.status === "BLOCKED") {
    throw new Error("User is Blocked");
  }

  if (!isUserExists.emailVerified) {
    throw new Error("User Not Verified!");
  }

  if (isUserExists.isDeleted || isUserExists.status === "DELETED") {
    throw new Error("User is Deleted");
  }

  if (isUserExists.authProvider === "GOOGLE") {
    throw new Error("User Has Account with Google");
  }

  //Get Redis OTP form redis database
  const key = `forget-password-otp:${otp}`;
  const redisOtp = await redisClient.get(key);

  if (!redisOtp) {
    throw new Error("Invalid OTP");
  }

  if (redisOtp !== otp) {
    throw new Error("OTP Does Not");
  }

  const hashedNewPassword = await bcrypt.hash(
    newPassword,
    Number(config.bcrypt_salt_rounds),
  );

  await prisma.user.update({
    where: {
      email: isUserExists.email,
    },
    data: {
      password: hashedNewPassword,
    },
  });

  //after password set then manually delete redis otp
  await redisClient.del([key]);

  const expirationSeconds = 5 * 60;
  await redisClient.set(key, otp, {
    expiration: {
      type: "EX",
      value: expirationSeconds, // 5 minutes
    },
  });
  //Ejs tempelete
  const tempeletePath = path.join(
    process.cwd(),
    "src/app/templates/reset-password-success.ejs",
  );
  const tempeleteData = {
    name: isUserExists.name,
  };
  const html = await ejs.renderFile(tempeletePath, tempeleteData);

  // after password changed send email
  await transporter.sendMail({
    from: config.email_sender,
    to: isUserExists.email,
    subject: "Password Changed",
    // text: `Your OTP is ${otp}`
    html: html,
  });
};

export const AuthService = {
  registerPatient,
  loginUser,
  getMe,
  refreshToken,
  googleLogin,
  forgetPassword,
  resetPassword,
  verifyPatientEmail,
};
