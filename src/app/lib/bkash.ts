import config from "../config";
import { redisClient } from "./redis";

export const getBkashIdToken = async () => {
  try {
    const IdTokenKey = "bkash:idToken";
    const RefreshTokenKey = "bkash:refreshToken";
    let bkashIdToken = await redisClient.get(IdTokenKey);
    // check if the token is expired or not
    const bkashIdTokenTTL = await redisClient.ttl(IdTokenKey);
    const bkashRefreshToken = await redisClient.get(RefreshTokenKey);

    ///tokenized-checkout/auth/refresh-token api from Authentication > Refresh Token
    // If the token is expired or about to expire (less than 10 minutes), refresh it
    if (bkashIdTokenTTL < 600 && bkashRefreshToken) {
      const refreshTokenResponse = await fetch(
        `${config.bkash_base_url}/tokenized-checkout/auth/refresh-token`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
            username: config.bkash_username,
            password: config.bkash_password,
          },
          body: JSON.stringify({
            app_key: config.bkash_app_key,
            app_secret: config.bkash_app_secret,
            refresh_token: bkashRefreshToken,
          }),
        },
      );

      const bkashRefreshTokenResult = await refreshTokenResponse.json();

      bkashIdToken = bkashRefreshTokenResult.id_token as string;
      bkashIdToken = bkashRefreshTokenResult.refresh_token as string;

      await redisClient.set(IdTokenKey, bkashIdToken, {
        expiration: {
          type: "EX",
          value: 60 * 60, // 1 hour
        },
      });
      return bkashIdToken;
    }

    //if bkashIdToken find in redis then return it
    if (bkashIdToken) {
      return bkashIdToken;
    }
    //okenized-checkout/auth/grant-token api from Authentication > Grant Token mean accessToken
    const response = await fetch(
      `${config.bkash_base_url}/tokenized-checkout/auth/grant-token`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          username: config.bkash_username,
          password: config.bkash_password,
        },
        body: JSON.stringify({
          app_key: config.bkash_app_key,
          app_secret: config.bkash_app_secret,
        }),
      },
    );

    if (!response.ok) {
      throw new Error(`Failed to get Bkash ID Token: ${response.statusText}`);
    }

    const result = await response.json();
    //access token set in redis with 1 hour expiration
    await redisClient.set(IdTokenKey, result.id_token, {
      expiration: {
        type: "EX",
        value: 60 * 60, // 1 hour
      },
    });

    //refresh token set in redis with 30 days expiration
    await redisClient.set(RefreshTokenKey, result.refresh_token, {
      expiration: {
        type: "EX",
        value: 60 * 60 * 24 * 28, // 28 days
      },
    });
    bkashIdToken = result.id_token;
    return bkashIdToken;
  } catch (error: any) {
    throw new Error(`Error in getBkashIdToken: ${error.message}`);
  }
};
