import { Authenticator } from "remix-auth";
import { FormStrategy } from "remix-auth-form";
import { GitHubStrategy, type GitHubProfile } from "remix-auth-github";
import { GoogleStrategy, type GoogleProfile } from "remix-auth-google";
import * as db from "~/shared/db";
import { sessionStorage } from "~/services/session.server";
import { AUTH_PROVIDERS } from "~/shared/session";
import { authCallbackPath, isBuilder } from "~/shared/router-utils";
import { getUserById } from "~/shared/db/user.server";
import env from "~/env/env.server";
import { builderAuthenticator } from "./builder-auth.server";
import { staticEnv } from "~/env/env.static.server";
import type { SessionData } from "./auth.server.utils";
import { createContext } from "~/shared/context.server";

const transformRefToAlias = (input: string) => {
  const rawAlias = input.endsWith(".staging") ? input.slice(0, -8) : input;

  return rawAlias
    .replace(/[^a-zA-Z0-9_-]/g, "") // Remove all characters except a-z, A-Z, 0-9, _ and -
    .toLowerCase() // Convert to lowercase
    .replace(/_/g, "-") // Replace underscores with hyphens
    .replace(/-+/g, "-"); // Replace multiple hyphens with a single hyphen
};

export const callbackOrigin =
  env.DEPLOYMENT_ENVIRONMENT === "production"
    ? env.DEPLOYMENT_URL
    : env.DEPLOYMENT_ENVIRONMENT === "staging" ||
        env.DEPLOYMENT_ENVIRONMENT === "development"
      ? `https://${transformRefToAlias(staticEnv.GITHUB_REF_NAME ?? "main")}.${env.DEPLOYMENT_ENVIRONMENT}.webstudio.is`
      : `https://wstd.dev:${env.PORT || 5173}`;

const strategyCallback = async ({
  profile,
  request,
}: {
  profile: GitHubProfile | GoogleProfile;
  request: Request;
}) => {
  const context = await createContext(request);

  try {
    const user = await db.user.createOrLoginWithOAuth(context, profile);
    return { userId: user.id, createdAt: Date.now() };
  } catch (error) {
    if (error instanceof Error) {
      console.error({
        error,
        extras: {
          loginMethod: AUTH_PROVIDERS.LOGIN_DEV,
        },
      });
    }
    throw error;
  }
};

// Create an instance of the authenticator, pass a generic with what
// strategies will return and will store in the session
export const authenticator = new Authenticator<SessionData>(sessionStorage, {
  throwOnError: true,
});

if (env.GH_CLIENT_ID && env.GH_CLIENT_SECRET) {
  const github = new GitHubStrategy(
    {
      clientID: env.GH_CLIENT_ID,
      clientSecret: env.GH_CLIENT_SECRET,
      callbackURL: `${callbackOrigin}${authCallbackPath({ provider: "github" })}`,
    },
    strategyCallback
  );
  authenticator.use(github, "github");
}

if (env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET) {
  const google = new GoogleStrategy(
    {
      clientID: env.GOOGLE_CLIENT_ID,
      clientSecret: env.GOOGLE_CLIENT_SECRET,
      callbackURL: `${callbackOrigin}${authCallbackPath({ provider: "google" })}`,
    },
    strategyCallback
  );
  authenticator.use(google, "google");
}

if (env.DEV_LOGIN === "true") {
  authenticator.use(
    new FormStrategy(async ({ form, request }) => {
      const secretValue = form.get("secret");

      if (secretValue == null) {
        throw new Error("Secret is required");
      }

      const [secret, email = "hello@webstudio.is"] = secretValue
        .toString()
        .split(":");

      if (secret === env.AUTH_SECRET) {
        try {
          const context = await createContext(request);

          const user = await db.user.createOrLoginWithDev(context, email);
          return {
            userId: user.id,
            createdAt: Date.now(),
          };
        } catch (error) {
          if (error instanceof Error) {
            console.error({
              error,
              extras: {
                loginMethod: AUTH_PROVIDERS.LOGIN_DEV,
              },
            });
          }
          throw error;
        }
      }

      throw new Error("Secret is incorrect");
    }),
    "dev"
  );
}

console.log("[auth] SAYUJ_AUTH_URL =", env.SAYUJ_AUTH_URL);

// if (env.SAYUJ_AUTH_URL) {
//   console.log("[auth] Registering 'credentials' strategy…");

//   const credentialsStrategy = new FormStrategy(
//     async ({ form, request }) => {
//       console.log("[auth] credentials strategy invoked");

//       const email = form.get("email")?.toString();
//       const password = form.get("password")?.toString();

//       if (!email || !password) {
//         throw new Error("Email and password are required");
//       }

//       // Call Sayuj API
//       const response = await fetch(env.SAYUJ_AUTH_URL, {
//         method: "POST",
//         headers: { "Content-Type": "application/json" },
//         body: JSON.stringify({ email, password }),
//       });

//       if (!response.ok) {
//         throw new Error("Invalid credentials");
//       }

//       type SayujAuthResponse = {
//         token: string;
//         role: string;
//         email: string;
//       };

//       const data: SayujAuthResponse = await response.json();
//       const token = data.token;
//       const role = data.role ?? "user";

//       try {
//         const context = await createContext(request);
//         const user = await db.user.createOrLoginWithEmail(context, {
//           email: data.email, // make sure to use the API's response
//           role,
//           token,
//         });

//         return {
//           userId: user.id,
//           createdAt: Date.now(),
//           role,
//           jwt: token,
//         };
//       } catch (error) {
//         if (error instanceof Error) {
//           console.error({
//             error,
//             extras: {
//               loginMethod: AUTH_PROVIDERS.LOGIN_CREDENTIALS,
//             },
//           });
//         }
//         throw error;
//       }
//     }
//   );

//   authenticator.use(credentialsStrategy, "credentials");
//   console.log("[auth] 'credentials' strategy registered");

// }

if (env.SAYUJ_AUTH_URL) {
  console.log("[auth] Registering 'credentials' strategy…");

  const credentialsStrategy = new FormStrategy(async ({ form, request }) => {
    console.log("[auth] credentials strategy invoked");

    const email = form.get("email")?.toString();
    const password = form.get("password")?.toString();

    if (!email || !password) {
      throw new Error("Email and password are required");
    }

    // 🟢 Mocking block: instead of calling fetch, simulate a response
    if (env.MOCK_AUTH === true) {
      console.log("[auth] Using mocked Sayuj API response");
      // return {
      //   userId: "mock-user-id",
      //   createdAt: Date.now(),
      //   role: "admin",
      //   jwt: "mock-jwt-token",
      // };
      const context = await createContext(request);

      const user = await db.user.createOrLoginWithDev(context, email);
      console.log(user);
      return {
        userId: user.id,
        createdAt: Date.now(),
      };
    }

    // Otherwise, call the real API
    const response = await fetch(env.SAYUJ_AUTH_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });

    if (!response.ok) {
      throw new Error("Invalid credentials");
    }

    type SayujAuthResponse = {
      token: string;
      role: string;
      email: string;
    };

    const data: SayujAuthResponse = await response.json();

    const context = await createContext(request);
    const user = await db.user.createOrLoginWithEmail(context, {
      email: data.email,
      role: data.role ?? "user",
      token: data.token,
    });

    return {
      userId: user.id,
      createdAt: Date.now(),
      role: data.role ?? "user",
      jwt: data.token,
    };
  });

  authenticator.use(credentialsStrategy, "credentials");
  console.log("[auth] 'credentials' strategy registered");
}

export const findAuthenticatedUser = async (request: Request) => {
  const user = isBuilder(request)
    ? await builderAuthenticator.isAuthenticated(request)
    : await authenticator.isAuthenticated(request);

  if (user == null) {
    return null;
  }
  const context = await createContext(request);

  try {
    return await getUserById(context, user.userId);
  } catch (error) {
    return null;
  }
};
