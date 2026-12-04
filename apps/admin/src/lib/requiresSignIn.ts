// Publication permissions can fail while the account remains authenticated.
// Only the account identity response can require a new sign-in.
export function requiresSignIn(data: Record<string, { __typename?: string } | null | undefined> | undefined) {
  return data?.me?.__typename === "UnAuthorized";
}
