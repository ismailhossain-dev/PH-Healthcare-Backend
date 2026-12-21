import { cloudinary } from "../../lib/cloudinary"
import { prisma } from "../../lib/prisma";

const uploadProfileImage = async (buffer: Buffer, userId: string)=> {
 cloudinary.uploader.upload_stream(
    {
        resource_type: "auto",
    },
    
    (error, result)=> {
        if(error){
            console.error("Error uploading to Cloudinary:", error);
            throw new Error(error.message);
        }
        // Image Save information to Database
        console.log(result)
        // await prisma.user.update({
        //     where: { id: userId },
        //     data: { profileImage: result?.secure_url },
        // })

        //---------0-----------
        
        // return result; 
    }
).end(buffer);



}

export const UserServices = {
  uploadProfileImage
}