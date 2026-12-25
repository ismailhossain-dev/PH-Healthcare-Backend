import config from "../config";
import { redisClient } from "./redis";


export const getBkashIdToken = async () => {
  try {
    const IdTokenKey = "bkash:idToken";
    const RefreshTokenKey = "bkash:refreshToken";

    // Get tokens and TTL from Redis
    let bkashIdToken = await redisClient.get(IdTokenKey);
    const bkashIdTokenTTL = await redisClient.ttl(IdTokenKey);

    const bkashRefreshToken = await redisClient.get(RefreshTokenKey);
    const bkashRefreshTokenTTL = await redisClient.ttl(
      RefreshTokenKey,
    );

    // console.log({
    //   bkashIdToken,
    //   bkashIdTokenTTL,
    //   bkashRefreshToken,
    //   bkashRefreshTokenTTL,
    // })

    // 1. Return existing ID token if more than 10 minutes remain
    if (bkashIdToken && bkashIdTokenTTL > 600) {
      return bkashIdToken;
    }

    // 2. Refresh ID token if refresh token is available
    if (bkashRefreshToken && bkashRefreshTokenTTL > 600) {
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

      if (!refreshTokenResponse.ok) {
        throw new Error(
          `Failed to refresh Bkash token: ${refreshTokenResponse.status} ${refreshTokenResponse.statusText}`,
        );
      }

      const refreshResult = await refreshTokenResponse.json();

      if (!refreshResult.id_token) {
        throw new Error("Bkash refresh response does not contain ID token");
      }

      bkashIdToken = refreshResult.id_token as string;

      // Save new ID token
      await redisClient.set(IdTokenKey, bkashIdToken, {
        expiration: {
          type: "EX",
          value: 60 * 60,
        },
      });

      // Update refresh token if a new one is returned
      if (refreshResult.refresh_token) {
        await redisClient.set(
          RefreshTokenKey,
          refreshResult.refresh_token,
          {
            expiration: {
              type: "EX",
              value: 60 * 60 * 24 * 28,
            },
          },
        );
      }

      return bkashIdToken;
    }

    // 3. Generate a new ID token using Grant Token API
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
      throw new Error(
        `Failed to get Bkash ID token: ${response.status} ${response.statusText}`,
      );
    }

    const result = await response.json();

    if (!result.id_token) {
      throw new Error("Bkash grant response does not contain ID token");
    }

    // Save ID token in Redis (1 hour)
    await redisClient.set(IdTokenKey, result.id_token, {
      expiration: {
        type: "EX",
        value: 60 * 60,
      },
    });

    // Save refresh token in Redis (28 days)
    if (result.refresh_token) {
      await redisClient.set(RefreshTokenKey, result.refresh_token, {
        expiration: {
          type: "EX",
          value: 60 * 60 * 24 * 28,
        },
      });
    }

    return result.id_token;

  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unknown error";

    throw new Error(`Error in getBkashIdToken: ${message}`);
  }
};

