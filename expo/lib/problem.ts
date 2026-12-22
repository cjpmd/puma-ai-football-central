import { ApiError } from "@/lib/lovable-api";

/** The server's own plain-words reason for refusing a request, without its full stop; a neutral line when it gave none. */
export function serverReason(error: unknown): string {
  const body = error instanceof ApiError ? error.body : null;
  const said = body && typeof body === "object" && "error" in body ? (body as { error: unknown }).error : null;
  return typeof said === "string" && said.trim() ? said.trim().replace(/\.$/, "") : "That wasn't accepted";
}
