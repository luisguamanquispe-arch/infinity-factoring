export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { assertProcessSafety } = await import("@/server/config");
    assertProcessSafety();
  }
}
