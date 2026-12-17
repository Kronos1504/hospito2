import "server-only";
import { fetchMutation, fetchQuery } from "convex/nextjs";
import type { FunctionReference } from "convex/server";
import { convexAuthNextjsAccessToken } from "@/lib/convexAuth";

/** Server-side Convex query carrying the signed-in user's access token. */
export async function serverQuery<Query extends FunctionReference<"query">>(
  query: Query,
  args: Query["_args"],
): Promise<Query["_returnType"]> {
  const token = await convexAuthNextjsAccessToken();
  return fetchQuery(query, args, { token: token ?? undefined });
}

/** Server-side Convex query for public data (no session token). */
export async function publicQuery<Query extends FunctionReference<"query">>(
  query: Query,
  args: Query["_args"],
): Promise<Query["_returnType"]> {
  return fetchQuery(query, args);
}

/** Server-side mutation carrying the signed-in user's access token. */
export async function serverMutation<Mutation extends FunctionReference<"mutation">>(
  mutation: Mutation,
  args: Mutation["_args"],
): Promise<Mutation["_returnType"]> {
  const token = await convexAuthNextjsAccessToken();
  return fetchMutation(mutation, args, { token: token ?? undefined });
}

/** Server-side public mutation, used for token-gated family views. */
export async function publicMutation<Mutation extends FunctionReference<"mutation">>(
  mutation: Mutation,
  args: Mutation["_args"],
): Promise<Mutation["_returnType"]> {
  return fetchMutation(mutation, args);
}
