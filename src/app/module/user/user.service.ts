import { cloudinary } from "../../lib/cloudinary";
import { prisma } from "../../lib/prisma";

const uploadProfileImage = async (buffer: Buffer, userId: string) => {
  //Promise used to handle the asynchronous nature of the Cloudinary upload_stream method. It allows us to wait for the upload to complete and handle success or failure accordingly.
  const currentUser = await prisma.user.findUnique({
    where: { id: userId },
    select: { imagePublicId: true, image: true },
  });
  await new Promise((resolve, reject) => {
    cloudinary.uploader
      .upload_stream(
        {
          resource_type: "auto",
        },
        async (error, result) => {
          try {
            if (error) {
              return reject(new Error(error.message));
            }

            if (!result?.secure_url || !result?.public_id) {
              return reject(new Error("Cloudinary upload failed"));
            }

            await prisma.user.update({
              where: { id: userId },
              data: {
                image: result.secure_url,
                imagePublicId: result.public_id,
              },
            });

            resolve(true);
          } catch (error) {
            reject(error);
          }
        },
      )
      .end(buffer);
  });

  // Delete the previous image from Cloudinary if it exists
    if (currentUser?.imagePublicId) {
    await cloudinary.uploader.destroy(currentUser.imagePublicId);
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    omit: { password: true },
  });

  return user;
};

export const UserServices = {
  uploadProfileImage,
};
